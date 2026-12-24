/* ZED Assist - portal adapter. Runs on loginzed.msme.gov.in/Assessment/* inside the assessor's own, already
 * signed-in browser tab. It only reads the page and fills the same forms the assessor would fill by hand.
 *
 * SAFETY: there is deliberately NO function here that presses Final Submit, Accept, Reject or the assessor's
 * declaration checkbox. A test (tests/safety.test.js) checks this file for those controls. */
(() => {
  if (window.__zaPortalLoaded) return;
  window.__zaPortalLoaded = true;

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const txt = (el) => ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  const plainSleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sleep = (ms) => (document.hidden ? chrome.runtime.sendMessage({ zaSleep: ms }).catch(() => plainSleep(ms)) : plainSleep(ms));
  const visible = (el) => !!el && !el.classList.contains('ng-hide') && !el.closest('.ng-hide') && getComputedStyle(el).display !== 'none';

  async function waitFor(fn, timeout, step) {
    const end = Date.now() + (timeout || 5000);
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await sleep(step || 60);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // reading
  // ---------------------------------------------------------------------------------------------
  function readOverview() {
    const pane = $('#overview-tab-pane') || document;
    const map = {};
    $$('th', pane).forEach((th) => {
      const td = th.nextElementSibling;
      if (td && td.tagName === 'TD') map[txt(th)] = txt(td);
    });
    return map;
  }

  function isoFromLongDate(s) {
    const d = new Date(String(s || '') + ' 12:00');
    if (isNaN(d)) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function validateButtonFor(row) {
    return $$('input[ng-click^="UpdateConfirmanceNo"], button[ng-click^="UpdateConfirmanceNo"]', row).find((b) => visible(b));
  }

  function readRequirements() {
    const pane = $('#elements-tab-pane');
    if (!pane) return [];
    const rows = $$('tr', pane).filter((r) => r.firstElementChild && r.firstElementChild.tagName === 'TH' && /^\d+\.\d+$/.test(txt(r.firstElementChild)));
    return rows.map((r) => {
      const cells = Array.from(r.children);
      const code = txt(cells[0]);
      const confText = txt(cells[3]);
      const evidences = $$('a[href]', r)
        .filter((a) => /Evidences|Photos|\.pdf|\.jpe?g|\.png/i.test(a.getAttribute('href') || ''))
        .map((a) => {
          // each document sits in its own little row with its description, e.g. "Picture of Training records of the safety trainings…"
          const tr = a.closest('tr');
          const desc = tr && tr !== r ? txt(tr).replace(/\s*Verified:.*$/i, '').slice(0, 100) : '';
          return { label: txt(a) || desc || 'document', href: a.href, hrefAttr: a.getAttribute('href') };
        });
      const btn = validateButtonFor(r);
      return {
        code,
        text: txt(cells[1]),
        evidences,
        conformance: /^Yes/i.test(confText) ? 'Yes' : /^No/i.test(confText) ? 'No' : '',
        remark: txt(cells[4]),
        canValidate: !!btn,
      };
    });
  }

  function photoKind(label) {
    const l = label.toLowerCase();
    if (/selfie/.test(l)) return 'selfie';
    if (/site exterior/.test(l)) return 'siteExterior';
    if (/description/.test(l)) return 'productDesc';
    if (/product/.test(l)) return 'product';
    return 'photo';
  }

  function readPhotos() {
    const pane = $('#basicInfo-tab-pane');
    if (!pane) return [];
    return $$('img', pane)
      .filter((i) => /Photos/i.test(i.getAttribute('src') || ''))
      .map((img) => {
        const td = img.closest('td');
        const tr = td && td.parentElement;
        const table = tr && tr.closest('table');
        let label = '';
        if (td && tr && table) {
          const idx = Array.from(tr.children).indexOf(td);
          const ths = $$('th', table);
          const header = ths.length === tr.children.length ? txt(ths[idx]) : '';
          label = /product/i.test(header) ? header : txt(tr.children[1]) || header;
        }
        return { label: label || 'photo', kind: photoKind(label || ''), src: img.src };
      });
  }

  function readBasic() {
    const pane = $('#basicInfo-tab-pane');
    const out = { siteExterior: { done: false, remark: '' }, products: [], siteDone: false, productDone: false };
    if (!pane) return out;
    $$('input[ng-click^="ValidateSiteExteriorPhotos"]', pane).forEach((b) => { if (visible(b) && /validate/i.test(b.value)) out.siteExterior.canValidate = true; });
    const prods = $$('input[ng-click^="ValidateProduct"]', pane);
    out.products = prods.filter((b) => /validate/i.test(b.value || txt(b))).map((b, i) => ({ index: i, canValidate: visible(b) }));
    out.siteDone = !basicBtns('ValidateSiteExteriorPhotos', /validate/i).length && basicBtns('ValidateSiteExteriorPhotos', /^edit$/i).length > 0;
    out.productDone = !basicBtns('ValidateProduct', /validate/i).length && basicBtns('ValidateProduct', /^edit$/i).length > 0;
    return out;
  }
  const basicBtns = (fn, word) => { const p = $('#basicInfo-tab-pane'); return p ? $$(`[ng-click^="${fn}"]`, p).filter((b) => !b.closest('.modal') && visible(b) && word.test(b.value || txt(b))) : []; };

  function getCase() {
    const ov = readOverview();
    return {
      ok: true,
      zedId: ov['ZED ID'] || '',
      level: (`${new URLSearchParams(location.search).get('Certification') || ''} ${ov['Certification'] || ''}`.match(/silver|gold|bronze/i) || [''])[0].toLowerCase(),
      unitName: ov['Unit Name'] || '',
      unitAddress: ov['Unit Address'] || '',
      udyam: ov['Udyam Registration Number'] || '',
      submissionDateISO: isoFromLongDate(ov['Document Submission Date']),
      assessor: ov['Desktop Assessor Name'] || '',
      certification: ov['Certification'] || '',
      refLat: parseFloat(ov['Latitude']),
      refLon: parseFloat(ov['Longitude']),
      requirements: readRequirements(),
      photos: readPhotos(),
      basic: readBasic(),
      url: location.pathname,
    };
  }

  // ---------------------------------------------------------------------------------------------
  // acting
  // ---------------------------------------------------------------------------------------------
  const shown = (m) => !!m && m.classList.contains('show') && getComputedStyle(m).display !== 'none';
  /** Pop-up animations are switched off while filling, so forms open and close at once. */
  function noAnimation() {
    if (document.getElementById('za-fast')) return;
    const st = document.createElement('style'); st.id = 'za-fast';
    st.textContent = '.modal,.modal-dialog,.modal-backdrop,.fade{transition:none!important;animation:none!important}';
    document.head.append(st);
  }
  /** Press a pop-up's close control until it is really gone. */
  async function closeModal(m, control) {
    for (let i = 0; i < 12 && shown(m); i++) { const c = control(m); if (!c) return; c.click(); await waitFor(() => !shown(m), 200, 20); }
  }
  const imagePopup = () => $$('.modal.show').find((x) => $('img', x) && !$('textarea', x) && shown(x));
  // the picture pop-up closes with an <input> in the footer or an <img onclick> in the header
  const closeImage = async () => { const m = imagePopup(); if (m) await closeModal(m, (x) => $('.modal-footer input, .modal-footer button', x) || $('img[onclick]', x) || $('[data-dismiss="modal"], [data-bs-dismiss="modal"], .close, .btn-close', x)); };

  /** Triggers the portal's own click handler that records "document opened" (which reveals the Validate
   *  button), but cancels the default action so no new browser tab opens. */
  function clickDoc(el) {
    el.addEventListener('click', (e) => e.preventDefault(), { capture: true, once: true });
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }
  async function markOpened(hrefAttr) {
    const a = $$('a[href]').find((x) => x.getAttribute('href') === hrefAttr)
      || $$('img').find((x) => x.getAttribute('src') === hrefAttr || x.src === hrefAttr);
    if (!a) return { ok: false, error: 'link not found' };
    clickDoc(a); await sleep(120); await closeImage();
    return { ok: true };
  }

  // ---- opening every document of a clause. The portal saves each opened document and then redraws the whole table, so an
  // icon found earlier may be gone: always look it up again. An opened document gets a different icon; that is the proof.
  const rowOf = (code) => { const p = $('#elements-tab-pane'); return p && $$('tr', p).find((r) => r.firstElementChild && r.firstElementChild.tagName === 'TH' && txt(r.firstElementChild) === code); };
  const answerOf = (r) => { const t = r && r.children[3] ? txt(r.children[3]) : ''; return /^Yes/i.test(t) ? 'Yes' : /^No/i.test(t) ? 'No' : ''; };
  const docs = (r) => $$('a[href]', r).filter((a) => !a.closest('.ng-hide') && /Evidences|Photos|\.(pdf|jpe?g|png|jfif|webp)/i.test(a.getAttribute('href') || ''));
  const look = (el) => [el, ...$$('img, i, span, svg', el)].map((x) => `${x.getAttribute('src') || ''} ${x.getAttribute('class') || ''}`).join('|');
  const first = new Map(), OPEN = new Set();
  function openedNow(code, i) {
    const r = rowOf(code), el = r && docs(r)[i];
    if (!r || answerOf(r) || validateButtonFor(r)) return true;    // Validate is there: nothing more to open in this clause
    if (!el) return false;
    const k = code + '#' + i, l = look(el);
    if (!first.has(k)) first.set(k, l);
    if (first.get(k) !== l) OPEN.add(l);
    return OPEN.has(l);
  }
  let lanes = 5;
  async function openClauses(codes) {
    for (let round = 0; round < 4; round++) {
      const jobs = codes.flatMap((c) => { const r = rowOf(c); return r ? docs(r).map((_, i) => [c, i]) : []; }).filter(([c, i]) => !openedNow(c, i));
      if (!jobs.length) return;
      let next = 0, missed = 0;
      const lane = async () => {
        while (next < jobs.length) {
          const [c, i] = jobs[next++];
          if (openedNow(c, i)) continue;
          const el = docs(rowOf(c))[i]; if (!el) continue;
          clickDoc(el);
          if (!(await waitFor(() => openedNow(c, i), 3000, 25))) missed++;
        }
      };
      await Promise.all(Array.from({ length: Math.min(lanes, jobs.length) }, lane));
      await closeImage();
      if (missed > jobs.length / 3) lanes = 1;             // the portal does not cope with several at once: go one by one
    }
  }
  /** The open page must still be the case that was started (the assessor may be using the browser meanwhile). */
  const wrongCase = (msg) => { const id = readOverview()['ZED ID'] || ''; return msg.zedId && id !== msg.zedId ? { ok: false, error: 'another case is open in this tab now, so nothing was filled' } : null; };
  async function openAll(msg) {
    const w = wrongCase(msg); if (w) return w;
    noAnimation(); await openClauses(msg.codes); return { ok: true };
  }

  function toBase64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  async function fetchBytes(url) {
    // the portal serves photos/documents with http:// links; an https page may not fetch those (mixed content), https works
    const res = await fetch(location.protocol === 'https:' ? String(url).replace(/^http:/, 'https:') : String(url), { credentials: 'include' });
    if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
    const buf = await res.arrayBuffer();
    return { ok: true, contentType: res.headers.get('content-type') || '', base64: toBase64(buf), bytes: buf.byteLength };
  }

  function setValue(el, v) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** The portal sometimes shows a small notice (OK button) after a choice or a save, which blocks the form. Click it away. */
  const noticeBtn = (exceptId) => $$('.swal2-confirm, .swal-button--confirm, .sweet-alert.visible .confirm, .bootbox .btn-primary').find(visible)
    || $$('.modal.show').filter((m) => m.id !== exceptId && shown(m) && !$('textarea', m) && !$('input[type=checkbox]', m)).map((m) => $$('button, input[type=button], a.btn', m).find((b) => /^(ok|close|done)$/i.test(txt(b) || b.value || ''))).find(Boolean);
  async function dismissNotices(exceptId) {
    for (let i = 0; i < 4; i++) { const b = noticeBtn(exceptId); if (!b) return i; b.click(); await waitFor(() => noticeBtn(exceptId) !== b, 400, 20); }
    return 4;
  }

  /** Click a Validate button, wait for its modal, choose Yes/No, type the remark, optionally press the
   *  modal's own Submit (that is the clause form's Submit, never the final submission). */
  async function fillModal(btnNow, modalId, yes, remark, submit, verify) {
    noAnimation(); await dismissNotices(modalId);
    const formLike = (m) => shown(m) && $('textarea', m) && $$('input[type=radio]', m).length >= 2 && !$('input[type=checkbox]', m);
    const before = new Set($$('.modal').filter(shown));
    const find = () => { const m = document.getElementById(modalId); return shown(m) ? m : $$('.modal').find((x) => !before.has(x) && formLike(x)); };
    let modal = null;
    for (let i = 0; i < 3 && !modal; i++) {
      const b = btnNow(); if (!b) break;
      b.click(); modal = await waitFor(find, 2500, 20);
      if (!modal) { await closeImage(); await dismissNotices(modalId); }
    }
    if (!modal) return { ok: false, error: 'form did not open' };
    const close = () => closeModal(modal, (m) => $('input[type=button], button[data-dismiss="modal"], button[data-bs-dismiss="modal"], .close, .btn-close', m));
    const fail = async (error) => { await close(); return { ok: false, error }; };
    const radios = $$('input[type=radio]', modal);
    if (radios.length < 2) return fail('radio buttons not found');
    const want = yes ? radios[0] : radios[1];
    for (let i = 0; i < 3 && !want.checked; i++) { want.click(); await waitFor(() => want.checked, 200, 20); await dismissNotices(modal.id); }
    if (!want.checked) return fail('could not select ' + (yes ? 'Yes' : 'No'));
    const ta = $('textarea', modal);
    if (!ta) return fail('remarks box not found');
    setValue(ta, remark || '');
    await sleep(20);
    if (!submit) return { ok: true, filled: true, submitted: false };
    const sub = $('input[type=submit], button[type=submit]', modal);
    if (!sub) return fail('submit button not found');
    sub.click();
    // the portal saves the answer but often leaves the form open: judge success by the table, then close the form ourselves
    const end = Date.now() + 10000; let saved = false;
    while (!(saved = !!verify()) && Date.now() < end) { await dismissNotices(modal.id); await sleep(30); }
    await dismissNotices(modal.id); await close();
    return saved ? { ok: true, filled: true, submitted: true } : { ok: false, error: 'could not confirm that the portal saved it - check this clause on the page' };
  }

  async function fillClause(msg) {
    const w = wrongCase(msg); if (w) return w;
    if (!rowOf(msg.code)) return { ok: false, error: 'clause ' + msg.code + ' not found' };
    if (answerOf(rowOf(msg.code))) return { ok: false, error: 'already answered - use Edit in the portal to change it' };
    const ready = () => { const r = rowOf(msg.code); return r && validateButtonFor(r); };
    if (!(await waitFor(ready, 400, 25))) { noAnimation(); await openClauses([msg.code]); await waitFor(ready, 2500, 25); }
    if (!ready()) { const d = docs(rowOf(msg.code)); return { ok: false, error: d.length ? `Validate did not appear (${d.filter((_, i) => openedNow(msg.code, i)).length} of ${d.length} documents opened)` : 'no document is uploaded, so Validate is not shown' }; }
    return fillModal(ready, 'AssessorRemarks', !!msg.yes, msg.remark, !!msg.submit, () => answerOf(rowOf(msg.code)) === (msg.yes ? 'Yes' : 'No'));
  }

  async function fillBasic(msg) {
    const w = wrongCase(msg); if (w) return w;
    const kinds = { SITE: ['ValidateSiteExteriorPhotos', 'ValidateSiteExterior'], PRODUCT: ['ValidateProduct', 'ValidateProduct'] };
    if (!kinds[msg.kind]) return { ok: false, error: 'unknown basic item' };
    const [fn, modalId] = kinds[msg.kind], left = () => basicBtns(fn, /validate/i);
    const pics = () => $$('#basicInfo-tab-pane img').filter((x) => !x.closest('.modal') && /Photos/i.test(x.getAttribute('src') || ''));
    if (!left().length && basicBtns(fn, /^edit$/i).length) return { ok: false, error: 'already answered (Edit is shown) - nothing changed' };
    noAnimation();
    for (const slow of [false, true]) {
      if (left().length) break;
      for (const el of pics()) { clickDoc(el); if (slow) { await waitFor(imagePopup, 500, 25); await sleep(150); await closeImage(); } else await sleep(35); }
      await waitFor(imagePopup, 60, 20); await closeImage(); await waitFor(() => left().length, slow ? 4000 : 1500, 30);
    }
    if (!left().length) return { ok: false, error: 'Validate button is not shown (open all photos first)' };
    if (!msg.yes && left().length > 1) return { ok: false, error: `this NC may concern only one of the ${left().length} products - please choose it in the portal. Remark: ${msg.remark}` };
    for (let n = 0; n < 30; n++) {                         // a unit can have several products: one form each
      const count = left().length;
      if (!count) return { ok: true, filled: true, submitted: true };
      const res = await fillModal(() => left()[0], modalId, !!msg.yes, msg.remark, !!msg.submit, () => left().length < count);
      if (!res.ok || !msg.submit) return res;
    }
    return { ok: false, error: 'too many products' };
  }

  /** Set "Exempted from Remote/Site Assessment" to No wherever the question is shown. */
  async function setNotExempted(msg) {
    const w = wrongCase(msg || {}); if (w) return w;
    noAnimation();
    const all = () => $$('#elements-tab-pane input[type=radio][ng-model="s.IsAssessmentExcempted"][value="No"]').filter((r) => !r.closest('.ng-hide'));
    let n = 0, wait = 1500;
    for (const r of all().filter((x) => !x.checked)) { r.click(); n++; if (await waitFor(() => noticeBtn(''), wait, 20)) await dismissNotices(''); else wait = 40; }
    const open = all().filter((x) => !x.checked).length;
    return open ? { ok: false, changed: n, error: `"Exempted" is still not No on ${open} clause(s)` } : { ok: true, changed: n };
  }

  function getResults() {
    const reqs = readRequirements();
    return { ok: true, results: reqs.map((r) => ({ code: r.code, conformance: r.conformance, remark: r.remark })) };
  }

  /** Cases on the list page that can be assessed now (their ASSESS link is shown, i.e. already accepted). */
  function getList() {
    const rows = $$('tr').filter((r) => r.querySelector('td'));
    const items = rows.map((r) => {
      const id = (txt(r).match(/ZEDMSME\d+/) || [''])[0];
      const assess = $$('a', r).find((a) => /DaDetails/.test(a.getAttribute('href') || ''));
      const accept = $$('button', r).find((b) => /^accept$/i.test(txt(b)));
      const lines = (r.children[2] ? r.children[2].innerText : '').split('\n').map((x) => x.trim()).filter(Boolean);
      return { zedId: id, name: lines[1] || '', canAssess: !!assess && visible(assess), needsAccept: !!accept && visible(accept), href: assess ? assess.href : '', level: ((assess ? assess.href : '').match(/Certification=(\w+)/i) || ['', ''])[1] };
    }).filter((x) => x.zedId);
    return { ok: true, items };
  }

  const handlers = { getList: async () => getList(), ping: async () => ({ ok: true, page: location.pathname }), openAll, getCase: async () => getCase(), markOpened: async (m) => markOpened(m.hrefAttr), fetch: async (m) => fetchBytes(m.url), fillClause, fillBasic, setNotExempted, getResults: async () => getResults() };

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, send) => {
      const h = msg && handlers[msg.action];
      if (!h) return false;
      Promise.resolve(h(msg)).then(send).catch((e) => send({ ok: false, error: String((e && e.message) || e) }));
      return true;
    });
  }
})();
