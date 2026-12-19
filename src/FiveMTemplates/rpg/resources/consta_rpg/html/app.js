// CONSTA RPG Fun – interfata din joc (HUD, level up, rezultate, meniuri)
const $ = (id) => document.getElementById(id);
const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'consta_rpg';
const post = (name, data = {}) => fetch(`https://${RES}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).catch(() => {});
const fmt = (n) => Math.floor(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rarClass = (r) => 't-' + String(r || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

let data = null;
let hudOff = false;
let menu = null; // { kind, list, level, money, owned, sel }

// ---------------- HUD ----------------
function renderData(d) {
  data = d;
  if (!d) return;
  $('srvName').textContent = d.serverName || 'CONSTA RPG';
  $('lvl').textContent = d.level;
  $('money').textContent = fmt(d.money);
  $('xpLvl').innerHTML = `Nivel ${d.level} → <b>${d.level + 1}</b>`;
  $('xpNum').textContent = `${fmt(d.xp)} / ${fmt(d.need)} XP`;
  $('xpBar').style.width = Math.min(100, (d.xp / Math.max(1, d.need)) * 100) + '%';
}

function tick(t) {
  $('online').textContent = `${t.online} / ${t.slots} jucatori online`;
  const pill = $('eventPill');
  if (t.dropActive) { $('eventText').textContent = 'Lada de aprovizionare pe harta'; $('eventTime').textContent = 'ACUM'; pill.classList.add('live'); }
  else { $('eventText').textContent = 'Drop de aprovizionare'; $('eventTime').textContent = 'in ' + mmss(t.nextEvent); pill.classList.remove('live'); }
  $('hud').classList.toggle('hidden', hudOff || t.hidden);
}

function notify(n) {
  const el = document.createElement('div');
  el.className = `glass note ${n.kind || 'info'}`;
  el.innerHTML = `<i></i><span>${esc(n.msg)}</span>`;
  $('notes').prepend(el);
  while ($('notes').children.length > 4) $('notes').lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, 6000);
}

function xp(x) {
  const p = $('xpPop');
  p.textContent = `+${x.amount} XP`;
  p.classList.remove('show'); void p.offsetWidth; p.classList.add('show');
}

function mission(m) {
  const t = $('tracker');
  if (!m) { t.classList.remove('show'); return; }
  t.classList.add('show');
  $('trName').textContent = m.name;
  $('trTime').textContent = mmss(m.time);
  $('trReward').textContent = m.reward;
  $('trSteps').innerHTML = m.steps.map((s) => `<div class="step ${s.done ? 'done' : ''} ${s.optional && !s.done ? 'opt' : ''}"><i></i>${esc(s.text)}</div>`).join('');
}

function race(r) {
  const p = $('racePill');
  if (!r) { p.classList.remove('show'); return; }
  p.classList.add('show');
  $('raceName').textContent = r.name;
  $('raceCp').textContent = `${r.cp} / ${r.total}`;
  $('raceTime').textContent = r.time.toFixed(2) + 's';
}

function countdown(n) {
  const c = $('countdown');
  c.textContent = n;
  c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
}

// ---------------- level up ----------------
let luTimer = null;
function levelup(i) {
  $('luLevel').textContent = i.level;
  $('luTitle').textContent = `Felicitari, ${i.name || ''}!`;
  const cards = (i.unlocks || []).map((u) => `<div class="card"><span>${esc(u.kind).toUpperCase()}</span><b>${esc(u.name)}</b></div>`);
  cards.push(`<div class="card bonus"><span>BONUS</span><b>+${fmt(i.bonus)} bani</b></div>`);
  $('luUnlocks').innerHTML = cards.join('');
  const o = $('levelup');
  o.classList.add('show');
  clearTimeout(luTimer);
  luTimer = setTimeout(() => o.classList.remove('show'), 5500);
}

// ---------------- rezultat ----------------
function result(r) {
  $('resKind').textContent = r.kind || '';
  $('resTitle').textContent = r.title || '';
  $('resBig').textContent = r.big || '';
  $('resSub').textContent = r.sub || '';
  $('resStats').innerHTML = (r.stats || []).map((s) => `<div class="box"><span>${esc(s.label)}</span><b>${esc(s.value)}</b></div>`).join('');
  $('resXp').textContent = `+${fmt(r.xp)} XP`;
  $('resMoney').textContent = `+${fmt(r.money)}`;
  $('result').classList.add('show');
}

// ---------------- meniuri ----------------
const TITLES = { missions: ['HUB · MISIUNI', 'Ce faci acum?'], races: ['HUB · CURSE', 'Alege cursa'], shop: ['MAGAZIN', 'Garaj'] };

function openMenu(m) {
  menu = { ...m, sel: 0 };
  const [k, t] = TITLES[m.kind];
  $('mKicker').textContent = k;
  $('mTitle').textContent = t;
  $('menu').classList.add('show');
  renderMenu();
}

function owned(model) { return (menu.owned || []).includes(model); }

function renderMenu() {
  if (!menu) return;
  $('mMoney').textContent = menu.kind === 'shop' ? `${fmt(menu.money)} bani` : `Nivel ${menu.level}`;
  const L = menu.list;
  $('mList').innerHTML = L.map((it, i) => {
    const locked = menu.level < (it.minLevel || it.level || 1);
    const sel = i === menu.sel ? 'sel' : '';
    if (menu.kind === 'missions') return `<div class="item ${sel} ${locked ? 'locked' : ''}" data-i="${i}">
        <div class="top"><b>${esc(it.name)}</b><span class="tag ${rarClass(it.diff)}">${esc(it.diff)}</span></div>
        <span class="desc">${esc(it.desc)}</span>
        <div class="meta"><span>~${Math.round(it.time / 60)} min</span><span>${locked ? 'Nivel ' + it.minLevel : esc(it.dest)}</span><b>+${it.xp} XP</b></div></div>`;
    if (menu.kind === 'races') return `<div class="item ${sel} ${locked ? 'locked' : ''}" data-i="${i}">
        <div class="top"><b>${esc(it.name)}</b><span class="tag t-mediu">${it.checkpoints} puncte</span></div>
        <span class="desc">Record: ${it.record ? it.record.toFixed(2) + 's (' + esc(it.recordBy) + ')' : 'nimeni inca'}</span>
        <div class="meta"><span>Personal: ${it.personal ? it.personal.toFixed(2) + 's' : '-'}</span><b>+${it.xp} XP</b></div></div>`;
    const mine = owned(it.model);
    const status = mine ? '<span class="desc" style="color:#8CF0B0">Detinuta</span>' : locked ? `<span class="desc">Nivel ${it.level}</span>` : `<span class="desc gold">${fmt(it.price)}</span>`;
    return `<div class="item ${sel} ${locked && !mine ? 'locked' : ''}" data-i="${i}">
        <div class="top"><b>${esc(it.name)}</b><span class="tag ${rarClass(it.rar)}">${esc(it.rar)}</span></div>${status}</div>`;
  }).join('');
  renderSide();
}

function renderSide() {
  const it = menu.list[menu.sel];
  if (!it) { $('mSide').innerHTML = ''; return; }
  const need = it.minLevel || it.level || 1;
  const locked = menu.level < need;
  let html = '';
  if (menu.kind === 'missions') {
    html = `<span class="kicker">SELECTAT</span><h2>${esc(it.name)}</h2><p>${esc(it.desc)}</p>
      <div class="kv"><span>Nivel minim</span><b>${need}</b></div>
      <div class="kv"><span>Destinatie</span><b>${esc(it.dest)}</b></div>
      <div class="kv"><span>Timp limita</span><b>${mmss(it.time)}</b></div>
      <div class="kv"><span>Recompensa</span><b class="gold">+${it.xp} XP · ${fmt(it.money)}</b></div>
      <div class="grow"></div>
      <button class="btn primary" data-act="mission" ${locked ? 'disabled' : ''}>${locked ? 'Se deblocheaza la nivelul ' + need : 'Porneste misiunea'}</button>`;
  } else if (menu.kind === 'races') {
    html = `<span class="kicker">SELECTAT</span><h2>${esc(it.name)}</h2>
      <p>Treci prin toate punctele cat mai repede. Sub ${it.target}s primesti +50%.</p>
      <div class="kv"><span>Record server</span><b>${it.record ? it.record.toFixed(2) + 's' : '-'}</b></div>
      <div class="kv"><span>Recordul tau</span><b>${it.personal ? it.personal.toFixed(2) + 's' : '-'}</b></div>
      <div class="kv"><span>Recompensa</span><b class="gold">+${it.xp} XP · ${fmt(it.money)}</b></div>
      <div class="grow"></div>
      <button class="btn primary" data-act="race" ${locked ? 'disabled' : ''}>${locked ? 'Nivel ' + need : 'Porneste cursa'}</button>`;
  } else {
    const mine = owned(it.model);
    const cant = !mine && (locked || menu.money < it.price);
    const label = mine ? 'Scoate din garaj' : locked ? `Blocat pana la nivelul ${it.level}` : menu.money < it.price ? 'Nu ai destui bani' : `Cumpara · ${fmt(it.price)}`;
    html = `<span class="kicker">${mine ? 'IN GARAJUL TAU' : 'MASINA'}</span><h2>${esc(it.name)}</h2>
      <div class="kv"><span>Raritate</span><b>${esc(it.rar)}</b></div>
      <div class="kv"><span>Nivel</span><b>${it.level}</b></div>
      <div class="kv"><span>Pret</span><b class="gold">${it.price > 0 ? fmt(it.price) : 'Gratis'}</b></div>
      <div class="grow"></div>
      <button class="btn primary" data-act="${mine ? 'spawn' : 'buy'}" ${cant ? 'disabled' : ''}>${label}</button>`;
  }
  $('mSide').innerHTML = html;
}

function closeAll() {
  $('menu').classList.remove('show');
  $('result').classList.remove('show');
  menu = null;
}

document.addEventListener('click', (e) => {
  const item = e.target.closest('.item');
  if (item && menu) { menu.sel = Number(item.dataset.i); renderMenu(); return; }
  if (e.target.closest('[data-close]')) { closeAll(); post('close'); return; }
  const act = e.target.closest('[data-act]');
  if (!act || act.disabled || !menu) return;
  const it = menu.list[menu.sel];
  const a = act.dataset.act;
  if (a === 'mission') { closeAll(); post('startMission', { id: it.id }); }
  else if (a === 'race') { closeAll(); post('startRace', { id: it.id }); }
  else if (a === 'buy') post('buyVehicle', { model: it.model });
  else if (a === 'spawn') { closeAll(); post('spawnVehicle', { model: it.model }); }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ($('menu').classList.contains('show') || $('result').classList.contains('show'))) { closeAll(); post('close'); }
});

// ---------------- mesaje din Lua ----------------
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'data': renderData(d); break;
    case 'tick': tick(d); break;
    case 'notify': notify(d); break;
    case 'xp': xp(d); break;
    case 'levelup': levelup(d); break;
    case 'result': result(d); break;
    case 'mission': mission(d); break;
    case 'race': race(d); break;
    case 'countdown': countdown(d); break;
    case 'menu': openMenu(d); break;
    case 'shopUpdate': if (menu && menu.kind === 'shop') { Object.assign(menu, d); renderMenu(); } break;
    case 'toggleHud': hudOff = !hudOff; $('hud').classList.toggle('hidden', hudOff); break;
    case 'close': closeAll(); break;
  }
});
