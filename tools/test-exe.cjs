// Starts the finished Windows exe, flies a plane in it and saves a screenshot. usage: node tools/test-exe.cjs <exe> <screenshot.png>
const { spawn, execSync } = require('child_process'), fs = require('fs'), [exe, png] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const t0 = Date.now(), app = spawn(exe, ['--windowed', '--remote-debugging-port=9333'], { stdio: 'ignore' }); let page; app.on('error', e => { console.log('could not start', e.message); process.exit(1); });
  for (let i = 0; i < 120 && !page; i++) { await sleep(1000); try { page = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(p => p.url.startsWith('app://game/')); } catch { } }
  if (!page) throw new Error('the game window never opened'); console.log('window opened after', ((Date.now() - t0) / 1000).toFixed(1), 's');
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); let id = 0; const wait = {}, errs = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait[m.id]?.(m); else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), ev = async x => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const until = async (x, s) => { for (let i = 0; i < s * 2; i++) { if (await ev(x)) return; await sleep(500); } throw new Error('timed out waiting for ' + x + '; state is ' + await ev('window.__game&&__game.state') + ' ' + errs.join('\n')); };
  await send('Runtime.enable'); await until("window.__game&&__game.state==='title'", 90); console.log('title screen ready;', await ev("(()=>{const g=__game.R.getContext(),x=g.getExtension('WEBGL_debug_renderer_info');return x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'webgl ok'})()"));
  await ev("__game.save.plane='b747';__game.start('newyork')"); await until("__game.state==='fly'", 120); await ev("(()=>{const g=__game;g.step(1);g.noIntro();g.flight.inAir(700,420,2600,0);g.step(30,1/30)})()"); await sleep(1500);
  console.log('flying:', await ev("__game.world.zone.name+', '+__game.flight.state")); const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(png, Buffer.from(s.result.data, 'base64')); if (errs.length) throw new Error(errs.join('\n')); console.log('PASS'); ws.close();
})().then(() => 0, e => { console.log('FAIL', e.message || e); return 1; }).then(c => { try { execSync('taskkill /F /T /IM "Sky Adventure.exe"', { stdio: 'ignore' }); } catch { } process.exit(c); });
