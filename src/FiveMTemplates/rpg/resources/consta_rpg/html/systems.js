// CONSTA RPG Fun 0.21.0 – ferestre generice: formular (sysForm) si lista cu actiuni (sysList)
// Folosite de usi (/usa, /usi), armurerie, obiectele politiei, rucsaci. Scala UI: var(--s) ca restul meniurilor.
let sys = null;   // { mode: 'form' | 'list', def }
const sesc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function sysRoot() {
  let r = document.getElementById('sysWin');
  if (!r) { r = document.createElement('div'); r.id = 'sysWin'; document.body.appendChild(r); }
  return r;
}

function sysField(f) {
  const v = f.value ?? '';
  const lab = `<span class="sflab">${sesc(f.label)}</span>`;
  if (f.type === 'select') return `<label class="sff">${lab}<select data-sk="${f.key}">${(f.options || []).map((o) => `<option value="${sesc(o.v)}" ${String(o.v) === String(v) ? 'selected' : ''}>${sesc(o.l)}</option>`).join('')}</select></label>`;
  if (f.type === 'check') return `<label class="sff chk"><input type="checkbox" data-sk="${f.key}" ${v ? 'checked' : ''}><i></i><span>${sesc(f.label)}</span></label>`;
  if (f.type === 'number') return `<label class="sff">${lab}<input type="number" data-sk="${f.key}" value="${sesc(v)}" min="${f.min ?? 0}" max="${f.max ?? 999999}"></label>`;
  return `<label class="sff">${lab}<input type="text" data-sk="${f.key}" value="${sesc(v)}" maxlength="${f.max || 40}" placeholder="${sesc(f.placeholder || '')}"></label>`;
}

function sysRender() {
  const r = sysRoot();
  if (!sys) { r.className = ''; r.innerHTML = ''; return; }
  const d = sys.def;
  let body = '';
  if (sys.mode === 'form') {
    body = `<div class="sfields">${(d.fields || []).map(sysField).join('')}</div>
      <div class="sbtns"><button class="btn primary" data-sok>${sesc(d.ok || 'Salveaza')}</button><button class="sghost" data-sclose>${sesc(d.cancel || 'Renunta')}</button></div>`;
  } else {
    const items = d.items || [];
    body = `<div class="slist ${d.grid ? 'grid' : ''}">${items.length ? items.map((it) => `
      <div class="srow ${it.disabled ? 'off' : ''}" style="--tc:${it.tagColor || 'var(--accent)'}">
        <div class="spic">${it.img ? `<img src="nui://consta_icons/webp-256/${sesc(it.img)}.webp" onerror="this.remove()">` : ''}<b>${sesc(it.badge || '')}</b></div>
        <div class="stxt"><strong>${sesc(it.title)}</strong><span>${sesc(it.sub || '')}</span>${it.tag ? `<em>${sesc(it.tag)}</em>` : ''}</div>
        <div class="sacts">${(it.actions || []).map((a) => `<button class="${a.style === 'primary' ? 'btn primary' : a.style === 'bad' ? 'sghost bad' : 'sghost'}" data-sact="${sesc(a.id)}" data-sitem="${sesc(it.id)}" ${a.disabled ? 'disabled' : ''}>${sesc(a.label)}</button>`).join('')}</div>
      </div>`).join('') : `<p class="sempty">${sesc(d.empty || 'Nimic aici.')}</p>`}</div>
      ${d.footer ? `<p class="sfoot">${sesc(d.footer)}</p>` : ''}<div class="sbtns"><button class="sghost" data-sclose>Inchide · ESC</button></div>`;
  }
  r.className = 'show';
  r.innerHTML = `<div class="swin sw-${sys.mode}"><i class="sglow"></i>
    <div class="shead"><span class="kicker">${sesc(d.kicker || 'CONSTA')}</span><h2>${sesc(d.title)}</h2>${d.desc ? `<p>${sesc(d.desc)}</p>` : ''}</div>${body}</div>`;
  if (sys.mode === 'form') setTimeout(() => { const i = r.querySelector('input[type=text]'); if (i) i.focus(); }, 40);
}

function sysClose(send) { sys = null; sysRender(); if (send) post('sysClose'); }

document.addEventListener('click', (e) => {
  if (!sys) return;
  if (e.target.closest('[data-sclose]')) return sysClose(true);
  if (e.target.closest('[data-sok]')) {
    const values = {};
    document.querySelectorAll('#sysWin [data-sk]').forEach((el) => { values[el.dataset.sk] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value; });
    const id = sys.def.id; sysClose(false); post('sysForm', { id, values }); return;
  }
  const a = e.target.closest('[data-sact]');
  if (a && !a.disabled) post('sysList', { id: sys.def.id, item: a.dataset.sitem, action: a.dataset.sact });
});
document.addEventListener('keydown', (e) => {
  if (!sys) return;
  if (e.key === 'Escape') { e.stopPropagation(); sysClose(true); }
  if (e.key === 'Enter' && sys.mode === 'form') document.querySelector('#sysWin [data-sok]')?.click();
});
window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  if (type === 'sysForm') { sys = { mode: 'form', def: d }; sysRender(); }
  else if (type === 'sysList') { sys = { mode: 'list', def: d }; sysRender(); }
  else if (type === 'sysClose' || type === 'close') { if (sys) { sys = null; sysRender(); } }
});
