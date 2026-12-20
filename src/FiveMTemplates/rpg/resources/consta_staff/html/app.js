// 0.22.3: scala pe rezolutie (1080p = 1, 1440p = 1.33, 4K = 2), ca in consta_rpg
(function () { const f = () => document.documentElement.style.setProperty('--s', Math.max(0.75, Math.min(2.2, window.innerHeight / 1080)).toFixed(3)); f(); window.addEventListener('resize', f); })();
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
let gTarget = '', gCat = 'item', gSel = null, gQty = 1, gRar = 'Legendar', gSearch = '', gLog = [];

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
  $('tabGive').style.display = (RANKS[rank] || 0) >= 3 ? '' : 'none';
  $('panel').classList.add('show');
  showTab(o.tab || 'tickets');
}

function showTab(tab) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('tTickets').classList.toggle('show', tab === 'tickets');
  $('tAdmin').classList.toggle('show', tab === 'admin');
  $('tGive').classList.toggle('show', tab === 'give');
  if (tab === 'give') { if (!catalog) post('refresh'); renderGive(); }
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
    <span class="label">MODERARE · EASYADMIN</span>
    <div class="reply"><input id="eaReason" maxlength="120" placeholder="Motivul (il vede jucatorul)"></div>
    <div class="acts">
      <button class="soft" data-ea="warn">Avertisment</button>
      <button class="soft danger" data-ea="ban" data-v="86400">Ban 1 zi</button>
      <button class="soft danger" data-ea="ban" data-v="604800">Ban 7 zile</button>
      <button class="soft danger" data-ea="ban" data-v="0">Ban permanent</button>
      <button class="soft" data-ea="screenshot">Captura de ecran</button>
      <button class="soft" data-ea="open">Deschide EasyAdmin</button>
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

// ---------------- da obiecte ----------------
const GRC = { Comun: '#C8D2E1', Rar: '#3DA0F5', Epic: '#AA6EFF', Legendar: '#FFC24B' };
const GCATS = [['item', 'Iteme'], ['weapon', 'Arme'], ['money', 'Bani'], ['vehicle', 'Masini']];
function gList() {
  if (!catalog) return [];
  const q = gSearch.toLowerCase();
  const src = gCat === 'item' ? catalog.items : gCat === 'weapon' ? catalog.weapons : gCat === 'vehicle' ? (catalog.vehicles || []) : [];
  return src.filter((x) => !q || x.label.toLowerCase().includes(q) || x.id.toLowerCase().includes(q));
}
function gTargetPlayer() { const id = Number(gTarget); return players.find((p) => p.id === id); }
function gSummary() {
  const p = gTargetPlayer();
  const who = p ? `${p.name} (ID ${p.id})` : (gTarget ? `ID ${gTarget} (nu e online)` : 'nimeni');
  if (gCat === 'money') return `Da ${fmt(gQty)} bani lui ${who}`;
  const it = gList().concat(catalog ? [...catalog.items, ...catalog.weapons, ...(catalog.vehicles || [])] : []).find((x) => x.id === gSel);
  if (!it) return 'Alege ce vrei sa dai';
  if (gCat === 'weapon') return `Da ${it.label} (${gRar}) lui ${who}`;
  if (gCat === 'vehicle') return `Da masina ${it.label} lui ${who}`;
  return `Da ${gQty}x ${it.label} lui ${who}`;
}
function renderGive() {
  if (!$('tGive').classList.contains('show')) return;
  if (!catalog) { $('gWrap').innerHTML = '<p class="muted">Se incarca lista…</p>'; return; }
  const p = gTargetPlayer();
  const items = gList();
  const qtyRow = gCat === 'money'
    ? `<div class="gq"><span class="label">SUMA</span><input id="gQtyIn" type="number" min="1" value="${gQty}">${[1000, 10000, 100000, 1000000].map((v) => `<button class="chip" data-gq="${v}">${fmt(v)}</button>`).join('')}</div>`
    : gCat === 'weapon' ? `<div class="gq"><span class="label">RARITATE</span>${catalog.rarities.map((r) => `<button class="chip ${r === gRar ? 'on' : ''}" data-grar="${r}" style="--rc:${GRC[r]}">${r}</button>`).join('')}</div>`
    : gCat === 'vehicle' ? '<div class="gq"><span class="muted">Masina intra in garajul jucatorului (tasta K).</span></div>'
    : `<div class="gq"><span class="label">CANTITATE</span><button class="chip" data-gstep="-1">−</button><input id="gQtyIn" type="number" min="1" max="999" value="${gQty}"><button class="chip" data-gstep="1">+</button>${[5, 10, 50, 100].map((v) => `<button class="chip" data-gq="${v}">${v}</button>`).join('')}</div>`;
  const ready = p && (gCat === 'money' ? gQty > 0 : !!gSel);
  $('gWrap').innerHTML = `
    <div class="gtarget">
      <span class="label">CUI II DAI</span>
      <div class="gid"><input id="gId" type="number" min="1" placeholder="ID jucator" value="${esc(gTarget)}"><div class="gwho ${p ? 'ok' : ''}">${p ? `<b>${esc(p.name)}</b><span>Nivel ${p.level} · ${fmt(p.money)} bani</span>` : '<span class="muted">Scrie un ID sau alege din lista</span>'}</div></div>
      <div class="gplayers">${players.map((x) => `<button class="gpl ${String(x.id) === String(gTarget) ? 'on' : ''}" data-gpl="${x.id}"><code>${x.id}</code>${esc(x.name)}</button>`).join('')}</div>
      <span class="label" style="margin-top:8px">ULTIMELE DATE</span>
      <div class="glog">${gLog.map((l) => `<div><b>${esc(l.text)}</b><span>${esc(l.who)}</span></div>`).join('') || '<p class="muted">Nimic inca.</p>'}</div>
    </div>
    <div class="gpick">
      <div class="gcats">${GCATS.map(([k, n]) => `<button class="chip ${k === gCat ? 'on' : ''}" data-gcat="${k}">${n}</button>`).join('')}
        ${gCat !== 'money' ? `<input id="gSearch" placeholder="Cauta…" value="${esc(gSearch)}">` : ''}</div>
      ${gCat === 'money' ? '<div class="gmoney"><b>$</b><span>Banii intra direct la jucator (cash).</span></div>'
        : `<div class="ggrid">${items.map((x) => `<button class="gcard ${x.id === gSel ? 'on' : ''}" data-gsel="${esc(x.id)}" style="--rc:${GRC[x.rar] || '#8B7CFF'}"><i></i><b>${esc(x.label)}</b><code>${esc(x.id)}</code>${x.rar ? `<span>${esc(x.rar)}</span>` : ''}</button>`).join('') || '<p class="muted">Nimic gasit.</p>'}</div>`}
      ${qtyRow}
      <button class="gsend" data-gsend ${ready ? '' : 'disabled'}>${esc(gSummary())}</button>
    </div>`;
}
function gKeepFocus(id, fn) { const el = $(id); const pos = el ? el.selectionStart : null; fn(); const n = $(id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { /* number */ } } }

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
  const ea = el('[data-ea]');
  if (ea) {
    const a = ea.dataset.ea, reason = ($('eaReason')?.value || '').trim();
    if ((a === 'ban' || a === 'warn') && reason.length < 3) { $('eaReason').focus(); $('eaReason').placeholder = 'Scrie intai motivul'; return; }
    if (a === 'ban' && ea.dataset.armed !== '1') { ea.dataset.armed = '1'; ea.textContent = 'Apasa din nou: ban'; return; }
    if (a === 'open') close(true);
    return post('ea', { act: a, target: selPlayer, value: Number(ea.dataset.v || 0), reason });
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
  if (el('[data-gpl]')) { gTarget = el('[data-gpl]').dataset.gpl; return renderGive(); }
  if (el('[data-gcat]')) { gCat = el('[data-gcat]').dataset.gcat; gSel = null; gSearch = ''; gQty = gCat === 'money' ? 10000 : 1; return renderGive(); }
  if (el('[data-gsel]')) { gSel = el('[data-gsel]').dataset.gsel; return renderGive(); }
  if (el('[data-grar]')) { gRar = el('[data-grar]').dataset.grar; return renderGive(); }
  if (el('[data-gq]')) { gQty = Number(el('[data-gq]').dataset.gq); return renderGive(); }
  if (el('[data-gstep]')) { gQty = Math.max(1, Math.min(999, gQty + Number(el('[data-gstep]').dataset.gstep))); return renderGive(); }
  if (el('[data-gsend]') && !el('[data-gsend]').disabled) {
    const target = Number(gTarget);
    if (gCat === 'money') return post('give', { target, kind: 'money', id: 'money', amount: gQty });
    if (gCat === 'weapon') return post('give', { target, kind: 'weapon', id: gSel, amount: gRar });
    if (gCat === 'vehicle') return post('give', { target, kind: 'vehicle', id: gSel, amount: 1 });
    return post('give', { target, kind: 'item', id: gSel, amount: gQty });
  }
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
    case 'players': players = (d && d.list) || []; if (d && d.catalog) catalog = d.catalog; renderPlayers(); renderGive(); break;
    case 'given': {
      const lab = d.kind === 'money' ? fmt(d.amount) + ' bani' : d.kind === 'weapon' ? d.id + ' (' + d.amount + ')' : d.kind === 'vehicle' ? 'masina ' + d.id : d.amount + 'x ' + d.id;
      gLog.unshift({ text: lab, who: d.name + ' · ID ' + d.target }); gLog = gLog.slice(0, 8); renderGive(); break;
    }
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

document.addEventListener('input', (e) => {
  if (e.target.id === 'gId') { gTarget = e.target.value.replace(/\D/g, ''); gKeepFocus('gId', renderGive); }
  if (e.target.id === 'gSearch') { gSearch = e.target.value; gKeepFocus('gSearch', renderGive); }
  if (e.target.id === 'gQtyIn') { gQty = Math.max(1, Math.floor(Number(e.target.value) || 1)); const b = document.querySelector('[data-gsend]'); if (b) b.textContent = gSummary(); }
});
