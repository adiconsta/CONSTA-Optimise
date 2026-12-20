// marimea interfetei dupa rezolutie (totul e desenat pentru 1080p)
function uiScale() { document.documentElement.style.setProperty('--s', Math.max(0.75, Math.min(2.2, window.innerHeight / 1080)).toFixed(4)); }
uiScale(); window.addEventListener('resize', uiScale);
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
let shownMoney = null, moneyAnim = null;
function animateMoney(to) {
  const el = $('money');
  if (shownMoney === null) { shownMoney = to; el.textContent = fmt(to); return; }
  const diff = to - shownMoney;
  if (diff === 0) return;
  const dl = $('moneyDelta');
  dl.textContent = (diff > 0 ? '+' : '−') + fmt(Math.abs(diff));
  dl.className = 'delta ' + (diff > 0 ? 'up' : 'down');
  void dl.offsetWidth; dl.classList.add('show');
  const from = shownMoney, t0 = performance.now(), dur = 900;
  cancelAnimationFrame(moneyAnim);
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(from + diff * e);
    if (k < 1) moneyAnim = requestAnimationFrame(step);
  };
  moneyAnim = requestAnimationFrame(step);
  shownMoney = to;
}

let lastLevel = null;
function renderData(d) {
  data = d;
  if (!d) return;
  $('srvName').textContent = d.serverName || 'CONSTA RPG';
  $('lvl').textContent = d.level;
  if (lastLevel !== null && d.level > lastLevel) { const b = $('lvlBadge'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  lastLevel = d.level;
  $('lvlRing').style.strokeDashoffset = 119.4 * (1 - Math.min(1, d.xp / Math.max(1, d.need)));
  animateMoney(d.money);
  if ($('hsAcc')) { $('hsAcc').textContent = d.account || d.name || ''; $('hsBank').textContent = fmt(d.bank || 0) + '$'; }
  const bp = $('boostPill');
  if (d.boost > 0) { bp.classList.add('show'); $('boostTime').textContent = 'XP x2 · ' + Math.ceil(d.boost / 60) + ' min'; } else bp.classList.remove('show');
  $('xpLvl').innerHTML = `Nivel ${d.level} → <b>${d.level + 1}</b>`;
  $('xpNum').textContent = `${fmt(d.xp)} / ${fmt(d.need)} XP`;
  $('xpBar').style.width = Math.min(100, (d.xp / Math.max(1, d.need)) * 100) + '%';
}

// ceasul din dreapta sus (ora calculatorului tau)
setInterval(() => {
  const n = new Date(), p = (x) => String(x).padStart(2, '0');
  if ($('hsTime')) { $('hsTime').textContent = p(n.getHours()) + ':' + p(n.getMinutes()); $('hsDate').textContent = p(n.getDate()) + '.' + p(n.getMonth() + 1); }
}, 1000);

function tick(t) {
  $('online').textContent = `${t.online} / ${t.slots} online`;
  const pill = $('eventPill');
  if (t.event) { $('eventText').textContent = t.event; $('eventTime').textContent = 'LIVE'; pill.classList.add('live'); }
  else if (t.dropActive) { $('eventText').textContent = 'Lada de aprovizionare pe harta'; $('eventTime').textContent = 'ACUM'; pill.classList.add('live'); }
  else { $('eventText').textContent = 'Urmatorul eveniment'; $('eventTime').textContent = 'in ' + mmss(t.nextEvent); pill.classList.remove('live'); }
  $('hud').classList.toggle('hidden', hudOff || t.hidden);
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SV', 'V', 'NV'];
function vitals(v) {
  if (v.id && $('hsId')) $('hsId').textContent = 'ID ' + v.id;
  const w = $('hsWeapon');
  if (w) {
    if (v.weapon) { w.classList.add('show'); $('hsWName').textContent = v.weapon.name; $('hsClip').textContent = v.weapon.clip; $('hsAmmo').textContent = Math.max(0, v.weapon.total - v.weapon.clip); w.classList.toggle('low', v.weapon.clip <= 3); }
    else w.classList.remove('show');
  }
  const set = (id, pct) => { const c = $(id); c.style.strokeDashoffset = 113.1 * (1 - Math.max(0, Math.min(1, pct))); return c.closest('.vital'); };
  set('vHp', v.hp).classList.toggle('low', v.hp < 0.3);
  set('vAr', v.ar).classList.toggle('off', v.ar <= 0);
  set('vSt', v.st);
  $('street').textContent = v.street || '';
  $('zone').textContent = v.zone || '';
  $('compass').textContent = COMPASS[Math.round(((360 - v.heading) % 360) / 45) % 8];
  const sp = $('speedo');
  if (v.car) {
    sp.classList.add('show'); $('keys').classList.add('hide');
    $('spd').textContent = Math.round(v.car.speed);
    $('spdArc').style.strokeDashoffset = 420 * (1 - Math.min(1, v.car.speed / 300));
    $('rpmArc').style.strokeDashoffset = 326 * (1 - Math.min(1, v.car.rpm));
    $('gear').textContent = v.car.speed < 1 && v.car.gear <= 1 ? 'N' : v.car.gear === 0 ? 'R' : v.car.gear;
    $('vehName').textContent = v.car.name || '';
    const rf = $('rpmFill'); if (rf) rf.style.width = Math.round(Math.min(1, v.car.rpm) * 100) + '%';
    const sm = $('spMini'); if (sm) sm.textContent = 'KM/H · ' + $('gear').textContent;
    $('engWarn').classList.toggle('bad', v.car.engine < 400);
  } else { sp.classList.remove('show'); $('keys').classList.remove('hide'); }
}

function board(b, kind) {
  const el = $('board');
  if (!b) { if (el.dataset.kind === kind) el.classList.remove('show'); return; }
  el.dataset.kind = kind;
  el.classList.add('show');
  $('bTime').textContent = mmss(b.left || 0);
  if (kind === 'live') {
    $('bKicker').textContent = b.kicker; $('bTitle').textContent = b.title;
    $('bRows').innerHTML = (b.rows || []).map((r, i) => `<div class="brow ${data && r.name === data.name ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="sc">${esc(r.sc)}</span></div>`).join('') || '<div class="brow"><span class="nm">Nimeni in zona inca</span></div>';
    $('bHint').textContent = b.hint || '';
  } else if (kind === 'arena') {
    $('bKicker').textContent = b.state === 'lobby' ? 'LOBBY ARENA' : 'ARENA';
    $('bTitle').textContent = b.name + (b.state === 'lobby' ? ` · ${b.list.length}/${b.min}+ jucatori` : '');
    $('bRows').innerHTML = b.list.slice(0, 6).map((r, i) => `<div class="brow ${data && r.name === data.name ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="sc">${b.mode === 'gungame' ? `arma ${r.gg}/${b.target}` : `${r.kills} / ${r.deaths}`}</span></div>`).join('');
    $('bHint').textContent = b.state === 'lobby' ? 'Meciul porneste cand se termina timpul · /iesi' : (b.mode === 'gungame' ? 'Fiecare eliminare = arma urmatoare · /iesi' : `Primul la ${b.target} eliminari · /iesi`);
  } else {
    $('bKicker').textContent = b.state === 'lobby' ? 'ECHIPA DE RAID' : 'RAID';
    $('bTitle').textContent = b.name;
    const waves = Array.from({ length: b.waves + 1 }, (_, i) => `<i class="${i + 1 < b.wave ? 'done' : i + 1 === b.wave ? 'cur' : ''}"></i>`).join('');
    const status = b.state === 'lobby' ? `${b.players.length}/${b.max} jucatori` : b.phase === 'boss' ? `SEFUL · ${b.alive} inamici` : `Valul ${b.wave}/${b.waves} · ${b.alive} inamici`;
    $('bRows').innerHTML = `<div class="waves">${waves}</div><div class="brow"><span class="nm">${status}</span></div>` +
      b.players.map((p) => `<div class="brow ${data && p.name === data.name ? 'me' : ''}"><span class="nm">${esc(p.name)}</span><span class="sc">${p.leader ? 'lider' : ''}</span></div>`).join('');
    $('bHint').textContent = b.state === 'lobby' ? 'Raidul porneste cand se termina timpul (liderul poate porni mai devreme) · /iesi' : '/iesi ca sa parasesti raidul';
  }
}

function feed(f) {
  const el = document.createElement('div');
  el.className = 'kill';
  el.innerHTML = f.killer ? `<b>${esc(f.killer)}</b> ✕ <span class="v">${esc(f.victim)}</span>` : `<span class="v">${esc(f.victim)}</span> a murit`;
  $('feed').prepend(el);
  while ($('feed').children.length > 5) $('feed').lastChild.remove();
  setTimeout(() => el.remove(), 6000);
}

function job(j) {
  const t = $('tracker');
  if (!j) { if (t.dataset.kind === 'job') t.classList.remove('show'); return; }
  t.dataset.kind = 'job';
  t.classList.add('show');
  $('trKicker').textContent = 'TURA ACTIVA';
  $('trName').textContent = j.name;
  $('trTime').textContent = `${j.count} opriri`;
  $('trSteps').innerHTML = `<div class="step"><i></i>${esc(j.step)}</div>` + (j.streak > 0 ? `<div class="step opt"><i></i>Serie: ${j.streak} (+${Math.min(50, j.streak * 5)}%)</div>` : '');
  $('trFootL').textContent = 'Castigat';
  $('trReward').textContent = fmt(j.earned) + ' bani';
  $('trHint').textContent = '/anuleaza ca sa termini tura';
}

let lootTimer = null;
function loot(w) {
  const el = $('lootPop');
  $('lootRar').textContent = String(w.r).toUpperCase();
  $('lootName').textContent = w.label;
  el.className = 'show r-' + w.r;
  clearTimeout(lootTimer);
  lootTimer = setTimeout(() => el.className = '', 4500);
}

function chest(c) {
  $('chestName').textContent = String(c.name).toUpperCase();
  $('chestItems').innerHTML = (c.items || []).map((g, i) => `<div class="citem r-${esc(g.r)}" style="animation-delay:${0.6 + i * 0.25}s">${esc(g.text)}<span>${esc(g.r)}</span></div>`).join('') || '<div class="citem">Ghinion: cufarul era gol</div>';
  const b = $('chestBox'); const old = b.innerHTML; b.innerHTML = ''; void b.offsetWidth; b.innerHTML = old;
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  $('chestPop').classList.add('show');
  // se inchide singur dupa 10 secunde (numaratoarea e pe buton); il poti inchide si tu oricand
  clearInterval(chestTimer);
  let left = 10;
  const btn = document.querySelector('#chestPop [data-chest-close]');
  const upd = () => { if (btn) btn.textContent = `Super! · ${left}`; };
  upd();
  chestTimer = setInterval(() => {
    left -= 1; upd();
    if (left <= 0) { clearInterval(chestTimer); $('chestPop').classList.remove('show'); post('chestClose', { keep: $('inv').classList.contains('show') }); }
  }, 1000);
}
let chestTimer = null;

function notify(n) {
  const el = document.createElement('div');
  const k = n.kind || 'info';
  const KN = { success: ['SUCCES', '✓'], error: ['ATENTIE', '!'], gold: ['RECOMPENSA', '★'], info: ['INFORMARE', 'i'] }[k] || ['INFORMARE', 'i'];
  el.className = `note ${k}`;
  el.innerHTML = `<i>${KN[1]}</i><span class="nk">${KN[0]}<em>· acum</em></span><span class="nt">${esc(n.msg)}</span>`;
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
  if (!m) { if (t.dataset.kind !== 'job') t.classList.remove('show'); return; }
  t.dataset.kind = 'mission';
  t.classList.add('show');
  $('trKicker').textContent = 'MISIUNE ACTIVA';
  $('trFootL').textContent = 'Recompensa';
  $('trHint').textContent = '/anuleaza ca sa renunti';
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
const TITLES = { missions: ['HUB · MISIUNI', 'Ce faci acum?'], races: ['HUB · CURSE', 'Alege cursa'], shop: ['MAGAZIN', 'Garaj'],
  jobs: ['CENTRUL DE JOBURI', 'Alege-ti tura'], arenas: ['ARENE PVP', 'Intra in lupta'], raids: ['RAIDURI CO-OP', 'Formeaza echipa'] };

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
    if (menu.kind === 'jobs') return `<div class="item ${sel} ${locked ? 'locked' : ''}" data-i="${i}">
        <div class="top"><b>${esc(it.name)}</b><span class="tag ${it.id === menu.active ? 't-usor' : 't-mediu'}">${it.id === menu.active ? 'Tura ta acum' : 'Nivel ' + it.minLevel}</span></div>
        <span class="desc">${esc(it.desc)}</span>
        <div class="meta"><span>${it.done} opriri facute</span><b>${fmt(it.pay)}${it.perKm ? ' + ' + fmt(it.perKm) + '/km' : ''}</b></div></div>`;
    if (menu.kind === 'arenas') return `<div class="item ${sel}" data-i="${i}">
        <div class="top"><b>${esc(it.name)}</b><span class="tag t-greu">PvP</span></div>
        <span class="desc">${esc(it.desc)}</span>
        <div class="meta"><span>${Math.round(it.time / 60)} min</span>${menu.current && menu.current.mode === it.id ? `<b class="accent">${menu.current.state === 'lobby' ? 'Lobby deschis' : 'In desfasurare'} · ${menu.current.list.length} jucatori</b>` : ''}</div></div>`;
    if (menu.kind === 'raids') return `<div class="item ${sel} ${locked ? 'locked' : ''}" data-i="${i}">
        <div class="top"><b>${esc(it.name)}</b><span class="tag t-legendar">Co-op 1-4</span></div>
        <span class="desc">${esc(it.desc)}</span>
        <div class="meta"><span>${it.waves} valuri + ${esc(it.boss)}</span><b>+${fmt(it.reward.xp)} XP</b></div></div>`;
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
  if (menu.kind === 'jobs') {
    const mine = it.id === menu.active;
    html = `<span class="kicker">JOB</span><h2>${esc(it.name)}</h2><p>${esc(it.desc)}</p>
      <div class="kv"><span>Nivel minim</span><b>${need}</b></div>
      <div class="kv"><span>Vehicul</span><b>${esc(it.vehicle)}</b></div>
      <div class="kv"><span>Plata pe oprire</span><b class="gold">${fmt(it.pay)}${it.perKm ? ' + ' + fmt(it.perKm) + '/km' : ''}</b></div>
      <div class="kv"><span>XP pe oprire</span><b>+${it.xp}</b></div>
      <p>Serie: fiecare oprire la rand iti da +5% (pana la +50%).</p>
      <div class="grow"></div>
      ${mine ? '<button class="btn primary" data-act="jobstop">Termina tura</button>' : `<button class="btn primary" data-act="job" ${locked || menu.active ? 'disabled' : ''}>${locked ? 'Se deblocheaza la nivelul ' + need : menu.active ? 'Termina intai tura pornita' : 'Incepe tura'}</button>`}`;
  } else if (menu.kind === 'arenas') {
    const cur = menu.current;
    const busy = cur && cur.mode !== it.id;
    const r = menu.rewards || [];
    html = `<span class="kicker">ARENA</span><h2>${esc(it.name)}</h2><p>${esc(it.desc)}</p>
      <div class="kv"><span>Durata</span><b>${Math.round(it.time / 60)} min</b></div>
      <div class="kv"><span>Locul 1</span><b class="gold">+${fmt(r[0] && r[0].xp)} XP · arma + cufar</b></div>
      <div class="kv"><span>Locul 2 / 3</span><b>+${fmt(r[1] && r[1].xp)} / +${fmt(r[2] && r[2].xp)} XP</b></div>
      <p>In arena toti au aceleasi arme. Esti intr-o lume separata: restul serverului nu te vede.</p>
      <div class="grow"></div>
      <button class="btn primary" data-act="arena" ${busy ? 'disabled' : ''}>${busy ? 'Acum ruleaza alt mod' : cur ? 'Intra in lobby' : 'Deschide lobby-ul'}</button>
      ${cur ? '<button class="btn ghost" data-act="arenaleave">Iesi din arena</button>' : ''}`;
  } else if (menu.kind === 'raids') {
    const cur = menu.current;
    html = `<span class="kicker">RAID CO-OP</span><h2>${esc(it.name)}</h2><p>${esc(it.desc)}</p>
      <div class="kv"><span>Nivel minim</span><b>${need}</b></div>
      <div class="kv"><span>Valuri</span><b>${it.waves} + seful ${esc(it.boss)}</b></div>
      <div class="kv"><span>Timp</span><b>${Math.round(it.time / 60)} min</b></div>
      <div class="kv"><span>Recompensa</span><b class="gold">+${fmt(it.reward.xp)} XP · ${fmt(it.reward.money)} · ${it.reward.lootRolls} arme · cufere</b></div>
      ${cur ? `<p>Echipa: ${cur.players.map((p) => esc(p.name) + (p.leader ? ' (lider)' : '')).join(', ')}</p>` : ''}
      <div class="grow"></div>
      <button class="btn primary" data-act="raid" ${locked || (cur && cur.state === 'running') ? 'disabled' : ''}>${locked ? 'Nivel ' + need : cur && cur.state === 'running' ? 'O echipa e deja in raid' : cur ? 'Intra in echipa' : 'Formeaza o echipa'}</button>
      ${cur && cur.state === 'lobby' ? '<button class="btn ghost" data-act="raidgo">Porniti acum (lider)</button><button class="btn ghost" data-act="raidleave">Iesi din echipa</button>' : ''}`;
  } else if (menu.kind === 'missions') {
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
  if (e.target.closest('[data-chest-close]')) { clearInterval(chestTimer); $('chestPop').classList.remove('show'); post('chestClose', { keep: $('inv').classList.contains('show') }); return; }
  const item = e.target.closest('.item');
  if (item && menu) { menu.sel = Number(item.dataset.i); renderMenu(); return; }
  if (e.target.closest('[data-close]')) { closeAll(); post('close'); return; }
  const act = e.target.closest('[data-act]');
  if (!act || act.disabled || !menu) return;
  const it = menu.list[menu.sel];
  const a = act.dataset.act;
  if (a === 'mission') { closeAll(); post('startMission', { id: it.id }); }
  else if (a === 'job') { closeAll(); post('jobStart', { id: it.id }); }
  else if (a === 'jobstop') { closeAll(); post('jobStop'); }
  else if (a === 'arena') { closeAll(); post('arenaJoin', { id: it.id }); }
  else if (a === 'arenaleave') { closeAll(); post('arenaLeave'); }
  else if (a === 'raid') { closeAll(); post('raidJoin'); }
  else if (a === 'raidgo') { closeAll(); post('raidGo'); }
  else if (a === 'raidleave') { closeAll(); post('raidLeave'); }
  else if (a === 'race') { closeAll(); post('startRace', { id: it.id }); }
  else if (a === 'buy') post('buyVehicle', { model: it.model });
  else if (a === 'spawn') { closeAll(); post('spawnVehicle', { model: it.model }); }
});

// cand scrii intr-o caseta de text (placuta, suma, chat de clan...), tastele nu mai declanseaza scurtaturi
const isTyping = (e) => !!(e && e.target && e.target.matches && e.target.matches('input:not([type=range]):not([type=checkbox]),textarea'));
window.isTyping = isTyping;
// cursorul nu apare? Z (cand nu scrii intr-o casuta) sau Alt il reporneste
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '');
  const onAuth = ['auth', 'spawnSel', 'creator'].some((id) => { const el = document.getElementById(id); return el && el.classList.contains('show'); });
  if (!onAuth) return;
  if (e.key === 'Alt' || ((e.key === 'z' || e.key === 'Z') && !typing)) { e.preventDefault(); post('cursorFix'); }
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
    case 'vitals': vitals(d); break;
    case 'voice': {
      const v = $('voice');
      if (!d || !d.on) { v.classList.add('off'); break; }
      v.classList.remove('off');
      v.classList.toggle('talk', !!d.talking);
      v.classList.toggle('radio', !!d.radioTalking);
      v.dataset.lvl = d.level || 2;
      $('voiceMode').textContent = d.radioTalking ? 'Statie ' + d.radio : d.mode;
      $('voiceSub').textContent = d.talking ? 'vorbesti...' : d.radio ? 'Caps Lock statia ' + d.radio : 'N vorbesti · O raza';
      break;
    }
    case 'arena': board(d, 'arena'); break;
    case 'liveBoard': board(d, 'live'); break;
    case 'raid': board(d, 'raid'); break;
    case 'feed': feed(d); break;
    case 'job': job(d); break;
    case 'loot': loot(d); break;
    case 'chest': chest(d); break;
  }
});

// 0.22.3: siguranta pentru cursor. Esc inchide tot ce e deschis si elibereaza mouse-ul;
// Z (cand nu scrii) reafiseaza cursorul daca a disparut.
document.addEventListener('keydown', (e) => {
  const t = e.target;
  const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  if (e.key === 'Escape') setTimeout(() => post('escAll'), 80);
  else if (!typing && (e.key === 'z' || e.key === 'Z') && !e.repeat) post('cursorFix');
});
