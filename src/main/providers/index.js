'use strict';
const quark = require('./quark');
const uc = require('./uc');
const { extractUrls, isNetdiskLink } = require('../util');

const PROVIDERS = { quark, uc };

function detectProvider(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host === 'pan.quark.cn' || host.endsWith('.pan.quark.cn')) return 'quark';
    if (host === 'drive.uc.cn' || host === 'fast.uc.cn' || host === 'pan.uc.cn' || host.endsWith('.uc.cn')) return 'uc';
  } catch (_) { /* ignore */ }
  return null;
}

const UNSUPPORTED_HINTS = {
  'pan.baidu.com': '百度网盘',
  'aliyundrive.com': '阿里云盘',
  'alipan.com': '阿里云盘',
  'pan.xunlei.com': '迅雷云盘',
  '123pan.com': '123 云盘',
  '123684.com': '123 云盘',
  'lanzou': '蓝奏云',
  'weiyun.com': '腾讯微云',
  'cloud.189.cn': '天翼云盘',
  'ctfile.com': '城通网盘',
  'feijipan.com': '小飞机网盘',
  'caiyun.139.com': '移动云盘',
  'mypikpak.com': 'PikPak',
};

function unsupportedName(url) {
  const low = String(url || '').toLowerCase();
  for (const [k, v] of Object.entries(UNSUPPORTED_HINTS)) if (low.includes(k)) return v;
  return '该网盘';
}

async function parseCustom(url, settings) {
  if (!settings.customParserUrl) return null;
  const method = (settings.customParserMethod || 'POST').toUpperCase();
  let target = settings.customParserUrl.trim();
  let body;
  if (method === 'GET') {
    target += (target.includes('?') ? '&' : '?') + 'url=' + encodeURIComponent(url);
  } else {
    const tpl = settings.customParserBody || '{"url":"{{url}}"}';
    body = tpl.replace(/\{\{url\}\}/g, url.replace(/\\/g, '\\\\').replace(/"/g, '\\"'));
  }
  let headers = {};
  try { headers = settings.customParserHeaders ? JSON.parse(settings.customParserHeaders) : {}; } catch (_) { headers = {}; }
  if (method !== 'GET') headers['content-type'] = headers['content-type'] || 'application/json';
  let res;
  try {
    res = await fetch(target, { method, headers, body, signal: AbortSignal.timeout(25000) });
  } catch (e) {
    throw new Error(`自定义解析接口请求失败：${e?.message || e}`);
  }
  const text = await res.text();
  let j;
  try { j = JSON.parse(text); } catch (_) { throw new Error(`自定义解析接口返回的不是 JSON（HTTP ${res.status}）`); }
  let list = null;
  if (Array.isArray(j)) list = j;
  else if (Array.isArray(j.files)) list = j.files;
  else if (Array.isArray(j.data)) list = j.data;
  else if (j.data && Array.isArray(j.data.files)) list = j.data.files;
  else if (Array.isArray(j.list)) list = j.list;
  if (!list) {
    // 单条 {url, name}
    const single = j.url || j.download_url || j.dlink || (j.data && (j.data.url || j.data.download_url));
    if (single) list = [{ name: j.name || j.title || '', url: single, size: j.size || 0 }];
  }
  if (!list) throw new Error('自定义解析接口返回格式无法识别（需要 files 数组或 url 字段）');
  const files = [];
  for (const it of list) {
    const dl = it.url || it.download_url || it.dlink || it.link;
    if (!dl) continue;
    files.push({
      name: it.name || it.title || it.file_name || 'download.bin',
      size: Number(it.size) || 0,
      isDir: false,
      ref: { provider: 'direct', url: dl, headers: it.headers || {} },
    });
  }
  if (!files.length) throw new Error('自定义解析接口未返回有效下载地址');
  return { provider: 'custom', providerName: '自定义解析', title: j.title || '解析结果', files, warnings: [] };
}

async function parse(input, settings) {
  const text = String(input || '').trim();
  if (!text) throw new Error('请粘贴分享链接或直链');
  const urls = extractUrls(text);
  const url = urls[0] || text;
  if (!/^https?:\/\//i.test(url)) throw new Error('未识别到有效链接');

  const pid = detectProvider(url);
  if (pid) {
    const provider = PROVIDERS[pid];
    const r = await provider.parse(url, '', settings);
    return { ...r, requestUrl: url };
  }

  if (/\.m3u8(\?|$)/i.test(url) || isNetdiskLink(url)) {
    if (isNetdiskLink(url)) {
      const c = await parseCustom(text, settings);
      if (c) return c;
      throw new Error(`暂未内置${unsupportedName(url)}解析。可在「设置 → 自定义解析接口」接入解析服务，或直接粘贴文件直链 / m3u8 流地址`);
    }
  }

  // 第三方直链：探测一下基本信息
  const c = await parseCustom(text, settings);
  if (c) return c;

  let name = '';
  let size = 0;
  let ct = '';
  try {
    const r = await fetch(url, { method: 'GET', headers: { Range: 'bytes=0-0', 'User-Agent': require('../util').UA }, signal: AbortSignal.timeout(12000), redirect: 'follow' });
    ct = r.headers.get('content-type') || '';
    const cr = r.headers.get('content-range');
    if (cr) { const m = /\/(\d+)$/.exec(cr); if (m) size = Number(m[1]); }
    else size = Number(r.headers.get('content-length')) || 0;
    const cd = r.headers.get('content-disposition') || '';
    const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(cd);
    if (m) { try { name = decodeURIComponent(m[1] || m[2]); } catch (_) { name = m[1] || m[2]; } }
    try { await r.body?.cancel(); } catch (_) { /* ignore */ }
  } catch (e) {
    throw new Error(`无法访问该链接：${e?.message || e}`);
  }
  if (!name) {
    const { nameFromUrl } = require('../util');
    name = nameFromUrl(url);
  }
  const isHls = /\.m3u8(\?|$)/i.test(url) || /mpegurl/i.test(ct);
  return {
    provider: 'direct',
    providerName: isHls ? 'HLS 流地址' : '直链地址',
    title: name,
    requestUrl: url,
    files: [{
      name: isHls ? name.replace(/\.m3u8$/i, '') + '.ts' : name,
      size,
      isDir: false,
      ref: { provider: 'direct', url, kind: isHls ? 'hls' : 'http' },
    }],
    warnings: [],
  };
}

async function resolve(ref, settings) {
  if (!ref) throw new Error('缺少文件引用');
  if (ref.provider === 'direct') return { url: ref.url, headers: ref.headers || {}, kind: ref.kind };
  const provider = PROVIDERS[ref.provider];
  if (!provider) throw new Error(`未知解析来源：${ref.provider}`);
  const r = await provider.resolveDownload(ref, settings);
  return { ...r, kind: 'http' };
}

module.exports = { parse, resolve, detectProvider, PROVIDERS };
