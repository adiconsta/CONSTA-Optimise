// CONSTA RPG Fun 0.24.0 – prompt-uri cu taste, meniul de pauza (Esc), lista de jucatori (Home), tastele din M › Taste
const uesc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uroot = (id) => { let r = document.getElementById(id); if (!r) { r = document.createElement('div'); r.id = id; document.body.appendChild(r); } return r; };
const uhm = (s) => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${m}m` : `${m}m`; };
const umoney = (n) => Math.floor(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '$';

// ---------------- prompt „Apasa E” ----------------
let promptKey = '';
function uiPrompt(parts) {
  const r = uroot('csPrompt');
  if (!parts || !parts.length) { r.className = ''; promptKey = ''; return; }
  const key = JSON.stringify(parts);
  if (key === promptKey && r.className) return;
  promptKey = key;
  r.innerHTML = `<div class="cpin">${parts.map((p) => p.k ? `<kbd class="cpk">${uesc(p.k)}</kbd>` : `<span>${uesc(p.t.trim())}</span>`).join('')}</div>`;
  r.className = 'show';
}

// ---------------- meniul de pauza ----------------
let pz = null, pzQuit = 0;
const PZ_BTN = [
  ['resume', 'Continua', 'Inapoi in joc', 'play'],
  ['map', 'Harta', 'Harta GTA cu GPS', 'map'],
  ['hub', 'Meniul principal', 'Profil, joburi, magazin (M)', 'grid'],
  ['battlepass', 'Battlepass', 'Nivelurile sezonului', 'star'],
  ['players', 'Jucatori online', 'Cine e pe server (Home)', 'users'],
  ['keys', 'Taste', 'Vezi si schimba tastele', 'key'],
  ['settings', 'Setari GTA', 'Grafica, sunet, control', 'cog'],
];
const PZI = {
  play: '<path d="M7 5l12 7-12 7z"/>', map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  key: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  out: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>', chat: '<path d="M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.5A8 8 0 1 1 21 12z"/>',
};
const pzi = (k) => `<svg viewBox="0 0 24 24">${PZI[k] || ''}</svg>`;

function renderPause() {
  const r = uroot('csPause');
  if (!pz) { r.className = ''; r.innerHTML = ''; return; }
  const d = pz;
  const pct = d.need ? Math.max(0, Math.min(100, Math.round((d.xp || 0) / d.need * 100))) : 0;
  const quitArmed = Date.now() - pzQuit < 3500;
  r.className = 'show';
  r.innerHTML = `<div class="pzin">
    <aside class="pzl">
      <div class="pzbrand"><span class="kicker">MENIU DE PAUZA</span><h1>${uesc(d.server || 'CONSTA RPG Fun')}</h1></div>
      <div class="pzme">
        <div class="pzlv"><b>${d.level || 1}</b><span>NIVEL</span></div>
        <div class="pzwho"><strong>${uesc(d.name || 'Jucator')}${d.clan ? ` <em>[${uesc(d.clan)}]</em>` : ''}</strong><span>ID ${d.id} · ${uesc(d.street || '')}</span>
          <div class="pzxp"><i style="width:${pct}%"></i></div><small>${pct}% pana la nivelul ${(d.level || 1) + 1}</small></div>
      </div>
      <div class="pzstats"><div><span>Bani</span><b>${umoney(d.money)}</b></div><div><span>Banca</span><b>${umoney(d.bank)}</b></div>
        <div><span>Online</span><b>${d.online}/${d.slots}</b></div><div><span>Sesiunea asta</span><b>${uhm(d.session)}</b></div></div>
      <nav class="pznav">${PZ_BTN.map(([id, t, s, ic], i) => `<button class="pzb ${i === 0 ? 'pri' : ''}" data-pz="${id}" style="--i:${i}"><i>${pzi(ic)}</i><span><b>${t}</b><small>${s}</small></span></button>`).join('')}
        ${d.discord ? `<button class="pzb" data-pz="discord" style="--i:7"><i>${pzi('chat')}</i><span><b>Discord</b><small id="pzDc">Copiaza link-ul</small></span></button>` : ''}
        <button class="pzb bad ${quitArmed ? 'armed' : ''}" data-pz="quit" style="--i:8"><i>${pzi('out')}</i><span><b>${quitArmed ? 'Sigur? Apasa din nou' : 'Iesi de pe server'}</b><small>Progresul e salvat</small></span></button>
      </nav>
      <p class="pzhint"><kbd>Esc</kbd> inapoi in joc</p>
    </aside>
    <section class="pzr">
      <div class="pzcard"><span class="kicker">NOUTATI</span>${(d.news || []).map((n, i) => `<div class="pznews ${i === 0 ? 'new' : ''}"><em>${uesc(n.v)}</em><p>${uesc(n.t)}</p></div>`).join('')}</div>
      <div class="pzcard"><span class="kicker">REGULI SCURTE</span><ol class="pzrules">${(d.rules || []).map((x) => `<li>${uesc(x)}</li>`).join('')}</ol></div>
    </section>
  </div>`;
}

function uiCopy(t) {
  const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select();
  try { document.execCommand('copy'); } catch (e) {}
  a.remove();
}

// ---------------- lista de jucatori ----------------
let pl = null, plQ = '';
const pingBars = (p) => { const n = p < 60 ? 4 : p < 110 ? 3 : p < 180 ? 2 : 1; return `<span class="plping p${n}" title="${p} ms">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}<em>${p}</em></span>`; };
function renderPlayers(keepFocus) {
  const r = uroot('csPlayers');
  if (!pl) { r.className = ''; r.innerHTML = ''; return; }
  const q = plQ.toLowerCase();
  const rows = (pl.list || []).filter((p) => !q || String(p.id) === q || (p.name || '').toLowerCase().includes(q) || (p.clan || '').toLowerCase().includes(q));
  r.className = 'show';
  r.innerHTML = `<div class="plwin"><i class="sglow"></i>
    <div class="plhead"><div><span class="kicker">JUCATORI ONLINE</span><h2>${uesc(pl.server || 'CONSTA')}</h2></div><div class="plcount"><b>${(pl.list || []).length}</b><span>/ ${pl.slots}</span></div></div>
    <input id="plQ" class="plq" placeholder="Cauta dupa nume, ID sau clan…" value="${uesc(plQ)}" spellcheck="false">
    <div class="plcols"><span>ID</span><span>Jucator</span><span>Nivel</span><span>Ce face</span><span>Ping</span></div>
    <div class="pllist">${rows.map((p) => `<div class="plrow ${p.id === pl.me ? 'me' : ''}">
        <span class="plid">${p.id}</span>
        <span class="plname">${p.clan ? `<em style="--cc:${uesc(p.clanColor || '#3DD6F5')}">[${uesc(p.clan)}]</em>` : ''}<b>${uesc(p.name)}</b>${p.rank ? `<i class="plrank">${uesc(p.rank)}</i>` : ''}${p.id === pl.me ? '<i class="plyou">TU</i>' : ''}</span>
        <span class="pllv">${p.level}</span>
        <span class="pljob">${p.faction ? `<i class="pf">${uesc(p.faction)}</i>` : p.job ? `<i>${uesc(p.job)}</i>` : '<i class="idle">Liber</i>'}</span>
        ${pingBars(p.ping || 0)}</div>`).join('') || '<p class="plempty">Nimeni cu numele asta.</p>'}</div>
    <div class="plfoot"><button class="sghost" data-pl="refresh">Reimprospateaza</button><button class="sghost" data-pl="close">Inchide · ${uesc(pl.key || bindLabel('ck_players') || 'Home')} / Esc</button></div>
  </div>`;
  if (keepFocus) { const i = document.getElementById('plQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}

// ---------------- tastele (M › Taste) ----------------
let binds = null, bindCap = null, bindMsg = '';
const VK = (() => {
  const m = {};
  for (let c = 65; c <= 90; c++) m['Key' + String.fromCharCode(c)] = [c, String.fromCharCode(c)];
  for (let d = 0; d <= 9; d++) { m['Digit' + d] = [48 + d, String(d)]; m['Numpad' + d] = [96 + d, 'Num' + d]; }
  for (let f = 1; f <= 12; f++) m['F' + f] = [111 + f, 'F' + f];
  Object.assign(m, {
    Space: [32, 'Space'], Enter: [13, 'Enter'], Tab: [9, 'Tab'], Backspace: [8, 'Backspace'], CapsLock: [20, 'Caps'],
    ShiftLeft: [16, 'Shift'], ShiftRight: [16, 'Shift'], ControlLeft: [17, 'Ctrl'], ControlRight: [17, 'Ctrl'], AltLeft: [18, 'Alt'], AltRight: [18, 'Alt'],
    Home: [36, 'Home'], End: [35, 'End'], PageUp: [33, 'PgUp'], PageDown: [34, 'PgDn'], Insert: [45, 'Insert'], Delete: [46, 'Delete'],
    ArrowLeft: [37, '←'], ArrowUp: [38, '↑'], ArrowRight: [39, '→'], ArrowDown: [40, '↓'],
    Backquote: [192, '`'], Minus: [189, '-'], Equal: [187, '='], BracketLeft: [219, '['], BracketRight: [221, ']'], Backslash: [220, '\\'],
    Semicolon: [186, ';'], Quote: [222, "'"], Comma: [188, ','], Period: [190, '.'], Slash: [191, '/'],
    NumpadAdd: [107, 'Num+'], NumpadSubtract: [109, 'Num-'], NumpadMultiply: [106, 'Num*'], NumpadDivide: [111, 'Num/'], NumpadDecimal: [110, 'Num.'],
  });
  return m;
})();
function bindLabel(id) { const b = binds && binds.list.find((x) => x.id === id); return b ? b.key : ''; }
function bindsSection() {
  if (big && big.binds && !binds) binds = big.binds;
  if (!binds) return '';
  const groups = {};
  binds.list.forEach((b) => { (groups[b.group] = groups[b.group] || []).push(b); });
  const count = {};
  binds.list.forEach((b) => { count[b.key] = (count[b.key] || 0) + 1; });
  const okPair = (b) => b.key === 'Y' && (b.id === 'ck_self' || b.id === 'ck_door_yes') && count.Y === 2;
  return `<div class="kbwrap"><div class="kbhead"><div><span class="kicker">TASTELE TALE</span><h3>Click pe o tasta ca s-o schimbi</h3>
      <p class="muted">Apesi tasta noua si merge imediat. Se salveaza pe calculatorul tau. ${binds.raw ? '' : '<b class="bad">Jocul tau nu stie tastele directe: schimba-le din Esc › Setari GTA › Taste › FiveM.</b>'}</p></div>
      <button class="ghost" data-kbreset>Toate inapoi la normal</button></div>
    ${bindMsg ? `<p class="kbmsg">${uesc(bindMsg)}</p>` : ''}
    <div class="kbgrid">${Object.entries(groups).map(([g, l]) => `<div class="kbgroup"><span class="hsect">${uesc(g)}</span>${l.map((b) => `
      <div class="kbrow ${bindCap === b.id ? 'cap' : ''} ${count[b.key] > 1 && !okPair(b) ? 'dup' : ''}">
        <span class="kbl">${uesc(b.label)}${b.hold ? ' <em>(tii apasat)</em>' : ''}${count[b.key] > 1 && !okPair(b) ? ' <em class="bad">· aceeasi tasta ca alta actiune</em>' : ''}</span>
        <button class="kbkey ${b.custom ? 'custom' : ''}" data-kbset="${b.id}">${bindCap === b.id ? 'Apasa tasta…' : uesc(b.key)}</button>
        ${b.custom ? `<button class="kbreset" data-kbdef="${b.id}" title="Inapoi la ${uesc(b.def)}">↺</button>` : '<span class="kbreset off"></span>'}
      </div>`).join('')}</div>`).join('')}</div></div>`;
}
function rerenderKeys() { if (typeof renderBig === 'function' && big && big.tab === 'keys') renderBig(); }

// tasta noua: o prindem inaintea oricarui alt handler (Esc anuleaza)
document.addEventListener('keydown', (e) => {
  if (!bindCap) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Escape') { bindCap = null; bindMsg = ''; return rerenderKeys(); }
  const k = VK[e.code];
  if (!k) { bindMsg = `Tasta „${e.key}” nu se poate folosi. Alege alta.`; return rerenderKeys(); }
  const id = bindCap; bindCap = null; bindMsg = '';
  post('keySet', { id, vk: k[0], label: k[1] });
}, true);

// ---------------- click-uri ----------------
document.addEventListener('click', (e) => {
  const kb = e.target.closest('[data-kbset]');
  if (kb) { bindCap = bindCap === kb.dataset.kbset ? null : kb.dataset.kbset; bindMsg = ''; return rerenderKeys(); }
  const kd = e.target.closest('[data-kbdef]');
  if (kd) return post('keySet', { id: kd.dataset.kbdef, reset: true });
  if (e.target.closest('[data-kbreset]')) return post('keyResetAll');
  if (pz) {
    const b = e.target.closest('[data-pz]');
    if (!b) return;
    const a = b.dataset.pz;
    if (a === 'quit') { if (Date.now() - pzQuit < 3500) return post('pauseAct', { act: 'quit' }); pzQuit = Date.now(); renderPause(); setTimeout(() => pz && renderPause(), 3600); return; }
    if (a === 'discord') { uiCopy(pz.discord); const s = document.getElementById('pzDc'); if (s) s.textContent = 'Copiat! Lipeste-l in browser'; return; }
    return post('pauseAct', { act: a });
  }
  if (pl) {
    const b = e.target.closest('[data-pl]');
    if (b && b.dataset.pl === 'close') { pl = null; renderPlayers(); return post('playersClose'); }
    if (b && b.dataset.pl === 'refresh') return post('playersRefresh');
  }
});
document.addEventListener('input', (e) => { if (pl && e.target.id === 'plQ') { plQ = e.target.value; renderPlayers(true); } });
document.addEventListener('keydown', (e) => {
  if (pz && e.key === 'Escape') { e.stopPropagation(); pz = null; renderPause(); post('pauseClose'); return; }
  if (pl && (e.key === 'Escape' || (e.target.id !== 'plQ' && binds && VK[e.code] && VK[e.code][1] === bindLabel('ck_players')))) { e.stopPropagation(); pl = null; plQ = ''; renderPlayers(); post('playersClose'); }
});

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  if (type === 'keyPrompt') uiPrompt(d);
  else if (type === 'pause') { pz = d; pzQuit = 0; renderPause(); }
  else if (type === 'players') { pl = d; if (!d) plQ = ''; renderPlayers(!!d); }
  else if (type === 'keybinds') { binds = d; if (big) big.binds = d; rerenderKeys(); hudKeys(); }
  else if (type === 'big' && d && d.binds) { binds = d.binds; bindCap = null; bindMsg = ''; }
  else if (type === 'close') { if (pz) { pz = null; renderPause(); } if (pl) { pl = null; renderPlayers(); } bindCap = null; }
});

// indiciile de taste din HUD (dreapta jos) arata tastele tale
function hudKeys() { if (!binds) return; document.querySelectorAll('[data-kb]').forEach((el) => { const l = bindLabel(el.dataset.kb); if (l) el.textContent = l; }); }
