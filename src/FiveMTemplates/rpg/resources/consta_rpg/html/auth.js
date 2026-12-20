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
function renderSpawn() {
  const o = spawnOpts;
  $('spawnHello').textContent = `Bine ai revenit, ${o.name}!`;
  const prev = o.prev || {};
  const mark = (k, id) => (prev.kind === k && (!id || prev.id === id) ? '<span class="sprev">Ultima alegere</span>' : '');
  const house = o.houses && o.houses.length;
  const cards = [];
  if (house) o.houses.forEach((h) => cards.push(`<button class="scard" data-sp="house" data-id="${esc(h.id)}"><span class="sic">${icon('box')}</span><span class="kicker">CASA TA</span>${mark('house', h.id)}<b>${esc(h.name)}</b><em>${esc(h.area)}</em></button>`));
  else cards.push('<div class="scard off"><span class="sic">' + icon('box') + '</span><span class="kicker">CASA TA</span><b>Nu ai o casa</b><em>Cumpara una din oras (cauta casutele de pe harta)</em></div>');
  cards.push(o.last ? `<button class="scard" data-sp="last"><span class="sic">${icon('pin')}</span><span class="kicker">ULTIMA LOCATIE</span>${mark('last')}<b>Unde ai ramas</b><em>Continui de unde ai iesit</em></button>`
    : '<div class="scard off"><span class="sic">' + icon('pin') + '</span><span class="kicker">ULTIMA LOCATIE</span><b>Inca nu ai una</b><em>Se salveaza cand iesi de pe server</em></div>');
  cards.push(`<button class="scard main" data-sp="hub"><span class="sic">${icon('star')}</span><span class="kicker">HUB CONSTA</span>${mark('hub')}<b>${esc(o.hub || 'Legion Square')}</b><em>Misiuni, joburi, arene si magazin</em></button>`);
  $('spawnCards').innerHTML = cards.join('');
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-atab]');
  if (t) return setTab(t.dataset.atab);
  if (e.target.closest('#authGo')) return authSubmit();
  if (e.target.closest('#authSwitch')) { aBack = null; backMode(false); $('aUser').value = ''; $('aPass').value = ''; setTab('login'); setTimeout(() => $('aUser').focus(), 50); return; }
  const sp = e.target.closest('[data-sp]');
  if (sp && spawnOpts) { document.querySelectorAll('.scard').forEach((c) => c.classList.add('dim')); sp.classList.remove('dim'); sp.classList.add('go'); post('spawnChoose', { kind: sp.dataset.sp, id: sp.dataset.id }); spawnOpts = null; }
});
document.addEventListener('mouseover', (e) => {
  const sp = e.target.closest('[data-sp]');
  if (sp && spawnOpts && sp.dataset.hov !== '1') { document.querySelectorAll('[data-sp]').forEach((c) => (c.dataset.hov = '')); sp.dataset.hov = '1'; post('spawnHover', { kind: sp.dataset.sp, id: sp.dataset.id }); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && $('auth').classList.contains('show')) authSubmit(); });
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
    case 'spawnSelect': spawnOpts = d; $('auth').classList.remove('show'); renderSpawn(); $('spawnSel').classList.add('show'); break;
    case 'authDone': $('auth').classList.remove('show'); $('spawnSel').classList.remove('show'); document.body.classList.remove('preauth'); break;
    case 'data': document.body.classList.remove('preauth'); break;
  }
});
