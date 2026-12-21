// CONSTA RPG Fun 0.2 – meniul M (profil, inventar, battlepass, teleport, magazin, taste),
// garajul K + tuner-ul si crearea personajului. Foloseste $, post, fmt, esc din app.js.
const postJson = (name, data = {}) => fetch(`https://${RES}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then((r) => r.json()).catch(() => null);

const ICONS = {
  plate: '<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 12h3M11 12h2M15 12h3"/>',
  ammo: '<path d="M7 3h4v4H7zM7 7h4v14H7zM13 3h4v4h-4zM13 7h4v14h-4z"/>',
  chest: '<path d="M3 10h18v10H3z"/><path d="M3 10c0-4 3-6 9-6s9 2 9 6"/><path d="M3 13h18M10 12h4v4h-4z"/>',
  gun: '<path d="M3 10h14l2-2h2v5h-4l-2 2h-4l-1 4H6l1-4H3z"/>',
  heart: '<path d="M12 21s-7-4.4-9.3-9A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 9.3 6C19 16.6 12 21 12 21z"/>',
  food: '<path d="M4 11h16M5 11a7 7 0 0 1 14 0M4 15h16M6 15v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4 3 7 7 7z"/>',
  para: '<path d="M3 11a9 9 0 0 1 18 0M3 11l9 9 9-9M12 11v9M7.5 11l4.5 9M16.5 11l-4.5 9"/>',
  spark: '<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.5 6.4 20.4l1.1-6.3L3 9.7l6.2-.9z"/>',
  pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.5"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ICONS.box}</svg>`;
// iconita foto a unui item (pachetul consta_icons); daca lipseste poza, ramane desenul vechi
const IMGROOT = 'nui://consta_icons/webp-256/';
const itemPic = (it) => it && it.img && /^[a-z0-9_]+\/[a-z0-9_]+$/.test(it.img)
  ? `<span class="pwrap"><img class="pimg" src="${IMGROOT}${it.img}.webp" onerror="this.remove()" draggable="false">${icon(it.icon)}</span>`
  : icon(it && it.icon);
const CAR = '<svg viewBox="0 0 110 46" fill="none" stroke="currentColor"><path d="M6 34V26l16-4 14-12h34l18 12 16 4v8z"/><circle cx="28" cy="34" r="7"/><circle cx="82" cy="34" r="7"/></svg>';
const rar = (r) => 'r-' + String(r || '').toLowerCase();
const timeLeft = (s) => s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}m ${s % 60}s`;

let big = null;      // payload-ul meniului M
let bSel = { inventory: null, shop: null }, qty = 1;
let gar = null, gSel = 0, tuner = null, tuneCost = 0;
const carPics = {};   // [model] = data:image/jpeg (pozele facute pe server) sau '' (nu are)
let cr = null, crTab = 'base';

// ============================================================
//  MENIUL M / I
// ============================================================
function openBig(p) {
  big = p;
  $('bServer').textContent = (p.data && p.data.serverName) || 'CONSTA RPG';
  $('big').classList.add('show');
  renderBig();
}

function renderBig() {
  if (!big) return;
  document.querySelectorAll('.bt').forEach((b) => b.classList.toggle('on', b.dataset.bt === big.tab));
  const d = big.data || {};
  const tabs = { profile: typeof homeTab === 'function' ? homeTab : profile, inventory, activities, battlepass, teleport, shop, keys: typeof keysTab === 'function' ? keysTab : keys, clan: typeof clanTab === 'function' ? clanTab : profile, account: typeof accountTab === 'function' ? accountTab : profile, settings: typeof settingsTab === 'function' ? settingsTab : profile, faction: typeof factionTab === 'function' ? factionTab : profile, crates: cratesTab, business: bizTab, crew: crewTab };
  if (typeof extraEnsure === 'function') extraEnsure(big.tab);
  if (big.tab === 'faction' && typeof factionEnsure === 'function') factionEnsure();
  if (typeof hubTop === 'function') hubTop(d);
  if (big.tab === 'clan' && typeof clanEnsure === 'function') clanEnsure();
  // cat timp scrii intr-o caseta din pagina, nu o redesenam (ai pierde textul)
  const ae = document.activeElement;
  if (big._last === big.tab && ae && ae.closest && ae.closest('#bMain') && ae.matches('input,select,textarea')) return;
  $('bMain').innerHTML = (tabs[big.tab] || profile)(d);
  if (big._last !== big.tab) { $('bMain').classList.remove('enter'); void $('bMain').offsetWidth; $('bMain').classList.add('enter'); $('bMain').scrollTop = 0; }
  big._last = big.tab;
  if (typeof hubAfter === 'function') hubAfter(big.tab);
  if (big.tab === 'crates') cratesAfter();
}

function profile(d) {
  const tier = d.bp ? d.bp.tier : 0;
  const st = d.stats || {};
  return `<div class="hrow"><div><span class="kicker">PROFIL</span><h1>${esc(d.name)}</h1>${d.title ? `<span class="titlechip">${esc(d.title)}</span>` : ''}</div>
      <button class="ghost" data-x="creator">Schimba aspectul</button></div>
    <div class="stats4">
      <div class="sbox"><span>Nivel</span><b class="accent">${d.level}</b></div>
      <div class="sbox"><span>XP pana la nivelul ${d.level + 1}</span><b>${fmt(d.xp)} / ${fmt(d.need)}</b></div>
      <div class="sbox"><span>Bani</span><b class="gold">${fmt(d.money)}</b></div>
      <div class="sbox"><span>Battlepass</span><b>Treapta ${tier}</b></div>
    </div>
    <div class="wide2">
      <div class="card2 ${d.dailyReady ? 'acc' : ''}">
        <span class="kicker">RECOMPENSA ZILNICA</span>
        <h2 style="margin:0;font-size:24px">${d.dailyReady ? 'E gata de luat!' : 'Ai luat-o azi'}</h2>
        <p>Seria ta: ${d.streak || 0} ${d.streak === 1 ? 'zi' : 'zile'} la rand. In ziua 7 primesti si o Cutie misterioasa.</p>
        <button class="btn primary" data-x="daily" ${d.dailyReady ? '' : 'disabled'}>${d.dailyReady ? 'Ridica recompensa' : 'Revino maine'}</button>
      </div>
      <div class="card2">
        <span class="kicker">ACTIV ACUM</span>
        <p>${d.boost > 0 ? `<b class="gold">Booster XP x2</b> inca ${timeLeft(d.boost)}` : 'Niciun booster activ. Il gasesti in battlepass si in cutii.'}</p>
        <span class="kicker" style="margin-top:6px">STATISTICI</span>
        <p>Misiuni: <b>${st.missions || 0}</b> · Curse: <b>${st.races || 0}</b> · Lazi: <b>${st.drops || 0}</b> · Arene: <b>${st.arenas || 0}</b> (castigate ${st.arenaWins || 0}) · Raiduri: <b>${st.raids || 0}</b> · Masini: <b>${(d.vehicles || []).length}</b> · Arme: <b>${(d.weapons || []).length}</b></p>
      </div>
    </div>`;
}

function inventory(d) {
  const inv = d.inv || {};
  const ids = Object.keys(inv).filter((k) => inv[k] > 0 && big.items[k]);
  const weps = (d.weapons || []).slice().sort((a, b) => RAR_ORDER.indexOf(b.r) - RAR_ORDER.indexOf(a.r));
  const eq = new Set(d.equipped || []);
  const keys = [...weps.map((w) => 'w:' + w.id), ...ids];
  if (bSel.inventory === null || !keys.includes(bSel.inventory)) bSel.inventory = keys[0] || null;
  const wgrid = weps.map((w) => { const def = big.weapons[w.w] || {}; const k = 'w:' + w.id; return `<div class="islot wslot ${rar(w.r)} ${eq.has(w.id) ? 'eq' : ''} ${k === bSel.inventory ? 'sel' : ''}" data-inv="${k}">
      <div class="ic">${icon('gun')}</div><span class="cnt" style="font-size:12px">${esc(w.r)}</span><b>${esc(def.label || w.w)}</b><span class="am">${w.ammo || 0} / ${def.ammo || 0} gloante</span>${eq.has(w.id) ? '<span class="eqtag">ECHIPATA</span>' : ''}</div>`; }).join('');
  const igrid = ids.map((k) => { const it = big.items[k]; return `<div class="islot ${rar(it.rar)} ${k === bSel.inventory ? 'sel' : ''}" data-inv="${k}">
      <div class="ic">${itemPic(it)}</div><span class="cnt">x${inv[k]}</span><b>${esc(it.label)}</b><span>${esc(it.rar)}</span></div>`; }).join('');
  let side = '<div class="card2 iside"><p>Inventarul e gol. Iteme primesti din misiuni, joburi, arene, raiduri, lazi, battlepass si din Magazinul de iteme.</p></div>';
  const sel = bSel.inventory;
  if (sel && sel.startsWith('w:')) {
    const w = weps.find((x) => 'w:' + x.id === sel);
    const def = big.weapons[w.w] || {};
    const on = eq.has(w.id);
    const ammoItem = Object.keys(big.items).find((k) => big.items[k].use === 'ammo' && big.items[k].ammoType === def.ammoType);
    side = `<div class="card2 acc iside"><span class="kicker">ARMA · ${esc(w.r).toUpperCase()}</span><h2 style="margin:0;font-size:26px">${esc(def.label)}</h2>
      <p>${RAR_TEXT[w.r] || ''}</p>
      <div class="kv" style="display:flex;justify-content:space-between"><span class="muted">Gloante</span><b>${w.ammo || 0} / ${def.ammo}</b></div>
      <div class="kv" style="display:flex;justify-content:space-between"><span class="muted">Munitie</span><b>${ammoItem ? esc(big.items[ammoItem].label) + ' (ai ' + (inv[ammoItem] || 0) + ')' : '-'}</b></div>
      <div class="kv" style="display:flex;justify-content:space-between"><span class="muted">Echipate</span><b>${eq.size} / ${big.maxEquipped}</b></div>
      <div class="grow"></div>
      <button class="btn primary" data-equip="${w.id}">${on ? 'Scoate de la tine' : 'Echipeaza'}</button>
      ${ammoItem && inv[ammoItem] && on ? `<button class="btn ghost" data-use="${ammoItem}">Incarca gloante</button>` : ''}
      <button class="btn ghost" data-scrap="${w.id}">Topeste pentru bani</button></div>`;
  } else if (sel) {
    const it = big.items[sel];
    const label = it.use === 'box' ? 'Deschide cutia' : it.use === 'chest' ? 'Deschide cufarul' : it.use === 'ammo' ? 'Incarca in arma echipata' : it.use === 'tpticket' ? 'Se foloseste la teleport' : 'Foloseste';
    side = `<div class="card2 acc iside"><span class="kicker">${esc(it.rar).toUpperCase()}</span><h2 style="margin:0;font-size:26px">${esc(it.label)}</h2>
      <p>${esc(it.desc)}</p><div class="kv" style="display:flex;justify-content:space-between"><span class="muted">Ai</span><b>${inv[sel]} buc.</b></div>
      <div class="grow"></div><button class="btn primary" data-use="${sel}">${label}</button></div>`;
  }
  return `<div class="hrow"><div><span class="kicker">INVENTAR · I</span><h1>Inventarul tau</h1></div><span class="muted">${weps.length} arme · ${ids.length} tipuri de iteme</span></div>
    <div class="isplit"><div style="flex:1;display:flex;flex-direction:column;gap:12px;overflow:auto;min-height:0;padding-right:4px">
      <span class="sect">ARME</span><div class="igrid">${wgrid || '<p class="muted">Nicio arma. Le gasesti in cufere, arene, raiduri si lazi.</p>'}</div>
      <span class="sect">ITEME</span><div class="igrid">${igrid || '<p class="muted">Niciun item.</p>'}</div></div>${side}</div>`;
}

const RAR_ORDER = ['Comun', 'Rar', 'Epic', 'Legendar'];
const RAR_TEXT = { Comun: 'Arma de baza.', Rar: '+10% damage si un accesoriu (incarcator mai mare).', Epic: '+20% damage, doua accesorii si vopsea speciala.', Legendar: '+35% damage, toate accesoriile si vopsea aurie.' };

function activities() {
  const card = (k, t, d, btn) => `<div class="card2"><span class="kicker">${t}</span><p>${d}</p><button class="btn primary" data-act-open="${k}">${btn}</button></div>`;
  return `<div class="hrow"><div><span class="kicker">ACTIVITATI</span><h1>Ce faci acum?</h1></div><span class="muted">Le gasesti si in hub (Legion Square)</span></div>
    <div class="stats4" style="grid-template-columns:repeat(2,minmax(0,1fr))">
      ${card('jobs', 'JOBURI', 'Taxi, paramedic, gunoier, pilot de linie. Bani pe fiecare oprire, bonus de serie.', 'Centrul de joburi')}
      ${card('arena', 'ARENE PVP', 'Deathmatch si Gun Game intr-o lume separata. Locul 1 ia o arma si un cufar.', 'Arene')}
      ${card('raid', 'RAID CO-OP', 'Cu pana la 3 prieteni: 3 valuri de garzi si seful. Arme rare la final.', 'Raiduri')}
      ${card('missions', 'MISIUNI SI CURSE', 'Livrari, curse cu record pe server si lada de aprovizionare.', 'Unde le gasesc?')}
    </div>`;
}

function battlepass(d) {
  const bp = d.bp || { xp: 0, tier: 0, claimed: {} };
  const per = big.bp.tierXp;
  const max = big.bp.tiers.length;
  const into = bp.tier >= max ? per : bp.xp % per;
  const track = big.bp.tiers.map((t, i) => {
    const n = i + 1;
    const got = bp.claimed && bp.claimed[String(n)];
    const open = bp.tier >= n;
    return `<div class="tier ${t.big ? 'big' : ''} ${!open ? 'locked' : ''} ${got ? 'done' : ''}"><span class="n">TREAPTA ${n}</span><b>${esc(t.text)}</b>
      ${got ? '<span class="ok">Luat ✓</span>' : open ? `<button data-tier="${n}">Ridica recompensa</button>` : `<span class="muted" style="font-size:12px">${fmt((n * per) - bp.xp)} XP ramas</span>`}</div>`;
  }).join('');
  return `<div class="bphead"><div class="tierbig">${bp.tier}</div><div style="flex:1;display:flex;flex-direction:column;gap:8px">
      <span class="kicker">BATTLEPASS · GRATUIT</span><h1 style="font-size:30px">${esc(big.bp.name)}</h1>
      <div class="bpbar"><div style="width:${Math.min(100, (into / per) * 100)}%"></div></div>
      <span class="muted">${bp.tier >= max ? 'Ai terminat sezonul!' : `${fmt(into)} / ${fmt(per)} XP pana la treapta ${bp.tier + 1}`} · tot XP-ul pe care il castigi intra si aici</span></div></div>
    <div class="bptrack">${track}</div>`;
}

function teleport() {
  return `<div class="hrow"><div><span class="kicker">TELEPORT</span><h1>Unde mergi?</h1></div><span class="muted">Gratuit, o data la ${big.cooldown} secunde · Biletul de teleport sare peste asteptare</span></div>
    <div class="tpgrid">${big.teleports.map((t, i) => `<button class="tp" data-tp="${i + 1}"><b>${esc(t.name)}</b><span>${esc(t.area)}</span></button>`).join('')}</div>`;
}

function shop(d) {
  if (!bSel.shop) bSel.shop = big.shop[0] && big.shop[0].id;
  const grid = big.shop.map((it) => `<div class="islot ${rar(it.rar)} ${it.id === bSel.shop ? 'sel' : ''}" data-shop="${it.id}">
      <div class="ic">${itemPic(it)}</div><span class="cnt gold" style="font-size:15px">${fmt(it.price)}</span><b>${esc(it.label)}</b><span>${esc(it.desc)}</span></div>`).join('');
  const it = big.shop.find((x) => x.id === bSel.shop);
  const total = it ? it.price * qty : 0;
  const side = it ? `<div class="card2 acc iside"><span class="kicker">MAGAZIN DE ITEME</span><h2 style="margin:0;font-size:26px">${esc(it.label)}</h2><p>${esc(it.desc)}</p>
      <div class="qty"><button class="arrow" data-q="-1">−</button><b>${qty}</b><button class="arrow" data-q="1">+</button><span class="muted">bucati</span></div>
      <div class="kv" style="display:flex;justify-content:space-between"><span class="muted">Total</span><b class="gold">${fmt(total)}</b></div>
      <div class="kv" style="display:flex;justify-content:space-between"><span class="muted">Banii tai</span><b>${fmt(d.money)}</b></div>
      <div class="grow"></div><button class="btn primary" data-buy="${it.id}" ${d.money < total ? 'disabled' : ''}>${d.money < total ? 'Nu ai destui bani' : 'Cumpara'}</button></div>` : '';
  return `<div class="hrow"><div><span class="kicker">MAGAZIN</span><h1>Iteme</h1></div><span class="muted">Cutiile misterioase si boosterele nu se cumpara: le castigi jucand</span></div>
    <div class="isplit"><div class="igrid">${grid}</div>${side}</div>`;
}

function keys() {
  return `<div class="hrow"><div><span class="kicker">TASTE SI COMENZI</span><h1>Cum te joci</h1></div></div>
    <div class="keygrid">${big.keys.map((k) => `<div class="krow"><code>${esc(k.key)}</code><span>${esc(k.what)}</span></div>`).join('')}</div>
    <div class="card2"><p>Tastele M, I, K si cele de staff le poti schimba din <b>Esc › Setari › Taste › FiveM</b>. Comenzile de staff le vezi cu /tickete dupa /adminduty.</p></div>`;
}

// ============================================================
//  GARAJ (K) + TUNER
// ============================================================
function openGarage(p) {
  gar = p; tuner = null;
  if (gSel >= p.list.length || (p.list[0] && p.list[0].current)) gSel = 0;
  // pozele facute cu /pozemasini (mod-uri): le cerem pentru masinile din garaj
  // cerem din nou si pe cele fara poza (poate s-au facut intre timp cu /pozemasini)
  const need = p.list.map((c) => c.model).filter((m) => !carPics[m]);
  if (need.length) post('carPics', { models: need });
  $('garage').classList.add('show');
  renderGarage();
}

function bar2(label, value, pct) {
  return `<div class="stat2"><div class="lab"><span>${label}</span><b>${value}</b></div><div class="bar2"><div style="width:${pct}%"></div></div></div>`;
}

function renderGarage() {
  if (tuner) return renderTuner();
  $('gTitle').textContent = `Garaj · ${gar.list.length} ${gar.list.length === 1 ? 'masina' : 'masini'}`;
  $('gMoney').textContent = `${fmt(gar.money)} bani`;
  // poza masinii de pe docs.fivem.net (daca nu se incarca, ramane silueta)
  const gpic = (m, big2) => `<div class="gimg ${big2 ? 'big' : ''}">${CAR}<img src="${carPics[m] ? carPics[m] : 'https://docs.fivem.net/vehicles/' + esc(m) + '.webp'}" onerror="this.remove()"></div>`;
  const list = gar.list.map((c, i) => `<div class="gcar ${i === gSel ? 'sel' : ''}" data-car="${i}" style="animation-delay:${Math.min(i, 12) * 0.04}s">${gpic(c.model)}
      <div class="top"><b>${esc(c.name)}</b><span class="tag ${rarClass(c.rar)}">${esc(c.rar)}</span></div>
      <div class="meta"><span>${c.out ? '<span class="out">Scoasa acum</span>' : c.stats.speed + ' km/h'}</span><span class="gplate">${esc(c.plate || 'CONSTA')}</span></div></div>`).join('');
  const c = gar.list[gSel];
  const side = c ? `${gpic(c.model, true)}<span class="kicker">${c.out ? 'SCOASA ACUM' : 'IN GARAJ'}${c.class && c.class !== 'NULL' ? ' · ' + esc(c.class).toUpperCase() : ''}</span><h2>${esc(c.name)}</h2>
      <div style="display:flex;gap:10px;align-items:center"><span class="gplate" style="font-size:16px;padding:4px 12px">${esc(c.plate || 'CONSTA')}</span><span class="muted" style="font-size:13px">Placuta o schimbi cu itemul Placuta (la volan)</span></div>
      ${bar2('Viteza maxima', c.stats.speed + ' km/h', c.stats.speedPct)}${bar2('Acceleratie', c.stats.accel, c.stats.accel)}${bar2('Franare', c.stats.brake, c.stats.brake)}${bar2('Aderenta', c.stats.grip, c.stats.grip)}
      <div class="grow"></div>
      <button class="btn primary" data-g="spawn">${c.out ? 'Scoate din nou langa mine' : 'Scoate langa mine'}</button>
      <div class="btns2"><button class="ghost" data-g="tune" ${gar.canTune === c.model ? '' : 'disabled title="Urca la volanul acestei masini"'}>Tuning</button><button class="ghost" data-g="repair">Repara · ${fmt(gar.repair)}</button></div>
      <button class="ghost" data-g="park">Parcheaza masina scoasa</button>
      ${gar.canTune === c.model ? '' : '<span class="muted" style="font-size:12px">Tuning: scoate masina, urca la volan si apasa K.</span>'}`
    : '<p class="muted">Nu ai masini inca. Cumpara din Magazin & garaj din hub sau castiga din battlepass.</p>';
  $('gBody').innerHTML = `<div class="glist">${list}</div><div class="gside">${side}</div>`;
}

const TINTS = ['Fara', 'Negru', 'Fumuriu', 'Fumuriu deschis', 'Stock', 'Limuzina', 'Verde'];
const NEONS = [[61, 214, 245], [139, 124, 255], [255, 60, 80], [94, 227, 142], [255, 194, 75], [255, 255, 255]];

function renderTuner() {
  const t = tuner.cur;
  $('gTitle').textContent = 'Tuner · ' + tuner.name;
  const perf = tuner.defs.map((d) => {
    const val = d.key === 'turbo' ? (t.turbo ? 1 : 0) : (t[d.key] || 0);
    const pips = Array.from({ length: d.max + 1 }, (_, i) => `<button class="${i === val ? 'on' : ''}" data-lv="${d.key}" data-v="${i}">${d.key === 'turbo' ? (i ? 'Da' : 'Nu') : i === 0 ? 'Stock' : 'Nv ' + i}</button>`).join('');
    return `<div class="lv"><span class="nm">${esc(d.label)}</span><div class="pips">${pips}</div><span class="pr">${fmt(d.price)}/nv</span></div>`;
  }).join('');
  const paints = (k) => tuner.paints.map((p) => `<button title="${esc(p[1])}" style="background:${p[2]}" class="${t[k] === p[0] ? 'on' : ''}" data-paint="${k}" data-v="${p[0]}"></button>`).join('');
  const step = (k, max) => `<div class="qty"><button class="arrow" data-step="${k}" data-d="-1">−</button><b>${t[k] < 0 ? 'Stock' : t[k] + 1}</b><button class="arrow" data-step="${k}" data-d="1">+</button><span class="muted">din ${max + 1}</span></div>`;
  $('gBody').innerHTML = `<div class="tuner"><div class="tcol">
      <div class="tsec"><h3>PERFORMANTA</h3>${perf}</div>
      <div class="tsec"><h3>VOPSEA</h3><span class="muted">Principala</span><div class="paints">${paints('color1')}</div><span class="muted">Secundara</span><div class="paints">${paints('color2')}</div></div>
      <div class="tsec"><h3>LUMINI SI GEAMURI</h3>
        <div class="togs"><button class="${t.xenon ? 'on' : ''}" data-tg="xenon">Xenon</button><button class="${t.neon ? 'on' : ''}" data-tg="neon">Neon</button></div>
        <div class="paints">${NEONS.map((c) => `<button style="background:rgb(${c})" class="${String(t.neonColor) === String(c) ? 'on' : ''}" data-neon="${c}"></button>`).join('')}</div>
        <span class="muted">Geamuri fumurii</span><div class="togs">${TINTS.map((n, i) => `<button class="${(t.tint || 0) === i ? 'on' : ''}" data-tint="${i}">${n}</button>`).join('')}</div></div>
      <div class="tsec"><h3>CAROSERIE</h3>
        ${tuner.wheelsMax >= 0 ? `<span class="muted">Jante</span>${step('wheels', tuner.wheelsMax)}` : '<span class="muted">Masina asta nu are jante de schimbat.</span>'}
        ${tuner.spoilerMax >= 0 ? `<span class="muted">Eleron</span>${step('spoiler', tuner.spoilerMax)}` : '<span class="muted">Masina asta nu are eleroane.</span>'}</div>
    </div>
    <div class="tsum"><span class="kicker">COST</span><span class="cost">${fmt(tuneCost)}</span>
      <p class="muted" style="margin:0">Vezi schimbarile pe masina inainte sa platesti. Treptele de performanta se platesc o data; vopseaua si restul costa ${fmt(tuner.cosmetic)} pe schimbare.</p>
      <div class="kv" style="display:flex;justify-content:space-between"><span class="muted">Banii tai</span><b>${fmt(tuner.money)}</b></div>
      <div class="grow"></div>
      <button class="btn primary" data-tune="buy" ${tuneCost > tuner.money ? 'disabled' : ''}>${tuneCost > 0 ? 'Plateste si salveaza' : 'Salveaza'}</button>
      <button class="ghost" data-tune="cancel">Renunta</button></div></div>`;
}

function tuneChanged() {
  post('tunePreview', tuner.cur);
  renderTuner();
}

// ============================================================
//  CREAREA PERSONAJULUI
// ============================================================
const CR = {
  base: [['mom', 'Mama'], ['dad', 'Tata'], ['shape', 'Seamana cu (mama ↔ tata)', 100], ['skin', 'Pielea (mama ↔ tata)', 100]],
  hair: [['hair', 'Coafura'], ['hairColor', 'Culoarea parului'], ['hairHl', 'Suvite'], ['brows', 'Sprancene'], ['browsColor', 'Culoarea sprancenelor'], ['beard', 'Barba', null, -1], ['beardColor', 'Culoarea barbii'], ['eyes', 'Ochi']],
  clothes: [['top', 'Bluza / geaca', null, -1], ['topTex', 'Model bluza'], ['under', 'Tricou dedesubt', null, -1], ['underTex', 'Model tricou'], ['arms', 'Brate / manusi', null, -1], ['legs', 'Pantaloni', null, -1], ['legsTex', 'Model pantaloni'], ['shoes', 'Pantofi', null, -1], ['shoesTex', 'Model pantofi']],
  acc: [['hat', 'Palarie / sapca', null, -1], ['hatTex', 'Model palarie'], ['glasses', 'Ochelari', null, -1], ['glassesTex', 'Model ochelari'], ['mask', 'Masca', null, -1], ['maskTex', 'Model masca'], ['chain', 'Lant / cravata', null, -1], ['bag', 'Rucsac / geanta', null, -1], ['ears', 'Cercei', null, -1], ['watch', 'Ceas / bratara', null, -1]],
};

function openCreator(p) {
  cr = p;
  crTab = 'base';
  $('crKicker').textContent = p.first ? 'BINE AI VENIT' : 'PERSONAJUL TAU';
  $('creator').classList.add('show');
  $('hud').classList.add('hidden');
  renderCreator();
}

function renderCreator() {
  document.querySelectorAll('.ctab').forEach((b) => b.classList.toggle('on', b.dataset.ct === crTab));
  const L = cr.look, M = cr.limits;
  let html = '';
  if (crTab === 'base') html += `<div class="seg"><button class="${L.sex === 'm' ? 'on' : ''}" data-sex="m">Barbat</button><button class="${L.sex === 'f' ? 'on' : ''}" data-sex="f">Femeie</button></div>`;
  for (const [key, label, fixedMax, min] of CR[crTab]) {
    if (key.startsWith('beard') && L.sex === 'f') continue;
    const max = fixedMax || M[key] || 0;
    const lo = min ?? 0;
    const v = L[key] ?? 0;
    // texturile se ascund cand haina e "fara"
    const base = key.endsWith('Tex') ? key.slice(0, -3) : null;
    if (base && (L[base] ?? 0) < 0) continue;
    const shown = lo < 0 && v < 0 ? '0 · Fara' : fixedMax ? v + '%' : `${v + 1} / ${max + 1}`;
    html += `<div class="sl ${lo < 0 && v < 0 ? 'none' : ''}"><div class="lab"><span>${label}${cr.names && cr.names[key] ? `<em class="crlab">NOU · ${esc(cr.names[key])}</em>` : ''}</span><b>${shown}</b></div><div class="ctl">
      <button class="arrow" data-cs="${key}" data-d="-1">‹</button>
      <input type="range" min="${lo}" max="${max}" value="${v}" data-cr="${key}">
      <button class="arrow" data-cs="${key}" data-d="1">›</button></div></div>`;
  }
  $('crBody').innerHTML = html;
}

async function crSet(key, value) {
  const r = await postJson('creatorSet', { key, value });
  if (r && r.look) { cr.look = r.look; cr.limits = r.limits; cr.names = r.names || {}; renderCreator(); }
}

// ============================================================
//  evenimente
// ============================================================
function closeMenus() {
  $('big').classList.remove('show');
  if (tuner) post('tuneCancel');
  $('garage').classList.remove('show');
  big = null; gar = null; tuner = null;
}

document.addEventListener('click', (e) => {
  const el = (s) => e.target.closest(s);
  if (el('[data-close]')) { closeMenus(); return; }
  // meniul M
  if (el('[data-bt="inventory"]')) { closeMenus(); return post('openInv'); }
  if (el('[data-bt]')) { big.tab = el('[data-bt]').dataset.bt; qty = 1; return renderBig(); }
  if (el('[data-inv]')) { bSel.inventory = el('[data-inv]').dataset.inv; return renderBig(); }
  if (el('[data-shop]')) { bSel.shop = el('[data-shop]').dataset.shop; qty = 1; return renderBig(); }
  if (el('[data-q]')) { qty = Math.max(1, Math.min(10, qty + Number(el('[data-q]').dataset.q))); return renderBig(); }
  if (el('[data-use]')) return post('useItem', { id: el('[data-use]').dataset.use });
  if (el('[data-equip]')) return post('equipWeapon', { id: Number(el('[data-equip]').dataset.equip) });
  if (el('[data-scrap]')) {
    const b = el('[data-scrap]');
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Apasa din nou: arma dispare'; return; }
    return post('scrapWeapon', { id: Number(b.dataset.scrap) });
  }
  if (el('[data-act-open]')) { closeMenus(); return post('openActivity', { kind: el('[data-act-open]').dataset.actOpen }); }
  if (el('[data-buy]') && !el('[data-buy]').disabled) return post('buyItem', { id: el('[data-buy]').dataset.buy, count: qty });
  if (el('[data-tier]')) return post('claimTier', { tier: Number(el('[data-tier]').dataset.tier) });
  if (el('[data-tp]')) { closeMenus(); return post('teleport', { index: Number(el('[data-tp]').dataset.tp) }); }
  if (el('[data-x="daily"]') && !el('[data-x="daily"]').disabled) return post('daily');
  if (el('[data-x="creator"]')) { closeMenus(); return post('openCreator'); }
  // garaj
  if (el('[data-car]')) { gSel = Number(el('[data-car]').dataset.car); return renderGarage(); }
  const g = el('[data-g]');
  if (g && !g.disabled && gar) {
    const c = gar.list[gSel];
    if (g.dataset.g === 'spawn' && c) { closeMenus(); return post('garageSpawn', { model: c.model }); }
    if (g.dataset.g === 'park') { closeMenus(); return post('garagePark'); }
    if (g.dataset.g === 'repair') { closeMenus(); return post('garageRepair'); }
    if (g.dataset.g === 'tune') return post('tuneOpen');
  }
  // tuner
  if (tuner) {
    const t = tuner.cur;
    if (el('[data-lv]')) { const b = el('[data-lv]'); if (b.dataset.lv === 'turbo') t.turbo = b.dataset.v === '1'; else t[b.dataset.lv] = Number(b.dataset.v); return tuneChanged(); }
    if (el('[data-paint]')) { const b = el('[data-paint]'); t[b.dataset.paint] = Number(b.dataset.v); return tuneChanged(); }
    if (el('[data-tg]')) { const k = el('[data-tg]').dataset.tg; t[k] = !t[k]; return tuneChanged(); }
    if (el('[data-neon]')) { t.neonColor = el('[data-neon]').dataset.neon.split(',').map(Number); t.neon = true; return tuneChanged(); }
    if (el('[data-tint]')) { t.tint = Number(el('[data-tint]').dataset.tint); return tuneChanged(); }
    if (el('[data-step]')) { const b = el('[data-step]'); const max = b.dataset.step === 'wheels' ? tuner.wheelsMax : tuner.spoilerMax; t[b.dataset.step] = Math.max(-1, Math.min(max, (t[b.dataset.step] ?? -1) + Number(b.dataset.d))); return tuneChanged(); }
    if (el('[data-tune="buy"]') && !el('[data-tune="buy"]').disabled) return post('tuneBuy', t);
    if (el('[data-tune="cancel"]')) { post('tuneCancel'); tuner = null; return renderGarage(); }
  }
  // creare personaj
  if (cr) {
    if (el('[data-ct]')) { crTab = el('[data-ct]').dataset.ct; return renderCreator(); }
    if (el('[data-sex]')) return crSet('sex', el('[data-sex]').dataset.sex);
    if (el('[data-cs]')) {
      const b = el('[data-cs]'); const k = b.dataset.cs;
      const input = document.querySelector(`[data-cr="${k}"]`);
      const v = Math.max(Number(input.min), Math.min(Number(input.max), Number(cr.look[k] ?? 0) + Number(b.dataset.d)));
      return crSet(k, v);
    }
    if (el('[data-cam]')) return post('creatorCam', { zoom: el('[data-cam]').dataset.cam });
    if (el('[data-rot]')) return post('creatorCam', { rotate: Number(el('[data-rot]').dataset.rot) });
    if (el('#crRandom')) return postJson('creatorRandom').then((r) => { if (r && r.look) { cr.look = r.look; cr.limits = r.limits; cr.names = r.names || {}; renderCreator(); } });
    if (el('#crSave')) { $('creator').classList.remove('show'); $('hud').classList.remove('hidden'); cr = null; return post('creatorSave'); }
  }
});

let crTimer = null;
document.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.cr;
  if (!k || !cr) return;
  cr.look[k] = Number(e.target.value);
  const lab = e.target.closest('.sl').querySelector('.lab b');
  if (lab) lab.textContent = e.target.max === '100' ? e.target.value + '%' : Number(e.target.value) < 0 ? '0 · Fara' : `${Number(e.target.value) + 1} / ${Number(e.target.max) + 1}`;
  clearTimeout(crTimer);
  crTimer = setTimeout(() => crSet(k, Number(e.target.value)), 60);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if ($('big').classList.contains('show') || $('garage').classList.contains('show')) { closeMenus(); post('close'); }
});

let boxTimer = null;
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'big': openBig(d); break;
    case 'bigUpdate': if (big) { big.data = d; renderBig(); } if (gar && !tuner) { gar.money = d.money; } if (tuner) { tuner.money = d.money; renderTuner(); } break;
    case 'garage': openGarage(d); break;
    case 'carPics': Object.assign(carPics, d || {}); if (gar && $('garage').classList.contains('show') && !tuner) renderGarage(); break;
    case 'tuner': tuner = { ...d, cur: JSON.parse(JSON.stringify(d.current)) }; tuneCost = 0; renderTuner(); break;
    case 'tuneQuote': tuneCost = d || 0; if (tuner) renderTuner(); break;
    case 'tuneDone': if (d && tuner) { tuner.current = JSON.parse(JSON.stringify(tuner.cur)); tuneCost = 0; renderTuner(); } break;
    case 'creator': openCreator(d); break;
    case 'box':
      $('boxText').textContent = d;
      $('boxPop').classList.remove('show'); void $('boxPop').offsetWidth; $('boxPop').classList.add('show');
      clearTimeout(boxTimer); boxTimer = setTimeout(() => $('boxPop').classList.remove('show'), 3500);
      break;
    case 'close': closeMenus(); break;
  }
});
