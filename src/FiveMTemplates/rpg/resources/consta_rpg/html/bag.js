// CONSTA RPG Fun 0.3.1 – inventarul interactiv (tasta I)
// Echipament + zona de arme | Rucsac (kg) | Pe jos + jucatori langa tine | bara rapida 1-5
// Trage cu mouse-ul, dublu-click = foloseste, click dreapta = meniu. Foloseste $, post, fmt, esc, icon din app.js / menus.js.
let iv = null;              // payload-ul inventarului
let ivQty = 1;              // cantitatea pentru aruncat / dat
let drag = null;            // { key, el, ghost, x, y, moved }
let hotTimer = null;
let ivFilter = 'all';        // filtrul din rucsac
const CLIC = {
  hat: '<path d="M4 15h16M6 15c0-5 2.5-8 6-8s6 3 6 8"/><path d="M2 17c4 1.5 16 1.5 20 0"/>',
  glasses: '<circle cx="7" cy="13" r="3.5"/><circle cx="17" cy="13" r="3.5"/><path d="M10.5 13h3M3.5 12 2 9M20.5 12 22 9"/>',
  mask: '<path d="M4 8c3-2 13-2 16 0 0 6-3 10-8 10S4 14 4 8z"/><circle cx="9" cy="11" r="1.4"/><circle cx="15" cy="11" r="1.4"/>',
  ears: '<path d="M9 4a5 5 0 0 1 8 4c0 3-3 4-3 7a3 3 0 0 1-6 0"/><circle cx="14" cy="18" r="2"/>',
  chain: '<path d="M6 4c0 7 3 11 6 11s6-4 6-11"/><circle cx="12" cy="18" r="2.5"/>',
  torso: '<path d="M8 3 3 6l2 5 2-1v11h10V10l2 1 2-5-5-3c-1 2-2.5 3-4 3S9 5 8 3z"/>',
  pants: '<path d="M7 3h10l1 18h-4l-2-12-2 12H6z"/>',
  shoes: '<path d="M3 16v-5h5l3 3 7 1c2 .3 3 1.3 3 3H3z"/>',
  watch: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 7V3h6v4M9 17v4h6v-4M12 10v2l1.5 1"/>',
  bag: '<rect x="5" y="7" width="14" height="14" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2M9 13h6"/>',
};
const ILLEGAL = ['sperclu', 'hack', 'telefon_furat', 'bijuterii', 'ceas_aur', 'portofel', 'laptop', 'bani_murdari'];
function catOf(key) {
  if (!key) return 'all';
  if (key.startsWith('w:')) return 'arme';
  const it = iv.items[key.slice(2)] || {};
  if (['drug', 'drugraw', 'seed', 'dirty'].includes(it.use) || ILLEGAL.includes(key.slice(2))) return 'ilegale';
  if (it.use === 'material' || it.use === 'ammo') return 'materiale';
  return 'consum';
}
function clothSlot(c) {
  if (c.item) return `<button class="clslot on bagit" data-cloth="${c.id}">${itemPic(c.item)}<b>${esc(c.item.label)}</b><span>+${c.item.kg} kg · click il scoti</span></button>`;
  const st = c.removed ? 'Scos · click il pui' : c.worn ? 'Purtat · click il scoti' : 'Nimic purtat';
  return `<button class="clslot ${c.worn ? 'on' : ''} ${c.removed ? 'off' : ''}" data-cloth="${c.id}" ${!c.worn && !c.removed ? 'disabled' : ''}>
    <svg viewBox="0 0 24 24">${CLIC[c.id] || ''}</svg><b>${esc(c.label)}</b><span>${st}</span></button>`;
}

const RCOL = { Comun: '#C8D2E1', Rar: '#3DA0F5', Epic: '#AA6EFF', Legendar: '#FFC24B' };
const WCLASS = { pistol: 'pistol', smg: 'smg', shotgun: 'shotgun', rifle: 'rifle', sniper: 'sniper' };
const WSVG = {
  pistol: '<path d="M8 22h30l3-4h7v8h-9l-2 3H25l-3 11h-8l3-11H8z"/><path d="M24 26v4"/>',
  smg: '<path d="M4 20h40l3-3h5v8h-8l-3 3H31l-1 4h-6l-2 8h-7l2-8h-4l-1-4H4z"/><path d="M28 28v10h4"/>',
  shotgun: '<path d="M2 20h46l2-2h6v6H40l-6 4H22l-4 10H9l4-10H2z"/><path d="M24 24h12"/>',
  rifle: '<path d="M2 19h12v-3h6v3h22l3-3h8v7h-9l-3 3H34l-2 10h-6l1-10h-5l-2 6h-7l2-6H2z"/><path d="M14 23v-4"/>',
  sniper: '<path d="M1 21h50l3-2h5v5H38l-7 3H21l-4 10H9l4-10H1z"/><path d="M20 15h14v4H20zM24 15v-3h6v3"/>',
};
const CLOTHES = [['masca', 'Masca'], ['palarie', 'Palarie'], ['ochelari', 'Ochelari'], ['tricou', 'Tricou'], ['pantaloni', 'Pantaloni'], ['pantofi', 'Pantofi'], ['ceas', 'Ceas'], ['rucsac', 'Rucsac']];

const wSvg0 = (wdef) => `<svg class="wsil" viewBox="0 0 60 44">${WSVG[WCLASS[wdef && wdef.ammoType] || 'pistol']}</svg>`;
const wSvg = (wdef) => wdef && wdef.img && /^[a-z0-9_]+\/[a-z0-9_]+$/.test(wdef.img)
  ? `<span class="pwrap w"><img class="pimg" src="${IMGROOT}${wdef.img}.webp" onerror="this.remove()" draggable="false">${wSvg0(wdef)}</span>` : wSvg0(wdef);
const kg = (n) => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');

function ivWeight(d) {
  let w = 0;
  const inv = d.inv || {};
  for (const k in inv) { const it = iv.items[k]; if (it) w += (it.weight || 0) * inv[k]; }
  const eq = new Set(d.equipped || []);
  (d.weapons || []).forEach((x) => { if (!eq.has(x.id)) w += ((iv.weapons[x.w] || {}).weight || 2); });
  return Math.round(w * 10) / 10;
}

// ---------- descrierea unui obiect dupa cheie ----------
// i:item  w:id  g:dropId  h:slot
function objOf(key) {
  if (!iv || !key) return null;
  const d = iv.data;
  const [t, v] = [key.slice(0, 1), key.slice(2)];
  if (t === 'i') { const it = iv.items[v]; if (!it) return null; return { t, key, id: v, kind: 'item', label: it.label, rar: it.rar, count: (d.inv || {})[v] || 0, weight: it.weight || 0, it }; }
  if (t === 'w') {
    const w = (d.weapons || []).find((x) => String(x.id) === v); if (!w) return null;
    const def = iv.weapons[w.w] || {};
    return { t, key, id: w.id, kind: 'weapon', label: def.label || w.w, rar: w.r, count: 1, weight: def.weight || 2, w, def, equipped: (d.equipped || []).includes(w.id) };
  }
  if (t === 'g') {
    const g = (iv.ground || []).find((x) => String(x.id) === v); if (!g) return null;
    if (g.kind === 'weapon') { const def = iv.weapons[g.w] || {}; return { t, key, id: g.id, kind: 'weapon', label: def.label || g.w, rar: g.r, count: 1, weight: def.weight || 2, def, w: { w: g.w, r: g.r, ammo: g.ammo } }; }
    const it = iv.items[g.item] || {}; return { t, key, id: g.id, kind: 'item', label: it.label || g.item, rar: it.rar, count: g.count, weight: (it.weight || 0) * g.count, it };
  }
  if (t === 'c' && iv.container) {
    const c = iv.container; const [ck, cv] = [v.slice(0, 1), v.slice(2)];
    if (ck === 'i') { const it = iv.items[cv]; if (!it) return null; return { t, key, id: cv, kind: 'item', label: it.label, rar: it.rar, count: (c.inv || {})[cv] || 0, weight: it.weight || 0, it }; }
    const w = (c.weapons || [])[Number(cv) - 1]; if (!w) return null; const def = iv.weapons[w.w] || {};
    return { t, key, id: Number(cv), kind: 'weapon', label: def.label || w.w, rar: w.r, count: 1, weight: def.weight || 2, def, w };
  }
  if (t === 'h') return objOf((d.hotbar || {})[v]);
  return null;
}

function tileInner(o, opts = {}) {
  const pic = o.kind === 'weapon' ? wSvg(o.def) : `<div class="ivic">${itemPic(o.it)}</div>`;
  const wt = o.kind === 'weapon' ? o.weight : (o.it.weight || 0) * (opts.one ? 1 : o.count);
  return `<i class="rbar" style="--rc:${RCOL[o.rar] || RCOL.Comun}"></i>
    <span class="tq">${o.kind === 'weapon' ? (o.w.ammo || 0) + '<small>gl</small>' : o.count}</span>
    ${wt > 0 ? `<span class="tk">${kg(wt)} kg</span>` : ''}
    ${pic}<b class="tn">${esc(o.label)}</b>`;
}

// ============================================================
//  randare
// ============================================================
function renderInv() {
  if (!iv) return;
  const d = iv.data || {};
  const eq = d.equipped || [];
  const weight = ivWeight(d);
  const pct = Math.min(1, weight / iv.maxWeight);
  const over = weight > iv.maxWeight;

  // zona de arme
  let wz = '';
  for (let s = 1; s <= iv.maxEquipped; s++) {
    const o = eq[s - 1] != null ? objOf('w:' + eq[s - 1]) : null;
    wz += o ? `<div class="ivt wbig ${o.w.r === 'Legendar' ? 'leg' : ''}" data-key="w:${o.id}" data-drop="wslot" data-slot="${s}" style="--rc:${RCOL[o.rar]}">
        <span class="wnum">${s}</span><i class="rbar"></i>${wSvg(o.def)}
        <div class="winfo"><b>${esc(o.label)}</b><span style="color:${RCOL[o.rar]}">${esc(o.rar)}</span></div>
        <div class="wammo"><div class="wab"><i style="width:${Math.min(100, Math.round(100 * (o.w.ammo || 0) / (o.def.ammo || 1)))}%"></i></div><span>${o.w.ammo || 0} / ${o.def.ammo || 0}</span></div></div>`
      : `<div class="ivt wbig empty" data-drop="wslot" data-slot="${s}"><span class="wnum">${s}</span><svg class="wsil" viewBox="0 0 60 44">${WSVG.rifle}</svg><span class="hint">Trage o arma aici</span></div>`;
  }
  const armor = iv.armor || 0;
  const clothes = CLOTHES.map(([k, n]) => `<div class="ivt cl soon" data-tip="soon"><span class="ghosticon">${icon('shield')}</span><b class="tn">${n}</b><em>in curand</em></div>`).join('');

  // rucsac
  const inv = d.inv || {};
  const bagKeys = [
    ...(d.weapons || []).filter((x) => !eq.includes(x.id)).sort((a, b) => RAR_ORDER.indexOf(b.r) - RAR_ORDER.indexOf(a.r)).map((x) => 'w:' + x.id),
    ...Object.keys(inv).filter((k) => inv[k] > 0 && iv.items[k]).sort((a, b) => RAR_ORDER.indexOf(iv.items[b].rar) - RAR_ORDER.indexOf(iv.items[a].rar) || iv.items[a].label.localeCompare(iv.items[b].label)).map((k) => 'i:' + k),
  ];
  const counts = { all: bagKeys.length, arme: 0, consum: 0, materiale: 0, ilegale: 0 };
  bagKeys.forEach((k) => counts[catOf(k)]++);
  const shown = ivFilter === 'all' ? bagKeys : bagKeys.filter((k) => catOf(k) === ivFilter);
  const cells = Math.max(30, Math.ceil((shown.length + 1) / 5) * 5);
  let bag = '';
  for (let i = 0; i < cells; i++) {
    const o = objOf(shown[i]);
    bag += o ? `<div class="ivt" data-key="${o.key}">${tileInner(o)}</div>` : '<div class="ivt empty"></div>';
  }

  // pe jos
  const g = iv.ground || [];
  let gr = '';
  for (let i = 0; i < Math.max(9, Math.ceil(g.length / 3) * 3); i++) {
    const o = g[i] ? objOf('g:' + g[i].id) : null;
    gr += o ? `<div class="ivt" data-key="g:${o.id}">${tileInner(o)}</div>` : '<div class="ivt empty"></div>';
  }
  const players = (iv.players || []).map((p) => `<div class="ivpl" data-drop="player" data-id="${p.id}"><span class="pdot"></span><b>${esc(p.name)}</b><em>ID ${p.id}</em><span class="pgive">trage aici ca sa-i dai</span></div>`).join('')
    || '<p class="ivmuted">Niciun jucator langa tine. Ca sa dai ceva, stai la 3 metri de el.</p>';

  // bara rapida
  const hb = d.hotbar || {};
  let hot = '';
  for (let s = 1; s <= 5; s++) {
    const o = objOf(hb[String(s)]);
    hot += `<div class="ivt hot ${o ? '' : 'empty'} ${o && o.count === 0 ? 'out' : ''}" data-drop="hot" data-slot="${s}" ${o ? `data-key="h:${s}"` : ''}><span class="hn">${s}</span>${o ? tileInner(o, { one: true }) : ''}</div>`;
  }

  let third;
  if (iv.container) {
    const c = iv.container;
    const ck = [...(c.weapons || []).map((w, i) => 'c:w:' + (i + 1)), ...Object.keys(c.inv || {}).filter((k) => c.inv[k] > 0 && iv.items[k]).map((k) => 'c:i:' + k)];
    let cg = '';
    for (let i = 0; i < Math.max(12, Math.ceil((ck.length + 1) / 3) * 3); i++) { const o = objOf(ck[i]); cg += o ? `<div class="ivt" data-key="${o.key}">${tileInner(o)}</div>` : '<div class="ivt empty"></div>'; }
    const cpct = Math.min(1, (c.weight || 0) / (c.maxWeight || 1));
    third = `<div class="contbox" data-drop="cont">
      <div class="ivhead">${icon('box')}<div><h3>${c.kind === 'house' ? 'DULAP' : c.kind === 'glove' ? 'TORPEDOU' : 'PORTBAGAJ'}</h3><span>${c.kind === 'house' ? 'ramane in casa ta' : esc(c.model) + ' · ramane salvat in masina'}</span></div>
        <div class="gauge small"><svg viewBox="0 0 120 70"><path class="gtrack" d="M10 62a50 50 0 0 1 100 0"/><path class="gfill" d="M10 62a50 50 0 0 1 100 0" style="stroke-dasharray:${157 * cpct} 200"/></svg>
          <b>${kg(c.weight || 0)}<small>/${kg(c.maxWeight)}</small></b><span>KG</span></div></div>
      <div class="ggrid cgrid">${cg}</div>
      <p class="ivmuted">Trage din rucsac aici ca sa pui in masina, si invers ca sa iei.</p></div>`;
  }
  const cl = iv.clothes || [];
  const segs = 24, on = Math.round(segs * pct);
  const filters = [['all', 'Toate'], ['arme', 'Arme'], ['consum', 'Consumabile'], ['materiale', 'Materiale'], ['ilegale', 'Ilegale']];
  $('ivBody').innerHTML = `
    <section class="ivcol percol">
      <div class="ivhead">${icon('shield')}<div><h3>PERSONAJ</h3><span>Click pe o haina: o scoti sau o pui la loc</span></div></div>
      <div class="perstage">
        <div class="clcol">${cl.slice(0, 5).map(clothSlot).join('')}</div>
        <div class="pedspace">${iv.inVehicle ? '<p class="ivmuted">Esti intr-o masina: personajul se vede cand cobori.</p>' : '<i class="pedglow"></i>'}</div>
        <div class="clcol">${cl.slice(5).map(clothSlot).join('')}</div>
      </div>
      <div class="ivt armor" data-drop="armor"><i class="rbar" style="--rc:#3DA0F5"></i><div class="ivic">${icon('shield')}</div>
        <div class="arinfo"><b>Armura</b><div class="wab"><i style="width:${armor}%"></i></div><span>${armor}% · trage o vesta aici</span></div></div>
    </section>
    <section class="ivcol bagcol" data-drop="bag">
      <div class="ivhead">${icon('box')}<div><h3>RUCSAC</h3><span>${bagKeys.length} obiecte · ${(d.weapons || []).length}/${iv.maxWeapons} arme</span></div></div>
      <div class="ivfilters">${filters.map(([k, t]) => `<button class="${ivFilter === k ? 'on' : ''}" data-ivf="${k}">${t}<em>${counts[k]}</em></button>`).join('')}</div>
      <div class="baggrid">${bag}</div>
      <div class="ivweight ${over ? 'over' : ''}"><div class="segs">${Array.from({ length: segs }, (_, i) => `<i class="${i < on ? 'f' : ''}"></i>`).join('')}</div><b>${kg(weight)}<small> / ${kg(iv.maxWeight)} kg</small></b></div>
      <div class="ivhotwrap"><span class="ivsect">BARA RAPIDA · tastele 1-5</span><div class="hotbar">${hot}</div></div>
    </section>
    <section class="ivcol sidecol">
      <div class="ivhead">${icon('shield')}<div><h3>ARME</h3><span>Zona de arme · ${eq.length}/${iv.maxEquipped}</span></div></div>
      <div class="wzone">${wz}</div>
      ${third || `<div class="ivhead sub">${icon('pin')}<div><h3>PE JOS</h3><span>Obiecte langa tine (3 m)</span></div></div>
      <div class="ggrid" data-drop="ground">${gr}<div class="gdrop">Trage aici ca sa arunci</div></div>
      <span class="ivsect">JUCATORI LANGA TINE</span>
      <div class="ivplayers">${players}</div>`}
    </section>`;
  $('ivQty').value = ivQty;
  $('ivLocked').classList.toggle('show', !!iv.locked);
}

// ============================================================
//  tooltip, meniu click dreapta
// ============================================================
function showTip(el, x, y) {
  const tip = $('ivTip');
  if (!el || drag) { tip.classList.remove('show'); return; }
  if (el.dataset.tip === 'soon') {
    tip.innerHTML = '<b>Haine</b><p>Sloturile de haine vin in curand: cufere cu haine si tinute de staff.</p>';
  } else {
    const o = objOf(el.dataset.key);
    if (!o) { tip.classList.remove('show'); return; }
    let body = '';
    if (o.kind === 'weapon') {
      const ammoItem = Object.keys(iv.items).find((k) => iv.items[k].use === 'ammo' && iv.items[k].ammoType === o.def.ammoType);
      body = `<p>${RAR_TEXT[o.rar] || ''}</p><div class="tr"><span>Gloante</span><b>${o.w.ammo || 0} / ${o.def.ammo || 0}</b></div>
        <div class="tr"><span>Munitie</span><b>${ammoItem ? esc(iv.items[ammoItem].label) : '-'}</b></div><div class="tr"><span>Greutate</span><b>${kg(o.weight)} kg</b></div>
        ${o.t === 'w' ? `<div class="tr"><span>Stare</span><b>${o.equipped ? 'Echipata' : 'In rucsac'}</b></div>` : ''}`;
    } else {
      body = `<p>${esc(o.it.desc || '')}</p><div class="tr"><span>Bucati</span><b>${o.count}</b></div><div class="tr"><span>Greutate</span><b>${kg(o.it.weight || 0)} kg / buc.</b></div>`;
    }
    const hint = o.t === 'c' ? 'Trage in rucsac sau dublu-click ca s-o iei' : o.t === 'g' ? 'Trage in rucsac sau dublu-click ca s-o iei' : 'Dublu-click: foloseste · Click dreapta: optiuni';
    tip.innerHTML = `<span class="tkick" style="color:${RCOL[o.rar] || RCOL.Comun}">${esc(o.rar || '').toUpperCase()} · ${o.kind === 'weapon' ? 'ARMA' : 'ITEM'}</span><b>${esc(o.label)}</b>${body}<em>${hint}</em>`;
  }
  tip.classList.add('show');
  const r = tip.getBoundingClientRect();
  // tooltip-ul e in inventarul scalat (x2 pe 4K): pozitia de pe ecran se imparte la scala
  const sc = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s')) || 1;
  const fx = x + 18 + r.width > window.innerWidth - 12 ? x - r.width - 18 : x + 18;
  tip.style.left = Math.max(12, fx) / sc + 'px';
  tip.style.top = Math.max(12, Math.min(window.innerHeight - r.height - 12, y + 14)) / sc + 'px';
}

function ctxMenu(key, x, y) {
  const o = objOf(key);
  if (!o) return;
  const opts = [];
  if (o.t === 'c') opts.push(['ctake', 'Ia in rucsac']);
  else if (o.t === 'g') opts.push(['pick', 'Ia in rucsac']);
  else if (key[0] === 'h') opts.push(['use', 'Foloseste'], ['unhot', 'Scoate de pe bara']);
  else if (o.kind === 'weapon') {
    opts.push(['equip', o.equipped ? 'Pune in rucsac' : 'Echipeaza']);
    const ammoItem = Object.keys(iv.items).find((k) => iv.items[k].use === 'ammo' && iv.items[k].ammoType === o.def.ammoType);
    if (o.equipped && ammoItem && (iv.data.inv || {})[ammoItem]) opts.push(['ammo', 'Incarca gloante']);
    if (iv.container) opts.unshift(['cput', 'Pune in ' + (iv.container.kind === 'house' ? 'dulap' : iv.container.kind === 'glove' ? 'torpedou' : 'portbagaj')]);
    opts.push(['hot', 'Pune pe bara rapida'], ['drop', 'Arunca pe jos'], ['give', 'Da jucatorului de langa tine'], ['scrap', 'Topeste pentru bani']);
  } else {
    if (o.it.use !== 'tpticket') opts.push(['use', o.it.use === 'chest' ? 'Deschide cufarul' : o.it.use === 'box' ? 'Deschide cutia' : o.it.use === 'ammo' ? 'Incarca in arma' : 'Foloseste']);
    if (iv.container) opts.unshift(['cput', `Pune ${Math.min(ivQty, o.count)} buc. in ` + (iv.container.kind === 'house' ? 'dulap' : iv.container.kind === 'glove' ? 'torpedou' : 'portbagaj')]);
    opts.push(['hot', 'Pune pe bara rapida'], ['drop', `Arunca ${Math.min(ivQty, o.count)} buc.`], ['give', `Da ${Math.min(ivQty, o.count)} buc. jucatorului`]);
  }
  const m = $('ivCtx');
  m.innerHTML = `<span class="tkick">${esc(o.label)}</span>` + opts.map(([a, t]) => `<button data-ctx="${a}" data-ckey="${key}" class="${a === 'scrap' ? 'danger' : ''}">${t}</button>`).join('');
  m.classList.add('show');
  const r = m.getBoundingClientRect();
  const sc = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s')) || 1;
  m.style.left = Math.max(10, Math.min(window.innerWidth - r.width - 10, x)) / sc + 'px';
  m.style.top = Math.max(10, Math.min(window.innerHeight - r.height - 10, y)) / sc + 'px';
}

let lastDrag = 0;
// click simplu pe un obiect = meniul cu optiuni (Foloseste, Arunca, Da...); dublu-click il foloseste direct
document.addEventListener('click', (e) => {
  if (!iv || !$('inv').classList.contains('show') || e.button !== 0 || e.target.closest('[data-ctx]') || e.target.closest('#ivCtx')) return;
  const t = e.target.closest('#ivBody [data-key]');
  if (!t || t.classList.contains('dragging') || Date.now() - lastDrag < 250) return;
  $('ivTip').classList.remove('show');
  ctxMenu(t.dataset.key, e.clientX, e.clientY);
});
const hideCtx = () => $('ivCtx').classList.remove('show');

function firstFreeHot() {
  const hb = iv.data.hotbar || {};
  for (let s = 1; s <= 5; s++) if (!hb[String(s)]) return s;
  return 1;
}

function doAction(a, key) {
  const o = objOf(key);
  if (!o) return;
  const n = Math.max(1, Math.min(ivQty, o.count || 1));
  const kind = o.kind;
  const k = kind === 'item' ? o.id : String(o.id);
  switch (a) {
    case 'use': return o.kind === 'weapon' ? post('equipWeapon', { id: o.id }) : post('useItem', { id: o.id });
    case 'equip': return post('equipWeapon', { id: o.id });
    case 'ammo': { const ai = Object.keys(iv.items).find((x) => iv.items[x].use === 'ammo' && iv.items[x].ammoType === o.def.ammoType); return ai && post('useItem', { id: ai }); }
    case 'pick': return post('invPickup', { id: o.id });
    case 'ctake': return post('storageMove', { dir: 'take', kind: o.kind, key: o.kind === 'item' ? o.id : String(o.id), count: n });
    case 'cput': return post('storageMove', { dir: 'put', kind: o.kind, key: o.kind === 'item' ? o.id : String(o.id), count: n });
    case 'hot': return post('setHotbar', { slot: firstFreeHot(), key: o.t === 'w' ? 'w:' + o.id : 'i:' + o.id });
    case 'unhot': return post('setHotbar', { slot: Number(key.slice(2)), key: '' });
    case 'drop': return post('invDrop', { kind, key: k, count: n });
    case 'give': {
      const p = (iv.players || [])[0];
      if (!p) return flash('Niciun jucator langa tine.');
      return post('invGive', { kind, key: k, count: n, target: p.id });
    }
    case 'scrap': {
      if (!confirmArm(key)) return flash('Apasa din nou "Topeste" ca sa confirmi.');
      return post('scrapWeapon', { id: o.id });
    }
  }
}
let armed = null;
function confirmArm(key) { if (armed === key) { armed = null; return true; } armed = key; setTimeout(() => { if (armed === key) armed = null; }, 3000); return false; }
function flash(t) { const f = $('ivFlash'); f.textContent = t; f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); }

// ============================================================
//  drag & drop (cu mouse-ul, merge sigur in NUI)
// ============================================================
function dropOn(target, key) {
  const o = objOf(key);
  if (!o || !target) return;
  const zone = target.dataset.drop;
  const n = Math.max(1, Math.min(ivQty, o.count || 1));
  const src = key.slice(0, 1);
  if (src === 'h') { // de pe bara rapida
    if (zone === 'hot') { const from = key.slice(2), to = target.dataset.slot; if (from === to) return; const v = iv.data.hotbar[from]; post('setHotbar', { slot: Number(to), key: v }); return; }
    return post('setHotbar', { slot: Number(key.slice(2)), key: '' });
  }
  if (src === 'c') {
    if (zone === 'bag' || zone === 'wslot' || zone === 'hot') return post('storageMove', { dir: 'take', kind: o.kind, key: o.kind === 'item' ? o.id : String(o.id), count: n });
    return;
  }
  switch (zone) {
    case 'cont':
      return post('storageMove', { dir: 'put', kind: o.kind, key: o.kind === 'item' ? o.id : String(o.id), count: n });
    case 'wslot':
      if (o.kind !== 'weapon') return flash('Aici merg doar arme.');
      if (src === 'g') return flash('Ia arma intai in rucsac.');
      return post('equipSlot', { id: o.id, slot: Number(target.dataset.slot) });
    case 'bag':
      if (src === 'g') return post('invPickup', { id: o.id });
      if (src === 'w' && o.equipped) return post('equipWeapon', { id: o.id });
      return;
    case 'ground':
      if (src === 'g') return;
      return post('invDrop', { kind: o.kind, key: o.kind === 'item' ? o.id : String(o.id), count: n });
    case 'hot':
      if (src === 'g') return flash('Ia obiectul intai in rucsac.');
      return post('setHotbar', { slot: Number(target.dataset.slot), key: src === 'w' ? 'w:' + o.id : 'i:' + o.id });
    case 'armor':
      if (o.kind === 'item' && o.it.use === 'armor' && src === 'i') return post('useItem', { id: o.id });
      return flash('Aici merge doar o vesta antiglont.');
    case 'player':
      if (src === 'g') return flash('Ia obiectul intai in rucsac.');
      return post('invGive', { kind: o.kind, key: o.kind === 'item' ? o.id : String(o.id), count: n, target: Number(target.dataset.id) });
  }
}

function zoneAt(x, y) {
  const el = document.elementFromPoint(x, y);
  return el && el.closest('[data-drop]');
}

document.addEventListener('mousedown', (e) => {
  if (!iv || !$('inv').classList.contains('show')) return;
  if (!e.target.closest('#ivCtx')) hideCtx();
  if (e.button !== 0) return;
  const t = e.target.closest('#ivBody [data-key]');
  if (!t) return;
  drag = { key: t.dataset.key, el: t, x: e.clientX, y: e.clientY, moved: false };
});

document.addEventListener('mousemove', (e) => {
  if (!iv || !$('inv').classList.contains('show')) return;
  if (drag) {
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
      drag.moved = true;
      const g = drag.el.cloneNode(true);
      g.className = drag.el.className + ' ivghost';
      g.style.width = drag.el.offsetWidth + 'px'; g.style.height = drag.el.offsetHeight + 'px';
      // pe 4K inventarul e marit: bucata trasa se mareste la fel
      const gsc = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s')) || 1;
      g.style.transform = `rotate(-3deg) scale(${(1.05 * gsc).toFixed(3)})`;
      document.body.appendChild(g);
      drag.ghost = g;
      drag.el.classList.add('dragging');
      $('inv').classList.add('isdrag');
      $('ivTip').classList.remove('show');
    }
    if (drag.ghost) {
      drag.ghost.style.left = e.clientX - drag.ghost.offsetWidth / 2 + 'px';
      drag.ghost.style.top = e.clientY - drag.ghost.offsetHeight / 2 + 'px';
      document.querySelectorAll('.dropok').forEach((x) => x.classList.remove('dropok'));
      const z = zoneAt(e.clientX, e.clientY);
      if (z) z.classList.add('dropok');
    }
    return;
  }
  if ($('ivCtx').classList.contains('show')) return;
  showTip(e.target.closest('#ivBody [data-key], #ivBody [data-tip]'), e.clientX, e.clientY);
});

document.addEventListener('mouseup', (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.ghost) {
    lastDrag = Date.now();
    d.ghost.remove();
    d.el.classList.remove('dragging');
    $('inv').classList.remove('isdrag');
    document.querySelectorAll('.dropok').forEach((x) => x.classList.remove('dropok'));
    dropOn(zoneAt(e.clientX, e.clientY), d.key);
  }
});

document.addEventListener('dblclick', (e) => {
  const t = e.target.closest('#ivBody [data-key]');
  if (!t) return;
  hideCtx();
  const k = t.dataset.key;
  if (k[0] === 'c') { const o = objOf(k); return o && post('storageMove', { dir: 'take', kind: o.kind, key: o.kind === 'item' ? o.id : String(o.id), count: Math.max(1, Math.min(ivQty, o.count)) }); }
  doAction(k[0] === 'g' ? 'pick' : 'use', k);
});

document.addEventListener('contextmenu', (e) => {
  if (!iv || !$('inv').classList.contains('show')) return;
  e.preventDefault();
  $('ivTip').classList.remove('show');
  const t = e.target.closest('#ivBody [data-key]');
  if (t) ctxMenu(t.dataset.key, e.clientX, e.clientY); else hideCtx();
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ctx]');
  if (b) { doAction(b.dataset.ctx, b.dataset.ckey); if (b.dataset.ctx !== 'scrap' || !armed) hideCtx(); return; }
  const q = e.target.closest('[data-ivq]');
  if (q) { ivQty = Math.max(1, Math.min(999, ivQty + Number(q.dataset.ivq))); $('ivQty').value = ivQty; return; }
  if (e.target.closest('[data-ivclose]')) { closeInv(); post('close'); }
  const fb = e.target.closest('[data-ivf]'); if (fb && iv) { ivFilter = fb.dataset.ivf; renderInv(); return; }
  const cb = e.target.closest('[data-cloth]'); if (cb && iv && !cb.disabled) { cb.classList.add('busy'); post('clothToggle', { id: cb.dataset.cloth }); return; }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'ivQty') ivQty = Math.max(1, Math.min(999, Math.floor(Number(e.target.value) || 1)));
});

document.addEventListener('keydown', (e) => {
  if (!$('inv').classList.contains('show')) return;
  if (isTyping(e) && e.key !== 'Escape') return;
  // o fereastra deschisa peste inventar (placuta, suma): Esc o inchide doar pe ea
  if (document.querySelector('.modalwrap.show')) return;
  if (e.key === 'Escape' || e.key === 'i' || e.key === 'I' || e.key === 'Tab') { e.preventDefault(); closeInv(); post('close'); }
});

function closeInv() { $('inv').classList.remove('show'); document.body.classList.remove('invopen'); hideCtx(); $('ivTip').classList.remove('show'); iv = null; }

// ---------- bara rapida pe HUD cand apesi 1-5 ----------
function hotPress(p) {
  const saved = iv;
  iv = { data: p.data, items: p.items, weapons: p.weapons, ground: [] };
  let h = '';
  for (let s = 1; s <= 5; s++) {
    const o = objOf((p.hotbar || {})[String(s)]);
    h += `<div class="ivt hot ${o ? '' : 'empty'} ${s === p.slot ? 'press' : ''}"><span class="hn">${s}</span>${o ? tileInner(o, { one: true }) : ''}</div>`;
  }
  iv = saved;
  const el = $('hudHot');
  el.innerHTML = h;
  el.classList.add('show');
  clearTimeout(hotTimer);
  hotTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'inv': iv = d; ivQty = 1; $('ivName').textContent = (d.data && d.data.name) || ''; $('inv').classList.add('show'); document.body.classList.add('invopen'); renderInv(); break;
    case 'invUpdate': if (iv) { iv.data = d; renderInv(); } break;
    case 'invLive': if (iv) { const same = JSON.stringify(iv.ground) === JSON.stringify(d.ground) && JSON.stringify(iv.players) === JSON.stringify(d.players) && iv.armor === d.armor; Object.assign(iv, d); if (!same && !drag) renderInv(); } break;
    case 'hotPress': hotPress(d); break;
    case 'invCont': if (iv) { iv.container = d; renderInv(); } break;
    case 'invClothes': if (iv) { iv.clothes = d; renderInv(); } break;
    case 'close': closeInv(); break;
  }
});
