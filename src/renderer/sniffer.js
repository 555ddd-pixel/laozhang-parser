'use strict';
const $ = (id) => document.getElementById(id);
const view = $('view');
const addr = $('addr');
let items = [];
let currentTitle = '';
let lastPage = '';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36';

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hide');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hide'), 2400);
}

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtBytes(n) {
  n = Number(n) || 0;
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 10 ? 1 : 2)} ${units[i]}`;
}

function mediaLabel(url, ct) {
  const m = /\.(m3u8|mp4|flv|webm|mov|mkv|mp3|m4a|aac|wav|ogg)(\?|$)/i.exec(url || '');
  if (m) return m[1].toUpperCase();
  const t = String(ct || '');
  if (/mpegurl/i.test(t)) return 'M3U8';
  if (/video\/mp4/i.test(t)) return 'MP4';
  if (/quicktime/i.test(t)) return 'MOV';
  if (/webm/i.test(t)) return 'WEBM';
  if (/x-flv/i.test(t)) return 'FLV';
  if (/audio\//i.test(t)) return 'AUDIO';
  return 'MEDIA';
}

function shortTime(ts) {
  const d = new Date(ts);
  const p = (x) => String(x).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; }
}

function render() {
  const list = $('list');
  $('count').textContent = String(items.length);
  $('countFoot').textContent = items.length ? `已捕获 ${items.length} 条` : '';
  if (!items.length) {
    list.innerHTML = `<div class="empty">还没有捕获到媒体资源<br>试着打开一个视频页面并点击播放</div>`;
    return;
  }
  list.innerHTML = items.map((it) => {
    const type = mediaLabel(it.url, it.contentType);
    const isHls = type === 'M3U8';
    const pageHost = hostOf(it.page);
    return `<div class="s-item" data-id="${esc(it.id)}">
      <div class="s-top">
        <span class="s-type ${isHls ? 'hls' : ''}">${esc(type)}</span>
        <span class="s-size">${it.size ? fmtBytes(it.size) : ''}</span>
        <span class="s-time">${shortTime(it.time)}</span>
      </div>
      <div class="s-url" title="${esc(it.url)}">${esc(it.url)}</div>
      <div class="s-foot">
        <span class="s-page" title="${esc(it.page)}">${pageHost ? '来自 ' + esc(pageHost) : ''}</span>
        <button class="s-btn" data-dl="${esc(it.id)}">
          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14"/></svg>
          下载
        </button>
      </div>
    </div>`;
  }).join('');
}

function syncNav() {
  try {
    $('btnBack').disabled = !view.canGoBack();
    $('btnFwd').disabled = !view.canGoForward();
  } catch (_) { /* ignore */ }
}

function reportPage() {
  try {
    const url = view.getURL();
    if (url) lastPage = url;
    const id = view.getWebContentsId();
    window.snifferAPI.setPage(url || lastPage || '', id);
  } catch (_) { /* ignore */ }
}

function navigate(input) {
  let u = String(input || '').trim();
  if (!u) return;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(u)) {
    if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(u)) u = 'https://' + u;
    else u = 'https://www.bing.com/search?q=' + encodeURIComponent(u);
  }
  try { view.loadURL(u); } catch (e) { toast('无法打开该地址：' + (e.message || e)); }
}

try {
  view.setUserAgent(UA);
} catch (_) { /* ignore */ }

$('btnGo').addEventListener('click', () => navigate(addr.value));
addr.addEventListener('keydown', (e) => { if (e.key === 'Enter') navigate(addr.value); });
$('btnBack').addEventListener('click', () => { try { if (view.canGoBack()) view.goBack(); } catch (_) {} });
$('btnFwd').addEventListener('click', () => { try { if (view.canGoForward()) view.goForward(); } catch (_) {} });
$('btnReload').addEventListener('click', () => { try { view.reload(); } catch (_) {} });
$('btnClear').addEventListener('click', () => { items = []; render(); });
$('list').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-dl]');
  if (!btn) return;
  const it = items.find((x) => x.id === btn.dataset.dl);
  if (!it) return;
  btn.disabled = true;
  btn.textContent = '已提交…';
  window.snifferAPI.download({ url: it.url, page: it.page || lastPage, contentType: it.contentType, title: currentTitle });
});

view.addEventListener('did-start-loading', () => { $('statusPill').textContent = '加载中…'; });
view.addEventListener('did-stop-loading', () => {
  $('statusPill').textContent = '就绪';
  try { addr.value = view.getURL(); } catch (_) { /* ignore */ }
  syncNav();
  reportPage();
});
view.addEventListener('did-navigate', (e) => { addr.value = e.url || ''; syncNav(); reportPage(); });
view.addEventListener('did-navigate-in-page', (e) => { if (e.isMainFrame !== false) { addr.value = e.url || ''; syncNav(); reportPage(); } });
view.addEventListener('page-title-updated', (e) => { currentTitle = e.title || ''; });
view.addEventListener('did-fail-load', (e) => {
  if (e.isMainFrame === false) return;
  if (e.errorCode === -3) return;
  $('statusPill').textContent = '加载失败';
  toast(`页面加载失败：${e.errorDescription || e.errorCode}`);
});
view.addEventListener('dom-ready', () => { syncNav(); reportPage(); });

window.snifferAPI.onMedia((item) => {
  if (!item || !item.url) return;
  items = [item, ...items.filter((x) => x.url !== item.url)].slice(0, 150);
  render();
});

window.snifferAPI.onDownloaded((res) => {
  if (res && res.ok) {
    toast('已加入老张的解析器下载队列');
    $('statusText').textContent = '任务已提交到主程序下载管理，可切回主窗口查看进度。';
  } else {
    toast('加入下载失败：' + ((res && res.error) || '未知错误'));
  }
});

window.addEventListener('contextmenu', (e) => e.preventDefault());
