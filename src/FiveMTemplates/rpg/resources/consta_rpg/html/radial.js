// CONSTA RPG Fun 0.4.0 – meniul radial (Alt), bancomat, ferestre de suma / text
let rad = null, radHover = -1, radSub = null;
const RICON = {
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
  window: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>',
  bag: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.5 1 2.5h6c0-1 .4-1.9 1-2.5A6 6 0 0 0 12 3z"/>',
  card: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  car: '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>',
  park: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 17V8h3a2.5 2.5 0 0 1 0 5h-3"/>',
  door: '<path d="M6 3h10l2 2v16H6z"/><path d="M14 12h1"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  heart: '<path d="M12 21s-7-4.4-9.3-9A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 9.3 6C19 16.6 12 21 12 21z"/>',
  plate: '<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 12h3M11 12h2M15 12h3"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18M12 8S10 3 7.5 4.5 9 8 12 8zm0 0s2-5 4.5-3.5S15 8 12 8z"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
};
const ric = (k) => `<svg viewBox="0 0 24 24">${RICON[k] || RICON.grid}</svg>`;

function renderRadial() {
  const items = rad.items;
  const n = items.length;
  const R = 190, size = 520, c = size / 2;
  const seg = (Math.PI * 2) / n;
  let paths = '', labels = '';
  items.forEach((it, i) => {
    const a0 = -Math.PI / 2 + i * seg - seg / 2 + 0.02, a1 = a0 + seg - 0.04;
    const r0 = 92, r1 = 250;
    const p = (r, a) => `${c + r * Math.cos(a)} ${c + r * Math.sin(a)}`;
    const large = seg > Math.PI ? 1 : 0;
    paths += `<path class="rseg ${i === radHover ? 'on' : ''} ${it.soon ? 'soon' : ''}" d="M${p(r0, a0)} L${p(r1, a0)} A${r1} ${r1} 0 ${large} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)}Z"/>`;
    const am = a0 + (seg - 0.04) / 2;
    labels += `<div class="rlab ${i === radHover ? 'on' : ''} ${it.soon ? 'soon' : ''}" style="left:${c + R * 0.88 * Math.cos(am)}px;top:${c + R * 0.88 * Math.sin(am)}px">${ric(it.icon)}<b>${esc(it.label)}</b>${it.soon ? '<em>in curand</em>' : ''}${it.sub ? '<em>›</em>' : ''}</div>`;
  });
  const hov = items[radHover];
  $('radial').innerHTML = `<div class="rwheel" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}">${paths}</svg>${labels}
    <div class="rcenter"><span class="kicker">${esc(rad.sub || '')}</span><b>${esc(hov ? hov.label : rad.title)}</b><small>${hov ? (hov.sub ? 'click: deschide' : 'elibereaza Alt sau click') : 'misca mouse-ul'}</small></div></div>
    ${radSub ? `<div class="rsub"><div class="rsubh"><b>${esc(radSub.label)}</b><button data-rback>‹ Inapoi</button></div><div class="rsubg">${radSub.sub.map((s) => `<button data-rpick="${esc(s.id)}">${ric(s.icon)}${esc(s.label)}</button>`).join('')}</div></div>` : ''}`;
}

function radialAngle(e) {
  const w = document.querySelector('.rwheel');
  if (!w || radSub) return;
  const r = w.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  const dist = Math.hypot(dx, dy);
  let idx = -1;
  if (dist > 60) {
    const n = rad.items.length;
    let a = Math.atan2(dy, dx) + Math.PI / 2 + Math.PI / n;
    a = (a + Math.PI * 4) % (Math.PI * 2);
    idx = Math.floor(a / ((Math.PI * 2) / n)) % n;
  }
  if (idx !== radHover) { radHover = idx; renderRadial(); }
}

function radPick(i) {
  const it = rad && rad.items[i];
  if (!it) { closeRadialUI(); post('radialClose'); return; }
  if (it.soon) { closeRadialUI(); post('radialPick', { id: it.id }); return; }
  if (it.sub) { radSub = it; renderRadial(); return; }
  closeRadialUI(); post('radialPick', { id: it.id });
}
function closeRadialUI() { $('radial').classList.remove('show'); rad = null; radSub = null; radHover = -1; }

// ---------------- bancomat ----------------
let atm = null;
function renderAtm() {
  $('atmBox').innerHTML = `<div class="atmcard"><span class="kicker">FLEECA BANK</span><h2>Salut, ${esc(atm.name || '')}</h2>
    <div class="atmbal"><div><span>IN BANCA</span><b>${fmt(atm.bank)}$</b></div><div><span>LA TINE</span><b class="gold">${fmt(atm.cash)}$</b></div></div>
    <input id="atmAmt" type="number" min="1" placeholder="Suma" value="${atm.amt || ''}">
    <div class="atmq">${[500, 1000, 5000, 10000, 50000].map((v) => `<button data-atmq="${v}">${fmt(v)}</button>`).join('')}<button data-atmq="all">Tot</button></div>
    <div class="atmbtn"><button class="btn primary" data-atm="deposit">Depune</button><button class="btn primary" data-atm="withdraw">Retrage</button></div>
    <p class="atmmsg" id="atmMsg">${esc(atm.msg || 'Banii din banca sunt in siguranta. Telefonul (in curand) va face si transferuri.')}</p>
    <button class="ghost" data-modalclose>Inchide · ESC</button></div>`;
}

// ---------------- casa (la usa) ----------------
let house = null, sellArmed = false;
function renderHouse() {
  const h = house;
  const can = h.money + h.bank >= h.price;
  $('houseBox').innerHTML = `<div class="atmcard housecard"><span class="kicker">${h.owned ? 'CASA TA' : 'DE VANZARE'} · ${esc(h.kind || '')}</span><h2>${esc(h.name)}</h2>
    <p class="atmmsg">${esc(h.area)}</p>
    <div class="atmbal"><div><span>${h.owned ? 'VALOARE' : 'PRET'}</span><b class="gold">${fmt(h.price)}$</b></div><div><span>DULAP</span><b>${h.storage} kg</b></div></div>
    ${h.owned ? `<div class="atmbtn"><button class="btn primary" data-hact="enter">Intra in casa</button></div>
        <p class="atmmsg">${h.spawn ? 'Apari aici cand intri pe server (o poti alege la spawn).' : 'Din pat (inauntru) o setezi ca loc de spawn.'}</p>
        <button class="ghost" data-hact="sell">${sellArmed ? 'Sigur? Primesti ' + fmt(h.sell) + '$ · apasa iar' : 'Vinde casa (' + fmt(h.sell) + '$)'}</button>`
      : `<div class="atmbtn"><button class="btn primary" data-hact="buy" ${can ? '' : 'disabled'}>${can ? 'Cumpara cu ' + fmt(h.price) + '$' : 'Nu ai destui bani'}</button></div>
        <p class="atmmsg">Ai ${fmt(h.money)}$ la tine si ${fmt(h.bank)}$ in banca. Se plateste din cash, apoi din banca.</p>`}
    ${h.owners && h.owners.length && !h.owned ? `<span class="kicker" style="margin-top:4px">SUNA LA USA</span><div class="atmq">${h.owners.map((o) => `<button data-hring="${o.id}">${esc(o.name)}</button>`).join('')}</div>` : ''}
    ${h.owned && h.owners && h.owners.filter((o) => o.name !== (data && data.name)).length ? `<span class="kicker">VECINI ONLINE</span><div class="atmq">${h.owners.filter((o) => o.name !== (data && data.name)).map((o) => `<button data-hring="${o.id}">Suna la ${esc(o.name)}</button>`).join('')}</div>` : ''}
    <button class="ghost" data-modalclose>Inchide · ESC</button></div>`;
}

// ---------------- fereastra de suma / text ----------------
let prompt = null;
function renderPrompt() {
  const p = prompt;
  const isPlate = p.kind === 'plate';
  $('promptBox').innerHTML = `<div class="atmcard"><span class="kicker">${isPlate ? 'PLACUTA DE INMATRICULARE' : 'BANI'}</span><h2>${esc(p.title)}</h2>
    ${isPlate ? `<div class="plate"><span class="pstate">San Andreas</span><input id="prIn" maxlength="8" value="${esc(p.value || '')}" placeholder="CONSTA"></div><p class="atmmsg">Maxim 8 caractere: litere, cifre si spatiu. Placuta se salveaza pe masina ${esc(p.model || '')}.</p>`
      : `<input id="prIn" type="number" min="1" max="${p.max}" placeholder="Suma"><div class="atmq">${[100, 500, 1000, 5000].map((v) => `<button data-prq="${v}">${fmt(v)}</button>`).join('')}</div><p class="atmmsg">Ai la tine ${fmt(p.max)}$.</p>`}
    <div class="atmbtn"><button class="btn primary" data-prok>${isPlate ? 'Pune placuta' : 'Da banii'}</button><button class="ghost" data-modalclose>Renunta</button></div></div>`;
  setTimeout(() => { const i = $('prIn'); if (i) i.focus(); }, 30);
}

function closeModals(send) {
  $('atmBox').classList.remove('show'); $('promptBox').classList.remove('show'); $('houseBox').classList.remove('show'); atm = null; prompt = null; house = null; sellArmed = false;
  if (send) post('modalClose');
}

document.addEventListener('mousemove', (e) => { if (rad) radialAngle(e); });
document.addEventListener('click', (e) => {
  if (rad) {
    const pk = e.target.closest('[data-rpick]');
    if (pk) { const id = pk.dataset.rpick; closeRadialUI(); post('radialPick', { id }); return; }
    if (e.target.closest('[data-rback]')) { radSub = null; renderRadial(); return; }
    if (!radSub) radPick(radHover);
    return;
  }
  if (e.target.closest('[data-modalclose]')) return closeModals(true);
  const ha = e.target.closest('[data-hact]');
  if (ha && house && !ha.disabled) {
    if (ha.dataset.hact === 'sell' && !sellArmed) { sellArmed = true; return renderHouse(); }
    const id = house.id; closeModals(false); return post('houseAct', { act: ha.dataset.hact, id });
  }
  const hr = e.target.closest('[data-hring]');
  if (hr && house) { const id = house.id; closeModals(false); return post('houseAct', { act: 'ring', id, owner: Number(hr.dataset.hring) }); }
  const q = e.target.closest('[data-atmq]');
  if (q && atm) { const v = q.dataset.atmq; $('atmAmt').value = v === 'all' ? Math.max(atm.cash, atm.bank) : v; return; }
  const b = e.target.closest('[data-atm]');
  if (b && atm) { const amt = Math.floor(Number($('atmAmt').value) || 0); if (amt < 1) return; atm.amt = ''; post('bank', { action: b.dataset.atm, amount: amt }); return; }
  const pq = e.target.closest('[data-prq]');
  if (pq) { $('prIn').value = pq.dataset.prq; return; }
  if (e.target.closest('[data-prok]') && prompt) submitPrompt();
});
function submitPrompt() {
  const v = $('prIn').value;
  if (prompt.kind === 'plate') {
    const t = v.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 8);
    if (!t.trim()) return;
    post('plateSet', { text: t });
  } else {
    const a = Math.floor(Number(v) || 0); if (a < 1) return;
    post('giveMoney', { target: prompt.target, amount: a });
  }
  closeModals(true);
}
document.addEventListener('input', (e) => { if (e.target.id === 'prIn' && prompt && prompt.kind === 'plate') { const p = e.target.selectionStart; e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, ''); e.target.setSelectionRange(p, p); } });
document.addEventListener('keyup', (e) => {
  if (rad && e.key === 'Alt') { e.preventDefault(); if (!radSub) radPick(radHover); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Alt') e.preventDefault();
  if (rad && e.key === 'Escape') { closeRadialUI(); post('radialClose'); }
  if ((atm || prompt || house) && e.key === 'Escape') closeModals(true);
  if (prompt && e.key === 'Enter') submitPrompt();
});

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'radial': rad = d; radHover = -1; radSub = null; $('radial').classList.add('show'); renderRadial(); break;
    case 'atm': atm = d; $('atmBox').classList.add('show'); renderAtm(); break;
    case 'atmData': if (atm) { atm.cash = d.cash; atm.bank = d.bank; atm.amt = $('atmAmt').value; renderAtm(); } break;
    case 'atmDone': if (atm) { atm.msg = (d.action === 'deposit' ? 'Ai depus ' : 'Ai retras ') + fmt(d.amount) + '$.'; renderAtm(); } break;
    case 'houseCard': house = d; sellArmed = false; $('houseBox').classList.add('show'); renderHouse(); break;
    case 'doorbell': {
      const el = $('doorbell');
      if (!d) { el.classList.remove('show'); break; }
      el.innerHTML = `<span class="kicker gold">SONERIE</span><b>${esc(d.name)} suna la usa</b><div><kbd>Y</kbd> deschide <kbd>N</kbd> nu</div>`;
      el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), d.seconds * 1000);
      break;
    }
    case 'prompt': prompt = d; $('promptBox').classList.add('show'); renderPrompt(); break;
    case 'close': closeRadialUI(); closeModals(false); break;
  }
});
