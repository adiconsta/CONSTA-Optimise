// CONSTA RPG Fun 0.27.0 – editorul de handling (/handling, admin): glisoare pe grupe, aplicare pe loc, masuratori, export handling.meta
let hdS = null, hdGroup = 'Motor', hdMsg = '', hdSendT = {};
const hesc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hdDec = (f) => (f.step >= 1 ? 0 : String(f.step).split('.')[1].length);
const hdFmt = (f, v) => Number(v).toFixed(hdDec(f));
const hdChanged = (f) => Math.abs(Number(hdS.vals[f.k]) - Number(hdS.orig[f.k])) > f.step / 2;

function hdRender() {
  const r = uroot('csHandling');
  if (!hdS) { r.className = ''; r.innerHTML = ''; return; }
  const groups = [...new Set(hdS.fields.map((f) => f.g))];
  const nCh = hdS.fields.filter(hdChanged).length;
  r.className = 'show';
  r.innerHTML = `<div class="hdwin"><i class="sglow"></i>
    <header class="hdhead"><div><span class="kicker">EDITOR DE HANDLING · ADMIN</span><h2>${hesc(hdS.label)}</h2>
      <small>${hdS.saved ? 'Salvat pe server' + (hdS.by ? ' de ' + hesc(hdS.by) : '') : 'Nesalvat: doar pe masina asta pana salvezi'} · ${nCh} ${nCh === 1 ? 'schimbare' : 'schimbari'}</small></div>
      <button class="hdx" data-hd="close" title="Inchide">✕</button></header>
    <div class="hdtele" id="hdTele"></div>
    <nav class="hdtabs">${groups.map((g) => `<button class="${g === hdGroup ? 'on' : ''}" data-hdg="${hesc(g)}">${hesc(g)}<em>${hdS.fields.filter((f) => f.g === g && hdChanged(f)).length || ''}</em></button>`).join('')}</nav>
    <div class="hdlist">${hdS.fields.filter((f) => f.g === hdGroup).map((f) => {
      const v = hdS.vals[f.k];
      const ch = hdChanged(f);
      return `<div class="hdrow ${ch ? 'ch' : ''}">
        <div class="hdtop"><b>${hesc(f.n)}</b><input class="hdnum" type="number" step="${f.step}" value="${hdFmt(f, v)}" data-hdn="${f.k}">${ch ? `<button class="hdrst" data-hdr="${f.k}" title="Inapoi la ${hdFmt(f, hdS.orig[f.k])}">↺</button>` : '<span class="hdrst off"></span>'}</div>
        <input class="hdsl" type="range" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}" data-hds="${f.k}">
        <p>${hesc(f.d)} <span class="hdo">Original: ${hdFmt(f, hdS.orig[f.k])}</span></p></div>`;
    }).join('')}</div>
    ${hdMsg ? `<p class="hdmsg">${hesc(hdMsg)}</p>` : ''}
    <footer class="hdfoot">
      <button class="btn primary" data-hd="save">Salveaza pentru toate ${hesc(hdS.label)}</button>
      <div class="hdbtns"><button class="sghost" data-hd="export">Copiaza handling.meta</button><button class="sghost" data-hd="tele">Reset masuratori</button><button class="sghost bad" data-hd="reset">Inapoi la original</button></div>
      <p class="hdhint"><kbd>Z</kbd> ascunde cursorul ca sa conduci si sa testezi (panoul ramane) · <kbd>Z</kbd> din nou ca sa editezi</p>
    </footer></div>`;
}

function hdTele(t) {
  const el = document.getElementById('hdTele');
  if (!el || !t) return;
  const cell = (k, v, u) => `<div><span>${k}</span><b>${v}<small>${u || ''}</small></b></div>`;
  el.innerHTML = cell('Viteza', t.speed, ' km/h') + cell('Maxima', t.top, ' km/h') + cell('0 - 100', t.z100 ? t.z100.toFixed(2) : '–', t.z100 ? ' s' : '')
    + cell('Franare 100-0', t.brake ? t.brake.toFixed(1) : '–', t.brake ? ' m' : '') + cell('Treapta', t.gear || 'N', '')
    + `<i class="hdrpm"><em style="width:${Math.round((t.rpm || 0) * 100)}%"></em></i>`;
}

function hdSet(k, v, live) {
  const f = hdS.fields.find((x) => x.k === k);
  if (!f) return;
  v = Math.max(f.min, Math.min(f.max, Number(v)));
  if (!isFinite(v)) return;
  hdS.vals[k] = v;
  clearTimeout(hdSendT[k]);
  hdSendT[k] = setTimeout(() => post('hdSet', { k, v }), live ? 50 : 0);
}

function hdMeta() {
  const lines = hdS.fields.map((f) => f.k[0] === 'n' ? `      <${f.k} value="${Math.round(hdS.vals[f.k])}" />` : `      <${f.k} value="${Number(hdS.vals[f.k]).toFixed(6)}" />`);
  return `<!-- ${hdS.label} · CONSTA RPG (pune campurile in <Item> din handling.meta al masinii) -->\n${lines.join('\n')}`;
}

document.addEventListener('input', (e) => {
  if (!hdS) return;
  const s = e.target.closest('[data-hds]');
  if (s) {
    hdSet(s.dataset.hds, s.value, true);
    const row = s.closest('.hdrow'); const f = hdS.fields.find((x) => x.k === s.dataset.hds);
    const n = row && row.querySelector('.hdnum'); if (n && f) n.value = hdFmt(f, s.value);
  }
});
document.addEventListener('change', (e) => {
  if (!hdS) return;
  const n = e.target.closest('[data-hdn]'); if (n) { hdSet(n.dataset.hdn, n.value, false); hdRender(); }
  const s = e.target.closest('[data-hds]'); if (s) hdRender();
});
document.addEventListener('click', (e) => {
  if (!hdS) return;
  const g = e.target.closest('[data-hdg]'); if (g) { hdGroup = g.dataset.hdg; hdMsg = ''; return hdRender(); }
  const rs = e.target.closest('[data-hdr]'); if (rs) { hdSet(rs.dataset.hdr, hdS.orig[rs.dataset.hdr], false); return hdRender(); }
  const b = e.target.closest('[data-hd]'); if (!b) return;
  const a = b.dataset.hd;
  if (a === 'close') { hdS = null; hdRender(); return post('hdClose'); }
  if (a === 'save') { hdS.saved = true; hdMsg = 'Salvat pe server: toti cei care conduc modelul asta il primesc.'; post('hdSave', { vals: hdS.vals }); return hdRender(); }
  if (a === 'reset') { hdMsg = 'Inapoi la original (si sters de pe server).'; post('hdReset'); return; }
  if (a === 'tele') return post('hdTeleReset');
  if (a === 'export') {
    const t = document.createElement('textarea'); t.value = hdMeta(); document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } catch (er) {}
    t.remove(); hdMsg = 'Copiat! Lipeste in handling.meta-ul masinii (in fisierele mod-ului).'; return hdRender();
  }
});
document.addEventListener('keydown', (e) => { if (hdS && e.key === 'Escape') { e.stopPropagation(); hdS = null; hdRender(); post('hdClose'); } });
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  if (type === 'handling') { hdS = d; hdMsg = ''; if (d && !d.fields.some((f) => f.g === hdGroup)) hdGroup = d.fields[0].g; hdRender(); }
  else if (type === 'hdTele' && hdS) hdTele(d);
  else if (type === 'hdValues' && hdS) { hdS.vals = d.vals; hdS.saved = d.saved; hdRender(); }
  else if (type === 'close' && hdS) { hdS = null; hdRender(); }
});
