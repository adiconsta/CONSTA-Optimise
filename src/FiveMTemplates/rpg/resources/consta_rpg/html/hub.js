// CONSTA RPG Fun 0.9.0 – meniul M pe tot ecranul: Acasa, Contul meu, Setari, Taste + bara de sus
let hubPortrait = null, hubAcc = null, hubSet = null, hubKeyQ = '', hubPwMsg = '';
const HIC = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4z"/>',
  star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.5 6.4 20.4l1.1-6.3L3 9.7l6.2-.9z"/>',
  users: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0 1 12 0M14 20a4.5 4.5 0 0 1 8 0"/>',
  pin: '<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.5"/>',
  cart: '<path d="M3 4h2l2.5 11h10L20 7H6.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  bag: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  shield2: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  key: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18M12 8S10 3 7.5 4.5 9 8 12 8zm0 0s2-5 4.5-3.5S15 8 12 8z"/>',
  brief: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
};
const hic = (k) => `<svg viewBox="0 0 24 24">${HIC[k] || HIC.home}</svg>`;
document.querySelectorAll('[data-ic]').forEach((i) => { i.innerHTML = hic(i.dataset.ic); });

const hm = (s) => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${m}m` : `${m}m`; };
const dateRo = (t) => { if (!t) return '-'; const d = new Date(t * 1000); return d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }); };
const RANKN = { owner: 'OWNER', admin: 'ADMIN', moderator: 'MOD', helper: 'STAFF' };

// ---------------- bara de sus (mereu) ----------------
function hubTop(d) {
  const pct = Math.min(100, (d.xp / Math.max(1, d.need)) * 100);
  const home = !big || big.tab === 'profile';
  const tabName = ((document.querySelector('.bt.on span') || {}).textContent || '').replace(' · MDT', '');
  $('bTop').innerHTML = `<div class="btl"><span class="kicker">${esc(home ? 'BINE AI VENIT' : 'MENIU · ' + (d.name || '')).toUpperCase()}</span><h1>${esc(home ? d.name || '' : tabName)}</h1></div>
    <div class="btr">
      <div class="bchip lvl"><div class="lring" style="--p:${pct}"><b>${d.level}</b></div><div><span>NIVEL</span><b>${fmt(d.xp)} / ${fmt(d.need)} XP</b></div></div>
      <div class="bchip">${hic('cash')}<div><span>CASH</span><b class="gold">${fmt(d.money)}$</b></div></div>
      <div class="bchip">${hic('bank')}<div><span>BANCA</span><b>${fmt(d.bank)}$</b></div></div>
      <div class="bchip">${hic('clock')}<div><span>AZI</span><b>${hm(d.playToday)}</b></div></div>
    </div>`;
}

// ---------------- Acasa ----------------
function countUp() {
  document.querySelectorAll('#bMain [data-count]').forEach((el) => {
    const to = Number(el.dataset.count) || 0; const t0 = performance.now(); const dur = 900;
    const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 3)))) + (el.dataset.suf || ''); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
function homeTab(d) {
  const st = d.stats || {};
  const tier = d.bp ? d.bp.tier : 0;
  const stats = [['Misiuni', st.missions], ['Curse', st.races], ['Arene', st.arenas], ['Arene castigate', st.arenaWins], ['Raiduri', st.raids], ['Lazi', st.drops],
    ['Eliminari', st.kills], ['Morti', st.deaths], ['Masini', (d.vehicles || []).length], ['Arme', (d.weapons || []).length], ['Case', Object.keys(d.houses || {}).length], ['Treapta BP', tier]];
  const rank = d.rank ? `<span class="hbadge r-${d.rank}">${RANKN[d.rank] || d.rank}</span>` : '';
  return `<div class="hhero">
      <div class="hpic">${hubPortrait ? `<img src="${hubPortrait}" onerror="this.remove()">` : ''}<div class="hpicfb">${esc((d.name || '?').slice(0, 1))}</div></div>
      <div class="hinfo"><div class="hbadges">${rank}${d.clanTag ? `<span class="hbadge clan">[${esc(d.clanTag)}]</span>` : ''}${d.title ? `<span class="hbadge title">${esc(d.title)}</span>` : ''}</div>
        <h2>${esc(d.name)}</h2><span class="muted">@${esc(d.account || '')} · cont din ${dateRo(d.created)}</span>
        <div class="hxp"><div style="width:${Math.min(100, (d.xp / Math.max(1, d.need)) * 100)}%"></div></div>
        <span class="muted">${fmt(d.need - d.xp)} XP pana la nivelul ${d.level + 1}</span>
        <div class="hacts"><button class="btn primary" data-x="creator">Schimba aspectul</button><button class="ghost" data-bt="inventory">Inventar · I</button><button class="ghost" data-hgo="settings">Setari</button></div>
      </div>
      <div class="htime"><span class="kicker">TIMP PE SERVER</span>
        <div class="tbig"><b>${hm(d.playtime)}</b><span>in total</span></div>
        <div class="trow"><div><span>Azi</span><b>${hm(d.playToday)}</b></div><div><span>Sesiunea asta</span><b>${hm(d.session)}</b></div></div>
      </div>
    </div>
    <div class="hgrid">
      <div class="hcard ${d.dailyReady ? 'acc' : ''}"><span class="kicker">RECOMPENSA ZILNICA</span><h3>${d.dailyReady ? 'E gata de luat!' : 'Ai luat-o azi'}</h3><p>Seria ta: <b>${d.streak || 0}</b> ${d.streak === 1 ? 'zi' : 'zile'}. In ziua 7 primesti o Cutie misterioasa.</p>
        <button class="btn primary" data-x="daily" ${d.dailyReady ? '' : 'disabled'}>${d.dailyReady ? 'Ridica recompensa' : 'Revino maine'}</button></div>
      <div class="hcard"><span class="kicker">ACTIV ACUM</span><h3>${d.boost > 0 ? 'Booster XP x2' : 'Niciun booster'}</h3><p>${d.boost > 0 ? `Inca <b class="gold">${timeLeft(d.boost)}</b>` : 'Il gasesti in battlepass, cufere si cutii.'}</p>
        <button class="ghost" data-bt="battlepass">Battlepass · treapta ${tier}</button></div>
      <div class="hcard"><span class="kicker">ZILE BUNE</span><h3>Ce faci acum?</h3><p>Joburi, arene, raiduri si evenimente live. Telefonul (L) are scurtaturi la toate.</p>
        <button class="ghost" data-bt="activities">Vezi activitatile</button></div>
    </div>
    <span class="hsect">STATISTICI</span>
    <div class="hstats">${stats.map(([l, v]) => `<div class="hstat"><b data-count="${v || 0}">0</b><span>${l}</span></div>`).join('')}</div>`;
}

// ---------------- Contul meu ----------------
function accountTab(d) {
  const a = hubAcc;
  return `<div class="hgrid two">
      <div class="hcard big"><span class="kicker">CONTUL TAU</span><h3>@${esc(d.account || '')}</h3>
        <div class="kvs"><div><span>Nume in joc</span><b>${esc(d.name)}</b></div><div><span>Cont creat</span><b>${dateRo(a ? a.created : d.created)}</b></div>
          <div><span>Ultima intrare</span><b>${a && a.last ? dateRo(a.last) : '-'}</b></div><div><span>Rang</span><b>${d.rank ? RANKN[d.rank] : 'Jucator'}</b></div>
          <div><span>Timp total</span><b>${hm(d.playtime)}</b></div><div><span>Clan</span><b>${d.clanTag ? '[' + esc(d.clanTag) + ']' : '-'}</b></div></div>
        ${a && a.others && a.others.length ? `<span class="hsect">ALTE CONTURI DE PE ACELASI JOC</span><div class="chips">${a.others.map((o) => `<span class="chip2">@${esc(o)}</span>`).join('')}</div>` : ''}
        <p class="muted">Contul tine tot progresul. Il folosesti de pe orice calculator cu numele si parola.</p></div>
      <div class="hcard big"><span class="kicker">SCHIMBA PAROLA</span><h3>Parola noua</h3>
        <label class="hlab">Parola veche<input id="hpOld" type="password" maxlength="64"></label>
        <label class="hlab">Parola noua<input id="hpNew" type="password" maxlength="64" placeholder="minim 6 caractere"></label>
        <label class="hlab">Repeta parola noua<input id="hpNew2" type="password" maxlength="64"></label>
        <p class="hmsg" id="hpMsg">${esc(hubPwMsg)}</p>
        <button class="btn primary" data-hpw>Schimba parola</button></div>
    </div>`;
}

// ---------------- Setari ----------------
const SET_DEF = { speedoStyle: 'arc', hudScale: 1, speedoScale: 1.5, chatSize: 1, showMinimap: true, showKeys: true, showTags: true, showCompass: true };
function curSettings(d) { return { ...SET_DEF, ...(d.settings || {}), ...(hubSet || {}) }; }
function applySettings(s) {
  if (typeof hudApplyPos === 'function') hudApplyPos(s.hudPos || {});
  const r = document.documentElement.style;
  r.setProperty('--hud-scale', s.hudScale);
  r.setProperty('--speedo-scale', s.speedoScale);
  document.body.classList.toggle('nokeys', s.showKeys === false);
  document.body.classList.toggle('nocompass', s.showCompass === false);
  ['arc', 'digital', 'minimal'].forEach((k) => document.body.classList.toggle('spd-' + k, (s.speedoStyle || 'arc') === k));
}
function settingsTab(d) {
  const s = curSettings(d);
  const sl = (k, label, min, max, step, fmtv) => `<div class="hset"><div><b>${label}</b><span>${fmtv(s[k])}</span></div><input type="range" min="${min}" max="${max}" step="${step}" value="${s[k]}" data-hset="${k}"></div>`;
  const tg = (k, label, sub) => `<button class="hset tog" data-htog="${k}"><div><b>${label}</b><span>${sub}</span></div><em class="ptog ${s[k] !== false ? 'on' : ''}"></em></button>`;
  const pc = (v) => Math.round(v * 100) + '%';
  return `<div class="hgrid two">
      <div class="hcard big"><span class="kicker">HUD</span><h3>Cum arata ecranul</h3>
        <div class="hset"><div><b>Stilul vitezometrului</b><span>${{ arc: 'Cu ac (rotund)', digital: 'Digital', minimal: 'Minimal' }[s.speedoStyle || 'arc']}</span></div>
          <div class="spdpick">${[['arc', 'Rotund'], ['digital', 'Digital'], ['minimal', 'Minimal']].map(([k, l]) => `<button class="${(s.speedoStyle || 'arc') === k ? 'on' : ''}" data-hspd="${k}">${l}</button>`).join('')}</div></div>
        ${sl('hudScale', 'Marimea HUD-ului', 0.7, 1.3, 0.05, pc)}${sl('speedoScale', 'Marimea vitezometrului', 0.8, 1.6, 0.05, pc)}
        ${tg('showMinimap', 'Harta mica (minimap)', 'Harta din stanga jos')}${tg('showCompass', 'Busola si strada', 'Jos la mijloc')}${tg('showKeys', 'Indicii de taste', 'M meniu · I inventar · K garaj · T chat, dreapta jos')}</div>
      <div class="hcard big"><span class="kicker">CHAT SI JUCATORI</span><h3>Chat, tag-uri</h3>
        ${sl('chatSize', 'Marimea textului din chat', 0.8, 1.5, 0.05, pc)}${tg('showTags', 'Tag-uri de clan deasupra capului', 'Ale celorlalti jucatori')}
        <p class="muted">Setarile se salveaza pe cont si te urmeaza pe orice calculator. Le vezi pe ecran imediat ce le schimbi.</p>
        <div class="hacts"><button class="btn primary" data-hsave>Salveaza setarile</button><button class="ghost" data-hreset>Inapoi la normal</button><button class="ghost" data-hedit>Muta bucatile HUD-ului</button></div></div>
    </div>`;
}

// ---------------- Taste ----------------
const KEYGROUPS = [
  ['MENIURI', [['M', 'Meniul principal'], ['I', 'Inventar (trage cu mouse-ul)'], ['K', 'Garaj si tuner'], ['L', 'Telefon'], ['Y', 'Meniul tau: animatii, inventar, garaj, telefon'], ['T', 'Chat'], ['Z', 'Arata cursorul daca nu apare']]],
  ['INTERACTIUNE', [['Alt (tii)', 'Contur pe masini, oameni, bancomate: click pe ele pentru meniu'], ['E', 'Interactiune la puncte (hub, usa, atelier, lada)'], ['1 - 5', 'Bara rapida (iteme si arme)'], ['X', 'Opreste animatia'], ['Y / N', 'Deschizi / nu deschizi usa cand suna cineva']]],
  ['FACTIUNI (POLITIA LS / DETECTIVI)', [['E la sectie', 'Duty, garaj de serviciu, laborator'], ['Alt pe jucator', 'Catuse, escorta, in masina, perchezitie, amenda, jail'], ['/r mesaj', 'Radio de factiune'], ['/panica', 'Buton de panica'], ['M › Factiune', 'Apeluri 112, cautare MDT, membri, aplicari']]],
  ['DROGURI', [['Seminte (folosite)', 'Plantezi la o plantatie ascunsa sau in casa'], ['E la planta', 'Recoltezi (sau furi recolta altuia)'], ['E la laborator', 'Procesezi: iarba, pastile, cocaina'], ['Alt pe NPC', 'Vinzi in zonele de vanzare (Grove, Vespucci, Sandy, Paleto)']]],
  ['JAFURI', [['E la casa de marcat', 'Jaf la magazin (cu arma in mana)'], ['E la seif Fleeca', 'Jaf la banca (dispozitiv de hack; fara politisti online vine politia NPC)'], ['E la spalatorie', 'Speli banii murdari']]],
  ['VOCE SI CHAT', [['N', 'Vorbesti (tii apasat; tasta se schimba din Setari GTA › Taste)'], ['O', 'Raza vocii: soapta / normal / strigat'], ['Caps Lock', 'Statia factiunii (politie / detectivi la duty)'], ['T', 'Chat local: il vad doar cei de langa tine, apare deasupra capului'], ['/gc', 'Chat global: il vede tot serverul']]],
  ['ANIMATII', [['F1', 'Toate animatiile (peste 2000)'], ['B', 'Arati cu degetul'], ['Ctrl', 'Te ghemuiesti'], ['X', 'Opresti animatia'], ['/e nume', 'Pornesti o animatie dupa nume']]],
  ['HUD', [['/hudedit', 'Muti bucatile HUD-ului cu mouse-ul (si din M › Setari)'], ['/hud', 'Ascunzi sau arati HUD-ul']]],
  ['CARAT SI OSTATIC', [['/carry', 'Cari pe umar jucatorul de langa tine (trebuie sa accepte; pe cei cazuti fara)'], ['/carry spate', 'Il iei in spate'], ['Alt › click › Ia ostatic', 'Cu pistolul in mana, pe jucator sau NPC'], ['G / H', 'Ii dai drumul ostaticului / il impingi'], ['X', 'Lasi jos pe cine cari']]],
  ['PERSONAJ (Y)', [['Y', 'Actiunile personajului: animatii, maini sus, in genunchi, stai jos, cazi'], ['F1', 'Toate animatiile, felul de mers si expresiile']]],
  ['AFACERI, ECHIPA, CUTII', [['M › Afaceri', 'Venit si offline, upgrade-uri, atacuri de aparat (/afaceri)'], ['M › Echipa mea', 'Pistolar, hacker, sofer (/echipa, /sofer il cheama)'], ['M › Cutii', 'Deschizi cutii speciale (/cutii)'], ['E la afacere', 'Deschide afacerea si iei banii din seif']]],
  ['CAND ESTI CAZUT', [['E', 'Mergi la spital'], ['G', 'Cheama un medic']]],
  ['COMENZI', [['/e nume', 'Animatii'], ['/c mesaj', 'Chat de clan'], ['/ticket text', 'Ceri ajutor de la staff'], ['/zilnic', 'Recompensa zilnica'], ['/parola veche noua', 'Schimbi parola'], ['/masina nume', 'Scoti o masina'], ['/parcheaza', 'Parchezi masina'], ['/anuleaza', 'Opresti misiunea / cursa'], ['/iesi', 'Iesi din arena / raid'], ['/hud', 'Ascunzi HUD-ul']]],
  ['STAFF (LA /adminduty)', [['F2', 'Noclip'], ['F3', 'Freecam'], ['F4', 'Invizibil'], ['F5', 'God mode'], ['F6', 'TP la ticketul activ'], ['F7', 'Inapoi'], ['F9', 'Nume si ID deasupra capului'], ['/cadmin', 'Panoul de admin'], ['/dev', 'Unelte de dezvoltator (F10 cursor, F11 punct)']]],
];
function keysTab() {
  const q = hubKeyQ.toLowerCase();
  const groups = KEYGROUPS.map(([g, list]) => [g, list.filter(([k, w]) => !q || k.toLowerCase().includes(q) || w.toLowerCase().includes(q))]).filter(([, l]) => l.length);
  return `${typeof bindsSection === 'function' ? bindsSection() : ''}<div class="hkeyhead"><input id="hKeyQ" placeholder="Cauta o tasta sau o comanda…" value="${esc(hubKeyQ)}"><p class="muted">Lista de mai jos arata tastele normale si comenzile. Cele schimbate de tine sunt sus.</p></div>
    <div class="hkeys">${groups.map(([g, l]) => `<div class="hkgroup"><span class="hsect">${g}</span>${l.map(([k, w]) => `<div class="hkrow"><span class="kcap">${esc(k)}</span><span>${esc(w)}</span></div>`).join('')}</div>`).join('') || '<p class="muted">Nimic gasit.</p>'}</div>`;
}

function hubAfter(tab) {
  countUp();
  if (tab === 'account' && !hubAcc) post('accountInfo');
}

document.addEventListener('click', (e) => {
  if (!big) return;
  const el = (q) => e.target.closest('#big ' + q);
  if (el('[data-hgo]')) { big.tab = el('[data-hgo]').dataset.hgo; return renderBig(); }
  const sp = el('[data-hspd]');
  if (sp) { hubSet = { ...(hubSet || {}), speedoStyle: sp.dataset.hspd }; applySettings(curSettings(big.data)); post('previewSettings', curSettings(big.data)); return renderBig(); }
  const t = el('[data-htog]');
  if (t) { const k = t.dataset.htog; const s = curSettings(big.data); hubSet = { ...(hubSet || {}), [k]: s[k] === false }; applySettings(curSettings(big.data)); post('previewSettings', curSettings(big.data)); return renderBig(); }
  if (el('[data-hedit]')) { post('hudEditOpen'); return; }
  if (el('[data-hsave]')) { const s = curSettings(big.data); post('saveSettings', s); hubSet = null; big.data.settings = s; return renderBig(); }
  if (el('[data-hreset]')) { hubSet = { ...SET_DEF }; applySettings(SET_DEF); post('previewSettings', SET_DEF); return renderBig(); }
  if (el('[data-hpw]')) {
    const o = $('hpOld').value, n = $('hpNew').value, n2 = $('hpNew2').value;
    if (n.length < 6) { hubPwMsg = 'Parola noua trebuie sa aiba minim 6 caractere.'; $('hpMsg').textContent = hubPwMsg; return; }
    if (n !== n2) { hubPwMsg = 'Parolele noi nu se potrivesc.'; $('hpMsg').textContent = hubPwMsg; return; }
    hubPwMsg = 'Se verifica…'; $('hpMsg').textContent = hubPwMsg;
    return post('changePassword', { old: o, new: n });
  }
});
document.addEventListener('input', (e) => {
  if (!big) return;
  if (e.target.dataset && e.target.dataset.hset) {
    const k = e.target.dataset.hset; hubSet = { ...(hubSet || {}), [k]: Number(e.target.value) };
    const s = curSettings(big.data); applySettings(s); post('previewSettings', s);
    const lab = e.target.parentElement.querySelector('span'); if (lab) lab.textContent = Math.round(Number(e.target.value) * 100) + '%';
  }
  if (e.target.id === 'hKeyQ') { hubKeyQ = e.target.value; const p = e.target.selectionStart; $('bMain').innerHTML = keysTab(); const n = $('hKeyQ'); n.focus(); n.setSelectionRange(p, p); }
});
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'big': hubAcc = null; hubSet = null; hubPwMsg = ''; if (d && d.data) applySettings(curSettings(d.data)); break;
    case 'bigPortrait': hubPortrait = d; if (big && big.tab === 'profile') { const p = document.querySelector('.hpic'); if (p && !p.querySelector('img')) p.insertAdjacentHTML('afterbegin', `<img src="${d}" onerror="this.remove()">`); } break;
    case 'accountInfo': hubAcc = d; if (big && big.tab === 'account') renderBig(); break;
    case 'passwordResult': hubPwMsg = d ? 'Parola a fost schimbata.' : 'Parola veche e gresita sau cea noua e prea scurta.'; if ($('hpMsg')) { $('hpMsg').textContent = hubPwMsg; $('hpMsg').classList.toggle('ok', !!d); } if (d) ['hpOld', 'hpNew', 'hpNew2'].forEach((i) => $(i) && ($(i).value = '')); break;
    case 'data': if (d) applySettings({ ...SET_DEF, ...(d.settings || {}) }); break;
  }
});
