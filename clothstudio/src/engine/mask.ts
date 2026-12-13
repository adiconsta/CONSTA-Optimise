// Radiera pe strat: o mască pe foaia UV (alb = șters). Stratul rămâne întreg, doar nu se mai vede unde ai radiat,
// așa că oricând poți reface cu „Refă” sau „Resetează radiera”.
import * as THREE from 'three';
import type { Layer } from '../state/types';
import { loadImage } from './sources';

interface LiveMask { canvas: HTMLCanvasElement; tex: THREE.Texture; maskId: string | undefined; ready: boolean }
const live = new Map<string, LiveMask>();
/** ultimul punct al fiecărei trăsături (0 = cea normală, 1 = cea în oglindă, la simetrie) */
const lasts: ({ x: number; y: number } | null)[] = [null, null];

/** Masca e la jumătate din rezoluția texturii: destul de fină pentru margini, ușoară la salvare. */
const sizeFor = (w: number, h: number) => ({ w: Math.max(256, Math.round(w / 2)), h: Math.max(256, Math.round(h / 2)) });

function makeTex(canvas: HTMLCanvasElement) {
  const tex = new THREE.Texture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Masca stratului pentru compozitor (null = fără radieră). onReady: când s-a încărcat imaginea salvată. */
export function maskTexture(layer: Layer, images: Record<string, string>, width: number, height: number, onReady: () => void): THREE.Texture | null {
  let m = live.get(layer.id);
  const { w, h } = sizeFor(width, height);
  if (m && (m.maskId !== layer.maskId || m.canvas.width !== w || m.canvas.height !== h)) {
    // undo / redo sau altă rezoluție: masca din document are prioritate
    if (!drawing.has(layer.id)) { m.tex.dispose(); live.delete(layer.id); m = undefined; }
  }
  if (!m) {
    if (!layer.maskId) return null;
    const src = images[layer.maskId];
    if (!src) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    m = { canvas, tex: makeTex(canvas), maskId: layer.maskId, ready: false };
    live.set(layer.id, m);
    const mm = m;
    loadImage(src).then((img) => {
      mm.canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
      mm.tex.needsUpdate = true; mm.ready = true;
      onReady();
    }).catch(() => {});
    return null;
  }
  return m.ready ? m.tex : null;
}

const drawing = new Set<string>();

function ensureLive(layer: Layer, width: number, height: number) {
  let m = live.get(layer.id);
  const { w, h } = sizeFor(width, height);
  if (!m || m.canvas.width !== w || m.canvas.height !== h) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    if (m?.ready) canvas.getContext('2d')!.drawImage(m.canvas, 0, 0, w, h);
    m?.tex.dispose();
    m = { canvas, tex: makeTex(canvas), maskId: layer.maskId, ready: true };
    live.set(layer.id, m);
  }
  return m;
}

function dab(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, hardness: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  const inner = Math.min(0.99, Math.max(0, hardness));
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(inner, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Un punct al radierei, în coordonate UV (aceleași ca la pensulă).
 * size = diametrul în procente din lățimea foii; restore = refaci ce ai șters.
 */
export function maskAt(layer: Layer, width: number, height: number, u: number, v: number, phase: 'start' | 'move', o: { size: number; hardness: number; restore: boolean }, k = 0) {
  const m = ensureLive(layer, width, height);
  drawing.add(layer.id);
  const ctx = m.canvas.getContext('2d')!;
  ctx.globalCompositeOperation = o.restore ? 'destination-out' : 'source-over';
  const x = u * m.canvas.width, y = v * m.canvas.height;
  const r = Math.max(1, (o.size / 100) * m.canvas.width / 2);
  if (phase === 'start' || !lasts[k]) dab(ctx, x, y, r, o.hardness);
  else {
    const dist = Math.hypot(x - lasts[k].x, y - lasts[k].y);
    if (dist < m.canvas.width * 0.15) {
      const step = Math.max(1, r * 0.3);
      for (let t = step; t <= dist; t += step) dab(ctx, lasts[k].x + ((x - lasts[k].x) * t) / dist, lasts[k].y + ((y - lasts[k].y) * t) / dist, r, o.hardness);
    } else dab(ctx, x, y, r, o.hardness);
  }
  ctx.globalCompositeOperation = 'source-over';
  lasts[k] = { x, y };
  m.tex.needsUpdate = true;
}

/** Sfârșitul trăsăturii: masca ca PNG (pentru document și undo). */
export function endMask(layerId: string): string | null {
  lasts[0] = lasts[1] = null;
  drawing.delete(layerId);
  const m = live.get(layerId);
  return m ? m.canvas.toDataURL('image/png') : null;
}

export function markMaskCommitted(layerId: string, maskId: string) {
  const m = live.get(layerId);
  if (m) m.maskId = maskId;
}

export function forgetMask(layerId: string) {
  const m = live.get(layerId);
  if (m) { m.tex.dispose(); live.delete(layerId); }
}

/* ---------- Zona pe strat (clipId): stratul se vede doar unde masca e albă ---------- */
const clips = new Map<string, { tex: THREE.Texture; ready: boolean }>();
export function clipTexture(layer: Layer, images: Record<string, string>, onReady: () => void): THREE.Texture | null {
  const id = layer.clipId;
  if (!id) return null;
  let c = clips.get(id);
  if (!c) {
    const src = images[id];
    if (!src) return null;
    const canvas = document.createElement('canvas');
    const tex = makeTex(canvas);
    c = { tex, ready: false };
    clips.set(id, c);
    const cc = c;
    loadImage(src).then((img) => {
      canvas.width = img.width; canvas.height = img.height;
      canvas.getContext('2d')!.drawImage(img, 0, 0);
      cc.tex.needsUpdate = true; cc.ready = true;
      onReady();
    }).catch(() => {});
    return null;
  }
  return c.ready ? c.tex : null;
}
