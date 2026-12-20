// CONSTA RPG Fun 0.3.2 – meniul de dezvoltator (/dev)
// Locatii editabile din joc (spawn, joburi, curse, arena, raid...), lista live, cod gata de copiat.
let dv = null;            // { sets, selected }
let dvTab = 'loc', dvSearch = '', dvOpenGroups = {}, dvLive = null, dvShowAll = false;
const DGROUP_ICON = { 'Spawn si hub': 'pin', Joburi: 'wrench', Curse: 'flame', 'Misiuni si evenimente': 'box', 'Arena si raid': 'shield', Case: 'box', Factiuni: 'shield', Droguri: 'flame', Jafuri: 'shield', Afaceri: 'box' };
const f2 = (n) => Number(n || 0).toFixed(2);
const f1 = (n) => Number(n || 0).toFixed(1);

function luaPoint(p, heading) { return heading ? `vector4(${f2(p.x)}, ${f2(p.y)}, ${f2(p.z)}, ${f1(p.h)})` : `vector3(${f2(p.x)}, ${f2(p.y)}, ${f2(p.z)})`; }
function luaSet(s) {
  if (s.kind === 'one') return `${s.path} = ${luaPoint(s.value, s.heading)}`;
  if (s.named) return `${s.path} = {\n` + s.value.map((p) => `    { name = '${(p.name || '').replace(/'/g, '')}', area = '${(p.area || '').replace(/'/g, '')}', coords = ${luaPoint(p, true)} },`).join('\n') + '\n}';
  return `${s.path} = {\n` + s.value.map((p) => '    ' + luaPoint(p, s.heading) + ',').join('\n') + '\n}';
}

function copyText(t) {
  const ta = document.createElement('textarea');
  ta.value = t; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) { /* NUI vechi */ }
  ta.remove();
  dvToast('Copiat! Lipeste cu Ctrl+V in config.lua');
}
function dvToast(t) { const el = $('dvToast'); el.textContent = t; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }

const curSet = () => dv && dv.sets.find((s) => s.id === dv.selected);

function renderDev() {
  if (!dv) return;
  document.querySelectorAll('[data-dvtab]').forEach((b) => b.classList.toggle('on', b.dataset.dvtab === dvTab));
  $('dvMain').innerHTML = dvTab === 'loc' ? devLocations() : devTools();
  renderLive();
}

function devLocations() {
  const q = dvSearch.toLowerCase();
  const groups = {};
  dv.sets.filter((s) => !q || s.label.toLowerCase().includes(q) || s.group.toLowerCase().includes(q)).forEach((s) => { (groups[s.group] = groups[s.group] || []).push(s); });
  const changed = dv.sets.filter((s) => s.changed).length;
  const list = Object.keys(groups).map((g) => {
    const open = q || dvOpenGroups[g] !== false;
    return `<div class="dvgroup"><button class="dvgh" data-dvg="${esc(g)}">${icon(DGROUP_ICON[g] || 'pin')}<b>${esc(g)}</b><span>${groups[g].length}</span><i>${open ? '−' : '+'}</i></button>
      ${open ? groups[g].map((s) => `<button class="dvset ${s.id === dv.selected ? 'on' : ''}" data-dvset="${s.id}">
        <span class="dvk ${s.kind === 'list' ? 'dvmany' : ''}">${s.kind === 'list' ? s.value.length : '1'}</span><b>${esc(s.label)}</b>${s.changed ? '<em title="Schimbat din joc">●</em>' : ''}</button>`).join('') : ''}</div>`;
  }).join('') || '<p class="dvmuted">Nimic gasit.</p>';

  const s = curSet();
  let detail = '<div class="dvempty">Alege o locatie din lista. Marcajele ei apar in lume, cu numere si linii intre puncte.</div>';
  if (s) {
    const pts = s.kind === 'one' ? [s.value] : s.value;
    detail = `<div class="dvdh"><div><span class="dvkick">${esc(s.group).toUpperCase()}${s.changed ? ' · <b class="gold">SCHIMBAT DIN JOC</b>' : ' · din config.lua'}</span><h3>${esc(s.label)}</h3><code>${esc(s.path)}</code></div></div>
      <div class="dvacts">
        <button class="btn primary" data-dva="add">${s.kind === 'list' ? 'Adauga pozitia mea' : 'Seteaza la pozitia mea'} <kbd>F11</kbd></button>
        <button class="btn ghost" data-dva="code">Copiaza cod</button>
        ${s.changed ? '<button class="btn ghost" data-dva="reset">Inapoi la config</button>' : ''}
      </div>
      <div class="dvpts">${pts.map((p, i) => `<div class="dvpt">
          <span class="dvn">${s.kind === 'list' ? '#' + (i + 1) : '•'}</span>
          <div class="dvpc">${s.named ? `<input class="dvname" data-dvname="${i}" value="${esc(p.name || '')}" maxlength="40">` : ''}
            <code>${f2(p.x)}, ${f2(p.y)}, ${f2(p.z)}${s.heading ? ' · ' + f1(p.h) + '°' : ''}</code></div>
          <div class="dvpb">
            ${s.kind === 'list' ? `<button title="Sus" data-dvp="up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button><button title="Jos" data-dvp="down" data-i="${i}" ${i === pts.length - 1 ? 'disabled' : ''}>↓</button>` : ''}
            <button title="Teleport acolo" data-dvp="tp" data-i="${i}">TP</button>
            <button title="Muta punctul unde esti tu" data-dvp="move" data-i="${i}">Aici</button>
            ${s.kind === 'list' ? `<button title="Sterge" class="del" data-dvp="del" data-i="${i}" ${pts.length <= 1 ? 'disabled' : ''}>✕</button>` : ''}
            <button title="Copiaza" data-dvp="copy" data-i="${i}">⧉</button>
          </div></div>`).join('')}</div>`;
  }
  return `<div class="dvsplit">
      <div class="dvlist"><input id="dvSearch" placeholder="Cauta: taxi, cursa, spawn..." value="${esc(dvSearch)}">
        <label class="dvtoggle"><input type="checkbox" id="dvAll" ${dvShowAll ? 'checked' : ''}> Arata toate locatiile in lume</label>
        <div class="dvscroll">${list}</div>
        <div class="dvfoot"><span>${dv.sets.length} locatii · ${changed} schimbate</span>${changed ? '<button class="ghost" data-dva="exportall">Copiaza tot</button><button class="ghost danger" data-dva="resetall">Reset tot</button>' : ''}</div>
      </div>
      <div class="dvdetail">${detail}</div></div>`;
}

function devTools() {
  const cars = ['sultan', 'adder', 'zentorno', 'bati', 'police', 'ambulance', 'taxi', 'buzzard2', 'velum2'];
  const wx = [['CLEAR', 'Senin'], ['EXTRASUNNY', 'Soare'], ['CLOUDS', 'Nori'], ['RAIN', 'Ploaie'], ['THUNDER', 'Furtuna'], ['FOGGY', 'Ceata'], ['XMAS', 'Zapada']];
  return `<p class="dvmuted" style="margin-bottom:10px">Vehiculele, vremea, ora, reparatia si TP-ul folosesc comenzile de staff: intra intai pe <b>/adminduty</b>.</p><div class="dvtools">
    <div class="dvcard"><span class="dvkick">VEHICULE</span>
      <div class="dvrow"><input id="dvCar" placeholder="model, ex: sultan"><button class="btn primary" data-dvc="car">Spawn</button></div>
      <div class="dvchips">${cars.map((c) => `<button data-dvcar="${c}">${c}</button>`).join('')}</div>
      <div class="dvrow"><button class="btn ghost" data-dvc="fix">Repara</button><button class="btn ghost" data-dvc="dv">Sterge vehiculul</button></div></div>
    <div class="dvcard"><span class="dvkick">LUME</span>
      <div class="dvchips">${wx.map(([k, n]) => `<button data-dvwx="${k}">${n}</button>`).join('')}</div>
      <div class="dvrow"><span class="dvmuted">Ora</span><input type="range" id="dvTime" min="0" max="23" value="12"><b id="dvTimeV">12:00</b><button class="btn ghost" data-dvc="time">Seteaza</button></div></div>
    <div class="dvcard"><span class="dvkick">TU</span>
      <div class="dvrow"><button class="btn ghost" data-dvc="heal">Viata + armura</button><button class="btn ghost" data-dvc="tpm">TP la waypoint</button></div>
      <p class="dvmuted">Noclip pe F2 (din uneltele de staff): zbori unde vrei, apoi F11 adauga punctul, perfect pentru traseul pilotului sau checkpoint-uri pe dealuri.</p></div>
    <div class="dvcard"><span class="dvkick">ITEME (pentru teste)</span>
      <div class="dvrow"><input id="dvItem" placeholder="item, ex: cufar_arme"><input id="dvItemN" type="number" value="1" min="1" style="width:70px"><button class="btn primary" data-dvc="giveitem">Da-mi</button></div>
      <div class="dvrow"><input id="dvWep" placeholder="arma, ex: rifle"><select id="dvWepR"><option>Comun</option><option>Rar</option><option>Epic</option><option selected>Legendar</option></select><button class="btn primary" data-dvc="giveweapon">Da-mi</button></div></div>
  </div>`;
}

function renderLive() {
  const l = dvLive;
  if (!l) return;
  $('dvPos').innerHTML = `<div class="dvxyz"><span>X <b>${f2(l.x)}</b></span><span>Y <b>${f2(l.y)}</b></span><span>Z <b>${f2(l.z)}</b></span><span>H <b>${f1(l.h)}°</b></span></div>
    <div class="dvwhere">${esc(l.street || '')}${l.zone ? ' · ' + esc(l.zone) : ''}${l.veh ? ' · <b class="accent">in vehicul</b>' : ''}</div>`;
  const a = l.aim;
  $('dvAim').innerHTML = a ? `<span class="dvkick">TE UITI LA</span><b>${esc(a.type || 'Harta')}${a.name ? ' · ' + esc(a.name) : ''}</b>
    ${a.model ? `<code>model ${a.model}</code>` : ''}<code>${f2(a.ex ?? a.x)}, ${f2(a.ey ?? a.y)}, ${f2(a.ez ?? a.z)}</code>`
    : '<span class="dvkick">TE UITI LA</span><span class="dvmuted">nimic in raza de 60 m</span>';
}

function mutate(fn) {
  const s = curSet();
  if (!s) return;
  const v = JSON.parse(JSON.stringify(s.kind === 'one' ? s.value : s.value));
  const out = fn(v);
  post('devSet', { id: s.id, value: out || v });
}

document.addEventListener('click', (e) => {
  if (!dv || !$('dev').classList.contains('show')) return;
  const el = (q) => e.target.closest('#dev ' + q);
  if (el('[data-dvtab]')) { dvTab = el('[data-dvtab]').dataset.dvtab; return renderDev(); }
  if (el('[data-dvclose]')) { post('devClose'); return; }
  if (el('[data-dvfree]')) { post('devFree'); return; }
  if (el('[data-dvg]')) { const g = el('[data-dvg]').dataset.dvg; dvOpenGroups[g] = dvOpenGroups[g] === false; return renderDev(); }
  if (el('[data-dvset]')) { dv.selected = el('[data-dvset]').dataset.dvset; post('devSelect', { id: dv.selected }); return renderDev(); }
  if (el('[data-copypos]')) { const l = dvLive; if (l) copyText(el('[data-copypos]').dataset.copypos === '4' ? luaPoint(l, true) : luaPoint(l, false)); return; }
  const a = el('[data-dva]');
  if (a) {
    const s = curSet();
    switch (a.dataset.dva) {
      case 'add': return post('devAddHere', { id: dv.selected });
      case 'code': return s && copyText(luaSet(s));
      case 'reset': return post('devReset', { id: dv.selected });
      case 'exportall': return copyText(dv.sets.filter((x) => x.changed).map(luaSet).join('\n\n'));
      case 'resetall':
        if (a.dataset.armed !== '1') { a.dataset.armed = '1'; a.textContent = 'Sigur? Apasa iar'; return; }
        return post('devReset', { id: '*' });
    }
  }
  const p = el('[data-dvp]');
  if (p && !p.disabled) {
    const s = curSet(); const i = Number(p.dataset.i);
    const pt = s.kind === 'one' ? s.value : s.value[i];
    switch (p.dataset.dvp) {
      case 'tp': return post('devTp', pt);
      case 'move': return post('devMoveHere', { id: s.id, i: i + 1 });
      case 'copy': return copyText(s.named ? `{ name = '${pt.name || ''}', area = '${pt.area || ''}', coords = ${luaPoint(pt, true)} },` : luaPoint(pt, s.heading));
      case 'up': return mutate((v) => { [v[i - 1], v[i]] = [v[i], v[i - 1]]; });
      case 'down': return mutate((v) => { [v[i + 1], v[i]] = [v[i], v[i + 1]]; });
      case 'del': return mutate((v) => { v.splice(i, 1); });
    }
  }
  if (el('[data-dvcar]')) return post('devCmd', { cmd: 'car ' + el('[data-dvcar]').dataset.dvcar });
  if (el('[data-dvwx]')) return post('devCmd', { cmd: 'weather ' + el('[data-dvwx]').dataset.dvwx });
  const c = el('[data-dvc]');
  if (c) {
    const k = c.dataset.dvc;
    if (k === 'car') { const m = $('dvCar').value.trim(); return m && post('devCmd', { cmd: 'car ' + m }); }
    if (k === 'time') return post('devCmd', { cmd: 'time ' + $('dvTime').value });
    if (k === 'giveitem') { const it = $('dvItem').value.trim(); return it && post('devCmd', { cmd: `giveitem ${it} ${Math.max(1, Number($('dvItemN').value) || 1)}` }); }
    if (k === 'giveweapon') { const w = $('dvWep').value.trim(); return w && post('devCmd', { cmd: `giveweapon ${w} ${$('dvWepR').value}` }); }
    return post('devCmd', { cmd: k });
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'dvAll') { dvShowAll = e.target.checked; post('devShowAll', { on: dvShowAll }); }
  if (e.target.dataset && e.target.dataset.dvname !== undefined) {
    const i = Number(e.target.dataset.dvname); const name = e.target.value.trim();
    mutate((v) => { v[i].name = name || v[i].name; });
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'dvSearch') { dvSearch = e.target.value; const pos = e.target.selectionStart; renderDev(); const s = $('dvSearch'); s.focus(); s.setSelectionRange(pos, pos); }
  if (e.target.id === 'dvTime') $('dvTimeV').textContent = String(e.target.value).padStart(2, '0') + ':00';
});
document.addEventListener('keydown', (e) => {
  if (!$('dev').classList.contains('show') || !$('dev').classList.contains('focus')) return;
  if (e.key === 'Escape' || e.key === 'F10') { e.preventDefault(); post('devFree'); }
  if (e.key === 'F11') { e.preventDefault(); if (dv && dv.selected) post('devAddHere', { id: dv.selected }); }
});

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'dev': dv = { sets: d.sets, selected: d.selected || null }; $('dev').classList.add('show'); renderDev(); break;
    case 'devSets': if (dv) { dv.sets = d; if (!document.activeElement || !document.activeElement.classList.contains('dvname')) renderDev(); } break;
    case 'devFocus': $('dev').classList.toggle('focus', !!d); break;
    case 'devLive': dvLive = d; if (dv) renderLive(); break;
    case 'devHide': $('dev').classList.remove('show'); dv = null; break;
  }
});
