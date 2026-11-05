// Read-only Phase 01 probe: pure in-memory rules, no storage/media/API access.
const http = require('node:http');
const WebSocket = require('ws');
const { compileGraph } = require('../../modules/stories/tests/runtime.cjs');
function inspectorTargets() {
  return new Promise((resolve, reject) => {
    const req = http.get('http://127.0.0.1:8081/json/list', response => {
      if (response.statusCode !== 200) { response.resume(); reject(new Error('Metro inspector unavailable.')); return; }
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    });
    req.setTimeout(10000, () => req.destroy(new Error('Metro inspector timed out.')));
    req.on('error', reject);
  });
}
async function main() {
  const targets = (await inspectorTargets()).filter(t => t.appId === 'com.duyonaPsyApp');
  if (targets.length !== 1) throw new Error(`Expected one connected Duyona runtime, found ${targets.length}.`);
  const target = targets[0];
  const url = new URL(target.webSocketDebuggerUrl);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('Inspector must be local.');
  const graph = compileGraph('tests/smoke.ts');
  const expression = `JSON.stringify({hermes:typeof HermesInternal!=='undefined',result:(${graph}).runFoundationSmoke()})`;
  const report = await new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { origin: 'http://127.0.0.1:8081' });
    const timer = setTimeout(() => { ws.terminate(); reject(new Error('Device probe timed out.')); }, 15000);
    const fail = error => { clearTimeout(timer); ws.terminate(); reject(error); };
    ws.on('open', () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } })));
    ws.on('error', fail);
    ws.on('message', bytes => {
      try {
        const message = JSON.parse(String(bytes));
        if (message.id !== 1) return;
        if (message.error || message.result?.exceptionDetails) throw new Error('Device probe failed: ' + JSON.stringify(message.error || message.result.exceptionDetails));
        const value = JSON.parse(message.result.result.value);
        if (!value.hermes || !value.result.passed) throw new Error('Probe did not pass in Hermes.');
        clearTimeout(timer); ws.close(); resolve(value);
      } catch (error) { fail(error); }
    });
  });
  console.log(JSON.stringify({ app: target.appId, device: target.deviceName, ...report }, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
