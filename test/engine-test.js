'use strict';
/* 本地端到端自测：多线程下载 / 断点续传 / HLS AES-128 / Range 流媒体 / 取消清理 */
const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { DownloadManager } = require('../src/main/downloader');
const { StreamServer } = require('../src/main/stream-server');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'laozhang-test-'));
const results = [];
function ok(name, cond, extra = '') {
  results.push({ name, cond, extra });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeStore(dir) {
  return {
    settings: { downloadDir: dir, maxConcurrent: 2, defaultThreads: 4, speedLimitKB: 0, notifyOnDone: false },
    data: { tasks: [], settings: {} },
    save() {},
  };
}

function sha256File(f) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(f);
    s.on('data', (d) => h.update(d));
    s.on('end', () => resolve(h.digest('hex')));
    s.on('error', reject);
  });
}

function waitFor(manager, pred, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      const t = manager.list().find(pred);
      if (t) { clearInterval(iv); resolve(t); }
      else if (Date.now() - t0 > timeout) { clearInterval(iv); reject(new Error('waitFor timeout')); }
    }, 120);
  });
}

async function main() {
  // ---------- 准备测试资源 ----------
  const FILE_SIZE = 3 * 1024 * 1024 + 12345;
  const fileData = crypto.randomBytes(FILE_SIZE);
  const fileHash = crypto.createHash('sha256').update(fileData).digest('hex');
  const smallData = Buffer.from('hello-laozhang-direct-download'.repeat(3000));

  // HLS 资源
  const SEG_COUNT = 6;
  const key = crypto.randomBytes(16);
  const iv = crypto.randomBytes(16);
  const segs = [];
  for (let i = 0; i < SEG_COUNT; i++) {
    const plain = crypto.randomBytes(80 * 1024 + i * 137);
    const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
    const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
    segs.push({ plain, enc });
  }
  const hlsPlain = Buffer.concat(segs.map((s) => s.plain));

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/file.bin') {
      const range = req.headers.range;
      const m = range && /bytes=(\d+)-(\d*)/.exec(range);
      if (m) {
        const start = Number(m[1]);
        const end = m[2] === '' ? FILE_SIZE - 1 : Math.min(Number(m[2]), FILE_SIZE - 1);
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${FILE_SIZE}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': 'application/octet-stream',
        });
        // 分块慢速发送，便于测试暂停
        let pos = start;
        const CH = 64 * 1024;
        const pump = () => {
          if (res.destroyed) return;
          if (pos > end) return res.end();
          const chunk = fileData.subarray(pos, Math.min(end + 1, pos + CH));
          pos += chunk.length;
          const okWrite = res.write(chunk);
          setTimeout(pump, 12);
          return okWrite;
        };
        pump();
      } else {
        res.writeHead(200, { 'Content-Length': FILE_SIZE, 'Content-Type': 'application/octet-stream' });
        res.end(fileData);
      }
      return;
    }
    if (u.pathname === '/small.txt') {
      res.writeHead(200, { 'Content-Length': smallData.length, 'Content-Type': 'text/plain' });
      res.end(smallData);
      return;
    }
    if (u.pathname === '/hls/master.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\nmedia.m3u8\n');
      return;
    }
    if (u.pathname === '/hls/media.m3u8') {
      let out = '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:4\n#EXT-X-MEDIA-SEQUENCE:0\n';
      out += `#EXT-X-KEY:METHOD=AES-128,URI="key.bin",IV=0x${iv.toString('hex')}\n`;
      for (let i = 0; i < SEG_COUNT; i++) out += `#EXTINF:4.0,\nseg${i}.ts\n`;
      out += '#EXT-X-ENDLIST\n';
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end(out);
      return;
    }
    if (u.pathname === '/hls/key.bin') { res.writeHead(200); res.end(key); return; }
    const sm = /^\/hls\/seg(\d+)\.ts$/.exec(u.pathname);
    if (sm) { res.writeHead(200, { 'Content-Type': 'video/mp2t' }); res.end(segs[Number(sm[1])].enc); return; }
    res.writeHead(404); res.end('not found');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  // ---------- 测试 1：多线程分段下载 ----------
  const dir1 = path.join(TMP, 't1');
  const store = makeStore(dir1);
  const mgr = new DownloadManager(store);
  const task1 = mgr.add({ url: `${base}/file.bin`, name: 'big.bin', threads: 4, source: '测试' });
  const done1 = await waitFor(mgr, (t) => t.id === task1.id && ['completed', 'error'].includes(t.status));
  ok('多线程下载完成', done1.status === 'completed', `${done1.status} ${done1.error || ''}`);
  ok('分段下载文件哈希一致', done1.status === 'completed' && (await sha256File(done1.filePath)) === fileHash, `线程=${done1.threads} 大小=${done1.total}`);
  ok('无残留 .part / .ylmeta', !fs.existsSync(done1.filePath + '.part') && !fs.existsSync(done1.filePath + '.ylmeta'));

  // ---------- 测试 2：下载中暂停 → 续传完成 ----------
  const dir2 = path.join(TMP, 't2');
  const store2 = makeStore(dir2);
  const mgr2 = new DownloadManager(store2);
  const task2 = mgr2.add({ url: `${base}/file.bin`, name: 'resume.bin', threads: 4 });
  await waitFor(mgr2, (t) => t.id === task2.id && t.downloaded > FILE_SIZE * 0.15);
  mgr2.pause(task2.id);
  await waitFor(mgr2, (t) => t.id === task2.id && t.status === 'paused');
  await sleep(300);
  const paused2 = mgr2.list().find((t) => t.id === task2.id);
  ok('暂停后保留断点数据', paused2.hasResume && paused2.downloaded > 0 && paused2.downloaded < FILE_SIZE, `已下载 ${paused2.downloaded}`);

  // 模拟程序重启：新 manager 从持久化数据恢复
  const persisted = store2.data.tasks;
  const store2b = makeStore(dir2);
  store2b.data.tasks = JSON.parse(JSON.stringify(persisted));
  const mgr2b = new DownloadManager(store2b);
  const restored = mgr2b.list().find((t) => t.id === task2.id);
  ok('重启后任务恢复为已暂停', restored && restored.status === 'paused' && restored.hasResume);
  mgr2b.resume(task2.id);
  const done2 = await waitFor(mgr2b, (t) => t.id === task2.id && ['completed', 'error'].includes(t.status));
  ok('重启后续传完成', done2.status === 'completed', `${done2.status} ${done2.error || ''}`);
  ok('续传文件哈希一致', done2.status === 'completed' && (await sha256File(done2.filePath)) === fileHash);

  // ---------- 测试 3：HLS AES-128 分片合并 ----------
  const dir3 = path.join(TMP, 't3');
  const store3 = makeStore(dir3);
  const mgr3 = new DownloadManager(store3);
  const task3 = mgr3.add({ url: `${base}/hls/master.m3u8`, name: '视频测试', threads: 4 });
  ok('m3u8 自动识别为 HLS', task3.kind === 'hls');
  const done3 = await waitFor(mgr3, (t) => t.id === task3.id && ['completed', 'error'].includes(t.status));
  ok('HLS 下载合并完成', done3.status === 'completed', `${done3.status} ${done3.error || ''}`);
  if (done3.status === 'completed') {
    const merged = await fsp.readFile(done3.filePath);
    ok('HLS 解密拼接内容一致', merged.equals(hlsPlain), `长度 ${merged.length}/${hlsPlain.length}`);
    ok('HLS 临时分片目录已清理', !fs.existsSync(path.join(dir3, `.${task3.id}.hlsseg`)));
  }

  // ---------- 测试 4：流媒体 Range 服务 ----------
  const stream = new StreamServer(mgr);
  await stream.start();
  const url1 = stream.urlFor(done1.id);
  const r1 = await fetch(url1, { headers: { Range: 'bytes=100-199' } });
  const buf1 = Buffer.from(await r1.arrayBuffer());
  ok('流媒体服务返回 206 Partial Content', r1.status === 206 && /bytes 100-199\//.test(r1.headers.get('content-range') || ''), `status=${r1.status}`);
  ok('流媒体 Range 数据正确', buf1.equals(fileData.subarray(100, 200)));
  const stream3 = new StreamServer(mgr3);
  await stream3.start();
  const r2 = await fetch(stream3.urlFor(task3.id));
  const buf2 = Buffer.from(await r2.arrayBuffer());
  ok('已完成 HLS 文件可播放', r2.status === 200 && buf2.equals(hlsPlain), `status=${r2.status} len=${buf2.length}/${hlsPlain.length} ct=${r2.headers.get('content-type')}`);

  // ---------- 测试 5：取消清理 ----------
  const dir4 = path.join(TMP, 't4');
  const store4 = makeStore(dir4);
  const mgr4 = new DownloadManager(store4);
  const task4 = mgr4.add({ url: `${base}/file.bin`, name: 'cancel.bin', threads: 4 });
  await waitFor(mgr4, (t) => t.id === task4.id && t.downloaded > 100000);
  const t4 = mgr4.get(task4.id);
  const partPath = t4.filePath + '.part';
  await mgr4.cancel(task4.id);
  await sleep(300);
  ok('取消任务后清理残留文件', !fs.existsSync(partPath) && mgr4.list().every((t) => t.id !== task4.id));

  // ---------- 测试 6：单线程 unknown size ----------
  const dir5 = path.join(TMP, 't5');
  const store5 = makeStore(dir5);
  const mgr5 = new DownloadManager(store5);
  const task5 = mgr5.add({ url: `${base}/small.txt`, name: 'small.txt', threads: 8 });
  const done5 = await waitFor(mgr5, (t) => t.id === task5.id && ['completed', 'error'].includes(t.status));
  ok('小文件下载完成', done5.status === 'completed' && (await sha256File(done5.filePath)) === crypto.createHash('sha256').update(smallData).digest('hex'), `${done5.status} ${done5.error || ''} threads=${done5.threads}`);

  // 结束
  await mgr.shutdown(); await mgr2.shutdown(); await mgr2b.shutdown(); await mgr3.shutdown(); await mgr4.shutdown(); await mgr5.shutdown();
  stream.server.close();
  stream3.server.close();
  server.close();
  const failed = results.filter((r) => !r.cond);
  console.log(`\n===== 自测结果：${results.length - failed.length}/${results.length} 通过 =====`);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) { /* ignore */ }
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('TEST CRASH:', e); process.exit(2); });
