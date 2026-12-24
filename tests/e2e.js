// Loads the real extension in Chromium against the mock portal.  NODE_PATH=<playwright> node tests/e2e.js
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const mock = require('./mock.js');
(async () => {
  const srv = await mock.start(), base = `http://127.0.0.1:${srv.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'za-')); fs.cpSync(path.join(__dirname, '..'), dir, { recursive: true, filter: (f) => !/\.git|tests/.test(f) });
  const sub = (f, fn) => fs.writeFileSync(dir + '/' + f, fn(fs.readFileSync(dir + '/' + f, 'utf8')));
  sub('manifest.json', (t) => { const m = JSON.parse(t); m.host_permissions = ['http://127.0.0.1/*', 'https://api.github.com/*']; m.content_scripts[0].matches = ['http://127.0.0.1/Assessment/*']; return JSON.stringify(m); });
  sub('panel/ai.js', (t) => t.split('https://generativelanguage.googleapis.com').join(base));
  // in this test the panel is a tab too, so "the tab in front" is taken as the portal tab marked by the test
  sub('panel/panel.js', (t) => t.replace("'https://loginzed.msme.gov.in'", `'${base}'`).replace('(await chrome.tabs.query({ active: true, currentWindow: true }))[0]', '(await chrome.tabs.query({})).find((t) => String(t.url).startsWith(HOST) && !/other/.test(t.url))'));
  const ctx = await chromium.launchPersistentContext('', { headless: !process.env.DISPLAY, channel: 'chromium', ignoreDefaultArgs: ['--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'], args: ['--no-sandbox', `--disable-extensions-except=${dir}`, `--load-extension=${dir}`], viewport: { width: 400, height: 800 } });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'), id = sw.url().split('/')[2];
  await sw.evaluate(() => chrome.storage.local.set({ za: { apiKey: 'k', doneBy: 'x', model: 'auto' } }));
  const errs = [], portal = await ctx.newPage(), P = await ctx.newPage(); [P, portal].forEach((p) => p.on('pageerror', (e) => errs.push(e.message)));
  const shot = (n) => process.env.SHOTS && P.screenshot({ path: `${process.env.SHOTS}/b-${n}.png`, fullPage: true });
  const status = (re, t) => P.waitForFunction((s) => new RegExp(s).test(document.querySelector('#status').textContent), re.source, { timeout: t || 120000 });
  // one case, with another tab opened in front straight away
  await portal.goto(base + '/Assessment/DaDetails?zedId=ZEDMSME1&Certification=Bronze'); await P.goto(`chrome-extension://${id}/panel/panel.html`);
  await P.waitForSelector('#auto:not([hidden])'); let t0 = Date.now(); await P.click('#auto'); await P.waitForSelector('#stop', { state: 'visible' }); await shot('running');
  const other = await ctx.newPage(); await other.goto('data:text/html,<title>other</title>news'); await other.bringToFront();
  for (const p of [portal, P]) { const c = await ctx.newCDPSession(p); await c.send('Emulation.setFocusEmulationEnabled', { enabled: false }); }
  await sw.evaluate(async () => { const t = (await chrome.tabs.query({})).find((x) => /DaDetails/.test(x.url)); await chrome.tabs.create({ windowId: t.windowId, url: 'data:text/html,front', active: true }); });
  await new Promise((r) => setTimeout(r, 500));
  console.log('page timer of 25 ms really takes', await portal.evaluate(async () => { const t = performance.now(); for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 25)); return Math.round((performance.now() - t) / 4); }), 'ms');
  console.log('portal hidden:', await portal.evaluate(() => document.hidden), '| panel hidden:', await P.evaluate(() => document.hidden));
  while (!/^Finished/.test(await P.textContent('#status'))) { if (Date.now() - t0 > 150000) throw new Error('too slow: ' + await P.textContent('#status')); await new Promise((r) => setTimeout(r, 250)); }
  console.log('one case took', Math.round((Date.now() - t0) / 100) / 10, 's (AI answer itself 6 s)');
  const s1 = mock.saves.slice(), by = Object.fromEntries(s1.map((x) => [x.code, x])); console.log((await P.textContent('#summary')).replace(/\s+/g, ' '));
  assert.equal(s1.length, 18); assert(s1.every((x) => x.y)); assert(/measured and reviewed/.test(by['7.1'].t)); assert.equal(s1.filter((x) => x.code === 'ValidateProduct').length, 2);
  assert(await portal.$$eval('input[ng-model][value="No"]', (a) => a.every((x) => x.checked))); await P.bringToFront(); await shot('done');
  // again on the same case: everything is answered, so no AI request is spent
  const n = mock.ai.length; await P.click('#auto'); await status(/^Reading/).catch(() => {}); await P.waitForFunction(() => document.querySelector('#running').hidden && /^Finished/.test(document.querySelector('#status').textContent)); assert.equal(mock.ai.length, n); assert.equal(mock.saves.length, 18);
  // list: tick only case 2 -> only that one is opened; its fire extinguisher is overdue -> NC
  await portal.goto(base + '/Assessment/DaVerification'); await P.waitForSelector('#cases input'); await P.waitForFunction(() => document.querySelectorAll('#cases input').length === 4); assert(await P.isDisabled('#batch')); await shot('list');
  mock.visits.length = 0; await P.locator('#cases label', { hasText: 'ZEDMSME2' }).locator('input').check(); await shot('ticked'); assert.match(await P.textContent('#batch'), /1 case/); t0 = Date.now(); await P.click('#batch'); await other.bringToFront();
  while (!/^Finished 1 case/.test(await P.textContent('#status'))) { if (Date.now() - t0 > 150000) throw new Error('too slow: ' + await P.textContent('#status')); await new Promise((r) => setTimeout(r, 250)); }
  console.log('one case from the list took', Math.round((Date.now() - t0) / 100) / 10, 's'); assert.deepEqual([...new Set(mock.visits)], ['ZEDMSME2']);
  const s2 = mock.saves.slice(18); assert.equal(s2.length, 17); assert(s2.every((x) => x.id === 'ZEDMSME2')); assert.deepEqual(s2.filter((x) => !x.y).map((x) => x.code), ['3.2']); assert.match(portal.url(), /DaVerification/);
  // stop, and the tab being moved to another case while filling
  await P.bringToFront(); await P.waitForSelector('#cases input'); await P.locator('#cases label', { hasText: 'Select all' }).locator('input').check(); assert.match(await P.textContent('#batch'), /3 cases/); await P.click('#batch'); await status(/AI/); await P.click('#stop'); await status(/^Stopped/); await shot('stopped');
  assert.deepEqual(mock.finals, []); assert.deepEqual(errs, []); console.log('ALL PASS'); await ctx.close(); srv.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
