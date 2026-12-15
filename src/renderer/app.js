'use strict';
/* global jsQR */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  download: '<path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 20h16"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/><path d="M12 3v3"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.7-.7-.7-2.7z"/>',
  bookmark: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M4.2 4.2l2.1 2.1m11.4 11.4 2.1 2.1M2 12h3m14 0h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  spark: '<path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>',
  clipboard: '<rect x="8" y="3" width="8" height="4" rx="1"/><path d="M8 5H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  layers: '<path d="M12 3 3 8l9 5 9-5z"/><path d="M3 13l9 5 9-5"/>',
  zap: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM17 17h4v4h-4z"/>',
  github: '<path d="M8 6 2 12l6 6M16 6l6 6-6 6"/>',
  folder: '<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  pause: '<path d="M8 4v16M16 4v16"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-9h.01"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5-9 9"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1.5-1.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M10 6H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>',
  file: '<path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 9.5 4.2 4.2 0 0 1 17.5 18z"/>',
};

function ic(name) {
  return `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.file}</svg>`;
}

function initIcons() {
  $$('[data-ic]').forEach((el) => { el.innerHTML = ic(el.dataset.ic); el.style.display = 'inline-flex'; });
}

const state = {
  page: 'home',
  settings: null,
  tasks: [],
  filter: 'all',
  taskSig: '',
  parseResult: null,
  selected: new Set(),
  sniffed: [],
  library: { bookmarks: [], history: [] },
  qrText: '',
  extractedLinks: [],
  ghUrls: [],
  exportTaskId: null,
  exportFormat: 'curl',
};

const PAGE_META = {
  home: ['工作台', '多网盘解析 · 多线程下载 · 资源嗅探，一站完成'],
  downloads: ['下载管理', '查看进度、暂停续传、边下边播与命令导出'],
  sniff: ['资源嗅探', '内置浏览器自动捕获网页媒体资源，一键下载'],
  tools: ['工具箱', '二维码识别 · 批量链接提取 · GitHub 加速测速'],
  library: ['书签与历史', '管理常用链接与解析、下载记录'],
  settings: ['设置', '下载参数、账号凭证与自定义解析接口'],
};

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function cleanErr(e) {
  let m = (e && e.message) || String(e);
  m = m.replace(/^Error invoking remote method '[^']+':\s*/i, '');
  m = m.replace(/^(Error|TypeError|Error:)\s*:\s*/i, '');
  m = m.replace(/^Error:\s*/i, '');
  return m;
}

function fmtBytes(n) {
  n = Number(n);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
}

function fmtSpeed(n) { return `${fmtBytes(n)}/s`; }

function fmtEta(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return `${sec} 秒`;
  if (sec < 3600) return `${Math.floor(sec / 60)} 分 ${sec % 60} 秒`;
  return `${Math.floor(sec / 3600)} 小时 ${Math.floor((sec % 3600) / 60)} 分`;
}

function fmtDur(sec) {
  sec = Math.max(0, Number(sec) || 0);
  if (sec < 60) return `${sec.toFixed(1)} 秒`;
  if (sec < 3600) return `${Math.floor(sec / 60)} 分 ${Math.round(sec % 60)} 秒`;
  return `${Math.floor(sec / 3600)} 小时 ${Math.round((sec % 3600) / 60)} 分`;
}

function fmtTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const p = (x) => String(x).padStart(2, '0');
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  if (sameDay) return hm;
  return `${d.getMonth() + 1}-${d.getDate()} ${hm}`;
}

function pctOf(t) {
  if (t.status === 'completed') return 100;
  if (t.total > 0) return Math.max(0, Math.min(100, (t.downloaded / t.total) * 100));
  return 0;
}

let toastSeq = 0;
function showToast(message, type = 'info') {
  const box = $('#toasts');
  if (!box || !message) return;
  if (box.children.length >= 4) box.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const iconName = type === 'success' ? 'check' : type === 'error' ? 'alert' : 'info';
  el.innerHTML = `<span class="t-ic">${ic(iconName)}</span><span class="t-msg"></span>`;
  el.querySelector('.t-msg').textContent = String(message);
  box.appendChild(el);
  const id = ++toastSeq;
  setTimeout(() => {
    if (id && el.isConnected) {
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    }
  }, type === 'error' ? 5200 : 3200);
}

/* ==================== 导航 / 主题 ==================== */
function switchPage(page) {
  if (!PAGE_META[page]) return;
  state.page = page;
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${page}`));
  const [title, sub] = PAGE_META[page];
  $('#pageTitle').textContent = title;
  $('#pageSub').textContent = sub;
  $('#content').scrollTop = 0;
  if (page === 'downloads') renderDownloads();
  if (page === 'library') loadLibrary();
  if (page === 'sniff') renderSniff();
}

function applyTheme() {
  const pref = state.settings?.theme || 'dark';
  let resolved = pref;
  if (pref === 'system') resolved = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = resolved;
  const btn = $('#btnTheme');
  if (btn) btn.innerHTML = `<span data-ic>${ic(resolved === 'dark' ? 'sun' : 'moon')}</span>`;
}

function updateTopStats() {
  const active = state.tasks.filter((t) => t.status === 'downloading');
  const speed = active.reduce((s, t) => s + (t.speed || 0), 0);
  const hlsOnly = active.length > 0 && active.every((t) => t.kind === 'hls');
  if ($('#sideSpeed')) $('#sideSpeed').textContent = hlsOnly ? `${active.length} 个 HLS 任务` : fmtSpeed(speed);
  if ($('#sideActive')) $('#sideActive').textContent = `${active.length} 个任务`;
  const badge = $('#navActive');
  if (badge) {
    badge.textContent = String(active.length);
    badge.classList.toggle('hidden', active.length === 0);
  }
}

/* ==================== 工作台 ==================== */
function renderHomeActive() {
  const box = $('#homeActive');
  if (!box) return;
  const list = state.tasks.filter((t) => t.status === 'downloading' || t.status === 'queued' || (t.status === 'paused' && t.hasResume)).slice(0, 4);
  if (!list.length) {
    box.innerHTML = `<div class="empty-block"><b>暂无进行中的任务</b>在上方粘贴链接即可开始解析下载</div>`;
    return;
  }
  box.innerHTML = list.map((t) => {
    const p = pctOf(t);
    const right = t.status === 'downloading'
      ? (t.kind === 'hls' ? `分片下载 ${Math.round(p)}%` : `${fmtSpeed(t.speed)} · ${Math.round(p)}%`)
      : t.status === 'paused' ? '已暂停' : '排队中';
    return `<div class="mini-task" data-mini="${t.id}">
      <span class="file-ic">${esc(extLabel(t))}</span>
      <span class="mt-name" title="${esc(t.name)}">${esc(t.name)}</span>
      <span class="mini-bar"><i style="width:${p}%"></i></span>
      <span class="mt-speed">${esc(right)}</span>
    </div>`;
  }).join('');
}

function extLabel(t) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(t.name || '');
  if (m) return m[1].toUpperCase();
  return t.kind === 'hls' ? 'HLS' : 'FILE';
}

function fileIconLabel(name) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(name || '');
  return m ? m[1].toUpperCase() : 'FILE';
}

function renderParseResult() {
  const card = $('#parseCard');
  const r = state.parseResult;
  if (!r) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  $('#parseProvider').textContent = r.providerName || '解析结果';
  $('#parseTitle').textContent = r.title || '解析结果';
  const count = r.files.length;
  const totalSize = r.files.reduce((s, f) => s + (Number(f.size) || 0), 0);
  $('#parseMeta').textContent = `${count} 个文件${totalSize > 0 ? ` · 共 ${fmtBytes(totalSize)}` : ''}`;
  $('#parseError').classList.add('hidden');
  const warn = $('#parseWarn');
  if (r.warnings && r.warnings.length) { warn.textContent = '提示：' + r.warnings.join('；'); warn.classList.remove('hidden'); } else warn.classList.add('hidden');

  if (!count) {
    $('#parseFiles').innerHTML = `<div class="empty-mini">未找到可下载文件，请检查链接或提取码</div>`;
    updateSelectedButton();
    return;
  }
  $('#parseFiles').innerHTML = r.files.map((f, i) => {
    const sel = state.selected.has(i);
    return `<div class="file-row ${sel ? 'selected' : ''}" data-idx="${i}">
      <input type="checkbox" ${sel ? 'checked' : ''} data-check="${i}">
      <span class="file-ic">${esc(fileIconLabel(f.name))}</span>
      <span class="file-name" title="${esc(f.name)}">${esc(f.name)}</span>
      <span class="file-size">${f.size ? fmtBytes(f.size) : '—'}</span>
      <button class="btn tiny primary" data-dl="${i}">${ic('download')} 下载</button>
    </div>`;
  }).join('');
  updateSelectedButton();
}

function updateSelectedButton() {
  const n = state.selected.size;
  const btn = $('#btnDownloadSelected');
  btn.disabled = n === 0;
  btn.innerHTML = `<span data-ic>${ic('download')}</span>下载选中${n ? `（${n}）` : ''}`;
}

async function doParse(textArg) {
  const text = (textArg !== undefined ? textArg : $('#parseInput').value).trim();
  if (!text) { showToast('请先粘贴分享链接或直链', 'error'); return; }
  const btn = $('#btnParse');
  btn.disabled = true;
  const old = btn.innerHTML;
  btn.innerHTML = `<span data-ic>${ic('refresh')}</span>解析中…`;
  $('#parseCard').classList.add('hidden');
  try {
    const res = await api.invoke('parser:parse', text);
    state.parseResult = res;
    state.selected = new Set(res.files.map((_, i) => i));
    renderParseResult();
    $('#parseCard').classList.remove('hidden');
    loadLibrary();
    if (!res.files.length) showToast('解析完成，但没有可下载的文件', 'info');
    else showToast(`解析成功：${res.providerName} · ${res.files.length} 个文件`, 'success');
  } catch (e) {
    state.parseResult = null;
    const card = $('#parseCard');
    card.classList.remove('hidden');
    $('#parseProvider').textContent = '解析失败';
    $('#parseTitle').textContent = '未能获取链接内容';
    $('#parseMeta').textContent = '';
    $('#parseFiles').innerHTML = '';
    $('#parseWarn').classList.add('hidden');
    const errEl = $('#parseError');
    errEl.textContent = cleanErr(e);
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = old;
  }
}

async function downloadOne(i, btn) {
  const f = state.parseResult?.files?.[i];
  if (!f) return;
  if (btn) { btn.disabled = true; btn.textContent = '获取中…'; }
  try {
    await api.invoke('downloads:addParsed', { file: f, providerName: state.parseResult.providerName });
    const base = f.name.split('/').filter(Boolean).pop() || f.name;
    showToast(`已加入下载：${base}`, 'success');
  } catch (e) {
    showToast(`加入下载失败：${cleanErr(e)}`, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = `${ic('download')} 下载`; }
  }
}

async function downloadSelected() {
  const r = state.parseResult;
  if (!r) return;
  const indices = Array.from(state.selected).sort((a, b) => a - b);
  if (!indices.length) { showToast('请先勾选要下载的文件', 'info'); return; }
  const btn = $('#btnDownloadSelected');
  btn.disabled = true;
  let ok = 0; const errors = [];
  for (let k = 0; k < indices.length; k++) {
    const f = r.files[indices[k]];
    btn.innerHTML = `<span data-ic>${ic('refresh')}</span>正在加入 ${k + 1}/${indices.length}…`;
    try {
      await api.invoke('downloads:addParsed', { file: f, providerName: r.providerName });
      ok++;
    } catch (e) {
      errors.push(`${f.name.split('/').pop()}：${cleanErr(e)}`);
    }
  }
  btn.disabled = false;
  updateSelectedButton();
  if (ok) showToast(`已加入 ${ok} 个下载任务，可在「下载管理」查看`, 'success');
  if (errors.length) showToast(`有 ${errors.length} 个文件失败：${errors[0]}`, 'error');
}

/* ==================== 下载管理 ==================== */
function filteredTasks() {
  const f = state.filter;
  return state.tasks.filter((t) => {
    if (f === 'all') return true;
    if (f === 'downloading') return t.status === 'downloading' || t.status === 'queued';
    return t.status === f;
  }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function taskActionsHtml(t) {
  const b = (action, label, icon, cls = 'subtle') => `<button class="btn tiny ${cls}" data-action="${action}" data-id="${t.id}">${icon ? ic(icon) + ' ' : ''}${label}</button>`;
  const parts = [];
  const canPlay = ['completed', 'downloading', 'paused', 'error'].includes(t.status) && (t.playable || t.kind === 'hls');
  if (canPlay) parts.push(b('play', '播放', 'play', 'primary'));
  if (t.status === 'downloading') parts.push(b('pause', '暂停', 'pause'));
  if (t.status === 'paused' || t.status === 'error') parts.push(b('resume', '继续', 'play', 'primary'));
  if (t.status === 'downloading' || t.status === 'queued' || t.status === 'paused' || t.status === 'error') parts.push(b('cancel', '取消', 'x', 'subtle'));
  if (t.status === 'completed') {
    parts.push(b('openfile', '打开', 'external'));
    parts.push(b('opendir', '目录', 'folder'));
  } else if (t.status !== 'completed') {
    parts.push(b('opendir', '目录', 'folder'));
  }
  parts.push(b('export', '导出', 'copy'));
  if (t.status === 'completed') parts.push(b('remove', '移除', 'trash', 'subtle danger-text'));
  if (t.status === 'error') parts.push(b('remove', '移除', 'trash', 'subtle danger-text'));
  return parts.join('');
}

function taskStatusText(t) {
  if (t.kind === 'hls') {
    const total = t.total > 0 ? fmtDur(t.total) : '—';
    const got = fmtDur(t.downloaded);
    if (t.status === 'downloading') return `HLS 分片下载中 · ${got} / ${total}`;
    if (t.status === 'paused') return `已暂停 · ${got} / ${total}`;
    if (t.status === 'queued') return '排队等待中';
    if (t.status === 'completed') return `已完成 · ${total} · ${fmtTime(t.completedAt)}`;
    if (t.status === 'error') return `失败：${t.error || '未知错误'}`;
  }
  if (t.status === 'downloading') {
    const size = t.total > 0 ? `${fmtBytes(t.downloaded)} / ${fmtBytes(t.total)}` : fmtBytes(t.downloaded);
    const eta = t.eta >= 0 ? ` · 剩余 ${fmtEta(t.eta)}` : '';
    return `${size} · ${fmtSpeed(t.speed)}${eta}`;
  }
  if (t.status === 'paused') return `已暂停 · ${fmtBytes(t.downloaded)}${t.hasResume ? ' · 已保留分片，可断点续传' : ''}`;
  if (t.status === 'queued') return '排队等待中';
  if (t.status === 'completed') return `已完成 · ${fmtBytes(t.total || t.downloaded)} · ${fmtTime(t.completedAt)}`;
  if (t.status === 'error') return `失败：${t.error || '未知错误'}`;
  return t.status;
}

function taskCardHtml(t) {
  return `<div class="task-card" data-task="${t.id}">
    <div class="task-top">
      <div class="task-ext">${esc(extLabel(t))}</div>
      <div class="task-info">
        <div class="task-name" title="${esc(t.name)}">${esc(t.name)}</div>
        <div class="task-sub"><span class="src-badge">${esc(t.source)}</span><span>${t.threads} 线程</span><span>${t.kind === 'hls' ? 'HLS 流' : 'HTTP 直链'}</span><span>${fmtTime(t.createdAt)}</span></div>
      </div>
      <div class="task-right">${taskActionsHtml(t)}</div>
    </div>
    <div class="task-progress">
      <div class="bar"><div class="bar-fill"></div></div>
      <div class="task-pct">0%</div>
    </div>
    <div class="task-statusline"><span class="st-main"></span></div>
  </div>`;
}

function updateTaskDom(t) {
  const el = document.querySelector(`.task-card[data-task="${t.id}"]`);
  if (!el) return;
  const p = pctOf(t);
  const fill = el.querySelector('.bar-fill');
  if (fill) {
    fill.style.width = `${p}%`;
    fill.className = 'bar-fill' + (t.status === 'paused' ? ' paused' : t.status === 'error' ? ' error' : t.status === 'completed' ? ' done' : '');
  }
  const pct = el.querySelector('.task-pct');
  if (pct) pct.textContent = `${p < 100 && t.status === 'downloading' ? p.toFixed(1) : Math.round(p)}%`;
  const st = el.querySelector('.st-main');
  if (st) {
    st.textContent = t.status === 'error' ? taskStatusText(t) : (t.status === 'downloading' && t.kind !== 'hls' ? `${fmtBytes(t.downloaded)} / ${t.total > 0 ? fmtBytes(t.total) : '未知'} · ${fmtSpeed(t.speed)}${t.eta >= 0 ? ` · 剩余 ${fmtEta(t.eta)}` : ''}` : taskStatusText(t));
    st.className = 'st-main' + (t.status === 'error' ? ' err' : t.status === 'completed' ? ' ok' : '');
  }
}

function renderDownloads() {
  const box = $('#taskList');
  if (!box) return;
  const list = filteredTasks();
  const sig = list.map((t) => `${t.id}:${t.status}:${t.name}:${t.source}`).join('|');
  if (sig === state.taskSig && box.children.length) {
    list.forEach(updateTaskDom);
    return;
  }
  state.taskSig = sig;
  if (!list.length) {
    const label = { all: '还没有下载任务', downloading: '当前没有正在下载的任务', paused: '没有暂停中的任务', completed: '还没有已完成的任务', error: '没有出错的任务' }[state.filter] || '暂无任务';
    box.innerHTML = `<div class="empty-block"><b>${label}</b>在工作台粘贴链接并解析，即可创建下载任务</div>`;
    return;
  }
  box.innerHTML = list.map(taskCardHtml).join('');
  list.forEach(updateTaskDom);
}

function setTasks(list) {
  state.tasks = Array.isArray(list) ? list : [];
  updateTopStats();
  renderHomeActive();
  renderDownloads();
}

function openPlayer(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  state.playerTaskId = id;
  $('#playerTitle').textContent = t.name;
  const v = $('#playerVideo');
  v.src = `http://127.0.0.1:${state.streamPort || 0}/play/${id}`;
  $('#playerFoot').textContent = t.status === 'completed'
    ? '正在播放本地文件 · 支持拖动进度'
    : '边下边播：仅可播放已下载完成的部分（MP4 需 moov 位于文件前部；HLS 需合并完成后播放）';
  $('#playerModal').classList.remove('hidden');
  v.play().catch(() => {});
}

async function openPlayerById(id) {
  try {
    const info = await api.invoke('app:streamInfo');
    state.streamPort = info?.port || 0;
  } catch (_) { /* ignore */ }
  const t = state.tasks.find((x) => x.id === id);
  if (t && t.status === 'completed') {
    // 已完成文件也可直接播放
  }
  openPlayer(id);
}

function closePlayer() {
  const v = $('#playerVideo');
  try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) { /* ignore */ }
  $('#playerModal').classList.add('hidden');
  state.playerTaskId = null;
}

async function openExport(id) {
  state.exportTaskId = id;
  state.exportFormat = 'curl';
  $$('#exportTabs .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.format === 'curl'));
  await refreshExport();
  $('#exportModal').classList.remove('hidden');
}

async function refreshExport() {
  if (!state.exportTaskId) return;
  const txt = await api.invoke('downloads:export', { id: state.exportTaskId, format: state.exportFormat });
  $('#exportText').value = txt || '';
}

async function handleTaskAction(action, id) {
  const t = state.tasks.find((x) => x.id === id);
  try {
    if (action === 'pause') await api.invoke('downloads:pause', id);
    else if (action === 'resume') await api.invoke('downloads:resume', id);
    else if (action === 'cancel') {
      if (t && (t.status === 'downloading' || t.status === 'paused')) {
        if (!window.confirm(`取消任务「${t.name}」？\n已下载的分片将被清理，此操作不可恢复。`)) return;
      }
      await api.invoke('downloads:cancel', id);
      showToast('任务已取消', 'info');
    } else if (action === 'play') await openPlayerById(id);
    else if (action === 'opendir') await api.invoke('downloads:openDir', id);
    else if (action === 'openfile') {
      const r = await api.invoke('downloads:openFile', id);
      if (r && !r.ok) showToast(r.error || '无法打开文件', 'error');
    } else if (action === 'export') await openExport(id);
    else if (action === 'remove') {
      await api.invoke('downloads:remove', { id, deleteFile: false });
      showToast('已移除任务记录', 'info');
    }
  } catch (e) {
    showToast(cleanErr(e), 'error');
  }
}

/* ==================== 嗅探页 ==================== */
function mediaLabel(url, contentType) {
  const m = /\.(m3u8|mp4|flv|webm|mov|mkv|mp3|m4a|aac|wav|ogg)(\?|$)/i.exec(url || '');
  if (m) return m[1].toUpperCase();
  const ct = String(contentType || '');
  if (/mpegurl/i.test(ct)) return 'M3U8';
  if (/video\/mp4/i.test(ct)) return 'MP4';
  if (/quicktime/i.test(ct)) return 'MOV';
  if (/webm/i.test(ct)) return 'WEBM';
  if (/x-flv/i.test(ct)) return 'FLV';
  if (/audio\//i.test(ct)) return 'AUDIO';
  return 'MEDIA';
}

function renderSniff() {
  const box = $('#sniffList');
  if (!box) return;
  const list = state.sniffed || [];
  if (!list.length) {
    box.innerHTML = `<div class="empty-block"><b>还没有捕获到资源</b>点击上方「打开嗅探浏览器」，访问视频页面并开始播放，资源会自动出现在这里</div>`;
    return;
  }
  box.innerHTML = list.slice(0, 60).map((it) => {
    let host = '';
    try { host = new URL(it.page || it.url).hostname; } catch (_) { host = ''; }
    return `<div class="sniff-item">
      <span class="sniff-type">${esc(mediaLabel(it.url, it.contentType))}</span>
      <div class="sniff-main">
        <div class="sniff-url" title="${esc(it.url)}">${esc(it.url)}</div>
        <div class="sniff-meta">${it.size ? fmtBytes(it.size) + ' · ' : ''}${host ? '来源 ' + esc(host) + ' · ' : ''}${fmtTime(it.time)}</div>
      </div>
      <div class="sniff-actions">
        <button class="btn tiny subtle" data-sniff-copy="${esc(it.id)}">${ic('copy')} 复制</button>
        <button class="btn tiny primary" data-sniff-download="${esc(it.id)}">${ic('download')} 下载</button>
      </div>
    </div>`;
  }).join('');
}

async function downloadSniffItem(it) {
  if (!it) return;
  try {
    await api.invoke('sniffer:downloadFromMain', { url: it.url, page: it.page, contentType: it.contentType, title: '' });
    showToast(`已加入下载：${mediaLabel(it.url, it.contentType)} 资源`, 'success');
  } catch (e) {
    showToast(`下载失败：${cleanErr(e)}`, 'error');
  }
}

/* ==================== 工具箱 ==================== */
function showQrResult(text) {
  const box = $('#qrResult');
  box.classList.remove('hidden');
  if (!text) {
    $('#qrText').textContent = '未识别到二维码，请尝试更清晰、完整的图片。';
    $('#btnQrParse').classList.add('hidden');
    state.qrText = '';
    return;
  }
  state.qrText = text;
  $('#qrText').textContent = text;
  const isUrl = /^https?:\/\//i.test(text.trim());
  $('#btnQrParse').classList.toggle('hidden', !isUrl);
}

async function decodeQrBlob(blob) {
  if (!blob) return;
  try {
    const bmp = await createImageBitmap(blob);
    const canvas = $('#qrCanvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const max = 560;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    canvas.classList.remove('hidden');
    $('#qrPlaceholder').classList.add('hidden');
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
    if (code && code.data) {
      showQrResult(code.data);
      showToast('识别成功', 'success');
    } else {
      showQrResult('');
      showToast('未识别到二维码', 'error');
    }
  } catch (e) {
    showToast(`图片读取失败：${e.message || e}`, 'error');
  }
}

function renderExtractedLinks() {
  const box = $('#linkResult');
  if (!state.extractedLinks.length) { box.innerHTML = `<div class="empty-mini">未提取到链接</div>`; return; }
  box.innerHTML = state.extractedLinks.map((u, i) => `<div class="link-item">
    <span class="u" title="${esc(u)}">${esc(u)}</span>
    <button class="btn tiny subtle" data-link-copy="${i}">${ic('copy')}</button>
    <button class="btn tiny primary" data-link-parse="${i}">解析</button>
  </div>`).join('');
}

function localExtractUrls(text) {
  const out = []; const seen = new Set();
  const re = /https?:\/\/[^\s<>"'，。；）】]+/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    const u = m[0].replace(/[)\]}>，。,;；"']+$/g, '');
    if (u && !seen.has(u)) { seen.add(u); out.push(u); }
  }
  return out;
}

function getMirrors() {
  const list = (state.settings?.githubMirrors || []).slice();
  const input = String($('#ghInput')?.value || '').trim();
  return { list, input };
}

function renderGhInitial() {
  const box = $('#ghResult');
  if (box) box.innerHTML = `<div class="empty-mini">输入 GitHub 链接后点击「生成并测速」</div>`;
}

async function ghGenerateAndTest() {
  const raw = $('#ghInput').value.trim();
  if (!/^https?:\/\//i.test(raw)) { showToast('请输入有效的 GitHub 链接', 'error'); return; }
  const mirrors = (state.settings?.githubMirrors || []).map((m) => m.trim()).filter(Boolean);
  const targets = [{ label: '直连', prefix: '' }].concat(mirrors.map((m) => ({ label: m, prefix: m.endsWith('/') ? m : m + '/' })));
  state.ghUrls = targets.map((t) => (t.prefix ? t.prefix + raw : raw));
  const box = $('#ghResult');
  box.innerHTML = targets.map((t, i) => `<div class="gh-item" data-gh-row="${i}">
    <span class="u" title="${esc(state.ghUrls[i])}">${esc(t.prefix ? t.prefix + '…' : '直连 GitHub')}</span>
    <span class="lat" data-gh-lat="${i}">测速中…</span>
    <button class="btn tiny subtle" data-gh-copy="${i}">${ic('copy')}</button>
  </div>`).join('');
  await Promise.all(targets.map(async (t, i) => {
    let r;
    if (!t.prefix) {
      // 直连不测速（国内通常不可达），仅展示
      const el = box.querySelector(`[data-gh-lat="${i}"]`);
      if (el) { el.textContent = '原始链接'; el.className = 'lat'; }
      return;
    }
    try { r = await api.invoke('github:test', { mirror: t.prefix }); } catch (e) { r = { ok: false, error: cleanErr(e) }; }
    const el = box.querySelector(`[data-gh-lat="${i}"]`);
    if (el) {
      if (r.ok) { el.textContent = `${r.ms} ms`; el.className = 'lat ok'; }
      else { el.textContent = r.status ? `HTTP ${r.status}` : (r.error || '失败'); el.className = 'lat bad'; }
    }
  }));
}

/* ==================== 书签与历史 ==================== */
async function loadLibrary() {
  try {
    const r = await api.invoke('library:get');
    state.library = { bookmarks: r.bookmarks || [], history: r.history || [] };
    if (state.page === 'library') renderLibrary();
    if (state.page === 'home') renderBookmarksMaybe();
  } catch (_) { /* ignore */ }
}

function renderBookmarksMaybe() { /* 占位：首页不展示书签 */ }

function renderLibrary() {
  const bl = $('#bookmarkList');
  const hl = $('#historyList');
  if (!bl || !hl) return;
  const bms = state.library.bookmarks || [];
  bl.innerHTML = bms.length ? bms.map((b) => `<div class="lib-item">
    <span class="lib-kind">书签</span>
    <div class="lib-main"><div class="lib-title">${esc(b.title || b.url)}</div><div class="lib-sub" title="${esc(b.url)}">${esc(b.url)}</div></div>
    <span class="lib-time">${fmtTime(b.time)}</span>
    <button class="btn tiny primary" data-bm-parse="${esc(b.id)}">解析</button>
    <button class="btn tiny subtle" data-bm-del="${esc(b.id)}">${ic('trash')}</button>
  </div>`).join('') : `<div class="empty-mini">还没有书签，解析结果或手动添加都可以保存</div>`;

  const hs = state.library.history || [];
  hl.innerHTML = hs.length ? hs.map((h) => `<div class="lib-item">
    <span class="lib-kind ${h.kind === 'download' ? 'download' : 'parse'}">${h.kind === 'download' ? '下载' : '解析'}</span>
    <div class="lib-main"><div class="lib-title">${esc(h.title || h.url)}</div><div class="lib-sub" title="${esc(h.url)}">${esc(h.url)}</div></div>
    <span class="lib-time">${fmtTime(h.time)}</span>
    <button class="btn tiny subtle" data-hist-parse="${esc(h.id)}">填入</button>
  </div>`).join('') : `<div class="empty-mini">暂无历史记录</div>`;
}

/* ==================== 设置 ==================== */
function loadSettingsToForm(s) {
  if (!s) return;
  const val = (id, v) => { const el = $(id); if (el) el.value = v ?? ''; };
  const chk = (id, v) => { const el = $(id); if (el) el.checked = !!v; };
  val('#setDownloadDir', s.downloadDir);
  val('#setMaxConcurrent', s.maxConcurrent);
  val('#setDefaultThreads', s.defaultThreads);
  val('#setSpeedLimit', s.speedLimitKB);
  val('#setTheme', s.theme);
  chk('#setCloseToTray', s.closeToTray);
  chk('#setClipboardWatch', s.clipboardWatch);
  chk('#setNotify', s.notifyOnDone);
  val('#setQuarkCookie', s.quarkCookie);
  val('#setUcCookie', s.ucCookie);
  val('#setCustomParserUrl', s.customParserUrl);
  val('#setCustomParserMethod', s.customParserMethod || 'POST');
  val('#setCustomParserHeaders', s.customParserHeaders);
  val('#setCustomParserBody', s.customParserBody || '{"url":"{{url}}"}');
  val('#setGithubMirrors', (s.githubMirrors || []).join('\n'));
}

async function saveSettings() {
  const intVal = (sel, def, min, max) => {
    let n = parseInt($(sel).value, 10);
    if (!Number.isFinite(n)) n = def;
    return Math.max(min, Math.min(max, n));
  };
  const patch = {
    downloadDir: $('#setDownloadDir').value.trim(),
    maxConcurrent: intVal('#setMaxConcurrent', 3, 1, 10),
    defaultThreads: intVal('#setDefaultThreads', 16, 1, 64),
    speedLimitKB: intVal('#setSpeedLimit', 0, 0, 1000000),
    theme: $('#setTheme').value,
    closeToTray: $('#setCloseToTray').checked,
    clipboardWatch: $('#setClipboardWatch').checked,
    notifyOnDone: $('#setNotify').checked,
    quarkCookie: $('#setQuarkCookie').value.trim(),
    ucCookie: $('#setUcCookie').value.trim(),
    customParserUrl: $('#setCustomParserUrl').value.trim(),
    customParserMethod: $('#setCustomParserMethod').value,
    customParserHeaders: $('#setCustomParserHeaders').value.trim(),
    customParserBody: $('#setCustomParserBody').value,
    githubMirrors: $('#setGithubMirrors').value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
  };
  if (!patch.downloadDir) { showToast('下载目录不能为空', 'error'); return; }
  try {
    const s = await api.invoke('settings:set', patch);
    state.settings = s;
    applyTheme();
    loadSettingsToForm(s);
    showToast('设置已保存', 'success');
  } catch (e) {
    showToast(`保存失败：${cleanErr(e)}`, 'error');
  }
}

/* ==================== 事件绑定 ==================== */
function bindGlobal() {
  api.on('downloads:update', (list) => setTasks(list));
  api.on('toast', (p) => { if (p && p.message) showToast(p.message, p.type || 'info'); });
  api.on('sniffer:item', (item) => {
    if (!item) return;
    state.sniffed = [item, ...state.sniffed.filter((x) => x.url !== item.url)].slice(0, 120);
    if (state.page === 'sniff') renderSniff();
  });
  api.on('clipboard:link', (p) => {
    if (!p || !p.url) return;
    const input = $('#parseInput');
    if (input && !input.value.trim()) {
      input.value = p.text || p.url;
      showToast('已从剪贴板捕获链接，点击「解析链接」即可开始', 'info');
    } else if (input) {
      showToast(`剪贴板发现新链接：${p.url.slice(0, 60)}…`, 'info');
    }
  });
}

function bindNav() {
  $$('.nav-item').forEach((b) => b.addEventListener('click', () => switchPage(b.dataset.page)));
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (g) switchPage(g.dataset.goto);
  });
  $('#btnTheme').addEventListener('click', async () => {
    const cur = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      state.settings = await api.invoke('settings:set', { theme: cur });
      applyTheme();
      const sel = $('#setTheme'); if (sel) sel.value = cur;
    } catch (e) { showToast(cleanErr(e), 'error'); }
  });
  $('#btnTopSniff').addEventListener('click', () => api.invoke('sniffer:open'));
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (state.settings?.theme === 'system') applyTheme();
  });
}

function bindHome() {
  $('#btnParse').addEventListener('click', () => doParse());
  $('#parseInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doParse(); }
  });
  $('#btnParsePaste').addEventListener('click', async () => {
    try {
      const t = await api.invoke('clipboard:read');
      if (t && t.trim()) { $('#parseInput').value = t.trim(); $('#parseInput').focus(); showToast('已粘贴剪贴板内容', 'info'); }
      else showToast('剪贴板为空', 'info');
    } catch (e) { showToast(cleanErr(e), 'error'); }
  });
  $('#btnParseClear').addEventListener('click', () => {
    $('#parseInput').value = '';
    state.parseResult = null;
    $('#parseCard').classList.add('hidden');
    $('#parseInput').focus();
  });
  $('#btnSelectAll').addEventListener('click', () => {
    if (!state.parseResult) return;
    const n = state.parseResult.files.length;
    if (state.selected.size === n) state.selected = new Set();
    else state.selected = new Set(state.parseResult.files.map((_, i) => i));
    renderParseResult();
  });
  $('#btnDownloadSelected').addEventListener('click', downloadSelected);
  $('#btnBookmarkResult').addEventListener('click', async () => {
    if (!state.parseResult) return;
    const url = state.parseResult.requestUrl || $('#parseInput').value.trim();
    try {
      await api.invoke('library:addBookmark', { title: state.parseResult.title, url });
      showToast('已保存为书签', 'success');
      loadLibrary();
    } catch (e) { showToast(cleanErr(e), 'error'); }
  });
  $('#parseFiles').addEventListener('click', (e) => {
    const dl = e.target.closest('[data-dl]');
    if (dl) { downloadOne(Number(dl.dataset.dl), dl); return; }
    const row = e.target.closest('.file-row');
    if (!row) return;
    if (e.target.matches('input[type="checkbox"]')) return;
    const idx = Number(row.dataset.idx);
    if (!Number.isFinite(idx)) return;
    if (state.selected.has(idx)) state.selected.delete(idx); else state.selected.add(idx);
    row.classList.toggle('selected', state.selected.has(idx));
    const cb = row.querySelector('input[type="checkbox"]');
    if (cb) cb.checked = state.selected.has(idx);
    updateSelectedButton();
  });
  $('#parseFiles').addEventListener('change', (e) => {
    const cb = e.target.closest('[data-check]');
    if (!cb) return;
    const idx = Number(cb.dataset.check);
    if (cb.checked) state.selected.add(idx); else state.selected.delete(idx);
    const row = cb.closest('.file-row');
    if (row) row.classList.toggle('selected', cb.checked);
    updateSelectedButton();
  });
  $('#homeActive').addEventListener('click', (e) => {
    const m = e.target.closest('[data-mini]');
    if (m) switchPage('downloads');
  });
}

function bindDownloads() {
  $('#taskFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    state.filter = b.dataset.filter;
    $$('#taskFilters .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    state.taskSig = '';
    renderDownloads();
  });
  $('#taskList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]');
    if (!b) return;
    handleTaskAction(b.dataset.action, b.dataset.id);
  });
  $('#btnDownloadDir').addEventListener('click', async () => {
    try {
      const r = await api.invoke('downloads:openDownloadDir');
      if (r && !r.ok) showToast(r.error || '无法打开下载目录', 'error');
    } catch (e) { showToast(cleanErr(e), 'error'); }
  });
}

function bindSniff() {
  $('#btnOpenSniff').addEventListener('click', () => api.invoke('sniffer:open'));
  $('#btnClearSniffed').addEventListener('click', async () => {
    if (!state.sniffed.length) return;
    if (!window.confirm('清空所有已捕获的资源记录？')) return;
    await api.invoke('sniffer:clear');
    state.sniffed = [];
    renderSniff();
  });
  $('#sniffList').addEventListener('click', async (e) => {
    const dl = e.target.closest('[data-sniff-download]');
    const cp = e.target.closest('[data-sniff-copy]');
    if (dl) {
      const it = state.sniffed.find((x) => x.id === dl.dataset.sniffDownload);
      await downloadSniffItem(it);
    } else if (cp) {
      const it = state.sniffed.find((x) => x.id === cp.dataset.sniffCopy);
      if (it) { await api.invoke('clipboard:write', it.url); showToast('链接已复制', 'success'); }
    }
  });
}

function bindTools() {
  // 二维码
  const drop = $('#qrDrop');
  drop.addEventListener('click', () => $('#qrFile').click());
  $('#btnQrChoose').addEventListener('click', () => $('#qrFile').click());
  $('#qrFile').addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f) decodeQrBlob(f); e.target.value = ''; });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.style.borderColor = 'var(--accent)'; });
  drop.addEventListener('dragleave', () => { drop.style.borderColor = ''; });
  drop.addEventListener('drop', (e) => {
    e.preventDefault(); drop.style.borderColor = '';
    const f = e.dataTransfer?.files?.[0];
    if (f && f.type.startsWith('image/')) decodeQrBlob(f); else showToast('请拖入图片文件', 'error');
  });
  document.addEventListener('paste', (e) => {
    if (state.page !== 'tools') return;
    const items = e.clipboardData?.items || [];
    for (const it of items) {
      if (it.type && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) { e.preventDefault(); decodeQrBlob(f); return; }
      }
    }
  });
  $('#btnQrPasteTip').addEventListener('click', () => showToast('截图后在工具箱页面按 Ctrl+V 即可粘贴识别；也可以把图片拖进识别框', 'info'));
  $('#btnQrCopy').addEventListener('click', async () => {
    if (!state.qrText) return;
    await api.invoke('clipboard:write', state.qrText);
    showToast('已复制二维码内容', 'success');
  });
  $('#btnQrParse').addEventListener('click', () => {
    if (!state.qrText) return;
    $('#parseInput').value = state.qrText;
    switchPage('home');
    doParse(state.qrText);
  });

  // 链接提取
  $('#btnExtractLinks').addEventListener('click', () => {
    state.extractedLinks = localExtractUrls($('#linkInput').value);
    renderExtractedLinks();
    showToast(state.extractedLinks.length ? `提取到 ${state.extractedLinks.length} 条链接` : '未提取到链接', state.extractedLinks.length ? 'success' : 'info');
  });
  $('#btnCopyLinks').addEventListener('click', async () => {
    if (!state.extractedLinks.length) { showToast('还没有可复制的链接', 'info'); return; }
    await api.invoke('clipboard:write', state.extractedLinks.join('\n'));
    showToast(`已复制 ${state.extractedLinks.length} 条链接`, 'success');
  });
  $('#linkResult').addEventListener('click', async (e) => {
    const cp = e.target.closest('[data-link-copy]');
    const ps = e.target.closest('[data-link-parse]');
    if (cp) {
      const u = state.extractedLinks[Number(cp.dataset.linkCopy)];
      if (u) { await api.invoke('clipboard:write', u); showToast('已复制', 'success'); }
    } else if (ps) {
      const u = state.extractedLinks[Number(ps.dataset.linkParse)];
      if (u) { $('#parseInput').value = u; switchPage('home'); doParse(u); }
    }
  });

  // GitHub 加速
  $('#btnGhTest').addEventListener('click', ghGenerateAndTest);
  $('#ghResult').addEventListener('click', async (e) => {
    const cp = e.target.closest('[data-gh-copy]');
    if (!cp) return;
    const u = state.ghUrls[Number(cp.dataset.ghCopy)];
    if (u) { await api.invoke('clipboard:write', u); showToast('加速链接已复制', 'success'); }
  });
}

function bindLibrary() {
  $('#btnAddBookmark').addEventListener('click', async () => {
    const url = $('#bmUrl').value.trim();
    if (!url) { showToast('请填写链接地址', 'error'); return; }
    try {
      await api.invoke('library:addBookmark', { title: $('#bmTitle').value.trim(), url });
      $('#bmTitle').value = ''; $('#bmUrl').value = '';
      await loadLibrary();
      showToast('书签已添加', 'success');
    } catch (e) { showToast(cleanErr(e), 'error'); }
  });
  $('#bookmarkList').addEventListener('click', async (e) => {
    const del = e.target.closest('[data-bm-del]');
    const ps = e.target.closest('[data-bm-parse]');
    if (del) {
      await api.invoke('library:removeBookmark', del.dataset.bmDel);
      await loadLibrary();
      showToast('书签已删除', 'info');
    } else if (ps) {
      const b = state.library.bookmarks.find((x) => x.id === ps.dataset.bmParse);
      if (b) { $('#parseInput').value = b.url; switchPage('home'); doParse(b.url); }
    }
  });
  $('#historyList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-hist-parse]');
    if (!b) return;
    const h = state.library.history.find((x) => x.id === b.dataset.histParse);
    if (h) { $('#parseInput').value = h.url; switchPage('home'); $('#parseInput').focus(); showToast('已填入链接，可按 Ctrl+Enter 解析', 'info'); }
  });
  $('#btnClearHistory').addEventListener('click', async () => {
    if (!state.library.history.length) return;
    if (!window.confirm('确定清空全部历史记录？')) return;
    await api.invoke('library:clearHistory');
    await loadLibrary();
    showToast('历史记录已清空', 'info');
  });
}

function bindSettings() {
  $('#btnChooseDir').addEventListener('click', async () => {
    try {
      const d = await api.invoke('dialog:chooseDir');
      if (d) $('#setDownloadDir').value = d;
    } catch (e) { showToast(cleanErr(e), 'error'); }
  });
  $('#btnSaveSettings').addEventListener('click', saveSettings);
}

function bindModals() {
  $('#btnClosePlayer').addEventListener('click', closePlayer);
  $('#playerModal').addEventListener('click', (e) => { if (e.target === $('#playerModal')) closePlayer(); });
  $('#btnCloseExport').addEventListener('click', () => $('#exportModal').classList.add('hidden'));
  $('#exportModal').addEventListener('click', (e) => { if (e.target === $('#exportModal')) $('#exportModal').classList.add('hidden'); });
  $('#exportTabs').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-format]');
    if (!b) return;
    state.exportFormat = b.dataset.format;
    $$('#exportTabs .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    await refreshExport();
  });
  $('#btnCopyExport').addEventListener('click', async () => {
    const txt = $('#exportText').value;
    if (!txt) return;
    await api.invoke('clipboard:write', txt);
    showToast('命令已复制到剪贴板', 'success');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#playerModal').classList.contains('hidden')) closePlayer();
      $('#exportModal').classList.add('hidden');
    }
  });
}

async function init() {
  initIcons();
  bindGlobal();
  bindNav();
  bindHome();
  bindDownloads();
  bindSniff();
  bindTools();
  bindLibrary();
  bindSettings();
  bindModals();

  try {
    const info = await api.invoke('app:info');
    state.streamPort = info.streamPort || 0;
    $('#sideVersion').textContent = `v${info.version}`;
    $('#aboutInfo').textContent = `老张的解析器 v${info.version} · Electron ${info.electron} · Node ${info.node}`;
  } catch (_) { /* ignore */ }

  try {
    state.settings = await api.invoke('settings:get');
    applyTheme();
    loadSettingsToForm(state.settings);
  } catch (e) { showToast(`读取设置失败：${cleanErr(e)}`, 'error'); }

  try { state.tasks = await api.invoke('downloads:list'); } catch (_) { /* ignore */ }
  try { state.sniffed = await api.invoke('sniffer:list'); } catch (_) { /* ignore */ }
  await loadLibrary();
  updateTopStats();
  renderHomeActive();
  renderDownloads();
  renderSniff();
  renderGhInitial();
}

window.addEventListener('DOMContentLoaded', init);
