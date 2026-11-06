// Development-only native API test transport. No UI-event synthesis.
const http = require('node:http');
const WebSocket = require('ws');
async function runDeviceProbe(probe, args, deviceName, timeoutMs = 60000) {
  const targets = await new Promise((resolve, reject) => {
    const req = http.get('http://127.0.0.1:8081/json/list', res => {
      let body = ''; res.on('data', chunk => { body += chunk; });
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (error) { reject(error); } });
    });
    req.on('error', reject); req.setTimeout(10000, () => req.destroy(new Error('Metro timed out.')));
  });
  const matches = targets.filter(target => target.appId === 'com.duyonaPsyApp' && (!deviceName || target.deviceName === deviceName));
  if (matches.length !== 1) throw new Error('Exactly one Duyona development runtime is required.');
  const url = new URL(matches[0].webSocketDebuggerUrl);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Inspector must be local.');
  const ws = new WebSocket(url, { origin: 'http://127.0.0.1:8081' });
  const pending = new Map(); let sequence = 0;
  const failPending = () => { for (const call of pending.values()) call.reject(new Error('Device disconnected.')); pending.clear(); };
  ws.on('close', failPending);
  ws.on('message', bytes => {
    const message = JSON.parse(String(bytes)), call = pending.get(message.id);
    if (!call) return; pending.delete(message.id);
    if (message.error || message.result?.exceptionDetails) call.reject(new Error(JSON.stringify(message.error || message.result.exceptionDetails)));
    else call.resolve(message.result.result.value);
  });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const evaluate = expression => new Promise((resolve, reject) => {
    const id = ++sequence; pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
  });
  const key = '__duyonaEditorQA' + Date.now();
  const deadline = setTimeout(() => ws.terminate(), timeoutMs);
  try {
    await evaluate(`globalThis[${JSON.stringify(key)}]={running:true};
      (async()=>{try{
        const mod=suffix=>{for(const [id,m] of __r.getModules())if((m.verboseName||'').endsWith(suffix))return __r(id);throw new Error('Module not loaded: '+suffix);};
        const result=await (${probe.toString()})(mod,${JSON.stringify(args)});
        globalThis[${JSON.stringify(key)}]={running:false,passed:true,result};
      }catch(error){globalThis[${JSON.stringify(key)}]={running:false,passed:false,error:String(error.message||error)};}})(); 'started';`);
    for (;;) {
      const value = JSON.parse(await evaluate(`JSON.stringify(globalThis[${JSON.stringify(key)}])`));
      if (!value.running) { await evaluate(`delete globalThis[${JSON.stringify(key)}]; true;`); return { device: matches[0].deviceName, ...value }; }
      await new Promise(resolve => setTimeout(resolve, 400));
    }
  } finally { clearTimeout(deadline); ws.close(); }
}
module.exports = { runDeviceProbe };
