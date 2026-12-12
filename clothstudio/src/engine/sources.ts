// Transformă straturile de imagine / text / formă / model / pensulă în texturi pentru GPU.
import * as THREE from 'three';
import type { Layer, ShapeParams, TextParams } from '../state/types';
import { ensureFont, fontInfo } from './fonts';
import { patternCanvas } from './patterns';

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

function finish(cv: HTMLCanvasElement | HTMLImageElement, hasAlpha: boolean, repeat = true): SourceTex {
  const t = new THREE.Texture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  const w = cv instanceof HTMLImageElement ? cv.naturalWidth : cv.width;
  const h = cv instanceof HTMLImageElement ? cv.naturalHeight : cv.height;
  return { tex: t, aspect: h / Math.max(1, w), hasAlpha };
}

// ---------------- text ----------------

/**
 * Text cu contur, umbră, gradient și curbură (pentru „rockere” de moto club: arc sus / arc jos).
 */
export function textCanvas(p: TextParams): HTMLCanvasElement {
  const px = 160;
  const info = fontInfo(p.font);
  const weight = info ? info.weight : p.bold ? 800 : 400;
  const font = `${p.italic ? 'italic ' : ''}${weight} ${px}px ${p.font}`;
  const spacing = p.spacing ?? 0;
  const shadow = p.shadow ?? 0;
  const curve = Math.max(-100, Math.min(100, p.curve ?? 0));
  const lines = (p.text || ' ').split('\n');
  const meas = document.createElement('canvas').getContext('2d')!;
  meas.font = font;
  const charW = (s: string) => [...s].map((c) => meas.measureText(c).width + spacing);
  const lineW = (s: string) => charW(s).reduce((a, b) => a + b, 0) - spacing;
  const pad = Math.ceil(px * 0.18 + p.outlineWidth * 2 + shadow * 2);
  const lh = Math.ceil(px * 1.12);

  const paintText = (ctx: CanvasRenderingContext2D, draw: (mode: 'stroke' | 'fill') => void) => {
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    if (shadow > 0) {
      ctx.save();
      ctx.shadowColor = p.shadowColor ?? 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = shadow * 1.5;
      ctx.shadowOffsetX = shadow * 0.6;
      ctx.shadowOffsetY = shadow * 0.8;
      ctx.fillStyle = p.shadowColor ?? '#000';
      draw('fill');
      ctx.restore();
    }
    if (p.outlineWidth > 0) {
      ctx.strokeStyle = p.outline;
      ctx.lineWidth = p.outlineWidth * 2;
      draw('stroke');
    }
    draw('fill');
  };

  const fillFor = (ctx: CanvasRenderingContext2D, top: number, bottom: number) => {
    if (!p.gradient) return p.color;
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, p.color);
    g.addColorStop(1, p.gradient);
    return g;
  };

  // text drept
  if (Math.abs(curve) < 1) {
    const w = Math.ceil(Math.max(...lines.map(lineW), 10)) + pad * 2;
    const h = lh * lines.length + pad * 2;
    const cv = document.createElement('canvas');
    cv.width = Math.min(4096, w); cv.height = Math.min(4096, h);
    const ctx = cv.getContext('2d')!;
    paintText(ctx, (mode) => {
      lines.forEach((l, i) => {
        const y = pad + lh * i + lh / 2;
        const ws = charW(l);
        let x = cv.width / 2 - lineW(l) / 2;
        if (mode === 'fill' && ctx.shadowBlur === 0) ctx.fillStyle = fillFor(ctx, y - px / 2, y + px / 2);
        [...l].forEach((c, k) => {
          const cx = x + (ws[k] - spacing) / 2;
          if (mode === 'stroke') ctx.strokeText(c, cx, y); else ctx.fillText(c, cx, y);
          x += ws[k];
        });
      });
    });
    return cv;
  }

  // text pe arc (doar primul rând)
  const line = lines[0];
  const ws = charW(line);
  const total = lineW(line);
  const span = (Math.abs(curve) / 100) * Math.PI; // până la 180°
  const R = total / span;
  const up = curve > 0;
  const outer = R + px * 0.6 + pad;
  const w = Math.ceil(Math.min(4096, 2 * outer));
  const h = Math.ceil(Math.min(4096, outer - Math.cos(span / 2) * (R - px * 0.6) + pad));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d')!;
  // centrul cercului: sub text pentru arc în sus, deasupra pentru arc în jos
  const cx = w / 2;
  const cy = up ? outer : h - outer;
  paintText(ctx, (mode) => {
    let a = -span / 2;
    [...line].forEach((c, k) => {
      const mid = a + (ws[k] - spacing) / 2 / R;
      ctx.save();
      if (up) {
        ctx.translate(cx + Math.sin(mid) * R, cy - Math.cos(mid) * R);
        ctx.rotate(mid);
      } else {
        ctx.translate(cx + Math.sin(mid) * R, cy + Math.cos(mid) * R);
        ctx.rotate(-mid);
      }
      if (mode === 'fill' && ctx.shadowBlur === 0) ctx.fillStyle = fillFor(ctx, -px / 2, px / 2);
      if (mode === 'stroke') ctx.strokeText(c, 0, 0); else ctx.fillText(c, 0, 0);
      ctx.restore();
      a += ws[k] / R;
    });
  });
  return cv;
}

// ---------------- forme și stickere ----------------

export function shapeCanvas(p: ShapeParams): HTMLCanvasElement {
  const s = 512;
  const cv = document.createElement('canvas');
  cv.width = s; cv.height = s;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = p.color;
  ctx.strokeStyle = p.color;
  const c = s / 2;
  ctx.beginPath();
  const poly = (pts: number[][]) => { pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
  switch (p.type) {
    case 'rect': ctx.rect(16, 16, s - 32, s - 32); break;
    case 'rounded': ctx.roundRect(16, 16, s - 32, s - 32, 90); break;
    case 'circle': ctx.arc(c, c, c - 16, 0, Math.PI * 2); break;
    case 'diamond': poly([[c, 16], [s - 16, c], [c, s - 16], [16, c]]); break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? (c - 16) * 0.42 : c - 16;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(c + Math.cos(a) * r, c + 12 + Math.sin(a) * r);
      }
      ctx.closePath();
      break;
    case 'chevron': poly([[16, 140], [c, 300], [s - 16, 140], [s - 16, 260], [c, 420], [16, 260]]); break;
    case 'stripes':
      ctx.fillStyle = p.color2; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = p.color;
      for (let i = 0; i < 4; i++) ctx.rect(0, i * 128, s, 64);
      break;
    case 'crown': {
      poly([[60, 400], [40, 150], [150, 260], [256, 90], [362, 260], [472, 150], [452, 400]]);
      ctx.rect(60, 410, 392, 50);
      ctx.fill();
      ctx.beginPath();
      for (const [x, y] of [[40, 140], [256, 78], [472, 140]]) { ctx.moveTo(x + 26, y); ctx.arc(x, y, 26, 0, Math.PI * 2); }
      break;
    }
    case 'skull': {
      // craniu stilizat: cutie craniană, maxilar, ochi, nas și dinți decupați
      ctx.ellipse(c, 215, 175, 165, 0, 0, Math.PI * 2);
      ctx.roundRect(150, 300, 212, 150, 40);
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.ellipse(185, 240, 52, 58, 0.15, 0, Math.PI * 2);
      ctx.ellipse(327, 240, 52, 58, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath(); poly([[c, 300], [c - 26, 350], [c + 26, 350]]); ctx.fill();
      ctx.lineWidth = 14;
      ctx.beginPath();
      for (const x of [196, 236, 276, 316]) { ctx.moveTo(x, 390); ctx.lineTo(x, 452); }
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      break;
    }
    case 'flame':
      ctx.moveTo(c, 20);
      ctx.bezierCurveTo(c + 40, 140, c + 210, 210, c + 160, 380);
      ctx.bezierCurveTo(c + 130, 470, c + 40, 495, c, 495);
      ctx.bezierCurveTo(c - 120, 495, c - 200, 420, c - 170, 300);
      ctx.bezierCurveTo(c - 150, 230, c - 90, 200, c - 80, 120);
      ctx.bezierCurveTo(c - 30, 170, c - 20, 220, c - 10, 250);
      ctx.bezierCurveTo(c + 20, 180, c - 20, 90, c, 20);
      break;
    case 'bolt': poly([[300, 20], [110, 290], [240, 290], [190, 492], [400, 200], [270, 200]]); break;
    case 'dollar':
      ctx.font = '900 440px Impact, "Arial Black", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('$', c, c + 20);
      ctx.beginPath();
      break;
    case 'spade':
      ctx.moveTo(c, 30);
      ctx.bezierCurveTo(c + 60, 120, c + 230, 200, c + 200, 330);
      ctx.bezierCurveTo(c + 170, 430, c + 60, 420, c + 20, 360);
      ctx.lineTo(c + 60, 480); ctx.lineTo(c - 60, 480); ctx.lineTo(c - 20, 360);
      ctx.bezierCurveTo(c - 60, 420, c - 170, 430, c - 200, 330);
      ctx.bezierCurveTo(c - 230, 200, c - 60, 120, c, 30);
      break;
    case 'heart':
      ctx.moveTo(c, 470);
      ctx.bezierCurveTo(c - 330, 260, c - 160, 20, c, 150);
      ctx.bezierCurveTo(c + 160, 20, c + 330, 260, c, 470);
      break;
    case 'cross': poly([[206, 30], [306, 30], [306, 150], [430, 150], [430, 250], [306, 250], [306, 490], [206, 490], [206, 250], [82, 250], [82, 150], [206, 150]]); break;
    case 'crosshair':
      ctx.lineWidth = 34;
      ctx.arc(c, c, 180, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(c, c, 26, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of [[c, 20, c, 160], [c, 352, c, 492], [20, c, 160, c], [352, c, 492, c]]) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
      ctx.stroke();
      ctx.beginPath();
      break;
    case 'wings': {
      // aripi stilizate, simetrice
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const y = 150 + i * 48;
          const len = 230 - i * 34;
          ctx.moveTo(c + side * 30, y);
          ctx.quadraticCurveTo(c + side * (30 + len * 0.6), y - 50, c + side * (30 + len), y - 20 + i * 6);
          ctx.quadraticCurveTo(c + side * (30 + len * 0.6), y + 26, c + side * 30, y + 36);
          ctx.closePath();
        }
      }
      ctx.moveTo(c + 40, 210); ctx.arc(c, 210, 40, 0, Math.PI * 2);
      break;
    }
  }
  ctx.fill();
  return cv;
}

// ---------------- pensula ----------------

/** Pânzele straturilor de pensulă cât timp le pictezi (desenul se salvează în document la ridicarea mouse-ului). */
export const livePaint = new Map<string, { canvas: HTMLCanvasElement; tex: THREE.Texture; imageId: string | undefined }>();

// ---------------- cache ----------------

/** Cache de texturi pe conținut, ca să nu refacem imaginile la fiecare mișcare de slider. */
export class SourceCache {
  private map = new Map<string, SourceTex>();
  private pending = new Set<string>();
  private fontEpoch = 0;
  constructor(private onReady: () => void) {}

  private key(l: Layer, images: Record<string, string>): string | null {
    if ((l.kind === 'image' || l.kind === 'paint') && l.imageId) return 'img:' + l.imageId + ':' + (images[l.imageId]?.length ?? 0);
    if (l.kind === 'text') return 'txt:' + this.fontEpoch + ':' + JSON.stringify(l.text);
    if (l.kind === 'shape') return 'shp:' + JSON.stringify(l.shape);
    if (l.kind === 'pattern') return 'pat:' + JSON.stringify(l.pattern);
    return null;
  }

  get(l: Layer, images: Record<string, string>): SourceTex | null {
    if (l.kind === 'paint') {
      const live = livePaint.get(l.id);
      if (live && live.imageId !== l.imageId) livePaint.delete(l.id); // undo / redo: desenul din document are prioritate
      else if (live) return { tex: live.tex, aspect: live.canvas.height / live.canvas.width, hasAlpha: true };
    }
    const k = this.key(l, images);
    if (!k) return null;
    const hit = this.map.get(k);
    if (hit) return hit;
    if (l.kind === 'text' && l.text) {
      // fonturile se încarcă la prima folosire; redesenăm când sunt gata
      if (!ensureFont(l.text.font, () => { this.fontEpoch++; this.onReady(); })) return null;
      const s = finish(textCanvas(l.text), true, false);
      this.map.set(k, s);
      return s;
    }
    if (l.kind === 'shape' && l.shape) { const s = finish(shapeCanvas(l.shape), l.shape.type !== 'stripes'); this.map.set(k, s); return s; }
    if (l.kind === 'pattern' && l.pattern) { const s = finish(patternCanvas(l.pattern), false); this.map.set(k, s); return s; }
    if ((l.kind === 'image' || l.kind === 'paint') && l.imageId && images[l.imageId] && !this.pending.has(k)) {
      this.pending.add(k);
      loadImage(images[l.imageId]).then((img) => {
        this.map.set(k, finish(img, l.kind === 'paint' || imageHasAlpha(img)));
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
