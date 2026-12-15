'use strict';
const { EventEmitter } = require('events');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { UA, sanitizeName, uniqPath, parseContentDisposition, nameFromUrl, mimeFor, sleep } = require('./util');

function isAbort(e, signal) {
  return signal.aborted || e?.name === 'AbortError' || e?.code === 'ABORT_ERR' || e?.code === 20;
}

async function writeAll(fd, buf, position) {
  let off = 0;
  while (off < buf.length) {
    const { bytesWritten } = await fd.write(buf, off, buf.length - off, position + off);
    if (!bytesWritten) throw new Error('写入磁盘失败');
    off += bytesWritten;
  }
}

class RateLimiter {
  constructor() { this.bps = 0; this.tokens = 0; this.last = Date.now(); }
  setKBps(kb) { this.bps = Math.max(0, Number(kb) || 0) * 1024; this.tokens = 0; this.last = Date.now(); }
  async consume(n, signal) {
    if (!this.bps) return;
    while (true) {
      if (signal && signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      const now = Date.now();
      this.tokens = Math.min(this.bps, this.tokens + ((now - this.last) / 1000) * this.bps);
      this.last = now;
      if (this.tokens >= n) { this.tokens -= n; return; }
      const need = Math.min(200, ((n - this.tokens) / this.bps) * 1000);
      await sleep(Math.max(5, need));
    }
  }
}

function openStream(url, headers, signal, redirects = 0) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch (_) { return reject(new Error('链接格式无效')); }
    if (!/^https?:$/.test(u.protocol)) return reject(new Error('仅支持 http / https 链接'));
    const lib = u.protocol === 'https:' ? https : http;
    const h = {};
    for (const [k, v] of Object.entries({ 'User-Agent': UA, ...headers })) {
      if (v !== undefined && v !== null && v !== '') h[k] = String(v);
    }
    const req = lib.request(u, { method: 'GET', headers: h, signal }, (res) => {
      const code = res.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
        res.resume();
        if (redirects >= 6) return reject(new Error('重定向次数过多'));
        let next;
        try { next = new URL(res.headers.location, u).toString(); } catch (_) { return reject(new Error('无效的重定向地址')); }
        resolve(openStream(next, headers, signal, redirects + 1));
        return;
      }
      resolve({ res, req, finalUrl: u.toString() });
    });
    req.setTimeout(30000, () => req.destroy(new Error('连接超时')));
    req.on('error', reject);
    req.end();
  });
}

async function probeUrl(url, headers, signal) {
  const { res, req } = await openStream(url, { ...headers, Range: 'bytes=0-0' }, signal);
  const code = res.statusCode || 0;
  let total = -1;
  const cr = res.headers['content-range'];
  if (cr) {
    const m = /bytes\s+\d+-\d+\/(\d+)/i.exec(cr);
    if (m) total = Number(m[1]);
  }
  const acceptRanges = /bytes/i.test(res.headers['accept-ranges'] || '') || code === 206;
  if (total < 0 && code === 200 && res.headers['content-length'] != null) total = Number(res.headers['content-length']);
  const cd = res.headers['content-disposition'] || '';
  res.destroy();
  try { req.destroy(); } catch (_) { /* ignore */ }
  return { total, acceptRanges, status: code, contentDisposition: parseContentDisposition(cd), contentType: res.headers['content-type'] || '' };
}

async function fetchWithRedirect(url, headers, signal) {
  let target = url;
  for (let i = 0; i < 6; i++) {
    const res = await fetch(target, { headers: { 'User-Agent': UA, ...headers }, signal, redirect: 'manual' });
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.get('location')) {
      target = new URL(res.headers.get('location'), target).toString();
      continue;
    }
    return { res, finalUrl: target };
  }
  throw new Error('重定向次数过多');
}

async function fetchBuffer(url, headers, signal) {
  const { res } = await fetchWithRedirect(url, headers, signal);
  if (!res.ok) throw new Error(`资源请求失败 HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function fetchText(url, headers, signal) {
  const buf = await fetchBuffer(url, headers, signal);
  return buf.toString('utf8');
}

function parseMediaPlaylist(text, baseUrl) {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  let key = null, map = null, seq = 0, dur = 0, total = 0;
  const segments = [];
  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) {
      seq = Number(line.split(':')[1]) || 0;
    } else if (line.startsWith('#EXT-X-KEY:')) {
      const method = (/METHOD=([^,]+)/.exec(line) || [])[1];
      const uri = (/URI="([^"]+)"/.exec(line) || [])[1];
      const iv = (/IV=0x([0-9A-Fa-f]+)/.exec(line) || [])[1];
      if (!method || method === 'NONE') key = null;
      else if (method === 'AES-128') {
        key = { method, uri: uri ? new URL(uri, baseUrl).toString() : null, iv: iv ? Buffer.from(iv.padStart(32, '0').slice(-32), 'hex') : null };
      } else throw new Error(`暂不支持此 HLS 加密方式：${method}`);
    } else if (line.startsWith('#EXT-X-MAP:')) {
      const uri = (/URI="([^"]+)"/.exec(line) || [])[1];
      if (uri) map = { uri: new URL(uri, baseUrl).toString() };
    } else if (line.startsWith('#EXTINF:')) {
      dur = parseFloat(line.slice(8)) || 0;
    } else if (!line.startsWith('#')) {
      segments.push({ url: new URL(line, baseUrl).toString(), duration: dur, seq: seq++, done: false });
      total += dur;
      dur = 0;
    }
  }
  return { segments, key, map, total };
}

class DownloadManager extends EventEmitter {
  constructor(store) {
    super();
    this.store = store;
    this.tasks = new Map();
    this.controllers = new Map();
    this.limiter = new RateLimiter();
    this._lastPersist = 0;
    this._restore();
    this.limiter.setKBps(store.settings.speedLimitKB);
    this._timer = setInterval(() => this._tick(), 400);
  }

  _restore() {
    const list = Array.isArray(this.store.data.tasks) ? this.store.data.tasks : [];
    for (const raw of list) {
      if (!raw || !raw.id) continue;
      const t = this._normalize(raw);
      if (['downloading', 'queued', 'starting'].includes(t.status)) t.status = 'paused';
      t.speed = 0; t.eta = -1;
      this.tasks.set(t.id, t);
    }
  }

  _normalize(raw) {
    return {
      id: raw.id || crypto.randomBytes(6).toString('hex'),
      url: raw.url,
      name: raw.name || 'download.bin',
      dir: raw.dir || this.store.settings.downloadDir,
      filePath: raw.filePath || '',
      headers: raw.headers || {},
      referer: raw.referer || '',
      kind: raw.kind === 'hls' ? 'hls' : 'http',
      metric: raw.metric || 'bytes',
      threads: Math.max(1, Math.min(64, Number(raw.threads) || 16)),
      status: raw.status || 'queued',
      total: Number(raw.total) || 0,
      downloaded: Number(raw.downloaded) || 0,
      speed: 0, eta: -1, error: '',
      source: raw.source || '直链',
      createdAt: raw.createdAt || Date.now(),
      completedAt: raw.completedAt || 0,
      speedLimitKB: raw.speedLimitKB || 0,
    };
  }

  list() { return Array.from(this.tasks.values()).map((t) => this.serialize(t)); }

  serialize(t) {
    let exists = false;
    if (t.status === 'completed' && t.filePath) { try { exists = fs.existsSync(t.filePath); } catch (_) { /* ignore */ } }
    return {
      id: t.id, url: t.url, name: t.name, dir: t.dir, filePath: t.filePath, kind: t.kind, metric: t.metric,
      threads: t.threads, status: t.status, total: t.total, downloaded: t.downloaded, speed: t.speed, eta: t.eta,
      error: t.error, source: t.source, createdAt: t.createdAt, completedAt: t.completedAt, exists,
      playable: t.kind === 'hls' || /\.(mp4|m4v|webm|mkv|mov|flv|ts|mp3|m4a|aac|ogg|wav|flac)$/i.test(t.name || ''),
      hasResume: t.status === 'paused' && !!t.filePath && (fs.existsSync(t.filePath + '.part') || fs.existsSync(path.join(t.dir, `.${t.id}.hlsseg`))),
    };
  }

  _emit() {
    this.emit('tasks', this.list());
    this.emit('changed');
  }

  _tick() {
    const now = Date.now();
    let dirty = false;
    for (const t of this.tasks.values()) {
      if (t.status === 'downloading') {
        dirty = true;
        const dt = (now - (t._lastTick || now)) / 1000;
        if (dt > 0.05) {
          const inst = Math.max(0, (t.downloaded - (t._lastBytes || 0)) / dt);
          t.speed = t.speed ? t.speed * 0.6 + inst * 0.4 : inst;
        }
        t._lastTick = now;
        t._lastBytes = t.downloaded;
        if (t.total > 0) t.eta = t.speed > 0.01 ? Math.max(0, Math.round((t.total - t.downloaded) / t.speed)) : -1;
      } else if (t.speed) {
        t.speed = 0; t.eta = -1;
      }
    }
    this.emit('tasks', this.list());
    if (dirty && now - this._lastPersist > 2500) this.persist();
  }

  persist() {
    this._lastPersist = Date.now();
    this.store.data.tasks = Array.from(this.tasks.values()).map((t) => ({
      id: t.id, url: t.url, name: t.name, dir: t.dir, filePath: t.filePath, headers: t.headers, referer: t.referer,
      kind: t.kind, metric: t.metric, threads: t.threads, status: t.status, total: t.total, downloaded: t.downloaded,
      source: t.source, createdAt: t.createdAt, completedAt: t.completedAt,
    }));
    if (this.store.data.tasks.length > 200) this.store.data.tasks = this.store.data.tasks.slice(-200);
    this.store.save();
  }

  updateSettings() {
    this.limiter.setKBps(this.store.settings.speedLimitKB);
    this.pump();
  }

  add(input) {
    const url = String(input.url || '').trim();
    if (!/^https?:\/\//i.test(url)) throw new Error('请输入有效的 http/https 或 m3u8 链接');
    const dir = input.dir || this.store.settings.downloadDir;
    fs.mkdirSync(dir, { recursive: true });
    const kind = input.kind || (/\.m3u8(\?|$)/i.test(url) ? 'hls' : 'http');
    let name = input.name ? sanitizeName(input.name) : nameFromUrl(url);
    if (kind === 'hls') name = sanitizeName(name.replace(/\.m3u8$/i, ''));
    const threads = Math.max(1, Math.min(64, Number(input.threads) || Number(this.store.settings.defaultThreads) || 16));
    const t = this._normalize({
      id: crypto.randomBytes(6).toString('hex'),
      url, name, dir,
      filePath: uniqPath(dir, kind === 'hls' ? (name.endsWith('.ts') ? name : name + '.ts') : name),
      headers: input.headers || {}, referer: input.referer || '',
      kind, threads, status: 'queued', source: input.source || (kind === 'hls' ? 'HLS 流' : '直链'),
      createdAt: Date.now(),
    });
    t.metric = kind === 'hls' ? 'sec' : 'bytes';
    this.tasks.set(t.id, t);
    this.persist();
    this._emit();
    this.pump();
    return this.serialize(t);
  }

  get(id) { return this.tasks.get(id); }

  activeCount() {
    let n = 0;
    for (const t of this.tasks.values()) if (t.status === 'downloading') n++;
    return n;
  }

  pump() {
    const max = Math.max(1, Number(this.store.settings.maxConcurrent) || 3);
    while (this.activeCount() < max) {
      let next = null;
      for (const t of this.tasks.values()) if (t.status === 'queued') { next = t; break; }
      if (!next) break;
      this._start(next);
    }
  }

  _start(task) {
    task.status = 'downloading';
    task.error = '';
    task.speed = 0;
    task._lastTick = Date.now();
    task._lastBytes = task.downloaded;
    const ctrl = new AbortController();
    this.controllers.set(task.id, ctrl);
    this._emit();
    const runner = task.kind === 'hls' ? this._runHls(task, ctrl.signal) : this._runHttp(task, ctrl.signal);
    runner.then(() => {
      if (ctrl.signal.aborted) return;
      task.status = 'completed';
      task.completedAt = Date.now();
      task.speed = 0; task.eta = 0;
      if (task.total > 0) task.downloaded = task.total;
      task._lastBytes = task.downloaded;
      this.controllers.delete(task.id);
      this.persist();
      this._emit();
      this.emit('completed', this.serialize(task));
    }).catch((err) => {
      if (ctrl.signal.aborted || isAbort(err, ctrl.signal)) return;
      task.status = 'error';
      task.error = err?.message || String(err);
      task.speed = 0;
      this.controllers.delete(task.id);
      this.persist();
      this._emit();
      this.emit('failed', this.serialize(task));
      this.pump();
    });
  }

  async _runHttp(task, signal) {
    await fsp.mkdir(task.dir, { recursive: true });
    if (!task.filePath) task.filePath = uniqPath(task.dir, task.name);
    let partPath = task.filePath + '.part';
    let metaPath = task.filePath + '.ylmeta';
    const headers = { ...task.headers };
    if (task.referer && !headers.Referer && !headers.referer) headers.Referer = task.referer;

    let segments = null;
    let total = task.total;
    let acceptRanges = false;

    if (fs.existsSync(metaPath) && fs.existsSync(partPath)) {
      try {
        const meta = JSON.parse(await fsp.readFile(metaPath, 'utf8'));
        if (meta.url === task.url && meta.total > 0 && Array.isArray(meta.segments) && meta.segments.length) {
          segments = meta.segments;
          total = meta.total;
          acceptRanges = true;
        }
      } catch (_) { segments = null; }
    }

    if (!segments) {
      const p = await probeUrl(task.url, headers, signal);
      if (p.status === 403 || p.status === 401 || p.status === 404 || p.status >= 500) {
        throw new Error(`资源不可用（HTTP ${p.status}），直链可能已过期，请重新解析`);
      }
      total = p.total > 0 ? p.total : 0;
      acceptRanges = p.acceptRanges;
      if (p.contentDisposition && (!task.name || task.name === 'download.bin' || task.name.startsWith('download'))) {
        const cdName = sanitizeName(p.contentDisposition);
        if (cdName && cdName !== task.name) {
          task.name = cdName;
          task.filePath = uniqPath(task.dir, task.name);
          partPath = task.filePath + '.part';
          metaPath = task.filePath + '.ylmeta';
        }
      }
      task.total = total;
      const n = acceptRanges && total > 0 ? Math.max(1, Math.min(task.threads, Math.ceil(total / (512 * 1024)) || 1)) : 1;
      if (acceptRanges && total > 0) {
        const chunk = Math.ceil(total / n);
        segments = [];
        for (let i = 0; i < n; i++) {
          const start = i * chunk;
          if (start >= total) break;
          const end = Math.min(total - 1, start + chunk - 1);
          segments.push({ start, end, pos: start });
        }
      } else {
        // unknown size or no range support: single stream
        segments = [{ start: 0, end: total > 0 ? total - 1 : Number.MAX_SAFE_INTEGER, pos: 0, single: true }];
        if (!acceptRanges) task.threads = 1;
      }
      task.downloaded = 0;
      await fsp.writeFile(metaPath, JSON.stringify({ url: task.url, total, segments }), 'utf8').catch(() => {});
    } else {
      task.downloaded = segments.reduce((s, x) => s + (x.pos - x.start), 0);
      task.total = total;
    }

    const fresh = !fs.existsSync(partPath);
    const fd = await fsp.open(partPath, fresh ? 'w+' : 'r+');
    let saveTimer = null;
    const saveMeta = async () => {
      try { await fsp.writeFile(metaPath, JSON.stringify({ url: task.url, total, segments }), 'utf8'); } catch (_) { /* ignore */ }
    };
    try {
      if (fresh && total > 0) await fd.truncate(total);
      let lastSave = Date.now();
      saveTimer = setInterval(() => { if (Date.now() - lastSave > 1500) { lastSave = Date.now(); saveMeta(); } }, 1600);

      const worker = async (seg) => {
        let retries = 0;
        while (seg.pos <= seg.end) {
          if (signal.aborted) return;
          let res;
          try {
            const r = await openStream(task.url, { ...headers, Range: `bytes=${seg.pos}-${seg.end}` }, signal);
            res = r.res;
          } catch (e) {
            if (isAbort(e, signal)) return;
            if (++retries > 4) throw new Error(`下载连接失败：${e.message}`);
            await sleep(400 * retries);
            continue;
          }
          const code = res.statusCode || 0;
          if (![200, 206].includes(code)) {
            res.resume();
            if (code === 403 || code === 401 || code === 410) throw new Error(`直链已失效（HTTP ${code}），请重新解析后再下载`);
            if (++retries > 4) throw new Error(`服务器返回 HTTP ${code}`);
            await sleep(500 * retries);
            continue;
          }
          if (code === 200 && seg.start > 0) { res.destroy(); throw new Error('服务器不支持断点续传'); }
          try {
            for await (let chunk of res) {
              if (signal.aborted) { res.destroy(); return; }
              if (seg.pos + chunk.length > seg.end + 1) chunk = chunk.subarray(0, seg.end + 1 - seg.pos);
              if (!chunk.length) break;
              await this.limiter.consume(chunk.length, signal);
              await writeAll(fd, chunk, seg.pos);
              seg.pos += chunk.length;
              task.downloaded += chunk.length;
              if (seg.pos > seg.end) break;
            }
          } catch (e) {
            if (isAbort(e, signal)) return;
            if (++retries > 4) throw new Error(`下载中断：${e.message}`);
            await sleep(500 * retries);
            continue;
          }
          if (seg.pos <= seg.end) {
            if (++retries > 4) throw new Error('连接提前中断，重试次数已用尽');
            await sleep(300 * retries);
          }
        }
      };

      await Promise.all(segments.map((s) => worker(s)));
      clearInterval(saveTimer);
      if (signal.aborted) {
        await saveMeta();
        await fd.close().catch(() => {});
        return;
      }
      await saveMeta();
      // verify size for ranged downloads
      if (total > 0) {
        const st = await fd.stat();
        if (st.size < total) throw new Error('文件大小校验失败，请重试续传');
      }
      await fd.close();
      let dest = partPath.replace(/\.part$/, '');
      if (fs.existsSync(dest)) dest = uniqPath(path.dirname(dest), path.basename(dest));
      await fsp.rename(partPath, dest);
      task.filePath = dest;
      await fsp.unlink(metaPath).catch(() => {});
      if (total <= 0) task.total = task.downloaded;
      return;
    } catch (e) {
      if (saveTimer) clearInterval(saveTimer);
      await saveMeta();
      try { await fd.close(); } catch (_) { /* ignore */ }
      throw e;
    }
  }

  async _runHls(task, signal) {
    await fsp.mkdir(task.dir, { recursive: true });
    const segDir = path.join(task.dir, `.${task.id}.hlsseg`);
    await fsp.mkdir(segDir, { recursive: true });
    const headers = { ...task.headers };
    if (task.referer && !headers.Referer && !headers.referer) headers.Referer = task.referer;

    if (!task._hls) {
      const manifestUrl = task.url;
      let text = await fetchText(manifestUrl, headers, signal);
      let base = manifestUrl;
      if (/#EXT-X-STREAM-INF/.test(text)) {
        const lines = text.split(/\r?\n/).map((l) => l.trim());
        let best = null;
        for (let i = 0; i < lines.length; i++) {
          const m = /^#EXT-X-STREAM-INF:(.*)$/.exec(lines[i]);
          if (!m) continue;
          const bw = Number((/BANDWIDTH=(\d+)/.exec(m[1]) || [])[1] || 0);
          let j = i + 1;
          while (j < lines.length && (!lines[j] || lines[j].startsWith('#'))) j++;
          if (lines[j]) {
            if (!best || bw > best.bw) best = { bw, url: new URL(lines[j], base).toString() };
          }
        }
        if (!best) throw new Error('无法解析 HLS 主清单');
        base = best.url;
        text = await fetchText(base, headers, signal);
      }
      const parsed = parseMediaPlaylist(text, base);
      if (!parsed.segments.length) throw new Error('HLS 清单中没有可用分片');
      task._hls = { ...parsed, segDir, manifestUrl };
      task.metric = parsed.total > 0 ? 'sec' : 'count';
      task.total = parsed.total > 0 ? parsed.total : parsed.segments.length;
      task.downloaded = 0;
      let nm = (task.name || nameFromUrl(base, 'video')).replace(/\.m3u8$/i, '');
      if (!/\.(ts|mp4|mkv|flv|mov)$/i.test(nm)) nm += '.ts';
      task.name = sanitizeName(nm);
      if (!task.filePath || /\.m3u8$/i.test(task.filePath)) task.filePath = uniqPath(task.dir, task.name);
    }

    const h = task._hls;
    const segs = h.segments;
    let pending = [];
    task.downloaded = 0;
    for (let i = 0; i < segs.length; i++) {
      const f = path.join(segDir, String(i).padStart(5, '0') + '.ts');
      if (fs.existsSync(f) && fs.statSync(f).size > 0) segs[i].done = true;
      else segs[i].done = false;
      if (segs[i].done) task.downloaded += h.total > 0 ? (segs[i].duration || 0) : 1;
      else pending.push(i);
    }

    let keyBuf = null;
    if (h.key && h.key.method === 'AES-128' && h.key.uri) {
      keyBuf = await fetchBuffer(h.key.uri, headers, signal);
    }

    let cursor = 0;
    const retry = async (fn) => {
      let err;
      for (let i = 0; i < 4; i++) {
        if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        try { return await fn(); } catch (e) {
          if (isAbort(e, signal)) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
          err = e; await sleep(400 * (i + 1));
        }
      }
      throw err;
    };

    const worker = async () => {
      while (true) {
        if (signal.aborted) return;
        const idx = cursor++;
        if (idx >= pending.length) return;
        const segIndex = pending[idx];
        const seg = segs[segIndex];
        const data = await retry(async () => {
          const buf = await fetchBuffer(seg.url, headers, signal);
          if (keyBuf) {
            const iv = h.key.iv ? h.key.iv : (() => { const b = Buffer.alloc(16); b.writeUInt32BE(seg.seq >>> 0, 12); return b; })();
            const decipher = crypto.createDecipheriv('aes-128-cbc', keyBuf, iv);
            return Buffer.concat([decipher.update(buf), decipher.final()]);
          }
          return buf;
        });
        const f = path.join(segDir, String(segIndex).padStart(5, '0') + '.ts');
        await fsp.writeFile(f + '.tmp', data);
        await fsp.rename(f + '.tmp', f);
        task.downloaded += h.total > 0 ? (seg.duration || 0) : 1;
      }
    };
    const n = Math.max(1, Math.min(task.threads || 8, 8, pending.length || 1));
    await Promise.all(Array.from({ length: n }, worker));
    if (signal.aborted) return;

    const merging = task.filePath + '.merging';
    const out = fs.createWriteStream(merging);
    const writeChunk = (buf) => new Promise((res, rej) => { out.write(buf, (err) => (err ? rej(err) : res())); });
    try {
      if (h.map && h.map.uri) {
        await writeChunk(await fetchBuffer(h.map.uri, headers, signal));
      }
      for (let i = 0; i < segs.length; i++) {
        const b = await fsp.readFile(path.join(segDir, String(i).padStart(5, '0') + '.ts'));
        await writeChunk(b);
      }
    } finally {
      await new Promise((res, rej) => { out.end(() => res()); out.on('error', rej); });
    }
    if (fs.existsSync(task.filePath)) task.filePath = uniqPath(path.dirname(task.filePath), path.basename(task.filePath));
    await fsp.rename(merging, task.filePath);
    await fsp.rm(segDir, { recursive: true, force: true }).catch(() => {});
    if (h.total <= 0) task.total = segs.length;
  }

  pause(id) {
    const t = this.tasks.get(id);
    if (!t) return;
    if (t.status === 'downloading') {
      const c = this.controllers.get(id);
      if (c) c.abort();
      this.controllers.delete(id);
      t.status = 'paused';
      t.speed = 0; t.eta = -1;
      if (t.kind === 'http' && t.filePath) {
        const metaPath = t.filePath + '.ylmeta';
        // best-effort: let in-flight worker flush its meta on next tick; also write current segment state if available
        void metaPath;
      }
      this.persist();
      this._emit();
      this.pump();
    } else if (t.status === 'queued') {
      t.status = 'paused';
      this._emit();
    }
  }

  resume(id) {
    const t = this.tasks.get(id);
    if (!t) return;
    if (['paused', 'error'].includes(t.status)) {
      t.status = 'queued';
      t.error = '';
      this._emit();
      this.pump();
    }
  }

  async cancel(id) {
    const t = this.tasks.get(id);
    if (!t) return;
    const c = this.controllers.get(id);
    if (c) c.abort();
    this.controllers.delete(id);
    this.tasks.delete(id);
    try {
      if (t.filePath) {
        await fsp.unlink(t.filePath + '.part').catch(() => {});
        await fsp.unlink(t.filePath + '.ylmeta').catch(() => {});
        await fsp.unlink(t.filePath + '.merging').catch(() => {});
        if (t.kind === 'hls') await fsp.rm(path.join(t.dir, `.${t.id}.hlsseg`), { recursive: true, force: true }).catch(() => {});
      }
    } catch (_) { /* ignore */ }
    this.persist();
    this._emit();
    this.pump();
  }

  async remove(id, deleteFile) {
    const t = this.tasks.get(id);
    if (!t) return;
    if (deleteFile && t.status === 'completed' && t.filePath) {
      await fsp.unlink(t.filePath).catch(() => {});
    }
    await this.cancel(id);
  }

  async shutdown() {
    clearInterval(this._timer);
    for (const [id, c] of this.controllers) {
      const t = this.tasks.get(id);
      if (t) t.status = 'paused';
      c.abort();
    }
    this.controllers.clear();
    // give workers a moment to flush meta
    await sleep(250);
    this.persist();
  }
}

module.exports = { DownloadManager, UA };
