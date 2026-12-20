// CONSTA RPG Fun 0.14.0 – cutii speciale (rola), afaceri, echipa NPC, bara de atac la afacere
const xfmt = (n) => Math.floor(Number(n) || 0).toLocaleString('ro-RO').replace(/\u00a0/g, '.');
const xesc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RARC = { Comun: '#A9B4C6', Rar: '#4D9DFF', Epic: '#B47CFF', Legendar: '#FFC24B' };
const XIC = {
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  gun: '<path d="M3 9h15l2 2v2h-6l-1 3h-3l1-3H3z"/>',
  car: '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.5 6.4 20.4l1.1-6.3L3 9.7l6.2-.9z"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
};
const xic = (k) => `<svg viewBox="0 0 24 24">${XIC[k] || XIC.box}</svg>`;
let xLast = null, xCrates = null, xSel = null, xRolling = false, xBiz = null, xBizSel = null, xCrew = null;
const xWin = (id) => document.getElementById(id);

function xCloseAll(notify) {
  ['xcrates', 'xbiz', 'xcrew'].forEach((id) => xWin(id).classList.remove('show'));
  xRolling = false;
  if (notify) post('extraClose');
}

// ---------------- cutii ----------------
function cratesRender() {
  const d = xCrates; if (!d) return;
  if (!xSel || !d.crates.find((c) => c.id === xSel)) xSel = (d.crates.find((c) => c.have > 0) || d.crates[0]).id;
  const c = d.crates.find((x) => x.id === xSel);
  xWin('xcrates').innerHTML = `<div class="xwin">
    <div class="xhead"><div><span class="kicker">CUTII SPECIALE</span><h1>Deschide o cutie</h1></div>
      <div class="xright"><span class="moneytag">${xfmt(d.money)}$</span><button class="ghost" data-xclose>Inchide · ESC</button></div></div>
    <div class="xcrbody">
      <div class="xcrlist">${d.crates.map((k) => `<button class="xcr ${k.id === xSel ? 'sel' : ''}" data-xcr="${k.id}" style="--cc:${k.color}">
        <div class="xcrbox">${xic('box')}</div><div><b>${xesc(k.label)}</b><span>${k.price > 0 ? xfmt(k.price) + '$' : 'Doar castigata'}</span></div><em>${k.have}</em></button>`).join('')}</div>
      <div class="xcrmain" style="--cc:${c.color}">
        <div class="xreelwrap"><div class="xreel" id="xreel">${c.rewards.concat(c.rewards).slice(0, 9).map((r) => xcard(r)).join('')}</div><i class="xmark"></i></div>
        <div class="xcrinfo"><h2>${xesc(c.label)}</h2><p>${xesc(c.desc)}</p>
          <div class="xcract">
            <button class="primary big" data-xopen ${c.have < 1 ? 'disabled' : ''}>Deschide${c.have > 0 ? ` · ai ${c.have}` : ''}</button>
            ${c.price > 0 ? `<button class="ghost" data-xbuy="1">Cumpara 1 · ${xfmt(c.price)}$</button><button class="ghost" data-xbuy="5">Cumpara 5 · ${xfmt(c.price * 5)}$</button>` : ''}
          </div>
          <div id="xresult"></div>
        </div>
        <div class="xodds"><span class="kicker">CE POATE IESI</span><div>${c.rewards.map((r) => `<div class="xodd" style="--rc:${RARC[r.rar]}"><i></i><b>${xesc(r.label)}</b><span>${xesc(r.sub)}</span><em>${r.chance}%</em></div>`).join('')}</div></div>
      </div>
    </div></div>`;
  // dupa o deschidere ramane rola oprita pe castig si rezultatul (si cand se actualizeaza numarul de cutii)
  if (xLast && xLast.crate === xSel && !xRolling) {
    const reel = $('xreel');
    reel.innerHTML = xLast.reel; reel.style.transition = 'none'; reel.style.transform = xLast.transform;
    $('xresult').innerHTML = xLast.result;
  }
}
function xcard(r) { return `<div class="xcard" style="--rc:${RARC[r.rar] || '#A9B4C6'}">${xic(r.icon)}<b>${xesc(r.label)}</b><span>${xesc(r.sub)}</span><i>${xesc(r.rar)}</i></div>`; }

function crateRoll(d) {
  xWin('xcrates').classList.add('show');
  if (!xCrates) { xCrates = { crates: [{ id: d.crate, label: d.label, color: d.color, price: 0, desc: '', have: 0, rewards: [] }], money: 0 }; }
  xSel = d.crate; xLast = null; cratesRender();
  xRolling = true;
  const reel = $('xreel');
  reel.innerHTML = d.reel.map((r) => xcard(r)).join('');
  reel.style.transition = 'none';
  reel.style.transform = 'translateX(0px)';
  const res = $('xresult'); if (res) res.innerHTML = '<div class="xrolling">Se invarte...</div>';
  document.querySelectorAll('[data-xopen],[data-xbuy],[data-xcr]').forEach((b) => (b.disabled = true));
  requestAnimationFrame(() => {
    const card = reel.children[0];
    const w = card.getBoundingClientRect().width + 12;
    const view = reel.parentElement.getBoundingClientRect().width;
    const target = (d.win - 1) * w - view / 2 + w / 2 + (Math.random() * 0.6 - 0.3) * w;
    reel.getBoundingClientRect();
    reel.style.transition = 'transform 6s cubic-bezier(.08,.6,.12,1)';
    reel.style.transform = `translateX(${-target}px)`;
    // clic la fiecare cartonas trecut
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
      if (r) r.innerHTML = `<div class="xwon" style="--rc:${RARC[d.rar]}"><span class="kicker">AI CASTIGAT · ${xesc(d.rar).toUpperCase()}</span><b>${xesc(d.text)}</b></div>`;
      xLast = { crate: d.crate, reel: reel.innerHTML, transform: reel.style.transform, result: r ? r.innerHTML : '' };
      document.querySelectorAll('[data-xbuy],[data-xcr]').forEach((b) => (b.disabled = false));
    }, 6200);
  });
}

// ---------------- afaceri ----------------
function bizRender() {
  const d = xBiz; if (!d) return;
  if (!xBizSel || !d.list.find((b) => b.id === xBizSel)) xBizSel = (d.list.find((b) => b.here) || d.list.find((b) => b.owned) || d.list[0]).id;
  const b = d.list.find((x) => x.id === xBizSel);
  const pct = b.owned ? Math.min(100, (b.stock / b.cap) * 100) : 0;
  const hours = b.owned && b.perHour > 0 ? Math.max(0, (b.cap - b.stock) / b.perHour) : 0;
  xWin('xbiz').innerHTML = `<div class="xwin">
    <div class="xhead"><div><span class="kicker">AFACERILE MELE · ${d.owned} / ${d.max}</span><h1>Afaceri</h1></div>
      <div class="xright"><span class="moneytag">${xfmt(d.money)}$</span><button class="ghost" data-xclose>Inchide · ESC</button></div></div>
    <div class="xbizbody">
      <div class="xbizlist">${d.list.map((x) => `<button class="xbz ${x.id === xBizSel ? 'sel' : ''} ${x.owned ? 'own' : ''}" data-xbz="${x.id}">
        <b>${xesc(x.name)}</b><span>${x.owned ? `${xfmt(x.stock)}$ / ${xfmt(x.cap)}$${x.raid ? ' · <em class="bad">ATACATA</em>' : x.full ? ' · <em>PLIN</em>' : ''}` : x.locked ? `Nivel ${x.level}` : xfmt(x.price) + '$'}</span>
        ${x.owned ? `<i class="xmini"><i style="width:${Math.min(100, (x.stock / x.cap) * 100)}%"></i></i>` : ''}</button>`).join('')}</div>
      <div class="xbizmain">
        <div class="xbizhero ${b.dirty ? 'dirty' : ''}"><span class="kicker">${b.owned ? 'AFACEREA TA' : b.locked ? 'BLOCATA · NIVEL ' + b.level : 'DE VANZARE'}</span><h2>${xesc(b.name)}</h2><p>${xesc(b.perk)}</p></div>
        ${b.owned ? `
        <div class="xsafe"><div class="xsafetop"><span>Seiful afacerii</span><b>${xfmt(b.stock)}$ <small>/ ${xfmt(b.cap)}$</small></b></div>
          <div class="xbar"><i style="width:${pct}%"></i></div>
          <div class="xsafebot"><span>${xfmt(b.perHour)}$ pe ora${b.dirty ? ' (bani murdari)' : ''}</span><span>${b.full ? 'Plin: ia banii ca sa continue' : 'Se umple in ' + (hours >= 1 ? Math.floor(hours) + ' h ' : '') + Math.round((hours % 1) * 60) + ' min'}</span></div></div>
        ${b.raid ? `<div class="xalert">Afacerea e atacata! Ai ${Math.floor(b.raid / 60)}:${String(b.raid % 60).padStart(2, '0')} sa ajungi acolo.</div>` : ''}
        <div class="xrow">
          <button class="primary big" data-xb="collect" ${!b.here || b.stock < 1 ? 'disabled' : ''}>${b.here ? 'Ia banii · ' + xfmt(b.stock) + '$' : 'Banii se iau de la afacere'}</button>
          ${b.id === 'carwash' && b.here ? '<button class="ghost" data-xb="launder">Spala bani murdari (15%)</button>' : ''}
          <button class="ghost" data-xb="gps">GPS</button>
        </div>
        <span class="kicker" style="margin-top:6px">UPGRADE-URI</span>
        <div class="xups">${b.ups.map((u) => `<div class="xup ${u.has ? 'has' : ''}"><b>${xesc(u.label)}</b><span>${xesc(u.desc)}</span>${u.has ? '<em>Cumparat</em>' : `<button class="ghost" data-xb="upgrade" data-up="${u.id}">${xfmt(u.price)}$</button>`}</div>`).join('')}</div>
        <button class="ghost danger small" data-xb="sell">Vinde afacerea · ${xfmt(b.sell)}$</button>`
      : `<div class="xstats"><div><span>Pret</span><b>${xfmt(b.price)}$</b></div><div><span>Venit</span><b>${xfmt(b.perHour)}$ / ora</b></div><div><span>Seif</span><b>${xfmt(b.cap)}$</b></div></div>
        <p class="xnote">Face bani si cand esti offline, pana se umple seiful. Cand e plin pe jumatate, uneori e atacata: ajungi acolo si o aperi, altfel pierzi o parte.</p>
        <div class="xrow"><button class="primary big" data-xb="buy" ${b.locked || d.money < b.price ? 'disabled' : ''}>${b.locked ? 'Nivel ' + b.level : 'Cumpara · ' + xfmt(b.price) + '$'}</button><button class="ghost" data-xb="gps">GPS</button></div>`}
      </div>
    </div></div>`;
}

// ---------------- echipa ----------------
function crewRender() {
  const d = xCrew; if (!d) return;
  xWin('xcrew').innerHTML = `<div class="xwin narrow">
    <div class="xhead"><div><span class="kicker">ECHIPA MEA · ${d.count} / ${d.max}</span><h1>Oamenii tai</h1></div>
      <div class="xright"><span class="moneytag">${xfmt(d.money)}$</span><button class="ghost" data-xclose>Inchide · ESC</button></div></div>
    <p class="xnote">Ii suni si vin la tine. Stau ${d.minutes} de minute, lupta langa tine si iau o parte din banii murdari de la jafuri. Daca mor, pleaca.</p>
    <div class="xcrewgrid">${d.roles.map((r) => `<div class="xmember ${r.hired ? 'on' : ''} ${r.locked ? 'locked' : ''}">
      <div class="xmtop"><b>${xesc(r.label)}</b>${r.hired ? `<em>Cu tine · ${Math.ceil(r.hired / 60)} min</em>` : r.locked ? `<em>Nivel ${r.level}</em>` : ''}</div>
      <p>${xesc(r.desc)}</p>
      <div class="xmfoot"><span>${xfmt(r.price)}$ · ia ${r.cut}%</span>
      ${r.hired ? `${r.id === 'driver' ? '<button class="ghost" data-xcall>Cheama-l</button>' : ''}<button class="ghost danger" data-xfire="${r.id}">Trimite acasa</button>`
        : `<button class="primary" data-xhire="${r.id}" ${r.locked || d.count >= d.max || d.money < r.price ? 'disabled' : ''}>Angajeaza</button>`}</div></div>`).join('')}</div></div>`;
}

let raidBar = null;
document.addEventListener('click', (e) => {
  const t = (s) => e.target.closest(s);
  if (t('[data-xclose]')) return xCloseAll(true);
  if (t('[data-xcr]') && !xRolling) { xSel = t('[data-xcr]').dataset.xcr; xLast = null; return cratesRender(); }
  if (t('[data-xopen]') && !xRolling) { t('[data-xopen]').disabled = true; return post('crateAct', { act: 'open', id: xSel }); }
  if (t('[data-xbuy]') && !xRolling) return post('crateAct', { act: 'buy', id: xSel, n: Number(t('[data-xbuy]').dataset.xbuy) });
  if (t('[data-xbz]')) { xBizSel = t('[data-xbz]').dataset.xbz; return bizRender(); }
  const b = t('[data-xb]');
  if (b && !b.disabled) {
    const act = b.dataset.xb;
    if (act === 'sell' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Sigur? Apasa iar ca sa vinzi'; return; }
    post('bizAct', { act, id: xBizSel, up: b.dataset.up || '' });
    if (act === 'gps' || act === 'launder') xCloseAll(act === 'gps');
    return;
  }
  if (t('[data-xhire]')) return post('crewHire', { id: t('[data-xhire]').dataset.xhire });
  if (t('[data-xfire]')) return post('crewDismiss', { id: t('[data-xfire]').dataset.xfire });
  if (t('[data-xcall]')) { xCloseAll(false); return post('crewCall'); }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || xRolling) return;
  if (['xcrates', 'xbiz', 'xcrew'].some((id) => xWin(id).classList.contains('show'))) { e.preventDefault(); xCloseAll(true); }
});

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'cratesOpen': xCloseAll(false); xWin('xcrates').classList.add('show'); if (xCrates) cratesRender(); break;
    case 'crates': xCrates = d; if (!xRolling && xWin('xcrates').classList.contains('show')) cratesRender(); break;
    case 'crateRoll': crateRoll(d); break;
    case 'bizMenu': xBiz = d; xCloseAll(false); xWin('xbiz').classList.add('show'); bizRender(); break;
    case 'crewMenu': xCrew = d; xCloseAll(false); xWin('xcrew').classList.add('show'); crewRender(); break;
    case 'bizRaid': {
      const el = xWin('xraid');
      if (!d || !d.on) { el.classList.remove('show'); break; }
      el.classList.add('show');
      el.innerHTML = `<span class="kicker">AFACEREA TA E ATACATA</span><b>${xesc(d.name)}</b><div><span>${d.alive} / ${d.total} atacatori</span><em>${Math.floor(d.left / 60)}:${String(d.left % 60).padStart(2, '0')}</em></div>`;
      break;
    }
    case 'close': xCloseAll(false); break;
  }
});
