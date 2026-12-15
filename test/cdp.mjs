// DevTools 协议调试工具：node test/cdp.mjs <wsUrl> <expr|@screenshot> ...
import fs from 'fs';
const [, , wsUrl, ...cmds] = process.argv;
const ws = new WebSocket(wsUrl);
let seq = 0;
const pending = new Map();
const events = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); return; }
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    console.log('EXCEPTION:', (d.exception && (d.exception.description || d.exception.value)) || d.text);
  }
  if (m.method === 'Runtime.consoleAPICalled') {
    console.log('CONSOLE[' + m.params.type + ']:', m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
  events.push(m);
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, (m) => (m.error ? reject(new Error(method + ': ' + m.error.message)) : resolve(m)));
    ws.send(JSON.stringify({ id, method, params }));
  });
}
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Runtime.enable');
await send('Page.enable');
for (const cmd of cmds) {
  if (cmd.startsWith('@shot=')) {
    const file = cmd.slice(6);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    console.log('SCREENSHOT:', file);
  } else if (cmd.startsWith('@wait=')) {
    await new Promise((r) => setTimeout(r, Number(cmd.slice(6))));
  } else {
    try {
      const r = await send('Runtime.evaluate', { expression: cmd, returnByValue: true, awaitPromise: true });
      if (r.result.exceptionDetails) console.log('EVAL ERROR:', r.result.exceptionDetails.text, r.result.exceptionDetails.exception?.description || '');
      else console.log('EVAL:', typeof r.result.result.value === 'string' ? r.result.result.value : JSON.stringify(r.result.result.value));
    } catch (e) { console.log('EVAL FAIL:', e.message); }
  }
}
await new Promise((r) => setTimeout(r, 250));
ws.close();
process.exit(0);
