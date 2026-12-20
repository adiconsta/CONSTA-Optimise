// progresul real din FiveM (loadProgress) + sfaturi care se schimba
const TIPS = [
  'Tasta M deschide meniul principal: battlepass, teleport, magazin si statistici.',
  'Tine apasat Alt ca sa interactionezi cu masini, jucatori si bancomate.',
  'Armele au raritate: Comun, Rar, Epic si Legendar. Le gasesti in cufere, arene si raiduri.',
  'Cumpara o casa si poti aparea direct la ea cand intri pe server.',
  'Pe I ai inventarul: trage obiectele cu mouse-ul, pune-le pe bara rapida 1-5.',
  'Evenimentele live apar pe harta: avioane cu lazi legendare, blindate si King of the Hill.',
  'Recompensa zilnica: /zilnic. In ziua 7 primesti o cutie misterioasa.',
  'Ai nevoie de ajutor? /ticket si un membru din staff te ajuta.',
];
let ti = 0;
const tip = document.getElementById('tip');
function nextTip() { tip.style.opacity = 0; setTimeout(() => { tip.textContent = TIPS[ti++ % TIPS.length]; tip.style.opacity = 1; }, 400); }
nextTip(); setInterval(nextTip, 6000);
const STAGES = [[0, 'Se incarca jocul'], [0.3, 'Se incarca harta'], [0.6, 'Se incarca resursele serverului'], [0.9, 'Aproape gata']];
let shown = 0;
function setProgress(f) {
  f = Math.max(shown, Math.min(1, f)); shown = f;
  document.getElementById('bar').style.width = (f * 100).toFixed(1) + '%';
  document.getElementById('pct').textContent = Math.floor(f * 100) + '%';
  let st = STAGES[0][1]; STAGES.forEach(([k, t]) => { if (f >= k) st = t; });
  document.getElementById('stage').textContent = st;
}
window.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.eventName === 'loadProgress') setProgress(d.loadFraction || 0);
});
// fara evenimente (preview): progres lent ca sa nu para blocat
setInterval(() => { if (shown < 0.97) setProgress(shown + 0.004); }, 400);
