// Transformă straturile de imagine / text / formă în texturi pentru GPU.
import * as THREE from 'three';
import type { Layer, ShapeParams, TextParams } from '../state/types';

export interface SourceTex { tex: THREE.Texture; aspect: number /* înălțime / lățime */; hasAlpha: boolean }

const imageCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  let p = imageCache.get(dataUrl);
  if (!p) {
    p = new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Imaginea nu s-a putut citi'));
      img.src = dataUrl;
    });
    imageCache.set(dataUrl, p);
  }
  return p;
}

/** Verifică dacă imaginea are pixeli transparenți (altfel apare ca un dreptunghi plin). */
export function imageHasAlpha(img: HTMLImageElement): boolean {
  const s = 128;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, s, s);
  const d = ctx.getImageData(0, 0, s, s).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}

function finish(cv: HTMLCanvasElement | HTMLImageElement, hasAlpha: boolean): SourceTex {
  const t = new THREE.Texture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  const w = cv instanceof HTMLImageElement ? cv.naturalWidth : cv.width;
  const h = cv instanceof HTMLImageElement ? cv.naturalHeight : cv.height;
  return { tex: t, aspect: h / Math.max(1, w), hasAlpha };
}

export function textCanvas(p: TextParams): HTMLCanvasElement {
  const px = 160;
  const font = `${p.italic ? 'italic ' : ''}${p.bold ? '800 ' : '400 '}${px}px ${p.font}`;
  const lines = (p.text || ' ').split('\n');
  const meas = document.createElement('canvas').getContext('2d')!;
  meas.font = font;
  const pad = Math.ceil(px * 0.12 + p.outlineWidth * 2);
  const w = Math.ceil(Math.max(...lines.map((l) => meas.measureText(l).width), 10)) + pad * 2;
  const lh = Math.ceil(px * 1.1);
  const h = lh * lines.length + pad * 2;
  const cv = document.createElement('canvas');
  cv.width = Math.min(4096, w); cv.height = Math.min(4096, h);
  const ctx = cv.getContext('2d')!;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => {
    const y = pad + lh * i + lh / 2;
    if (p.outlineWidth > 0) {
      ctx.lineJoin = 'round';
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = p.outlineWidth * 2;
      ctx.strokeText(l, cv.width / 2, y);
    }
    ctx.fillStyle = p.color;
    ctx.fillText(l, cv.width / 2, y);
  });
  return cv;
}

export function shapeCanvas(p: ShapeParams): HTMLCanvasElement {
  const s = 512;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = p.color;
  const c = s / 2;
  ctx.beginPath();
  switch (p.type) {
    case 'rect': ctx.rect(16, 16, s - 32, s - 32); break;
    case 'rounded': ctx.roundRect(16, 16, s - 32, s - 32, 90); break;
    case 'circle': ctx.arc(c, c, c - 16, 0, Math.PI * 2); break;
    case 'diamond': ctx.moveTo(c, 16); ctx.lineTo(s - 16, c); ctx.lineTo(c, s - 16); ctx.lineTo(16, c); ctx.closePath(); break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? (c - 16) * 0.42 : c - 16;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(c + Math.cos(a) * r, c + 12 + Math.sin(a) * r);
      }
      ctx.closePath();
      break;
    case 'chevron':
      ctx.moveTo(16, 140); ctx.lineTo(c, 300); ctx.lineTo(s - 16, 140); ctx.lineTo(s - 16, 260); ctx.lineTo(c, 420); ctx.lineTo(16, 260); ctx.closePath();
      break;
    case 'stripes':
      // dungi alternante, bune pentru „Toată haina” cu Repeat
      ctx.fillStyle = p.color2; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = p.color;
      for (let i = 0; i < 4; i++) ctx.rect(0, i * 128, s, 64);
      break;
  }
  ctx.fill();
  return cv;
}

/** Cache de texturi pe conținut, ca să nu refacem imaginile la fiecare mișcare de slider. */
export class SourceCache {
  private map = new Map<string, SourceTex>();
  private pending = new Set<string>();
  constructor(private onReady: () => void) {}

  private key(l: Layer, images: Record<string, string>): string | null {
    if (l.kind === 'image') return l.imageId ? 'img:' + l.imageId + ':' + (images[l.imageId]?.length ?? 0) : null;
    if (l.kind === 'text') return 'txt:' + JSON.stringify(l.text);
    if (l.kind === 'shape') return 'shp:' + JSON.stringify(l.shape);
    return null;
  }

  get(l: Layer, images: Record<string, string>): SourceTex | null {
    const k = this.key(l, images);
    if (!k) return null;
    const hit = this.map.get(k);
    if (hit) return hit;
    if (l.kind === 'text' && l.text) { const s = finish(textCanvas(l.text), true); this.map.set(k, s); return s; }
    if (l.kind === 'shape' && l.shape) { const s = finish(shapeCanvas(l.shape), l.shape.type !== 'stripes'); this.map.set(k, s); return s; }
    if (l.kind === 'image' && l.imageId && images[l.imageId] && !this.pending.has(k)) {
      this.pending.add(k);
      loadImage(images[l.imageId]).then((img) => {
        this.map.set(k, finish(img, imageHasAlpha(img)));
        this.pending.delete(k);
        this.onReady();
      }).catch(() => this.pending.delete(k));
    }
    return null;
  }

  /** eliberează texturile care nu mai sunt folosite */
  prune(layers: Layer[], images: Record<string, string>) {
    const keep = new Set(layers.map((l) => this.key(l, images)).filter(Boolean) as string[]);
    for (const [k, v] of this.map) if (!keep.has(k)) { v.tex.dispose(); this.map.delete(k); }
  }
}
