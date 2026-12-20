// CONSTA RPG Fun 0.9.0 – Alt: contur + cursor + click pe ce vrei; Y: meniul tau
let ixOn = false, ixMenu = null, ixTargets = [], selfM = null, selfEm = false;
const IXC = { vehicle: '#FFFFFF', invehicle: '#3DD6F5', player: '#5EE38E', npc: '#FFC24B', atm: '#FFA03C' };
const ric2 = (k) => (typeof ric === 'function' ? ric(k) : '');

function renderIx() {
  const el = $('ix');
  const W = window.innerWidth, H = window.innerHeight;
  const pins = ixTargets.map((t) => {
    const mine = t.sub === 'Masina ta' || t.sub === 'Masina ta (esti in ea)';
    const col = mine ? '#3DD6F5' : (IXC[t.kind] || '#fff');
    const open = ixMenu && String(ixMenu.id) === String(t.id);
    return `<button class="ixpin ${open ? 'open' : ''}" data-ix="${t.id}" style="left:${t.x * W}px;top:${t.y * H}px;--c:${col}"><i></i><span><b>${esc(t.label)}</b><em>${esc(t.sub)}</em></span></button>`;
  }).join('');
  let menu = '';
  if (ixMenu) {
    const t = ixTargets.find((x) => String(x.id) === String(ixMenu.id));
    const x = t ? t.x * W : ixMenu.x, y = t ? t.y * H : ixMenu.y;
    ixMenu.x = x; ixMenu.y = y;
    const left = x + 300 > W ? x - 290 : x + 26;
    menu = `<div class="ixmenu" style="left:${left}px;top:${Math.min(H - 60 - ixMenu.items.length * 52, Math.max(20, y - 30))}px">
      <div class="ixh"><b>${esc(ixMenu.title)}</b><span>${esc(ixMenu.sub || '')}</span></div>
      ${ixMenu.items.map((it) => `<button class="ixit" data-ixa="${esc(it.id)}">${ric2(it.icon)}<span>${esc(it.label)}</span></button>`).join('')}</div>`;
  }
  const empty = !ixTargets.length ? '<div class="ixempty"><b>Nimic de folosit in jur</b><span>Apropie-te de o masina, un om sau un bancomat · <kbd>Y</kbd> meniul tau</span></div>' : '';
  el.innerHTML = pins + menu + empty + (ixMenu ? '<div class="ixhint">Alege o actiune · <kbd>Esc</kbd> inchide</div>' : '<div class="ixhint"><kbd>Alt</kbd> tine apasat · click oriunde pe masina sau om · meniul ramane deschis</div>');
}

function renderSelf() {
  const d = selfM;
  const tiles = [['emotes', 'Animatii rapide', 'smile', ''], ...(d.rpemotes ? [['emotemenu', 'Animatii, mers, expresii', 'grid', 'F1']] : []), ['handsup', 'Mainile sus', 'smile', ''], ['kneel', 'In genunchi', 'smile', ''], ['sit', 'Stai jos', 'smile', ''], ...(d.rpemotes ? [['point', 'Arata cu degetul', 'smile', 'B'], ['crouch', 'Ghemuit', 'smile', 'Ctrl']] : []), ['ragdoll', 'Cazi jos', 'smile', ''], ['hud', 'Ascunde HUD', 'eye', '']];
  $('selfMenu').innerHTML = `<div class="selfwin">
    <div class="selfh"><div><span class="kicker">MENIUL TAU · Y</span><h2>${esc(d.name)}</h2></div><button class="ghost" data-selfx>Inchide · ESC</button></div>
    ${selfEm ? `<div class="selfem"><button class="ghost" data-selfback>‹ Inapoi</button><div class="emgrid">${d.emotes.map((e) => `<button data-selfa="${esc(e.id)}">${ric2(e.icon)}<span>${esc(e.label)}</span></button>`).join('')}</div></div>`
      : `<div class="selftiles">${tiles.map(([k, n, ic, key]) => `<button data-selft="${k}">${ric2(ic)}<b>${n}</b>${key ? `<kbd>${key}</kbd>` : ''}</button>`).join('')}</div>`}
  </div>`;
}

// tintele se redeseneaza de 12 ori pe secunda: un "click" se pierde daca elementul e inlocuit intre apasare si eliberare,
// asa ca reactionam la apasare (pointerdown)
document.addEventListener('pointerdown', (e) => {
  if (!ixOn || e.button !== 0) return;
  {
    const a = e.target.closest('[data-ixa]');
    if (a) { const id = a.dataset.ixa; ixOn = false; ixMenu = null; $('ix').classList.remove('show'); post('radialPick', { id }); return; }
    const p = e.target.closest('[data-ix]');
    if (p) { const id = p.dataset.ix; postJson('ixPick', { id }).then((m) => { if (m && m.items) { ixMenu = { ...m, id }; renderIx(); } }); return; }
    if (!e.target.closest('.ixmenu,.ixhint')) {
      // click oriunde pe masina / om: cautam ce e sub cursor
      const cx = e.clientX, cy = e.clientY;
      postJson('ixWorld', { x: cx / window.innerWidth, y: cy / window.innerHeight }).then((m) => {
        if (m && m.items) { ixMenu = { ...m, x: cx, y: cy }; renderIx(); }
      });
    }
  }
});
document.addEventListener('click', (e) => {
  if (selfM) {
    if (e.target.closest('[data-selfx]')) { closeSelf(); post('radialClose'); return; }
    if (e.target.closest('[data-selfback]')) { selfEm = false; return renderSelf(); }
    const t = e.target.closest('[data-selft]');
    if (t) { if (t.dataset.selft === 'emotes') { selfEm = true; return renderSelf(); } const id = t.dataset.selft; closeSelf(); post('radialPick', { id }); return; }
    const a = e.target.closest('[data-selfa]');
    if (a) { const id = a.dataset.selfa; closeSelf(); post('radialPick', { id }); }
  }
});
function closeSelf() { selfM = null; selfEm = false; $('selfMenu').classList.remove('show'); }
document.addEventListener('keyup', (e) => { if (ixOn && e.key === 'Alt') { e.preventDefault(); if (ixMenu) return; /* meniul ramane pana alegi ceva sau Esc */ ixOn = false; ixMenu = null; $('ix').classList.remove('show'); post('ixClose'); } });
document.addEventListener('keydown', (e) => {
  if (ixOn && e.key === 'Escape') { ixOn = false; ixMenu = null; $('ix').classList.remove('show'); post('ixClose'); }
  if (selfM && (e.key === 'Escape' || (e.key.toLowerCase() === 'y' && !isTyping(e)))) { closeSelf(); post('radialClose'); }
});
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'ix': if (d) { ixOn = true; ixMenu = null; ixTargets = []; $('ix').classList.add('show'); renderIx(); } else { ixOn = false; ixMenu = null; $('ix').classList.remove('show'); } break;
    case 'ixTargets': if (ixOn) { ixTargets = d || []; renderIx(); } break;
    case 'selfMenu': selfM = d; selfEm = false; $('selfMenu').classList.add('show'); renderSelf(); break;
    case 'close': ixOn = false; ixMenu = null; $('ix').classList.remove('show'); closeSelf(); break;
  }
});
