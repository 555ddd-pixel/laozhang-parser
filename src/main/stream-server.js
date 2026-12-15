'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { mimeFor } = require('./util');

class StreamServer {
  constructor(manager) {
    this.manager = manager;
    this.server = null;
    this.port = 0;
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => this.handle(req, res));
      this.server.on('error', reject);
      this.server.listen(0, '127.0.0.1', () => {
        this.port = this.server.address().port;
        resolve(this.port);
      });
    });
  }

  urlFor(id) {
    return `http://127.0.0.1:${this.port}/play/${id}`;
  }

  handle(req, res) {
    try {
      const m = /^\/play\/([a-f0-9]+)$/.exec((req.url || '').split('?')[0]);
      if (!m) { res.writeHead(404); return res.end('not found'); }
      const t = this.manager.get(m[1]);
      if (!t) { res.writeHead(404); return res.end('task not found'); }
      let file = null;
      if (t.filePath && fs.existsSync(t.filePath)) file = t.filePath;
      else if (t.filePath && t.status !== 'completed' && fs.existsSync(t.filePath + '.part')) file = t.filePath + '.part';
      if (!file) { res.writeHead(404); return res.end('file not ready'); }
      const stat = fs.statSync(file);
      const size = stat.size;
      const type = mimeFor(file.replace(/\.part$/, ''));
      const range = req.headers.range;
      if (range) {
        const rm = /bytes=(\d*)-(\d*)/.exec(range);
        if (!rm) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
        let start = rm[1] === '' ? Math.max(0, size - Number(rm[2])) : Number(rm[1]);
        let end = rm[1] === '' || rm[2] === '' ? size - 1 : Number(rm[2]);
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
          res.writeHead(416, { 'Content-Range': `bytes */${size}` });
          return res.end();
        }
        end = Math.min(end, size - 1);
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': type,
          'Cache-Control': 'no-store',
        });
        if (req.method === 'HEAD') return res.end();
        const stream = fs.createReadStream(file, { start, end });
        stream.on('error', () => res.destroy());
        req.on('close', () => stream.destroy());
        stream.pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Length': size,
          'Accept-Ranges': 'bytes',
          'Content-Type': type,
          'Cache-Control': 'no-store',
        });
        if (req.method === 'HEAD') return res.end();
        const stream = fs.createReadStream(file);
        stream.on('error', () => res.destroy());
        req.on('close', () => stream.destroy());
        stream.pipe(res);
      }
    } catch (e) {
      if (!res.headersSent) res.writeHead(500);
      res.end(String(e.message || e));
    }
  }
}

module.exports = { StreamServer };
