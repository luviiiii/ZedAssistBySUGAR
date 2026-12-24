// Runs one case while the portal tab is REALLY in the background (raw Chrome, no Playwright focus emulation).
// NODE_PATH=<playwright> xvfb-run -a node tests/background.js      OLDWAIT=1 shows how it behaves without the background waits.
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), assert = require('assert');
const mock = require('./mock.js'), nap = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const srv = await mock.start(), base = `http://127.0.0.1:${srv.address().port}`, port = 9333;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'za-')), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'prof-'));
  fs.cpSync(path.join(__dirname, '..'), dir, { recursive: true, filter: (f) => !/\.git|tests/.test(f) });
  const sub = (f, fn) => fs.writeFileSync(dir + '/' + f, fn(fs.readFileSync(dir + '/' + f, 'utf8')));
  sub('manifest.json', (t) => { const m = JSON.parse(t); m.host_permissions = ['http://127.0.0.1/*', 'https://api.github.com/*']; m.content_scripts[0].matches = ['http://127.0.0.1/Assessment/*']; return JSON.stringify(m); });
  sub('panel/ai.js', (t) => t.split('https://generativelanguage.googleapis.com').join(base));
  sub('panel/panel.js', (t) => t.replace("'https://loginzed.msme.gov.in'", `'${base}'`).replace('(await chrome.tabs.query({ active: true, currentWindow: true }))[0]', '(await chrome.tabs.query({})).find((t) => String(t.url).startsWith(HOST))'));
  if (process.env.OLDWAIT) ['content/portal.js', 'panel/panel.js', 'panel/ai.js'].forEach((f) => sub(f, (t) => t.replace(/document\.hidden \?/, 'false ?').replace('document.hidden &&', 'false &&')));
  const chrome = cp.spawn(chromium.executablePath(), ['--no-sandbox', '--no-first-run', `--user-data-dir=${prof}`, `--remote-debugging-port=${port}`, `--disable-extensions-except=${dir}`, `--load-extension=${dir}`, base + '/Assessment/DaDetails?zedId=ZEDMSME1&Certification=Bronze'], { stdio: 'ignore' });
  const targets = async () => (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const evalIn = async (match, expr) => { const t = (await targets()).find(match); if (!t) throw new Error('no target'); const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); const p = new Promise((r) => (ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.id === 1) r(d); })); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } })); const m = await p; ws.close(); if (!m.result) throw new Error('cdp ' + JSON.stringify(m).slice(0, 300) + ' on ' + t.url); if (m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 400)); return m.result.result.value; };
  const swT = (t) => t.type === 'service_worker' && /background\.js/.test(t.url), pan = (t) => /panel\.html/.test(t.url), por = (t) => t.type === 'page' && /DaDetails/.test(t.url);
  try {
    for (let i = 0; i < 40; i++) { await nap(500); try { if ((await targets()).some(swT)) break; } catch (e) { /* starting */ } }
    let ext = '';
    for (let i = 0; i < 20 && !ext; i++) { for (const t of (await targets()).filter(swT)) { try { if ((await evalIn((x) => x.id === t.id, 'chrome.runtime.getManifest().name')) === 'ZedAssistBySUGAR') ext = t.url.split('/')[2]; } catch (e) { /* not this one */ } } if (!ext) await nap(500); }
    if (!ext) throw new Error('extension not loaded: ' + JSON.stringify((await targets()).map((t) => t.url)));
    await fetch(`http://127.0.0.1:${port}/json/new?chrome-extension://${ext}/panel/panel.html`, { method: 'PUT' }); await nap(1500);
    await evalIn(pan, "chrome.storage.local.set({za:{apiKey:'k',model:'auto'}}).then(()=>{setTimeout(()=>location.reload(),50);return 1})"); await nap(2500);
    await evalIn(pan, "document.querySelector('#auto').click()"); const t0 = Date.now();
    await evalIn(pan, "chrome.tabs.create({url:'about:blank',active:true}).then(()=>1)"); await nap(300);
    console.log('portal hidden:', await evalIn(por, 'document.hidden'), '| panel hidden:', await evalIn(pan, 'document.hidden'));
    for (;;) { await nap(300); const s = await evalIn(pan, "document.querySelector('#status').textContent"); if (/^Finished/.test(s)) break; if (Date.now() - t0 > 170000) throw new Error('too slow, at: ' + s + ', saved ' + mock.saves.length); }
    console.log('took', (Date.now() - t0) / 1000, 's;', await evalIn(pan, "[...document.querySelectorAll('#summary p')].map(x=>x.textContent).join(' | ')")); assert.equal(mock.saves.length, 18); console.log('PASS');
  } catch (e) { console.log('FAIL', e.message); process.exitCode = 1; } finally { chrome.kill('SIGKILL'); srv.close(); srv.closeAllConnections(); }
})();
