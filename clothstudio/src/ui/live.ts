// Proba live în joc: cât e pornită, fiecare schimbare din editor se trimite (după o jumătate de secundă) aplicației,
// care o dă serverului FiveM de test; în joc, resursa „cstudio” pune textura peste haina ta.
import { useStudio } from '../state/store';
import type { Layer, GarmentRef } from '../state/types';
import { callHost } from '../platform';
import { bytesToBase64 } from '../engine/project';
import { currentViewport } from './actions';

const st = () => useStudio.getState();

let unsub: (() => void) | null = null;
let timer = 0;
let pushing = false;
let again = false;
let lastKeys = '';
const sent = new Map<string, { layers: Layer[]; images: unknown }>();
const toldMods = new Set<string>();

/**
 * Textura trimisă în joc: 2048 (clară de aproape) sau 1024 (netedă: pagina din joc n-are mipmap-uri,
 * deci texturile fine ca blugul „sclipesc” de la distanță la 2048).
 */
let LIVE_MAX = (() => { try { return localStorage.getItem('cs.liveSize') === '1024' ? 1024 : 2048; } catch { return 2048; } })();
export const liveSize = () => LIVE_MAX;
export async function setLiveSize(size: 1024 | 2048) {
  LIVE_MAX = size;
  try { localStorage.setItem('cs.liveSize', String(size)); } catch { /* fără stocare */ }
  await callHost('previewSize', { size }).catch(() => null);
  sent.clear(); lastKeys = ''; // retrimitem tot la mărimea nouă
  schedule(100);
}

async function toPng(px: { width: number; height: number; data: Uint8Array }): Promise<string> {
  const src = new OffscreenCanvas(px.width, px.height);
  src.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.data.buffer as ArrayBuffer, px.data.byteOffset, px.data.length), px.width, px.height), 0, 0);
  const k = Math.min(1, LIVE_MAX / Math.max(px.width, px.height));
  let out = src;
  if (k < 1) {
    out = new OffscreenCanvas(Math.max(1, Math.round(px.width * k)), Math.max(1, Math.round(px.height * k)));
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, out.width, out.height);
  }
  // WebP aproape fără pierderi: de 5–8 ori mai mic decât PNG la 2048, deci ajunge în joc mai repede
  const blob = await out.convertToBlob({ type: 'image/webp', quality: 0.95 });
  return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
}

const keyOf = (g: GarmentRef) => `${g.id}|${g.variant ?? 'a'}`;

function schedule(ms = 500) {
  window.clearTimeout(timer);
  timer = window.setTimeout(push, ms);
}

async function push() {
  const vp = currentViewport();
  if (!st().live || !vp) return;
  if (pushing) { again = true; return; }
  pushing = true;
  try {
    const d = st().doc;
    const gender = d.garment.gender;
    const list = [
      { id: d.pieceId ?? 'p0', garment: d.garment, layers: d.layers, active: true, hidden: false, label: d.pieceLabel },
      ...(d.others ?? []).map((p) => ({ id: p.id, garment: p.garment, layers: p.layers, active: false, hidden: !!p.hidden, label: p.label })),
    // toate hainele din outfit ajung pe ped; cele fără design le poartă cu textura lor originală
    ].filter((p) => p.garment.id.startsWith('gta:') && !p.hidden && p.garment.gender === gender);
    const keys = list.map((p) => keyOf(p.garment)).sort().join(',');
    const all = keys !== lastKeys;
    const pieces: { id: string; variant: string; name: string; png: string }[] = [];
    for (const p of list) {
      const k = keyOf(p.garment);
      const prev = sent.get(k);
      if (!all && prev && prev.layers === p.layers && prev.images === d.images) continue;
      const designed = p.layers.some((l) => l.visible);
      const px = !designed ? null : p.active ? vp.compositor.readPixels() : vp.piecePixels(p.id);
      if (designed && !px) continue;
      pieces.push({ id: p.garment.id.slice(4), variant: p.garment.variant ?? 'a', name: p.label || p.garment.name, png: px ? await toPng(px) : '' });
      sent.set(k, { layers: p.layers, images: d.images });
    }
    if (all || pieces.length) {
      const r = await callHost<{ ok: number; status?: { newMods?: string[] } }>('previewPush', { pieces, all });
      const fresh = (r?.status?.newMods ?? []).filter((m) => !toldMods.has(m));
      if (fresh.length) {
        fresh.forEach((m) => toldMods.add(m));
        st().showToast(`Am pus pe serverul de test ${fresh.length === 1 ? 'mod-ul' : 'mod-urile'} ${fresh.join(', ')}. Ieși din joc și intră din nou ca FiveM să ${fresh.length === 1 ? 'îl' : 'le'} descarce.`);
      }
      if (all) {
        lastKeys = keys;
        if (!list.length) st().showToast('Proba live: pune pe ped o haină din GTA sau dintr-un mod (modelele .glb importate nu merg în joc).');
        else if (r && r.ok < pieces.length) st().showToast(`Proba live: ${pieces.length - r.ok} ${pieces.length - r.ok === 1 ? 'haină n-are' : 'haine n-au'} textura găsită în joc.`);
      }
    }
  } catch (e) {
    st().showToast('Proba live: ' + (e as Error).message);
  } finally {
    pushing = false;
    if (again) { again = false; schedule(200); }
  }
}

/** Pornește proba live (designul apare pe tine în joc, pe serverul de test). */
export async function startLive() {
  try {
    await callHost('previewStart');
  } catch (e) {
    st().showToast((e as Error).message);
    return;
  }
  sent.clear();
  lastKeys = '';
  useStudio.setState({ live: true });
  unsub?.();
  unsub = useStudio.subscribe((s, prev) => { if (s.doc !== prev.doc) schedule(); });
  schedule(50);
}

export async function stopLive() {
  unsub?.();
  unsub = null;
  window.clearTimeout(timer);
  useStudio.setState({ live: false });
  sent.clear();
  lastKeys = '';
  try { await callHost('previewStop'); } catch { /* aplicația s-a închis */ }
}
