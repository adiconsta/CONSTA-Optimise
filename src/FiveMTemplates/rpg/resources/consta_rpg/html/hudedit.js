// CONSTA RPG Fun 0.17.0 – editorul de HUD: muti cu mouse-ul bucatile HUD-ului; pozitia se salveaza pe cont
let heOn = false, hePos = {}, heStart = {}, heDrag = null;

function hudApplyPos(pos) {
  document.querySelectorAll('[data-hud]').forEach((el) => {
    const p = (pos || {})[el.dataset.hud];
    el.style.marginLeft = p ? p.x + 'vw' : '';
    el.style.marginTop = p ? p.y + 'vh' : '';
  });
}

function heOpen(d) {
  heOn = true;
  hePos = JSON.parse(JSON.stringify((d && d.pos) || {}));
  heStart = JSON.parse(JSON.stringify(hePos));
  document.body.classList.add('hudedit');
  $('hudEdit').classList.add('show');
  hudApplyPos(hePos);
}
function heClose(save) {
  heOn = false; heDrag = null;
  document.body.classList.remove('hudedit');
  $('hudEdit').classList.remove('show');
  if (!save) hudApplyPos(heStart);
  post('hudEditDone', { save, pos: hePos });
}

document.addEventListener('mousedown', (e) => {
  if (!heOn) return;
  const el = e.target.closest('[data-hud]');
  if (!el || e.target.closest('.hebar')) return;
  e.preventDefault();
  const id = el.dataset.hud, p = hePos[id] || { x: 0, y: 0 };
  heDrag = { id, el, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y };
  el.classList.add('dragging');
});
document.addEventListener('mousemove', (e) => {
  if (!heDrag) return;
  const x = heDrag.ox + ((e.clientX - heDrag.sx) / window.innerWidth) * 100;
  const y = heDrag.oy + ((e.clientY - heDrag.sy) / window.innerHeight) * 100;
  hePos[heDrag.id] = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  hudApplyPos(hePos);
});
document.addEventListener('mouseup', () => { if (heDrag) { heDrag.el.classList.remove('dragging'); heDrag = null; } });
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-he]');
  if (!b || !heOn) return;
  if (b.dataset.he === 'reset') { hePos = {}; hudApplyPos(hePos); }
  else if (b.dataset.he === 'cancel') heClose(false);
  else if (b.dataset.he === 'save') heClose(true);
});
document.addEventListener('keydown', (e) => { if (heOn && e.key === 'Escape') { e.preventDefault(); heClose(false); } });
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  if (type === 'hudEdit') heOpen(d);
  if (type === 'data' && d && d.settings && !heOn) hudApplyPos(d.settings.hudPos || {});
});
