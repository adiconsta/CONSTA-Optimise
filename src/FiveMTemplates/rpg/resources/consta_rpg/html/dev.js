// CONSTA Dev Studio 0.22.0 – meniul de dezvoltator (/dev, doar admin)
// Locatii din config editabile in joc, harta cu blip-uri, mutare fina, inspector, obiecte, verificare automata, istoric, ghid.
let dv = null;
const D = { tab: 'loc', search: '', onlyChanged: false, closed: {}, live: null, edit: null, editP: null, history: [], audit: null, auditProg: null, auditFilter: 'bad', placed: [], fmt: 'v3' };
const f2 = (n) => Number(n || 0).toFixed(2);
const f1 = (n) => Number(n || 0).toFixed(1);
const TABS = [['loc', 'Locatii'], ['map', 'Harta'], ['insp', 'Inspector'], ['obj', 'Obiecte'], ['tools', 'Unelte'], ['audit', 'Verificare'], ['hist', 'Istoric'], ['help', 'Ajutor']];
const I = {
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  tp: '<path d="M5 12h14M13 6l6 6-6 6"/>', here: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', dup: '<rect x="4" y="4" width="11" height="11" rx="2"/><path d="M9 20h9a2 2 0 0 0 2-2V9"/>',
  del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', cur: '<path d="M5 3l14 8-6 2-2 6z"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
};
const ic = (k, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${I[k] || I.pin}</svg>`;

// ---------------- format de cod ----------------
function luaPoint(p, heading) { return heading ? `vector4(${f2(p.x)}, ${f2(p.y)}, ${f2(p.z)}, ${f1(p.h)})` : `vector3(${f2(p.x)}, ${f2(p.y)}, ${f2(p.z)})`; }
function fmtPoint(p, f) {
  if (f === 'v4') return luaPoint(p, true);
  if (f === 'json') return JSON.stringify({ x: +f2(p.x), y: +f2(p.y), z: +f2(p.z), h: +f1(p.h) });
  if (f === 'xyz') return `${f2(p.x)}, ${f2(p.y)}, ${f2(p.z)}`;
  return luaPoint(p, false);
}
function luaSet(s) {
  if (s.kind === 'one') return `${s.path} = ${luaPoint(s.value, s.heading)}`;
  if (s.named) return `${s.path} = {\n` + s.value.map((p) => `    { name = '${(p.name || '').replace(/'/g, '')}', area = '${(p.area || '').replace(/'/g, '')}', coords = ${luaPoint(p, true)} },`).join('\n') + '\n}';
  return `${s.path} = {\n` + s.value.map((p) => '    ' + luaPoint(p, s.heading) + ',').join('\n') + '\n}';
}
function copyText(t, what) {
  const ta = document.createElement('textarea');
  ta.value = t; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) { /* NUI vechi */ }
  ta.remove();
  dvToast((what || 'Copiat') + ' · lipeste cu Ctrl+V');
}
function dvToast(t) { const el = $('dvToast'); if (!el) return; el.textContent = t; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
const curSet = () => dv && dv.sets.find((s) => s.id === dv.selected);
const ago = (s) => s < 60 ? 'acum' : s < 3600 ? `acum ${Math.floor(s / 60)} min` : s < 86400 ? `acum ${Math.floor(s / 3600)} h` : `acum ${Math.floor(s / 86400)} zile`;

// ---------------- schelet ----------------
function shell() {
  $('dev').innerHTML = `
  <div class="ds-win">
    <header class="ds-top">
      <div class="ds-brand"><span class="ds-logo">DEV</span><div><b>CONSTA Dev Studio</b><span>Ce schimbi se aplica imediat pe server, pentru toti</span></div></div>
      <div class="ds-topb">
        <span class="ds-mode" id="dsMode"></span>
        <button class="ds-btn" data-dsa="map" title="Harta mare cu blip-urile">${ic('map', 16)} Harta</button>
        <button class="ds-btn" data-dsa="free" title="Ascunde cursorul, te poti misca">${ic('cur', 16)} Mod liber <kbd>F10</kbd></button>
        <button class="ds-btn icon" data-dsa="close" aria-label="Inchide">${ic('x', 16)}</button>
      </div>
    </header>
    <div class="ds-live" id="dsLive"></div>
    <nav class="ds-tabs">${TABS.map(([k, n]) => `<button data-dstab="${k}">${n}</button>`).join('')}</nav>
    <main class="ds-body" id="dsBody"></main>
    <footer class="ds-keys"><span><kbd>F10</kbd> cursor</span><span><kbd>F11</kbd> adauga pozitia ta</span><span><kbd>F2</kbd> noclip (la duty)</span><span><kbd>/dev</kbd> deschide / cursor</span></footer>
  </div>
  <div class="ds-toast" id="dvToast"></div>`;
}

function render() {
  if (!dv) return;
  if (!$('dsBody')) shell();
  document.querySelectorAll('#dev [data-dstab]').forEach((b) => b.classList.toggle('on', b.dataset.dstab === D.tab));
  const t = D.tab;
  $('dsBody').innerHTML = t === 'loc' ? tabLoc() : t === 'map' ? tabMap() : t === 'insp' ? tabInsp() : t === 'obj' ? tabObj() : t === 'tools' ? tabTools() : t === 'audit' ? tabAudit() : t === 'hist' ? tabHist() : tabHelp();
  renderLive();
  renderEdit();
}

// ---------------- bara live ----------------
function renderLive() {
  const l = D.live; const el = $('dsLive');
  if (!el) return;
  $('dsMode').innerHTML = $('dev').classList.contains('focus') ? '<i class="on"></i>Cursor activ' : '<i></i>Mod liber · F10';
  if (!l) { el.innerHTML = '<span class="ds-muted">Se citeste pozitia…</span>'; return; }
  const g = l.ground == null ? '' : Math.abs(l.ground) < 1.3 ? '<em class="ok">pe sol</em>' : `<em class="warn">${l.ground > 0 ? '+' : ''}${f1(l.ground)} m fata de sol</em>`;
  el.innerHTML = `<div class="ds-xyz"><span>X<b>${f2(l.x)}</b></span><span>Y<b>${f2(l.y)}</b></span><span>Z<b>${f2(l.z)}</b></span><span>H<b>${f1(l.h)}°</b></span></div>
    <div class="ds-where">${esc(l.street || '')}${l.zone ? ' · ' + esc(l.zone) : ''} ${g}${l.interior ? ' <em>interior</em>' : ''}${l.veh ? ' <em>in vehicul</em>' : ''}<span class="ds-fps">${l.fps} FPS</span></div>
    <div class="ds-copy">${[['v3', 'vector3'], ['v4', 'vector4'], ['json', 'JSON'], ['xyz', 'x, y, z']].map(([k, n]) => `<button data-copyfmt="${k}">${n}</button>`).join('')}</div>`;
}

// ---------------- LOCATII ----------------
function tabLoc() {
  const q = D.search.toLowerCase();
  const groups = {};
  dv.sets.filter((s) => (!q || (s.label + ' ' + s.group + ' ' + s.path).toLowerCase().includes(q)) && (!D.onlyChanged || s.changed))
    .forEach((s) => { (groups[s.group] = groups[s.group] || []).push(s); });
  const changed = dv.sets.filter((s) => s.changed).length;
  const list = Object.keys(groups).map((g) => {
    const open = q || !D.closed[g];
    const col = groups[g][0].color;
    return `<div class="ds-group" style="--gc:${col}"><button class="ds-gh" data-dsg="${esc(g)}"><i></i><b>${esc(g)}</b><span>${groups[g].length}</span><em>${open ? '−' : '+'}</em></button>
      ${open ? groups[g].map((s) => `<button class="ds-set ${s.id === dv.selected ? 'on' : ''}" data-dsset="${s.id}">
        <span class="ds-cnt">${s.kind === 'list' ? s.value.length : '1'}</span><b>${esc(s.label)}</b>${s.changed ? '<em title="Schimbat din joc">●</em>' : ''}</button>`).join('') : ''}</div>`;
  }).join('') || '<p class="ds-muted pad">Nimic gasit.</p>';

  const s = curSet();
  let detail = `<div class="ds-empty">${ic('pin', 34)}<h3>Alege o locatie din stanga</h3><p>Punctele ei apar in lume (numere, linii intre puncte, sageata pentru directie) si pe harta, ca blip-uri.</p>
    <ol><li>Mergi unde vrei sa fie punctul (sau zbori cu noclip, F2).</li><li>Apasa <kbd>F11</kbd> sau <b>Adauga pozitia mea</b>.</li><li>Pentru precizie, foloseste <b>Mutare fina</b> (${ic('move', 14)}) pe punct.</li></ol></div>`;
  if (s) {
    const pts = s.kind === 'one' ? [s.value] : s.value;
    detail = `<div class="ds-dh" style="--gc:${s.color}">
        <span class="ds-chip">${esc(s.group)}</span>${s.changed ? '<span class="ds-chip gold">schimbat din joc</span>' : '<span class="ds-chip dim">din config.lua</span>'}
        <h3>${esc(s.label)}</h3><code>${esc(s.path)}</code></div>
      <div class="ds-acts">
        <button class="ds-btn primary" data-dsa="add">${ic('here', 16)} ${s.kind === 'list' ? 'Adauga pozitia mea' : 'Muta aici'} <kbd>F11</kbd></button>
        <button class="ds-btn" data-dsa="addwp" ${D.live && D.live.wp ? '' : 'disabled title="Pune intai un waypoint pe harta"'}>${ic('flag', 16)} ${s.kind === 'list' ? 'Adauga la waypoint' : 'Muta la waypoint'}</button>
        <button class="ds-btn" data-dsa="code">${ic('copy', 16)} Cod pentru config</button>
        ${s.changed ? `<button class="ds-btn warn" data-dsa="reset">${ic('undo', 16)} Inapoi la config</button>` : ''}
      </div>
      <div class="ds-pts">${pts.map((p, i) => `<div class="ds-pt ${(s.kind === 'one' || i + 1 === dv.selIdx) ? 'on' : ''}" data-dspt="${i + 1}">
          <span class="ds-n">${s.kind === 'list' ? i + 1 : '•'}</span>
          <div class="ds-pc">${s.named ? `<input class="ds-name" data-dsname="${i}" value="${esc(p.name || '')}" maxlength="40" placeholder="Nume">` : ''}
            <code>${f2(p.x)}, ${f2(p.y)}, ${f2(p.z)}${s.heading ? ' · ' + f1(p.h) + '°' : ''}</code></div>
          <div class="ds-pb">
            <button title="Mutare fina (sageti, PgUp/PgDn, Q/E, Enter)" class="hi" data-dsp="edit" data-i="${i}">${ic('move', 15)}</button>
            <button title="Teleport acolo" data-dsp="tp" data-i="${i}">${ic('tp', 15)}</button>
            <button title="Muta punctul unde esti tu" data-dsp="move" data-i="${i}">${ic('here', 15)}</button>
            <button title="Waypoint pe harta" data-dsp="wp" data-i="${i}">${ic('flag', 15)}</button>
            ${s.kind === 'list' ? `<button title="Mai sus" data-dsp="up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>${ic('up', 15)}</button><button title="Mai jos" data-dsp="down" data-i="${i}" ${i === pts.length - 1 ? 'disabled' : ''}>${ic('down', 15)}</button><button title="Duplica" data-dsp="dup" data-i="${i}">${ic('dup', 15)}</button>` : ''}
            <button title="Copiaza" data-dsp="copy" data-i="${i}">${ic('copy', 15)}</button>
            ${s.kind === 'list' ? `<button title="Sterge" class="del" data-dsp="del" data-i="${i}" ${pts.length <= 1 ? 'disabled' : ''}>${ic('del', 15)}</button>` : ''}
          </div></div>`).join('')}</div>`;
  }
  return `<div class="ds-split">
    <aside class="ds-list"><input id="dsSearch" class="ds-input" placeholder="Cauta: taxi, autobuz, spawn, Config.Jobs…" value="${esc(D.search)}">
      <div class="ds-seg"><button class="${!D.onlyChanged ? 'on' : ''}" data-dsonly="0">Toate ${dv.sets.length}</button><button class="${D.onlyChanged ? 'on' : ''}" data-dsonly="1">Schimbate ${changed}</button></div>
      <div class="ds-scroll">${list}</div>
      <div class="ds-lfoot">${changed ? `<button class="ds-btn sm" data-dsa="exportall">${ic('copy', 14)} Tot ce e schimbat</button><button class="ds-btn sm warn" data-dsa="resetall">Reset tot</button>` : '<span class="ds-muted">Nimic schimbat inca</span>'}</div>
    </aside>
    <section class="ds-detail">${detail}</section></div>`;
}

// ---------------- HARTA ----------------
function tabMap() {
  const o = dv.opt;
  const groups = {};
  dv.sets.forEach((s) => { const g = groups[s.group] = groups[s.group] || { n: 0, pts: 0, color: s.color }; g.n++; g.pts += s.kind === 'one' ? 1 : s.value.length; });
  return `<div class="ds-cols">
    <div class="ds-card"><span class="ds-k">BLIP-URI PE HARTA</span>
      <label class="ds-sw"><input type="checkbox" data-dsopt="blips" ${o.blips ? 'checked' : ''}><i></i>Arata locatiile pe harta (radar + harta mare)</label>
      <div class="ds-seg wide">${[['all', 'Toate'], ['group', 'Grupul ales'], ['set', 'Doar locatia aleasa']].map(([k, n]) => `<button class="${o.blipScope === k ? 'on' : ''}" data-dsscope="${k}">${n}</button>`).join('')}</div>
      <button class="ds-btn primary" data-dsa="map">${ic('map', 16)} Deschide harta mare</button>
      <p class="ds-muted">Blip-urile se vad doar la tine, cat e deschis /dev. Pe harta mare pui un waypoint, apoi in Locatii apesi <b>Adauga la waypoint</b>.</p></div>
    <div class="ds-card"><span class="ds-k">IN LUME</span>
      <label class="ds-sw"><input type="checkbox" data-dsopt="all" ${o.all ? 'checked' : ''}><i></i>Arata toate locatiile (nu doar cea aleasa)</label>
      <label class="ds-sw"><input type="checkbox" data-dsopt="labels" ${o.labels ? 'checked' : ''}><i></i>Nume deasupra punctelor</label>
      <div class="ds-range"><span>Distanta maxima</span><input type="range" min="100" max="3000" step="50" value="${o.dist}" data-dsdist><b>${Math.round(o.dist)} m</b></div></div>
    <div class="ds-card span"><span class="ds-k">GRUPURI · click ca sa le ascunzi / arati</span>
      <div class="ds-legend">${Object.keys(groups).map((g) => `<button class="${o.groups && o.groups[g] === false ? 'off' : ''}" data-dsgrp="${esc(g)}" style="--gc:${groups[g].color}"><i></i><b>${esc(g)}</b><span>${groups[g].n} locatii · ${groups[g].pts} puncte</span></button>`).join('')}</div></div>
  </div>`;
}

// ---------------- INSPECTOR ----------------
function tabInsp() {
  const a = D.live && D.live.aim;
  const on = dv.opt.inspector;
  const rows = a ? [['Tip', a.type || 'Harta (teren, cladire)'], a.name ? ['Model', a.name] : null, a.model != null ? ['Hash', `${a.model} · ${a.hex}`] : null,
    ['Pozitie', `${f2(a.ex ?? a.x)}, ${f2(a.ey ?? a.y)}, ${f2(a.ez ?? a.z)}`], a.eh != null ? ['Directie', f1(a.eh) + '°'] : null,
    a.rx != null ? ['Rotatie', `${f1(a.rx)}, ${f1(a.ry)}, ${f1(a.rz)}`] : null, a.health != null ? ['Viata', a.health] : null, a.net ? ['Net ID', a.net] : null,
    a.plate ? ['Numar', a.plate] : null, ['Distanta', f1(a.dist) + ' m'], a.mission != null ? ['Entitate de script', a.mission ? 'da' : 'nu'] : null].filter(Boolean) : [];
  return `<div class="ds-cols">
    <div class="ds-card"><span class="ds-k">INSPECTOR (te uiti la ceva)</span>
      <label class="ds-sw"><input type="checkbox" data-dsopt="inspector" ${on ? 'checked' : ''}><i></i>Laser activ in mod liber</label>
      <p class="ds-muted">Apasa <kbd>F10</kbd> (mod liber) si uita-te la un vehicul, obiect, NPC sau perete: aici apar datele lui, live.</p>
      ${a ? `<div class="ds-kv">${rows.map(([k, v]) => `<span>${k}</span><b>${esc(v)}</b>`).join('')}</div>
        <div class="ds-acts">
          <button class="ds-btn sm" data-dsinsp="v4">Copiaza vector4</button>
          ${a.model != null ? `<button class="ds-btn sm" data-dsinsp="hash">Copiaza hash</button>` : ''}
          ${a.name ? `<button class="ds-btn sm" data-dsinsp="name">Copiaza model</button>` : ''}
          ${a.type === 'Obiect' ? `<button class="ds-btn sm" data-dsa="aimedit">${ic('move', 14)} Muta obiectul</button>` : ''}
          ${a.type && a.type !== 'Jucator' ? `<button class="ds-btn sm warn" data-dsa="aimdel">${ic('del', 14)} Sterge</button>` : ''}
        </div>` : '<p class="ds-empty-s">Nu te uiti la nimic in raza de 80 m (sau esti cu cursorul pe meniu).</p>'}
    </div>
    <div class="ds-card"><span class="ds-k">MASOARA DISTANTA</span>
      <p class="ds-muted">Pune punctul A unde esti, apoi mergi: linia si distanta apar in lume.</p>
      <div class="ds-acts"><button class="ds-btn primary" data-dsa="measure">Punctul A aici</button>${D.live && D.live.measure != null ? `<button class="ds-btn" data-dsa="measureoff">Opreste</button>` : ''}</div>
      ${D.live && D.live.measure != null ? `<div class="ds-big">${f2(D.live.measure)} <small>m</small></div>` : ''}
    </div>
  </div>`;
}

// ---------------- OBIECTE ----------------
const PROPS = ['prop_bench_01a', 'prop_barrier_work05', 'prop_roadcone02a', 'prop_table_03', 'prop_chair_01a', 'prop_atm_01', 'prop_vend_snak_01', 'prop_tool_bench02', 'prop_box_wood02a', 'prop_dumpster_01a', 'prop_worklight_03b', 'prop_gazebo_02'];
const CARS = ['sultan', 'adder', 'zentorno', 'bati', 'police', 'ambulance', 'taxi', 'bus', 'trash', 'buzzard2'];
function tabObj() {
  return `<div class="ds-cols">
    <div class="ds-card"><span class="ds-k">PUNE UN OBIECT</span>
      <div class="ds-row"><input id="dsProp" class="ds-input" placeholder="model, ex: prop_bench_01a"><button class="ds-btn primary" data-dsa="spawnobj">Pune</button></div>
      <div class="ds-chips">${PROPS.map((p) => `<button data-dsprop="${p}">${p.replace('prop_', '')}</button>`).join('')}</div>
      <p class="ds-muted">Obiectul apare in fata ta si intri direct in <b>mutare fina</b>. <kbd>Enter</kbd> il salvezi: il vad toti jucatorii si ramane dupa restart si update. <kbd>Backspace</kbd> renunti.</p></div>
    <div class="ds-card"><span class="ds-k">VEHICULE (cere /adminduty)</span>
      <div class="ds-row"><input id="dsCar" class="ds-input" placeholder="model, ex: sultan"><button class="ds-btn primary" data-dsa="car">Spawn</button></div>
      <div class="ds-chips">${CARS.map((c) => `<button data-dscar="${c}">${c}</button>`).join('')}</div>
      <div class="ds-acts"><button class="ds-btn sm" data-dscmd="fix">Repara</button><button class="ds-btn sm warn" data-dscmd="dv">Sterge vehiculul</button></div></div>
    <div class="ds-card span"><span class="ds-k">OBIECTE SALVATE PE SERVER · ${D.placed.length}</span>
      ${D.placed.length ? `<div class="ds-plist">${D.placed.map((o) => `<div class="ds-prow"><b>${esc(o.name)}</b><code>${luaPoint(o, true)}</code>
        <button class="ds-btn sm" data-dspl="edit" data-i="${o.i}">${ic('move', 14)} Muta</button><button class="ds-btn sm" data-dspl="copy" data-i="${o.i}">${ic('copy', 14)} Cod</button><button class="ds-btn sm" data-dspl="tp" data-i="${o.i}">TP</button><button class="ds-btn sm warn" data-dspl="del" data-i="${o.i}">${ic('del', 14)}</button></div>`).join('')}</div>`
      : '<p class="ds-empty-s">Niciun obiect pus inca.</p>'}</div>
  </div>`;
}

// ---------------- UNELTE ----------------
function tabTools() {
  const wx = [['CLEAR', 'Senin'], ['EXTRASUNNY', 'Soare'], ['CLOUDS', 'Nori'], ['RAIN', 'Ploaie'], ['THUNDER', 'Furtuna'], ['FOGGY', 'Ceata'], ['XMAS', 'Zapada']];
  return `<div class="ds-cols">
    <div class="ds-card"><span class="ds-k">TELEPORT LA COORDONATE</span>
      <div class="ds-row"><input id="dsTpIn" class="ds-input" placeholder="ex: 441.8, -982.0, 30.69 sau vector4(...)"><button class="ds-btn primary" data-dsa="tpin">TP</button></div>
      <div class="ds-acts"><button class="ds-btn sm" data-dscmd="tpm">TP la waypoint</button><button class="ds-btn sm" data-dscmd="ck_noclip">Noclip</button><button class="ds-btn sm" data-dscmd="heal">Viata + armura</button></div></div>
    <div class="ds-card"><span class="ds-k">LUME (cere /adminduty)</span>
      <div class="ds-chips">${wx.map(([k, n]) => `<button data-dswx="${k}">${n}</button>`).join('')}</div>
      <div class="ds-range"><span>Ora</span><input type="range" id="dsTime" min="0" max="23" value="12"><b id="dsTimeV">12:00</b><button class="ds-btn sm" data-dsa="time">Seteaza</button></div></div>
    <div class="ds-card span"><span class="ds-k">ITEME SI ARME PENTRU TESTE</span>
      <div class="ds-row"><input id="dsItem" class="ds-input" placeholder="item, ex: rucsac_mare"><input id="dsItemN" class="ds-input num" type="number" value="1" min="1"><button class="ds-btn primary" data-dsa="giveitem">Da-mi</button></div>
      <div class="ds-row"><input id="dsWep" class="ds-input" placeholder="arma, ex: rifle"><select id="dsWepR" class="ds-input num"><option>Comun</option><option>Rar</option><option>Epic</option><option selected>Legendar</option></select><button class="ds-btn primary" data-dsa="giveweapon">Da-mi</button></div>
      <p class="ds-muted">ID-urile itemelor le vezi in aplicatie: Server FiveM › Iteme.</p></div>
  </div>`;
}

// ---------------- VERIFICARE ----------------
const AST = { ok: ['OK', '#5EE38E'], under: ['SUB SOL', '#FF6B5A'], air: ['IN AER', '#FFC24B'], water: ['IN APA', '#3DA0F5'], noground: ['FARA SOL', '#FF8A4D'] };
function tabAudit() {
  const s = curSet();
  const pr = D.auditProg;
  const res = D.audit || [];
  const bad = res.filter((r) => r.status !== 'ok');
  const shown = D.auditFilter === 'bad' ? bad : res;
  return `<div class="ds-card"><span class="ds-k">VERIFICARE AUTOMATA</span>
      <p class="ds-muted">Te duc pe rand la fiecare punct, astept sa se incarce harta si verific daca e <b>pe sol</b>, <b>sub sol</b>, <b>in aer</b> sau <b>in apa</b>. La final te intorc unde erai. Punctele din aer pot fi bune (traseul pilotului, checkpoint-uri pe poduri).</p>
      <div class="ds-acts">
        <button class="ds-btn primary" data-dsaudit="all" ${pr && pr.done < pr.total ? 'disabled' : ''}>Verifica tot</button>
        <button class="ds-btn" data-dsaudit="group" ${s ? '' : 'disabled'}>Doar grupul ${s ? '„' + esc(s.group) + '”' : 'ales'}</button>
        <button class="ds-btn" data-dsaudit="set" ${s ? '' : 'disabled'}>Doar locatia aleasa</button>
        ${pr && pr.done < pr.total ? '<button class="ds-btn warn" data-dsa="auditstop">Opreste</button>' : ''}
      </div>
      ${pr && pr.done < pr.total ? `<div class="ds-prog"><i style="width:${(pr.done / pr.total) * 100}%"></i></div><p class="ds-muted">${pr.done} / ${pr.total} · ${esc(pr.label)}</p>` : ''}
    </div>
    ${res.length ? `<div class="ds-card"><div class="ds-rh"><span class="ds-k">REZULTATE · ${res.length - bad.length} bune · ${bad.length} de verificat</span>
        <div class="ds-seg"><button class="${D.auditFilter === 'bad' ? 'on' : ''}" data-dsaf="bad">Probleme</button><button class="${D.auditFilter === 'all' ? 'on' : ''}" data-dsaf="all">Toate</button></div></div>
      <div class="ds-alist">${shown.map((r, k) => `<div class="ds-arow"><span class="ds-st" style="--sc:${AST[r.status][1]}">${AST[r.status][0]}</span>
          <div><b>${esc(r.label)}</b><span>${esc(r.group)} · ${r.diff == null ? 'solul nu s-a incarcat' : (r.diff > 0 ? '+' : '') + f1(r.diff) + ' m fata de sol'}${r.interior ? ' · interior' : ''}</span></div>
          <button class="ds-btn sm" data-dsar="tp" data-k="${k}">TP</button>
          ${r.gz != null && r.status !== 'ok' ? `<button class="ds-btn sm primary" data-dsar="snap" data-k="${k}">Pune pe sol</button>` : ''}
          <button class="ds-btn sm" data-dsar="edit" data-k="${k}">${ic('move', 14)}</button></div>`).join('') || '<p class="ds-empty-s">Nicio problema gasita.</p>'}</div></div>` : ''}`;
}

// ---------------- ISTORIC ----------------
const HK = { set: 'Schimbat', reset: 'Inapoi la config', undo: 'Anulat' };
function tabHist() {
  const h = D.history || [];
  return `<div class="ds-card"><div class="ds-rh"><span class="ds-k">ISTORIC · ultimele ${h.length} schimbari (toti adminii)</span><button class="ds-btn sm" data-dsa="hist">Reincarca</button></div>
    <div class="ds-alist">${h.map((e) => `<div class="ds-arow"><span class="ds-st" style="--sc:${e.kind === 'set' ? '#3DD6F5' : e.kind === 'undo' ? '#B98CFF' : '#FFC24B'}">${HK[e.kind] || e.kind}</span>
      <div><b>${esc(e.label)}</b><span>${esc(e.who)} · ${ago(e.ago)} · ${esc(e.before)} → ${esc(e.after)}</span></div>
      ${e.undone || e.kind === 'undo' ? '<span class="ds-muted">anulat</span>' : `<button class="ds-btn sm" data-dsundo="${e.i}">${ic('undo', 14)} Anuleaza</button>`}</div>`).join('') || '<p class="ds-empty-s">Nicio schimbare inca.</p>'}</div></div>`;
}

// ---------------- AJUTOR ----------------
function tabHelp() {
  const how = [
    ['Mut un punct exact unde vreau', ['Alege locatia din <b>Locatii</b>.', 'Apasa ' + ic('move', 13) + ' <b>Mutare fina</b> pe punct: meniul se ascunde.', '<kbd>↑ ↓ ← →</kbd> muta punctul fata de camera, <kbd>PgUp</kbd> / <kbd>PgDn</kbd> sus-jos, <kbd>Q</kbd> / <kbd>E</kbd> roteste.', '<kbd>Shift</kbd> = de 5 ori mai repede, <kbd>Ctrl</kbd> = foarte fin. <kbd>G</kbd> il pune pe sol, <kbd>F</kbd> il aduce la tine.', '<kbd>Enter</kbd> salveaza, <kbd>Backspace</kbd> renunta.']],
    ['Fac un traseu (curse, autobuz, gunoier)', ['Alege lista (ex. „Sofer de autobuz: opriri”).', 'Mergi la fiecare loc si apasa <kbd>F11</kbd>: punctele se adauga in ordine, cu linii intre ele.', 'Ordinea o schimbi cu ' + ic('up', 13) + ' ' + ic('down', 13) + ', iar ' + ic('dup', 13) + ' dubleaza un punct.']],
    ['Pun un punct departe, fara sa merg acolo', ['Deschide <b>Harta</b> (butonul de sus), pune un waypoint.', 'In Locatii apasa <b>Adauga la waypoint</b>. Daca zona nu e incarcata, inaltimea e aproximativa: verifica cu TP.']],
    ['Verific daca locatiile sunt bune', ['Tab-ul <b>Verificare</b> › Verifica tot (sau doar un grup).', 'Te duc la fiecare punct si iti arat ce e sub sol, in aer sau in apa.', '<b>Pune pe sol</b> repara inaltimea dintr-un click.']],
    ['Copiez in config.lua', ['Schimbarile se aplica imediat si raman salvate pe server (nu e nevoie de config).', 'Daca vrei sa le pui si in fisier: <b>Cod pentru config</b> sau <b>Tot ce e schimbat</b>, apoi lipesti in config.lua.']],
    ['Am gresit ceva', ['Tab-ul <b>Istoric</b> › <b>Anuleaza</b> pune inapoi valoarea de dinainte.', '<b>Inapoi la config</b> sterge schimbarile din joc ale unei locatii.']],
    ['Pun un obiect si iau coordonatele', ['Tab-ul <b>Obiecte</b> › scrie modelul sau alege unul.', 'Il misti fin, <kbd>Enter</kbd>, apoi <b>Cod</b> copiaza pozitia.']],
  ];
  return `<div class="ds-help">${how.map(([t, steps]) => `<div class="ds-card"><span class="ds-k">CUM FAC</span><h4>${t}</h4><ol>${steps.map((x) => `<li>${x}</li>`).join('')}</ol></div>`).join('')}
    <div class="ds-card"><span class="ds-k">TASTE</span><div class="ds-kv">
      <span><kbd>/dev</kbd></span><b>deschide; din nou: cursor pornit / oprit</b><span><kbd>F10</kbd></span><b>cursor / mod liber</b><span><kbd>F11</kbd></span><b>adauga pozitia ta in locatia aleasa</b>
      <span><kbd>F2</kbd></span><b>noclip (din staff, la /adminduty)</b><span><kbd>↑↓←→</kbd></span><b>mutare fina</b><span><kbd>PgUp/PgDn</kbd></span><b>sus / jos</b><span><kbd>Q / E</kbd></span><b>roteste</b><span><kbd>G</kbd></span><b>pe sol</b><span><kbd>Enter</kbd></span><b>salveaza</b></div></div></div>`;
}

// ---------------- mutare fina: panoul de jos ----------------
function renderEdit() {
  let el = $('dsEditHud');
  if (!D.edit) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'dsEditHud'; el.className = 'ds-edithud'; document.body.appendChild(el); }
  const p = D.editP || D.edit.p || {};
  el.innerHTML = `<span class="ds-k">MUTARE FINA · ${esc(D.edit.label || '')}</span>
    <div class="ds-xyz"><span>X<b>${f2(p.x)}</b></span><span>Y<b>${f2(p.y)}</b></span><span>Z<b>${f2(p.z)}</b></span><span>H<b>${f1(p.h)}°</b></span></div>
    <div class="ds-ek"><span><kbd>↑↓←→</kbd> muta</span><span><kbd>PgUp</kbd><kbd>PgDn</kbd> sus/jos</span><span><kbd>Q</kbd><kbd>E</kbd> roteste</span><span><kbd>Shift</kbd> rapid · <kbd>Ctrl</kbd> fin</span><span><kbd>G</kbd> pe sol · <kbd>F</kbd> la mine</span><span><kbd>Enter</kbd> salveaza · <kbd>Backspace</kbd> renunta</span></div>`;
}

// ---------------- actiuni ----------------
function mutate(fn) {
  const s = curSet();
  if (!s) return;
  const v = JSON.parse(JSON.stringify(s.value));
  const out = fn(v);
  post('devSet', { id: s.id, value: out || v });
}
function parseCoords(t) {
  const n = String(t || '').match(/-?\d+(\.\d+)?/g);
  if (!n || n.length < 3) return null;
  return { x: +n[0], y: +n[1], z: +n[2], h: n[3] != null ? +n[3] : undefined };
}

document.addEventListener('click', (e) => {
  if (!dv || !$('dev').classList.contains('show')) return;
  const el = (q) => e.target.closest('#dev ' + q);
  if (el('[data-dstab]')) { D.tab = el('[data-dstab]').dataset.dstab; if (D.tab === 'hist') post('devHistory'); return render(); }
  if (el('[data-dsg]')) { const g = el('[data-dsg]').dataset.dsg; D.closed[g] = !D.closed[g]; return render(); }
  if (el('[data-dsset]')) { dv.selected = el('[data-dsset]').dataset.dsset; dv.selIdx = 1; post('devSelect', { id: dv.selected, i: 1 }); return render(); }
  if (el('[data-dsonly]')) { D.onlyChanged = el('[data-dsonly]').dataset.dsonly === '1'; return render(); }
  if (el('[data-copyfmt]')) { if (D.live) copyText(fmtPoint(D.live, el('[data-copyfmt]').dataset.copyfmt), 'Pozitia ta copiata'); return; }
  if (el('[data-dsscope]')) { dv.opt.blipScope = el('[data-dsscope]').dataset.dsscope; post('devOpt', { blipScope: dv.opt.blipScope }); return render(); }
  if (el('[data-dsgrp]')) { const g = el('[data-dsgrp]').dataset.dsgrp; dv.opt.groups = dv.opt.groups || {}; dv.opt.groups[g] = dv.opt.groups[g] === false ? true : false; post('devOpt', { groups: dv.opt.groups }); return render(); }
  if (el('[data-dsprop]')) { post('devSpawnObject', { model: el('[data-dsprop]').dataset.dsprop }); return; }
  if (el('[data-dscar]')) return post('devCmd', { cmd: 'car ' + el('[data-dscar]').dataset.dscar });
  if (el('[data-dswx]')) return post('devCmd', { cmd: 'weather ' + el('[data-dswx]').dataset.dswx });
  if (el('[data-dscmd]')) return post('devCmd', { cmd: el('[data-dscmd]').dataset.dscmd });
  if (el('[data-dsundo]')) return post('devUndo', { i: Number(el('[data-dsundo]').dataset.dsundo) });
  if (el('[data-dsaudit]')) { const s = curSet(); D.audit = null; D.auditProg = { done: 0, total: 1, label: 'pornesc…' }; post('devAudit', { scope: el('[data-dsaudit]').dataset.dsaudit, group: s && s.group }); return render(); }
  if (el('[data-dsaf]')) { D.auditFilter = el('[data-dsaf]').dataset.dsaf; return render(); }
  const ar = el('[data-dsar]');
  if (ar) {
    const list = D.auditFilter === 'bad' ? (D.audit || []).filter((r) => r.status !== 'ok') : (D.audit || []);
    const r = list[Number(ar.dataset.k)];
    if (!r) return;
    if (ar.dataset.dsar === 'tp') return post('devTp', r);
    if (ar.dataset.dsar === 'snap') { r.status = 'ok'; r.diff = 0.98; post('devSnap', { id: r.id, i: r.i, gz: r.gz }); return render(); }
    if (ar.dataset.dsar === 'edit') return post('devEditPoint', { id: r.id, i: r.i });
  }
  const pl = el('[data-dspl]');
  if (pl) {
    const o = D.placed.find((x) => x.i === Number(pl.dataset.i));
    if (!o) return;
    if (pl.dataset.dspl === 'edit') return post('devPlacedEdit', { i: o.i });
    if (pl.dataset.dspl === 'copy') return copyText(`CreateObject(GetHashKey('${o.name}'), ${f2(o.x)}, ${f2(o.y)}, ${f2(o.z)}, false, false, false) -- heading ${f1(o.h)}`, 'Codul obiectului copiat');
    if (pl.dataset.dspl === 'tp') return post('devTp', o);
    if (pl.dataset.dspl === 'del') return post('devPlacedDelete', { i: o.i });
  }
  const ins = el('[data-dsinsp]');
  if (ins && D.live && D.live.aim) {
    const a = D.live.aim;
    const k = ins.dataset.dsinsp;
    if (k === 'v4') return copyText(luaPoint({ x: a.ex ?? a.x, y: a.ey ?? a.y, z: a.ez ?? a.z, h: a.eh || 0 }, true), 'Pozitia entitatii copiata');
    if (k === 'hash') return copyText(String(a.model), 'Hash copiat');
    if (k === 'name') return copyText(a.name, 'Modelul copiat');
  }
  const a = el('[data-dsa]');
  if (a && !a.disabled) {
    const s = curSet();
    switch (a.dataset.dsa) {
      case 'close': return post('devClose');
      case 'free': return post('devFree');
      case 'map': return post('devMap');
      case 'add': return s && post('devAddHere', { id: s.id });
      case 'addwp': return s && post('devAddWaypoint', { id: s.id });
      case 'code': return s && copyText(luaSet(s), 'Codul pentru config copiat');
      case 'reset': return s && post('devReset', { id: s.id });
      case 'exportall': return copyText(dv.sets.filter((x) => x.changed).map(luaSet).join('\n\n'), 'Toate schimbarile copiate');
      case 'resetall':
        if (a.dataset.armed !== '1') { a.dataset.armed = '1'; a.textContent = 'Sigur? Apasa iar'; return; }
        return post('devReset', { id: '*' });
      case 'measure': return post('devMeasure', {});
      case 'measureoff': return post('devMeasure', { clear: true });
      case 'aimedit': return post('devAimEdit');
      case 'aimdel': return post('devAimDelete');
      case 'spawnobj': { const m = $('dsProp').value.trim(); return m && post('devSpawnObject', { model: m }); }
      case 'car': { const m = $('dsCar').value.trim(); return m && post('devCmd', { cmd: 'car ' + m }); }
      case 'tpin': { const c = parseCoords($('dsTpIn').value); if (!c) return dvToast('Scrie 3 numere: x, y, z'); return post('devTp', c); }
      case 'time': return post('devCmd', { cmd: 'time ' + $('dsTime').value });
      case 'giveitem': { const it = $('dsItem').value.trim(); return it && post('devCmd', { cmd: `giveitem ${it} ${Math.max(1, Number($('dsItemN').value) || 1)}` }); }
      case 'giveweapon': { const w = $('dsWep').value.trim(); return w && post('devCmd', { cmd: `giveweapon ${w} ${$('dsWepR').value}` }); }
      case 'auditstop': D.auditProg = null; post('devAuditStop'); return render();
      case 'hist': return post('devHistory');
    }
  }
  const p = el('[data-dsp]');
  if (p && !p.disabled) {
    const s = curSet(); const i = Number(p.dataset.i);
    const pt = s.kind === 'one' ? s.value : s.value[i];
    switch (p.dataset.dsp) {
      case 'edit': return post('devEditPoint', { id: s.id, i: i + 1 });
      case 'tp': return post('devTp', pt);
      case 'move': return post('devMoveHere', { id: s.id, i: i + 1 });
      case 'wp': return post('devWaypoint', pt);
      case 'copy': return copyText(s.named ? `{ name = '${pt.name || ''}', area = '${pt.area || ''}', coords = ${luaPoint(pt, true)} },` : luaPoint(pt, s.heading), 'Punctul copiat');
      case 'up': return mutate((v) => { [v[i - 1], v[i]] = [v[i], v[i - 1]]; });
      case 'down': return mutate((v) => { [v[i + 1], v[i]] = [v[i], v[i + 1]]; });
      case 'dup': return mutate((v) => { const c = JSON.parse(JSON.stringify(v[i])); if (c.name) c.name += ' (copie)'; v.splice(i + 1, 0, c); });
      case 'del': return mutate((v) => { v.splice(i, 1); });
    }
  }
  const row = el('[data-dspt]');
  if (row && !e.target.closest('button,input')) { dv.selIdx = Number(row.dataset.dspt); post('devSelect', { id: dv.selected, i: dv.selIdx }); return render(); }
});

document.addEventListener('change', (e) => {
  if (!dv) return;
  const t = e.target;
  if (t.dataset && t.dataset.dsopt) { dv.opt[t.dataset.dsopt] = t.checked; post('devOpt', { [t.dataset.dsopt]: t.checked }); return render(); }
  if (t.dataset && t.dataset.dsdist !== undefined) { dv.opt.dist = Number(t.value); post('devOpt', { dist: dv.opt.dist }); return render(); }
  if (t.dataset && t.dataset.dsname !== undefined) { const i = Number(t.dataset.dsname); const name = t.value.trim(); mutate((v) => { v[i].name = name || v[i].name; }); }
});
document.addEventListener('input', (e) => {
  if (!dv) return;
  if (e.target.id === 'dsSearch') { D.search = e.target.value; const pos = e.target.selectionStart; render(); const s = $('dsSearch'); s.focus(); s.setSelectionRange(pos, pos); }
  if (e.target.id === 'dsTime') $('dsTimeV').textContent = String(e.target.value).padStart(2, '0') + ':00';
});
document.addEventListener('keydown', (e) => {
  if (!dv || !$('dev').classList.contains('show') || !$('dev').classList.contains('focus')) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') && e.key !== 'Escape') return;
  if (e.key === 'Escape' || e.key === 'F10') { e.preventDefault(); post('devFree'); }
  if (e.key === 'F11') { e.preventDefault(); if (dv.selected) post('devAddHere', { id: dv.selected }); }
});

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'dev': dv = { sets: d.sets, selected: d.selected || null, selIdx: 1, opt: d.opt || {} }; D.placed = d.placed || []; $('dev').classList.add('show'); shell(); render(); break;
    case 'devSets': if (dv) { dv.sets = d; const a = document.activeElement; if (!a || !a.classList.contains('ds-name')) render(); } break;
    case 'devFocus': $('dev').classList.toggle('focus', !!d); renderLive(); break;
    case 'devLive': D.live = d; if (dv) { renderLive(); if (D.tab === 'insp' && !$('dev').classList.contains('focus')) render(); } break;
    case 'devHistory': D.history = d || []; if (dv && D.tab === 'hist') render(); break;
    case 'devEdit': D.edit = d && d.on ? d : null; D.editP = d && d.p; renderEdit(); break;
    case 'devEditLive': D.editP = d; renderEdit(); break;
    case 'devPlaced': D.placed = d || []; if (dv && D.tab === 'obj') render(); break;
    case 'devAuditProgress': D.auditProg = d; if (dv && D.tab === 'audit') render(); break;
    case 'devAudit': D.audit = d || []; D.auditProg = null; D.tab = 'audit'; if (dv) render(); break;
    case 'devHide': $('dev').classList.remove('show'); dv = null; D.edit = null; renderEdit(); break;
  }
});
