// Pensula: pictezi direct pe haină (în 3D) sau pe foaia UV. Desenul stă pe o pânză de mărimea texturii.
import * as THREE from 'three';
import type { Layer } from '../state/types';
import { livePaint, loadImage } from './sources';

/** ultimul punct al fiecărei trăsături (0 = cea normală, 1 = cea în oglindă, la simetrie) */
const lasts: ({ x: number; y: number } | null)[] = [null, null];

function liveFor(layer: Layer, images: Record<string, string>, width: number, height: number) {
  let live = livePaint.get(layer.id);
  if (live && (live.canvas.width !== width || live.canvas.height !== height)) { livePaint.delete(layer.id); live = undefined; }
  if (!live) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const tex = new THREE.Texture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    live = { canvas, tex, imageId: layer.imageId };
    livePaint.set(layer.id, live);
    const src = layer.imageId ? images[layer.imageId] : undefined;
    if (src) {
      const l = live;
      loadImage(src).then((img) => { l.canvas.getContext('2d')!.drawImage(img, 0, 0, width, height); l.tex.needsUpdate = true; });
    }
  }
  return live;
}

function dab(ctx: CanvasRenderingContext2D, x: number, y: number, layer: Layer) {
  const p = layer.paint!;
  const r = p.size / 2;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  const inner = Math.min(0.99, Math.max(0, p.hardness));
  g.addColorStop(0, p.color);
  g.addColorStop(inner, p.color);
  g.addColorStop(1, p.color + '00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Un punct al trăsăturii, în coordonate UV (v = 0 sus). */
export function paintAt(layer: Layer, images: Record<string, string>, width: number, height: number, u: number, v: number, phase: 'start' | 'move', k = 0) {
  if (!layer.paint) return;
  const live = liveFor(layer, images, width, height);
  const ctx = live.canvas.getContext('2d')!;
  ctx.globalCompositeOperation = layer.paint.erase ? 'destination-out' : 'source-over';
  const x = u * width, y = v * height;
  if (phase === 'start' || !lasts[k]) dab(ctx, x, y, layer);
  else {
    // umplem distanța dintre puncte, ca linia să fie continuă
    const dist = Math.hypot(x - lasts[k].x, y - lasts[k].y);
    // un salt mare înseamnă că am trecut peste o cusătură UV: nu legăm punctele
    if (dist < width * 0.15) {
      const step = Math.max(1, layer.paint.size * 0.2);
      for (let t = step; t <= dist; t += step) dab(ctx, lasts[k].x + ((x - lasts[k].x) * t) / dist, lasts[k].y + ((y - lasts[k].y) * t) / dist, layer);
    } else dab(ctx, x, y, layer);
  }
  ctx.globalCompositeOperation = 'source-over';
  lasts[k] = { x, y };
  live.tex.needsUpdate = true;
}

/** La sfârșitul trăsăturii: desenul ca PNG, pentru document (și pentru undo). */
export function endStroke(layerId: string): string | null {
  lasts[0] = lasts[1] = null;
  const live = livePaint.get(layerId);
  return live ? live.canvas.toDataURL('image/png') : null;
}

export function markCommitted(layerId: string, imageId: string) {
  const live = livePaint.get(layerId);
  if (live) live.imageId = imageId;
}
