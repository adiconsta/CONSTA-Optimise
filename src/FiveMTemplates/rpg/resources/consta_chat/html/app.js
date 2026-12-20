// 0.22.3: scala pe rezolutie (1080p = 1, 1440p = 1.33, 4K = 2), ca in consta_rpg
(function () { const f = () => document.documentElement.style.setProperty('--s', Math.max(0.75, Math.min(2.2, window.innerHeight / 1080)).toFixed(3)); f(); window.addEventListener('resize', f); })();
// CONSTA Chat – transparent, istoric cu sageata sus, sugestii de comenzi
const $ = (id) => document.getElementById(id);
const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'consta_chat';
const post = (n, d = {}) => fetch(`https://${RES}/${n}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }).catch(() => {});
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const COLORS = ['#EEF2F8', '#FF6B6B', '#5EE38E', '#FFD166', '#4D9DFF', '#3DD6F5', '#C2B9FF', '#EEF2F8', '#FF9A5C', '#A9B4C6'];

// codurile ^0..^9 din FiveM devin culori
function colorize(text) {
  const parts = esc(text).split(/\^([0-9])/);
  let out = parts[0], open = false;
  for (let i = 1; i < parts.length; i += 2) {
    if (open) out += '</span>';
    out += `<span style="color:${COLORS[Number(parts[i])]}">` + (parts[i + 1] || '');
    open = true;
  }
  return open ? out + '</span>' : out;
}

const chat = $('chat'), msgs = $('msgs'), input = $('input'), sugg = $('sugg');
let isOpen = false, fadeTimer = null;
let history = [];
try { history = JSON.parse(localStorage.getItem('cs_chat_history') || '[]'); } catch (e) { history = []; }
let hIndex = -1, draft = '';
const suggestions = new Map();
let sIndex = 0;

function showForAWhile() {
  msgs.classList.remove('faded');
  clearTimeout(fadeTimer);
  if (!isOpen) fadeTimer = setTimeout(() => msgs.classList.add('faded'), 9000);
}

function addMessage(m) {
  const args = m.args || [];
  const el = document.createElement('div');
  let kind = m.kind || '';
  let author = '', text = '';
  if (args.length >= 2) { author = String(args[0]); text = args.slice(1).join(' '); }
  else text = String(args[0] ?? m.message ?? '');
  if (!kind) kind = /staff|ticket/i.test(author) ? 'staff' : author && author.toUpperCase() === author && author.length > 2 ? 'system' : '';
  el.className = 'm ' + kind;
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  let style = '';
  if (Array.isArray(m.color) && m.color.length === 3 && !['player', 'local', 'global'].includes(kind)) style = ` style="color:rgb(${m.color.join(',')})"`;
  const chip = kind === 'global' ? '<span class="chip g">GLOBAL</span>' : kind === 'local' ? '<span class="chip l">LOCAL</span>' : '';
  el.innerHTML = `<span class="t">${time}</span>${chip}${author ? `<span class="a"${style}>${colorize(author)}${(kind === 'player' || kind === 'local' || kind === 'global') && m.id ? ` <span style="opacity:.5;font-weight:500">[${m.id}]</span>` : ''}</span>` : ''}${colorize(text).replace(/\n/g, '<br>')}`;
  msgs.appendChild(el);
  while (msgs.children.length > 80) msgs.firstChild.remove();
  msgs.scrollTop = msgs.scrollHeight;
  showForAWhile();
}

function openChat() {
  isOpen = true;
  chat.classList.add('open');
  msgs.classList.remove('faded');
  clearTimeout(fadeTimer);
  input.value = '';
  hIndex = -1;
  renderSugg();
  renderMode();
  setTimeout(() => input.focus(), 10);
  msgs.scrollTop = msgs.scrollHeight;
}

function closeChat(send) {
  const text = input.value.trim();
  isOpen = false;
  chat.classList.remove('open');
  sugg.innerHTML = '';
  if (send && text) {
    history = history.filter((h) => h !== text);
    history.unshift(text);
    history = history.slice(0, 50);
    try { localStorage.setItem('cs_chat_history', JSON.stringify(history)); } catch (e) {}
  }
  post(send ? 'send' : 'close', { text: send ? text : '' });
  input.value = '';
  input.blur();
  showForAWhile();
}

function matching() {
  const v = input.value;
  if (!v.startsWith('/')) return [];
  const word = v.split(' ')[0].toLowerCase();
  const typingArgs = v.includes(' ');
  const out = [];
  for (const s of suggestions.values()) {
    if (typingArgs ? s.name.toLowerCase() === word : s.name.toLowerCase().startsWith(word)) out.push(s);
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out.slice(0, 7);
}

function renderSugg() {
  const list = matching();
  if (sIndex >= list.length) sIndex = 0;
  sugg.innerHTML = list.map((s, i) => `<div class="s ${i === sIndex ? 'on' : ''}"><b>${esc(s.name)}</b>${(s.params || []).map((p) => `<i>&lt;${esc(p.name)}&gt;</i>`).join(' ')}<em>${esc(s.help || '')}</em></div>`).join('');
}

// ce fel de mesaj scrii: local (cei de langa tine), global (/gc) sau comanda
let range = 25;
const mode = $('mode'), hint = $('hint');
function renderMode() {
  const v = input.value;
  let m = 'l', label = 'LOCAL', h = `Il vad doar cei de langa tine (${range} m) · /gc pentru tot serverul`;
  if (/^\/gc(\s|$)/i.test(v)) { m = 'g'; label = 'GLOBAL'; h = 'Il vede tot serverul · Enter trimite'; }
  else if (v.startsWith('/')) { m = 'c'; label = 'COMANDA'; h = 'Tab completeaza · ↑ ultimele · Esc inchide'; }
  mode.className = 'mode ' + m;
  mode.textContent = label;
  hint.textContent = h;
}
input.addEventListener('input', () => { sIndex = 0; renderSugg(); renderMode(); });
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); closeChat(true); }
  else if (e.key === 'Escape') { e.preventDefault(); closeChat(false); }
  else if (e.key === 'Tab') {
    e.preventDefault();
    const list = matching();
    if (list.length) { input.value = list[sIndex % list.length].name + ' '; sIndex = 0; renderSugg(); }
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    // cu sugestii deschise si fara istoric pornit: ne miscam prin sugestii
    const list = matching();
    if (list.length > 1 && hIndex === -1 && input.value.length > 1 && !input.value.includes(' ')) {
      e.preventDefault();
      sIndex = (sIndex + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length;
      return renderSugg();
    }
    if (!history.length) return;
    e.preventDefault();
    if (hIndex === -1) draft = input.value;
    hIndex = e.key === 'ArrowUp' ? Math.min(history.length - 1, hIndex + 1) : hIndex - 1;
    input.value = hIndex < 0 ? draft : history[hIndex];
    if (hIndex < 0) hIndex = -1;
    setTimeout(() => input.setSelectionRange(input.value.length, input.value.length), 0);
    renderSugg();
  } else if (e.key === 'PageUp') { msgs.scrollTop -= 120; }
  else if (e.key === 'PageDown') { msgs.scrollTop += 120; }
});

window.addEventListener('message', (ev) => {
  const { type, data: d } = ev.data || {};
  switch (type) {
    case 'open': openChat(); break;
    case 'cfg': if (d && d.range) { range = d.range; renderMode(); } break;
    case 'settings': if (d && d.size) document.documentElement.style.setProperty('--chat-scale', d.size); break;
    case 'message': addMessage(d || {}); break;
    case 'suggest':
      for (const s of d || []) {
        if (!s || !s.name) continue;
        const name = s.name.startsWith('/') ? s.name : '/' + s.name;
        const old = suggestions.get(name);
        // pastram descrierea si parametrii daca exista deja
        suggestions.set(name, { name, help: s.help || (old && old.help) || '', params: (s.params && s.params.length ? s.params : old && old.params) || [] });
      }
      if (isOpen) renderSugg();
      break;
    case 'unsuggest': suggestions.delete(String(d).startsWith('/') ? d : '/' + d); break;
    case 'clear': msgs.innerHTML = ''; break;
    case 'hidden': chat.classList.toggle('hidden', !!d); break;
  }
});

// interfata e gata: clientul trimite mesajele care au asteptat
post('loaded');
