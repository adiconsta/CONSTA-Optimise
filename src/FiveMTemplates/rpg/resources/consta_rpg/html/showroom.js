// CONSTA RPG Fun 0.25.0 – showroom (masinile din mod-uri) + garajul in acelasi stil. Masina 3D e in joc, in spatele paginii.
let sw = null, swCat = 'all', swBrand = 'all', swQ = '', swSel = null, swColor = null, swPriceEdit = '';
const sesc2 = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const smoney = (n) => Math.floor(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '$';
const SW_IC = {
  car: '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  card: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
  seat: '<path d="M7 4v9h10M7 13l-1 7M17 13l1 7M7 4h4"/>',
};
const swi = (k) => `<svg viewBox="0 0 24 24">${SW_IC[k] || ''}</svg>`;

function swList() {
  if (!sw) return [];
  const q = swQ.toLowerCase();
  return sw.list.filter((c) => (swCat === 'all' || String(c.cls) === swCat) && (swBrand === 'all' || c.brand === swBrand)
    && (!q || c.name.toLowerCase().includes(q) || c.model.includes(q) || (c.brand || '').toLowerCase().includes(q)));
}

function swBar(label, val, pct) { return `<div class="swst"><div><span>${label}</span><b>${val}</b></div><i><em style="width:${Math.max(3, pct)}%"></em></i></div>`; }

function swRender(keepSearch) {
  const r = uroot('csShowroom');
  if (!sw) { r.className = ''; r.innerHTML = ''; document.body.classList.remove('sropen'); return; }
  document.body.classList.add('sropen');
  const shop = sw.mode !== 'garage';
  const cats = {}; const brands = {};
  sw.list.forEach((c) => { cats[c.cls] = cats[c.cls] || { n: 0, name: c.clsName }; cats[c.cls].n++; if (shop) brands[c.brand] = (brands[c.brand] || 0) + 1; });
  if (swCat !== 'all' && !cats[swCat]) swCat = 'all';
  if (swBrand !== 'all' && !brands[swBrand]) swBrand = 'all';
  const list = swList();
  if (!swSel || !sw.list.find((c) => c.model === swSel)) swSel = list[0] ? list[0].model : null;
  const c = sw.list.find((x) => x.model === swSel);
  const paints = sw.paints || [];
  const canCash = c && c.price > 0 && sw.money >= c.price, canCard = c && c.price > 0 && sw.bank >= c.price;
  const right = !c ? `<div class="swempty">${shop ? 'Nu sunt masini de vanzare. Adauga mod-uri cu masini din aplicatie (Server FiveM › Mod-uri), apoi reporneste serverul.' : 'Nu ai masini inca. Intra in Showroom si cumpara una.'}</div>` : `
    <span class="kicker">${sesc2(shop ? c.brand : 'GARAJUL TAU')} · ${sesc2(c.clsName).toUpperCase()}</span>
    <h2>${sesc2(c.name)}</h2>
    <div class="swstats">${swBar('Viteza maxima', c.stats.speed + ' km/h', c.stats.speedPct)}${swBar('Acceleratie', c.stats.accel, c.stats.accel)}${swBar('Franare', c.stats.brake, c.stats.brake)}${swBar('Aderenta', c.stats.grip, c.stats.grip)}
      <div class="swseats">${swi('seat')} ${c.stats.seats || 2} locuri</div></div>
    ${shop ? `
      ${paints.length && !c.owned ? `<div class="swpaint"><span>Culoarea</span><div>${paints.map((p) => `<button title="${sesc2(p[1])}" style="--pc:${p[2]}" class="${swColor === p[0] ? 'on' : ''}" data-swc="${p[0]}"></button>`).join('')}</div></div>` : ''}
      <div class="swprice"><span>PRET</span><b>${c.price > 0 ? smoney(c.price) : 'Fara pret'}</b></div>
      ${c.owned ? '<div class="swowned">Ai deja masina asta · o scoti din Garajul meu</div>' : `
        <button class="swbuy swcash" data-swbuy="cash" ${canCash ? '' : 'disabled'}><i>${swi('cash')}</i><span><b>Plateste cash</b><small>${canCash ? 'Ai ' + smoney(sw.money) : 'Nu ai destui bani cash'}</small></span></button>
        <button class="swbuy swcardb" data-swbuy="card" ${canCard ? '' : 'disabled'}><i>${swi('card')}</i><span><b>Plateste cu cardul</b><small>${canCard ? 'In banca: ' + smoney(sw.bank) : 'Nu ai destui bani in banca'}</small></span></button>`}
      ${sw.admin ? `<div class="swadmin"><span>ADMIN · pretul masinii (0 = nu se vinde)</span><div><input id="swPrice" type="number" min="0" value="${sesc2(swPriceEdit !== '' ? swPriceEdit : (c.price ?? ''))}"><button class="sghost" data-swprice>Salveaza</button></div><small>model: ${sesc2(c.model)}</small></div>` : ''}`
    : `<div class="swplate">${sesc2(c.plate || 'CONSTA')}</div>
      <button class="swbuy swcash" data-swspawn><i>${swi('key')}</i><span><b>${c.out ? 'Scoate din nou langa mine' : 'Scoate langa mine'}</b><small>Apare la locul de parcare</small></span></button>
      <p class="swnote">Tuning: scoate masina, urca la volan si apasa ${sesc2(typeof bindLabel === 'function' && bindLabel('ck_garage') || 'K')}.</p>`}`;
  r.className = 'show';
  r.innerHTML = `<div class="swin">
    <header class="swtop">
      <div class="swmode"><button class="${shop ? 'on' : ''}" data-swmode="shop">Showroom</button><button class="${shop ? '' : 'on'}" data-swmode="garage">Garajul meu</button></div>
      <div class="swmoney"><span>${swi('cash')} ${smoney(sw.money)}</span><span>${swi('card')} ${smoney(sw.bank)}</span><button data-swclose title="Iesi (Esc)">${swi('x')}</button></div>
    </header>
    <aside class="swl">
      <input id="swQ" class="swq" placeholder="Cauta o masina…" value="${sesc2(swQ)}" spellcheck="false">
      <div class="swcats"><button class="${swCat === 'all' ? 'on' : ''}" data-swcat="all">Toate <em>${sw.list.length}</em></button>${Object.entries(cats).sort((a, b) => a[0] - b[0]).map(([k, v]) => `<button class="${swCat === k ? 'on' : ''}" data-swcat="${k}">${sesc2(v.name)} <em>${v.n}</em></button>`).join('')}</div>
      ${shop && Object.keys(brands).length > 1 ? `<div class="swbrands"><button class="${swBrand === 'all' ? 'on' : ''}" data-swbrand="all">Toate marcile</button>${Object.keys(brands).sort().map((b) => `<button class="${swBrand === b ? 'on' : ''}" data-swbrand="${sesc2(b)}">${sesc2(b)}</button>`).join('')}</div>` : ''}
      <div class="swlist">${list.map((x, i) => `<button class="swcar ${x.model === swSel ? 'sel' : ''}" data-swcar="${sesc2(x.model)}" style="--d:${Math.min(i, 14) * 25}ms">
          <i>${swi('car')}</i><span><b>${sesc2(x.name)}</b><small>${sesc2(shop ? x.brand : x.clsName)}${shop ? ' · ' + sesc2(x.clsName) : ''}</small></span>
          <em class="${x.owned && shop ? 'own' : ''}">${shop ? (x.owned ? 'AI DEJA' : x.price > 0 ? smoney(x.price) : 'Fara pret') : (x.out ? 'SCOASA' : x.stats.speed + ' km/h')}</em></button>`).join('') || '<p class="swnone">Nimic gasit.</p>'}</div>
    </aside>
    <section class="swr">${right}</section>
    <div class="swhint">Trage cu mouse-ul ca s-o invarti · Rotita = zoom · <kbd>Esc</kbd> iesi</div>
  </div>`;
  if (keepSearch) { const i = document.getElementById('swQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}

function swPick(model) {
  swSel = model; swColor = null; swPriceEdit = '';
  post('srPreview', { model });
  swRender();
}

// ---------------- rotire si zoom (pe fundal, in afara panourilor) ----------------
let swDrag = null, swLastSend = 0;
document.addEventListener('mousedown', (e) => {
  if (!sw || e.button !== 0 || e.target.closest('.swl,.swr,.swtop')) return;
  swDrag = { x: e.clientX }; post('srDrag', { on: true });
});
document.addEventListener('mousemove', (e) => {
  if (!swDrag) return;
  const now = Date.now();
  if (now - swLastSend < 30) return;
  swLastSend = now;
  const dx = e.clientX - swDrag.x; swDrag.x = e.clientX;
  post('srDrag', { on: true, dx });
});
document.addEventListener('mouseup', () => { if (swDrag) { swDrag = null; post('srDrag', { on: false }); } });
document.addEventListener('wheel', (e) => { if (!sw || e.target.closest('.swl,.swr')) return; post('srZoom', { dz: Math.sign(e.deltaY) }); }, { passive: true });

document.addEventListener('click', (e) => {
  if (!sw) return;
  const t = (q) => e.target.closest(q);
  if (t('[data-swclose]')) { sw = null; swRender(); return post('srClose'); }
  const m = t('[data-swmode]'); if (m) { if ((m.dataset.swmode === 'garage') !== (sw.mode === 'garage')) { swCat = 'all'; swBrand = 'all'; swQ = ''; swSel = null; post('srMode', { mode: m.dataset.swmode }); } return; }
  const cat = t('[data-swcat]'); if (cat) { swCat = cat.dataset.swcat; const l = swList(); if (l[0] && !l.find((x) => x.model === swSel)) return swPick(l[0].model); return swRender(); }
  const br = t('[data-swbrand]'); if (br) { swBrand = br.dataset.swbrand; const l = swList(); if (l[0] && !l.find((x) => x.model === swSel)) return swPick(l[0].model); return swRender(); }
  const car = t('[data-swcar]'); if (car) return swPick(car.dataset.swcar);
  const pc = t('[data-swc]'); if (pc) { swColor = Number(pc.dataset.swc); post('srPreview', { model: swSel, color: swColor }); return swRender(); }
  const b = t('[data-swbuy]'); if (b && !b.disabled) { b.disabled = true; return post('srBuy', { model: swSel, method: b.dataset.swbuy, color: swColor }); }
  if (t('[data-swprice]')) { const v = Number(document.getElementById('swPrice').value); if (v >= 0) { const c = sw.list.find((x) => x.model === swSel); if (c) c.price = v; swPriceEdit = ''; post('srPrice', { model: swSel, price: v }); swRender(); } return; }
  if (t('[data-swspawn]')) { const m2 = swSel; sw = null; swRender(); return post('srSpawn', { model: m2 }); }
});
document.addEventListener('input', (e) => {
  if (!sw) return;
  if (e.target.id === 'swQ') { swQ = e.target.value; swRender(true); }
  if (e.target.id === 'swPrice') swPriceEdit = e.target.value;
});
document.addEventListener('keydown', (e) => {
  if (!sw) return;
  if (e.key === 'Escape') { e.stopPropagation(); sw = null; swRender(); return post('srClose'); }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.tagName !== 'INPUT') {
    const l = swList(); const i = l.findIndex((x) => x.model === swSel);
    const n = l[Math.max(0, Math.min(l.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (n) { swPick(n.model); const el = document.querySelector('.swcar.sel'); if (el) el.scrollIntoView({ block: 'nearest' }); }
  }
});
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  if (type === 'showroom') { sw = d; if (!d) { swDrag = null; } swRender(); }
  else if (type === 'srUpdate' && sw) { sw.money = d.money; sw.bank = d.bank; const c = sw.list.find((x) => x.model === d.owned); if (c) c.owned = true; swRender(); }
  else if (type === 'close' && sw) { sw = null; swRender(); }
});
