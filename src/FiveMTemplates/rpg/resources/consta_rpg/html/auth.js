// CONSTA RPG Fun 0.6.0 – login / cont nou + alegerea spawn-ului
let aTab = 'login', aBusy = false, spawnOpts = null, aBack = null;
const seenText = (t) => { if (!t) return ''; const s = Math.max(0, Math.floor(Date.now() / 1000 - t)); return s < 3600 ? 'acum ' + Math.max(1, Math.floor(s / 60)) + ' min' : s < 86400 ? 'acum ' + Math.floor(s / 3600) + ' ore' : 'acum ' + Math.floor(s / 86400) + ' zile'; };
function backMode(on) {
  $('auth').classList.toggle('back', !!on);
  if (on && aBack) {
    $('authBack').innerHTML = `<div class="bav">${esc((aBack.name || aBack.last).slice(0, 1).toUpperCase())}</div><div><span class="kicker">BINE AI REVENIT</span><h2>${esc(aBack.name || aBack.last)}</h2><em>@${esc(aBack.last)}${aBack.level ? ' · nivel ' + aBack.level : ''}${aBack.seen ? ' · ultima data ' + seenText(aBack.seen) : ''}</em></div>`;
    $('aUser').value = aBack.last; setTab('login'); $('authGo').textContent = 'Intra'; $('authHint').textContent = 'Scrie doar parola si apasa Enter.';
    setTimeout(() => $('aPass').focus(), 80);
  }
}
function setTab(t) {
  aTab = t;
  document.querySelectorAll('[data-atab]').forEach((b) => b.classList.toggle('on', b.dataset.atab === t));
  $('aPass2Wrap').classList.toggle('hide', t !== 'register');
  $('authGo').textContent = t === 'register' ? 'Fac contul' : 'Intra';
  $('authHint').textContent = t === 'register' ? 'Numele: 3-16 caractere (litere mici, cifre, _). Parola o stii doar tu: pe server se pastreaza criptata.' : 'Contul tine progresul, masinile, casele si inventarul.';
  $('authErr').textContent = '';
}
function authSubmit() {
  if (aBusy) return;
  const user = $('aUser').value.trim().toLowerCase(), pass = $('aPass').value;
  if (!/^[a-z0-9_]{3,16}$/.test(user)) return ($('authErr').textContent = 'Numele: 3-16 caractere, doar litere mici, cifre si _.');
  if (pass.length < 6) return ($('authErr').textContent = 'Parola trebuie sa aiba minim 6 caractere.');
  if (aTab === 'register' && pass !== $('aPass2').value) return ($('authErr').textContent = 'Parolele nu se potrivesc.');
  aBusy = true; $('authGo').classList.add('busy'); $('authErr').textContent = '';
  post(aTab === 'register' ? 'authRegister' : 'authLogin', { user, pass });
  setTimeout(() => { aBusy = false; $('authGo').classList.remove('busy'); }, 2500);
}
// ---------------- alegerea spawn-ului (0.15.0): panou pe stanga, camera live pe dreapta ----------------
let spSel = null, spTimer = null, spLeft = 0;
const SPIC = {
  house: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  last: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  hub: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.5 6.4 20.4l1.1-6.3L3 9.7l6.2-.9z"/>',
};
function spList() {
  const o = spawnOpts, prev = o.prev || {}, out = [];
  (o.houses || []).forEach((h) => out.push({ kind: 'house', id: h.id, title: h.name, sub: 'In casa ta · ' + (h.area || ''), c: '#FFC24B', prev: prev.kind === 'house' && prev.id === h.id }));
  if (o.last) out.push({ kind: 'last', title: 'Ultima locatie', sub: 'Acolo unde ai iesit ultima data', c: '#5EE38E', prev: prev.kind === 'last' });
  out.push({ kind: 'hub', title: o.hub || 'Legion Square', sub: 'Hub CONSTA: misiuni, joburi, arene, magazin', c: '#3DD6F5', prev: prev.kind === 'hub' });
  return out;
}
function spPick(i, fly) {
  const l = spList(); if (!l[i]) return;
  spSel = i;
  document.querySelectorAll('.spc').forEach((c, j) => c.classList.toggle('sel', j === i));
  const it = l[i];
  $('spLabel').innerHTML = `<span class="kicker" style="color:${it.c}">AICI APARI</span><b>${esc(it.title)}</b><em>${esc(it.sub)}</em>`;
  $('spLabel').style.animation = 'none'; void $('spLabel').offsetWidth; $('spLabel').style.animation = '';
  if (fly !== false) post('spawnHover', { kind: it.kind, id: it.id });
}
function spGo() {
  const it = spList()[spSel]; if (!it || !spawnOpts) return;
  clearInterval(spTimer);
  $('spGo').classList.add('busy');
  post('spawnChoose', { kind: it.kind, id: it.id });
  spawnOpts = null;
}
function renderSpawn() {
  const o = spawnOpts, l = spList();
  $('spawnHello').textContent = `Bine ai revenit, ${o.name}! Alege locul si apasa Enter. Treci cu mouse-ul peste un loc ca sa-l vezi.`;
  if (o.server) $('spServer').textContent = o.server;
  let cards = l.map((it, i) => `<button class="spc" data-spi="${i}" style="--sc:${it.c}"><span class="spthumb"><svg viewBox="0 0 24 24">${SPIC[it.kind]}</svg></span>
    <span><b>${esc(it.title)}</b><em>${esc(it.sub)}</em>${it.prev ? '<span class="sptag">ULTIMA ALEGERE</span>' : ''}</span><span class="spkey"><span>${i + 1}</span></span></button>`).join('');
  if (!(o.houses || []).length) cards += `<div class="spc off" style="--sc:#FFC24B"><span class="spthumb"><svg viewBox="0 0 24 24">${SPIC.house}</svg></span><span><b>Nu ai o casa</b><em>Cumpara una din oras: cauta casutele de pe harta</em></span><span></span></div>`;
  $('spawnCards').innerHTML = cards;
  $('spGo').classList.remove('busy');
  let def = l.findIndex((x) => x.prev); if (def < 0) def = l.findIndex((x) => x.kind === 'last'); if (def < 0) def = 0;
  spPick(def);
  spLeft = 30; clearInterval(spTimer);
  const tick = () => {
    const it = spList()[spSel];
    $('spAuto').innerHTML = `Daca nu alegi, apari la <b>${esc(it ? it.title : '')}</b> in <b>${spLeft}s</b>`;
    if (spLeft-- <= 0) spGo();
  };
  tick(); spTimer = setInterval(() => { if (!spawnOpts) return clearInterval(spTimer); tick(); }, 1000);
}
document.addEventListener('keydown', (e) => {
  if (!spawnOpts || !$('spawnSel').classList.contains('show')) return;
  if (e.key === 'Enter') { e.preventDefault(); spGo(); }
  else if (/^[1-9]$/.test(e.key)) spPick(Number(e.key) - 1);
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const n = spList().length; spPick(((spSel ?? 0) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); }
});
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-atab]');
  if (t) return setTab(t.dataset.atab);
  if (e.target.closest('#authGo')) return authSubmit();
  if (e.target.closest('#authSwitch')) { aBack = null; backMode(false); $('aUser').value = ''; $('aPass').value = ''; setTab('login'); setTimeout(() => $('aUser').focus(), 50); return; }
  if (e.target.closest('#spGo')) return spGo();
  const sp = e.target.closest('[data-spi]');
  if (sp && spawnOpts) { const i = Number(sp.dataset.spi); if (spSel === i && e.detail >= 2) return spGo(); spPick(i); }
});
document.addEventListener('mouseover', (e) => {
  const sp = e.target.closest('[data-spi]');
  if (sp && spawnOpts && Number(sp.dataset.spi) !== spSel) spPick(Number(sp.dataset.spi));
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && $('auth').classList.contains('show') && !$('spawnSel').classList.contains('show')) authSubmit(); });
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'auth':
      document.body.classList.add('preauth');
      $('authServer').textContent = d.server || 'CONSTA RPG';
      if (d.last) { aBack = d; backMode(true); }
      else { aBack = null; backMode(false); setTab('register'); setTimeout(() => $('aUser').focus(), 100); }
      $('auth').classList.add('show');
      break;
    case 'authFocus': { const a = document.activeElement; if (!a || a.tagName !== 'INPUT') ($('aUser').value ? $('aPass') : $('aUser')).focus(); break; }
    case 'authError': aBusy = false; $('authGo').classList.remove('busy'); $('authErr').textContent = d; $('auth').querySelector('.authpanel').classList.remove('shake'); void $('auth').offsetWidth; $('auth').querySelector('.authpanel').classList.add('shake'); break;
    case 'spawnSelect': document.body.classList.add('preauth'); spawnOpts = d; $('auth').classList.remove('show'); $('spawnSel').classList.add('show'); renderSpawn(); break;
    case 'authDone': $('auth').classList.remove('show'); $('spawnSel').classList.remove('show'); document.body.classList.remove('preauth'); break;
    case 'data': if (!$('auth').classList.contains('show') && !$('spawnSel').classList.contains('show')) document.body.classList.remove('preauth'); break;
  }
});
