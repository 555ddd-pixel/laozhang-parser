'use strict';
const path = require('path');
const fs = require('fs');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

function sanitizeName(name, fallback = 'download.bin') {
  let n = String(name || '').replace(/[\r\n\t]/g, ' ').trim();
  n = n.replace(/[\\/:*?"<>|]/g, '_').replace(/[. ]+$/g, '');
  if (!n) n = fallback;
  if (n.length > 180) {
    const ext = path.extname(n).slice(0, 16);
    n = n.slice(0, 180 - ext.length) + ext;
  }
  return n;
}

function uniqPath(dir, name) {
  let target = path.join(dir, name);
  if (!fs.existsSync(target)) return target;
  const ext = path.extname(name);
  const base = ext ? name.slice(0, -ext.length) : name;
  for (let i = 1; i < 9999; i++) {
    target = path.join(dir, `${base} (${i})${ext}`);
    if (!fs.existsSync(target)) return target;
  }
  return path.join(dir, `${base} (${Date.now()})${ext}`);
}

function parseContentDisposition(cd) {
  if (!cd) return '';
  let m = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  if (m) {
    try { return decodeURIComponent(m[1].trim().replace(/^"|"$/g, '')); } catch (_) { /* ignore */ }
  }
  m = /filename="?([^";]+)"?/i.exec(cd);
  if (m) {
    try { return decodeURIComponent(m[1].trim()); } catch (_) { return m[1].trim(); }
  }
  return '';
}

function nameFromUrl(url, fallback = 'download.bin') {
  try {
    const u = new URL(url);
    let base = decodeURIComponent(path.posix.basename(u.pathname || ''));
    if (!base || !base.includes('.')) {
      const cd = u.searchParams.get('filename') || u.searchParams.get('name') || u.searchParams.get('file');
      if (cd) base = decodeURIComponent(cd);
    }
    return sanitizeName(base || fallback, fallback);
  } catch (_) {
    return fallback;
  }
}

const MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime', '.flv': 'video/x-flv', '.ts': 'video/mp2t', '.m2ts': 'video/mp2t',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.aac': 'audio/aac', '.m3u8': 'application/vnd.apple.mpegurl',
  '.pdf': 'application/pdf', '.zip': 'application/zip', '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json',
};

function mimeFor(file) {
  return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function isMediaUrl(url, contentType = '') {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('video/') || ct.includes('audio/') || ct.includes('mpegurl') || ct.includes('dash+xml')) return true;
  const u = String(url || '').toLowerCase().split('?')[0].split('#')[0];
  return /\.(mp4|m4v|webm|mkv|mov|flv|m3u8|mp3|m4a|aac|ogg|wav|flac)$/.test(u);
}

function isNetdiskLink(url) {
  return /pan\.quark\.cn|drive\.uc\.cn|fast\.uc\.cn|pan\.baidu\.com|aliyundrive\.com|alipan\.com|pan\.xunlei\.com|123pan\.com|123684\.com|lanzou|weiyun\.com|cloud\.189\.cn|ctfile\.com|feijipan\.com|guangya|caiyun\.139\.com|mypikpak\.com|t\.cn|pan\.uc\.cn/i.test(String(url || ''));
}

function cleanUrl(s) {
  return String(s || '').trim().replace(/[)\]}>，。,;；"']+$/g, '');
}

function extractUrls(text) {
  const re = /(https?:\/\/[^\s<>"'，。；）】]+)/g;
  const out = [];
  const seen = new Set();
  let m;
  while ((m = re.exec(String(text || '')))) {
    const u = cleanUrl(m[1]);
    if (u && !seen.has(u)) { seen.add(u); out.push(u); }
  }
  return out;
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

module.exports = { UA, sanitizeName, uniqPath, parseContentDisposition, nameFromUrl, mimeFor, isMediaUrl, isNetdiskLink, cleanUrl, extractUrls, sleep };
