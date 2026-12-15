const http = require('http');
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/parse') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ title: '模拟解析结果', files: [{ name: 'mock-video.mp4', url: 'http://127.0.0.1:8791/demo.mp4', size: 2097485 }] }));
    });
    return;
  }
  res.writeHead(404); res.end('no');
}).listen(8792, '127.0.0.1', () => console.log('mock parser on 8792'));
