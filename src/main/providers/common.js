'use strict';
const { UA } = require('../util');

const BROWSER_HEADERS = {
  'user-agent': UA,
  'accept': 'application/json, text/plain, */*',
  'accept-language': 'zh-CN,zh;q=0.9',
};

async function requestJson(url, opts = {}, timeout = 20000) {
  let res;
  try {
    res = await fetch(url, { ...opts, headers: { ...BROWSER_HEADERS, ...(opts.headers || {}) }, signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    if (e?.name === 'TimeoutError') throw new Error('解析接口请求超时，请检查网络或代理设置');
    throw new Error(`无法连接解析接口：${e?.cause?.code || e?.message || e}`);
  }
  const text = await res.text();
  if (res.status === 403) throw new Error('解析接口拒绝访问（HTTP 403），可能需要更新 Cookie 或触发了风控');
  let j;
  try { j = JSON.parse(text); } catch (_) {
    if (/^\s*</.test(text)) throw new Error('接口返回了网页而不是数据，登录态可能失效或需要更新 Cookie');
    throw new Error(`接口返回无法解析的内容（HTTP ${res.status}）`);
  }
  return j;
}

function deepFind(obj, keys, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 7) return undefined;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  const vals = Array.isArray(obj) ? obj : Object.values(obj);
  for (const v of vals) {
    if (v && typeof v === 'object') {
      const r = deepFind(v, keys, depth + 1);
      if (r !== undefined) return r;
    }
  }
  return undefined;
}

function apiError(j, fallback) {
  if (!j || typeof j !== 'object') return new Error(fallback || '解析失败');
  const code = j.code;
  const msg = j.message || j.msg || j.error || j.detail || '';
  const map = {
    41006: '分享不存在或已失效',
    41008: '提取码错误',
    41010: '分享已过期或已被取消',
    41004: '缺少访问凭证，请在「设置 → 账号凭证」中填写 Cookie',
    31001: '请求参数错误',
  };
  const text = msg ? `${msg}${code !== undefined ? `（${code}）` : ''}` : (map[code] || fallback || `接口错误 ${code || ''}`);
  return new Error(text);
}

function okJson(j, fallback) {
  if (!j || typeof j !== 'object') throw new Error(fallback || '解析失败');
  if (j.code !== undefined && Number(j.code) !== 0) throw apiError(j, fallback);
  if (j.status !== undefined && Number(j.status) >= 400 && Number(j.code) !== 0) throw apiError(j, fallback);
  return j;
}

function extractShareId(url) {
  try {
    const u = new URL(url);
    const m = /\/s\/([0-9A-Za-z_-]+)/.exec(u.pathname || '');
    return m ? m[1] : '';
  } catch (_) { return ''; }
}

function extractPasscode(text) {
  const s = String(text || '');
  let m = /[?&#](?:pwd|passcode|password)=([0-9A-Za-z]{4,8})/i.exec(s);
  if (m) return m[1];
  m = /(?:提取码|密码|访问码|pwd)\s*[:：]?\s*([0-9A-Za-z]{4,8})/i.exec(s);
  if (m) return m[1];
  return '';
}

function cookieHeaderToObject(cookie) {
  const out = {};
  for (const part of String(cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

module.exports = { requestJson, deepFind, apiError, okJson, extractShareId, extractPasscode, cookieHeaderToObject, BROWSER_HEADERS };
