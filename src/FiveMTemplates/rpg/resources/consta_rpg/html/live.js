// CONSTA RPG Fun 0.5.0 – ecranul de moarte si bannerul de eveniment live
let dState = null, dTimer = null, evTimer = null;
function deathTick() {
  if (!dState) return;
  const s = (Date.now() - dState.t0) / 1000;
  const ready = s >= dState.wait;
  $('dBar').style.width = Math.min(100, (s / dState.wait) * 100) + '%';
  $('dRespawn').classList.toggle('ready', ready);
  $('dCost').textContent = ready ? `Tratament: ${fmt(dState.cost)}$ (gratuit daca nu ai bani)` : `Poti alege in ${Math.ceil(dState.wait - s)}s`;
  $('dAuto').textContent = `Ajungi singur la spital in ${mmss(Math.max(0, Math.ceil(dState.bleed - s)))}`;
}
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'death':
      dState = { ...d, t0: Date.now() };
      $('dWho').innerHTML = d.killer ? `Ucis de <b>${esc(d.killer)}</b> · ${esc(d.cause)}` : esc(d.cause);
      $('deathScr').classList.add('show'); $('hud').classList.add('dead');
      clearInterval(dTimer); dTimer = setInterval(deathTick, 200); deathTick();
      break;
    case 'deathEnd':
      dState = null; clearInterval(dTimer); $('deathScr').classList.remove('show'); $('hud').classList.remove('dead');
      break;
    case 'eventBanner': {
      const b = $('evBanner');
      $('evTitle').textContent = d.title; $('evSub').textContent = d.sub || '';
      b.className = 'evbanner k-' + (d.kind || 'x'); void b.offsetWidth; b.classList.add('show');
      clearTimeout(evTimer); evTimer = setTimeout(() => b.classList.remove('show'), 7000);
      break;
    }
  }
});
