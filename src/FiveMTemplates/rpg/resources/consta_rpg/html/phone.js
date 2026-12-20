// CONSTA RPG Fun 0.8.0 – telefonul (L)
let ph = { open: false, app: 'home', d: null, thread: null, clock: '12:00', gps: null, compose: false, contactAdd: false };
const WALLS = [
  'linear-gradient(160deg,#0F2A3D,#1C9FC0 55%,#7CE7FF)', 'linear-gradient(160deg,#1a0f3d,#5B3FD9 55%,#B98CFF)', 'linear-gradient(160deg,#3d1a0f,#D9653F 55%,#FFC24B)',
  'linear-gradient(160deg,#0f3d22,#1FA35A 55%,#5EE38E)', 'linear-gradient(160deg,#3d0f2a,#C0306E 55%,#FF8AD8)', 'linear-gradient(160deg,#111,#333 55%,#666)',
  'radial-gradient(circle at 30% 20%,#3DD6F5,transparent 40%),radial-gradient(circle at 70% 80%,#B98CFF,transparent 45%),#0B1018', 'linear-gradient(200deg,#FFC24B,#FF6B6B 50%,#5B3FD9)',
];
const APPS = [
  ['msgs', 'Mesaje', '#34C759', '<path d="M4 5h16v11H8l-4 4z"/>'],
  ['bank', 'Banca', '#0A84FF', '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>'],
  ['chirp', 'Chirp', '#1DA1F2', '<path d="M22 6c-1 .5-2 .7-3 .8 1-.6 1.8-1.6 2-2.8-1 .6-2 1-3.2 1.2A5 5 0 0 0 9.4 9.6 14 14 0 0 1 3 5.7a5 5 0 0 0 1.5 6.6 5 5 0 0 1-2.2-.6 5 5 0 0 0 4 4.9 5 5 0 0 1-2.3.1 5 5 0 0 0 4.7 3.5A10 10 0 0 1 2 21.6 14 14 0 0 0 9.5 24c9 0 14-7.5 14-14v-.6c1-.7 1.8-1.6 2.5-2.6z" transform="scale(.85) translate(2 0)"/>'],
  ['gps', 'GPS', '#FF9F0A', '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.5"/>'],
  ['jobs', 'Joburi', '#FFD60A', '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2"/>'],
  ['arena', 'Arene', '#FF453A', '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/>'],
  ['raid', 'Raid', '#BF5AF2', '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'],
  ['clan', 'Clan', '#64D2FF', '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0 1 12 0M14 20a4.5 4.5 0 0 1 8 0"/>'],
  ['garage', 'Garaj', '#8E8E93', '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>'],
  ['faction', 'Cariere', '#0A84FF', '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'],
  ['camera', 'Camera', '#636366', '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>'],
  ['daily', 'Zilnic', '#FF375F', '<path d="M4 8h16v12H4zM4 8l2-4h12l2 4M12 8v12M8 4c0 2 4 4 4 4s4-2 4-4"/>'],
  ['settings', 'Setari', '#48484A', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'],
];
const svg = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
const ago2 = (t) => { const s = Math.max(0, Math.floor(Date.now() / 1000 - t)); return s < 60 ? 'acum' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' z'; };

function cname(h) { const c = ph.d && ph.d.contacts && ph.d.contacts[h]; return c || '@' + h; }
function threads() {
  const me = ph.d.me; const map = {};
  (ph.d.msgs || []).forEach((m) => { const o = m.from === me ? m.to : m.from; (map[o] = map[o] || []).push(m); });
  return Object.keys(map).map((k) => ({ h: k, list: map[k], last: map[k][map[k].length - 1] })).sort((a, b) => b.last.t - a.last.t);
}

function phHeader(title, back = 'home', extra = '') {
  return `<div class="phead"><button class="pback" data-pgo="${back}">‹</button><b>${esc(title)}</b>${extra || '<span></span>'}</div>`;
}

function renderPhone() {
  const el = $('pScreen');
  const d = ph.d;
  const wall = WALLS[((d && d.settings && d.settings.wall) || 1) - 1];
  el.style.background = ph.app === 'home' ? wall : '';
  el.className = 'pscreen ' + (ph.app === 'home' ? 'home' : 'app');
  const status = `<div class="pstatus"><b>${ph.clock}</b><span>5G ▮▮▮</span></div>`;
  let body = '';
  if (ph.app === 'home') {
    const unread = 0;
    body = `<div class="phome"><div class="pclock">${ph.clock}</div><div class="pdate">${d ? '@' + esc(d.me) : 'Se incarca…'}</div>
      <div class="pgrid">${APPS.map(([k, n, c, p]) => `<button class="papp" data-papp="${k}"><i style="background:${c}">${svg(p)}</i><span>${n}</span></button>`).join('')}</div>
      <div class="pdock">${['msgs', 'bank', 'chirp', 'gps'].map((k) => { const a = APPS.find((x) => x[0] === k); return `<button class="papp" data-papp="${k}"><i style="background:${a[2]}">${svg(a[3])}</i></button>`; }).join('')}</div></div>`;
  } else if (!d) {
    body = phHeader('Se incarca…') + '<div class="pbody"><p class="pmuted">Un moment…</p></div>';
  } else if (ph.app === 'msgs') {
    if (ph.thread) {
      const t = threads().find((x) => x.h === ph.thread);
      const list = t ? t.list : [];
      body = phHeader(cname(ph.thread), 'msgs', `<button class="picon" data-pcontact="${esc(ph.thread)}" title="Adauga la contacte">＋</button>`) +
        `<div class="pbody pchat" id="pChat">${list.map((m) => `<div class="bub ${m.from === d.me ? 'me' : ''}"><p>${esc(m.text)}</p><span>${ago2(m.t)}</span></div>`).join('') || '<p class="pmuted">Scrie primul mesaj.</p>'}</div>
        <div class="pcompose"><input id="pMsg" maxlength="300" placeholder="Mesaj…"><button data-psend>➤</button></div>`;
    } else if (ph.compose) {
      body = phHeader('Mesaj nou', 'msgs') + `<div class="pbody"><label class="plab">Catre (@cont sau ID)<input id="pTo" placeholder="@nume sau 12"></label>
        <span class="psect">ONLINE ACUM</span><div class="pchips">${(d.online || []).map((o) => `<button data-pthread="${esc(o.handle)}">${esc(o.name)} <em>ID ${o.id}</em></button>`).join('') || '<p class="pmuted">Nimeni altcineva online.</p>'}</div>
        <span class="psect">CONTACTE</span><div class="pchips">${Object.keys(d.contacts || {}).map((h) => `<button data-pthread="${esc(h)}">${esc(d.contacts[h])}</button>`).join('') || '<p class="pmuted">Niciun contact salvat.</p>'}</div>
        <button class="pbtn" data-pnewgo>Deschide conversatia</button></div>`;
    } else {
      const th = threads();
      body = phHeader('Mesaje', 'home', '<button class="picon" data-pcompose>✎</button>') + `<div class="pbody">${th.map((t) => `<button class="prow" data-pthread="${esc(t.h)}"><i class="pav">${esc(cname(t.h).replace('@', '').slice(0, 1).toUpperCase())}</i><div><b>${esc(cname(t.h))}</b><span>${t.last.from === d.me ? 'Tu: ' : ''}${esc(t.last.text)}</span></div><em>${ago2(t.last.t)}</em></button>`).join('') || '<p class="pmuted">Niciun mesaj. Apasa ✎ ca sa scrii cuiva.</p>'}</div>`;
    }
  } else if (ph.app === 'bank') {
    body = phHeader('Banca') + `<div class="pbody"><div class="pcard"><span>FLEECA · @${esc(d.me)}</span><b>${fmt(d.bank)}$</b><em>Cash la tine: ${fmt(d.cash)}$</em></div>
      <span class="psect">TRANSFER</span><label class="plab">Catre (ID sau @cont, online)<input id="pTrTo" placeholder="ex: 12 sau @radu"></label>
      <label class="plab">Suma<input id="pTrAmt" type="number" min="1" placeholder="0"></label><button class="pbtn" data-ptransfer>Trimite din banca</button>
      <span class="psect">ISTORIC</span>${(d.bankLog || []).map((l) => `<div class="plog"><div><b>${esc(l.text)}</b><span>${ago2(l.t)}</span></div><em class="${l.amount < 0 ? 'neg' : 'pos'}">${l.amount < 0 ? '−' : '+'}${fmt(Math.abs(l.amount))}$</em></div>`).join('') || '<p class="pmuted">Nicio miscare inca.</p>'}</div>`;
  } else if (ph.app === 'chirp') {
    body = phHeader('Chirp') + `<div class="pcompose top"><input id="pChirp" maxlength="200" placeholder="Ce se intampla in oras?"><button data-pchirp>Post</button></div>
      <div class="pbody">${(d.chirp || []).map((c) => `<div class="ptweet"><i class="pav">${esc(c.name.slice(0, 1).toUpperCase())}</i><div><b>${esc(c.name)}</b> ${c.tag ? `<em class="ptag">[${esc(c.tag)}]</em>` : ''}<span>@${esc(c.handle)} · ${ago2(c.t)}</span><p>${esc(c.text)}</p></div></div>`).join('') || '<p class="pmuted">Nicio postare. Fii primul!</p>'}</div>`;
  } else if (ph.app === 'gps') {
    body = phHeader('GPS') + `<div class="pbody">${ph.gps ? ph.gps.map((g) => `<button class="prow" data-pwp="${g.i}"><i class="pav gps">${icon(g.icon)}</i><div><b>${esc(g.name)}</b><span>${esc(g.sub)}</span></div><em>${g.km} km</em></button>`).join('') : '<p class="pmuted">Se incarca…</p>'}</div>`;
  } else if (ph.app === 'settings') {
    const s = d.settings || {};
    body = phHeader('Setari') + `<div class="pbody"><div class="pcard small"><span>NUMARUL TAU</span><b>@${esc(d.me)}</b><em>Prietenii iti scriu pe numele contului</em></div>
      <span class="psect">FUNDAL</span><div class="pwalls">${WALLS.map((w, i) => `<button data-pwall="${i + 1}" class="${(s.wall || 1) === i + 1 ? 'on' : ''}" style="background:${w}"></button>`).join('')}</div>
      <span class="psect">SUNET</span><button class="prow" data-psilent><div><b>Mod silentios</b><span>Fara sunet la mesaje noi</span></div><em class="ptog ${s.silent ? 'on' : ''}"></em></button>
      <span class="psect">CONTACTE</span>${Object.keys(d.contacts || {}).map((h) => `<div class="plog"><div><b>${esc(d.contacts[h])}</b><span>@${esc(h)}</span></div><button class="pmini" data-pdelc="${esc(h)}">Sterge</button></div>`).join('') || '<p class="pmuted">Adaugi contacte din conversatii (＋).</p>'}</div>`;
  }
  el.innerHTML = status + body + '<div class="phomebar" data-pgo="home"></div><div class="perr" id="pErr"></div>';
  const chat = $('pChat'); if (chat) chat.scrollTop = chat.scrollHeight;
}

function phErr(t) { const e = $('pErr'); if (!e) return; e.textContent = t; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
function peek(title, text) {
  const p = $('phonePeek');
  p.innerHTML = `<b>${esc(title)}</b><span>${esc(text)}</span>`;
  p.classList.remove('show'); void p.offsetWidth; p.classList.add('show');
  clearTimeout(p._t); p._t = setTimeout(() => p.classList.remove('show'), 4500);
}

document.addEventListener('click', (e) => {
  if (!ph.open) return;
  const el = (q) => e.target.closest('#phone ' + q);
  const a = el('[data-papp]');
  if (a) {
    const k = a.dataset.papp;
    if (['jobs', 'arena', 'raid', 'clan', 'garage', 'camera', 'daily', 'faction'].includes(k)) return post('phoneApp', { app: k });
    ph.app = k; ph.thread = null; ph.compose = false;
    if (k === 'gps') { ph.gps = null; postJson('phoneGps').then((r) => { ph.gps = r || []; if (ph.app === 'gps') renderPhone(); }); }
    return renderPhone();
  }
  if (el('[data-pgo]')) { const g = el('[data-pgo]').dataset.pgo; ph.app = g; ph.thread = null; ph.compose = false; return renderPhone(); }
  if (el('[data-pcompose]')) { ph.compose = true; return renderPhone(); }
  if (el('[data-pthread]')) { ph.app = 'msgs'; ph.compose = false; ph.thread = el('[data-pthread]').dataset.pthread; renderPhone(); setTimeout(() => $('pMsg') && $('pMsg').focus(), 50); return; }
  if (el('[data-pnewgo]')) { const t = ($('pTo').value || '').trim().toLowerCase().replace(/^@/, ''); if (!t) return; if (/^\d+$/.test(t)) { const o = (ph.d.online || []).find((x) => String(x.id) === t); if (!o) return phErr('Nu e niciun jucator online cu ID ' + t); ph.thread = o.handle; } else ph.thread = t; ph.compose = false; return renderPhone(); }
  if (el('[data-psend]')) return sendMsg();
  if (el('[data-pcontact]')) { const h = el('[data-pcontact]').dataset.pcontact; const on = (ph.d.online || []).find((x) => x.handle === h); return post('phoneContact', { handle: h, label: on ? on.name : h }); }
  if (el('[data-pdelc]')) return post('phoneContact', { handle: el('[data-pdelc]').dataset.pdelc, remove: true });
  if (el('[data-pchirp]')) { const t = $('pChirp').value.trim(); if (t) { post('phoneChirp', { text: t }); $('pChirp').value = ''; } return; }
  if (el('[data-ptransfer]')) { const to = $('pTrTo').value.trim(), amt = Math.floor(Number($('pTrAmt').value) || 0); if (!to || amt < 1) return phErr('Completeaza destinatarul si suma.'); return post('phoneTransfer', { to, amount: amt }); }
  if (el('[data-pwp]')) { const g = ph.gps.find((x) => String(x.i) === el('[data-pwp]').dataset.pwp); if (g) post('phoneWaypoint', { x: g.x, y: g.y, name: g.name }); return; }
  if (el('[data-pwall]')) { ph.d.settings = { ...(ph.d.settings || {}), wall: Number(el('[data-pwall]').dataset.pwall) }; post('phoneSettings', ph.d.settings); return renderPhone(); }
  if (el('[data-psilent]')) { ph.d.settings = { ...(ph.d.settings || {}), silent: !(ph.d.settings || {}).silent }; post('phoneSettings', ph.d.settings); return renderPhone(); }
});
function sendMsg() { const i = $('pMsg'); if (!i || !i.value.trim()) return; post('phoneSend', { to: ph.thread, text: i.value.trim() }); i.value = ''; }

document.addEventListener('focusin', (e) => { if (ph.open && e.target.closest('#phone') && e.target.matches('input')) post('phoneTyping', { on: true }); });
document.addEventListener('focusout', (e) => { if (ph.open && e.target.closest('#phone') && e.target.matches('input')) post('phoneTyping', { on: false }); });
document.addEventListener('keydown', (e) => {
  if (!ph.open) return;
  if (e.key === 'Escape') { e.preventDefault(); post('phoneClose'); return; }
  if (e.key === 'Enter') { if (document.activeElement && document.activeElement.id === 'pMsg') sendMsg(); if (document.activeElement && document.activeElement.id === 'pChirp') document.querySelector('[data-pchirp]').click(); }
});

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'phone':
      if (!d) { ph.open = false; $('phone').classList.remove('show'); if (document.activeElement) document.activeElement.blur(); break; }
      ph.open = true; ph.app = 'home'; ph.thread = null; ph.compose = false;
      ph.clock = String(d.hour).padStart(2, '0') + ':' + String(d.minute).padStart(2, '0');
      $('phone').classList.add('show'); renderPhone(); break;
    case 'phoneClock': ph.clock = String(d.hour).padStart(2, '0') + ':' + String(d.minute).padStart(2, '0'); { const s = document.querySelector('.pstatus b'); if (s) s.textContent = ph.clock; const c = document.querySelector('.pclock'); if (c) c.textContent = ph.clock; } break;
    case 'phoneData': ph.d = d; if (ph.open && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#phone'))) renderPhone(); break;
    case 'phoneMsg':
      if (ph.d) { ph.d.msgs = ph.d.msgs || []; ph.d.msgs.push(d); }
      if (d.inc && (!ph.open || ph.thread !== d.from)) peek('Mesaj de la ' + (d.fname || '@' + d.from), d.text);
      if (ph.open && ph.app === 'msgs') { const keep = $('pMsg') ? $('pMsg').value : null; renderPhone(); if (keep !== null && $('pMsg')) { $('pMsg').value = keep; $('pMsg').focus(); } }
      break;
    case 'phoneChirp':
      if (ph.d) { ph.d.chirp = [d, ...(ph.d.chirp || [])].slice(0, 80); }
      if (!ph.open || ph.app !== 'chirp') peek('Chirp · ' + d.name, d.text); else renderPhone();
      break;
    case 'phoneBank': if (ph.d) { ph.d.bank = d.bank; ph.d.cash = d.cash; ph.d.bankLog = d.log; if (ph.open && ph.app === 'bank') renderPhone(); } break;
    case 'phoneContacts': if (ph.d) { ph.d.contacts = d; if (ph.open) renderPhone(); } break;
    case 'phoneError': if (ph.open) phErr(d); else peek('Telefon', d); break;
  }
});
