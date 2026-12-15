'use strict';
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULTS = {
  downloadDir: '',
  maxConcurrent: 3,
  defaultThreads: 16,
  speedLimitKB: 0,
  theme: 'dark',
  clipboardWatch: false,
  closeToTray: true,
  notifyOnDone: true,
  quarkCookie: '',
  ucCookie: '',
  customParserUrl: '',
  customParserMethod: 'POST',
  customParserBody: '{"url":"{{url}}"}',
  customParserHeaders: '',
  githubMirrors: ['https://ghproxy.net/', 'https://gh-proxy.com/', 'https://ghfast.top/', 'https://mirror.ghproxy.com/'],
};

class Store {
  constructor() {
    this.dir = app.getPath('userData');
    this.file = path.join(this.dir, 'laozhang-parser-state.json');
    this.data = {
      settings: { ...DEFAULTS, downloadDir: path.join(app.getPath('downloads'), '老张的解析器下载') },
      tasks: [],
      bookmarks: [],
      history: [],
      sniffed: [],
    };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.file)) {
        const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        this.data.settings = { ...this.data.settings, ...(raw.settings || {}) };
        this.data.tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
        this.data.bookmarks = Array.isArray(raw.bookmarks) ? raw.bookmarks : [];
        this.data.history = Array.isArray(raw.history) ? raw.history : [];
        this.data.sniffed = Array.isArray(raw.sniffed) ? raw.sniffed : [];
      }
    } catch (e) {
      console.error('[store] load failed:', e.message);
    }
    if (!this.data.settings.downloadDir) {
      this.data.settings.downloadDir = path.join(app.getPath('downloads'), '老张的解析器下载');
    }
  }

  save() {
    try {
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (e) {
      console.error('[store] save failed:', e.message);
    }
  }

  get settings() { return this.data.settings; }

  updateSettings(patch) {
    Object.assign(this.data.settings, patch || {});
    if (this.data.settings.speedLimitKB) this.data.settings.speedLimitKB = Math.max(0, Number(this.data.settings.speedLimitKB) || 0);
    this.save();
    return this.data.settings;
  }
}

module.exports = { Store, DEFAULTS };
