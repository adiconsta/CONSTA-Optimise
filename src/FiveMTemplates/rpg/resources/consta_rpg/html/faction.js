// CONSTA RPG Fun 0.11.0 – factiuni: pagina din meniul M (aplicari, membri, MDT), garaj de serviciu,
// amenda / jail, perchezitie, laborator, dispecerat, timpul de inchisoare
let facD = null, facAsked = false, facSel = null, mdtRes = null, facSub = 'mdt';
function factionEnsure() { if (!facAsked) { facAsked = true; post('factionInfo'); } }
const ago3 = (t) => { const s = Math.max(0, Math.floor(Date.now() / 1000 - t)); return s < 60 ? 'acum' : s < 3600 ? Math.floor(s / 60) + ' min' : Math.floor(s / 3600) + ' h'; };

function factionTab(d) {
  const f = facD;
  if (!f) return '<div class="hcard"><h3>Se incarca…</h3></div>';
  if (!f.mine) {
    facSel = facSel || (f.factions[0] && f.factions[0].id);
    return `<div class="fcards">${f.factions.map((x) => `<div class="fcard ${x.id === facSel ? 'on' : ''}" data-fsel="${x.id}" style="--fc:${x.color}">
        <span class="kicker" style="color:${x.color}">${esc(x.short)}</span><h2>${esc(x.label)}</h2>
        <p>${x.id === 'police' ? 'Patrulare, opriri in trafic, urmariri si raspuns la apelurile 112.' : 'Anchete: probe la locul faptei, laborator, filaj si razii.'}</p>
        <div class="fmeta"><span>${x.members}/${x.max} membri</span><span>${x.online} la duty</span><span>Nivel minim ${x.minLevel}</span></div>
        <div class="franks">${x.ranks.map((r, i) => `<em>${i + 1}. ${esc(r)}</em>`).join('')}</div></div>`).join('')}</div>
      ${(() => { const x = f.factions.find((y) => y.id === facSel); if (!x) return '';
        if (x.applied) return `<div class="hcard"><span class="kicker">APLICARE TRIMISA</span><h3>Astepti raspunsul de la ${esc(x.label)}</h3><p>Primesti raspunsul in aplicatia Mesaje de pe telefon.</p></div>`;
        const ok = f.level >= x.minLevel && x.members < x.max;
        return `<div class="hcard big"><span class="kicker">APLICA LA ${esc(x.label).toUpperCase()}</span>
          <p>Azi s-au acceptat <b>${x.today}/${x.perDay}</b> persoane (limita pe zi). Liderii decid; raspunsul vine pe telefon.</p>
          <label class="hlab">De ce vrei sa intri?<textarea id="fText" maxlength="400" rows="4" placeholder="Spune-ne putin despre tine si ce vrei sa faci in ${esc(x.label)}."></textarea></label>
          <label class="hlab">Cand esti activ?<input id="fHours" maxlength="60" placeholder="ex: seara, 19-23, weekend"></label>
          <button class="btn primary" data-fapply="${x.id}" ${ok ? '' : 'disabled'}>${f.level < x.minLevel ? 'Iti trebuie nivelul ' + x.minLevel : x.members >= x.max ? 'Factiunea e plina' : 'Trimite aplicarea'}</button></div>`; })()}`;
  }
  const m = f.mine;
  const tabs = [['mdt', 'Apeluri 112'], ['search', 'Cautare MDT'], ['members', 'Membri']].concat(m.leader ? [['apps', `Aplicari (${m.apps.length})`]] : []);
  let body = '';
  if (facSub === 'mdt') body = `<div class="flist">${(m.calls || []).map((c) => `<div class="fcall ${c.kind === 'panic' ? 'panic' : ''}"><div><b>${esc(c.title)}</b><span>${esc(c.desc || '')}${c.plate ? ' · placuta ' + esc(c.plate) : ''} · ${ago3(c.t)}</span></div><button class="btn ghost" data-fgps="${c.x},${c.y}">GPS</button></div>`).join('') || '<p class="muted">Niciun apel inca. Cand un martor suna la 112, apelul apare aici si pe harta.</p>'}</div>`;
  if (facSub === 'search') body = `<div class="fsearch"><input id="mdtQ" placeholder="Nume, @cont sau placuta (ex: ADI 777)"><button class="btn primary" data-mdt>Cauta</button></div>
      <div class="flist">${(mdtRes || []).map((r) => `<div class="fres"><span class="kicker">${esc(r.kind).toUpperCase()}</span><b>${esc(r.title)}</b><span class="muted">${esc(r.sub)}</span>
        <div class="frec">${(r.record || []).slice(0, 8).map((x) => `<em>${esc(x.kind)}${x.amount ? ' ' + fmt(x.amount) + '$' : ''}${x.minutes ? ' ' + x.minutes + ' min' : ''} · ${esc(x.text || '')} · ${ago3(x.t)}</em>`).join('') || '<em>Cazier curat</em>'}</div></div>`).join('') || (mdtRes ? '<p class="muted">Nimic gasit.</p>' : '')}</div>`;
  if (facSub === 'members') body = `<div class="flist">${m.members.map((x) => `<div class="fmem"><span class="dot ${x.online ? 'on' : ''}"></span><b>${esc(x.name)}</b><span class="frk">${esc(x.rankName)}</span>${x.duty ? '<em class="fduty">LA DUTY</em>' : '<em></em>'}
      ${m.leader && x.rank < m.ranks.length ? `<div class="cmb"><button data-fmem="up" data-acc="${esc(x.acc)}">Promoveaza</button><button data-fmem="down" data-acc="${esc(x.acc)}">Retrogradeaza</button><button class="del" data-fmem="kick" data-acc="${esc(x.acc)}">Scoate</button></div>` : '<div></div>'}</div>`).join('')}</div>`;
  if (facSub === 'apps') body = `<div class="flist">${m.apps.map((a) => `<div class="fapp"><div><b>${esc(a.name)}</b><span class="muted">@${esc(a.acc)} · nivel ${a.level} · ${Math.floor((a.playtime || 0) / 3600)}h pe server · ${ago3(a.t)}</span><p>${esc(a.text)}</p><em>Activ: ${esc(a.hours)}</em></div>
      <div class="fbtns"><button class="btn primary" data-fdec="1" data-acc="${esc(a.acc)}">Accepta</button><button class="btn ghost" data-fdec="0" data-acc="${esc(a.acc)}">Refuza</button></div></div>`).join('') || '<p class="muted">Nicio aplicare in asteptare.</p>'}</div>`;
  return `<div class="fhead" style="--fc:${m.color}"><div><span class="kicker" style="color:${m.color}">${esc(m.label).toUpperCase()}</span><h2>${esc(m.rankName)}</h2>
      <span class="muted">Duty la sectie (marcata pe harta) · /r radio · /panica · Z si click pe jucatori: catuse, perchezitie, amenda, jail</span></div>
      <div class="ftabs">${tabs.map(([k, n]) => `<button class="${k === facSub ? 'on' : ''}" data-fsub="${k}">${n}</button>`).join('')}</div></div>${body}`;
}

function modal(html) { $('facModal').innerHTML = `<div class="atmcard fmodal">${html}</div>`; $('facModal').classList.add('show'); }
function closeModal(send) { $('facModal').classList.remove('show'); $('facModal').innerHTML = ''; if (send) post('modalClose'); }

document.addEventListener('click', (e) => {
  const el = (q) => e.target.closest(q);
  if (big && big.tab === 'faction') {
    if (el('[data-fsel]')) { facSel = el('[data-fsel]').dataset.fsel; return renderBig(); }
    if (el('[data-fapply]') && !el('[data-fapply]').disabled) { post('factionApply', { id: el('[data-fapply]').dataset.fapply, text: $('fText').value, hours: $('fHours').value }); return; }
    if (el('[data-fsub]')) { facSub = el('[data-fsub]').dataset.fsub; return renderBig(); }
    if (el('[data-fgps]')) { const [x, y] = el('[data-fgps]').dataset.fgps.split(',').map(Number); post('dispatchGps', { x, y }); return; }
    if (el('[data-mdt]')) { const q = $('mdtQ').value.trim(); if (q) post('mdtSearch', { q }); return; }
    if (el('[data-fdec]')) return post('factionDecide', { id: facD.mine.id, acc: el('[data-fdec]').dataset.acc, accept: el('[data-fdec]').dataset.fdec === '1' });
    if (el('[data-fmem]')) return post('factionMember', { acc: el('[data-fmem]').dataset.acc, act: el('[data-fmem]').dataset.fmem });
  }
  if (el('#facModal [data-fclose]')) return closeModal(true);
  const v = el('#facModal [data-fveh]'); if (v) { closeModal(false); post('facVehicle', { model: v.dataset.fveh }); return; }
  const sz = el('#facModal [data-seize]'); if (sz) { post('copSeize', { target: Number(sz.dataset.t), what: sz.dataset.seize, n: Number(sz.dataset.n || 1) }); sz.disabled = true; sz.textContent = 'Confiscat'; return; }
  if (el('#facModal [data-copok]')) {
    const m = $('facModal').dataset;
    const amount = Number($('copAmt').value) || 0; const reason = $('copWhy').value.trim();
    if (amount < 1 || !reason) return;
    closeModal(false); post('copSubmit', { target: Number(m.target), kind: m.kind, amount, reason }); return;
  }
  const g = el('.dispcard [data-dgps]'); if (g) { const [x, y] = g.dataset.dgps.split(',').map(Number); post('dispatchGps', { x, y }); g.closest('.dispcard').remove(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('facModal').classList.contains('show')) closeModal(true); });

let jailT = null, jailLeft = 0;
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'factionData': facD = d; if (big && big.tab === 'faction') renderBig(); break;
    case 'big': facAsked = false; mdtRes = null; break;
    case 'mdtResult': mdtRes = d; if (big && big.tab === 'faction') renderBig(); break;
    case 'facGarage':
      modal(`<span class="kicker">GARAJ DE SERVICIU</span><h2>${esc(d.label)}</h2><div class="fveh">${d.vehicles.map((v) => `<button data-fveh="${esc(v.model)}" ${d.rank >= v.rank ? '' : 'disabled'}><b>${esc(v.label)}</b><span>${d.rank >= v.rank ? esc(v.model) : 'gradul ' + v.rank}</span></button>`).join('')}</div><button class="ghost" data-fclose>Inchide</button>`);
      break;
    case 'copPrompt':
      $('facModal').dataset.target = d.target; $('facModal').dataset.kind = d.kind;
      modal(`<span class="kicker">${d.kind === 'jail' ? 'INCHISOARE' : 'AMENDA'}</span><h2>${esc(d.name)}</h2>
        <label class="hlab">${d.kind === 'jail' ? 'Minute (maxim ' + d.max + ')' : 'Suma ($)'}<input id="copAmt" type="number" min="1" max="${d.kind === 'jail' ? d.max : 50000}" value="${d.kind === 'jail' ? 5 : 500}"></label>
        <label class="hlab">Motiv<input id="copWhy" maxlength="80" placeholder="ex: jaf armat, viteza"></label>
        <div class="atmbtn"><button class="btn primary" data-copok>${d.kind === 'jail' ? 'Trimite la inchisoare' : 'Da amenda'}</button><button class="ghost" data-fclose>Renunta</button></div>`);
      setTimeout(() => $('copWhy') && $('copWhy').focus(), 50);
      break;
    case 'frisk':
      modal(`<span class="kicker">PERCHEZITIE</span><h2>${esc(d.name)}</h2><p class="atmmsg">Cash la el: ${fmt(d.cash)}$</p>
        <div class="flist" style="max-height:420px;overflow:auto">${d.weapons.map((w) => `<div class="fmem"><b>${esc(w.label)}</b><span class="frk">${esc(w.r)}</span><em></em><button class="btn ghost" data-seize="weapon" data-n="${w.id}" data-t="${d.target}">Confisca</button></div>`).join('')}
        ${d.inv.map((i) => `<div class="fmem"><b>${esc(i.label)}</b><span class="frk">x${i.n}</span><em></em><button class="btn ghost" data-seize="${esc(i.id)}" data-n="${i.n}" data-t="${d.target}">Confisca</button></div>`).join('') || ''}</div>
        <button class="ghost" data-fclose>Gata</button>`);
      break;
    case 'labResult':
      modal(`<span class="kicker">LABORATOR · BRIGADA DE DETECTIVI</span><h2>Rezultatele analizei</h2><div class="flist">${d.map((r) => `<div class="fres"><b>${esc(r.weapon)}</b><span class="muted">Tras ${ago3(r.when)}</span><span>Suspect: <b class="gold">${esc(r.who)}</b></span></div>`).join('')}</div><button class="ghost" data-fclose>Inchide</button>`);
      break;
    case 'dispatch': {
      const c = document.createElement('div');
      c.className = 'dispcard' + (d.kind === 'panic' ? ' panic' : '');
      c.innerHTML = `<span class="kicker">112 · DISPECERAT</span><b>${esc(d.title)}</b><span>${esc(d.desc || '')}${d.plate ? ' · placuta ' + esc(d.plate) : ''}</span><em>GPS: meniul M › Factiune · MDT</em>`;
      $('dispatchFeed').prepend(c); setTimeout(() => c.remove(), 30000);
      if (facD && facD.mine) { facD.mine.calls = [d, ...(facD.mine.calls || [])].slice(0, 25); }
      break;
    }
    case 'jail':
      clearInterval(jailT);
      if (!d) { $('jailBox').classList.remove('show'); break; }
      jailLeft = d.secs;
      if (d.reason) $('jailBox').dataset.reason = d.reason;
      $('jailBox').classList.add('show');
      const draw = () => { $('jailBox').innerHTML = `<span class="kicker">INCHISOARE · BOLINGBROKE</span><b>${Math.floor(jailLeft / 60)}:${String(Math.max(0, jailLeft % 60)).padStart(2, '0')}</b><span>${esc($('jailBox').dataset.reason || '')} · munceste in curte ca sa iesi mai repede</span>`; };
      draw(); jailT = setInterval(() => { jailLeft = Math.max(0, jailLeft - 1); draw(); }, 1000);
      break;
  }
});
