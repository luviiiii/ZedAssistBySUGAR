// Mock of the assessor portal (Bronze) and of Google's AI. Like the real portal: Validate shows only after every document is opened,
// opening one is saved on the server and redraws all icons (old icons go dead), and forms stay open after saving.
const http = require('http'), fs = require('fs'), path = require('path');
exports.saves = []; exports.finals = []; exports.ai = []; exports.visits = [];
const codes = ['1.1', '1.2', '2.1', '2.2', '3.1', '3.2', '3.3', '4.1', '4.2', '5.1', '5.2', '6.1', '6.2', '6.3', '7.1'];
const docsOf = (c) => ({ '2.2': 4, '3.2': 6, '3.3': 0, '4.2': 2, '6.2': 0 }[c] ?? 1);
const LAT = 21.3493297, LON = 72.897678;
const page = (id, lvl) => `<!doctype html><style>.ng-hide{display:none!important}.modal{display:none}.modal.show{display:block}</style>
<div id="overview-tab-pane"><table>${Object.entries({ 'ZED ID': id, 'Unit Name': 'UNIT ' + id.slice(-1), 'Unit Address': 'Surat', Certification: lvl, 'Document Submission Date': 'December 20, 2026', Latitude: LAT, Longitude: LON }).map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table></div>
<div id="basicInfo-tab-pane"><table><tr><td>1</td><td>Site Exterior Photos</td><td><img src="/Photos/a.jpg" width=20></td></tr><tr><td>2</td><td>Product photo</td><td><img src="/Photos/b.jpg" width=20></td></tr></table>
<input type="button" class="ng-hide b" value="Validate" ng-click="ValidateSiteExteriorPhotos()">${'<input type="button" class="ng-hide b" value="Validate" ng-click="ValidateProduct(p)">'.repeat(id === 'ZEDMSME1' ? 2 : 1)}</div>
<div id="elements-tab-pane"><table>${codes.map((c) => `<tr data-c="${c}"><th>${c}</th><td>Question ${c}</td><td><table>${Array.from({ length: docsOf(c) }, (_, i) => `<tr><td>${c === '3.2' && i === 5 ? 'Picture of Training records' : 'Doc ' + i}<a href="/Photos/x/Bronze/Evidences/${c}-${i}.${i % 2 ? 'jpg' : 'pdf'}" ng-click="UpdateTimestamp(e)" target="_blank"><img src="/red.png"></a></td></tr>`).join('')}</table></td><td></td><td></td><td><input type="button" class="ng-hide v" value="Validate" ng-click="UpdateConfirmanceNo(s)"><input type="radio" name="x${c}" ng-model="s.IsAssessmentExcempted" value="Yes"><input type="radio" name="x${c}" ng-model="s.IsAssessmentExcempted" value="No"></td></tr>`).join('')}</table></div>
<input type="checkbox" id="declare"><button id="final">Final Submit</button>
${['AssessorRemarks', 'ValidateSiteExterior', 'ValidateProduct'].map((m) => `<div class="modal" id="${m}"><input type="button" value="Close" class="c"><label><input type="radio" name="r${m}"> Yes</label><label><input type="radio" name="r${m}"> No</label><textarea></textarea><input type="submit" value="Submit"></div>`).join('')}
<div class="modal" id="Allot"><img onclick="this.parentElement.classList.remove('show')" src="/red.png"><div class="modal-footer"><input type="button" value="Close"></div></div><div class="modal" id="note">Success <button>OK</button></div>
<script>
const Q=(s,r)=>[...(r||document).querySelectorAll(s)];let cur=null;const post=(p,o)=>fetch(p,{method:'POST',body:JSON.stringify(o)});
document.querySelector('#final').onclick=()=>post('/final',{});document.querySelector('#declare').onclick=()=>post('/final',{});
const opened=new Set(),html={};
function redraw(){Q('[data-c]').forEach(r=>{const c=r.dataset.c,cell=r.children[2];html[c]=html[c]||cell.innerHTML;Q('a',cell).forEach(a=>a.onclick=null);cell.innerHTML=html[c];const as=Q('a',cell);
 as.forEach((a,i)=>{const k=c+':'+i;if(opened.has(k))a.firstElementChild.src='/blue.png';a.onclick=()=>fetch('/open',{method:'POST',body:'{}'}).then(()=>{opened.add(k);redraw()})});
 if(as.every((a,i)=>opened.has(c+':'+i))&&!r.children[3].textContent)Q('.v',r)[0].classList.remove('ng-hide')})}redraw();
Q('#basicInfo-tab-pane img').forEach(i=>i.addEventListener('click',()=>{i.dataset.o=1;document.querySelector('#Allot').classList.add('show');if(Q('#basicInfo-tab-pane img').every(x=>x.dataset.o))Q('.b').forEach(b=>b.classList.remove('ng-hide'))}));
document.querySelector('#Allot .modal-footer input').onclick=()=>document.querySelector('#Allot').classList.remove('show');document.querySelector('#note button').onclick=()=>document.querySelector('#note').classList.remove('show');
Q('.v').forEach(b=>b.onclick=()=>open_('AssessorRemarks',b));Q('.b').forEach(b=>b.onclick=()=>open_(/Site/.test(b.getAttribute('ng-click'))?'ValidateSiteExterior':'ValidateProduct',b));
function open_(id,b){cur=b;const m=document.getElementById(id);Q('input[type=radio]',m).forEach(r=>r.checked=false);m.querySelector('textarea').value='';m.classList.add('show')}
Q('.modal').forEach(m=>{const c=m.querySelector('.c');if(!c)return;c.onclick=()=>m.classList.remove('show');m.querySelector('[type=submit]').onclick=()=>{const b=cur,r=b.closest('[data-c]'),y=Q('input[type=radio]',m)[0].checked,t=m.querySelector('textarea').value;const code=r?r.dataset.c:m.id;
 post('/save',{id:'${id}',code,y,t}).then(()=>{if(r){r.children[3].textContent=y?'Yes':'No';r.children[4].textContent=t;b.classList.add('ng-hide')}else b.value='Edit';document.querySelector('#note').classList.add('show')})}});
</script>`;
const list = () => `<table>${[['ZEDMSME1', 'Bronze', 1], ['ZEDMSME2', 'Bronze', 1], ['ZEDMSME3', 'Silver', 1], ['ZEDMSME4', 'Bronze', 0], ['ZEDMSME5', 'Bronze', 1]].map(([i, l, a]) => `<tr><td>1</td><td>x</td><td>${i}<br>UNIT ${i.slice(-1)}</td><td>${a ? `<a href="/Assessment/DaDetails?zedId=${i}&Certification=${l}">ASSESS</a>` : '<button>ACCEPT</button>'}</td></tr>`).join('')}</table>`;
function answer(prompt) {
  const unit = /Unit name on record: (.*)/.exec(prompt)[1], imgs = [...prompt.matchAll(/^Image (\d+):/gm)].map((m) => +m[1]);
  const clauses = [...prompt.matchAll(/### Clause (\S+) - [\s\S]*?answers keys:\n(\{[\s\S]*?\n\})/g)].map(([, code, keys]) => ({ code, confidence: 'high', notes: 'ok', answers: Object.keys(JSON.parse(keys)).map((key) => ({ key,
    value: key === 'rows' ? '[{"order":"01-12-26","dispatch":"03-12-26","delivery":"04-12-26"},{"order":"05-12-26","dispatch":"06-12-26","delivery":"07-12-26"}]' : key === 'check:isFood' ? 'false' : key.startsWith('check:') ? 'true' : key === 'input:feSerial' ? 'A1' : key === 'input:feRefill' ? (unit === 'UNIT 2' ? '01-01-2026' : '01-06-2099') : key === 'input:periodFrom' ? '01-10-2026' : key === 'input:periodTo' ? '31-10-2026' : '10-12-2026' })) }));
  return { stamps: imgs.map((image) => ({ image, date: '2026-12-20', lat: LAT, lon: LON })), clauses };
}
exports.start = () => new Promise((ok) => { const s = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); r.setHeader('access-control-allow-origin', '*'); r.setHeader('access-control-allow-headers', '*');
  if (q.method === 'OPTIONS') return r.end();
  if (q.method === 'POST') { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
    if (/generateContent/.test(u.pathname)) { exports.ai.push(u.pathname); if (/flash-lite/.test(u.pathname)) { r.statusCode = 503; return r.end('{"error":"high demand"}'); }
      return setTimeout(() => r.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer(JSON.parse(b).contents[0].parts.at(-1).text)) }] } }] })), 6000); }
    setTimeout(() => { if (u.pathname === '/save') exports.saves.push(JSON.parse(b)); if (u.pathname === '/final') exports.finals.push(1); r.end('{}'); }, u.pathname === '/open' ? 300 : 150); }); return; }
  if (/\/v1beta\/models/.test(u.pathname)) return r.end(JSON.stringify({ models: ['gemini-9-flash-lite', 'gemini-9-flash'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) }));
  if (/\.(jpg|pdf)$/.test(u.pathname)) { const e = u.pathname.slice(-3); r.setHeader('content-type', e === 'pdf' ? 'application/pdf' : 'image/jpeg'); return setTimeout(() => r.end(fs.readFileSync(path.join(__dirname, 'photo.' + e))), 200); }
  r.setHeader('content-type', 'text/html');
  if (/DaDetails/.test(u.pathname)) exports.visits.push(u.searchParams.get('zedId'));
  r.end(/DaVerification/.test(u.pathname) ? list() : /DaDetails/.test(u.pathname) ? page(u.searchParams.get('zedId'), u.searchParams.get('Certification')) : 'home');
}).listen(0, '127.0.0.1', () => ok(s)); });
