// CONSTA RPG Fun 0.23.0 – fereastra de muzica (radio in masina, boxa, club, casa). Sunetul il canta xsound.
let mus = null;   // { title, kind, now, presets, recent, vol }
RICON.music = '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>';
const mesc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mShort = (u) => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname.slice(0, 26) + (x.pathname.length > 26 ? '…' : '') : ''); } catch { return u; } };
const mValid = (u) => /^https:\/\/\S+$/i.test(u) && (/^(https:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(u) || /\.(mp3|ogg|wav|m4a|aacp?)(\?|#|$)/i.test(u));

function musRoot() {
  let r = document.getElementById('musicWin');
  if (!r) { r = document.createElement('div'); r.id = 'musicWin'; document.body.appendChild(r); }
  return r;
}

function musRender() {
  const r = musRoot();
  if (!mus) { r.className = ''; r.innerHTML = ''; return; }
  const n = mus.now;
  const vol = Math.round((mus.vol ?? 0.35) * 100);
  const chips = (list, cls) => list.map((p, i) => `<button class="mchip ${cls}" data-mpick="${cls}:${i}" title="${mesc(p.url)}"><i>${ric('music')}</i><span>${mesc(p.title || p.name || mShort(p.url))}</span></button>`).join('');
  r.className = 'show';
  r.innerHTML = `<div class="mwin"><i class="sglow"></i>
    <div class="mhead"><span class="kicker">MUZICA · O AUD SI CEI DIN JUR</span><h2>${mesc(mus.title)}</h2></div>
    <div class="mnow ${n ? 'on' : ''}">
      <div class="meq">${'<b></b>'.repeat(5)}</div>
      <div class="mnt"><span>${n ? 'CANTA ACUM' : 'NU CANTA NIMIC'}</span><strong>${n ? mesc(n.title || mShort(n.url)) : 'Pune un link mai jos'}</strong></div>
      ${n ? '<button class="sghost bad" data-mstop>Opreste</button>' : ''}
    </div>
    <label class="mvol"><span class="sflab">Volum</span><input type="range" min="2" max="100" value="${vol}" data-mvol><em>${vol}%</em></label>
    <div class="mform">
      <input type="text" id="mUrl" maxlength="300" placeholder="Link YouTube sau mp3 (https://...)" spellcheck="false">
      <input type="text" id="mTitle" maxlength="60" placeholder="Nume (optional)">
      <button class="btn primary" data-mplay>Pune melodia</button>
    </div>
    <p class="merr" id="mErr"></p>
    ${(mus.presets || []).length ? `<div class="mgrp"><span class="sflab">Radiouri</span><div class="mchips">${chips(mus.presets, 'p')}</div></div>` : ''}
    ${(mus.recent || []).length ? `<div class="mgrp"><span class="sflab">Puse recent</span><div class="mchips">${chips(mus.recent, 'r')}</div></div>` : ''}
    <div class="sbtns"><button class="sghost" data-mclose>Inchide · ESC</button></div>
  </div>`;
  setTimeout(() => { const i = document.getElementById('mUrl'); if (i) i.focus(); }, 40);
}

function musClose(send) { if (!mus) return; mus = null; musRender(); if (send) post('musicClose'); }
function musPlay(url, title) {
  url = String(url || '').trim();
  if (!mValid(url)) { const e = document.getElementById('mErr'); if (e) e.textContent = 'Link invalid: merge YouTube (youtube.com / youtu.be) sau un fisier audio https://... .mp3'; return; }
  post('musicPlay', { url, title: String(title || '').trim(), vol: mus.vol });
}

let mVolT = null;
document.addEventListener('input', (e) => {
  const v = e.target.closest('[data-mvol]');
  if (!v || !mus) return;
  mus.vol = Number(v.value) / 100;
  v.nextElementSibling.textContent = v.value + '%';
  clearTimeout(mVolT);
  mVolT = setTimeout(() => post('musicVol', { vol: mus.vol }), 180);
});
document.addEventListener('click', (e) => {
  if (!mus) return;
  if (e.target.closest('[data-mclose]')) return musClose(true);
  if (e.target.closest('[data-mstop]')) return post('musicStop');
  if (e.target.closest('[data-mplay]')) return musPlay(document.getElementById('mUrl').value, document.getElementById('mTitle').value);
  const c = e.target.closest('[data-mpick]');
  if (c) {
    const [k, i] = c.dataset.mpick.split(':');
    const it = (k === 'p' ? mus.presets : mus.recent)[Number(i)];
    if (it) musPlay(it.url, it.title || it.name);
  }
});
document.addEventListener('keydown', (e) => {
  if (!mus) return;
  if (e.key === 'Escape') { e.stopPropagation(); musClose(true); }
  if (e.key === 'Enter' && (e.target.id === 'mUrl' || e.target.id === 'mTitle')) musPlay(document.getElementById('mUrl').value, document.getElementById('mTitle').value);
});
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  if (type === 'musicPanel') { mus = d; musRender(); }
  else if (type === 'musicNow') { if (mus) { mus.now = d; if (d) mus.vol = d.vol; musRender(); } }
  else if (type === 'close') { if (mus) { mus = null; musRender(); } }
});
