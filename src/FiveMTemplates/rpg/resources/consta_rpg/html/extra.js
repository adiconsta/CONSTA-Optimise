// CONSTA RPG Fun 0.16.0 – paginile din meniul M: Cutii (rola), Afaceri, Echipa; bara de atac la afacere
const xfmt = (n) => Math.floor(Number(n) || 0).toLocaleString('ro-RO').replace(/\u00a0/g, '.');
const xesc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RARC = { Comun: '#A9B4C6', Rar: '#4D9DFF', Epic: '#B47CFF', Legendar: '#FFC24B' };
const XIC = {
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  gun: '<path d="M3 9h15l2 2v2h-6l-1 3h-3l1-3H3z"/>',
  car: '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.5 6.4 20.4l1.1-6.3L3 9.7l6.2-.9z"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  drop: '<path d="M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.5 7-12 7-12z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  crate: '<path d="M3 7h18v13H3z"/><path d="M3 7l3-4h12l3 4M8 7v13M16 7v13"/>',
  gunman: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0M15 14l5-2"/>',
  hacker: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M7 9l2 2-2 2M12 13h4"/>',
  driver: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M5 16l5-3M19 16l-5-3"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
};
const xic = (k) => `<svg viewBox="0 0 24 24">${XIC[k] || XIC.box}</svg>`;
const BIZIC = { carwash: 'drop', garage: 'wrench', club: 'music', depot: 'crate' };
const BIZC = { carwash: '#4DD8FF', garage: '#FF8A4D', club: '#FF5CC8', depot: '#B47CFF' };
const CREWC = { gunman: '#FF6B5A', hacker: '#5EE38E', driver: '#FFC24B' };
let xLast = null, xCrates = null, xSel = null, xRolling = false, xBiz = null, xCrew = null;

// cere datele paginii de fiecare data cand o deschizi
function extraEnsure(tab) {
  if (['crates', 'business', 'crew'].includes(tab) && big && big._last !== tab) post('extraLoad', { what: tab });
}
const xLoading = (t) => `<div class="xload"><i></i><span>${t}</span></div>`;

// ---------------- Cutii ----------------
function xcard(r) { return `<div class="xcard" style="--rc:${RARC[r.rar] || '#A9B4C6'}">${xic(r.icon)}<b>${xesc(r.label)}</b><span>${xesc(r.sub)}</span><i></i></div>`; }
function cratesTab() {
  const d = xCrates;
  if (!d) return xLoading('Se incarca cutiile...');
  if (!xSel || !d.crates.find((c) => c.id === xSel)) xSel = (d.crates.find((c) => c.have > 0) || d.crates[0]).id;
  const c = d.crates.find((x) => x.id === xSel);
  const total = d.crates.reduce((a, k) => a + k.have, 0);
  return `<div class="xpage">
    <div class="xshelf">${d.crates.map((k, i) => `<button class="xcrate ${k.id === xSel ? 'sel' : ''}" data-xcr="${k.id}" style="--cc:${k.color};--d:${i * 60}ms">
      <div class="xbox"><div class="xlid"></div><div class="xbody">${xic('star')}</div><div class="xglow"></div></div>
      <b>${xesc(k.label)}</b><span>${k.price > 0 ? xfmt(k.price) + '$' : 'Doar castigata'}</span>
      <em class="${k.have ? 'has' : ''}">${k.have ? 'ai ' + k.have : '0'}</em></button>`).join('')}</div>
    <div class="xstage" style="--cc:${c.color}">
      <div class="xstagehead"><div><span class="kicker" style="color:${c.color}">${total} CUTII IN INVENTAR</span><h2>${xesc(c.label)}</h2><p>${xesc(c.desc)}</p></div>
        <div class="xcract">
          ${c.price > 0 ? `<button class="ghost" data-xbuy="1">Cumpara 1 · ${xfmt(c.price)}$</button><button class="ghost" data-xbuy="5">Cumpara 5 · ${xfmt(c.price * 5)}$</button>` : ''}
          <button class="btn primary xopen" data-xopen ${c.have < 1 ? 'disabled' : ''}>${c.have > 0 ? 'Deschide' : 'Nu ai cutia'}</button>
        </div></div>
      <div class="xreelwrap"><div class="xreel" id="xreel">${[...c.rewards, ...c.rewards, ...c.rewards].slice(0, 12).map(xcard).join('')}</div><i class="xmark"></i></div>
      <div id="xresult" class="xresult"><span>Rezultatul il decide serverul. Rola doar ti-l arata.</span></div>
    </div>
    <div class="xodds"><span class="kicker">CE POATE IESI DIN ${xesc(c.label).toUpperCase()}</span><div class="xoddgrid">${c.rewards.map((r) => `<div class="xodd" style="--rc:${RARC[r.rar]}">${xic(r.icon)}<div><b>${xesc(r.label)}</b><span>${xesc(r.rar)} · ${xesc(r.sub)}</span></div><em>${r.chance}%</em></div>`).join('')}</div></div>
  </div>`;
}
function cratesAfter() {
  if (xLast && xLast.crate === xSel && !xRolling && $('xreel')) {
    const reel = $('xreel'); reel.innerHTML = xLast.reel; reel.style.transition = 'none'; reel.style.transform = xLast.transform;
    $('xresult').innerHTML = xLast.result;
  }
}
function crateRoll(d) {
  if (!big) return;
  big.tab = 'crates'; xSel = d.crate; xLast = null; renderBig();
  const reel = $('xreel'); if (!reel) return;
  xRolling = true;
  reel.innerHTML = d.reel.map(xcard).join('');
  reel.style.transition = 'none'; reel.style.transform = 'translateX(0px)';
  $('xresult').innerHTML = '<span class="xrolling">Se invarte...</span>';
  document.querySelectorAll('[data-xopen],[data-xbuy],[data-xcr],.bt').forEach((b) => (b.disabled = true));
  requestAnimationFrame(() => {
    const w = reel.children[0].getBoundingClientRect().width + 14;
    const view = reel.parentElement.getBoundingClientRect().width;
    const target = (d.win - 1) * w - view / 2 + w / 2 + (Math.random() * 0.6 - 0.3) * w;
    reel.getBoundingClientRect();
    reel.style.transition = 'transform 6s cubic-bezier(.08,.6,.12,1)';
    reel.style.transform = `translateX(${-target}px)`;
    let last = -1; const t0 = performance.now();
    const tick = () => {
      if (!xRolling) return;
      const m = new DOMMatrixReadOnly(getComputedStyle(reel).transform);
      const idx = Math.floor((-m.m41 + view / 2) / w);
      if (idx !== last) { last = idx; post('crateTick', {}); }
      if (performance.now() - t0 < 6050) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => {
      xRolling = false;
      const win = reel.children[d.win - 1]; if (win) win.classList.add('win');
      post('crateTick', { win: true });
      const r = $('xresult');
      if (r) r.innerHTML = `<div class="xwon" style="--rc:${RARC[d.rar]}"><span class="kicker" style="color:${RARC[d.rar]}">AI CASTIGAT · ${xesc(d.rar).toUpperCase()}</span><b>${xesc(d.text)}</b></div>`;
      xLast = { crate: d.crate, reel: reel.innerHTML, transform: reel.style.transform, result: r ? r.innerHTML : '' };
      document.querySelectorAll('[data-xbuy],[data-xcr],.bt').forEach((b) => (b.disabled = false));
    }, 6200);
  });
}

// ---------------- Afaceri ----------------
function bizTab() {
  const d = xBiz;
  if (!d) return xLoading('Se incarca afacerile...');
  const earn = d.list.filter((b) => b.owned).reduce((a, b) => a + b.perHour, 0);
  const stock = d.list.filter((b) => b.owned).reduce((a, b) => a + b.stock, 0);
  return `<div class="xpage">
    <div class="xsum">
      <div><span class="kicker">AFACERI</span><b>${d.owned}<small> / ${d.max}</small></b></div>
      <div><span class="kicker">VENIT PE ORA</span><b class="gold">${xfmt(earn)}$</b></div>
      <div><span class="kicker">IN SEIFURI ACUM</span><b>${xfmt(stock)}$</b></div>
      <p>Afacerile fac bani si cand esti offline, pana se umple seiful. Banii ii iei de la afacere (E la usa). Cand seiful e plin pe jumatate, uneori vin atacatori: ajungi acolo si o aperi.</p>
    </div>
    <div class="xbizgrid">${d.list.map((b, i) => bizCard(b, i)).join('')}</div>
  </div>`;
}
function bizCard(b, i) {
  const c = BIZC[b.id] || '#3DD6F5';
  const pct = b.owned ? Math.min(100, (b.stock / b.cap) * 100) : 0;
  const hours = b.owned && b.perHour > 0 ? Math.max(0, (b.cap - b.stock) / b.perHour) : 0;
  const fill = b.full ? 'Seiful e plin' : `Plin in ${hours >= 1 ? Math.floor(hours) + ' h ' : ''}${Math.round((hours % 1) * 60)} min`;
  const head = `<div class="xbhead"><div class="xbicon">${xic(BIZIC[b.id])}</div><div><span class="kicker" style="color:${c}">${b.owned ? (b.raid ? 'ATACATA ACUM' : 'AFACEREA TA') : b.locked ? 'NIVEL ' + b.level : 'DE VANZARE'}</span><h3>${xesc(b.name)}</h3></div>
    ${b.dirty ? '<em class="xtag">BANI MURDARI</em>' : ''}</div><p class="xperk">${xesc(b.perk)}</p>`;
  if (!b.owned) return `<div class="xbiz ${b.locked ? 'locked' : ''}" style="--bc:${c};--d:${i * 70}ms">${head}
    <div class="xbstats"><div><span>Pret</span><b>${xfmt(b.price)}$</b></div><div><span>Venit</span><b>${xfmt(b.perHour)}$/h</b></div><div><span>Seif</span><b>${xfmt(b.cap)}$</b></div></div>
    <div class="xbbtns"><button class="btn primary" data-xb="buy" data-id="${b.id}" ${b.locked || xBiz.money < b.price ? 'disabled' : ''}>${b.locked ? 'Se deblocheaza la nivelul ' + b.level : 'Cumpara'}</button><button class="ghost" data-xb="gps" data-id="${b.id}">${xic('pin')} GPS</button></div></div>`;
  return `<div class="xbiz own ${b.raid ? 'raid' : ''}" style="--bc:${c};--d:${i * 70}ms">${head}
    <div class="xsafe"><div class="xsafetop"><span>Seiful afacerii</span><b>${xfmt(b.stock)}$<small> / ${xfmt(b.cap)}$</small></b></div>
      <div class="xbar"><i style="width:${pct}%"></i></div>
      <div class="xsafebot"><span>${xfmt(b.perHour)}$ pe ora</span><span>${fill}</span></div></div>
    ${b.raid ? `<div class="xalert">Atacatori la afacere! Mai ai ${Math.floor(b.raid / 60)}:${String(b.raid % 60).padStart(2, '0')} sa ajungi.</div>` : ''}
    <div class="xups">${b.ups.map((u) => `<button class="xup ${u.has ? 'has' : ''}" ${u.has ? 'disabled' : `data-xb="upgrade" data-id="${b.id}" data-up="${u.id}"`} title="${xesc(u.desc)}"><b>${xesc(u.label)}</b><span>${u.has ? 'Cumparat' : xfmt(u.price) + '$'}</span></button>`).join('')}</div>
    <div class="xbbtns">
      <button class="btn primary" data-xb="collect" data-id="${b.id}" ${!b.here || b.stock < 1 ? 'disabled' : ''}>${b.here ? 'Ia ' + xfmt(b.stock) + '$' : 'Banii se iau de la afacere'}</button>
      ${b.id === 'carwash' && b.here ? `<button class="ghost" data-xb="launder" data-id="${b.id}">Spala bani (15%)</button>` : ''}
      <button class="ghost" data-xb="gps" data-id="${b.id}">${xic('pin')} GPS</button>
      <button class="ghost danger" data-xb="sell" data-id="${b.id}" title="Vinzi cu ${xfmt(b.sell)}$">Vinde</button>
    </div></div>`;
}

// ---------------- Echipa ----------------
function crewTab() {
  const d = xCrew;
  if (!d) return xLoading('Se incarca echipa...');
  return `<div class="xpage">
    <div class="xsum">
      <div><span class="kicker">IN ECHIPA</span><b>${d.count}<small> / ${d.max}</small></b></div>
      <div><span class="kicker">STAU CU TINE</span><b>${d.minutes} min</b></div>
      <p>Ii suni si vin langa tine. Lupta cu tine, te ajuta la jafuri si iau o parte din banii murdari. Daca mor, pleaca. Soferul il chemi oricand cu /sofer.</p>
    </div>
    <div class="xcrewgrid">${d.roles.map((r, i) => `<div class="xmember ${r.hired ? 'on' : ''} ${r.locked ? 'locked' : ''}" style="--mc:${CREWC[r.id] || '#3DD6F5'};--d:${i * 80}ms">
      <div class="xmart">${xic(r.id)}<i></i></div>
      <span class="kicker" style="color:var(--mc)">${r.hired ? 'CU TINE · ' + Math.ceil(r.hired / 60) + ' MIN' : r.locked ? 'NIVEL ' + r.level : 'DISPONIBIL'}</span>
      <h3>${xesc(r.label)}</h3>
      <p>${xesc(r.desc)}</p>
      <div class="xmstats"><div><span>Pret</span><b>${xfmt(r.price)}$</b></div><div><span>Ia din jaf</span><b>${r.cut}%</b></div><div><span>Nivel</span><b>${r.level}</b></div></div>
      <div class="xbbtns">${r.hired ? `${r.id === 'driver' ? '<button class="btn primary" data-xcall>Cheama-l</button>' : ''}<button class="ghost danger" data-xfire="${r.id}">Trimite-l acasa</button>`
        : `<button class="btn primary" data-xhire="${r.id}" ${r.locked || d.count >= d.max || d.money < r.price ? 'disabled' : ''}>${r.locked ? 'Nivel ' + r.level : d.count >= d.max ? 'Echipa e plina' : 'Angajeaza'}</button>`}</div>
    </div>`).join('')}</div>
  </div>`;
}

// ---------------- clickuri ----------------
document.addEventListener('click', (e) => {
  if (!big) return;
  const t = (s) => e.target.closest(s);
  if (t('[data-xcr]') && !xRolling) { xSel = t('[data-xcr]').dataset.xcr; xLast = null; return renderBig(); }
  if (t('[data-xopen]') && !xRolling) { t('[data-xopen]').disabled = true; return post('crateAct', { act: 'open', id: xSel }); }
  if (t('[data-xbuy]') && !xRolling) return post('crateAct', { act: 'buy', id: xSel, n: Number(t('[data-xbuy]').dataset.xbuy) });
  const b = t('[data-xb]');
  if (b && !b.disabled) {
    const act = b.dataset.xb;
    if (act === 'sell' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Sigur?'; b.classList.add('sure'); return; }
    post('bizAct', { act, id: b.dataset.id, up: b.dataset.up || '' });
    return;
  }
  if (t('[data-xhire]')) return post('crewHire', { id: t('[data-xhire]').dataset.xhire });
  if (t('[data-xfire]')) return post('crewDismiss', { id: t('[data-xfire]').dataset.xfire });
  if (t('[data-xcall]')) return post('crewCall');
});
// nu inchide meniul in timp ce se invarte rola
document.addEventListener('keydown', (e) => { if (xRolling && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  const on = (tab) => big && big.tab === tab && $('big').classList.contains('show');
  switch (type) {
    case 'hubTab': if (big) { big.tab = d; renderBig(); } break;
    case 'crates': xCrates = d; if (on('crates') && !xRolling) renderBig(); break;
    case 'crateRoll': crateRoll(d); break;
    case 'bizMenu': xBiz = d; if (on('business')) renderBig(); break;
    case 'crewMenu': xCrew = d; if (on('crew')) renderBig(); break;
    case 'bizRaid': {
      const el = $('xraid');
      if (!d || !d.on) { el.classList.remove('show'); break; }
      el.classList.add('show');
      el.innerHTML = `<span class="kicker">AFACEREA TA E ATACATA</span><b>${xesc(d.name)}</b><div><span>${d.alive} / ${d.total} atacatori</span><em>${Math.floor(d.left / 60)}:${String(d.left % 60).padStart(2, '0')}</em></div>`;
      break;
    }
  }
});

// ---------------- /carcheck: verificarea masinilor din mod-uri ----------------
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  if (type !== 'carcheck') return;
  const el = $('carcheck');
  if (!d || !d.on) { el.classList.remove('show'); return; }
  el.classList.add('show');
  const tag = d.mark === 'ok' ? '<em class="ok">BUNA</em>' : d.mark === 'bad' ? '<em class="bad">STRICATA</em>' : '<em>NEVERIFICATA</em>';
  el.innerHTML = `<div class="cchead"><span class="kicker">VERIFICAREA MASINILOR · ${d.i} / ${d.total} · ${d.done} marcate</span><button class="ghost" data-cc="exit">Iesi · ESC</button></div>
    <h2>${xesc(d.model)} ${tag}</h2><p>${xesc(d.title)} · resursa ${xesc(d.res)}</p>
    ${d.problem ? `<div class="xalert">${xesc(d.problem)}</div>` : '<p class="cchint">Uita-te la texturi (alb sau carouri = lipsa), roti, geamuri, lumini. Usile: butonul de jos.</p>'}
    <div class="ccbtns"><button class="ghost" data-cc="prev">◀ Inapoi</button><button class="ghost" data-cc="door">Usi</button>
      <button class="btn primary" data-cc="ok">Buna · 1</button><button class="ghost danger" data-cc="bad">Stricata · 2</button>
      ${d.mark ? '<button class="ghost" data-cc="clear">Sterge marcajul</button>' : ''}<button class="ghost" data-cc="next">Urmatoarea ▶</button></div>`;
});
document.addEventListener('click', (e) => { const b = e.target.closest('[data-cc]'); if (b) post('carcheckAct', { act: b.dataset.cc }); });
document.addEventListener('keydown', (e) => {
  if (!$('carcheck').classList.contains('show')) return;
  const k = { '1': 'ok', '2': 'bad', ArrowRight: 'next', ArrowLeft: 'prev', Escape: 'exit' }[e.key];
  if (k) { e.preventDefault(); post('carcheckAct', { act: k }); }
});
