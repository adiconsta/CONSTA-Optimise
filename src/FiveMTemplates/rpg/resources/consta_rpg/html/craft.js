// CONSTA RPG Fun 0.7.0 – atelierul de crafting + pagina Clan din meniul M
let cr8 = null, cr8Sel = null, cr8Times = 1, cbTimer = null;
function renderCraft() {
  const d = cr8;
  if (!cr8Sel || !d.list.find((r) => r.id === cr8Sel)) cr8Sel = d.list[0] && d.list[0].id;
  const r = d.list.find((x) => x.id === cr8Sel);
  const can = (x, t = 1) => d.level >= x.level && x.needs.every((n) => n.have >= n.n * t);
  const list = d.list.map((x) => `<button class="cfrow ${x.id === cr8Sel ? 'on' : ''} ${can(x) ? '' : 'no'}" data-cr8="${x.id}">
      <span class="cic ${x.out.weapon ? 'w' : ''}">${icon(x.out.icon)}</span><div><b>${esc(x.label)}</b><span>${x.level > d.level ? 'Nivel ' + x.level : x.needs.map((n) => n.n + ' ' + n.label).join(' · ')}</span></div>${x.out.count > 1 ? `<em>x${x.out.count}</em>` : ''}</button>`).join('');
  let det = '';
  if (r) {
    const max = Math.max(1, Math.min(10, ...r.needs.map((n) => Math.floor(n.have / n.n))));
    cr8Times = Math.max(1, Math.min(cr8Times, max));
    det = `<span class="kicker">${r.out.weapon ? 'ARMA · RARITATE ALEATORIE' : 'ITEM'}</span><h2>${esc(r.label)}</h2>
      <p class="muted">${r.out.weapon ? 'Raritatea se alege cand termini: Comun, Rar, Epic sau chiar Legendar.' : `Primesti ${r.out.count} buc. · ${r.time}s de lucru`}</p>
      <span class="sect">MATERIALE</span>
      <div class="cneeds">${r.needs.map((n) => `<div class="cneed ${n.have >= n.n * cr8Times ? 'ok' : 'bad'}">${icon(n.icon)}<b>${esc(n.label)}</b><span>${n.have} / ${n.n * cr8Times}</span></div>`).join('')}</div>
      ${d.level < r.level ? `<p class="cwarn">Ai nevoie de nivelul ${r.level} (tu esti ${d.level}).</p>` : ''}
      <div class="grow"></div>
      <div class="ctimes"><span class="sect">DE CATE ORI</span><button data-ct="-1">−</button><b>${cr8Times}</b><button data-ct="1">+</button><button data-ct="max">Max (${max})</button><span class="muted">${r.time * cr8Times}s</span></div>
      <button class="btn primary" data-cr8go ${can(r, cr8Times) && !d.busy ? '' : 'disabled'}>${d.busy ? 'Lucrezi deja ceva' : 'Fa ' + (cr8Times > 1 ? cr8Times + 'x ' : '') + esc(r.label)}</button>`;
  }
  $('craftWin').innerHTML = `<div class="mhead"><div><span class="kicker">ATELIER DE CRAFTING</span><h1>${esc(d.bench)}</h1></div><button class="ghost" data-close>Inchide · ESC</button></div>
    <div class="cfbody"><div class="clist">${list}</div><div class="cdet card2">${det}</div></div>
    <p class="muted" style="margin:0">Materiale: joburi (Fier, Stofa, Chimicale), raiduri si evenimente (Componente, Electronice), arme topite (Fier).</p>`;
}
function craftBar(d) {
  const el = $('craftBar'); const t0 = Date.now(); const ms = d.seconds * 1000;
  $('cbLabel').textContent = 'LUCREZI: ' + (d.times > 1 ? d.times + 'x ' : '') + d.label.toUpperCase();
  el.classList.add('show'); clearInterval(cbTimer);
  cbTimer = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / ms); $('cbFill').style.width = k * 100 + '%'; $('cbLeft').textContent = Math.ceil((ms - (Date.now() - t0)) / 1000) + 's'; if (k >= 1) clearInterval(cbTimer); }, 150);
}

// ---------------- Clan (tab in meniul M) ----------------
let clanD = null, clanAsked = false, clanColor = null, clanArm = null;
function clanEnsure() { if (!clanAsked) { clanAsked = true; post('clanInfo'); } }
function clanTab() {
  const d = clanD;
  if (!d) return '<div class="hrow"><div><span class="kicker">CLAN</span><h1>Se incarca…</h1></div></div>';
  const top = `<div class="card2"><span class="kicker">CLASAMENT CLANURI</span>${d.top.length ? d.top.map((c, i) => `<div class="ctop"><span class="pos">${i + 1}</span><b style="color:${c.color}">[${esc(c.tag)}]</b><span>${esc(c.name)}</span><em>${c.members} membri</em><b>${fmt(c.points)} p</b></div>`).join('') : '<p class="muted">Niciun clan inca. Fii primul!</p>'}</div>`;
  if (!d.clan) {
    clanColor = clanColor || d.colors[0];
    return `<div class="hrow"><div><span class="kicker">CLAN</span><h1>Nu esti intr-un clan</h1></div></div>
      ${d.invite ? `<div class="card2 acc"><span class="kicker">INVITATIE</span><h2 style="margin:0">[${esc(d.invite.tag)}] ${esc(d.invite.clan)}</h2><p>${esc(d.invite.from)} te invita in clan.</p><div class="row" style="justify-content:flex-start;gap:8px"><button class="btn primary" data-clacc="1">Intra in clan</button><button class="btn ghost" data-clacc="0">Refuza</button></div></div>` : ''}
      <div class="wide2"><div class="card2"><span class="kicker">INFIINTEAZA UN CLAN · ${fmt(d.cost)}$</span>
        <div class="cform"><input id="clName" maxlength="20" placeholder="Numele clanului"><input id="clTag" maxlength="4" placeholder="TAG" style="text-transform:uppercase"></div>
        <div class="ccolors">${d.colors.map((c) => `<button data-clcol="${c}" class="${c === clanColor ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>
        <p class="muted">Tag-ul apare deasupra capului si in chat. Clanul strange puncte din arene, raiduri, evenimente si joburi.</p>
        <button class="btn primary" data-clcreate ${d.money >= d.cost ? '' : 'disabled'}>${d.money >= d.cost ? 'Infiinteaza clanul' : 'Iti trebuie ' + fmt(d.cost) + '$ la tine'}</button></div>${top}</div>`;
  }
  const c = d.clan; const lead = c.myRank === 'lider', off = c.myRank !== 'membru';
  const members = c.members.map((m) => `<div class="cmem"><span class="dot ${m.online ? 'on' : ''}"></span><b>${esc(m.name)}</b><span class="crank r-${m.rank}">${m.rank}</span><em>${fmt(m.points)} p</em>
      <div class="cmb">${lead && m.rank !== 'lider' ? `<button data-cla="promote" data-k="${esc(m.key)}">${m.rank === 'membru' ? 'Ofiter' : 'Membru'}</button><button data-cla="lead" data-k="${esc(m.key)}">Lider</button>` : ''}${off && m.rank !== 'lider' && (lead || m.rank === 'membru') ? `<button class="del" data-cla="kick" data-k="${esc(m.key)}">Scoate</button>` : ''}</div></div>`).join('');
  return `<div class="hrow"><div><span class="kicker">CLANUL TAU · ${c.pos ? 'LOCUL ' + c.pos : ''}</span><h1><span style="color:${c.color}">[${esc(c.tag)}]</span> ${esc(c.name)}</h1></div><span class="muted">${c.members.length}/${c.max} membri · ${fmt(c.points)} puncte</span></div>
    <div class="wide2"><div class="card2"><span class="kicker">MEMBRI</span><div class="cmems">${members}</div>
      ${off ? '<div class="cform"><input id="clInv" type="number" placeholder="ID jucator de invitat"><button class="btn primary" data-clinv>Invita</button></div>' : ''}
      ${off ? `<div class="cform"><input id="clMotd" maxlength="120" placeholder="Mesajul zilei pentru clan" value="${esc(c.motd)}"><button class="btn ghost" data-clmotd>Salveaza</button></div>` : (c.motd ? `<p class="muted">Mesajul zilei: ${esc(c.motd)}</p>` : '')}
      <p class="muted">Chat de clan: <b>/c mesaj</b></p>
      <div class="row" style="justify-content:flex-start;gap:8px">${lead ? `<button class="btn ghost" data-cla="disband">${clanArm === 'disband' ? 'Sigur? Apasa iar' : 'Desfiinteaza clanul'}</button>` : `<button class="btn ghost" data-cla="leave">${clanArm === 'leave' ? 'Sigur? Apasa iar' : 'Paraseste clanul'}</button>`}</div></div>${top}</div>`;
}

document.addEventListener('click', (e) => {
  const el = (q) => e.target.closest(q);
  if (cr8 && $('craft').classList.contains('show')) {
    if (el('[data-cr8]')) { cr8Sel = el('[data-cr8]').dataset.cr8; cr8Times = 1; return renderCraft(); }
    if (el('[data-ct]')) { const v = el('[data-ct]').dataset.ct; cr8Times = v === 'max' ? 99 : cr8Times + Number(v); return renderCraft(); }
    if (el('[data-cr8go]') && !el('[data-cr8go]').disabled) { post('craftStart', { id: cr8Sel, times: cr8Times }); $('craft').classList.remove('show'); cr8 = null; post('close'); return; }
    if (el('[data-close]')) { $('craft').classList.remove('show'); cr8 = null; return; }
  }
  if (el('[data-clcol]')) { clanColor = el('[data-clcol]').dataset.clcol; return renderBig(); }
  if (el('[data-clcreate]') && !el('[data-clcreate]').disabled) return post('clanCreate', { name: $('clName').value.trim(), tag: $('clTag').value.trim().toUpperCase(), color: clanColor });
  if (el('[data-clacc]')) return post('clanAccept', { yes: el('[data-clacc]').dataset.clacc === '1' });
  if (el('[data-clinv]')) { const t = Number($('clInv').value); if (t) post('clanInvite', { target: t }); return; }
  if (el('[data-clmotd]')) return post('clanAction', { act: 'motd', value: $('clMotd').value });
  const a = el('[data-cla]');
  if (a) {
    const act = a.dataset.cla;
    if ((act === 'leave' || act === 'disband') && clanArm !== act) { clanArm = act; return renderBig(); }
    clanArm = null;
    return post('clanAction', { act, key: a.dataset.k });
  }
});
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'craft': cr8 = d; $('craft').classList.add('show'); renderCraft(); break;
    case 'craftProgress': craftBar(d); break;
    case 'craftDone': $('craftBar').classList.remove('show'); break;
    case 'clanData': clanD = d; if (big && big.tab === 'clan') renderBig(); break;
    case 'big': clanAsked = false; break;
    case 'close': $('craft').classList.remove('show'); cr8 = null; break;
  }
});
