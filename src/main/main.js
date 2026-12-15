'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, nativeImage, clipboard, Notification, session } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Store } = require('./store');
const { DownloadManager } = require('./downloader');
const { StreamServer } = require('./stream-server');
const providers = require('./providers');
const { sanitizeName, nameFromUrl, isMediaUrl, extractUrls, isNetdiskLink, UA } = require('./util');

let mainWin = null;
let snifferWin = null;
let tray = null;
let store = null;
let manager = null;
let streamServer = null;
let quitting = false;
let lastClip = '';
let sniffSaveTimer = null;
const sniffPages = new Map();

app.setName('老张的解析器');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => showMain());
  app.whenReady().then(bootstrap);
}

function sendToMain(channel, payload) {
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send(channel, payload);
}

function showMain() {
  if (!mainWin) return;
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
}

function iconPath(name) {
  const p = path.join(__dirname, '../../build', name);
  return fs.existsSync(p) ? p : undefined;
}

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    title: '老张的解析器',
    backgroundColor: '#0b0e14',
    icon: iconPath('icon.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  Menu.setApplicationMenu(null);
  mainWin.loadFile(path.join(__dirname, '../renderer/index.html'));
  mainWin.once('ready-to-show', () => mainWin.show());
  mainWin.on('close', (e) => {
    if (!quitting && store?.settings.closeToTray) {
      e.preventDefault();
      mainWin.hide();
      if (store.settings.notifyOnDone && Notification.isSupported()) {
        try { new Notification({ title: '老张的解析器仍在后台运行', body: '下载任务会在托盘继续，双击托盘图标可重新打开。', silent: true }).show(); } catch (_) { /* ignore */ }
      }
    }
  });
  mainWin.on('closed', () => { mainWin = null; });
}

function createTray() {
  const p = iconPath('tray.png') || iconPath('icon.png');
  if (!p) return;
  try {
    const img = nativeImage.createFromPath(p);
    tray = new Tray(img.resize({ width: 16, height: 16 }));
    tray.setToolTip('老张的解析器 · 网盘解析 / 下载 / 嗅探');
    const menu = Menu.buildFromTemplate([
      { label: '显示主界面', click: () => showMain() },
      { label: '打开嗅探浏览器', click: () => openSniffer() },
      { type: 'separator' },
      { label: '退出老张的解析器', click: () => { quitting = true; app.quit(); } },
    ]);
    tray.setContextMenu(menu);
    tray.on('double-click', () => showMain());
  } catch (e) {
    console.error('[tray]', e.message);
  }
}

function openSniffer() {
  if (snifferWin && !snifferWin.isDestroyed()) {
    if (snifferWin.isMinimized()) snifferWin.restore();
    snifferWin.focus();
    return;
  }
  snifferWin = new BrowserWindow({
    width: 1300,
    height: 840,
    minWidth: 900,
    minHeight: 620,
    title: '资源嗅探浏览器 · 老张的解析器',
    backgroundColor: '#0b0e14',
    icon: iconPath('icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/sniffer-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      spellcheck: false,
    },
  });
  Menu.setApplicationMenu(null);
  snifferWin.loadFile(path.join(__dirname, '../renderer/sniffer.html'));
  snifferWin.on('closed', () => { snifferWin = null; });
}

function registerSnifferCapture() {
  session.defaultSession.webRequest.onCompleted({ urls: ['*://*/*'] }, (details) => {
    try {
      let ct = '';
      const h = details.responseHeaders || {};
      for (const k of Object.keys(h)) {
        if (k.toLowerCase() === 'content-type') { ct = (h[k] && h[k][0]) || ''; break; }
      }
      if (!isMediaUrl(details.url, ct)) return;
      // 跳过 HLS 切片洪流与页面静态资源
      if (/\.(ts|m4s)(\?|$)/i.test(details.url) && !/mp4$/i.test(ct)) return;
      if (/\.(js|css|png|jpe?g|gif|webp|svg|woff2?|html?)(\?|$)/i.test(details.url)) return;
      if (ct && /^(text\/html|text\/css|application\/javascript)/i.test(ct)) return;

      let size = 0;
      for (const k of Object.keys(h)) {
        if (k.toLowerCase() === 'content-length') { size = Number((h[k] && h[k][0]) || 0) || 0; break; }
      }
      const page = sniffPages.get(details.webContentsId) || '';
      addSniffed({ url: details.url, contentType: ct, size, page });
    } catch (e) {
      console.error('[sniffer]', e.message);
    }
  });
}

function addSniffed(item) {
  const list = store.data.sniffed;
  const idx = list.findIndex((x) => x.url === item.url);
  if (idx >= 0) list.splice(idx, 1);
  const full = { id: crypto.randomBytes(4).toString('hex'), time: Date.now(), ...item };
  list.unshift(full);
  if (list.length > 120) list.length = 120;
  if (!sniffSaveTimer) {
    sniffSaveTimer = setTimeout(() => { sniffSaveTimer = null; store.save(); }, 1500);
  }
  if (snifferWin && !snifferWin.isDestroyed()) snifferWin.webContents.send('sniffer:media', full);
  sendToMain('sniffer:item', full);
}

function registerClipboardWatch() {
  setInterval(() => {
    if (!store?.settings.clipboardWatch) return;
    let text = '';
    try { text = clipboard.readText(); } catch (_) { return; }
    if (!text || text === lastClip || text.length > 4000) return;
    lastClip = text;
    const urls = extractUrls(text);
    if (!urls.length) return;
    const u = urls[0];
    if (isNetdiskLink(u) || /\.(m3u8|mp4|flv|mp3)(\?|$)/i.test(u)) {
      sendToMain('clipboard:link', { url: u, text, netdisk: isNetdiskLink(u) });
    }
  }, 1200);
}

function loadHistory(kind, title, url, extra = {}) {
  const h = store.data.history;
  if (h[0] && h[0].url === url && Date.now() - h[0].time < 5000) return;
  h.unshift({ id: crypto.randomBytes(4).toString('hex'), kind, title: title || url, url, time: Date.now(), ...extra });
  if (h.length > 120) h.length = 120;
  store.save();
}

function registerIpc() {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    platform: process.platform,
    userData: app.getPath('userData'),
    streamPort: streamServer ? streamServer.port : 0,
  }));

  ipcMain.handle('app:streamInfo', () => ({ port: streamServer ? streamServer.port : 0 }));

  ipcMain.handle('downloads:openDownloadDir', async () => {
    const dir = store.settings.downloadDir;
    try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* ignore */ }
    const err = await shell.openPath(dir);
    return err ? { ok: false, error: err } : { ok: true };
  });

  ipcMain.handle('settings:get', () => store.settings);
  ipcMain.handle('settings:set', (_e, patch) => {
    const s = store.updateSettings(patch || {});
    if (manager) manager.updateSettings();
    return s;
  });

  ipcMain.handle('dialog:chooseDir', async () => {
    const r = await dialog.showOpenDialog(mainWin, { properties: ['openDirectory', 'createDirectory'], title: '选择下载保存目录' });
    return r.canceled ? null : r.filePaths[0];
  });

  ipcMain.handle('parser:parse', async (_e, text) => {
    const result = await providers.parse(text, store.settings);
    loadHistory('parse', result.title, result.requestUrl || String(text).trim(), { provider: result.providerName, count: result.files.length });
    return result;
  });

  ipcMain.handle('downloads:add', (_e, input) => manager.add(input || {}));

  ipcMain.handle('downloads:addParsed', async (_e, { file, providerName }) => {
    const r = await providers.resolve(file.ref, store.settings);
    let name = file.name || '';
    name = name.split('/').filter(Boolean).pop() || name;
    if (r.kind !== 'hls' && name && name !== file.name) {
      // 保持嵌套目录中的文件名
    }
    const isHls = r.kind === 'hls' || /\.m3u8(\?|$)/i.test(r.url);
    const task = manager.add({
      url: r.url,
      name,
      headers: r.headers || {},
      kind: isHls ? 'hls' : 'http',
      threads: store.settings.defaultThreads,
      source: providerName || '解析',
    });
    loadHistory('download', file.name, r.url, { provider: providerName });
    return task;
  });

  ipcMain.handle('downloads:list', () => manager.list());
  ipcMain.handle('downloads:pause', (_e, id) => { manager.pause(id); return true; });
  ipcMain.handle('downloads:resume', (_e, id) => { manager.resume(id); return true; });
  ipcMain.handle('downloads:cancel', (_e, id) => manager.cancel(id));
  ipcMain.handle('downloads:remove', (_e, { id, deleteFile }) => manager.remove(id, deleteFile));

  ipcMain.handle('downloads:openFile', async (_e, id) => {
    const t = manager.get(id);
    if (!t || !t.filePath || !fs.existsSync(t.filePath)) return { ok: false, error: '文件尚未就绪' };
    const err = await shell.openPath(t.filePath);
    return err ? { ok: false, error: err } : { ok: true };
  });

  ipcMain.handle('downloads:openDir', async (_e, id) => {
    const t = manager.get(id);
    if (!t) return { ok: false };
    if (t.status === 'completed' && t.filePath && fs.existsSync(t.filePath)) { shell.showItemInFolder(t.filePath); return { ok: true }; }
    fs.mkdirSync(t.dir, { recursive: true });
    const err = await shell.openPath(t.dir);
    return err ? { ok: false, error: err } : { ok: true };
  });

  ipcMain.handle('downloads:streamUrl', (_e, id) => {
    const t = manager.get(id);
    if (!t) return null;
    return streamServer.urlFor(id);
  });

  ipcMain.handle('downloads:export', (_e, { id, format }) => {
    const t = manager.get(id);
    if (!t) return '';
    const lines = [];
    if (format === 'curl') {
      lines.push(`curl -L -C - --retry 3 -o "${t.name}"`);
      if (t.referer) lines.push(`  -e "${t.referer}"`);
      lines.push(`  -A "${UA}"`);
      for (const [k, v] of Object.entries(t.headers || {})) if (k.toLowerCase() !== 'user-agent') lines.push(`  -H "${k}: ${v}"`);
      lines.push(`  "${t.url}"`);
    } else {
      lines.push(`aria2c -x${t.threads} -s${t.threads} -k1M --continue=true \\`);
      lines.push(`  --user-agent="${UA}" \\`);
      if (t.referer) lines.push(`  --referer="${t.referer}" \\`);
      for (const [k, v] of Object.entries(t.headers || {})) if (k.toLowerCase() !== 'user-agent') lines.push(`  --header="${k}: ${v}" \\`);
      lines.push(`  -o "${t.name}" \\`);
      lines.push(`  "${t.url}"`);
    }
    return lines.join('\n');
  });

  ipcMain.handle('sniffer:open', () => { openSniffer(); return true; });
  ipcMain.handle('sniffer:list', () => store.data.sniffed);
  ipcMain.handle('sniffer:clear', () => { store.data.sniffed = []; store.save(); return true; });

  ipcMain.on('sniffer:page', (e, { page, webContentsId }) => {
    if (webContentsId) sniffPages.set(webContentsId, page || '');
    else sniffPages.set(e.sender.id, page || '');
  });

  ipcMain.on('sniffer:download', (e, item) => {
    handleSnifferDownload(item).then((task) => {
      if (!e.sender.isDestroyed()) e.sender.send('sniffer:downloaded', { ok: true, task });
      showMain();
    }).catch((err) => {
      if (!e.sender.isDestroyed()) e.sender.send('sniffer:downloaded', { ok: false, error: err.message });
    });
  });

  ipcMain.handle('sniffer:downloadFromMain', async (_e, item) => handleSnifferDownload(item));

  ipcMain.handle('github:test', async (_e, { mirror }) => {
    const target = 'https://github.com/git/git/archive/refs/heads/master.zip';
    const testUrl = mirror ? (mirror.endsWith('/') ? mirror : mirror + '/') + target : target;
    const t0 = Date.now();
    try {
      const res = await fetch(testUrl, { method: 'GET', headers: { Range: 'bytes=0-1023', 'User-Agent': UA }, signal: AbortSignal.timeout(10000), redirect: 'follow' });
      const ms = Date.now() - t0;
      try { await res.body?.cancel(); } catch (_) { /* ignore */ }
      return { ok: res.status < 400, status: res.status, ms };
    } catch (err) {
      return { ok: false, error: err?.name === 'TimeoutError' ? '超时' : (err?.cause?.code || err?.message || '失败'), ms: Date.now() - t0 };
    }
  });

  ipcMain.handle('library:get', () => ({ bookmarks: store.data.bookmarks, history: store.data.history }));
  ipcMain.handle('library:addBookmark', (_e, { title, url }) => {
    if (!url) throw new Error('缺少链接');
    if (store.data.bookmarks.some((b) => b.url === url)) throw new Error('该链接已在书签中');
    const b = { id: crypto.randomBytes(4).toString('hex'), title: title || url, url, time: Date.now() };
    store.data.bookmarks.unshift(b);
    store.save();
    return b;
  });
  ipcMain.handle('library:removeBookmark', (_e, id) => {
    store.data.bookmarks = store.data.bookmarks.filter((b) => b.id !== id);
    store.save();
    return true;
  });
  ipcMain.handle('library:clearHistory', () => { store.data.history = []; store.save(); return true; });

  ipcMain.handle('clipboard:read', () => clipboard.readText());
  ipcMain.handle('clipboard:write', (_e, text) => { clipboard.writeText(String(text || '')); return true; });

  ipcMain.handle('shell:openExternal', (_e, url) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return true;
  });
}

async function handleSnifferDownload(item) {
  if (!item || !item.url) throw new Error('无效的资源');
  const isHls = item.kind === 'hls' || /\.m3u8(\?|$)/i.test(item.url) || /mpegurl/i.test(item.contentType || '');
  let name = '';
  if (item.title) name = sanitizeName(String(item.title).replace(/[\\/:*?"<>|]/g, '_')) + (isHls ? '.ts' : '');
  if (!name) name = isHls ? nameFromUrl(item.url).replace(/\.m3u8$/i, '') + '.ts' : nameFromUrl(item.url);
  const headers = {};
  if (item.page) headers.Referer = item.page;
  const task = manager.add({
    url: item.url,
    name,
    headers,
    kind: isHls ? 'hls' : 'http',
    threads: store.settings.defaultThreads,
    source: '嗅探',
  });
  return task;
}

async function bootstrap() {
  store = new Store();
  manager = new DownloadManager(store);
  streamServer = new StreamServer(manager);
  try {
    await streamServer.start();
  } catch (e) {
    console.error('[stream]', e.message);
  }

  let sendTimer = null;
  let pendingTasks = null;
  manager.on('tasks', (list) => {
    pendingTasks = list;
    if (sendTimer) return;
    sendTimer = setTimeout(() => {
      sendTimer = null;
      sendToMain('downloads:update', pendingTasks);
    }, 200);
  });

  manager.on('completed', (t) => {
    loadHistory('download', t.name, t.url);
    if (store.settings.notifyOnDone && Notification.isSupported()) {
      try {
        const n = new Notification({ title: '下载完成', body: t.name, silent: false });
        n.on('click', () => showMain());
        n.show();
      } catch (_) { /* ignore */ }
    }
    sendToMain('toast', { type: 'success', message: `下载完成：${t.name}` });
  });

  manager.on('failed', (t) => {
    sendToMain('toast', { type: 'error', message: `下载失败：${t.name} · ${t.error || '未知错误'}` });
  });

  registerSnifferCapture();
  registerClipboardWatch();
  registerIpc();
  createWindow();
  createTray();

  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); else showMain(); });
}

app.on('window-all-closed', () => {
  if (store && !store.settings.closeToTray) app.quit();
});

app.on('before-quit', async (e) => {
  if (quitting) return;
  e.preventDefault();
  quitting = true;
  try { await manager?.shutdown(); } catch (_) { /* ignore */ }
  try { streamServer?.server?.close(); } catch (_) { /* ignore */ }
  app.exit(0);
});
