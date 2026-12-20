// CONSTA Staff – bannerul de duty, panoul de tickete si /cadmin
const $ = (id) => document.getElementById(id);
const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'consta_staff';
const post = (name, data = {}) => fetch(`https://${RES}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => {});
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => Math.floor(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ago = (t) => { const s = Math.max(0, Math.floor(Date.now() / 1000 - t)); return s < 60 ? 'acum' : s < 3600 ? `acum ${Math.floor(s / 60)} min` : s < 86400 ? `acum ${Math.floor(s / 3600)} h` : `acum ${Math.floor(s / 86400)} zile`; };
const catClass = (c) => 'c-' + String(c || '').toLowerCase().split(' ')[0];
const RANKS = { helper: 1, moderator: 2, admin: 3, owner: 4 };

let tickets = [], filter = 'open', selId = null, me = '', rank = null;
let players = [], selPlayer = null, catalog = null;
let duty = {};

// ---------------- duty ----------------
function renderDuty(d) {
  duty = d;
  $('duty').classList.toggle('show', !!d.on);
  document.querySelectorAll('.tool').forEach((el) => el.classList.toggle('on', !!d[el.dataset.t]));
  $('dSpeed').classList.toggle('show', !!(d.noclip || d.freecam));
  $('dBars').innerHTML = [1, 2, 3, 4, 5].map((i) => `<i class="${i <= d.speed ? 'on' : ''}"></i>`).join('');
  const t = $('dTicket');
  if (d.ticket) { t.classList.add('show'); t.innerHTML = `<b>Ticket activ #${d.ticket.id}</b> · ${esc(d.ticket.player)}<br><span class="muted">F6 teleport la el · F7 inapoi</span>`; }
  else t.classList.remove('show');
}

// ---------------- panou ----------------
function openPanel(o) {
  rank = o.rank;
  $('pRank').textContent = rank || '';
  $('tabAdmin').style.display = (RANKS[rank] || 0) >= 3 ? '' : 'none';
  $('panel').classList.add('show');
  showTab(o.tab || 'tickets');
}

function showTab(tab) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('tTickets').classList.toggle('show', tab === 'tickets');
  $('tAdmin').classList.toggle('show', tab === 'admin');
}

function visibleTickets() {
  if (filter === 'closed') return tickets.filter((t) => t.status === 'closed');
  if (filter === 'mine') return tickets.filter((t) => t.status !== 'closed' && t.taker && t.taker === me);
  return tickets.filter((t) => t.status !== 'closed');
}

function renderTickets() {
  document.querySelectorAll('[data-f]').forEach((b) => {
    const n = b.dataset.f === 'open' ? tickets.filter((t) => t.status !== 'closed').length : b.dataset.f === 'mine' ? tickets.filter((t) => t.status !== 'closed' && t.taker === me).length : null;
    b.textContent = { open: 'Deschise', mine: 'Ale mele', closed: 'Inchise' }[b.dataset.f] + (n !== null ? ` · ${n}` : '');
    b.classList.toggle('on', b.dataset.f === filter);
  });
  const list = visibleTickets();
  if (selId === null && list.length) selId = list[0].id;
  $('tList').innerHTML = list.map((t) => `<div class="titem ${t.id === selId ? 'sel' : ''}" data-id="${t.id}">
      <div class="r1"><code>#${t.id}</code><b>${esc(t.text)}</b><span class="cat ${catClass(t.cat)}">${esc(t.cat)}</span></div>
      <div class="r2"><span>${esc(t.player)}${t.pid ? ' · ID ' + t.pid : ''}</span><span>${t.taker ? 'preluat de ' + esc(t.taker) : ago(t.created)}</span></div></div>`).join('') || '<p class="muted">Niciun ticket aici.</p>';
  renderDetail();
}

function renderDetail() {
  const t = tickets.find((x) => x.id === selId);
  if (!t) { $('tDetail').innerHTML = '<p class="empty">Alege un ticket din stanga.</p>'; return; }
  const msgs = Array.isArray(t.messages) ? t.messages : [];
  const status = t.status === 'closed' ? 'Inchis' : t.status === 'taken' ? 'Preluat' : 'Neluat';
  $('tDetail').innerHTML = `
    <div><span class="muted">#${t.id} · ${esc(t.cat)} · deschis ${ago(t.created)} · ${status}</span><h1 style="font-size:22px;margin-top:4px">${esc(t.text)}</h1></div>
    <div class="who"><b>${esc(t.player)}</b><span class="muted">${t.online ? 'ID ' + t.pid + ' · online' : 'offline'}</span><i class="${t.online ? 'on' : ''}"></i></div>
    <div class="msgs">${msgs.map((m) => `<div class="msg ${m.staff ? 'me' : ''}"><small>${esc(m.from)}</small>${esc(m.text)}</div>`).join('') || '<p class="muted">Niciun mesaj inca. Raspunsul tau ajunge in chatul jucatorului; el raspunde cu /r.</p>'}</div>
    <div class="reply"><input id="rText" maxlength="300" placeholder="Scrie un raspuns…"><button class="ghost" data-act="reply">Trimite</button></div>
    <div class="acts">
      <button class="primary" data-act="take" ${t.status !== 'open' ? 'disabled' : ''}>Ia ticketul</button>
      <button class="soft" data-act="tp" ${t.online ? '' : 'disabled'}>Teleport la el</button>
      <button class="soft" data-act="bring" ${t.online ? '' : 'disabled'}>Adu-l la mine</button>
      <button class="soft good" data-act="close" ${t.status === 'closed' ? 'disabled' : ''}>Inchide rezolvat</button>
    </div>`;
}

// ---------------- admin ----------------
function renderPlayers() {
  if (selPlayer === null && players.length) selPlayer = players[0].id;
  $('aPlayers').innerHTML = players.map((p) => `<div class="titem ${p.id === selPlayer ? 'sel' : ''}" data-pid="${p.id}">
      <div class="r1"><code>[${p.id}]</code><b>${esc(p.name)}</b>${p.rank ? `<span class="cat c-intrebare">${esc(p.rank)}</span>` : ''}</div>
      <div class="r2"><span>Nivel ${p.level}</span><span>${fmt(p.money)} bani</span></div></div>`).join('') || '<p class="muted">Niciun jucator online.</p>';
  const p = players.find((x) => x.id === selPlayer);
  if (!p) { $('aDetail').innerHTML = '<p class="empty">Alege un jucator.</p>'; return; }
  const tg = (k, label) => `<div class="tool ${duty[k] ? 'on' : ''}" data-toggle="${k}" style="cursor:pointer"><div><b>${label}</b></div><em></em></div>`;
  $('aDetail').innerHTML = `
    <div><span class="muted">ID ${p.id}${p.rank ? ' · ' + esc(p.rank) : ''}</span><h1 style="font-size:24px">${esc(p.name)}</h1></div>
    <div class="grid3"><div class="box"><span>Nivel</span><b>${p.level}</b></div><div class="box"><span>XP</span><b>${fmt(p.xp)}</b></div><div class="box"><span>Bani</span><b>${fmt(p.money)}</b></div></div>
    <div class="acts">
      <button class="soft" data-adm="xp" data-v="1000">+1.000 XP</button>
      <button class="soft" data-adm="level">+1 nivel</button>
      <button class="soft" data-adm="money" data-v="10000">+10.000 bani</button>
      <div class="reply"><input id="lvlInput" type="number" min="1" max="100" placeholder="Nivel"><button class="soft" data-adm="setlevel">Seteaza</button></div>
    </div>
    <span class="label">TELEPORT</span>
    <div class="acts"><button class="soft" data-adm="tp">Teleport la el</button><button class="soft" data-adm="bring">Adu-l la mine</button><button class="soft" data-adm="event">Eveniment acum</button><span></span></div>
    <span class="label">DA ITEM / ARMA</span>
    ${catalog ? `<div class="reply"><select id="gItem">${catalog.items.map((i) => `<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('')}</select><input id="gCount" type="number" min="1" max="999" value="1" style="flex:none;width:90px"><button class="soft" data-give="item">Da item</button></div>
    <div class="reply"><select id="gWeapon">${catalog.weapons.map((i) => `<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('')}</select><select id="gRar" style="flex:none;width:140px">${catalog.rarities.map((r) => `<option>${esc(r)}</option>`).join('')}</select><button class="soft" data-give="weapon">Da arma</button></div>` : '<p class="muted">Se incarca lista…</p>'}
    <span class="label">MODURI DE TEST (la duty)</span>
    <div class="toggles">${tg('noclip', 'Noclip (F2)')}${tg('god', 'God mode (F5)')}${tg('invisible', 'Invizibil (F4)')}${tg('ids', 'ID-uri deasupra capului (F9)')}</div>
    <div class="grow"></div>
    <div class="row" style="justify-content:flex-start"><button class="soft danger" data-adm="reset">Reseteaza progresul…</button></div>`;
}

// ---------------- click-uri ----------------
document.addEventListener('click', (e) => {
  const el = (s) => e.target.closest(s);
  if (el('[data-close]')) return close();
  if (el('.tab')) return showTab(el('.tab').dataset.tab);
  if (el('[data-f]')) { filter = el('[data-f]').dataset.f; selId = null; return renderTickets(); }
  if (el('.titem[data-id]')) { selId = Number(el('.titem[data-id]').dataset.id); return renderTickets(); }
  if (el('.titem[data-pid]')) { selPlayer = Number(el('.titem[data-pid]').dataset.pid); return renderPlayers(); }
  if (el('[data-c]')) { document.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', b === el('[data-c]'))); return; }
  if (el('[data-toggle]')) return post('toggle', { what: el('[data-toggle]').dataset.toggle });
  const act = el('[data-act]');
  if (act && !act.disabled) {
    const text = act.dataset.act === 'reply' ? ($('rText')?.value || '').trim() : undefined;
    if (act.dataset.act === 'reply' && !text) return;
    if (act.dataset.act === 'tp' || act.dataset.act === 'bring') close(true);
    return post('action', { act: act.dataset.act, id: selId, text });
  }
  const adm = el('[data-adm]');
  if (adm) {
    let a = adm.dataset.adm, v = adm.dataset.v;
    if (a === 'setlevel') { const n = Number($('lvlInput')?.value); if (!n) return; a = 'level'; v = n; }
    // resetarea cere doua click-uri (fara ferestre de confirmare in joc)
    if (a === 'reset' && adm.dataset.armed !== '1') { adm.dataset.armed = '1'; adm.textContent = 'Apasa din nou: se sterge tot progresul'; return; }
    if (a === 'tp' || a === 'bring') close(true);
    return post('admin', { act: a, target: selPlayer, value: v });
  }
  if (el('#aRefresh')) return post('refresh');
  if (el('[data-give]')) {
    const kind = el('[data-give]').dataset.give;
    if (kind === 'item') return post('give', { target: selPlayer, kind, id: $('gItem').value, amount: Number($('gCount').value) || 1 });
    return post('give', { target: selPlayer, kind, id: $('gWeapon').value, amount: $('gRar').value });
  }
  if (el('#fSend')) {
    const text = $('fText').value.trim();
    if (text.length < 3) return;
    const cat = document.querySelector('[data-c].on')?.dataset.c || 'Intrebare';
    $('form').classList.remove('show');
    $('fText').value = '';
    post('createTicket', { cat, text });
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close();
  if (e.key === 'Enter' && document.activeElement?.id === 'rText') document.querySelector('[data-act="reply"]')?.click();
});

function close(silent) {
  $('panel').classList.remove('show');
  $('form').classList.remove('show');
  if (!silent) post('close');
}

let annTimer = null;
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'duty': renderDuty(d); if ($('tAdmin').classList.contains('show')) renderPlayers(); break;
    case 'count': $('dCount').textContent = `· ${d} tickete deschise`; break;
    case 'open': me = ''; openPanel(d); break;
    case 'tickets': tickets = (d && d.list) || []; me = (d && d.me) || ''; renderTickets(); break;
    case 'players': players = (d && d.list) || []; if (d && d.catalog) catalog = d.catalog; renderPlayers(); break;
    case 'newTicket': break;
    case 'hide': close(true); break;
    case 'ticketForm': $('form').classList.add('show'); setTimeout(() => $('fText').focus(), 50); break;
    case 'announce':
      $('aText').textContent = d;
      $('announce').classList.add('show');
      clearTimeout(annTimer);
      annTimer = setTimeout(() => $('announce').classList.remove('show'), 9000);
      break;
  }
});
