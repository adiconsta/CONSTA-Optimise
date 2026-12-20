// CONSTA RPG Fun 0.10.0 – minijocul de sperclu + amanetul
let sk = null, skRaf = null;
function skStart(d) {
  sk = { round: 0, rounds: d.rounds || 3, speed: d.speed || 1, angle: 0, zone: 0, size: 46, hits: 0 };
  skNewZone();
  $('skill').classList.add('show');
  const loop = () => { if (!sk) return; sk.angle = (sk.angle + 2.6 * sk.speed * (1 + sk.round * 0.25)) % 360; skDraw(); skRaf = requestAnimationFrame(loop); };
  skRaf = requestAnimationFrame(loop);
}
function skNewZone() { sk.zone = 60 + Math.random() * 240; sk.size = Math.max(26, 50 - sk.round * 8); }
function skDraw() {
  const r = 70, c = 90, a0 = (sk.zone - 90) * Math.PI / 180, a1 = (sk.zone + sk.size - 90) * Math.PI / 180;
  const p = (a) => `${c + r * Math.cos(a)} ${c + r * Math.sin(a)}`;
  const na = (sk.angle - 90) * Math.PI / 180;
  $('skill').innerHTML = `<div class="skwin"><svg viewBox="0 0 180 180"><circle cx="90" cy="90" r="70" class="sktrk"/><path class="skzone" d="M${p(a0)} A70 70 0 0 1 ${p(a1)}"/>
    <line x1="90" y1="90" x2="${c + 80 * Math.cos(na)}" y2="${c + 80 * Math.sin(na)}" class="skneedle"/><circle cx="90" cy="90" r="6" fill="#fff"/></svg>
    <b>Apasa SPACE sau E cand acul e pe zona verde</b><span>${sk.hits} / ${sk.rounds}</span></div>`;
}
function skEnd(ok) { cancelAnimationFrame(skRaf); sk = null; $('skill').classList.remove('show'); post('skillResult', { ok }); }
document.addEventListener('keydown', (e) => {
  if (!sk) return;
  if (e.key === ' ' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
    const inZone = sk.angle >= sk.zone && sk.angle <= sk.zone + sk.size;
    if (!inZone) return skEnd(false);
    sk.hits++; sk.round++;
    if (sk.hits >= sk.rounds) return skEnd(true);
    skNewZone();
  }
  if (e.key === 'Escape') skEnd(false);
});

let pawnD = null, pawnQ = {};
function renderPawn() {
  const d = pawnD;
  $('pawnWin').innerHTML = `<div class="mhead"><div><span class="kicker">${d.mode === 'buy' ? 'PIATA NEAGRA' : 'AMANET · OBIECTE FURATE'}</span><h1>${esc(d.name)}</h1></div><button class="ghost" data-close>Inchide · ESC</button></div>
    <p class="muted" style="margin:0">${d.mode === 'buy' ? 'Plateste cash. Nimeni nu trebuie sa afle de unde le ai.' : 'Preturile se schimba din ora in ora. Nu intreba de unde le ai.'}</p>
    <div class="pawnlist">${d.list.map((it) => d.mode === 'buy'
      ? `<div class="pawnrow"><span class="pic">${icon(it.icon)}</span><div><b>${esc(it.label)}</b><span>Ai ${it.have}</span></div><em class="gold">${fmt(it.price)}$</em><button class="btn primary" data-deal="${it.id}" data-n="1">Cumpara 1</button><button class="btn ghost" data-deal="${it.id}" data-n="5">Cumpara 5</button></div>`
      : `<div class="pawnrow ${it.have ? '' : 'none'}"><span class="pic">${icon(it.icon)}</span><div><b>${esc(it.label)}</b><span>Ai ${it.have}</span></div>
      <em class="gold">${fmt(it.price)}$</em><button class="btn primary" data-pawn="${it.id}" data-n="1" ${it.have ? '' : 'disabled'}>Vinde 1</button><button class="btn ghost" data-pawn="${it.id}" data-n="${it.have}" ${it.have > 1 ? '' : 'disabled'}>Vinde tot (${it.have})</button></div>`).join('')}</div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pawn]');
  if (b && pawnD && !b.disabled) post('pawnSell', { id: b.dataset.pawn, count: Number(b.dataset.n) });
  const db = e.target.closest('[data-deal]');
  if (db && pawnD) post('dealerBuy', { id: db.dataset.deal, count: Number(db.dataset.n) });
  if (e.target.closest('#pawn [data-close]')) { $('pawn').classList.remove('show'); pawnD = null; post('close'); }
});
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  if (type === 'skill') skStart(d || {});
  if (type === 'pawn') { pawnD = d; $('pawn').classList.add('show'); renderPawn(); }
  if (type === 'close') { $('pawn').classList.remove('show'); pawnD = null; }
});
