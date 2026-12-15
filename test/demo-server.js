const http = require('http'); const crypto = require('crypto');
const data = crypto.randomBytes(2 * 1024 * 1024 + 333);
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/demo.mp4' || u.pathname === '/demo.bin') {
    const range = req.headers.range; const m = range && /bytes=(\d+)-(\d*)/.exec(range);
    const total = data.length;
    const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Disposition': 'attachment; filename="demo-video.mp4"' };
    if (m) {
      const s = Number(m[1]); const e = m[2] === '' ? total - 1 : Math.min(Number(m[2]), total - 1);
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${s}-${e}/${total}`, 'Content-Length': e - s + 1 });
      res.end(data.subarray(s, e + 1));
    } else { res.writeHead(200, { ...headers, 'Content-Length': total }); res.end(data); }
    return;
  }
  if (u.pathname === '/redirect') { res.writeHead(302, { Location: '/demo.mp4' }); return res.end(); }
  res.writeHead(404); res.end('not found');
});
server.listen(8791, '127.0.0.1', () => console.log('demo server on 8791'));
