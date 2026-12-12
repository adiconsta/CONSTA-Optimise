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
 * Text cu contur, umbră, gradient și curbură (nume arcuite pe spate: arc sus / arc jos).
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
    case 'anchor': {
      ctx.lineWidth = 34; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.moveTo(c + 40, 92); ctx.arc(c, 92, 40, 0, Math.PI * 2);            // inelul
      ctx.stroke(); ctx.beginPath();
      ctx.moveTo(c, 132); ctx.lineTo(c, 440);                                  // tija
      ctx.moveTo(c - 110, 180); ctx.lineTo(c + 110, 180);                      // bara
      ctx.moveTo(c - 170, 330); ctx.quadraticCurveTo(c - 150, 450, c, 450); ctx.quadraticCurveTo(c + 150, 450, c + 170, 330); // brațele
      ctx.stroke(); ctx.beginPath();
      poly([[c - 200, 300], [c - 140, 320], [c - 185, 360]]); ctx.fill(); ctx.beginPath();
      poly([[c + 200, 300], [c + 140, 320], [c + 185, 360]]);
      break;
    }
    case 'waves': {
      ctx.lineWidth = 30; ctx.lineCap = 'round';
      for (let r = 0; r < 3; r++) {
        const y = 170 + r * 90;
        ctx.moveTo(40, y);
        for (let x = 40; x < s - 40; x += 108) ctx.bezierCurveTo(x + 27, y - 60, x + 81, y - 60, x + 108, y);
      }
      ctx.stroke(); ctx.beginPath();
      break;
    }
    case 'compass': {
      // roza vânturilor: 4 raze mari, 4 mici, cerc
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2, L = i % 2 ? 150 : 230, w = i % 2 ? 26 : 40;
        const ax = Math.cos(a), ay = Math.sin(a), px = -ay, py = ax;
        ctx.moveTo(c + ax * L, c + ay * L); ctx.lineTo(c + px * w, c + py * w); ctx.lineTo(c - px * w, c - py * w); ctx.closePath();
      }
      ctx.fill(); ctx.beginPath(); ctx.lineWidth = 16;
      ctx.arc(c, c, 160, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath();
      ctx.arc(c, c, 26, 0, Math.PI * 2);
      break;
    }
    case 'wheel': {
      // cârma corăbiei: obadă, spițe cu mânere
      ctx.lineWidth = 34;
      ctx.arc(c, c, 140, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath();
      ctx.lineWidth = 22; ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; ctx.moveTo(c, c); ctx.lineTo(c + Math.cos(a) * 230, c + Math.sin(a) * 230); }
      ctx.stroke(); ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, x = c + Math.cos(a) * 225, y = c + Math.sin(a) * 225; ctx.moveTo(x + 24, y); ctx.arc(x, y, 24, 0, Math.PI * 2); }
      ctx.moveTo(c + 50, c); ctx.arc(c, c, 50, 0, Math.PI * 2);
      break;
    }
    case 'lighthouse': {
      poly([[c - 70, 440], [c - 45, 170], [c + 45, 170], [c + 70, 440]]); ctx.fill(); ctx.beginPath();
      ctx.rect(c - 60, 120, 120, 50); ctx.fill(); ctx.beginPath();
      poly([[c - 70, 120], [c, 60], [c + 70, 120]]); ctx.fill(); ctx.beginPath();
      ctx.rect(c - 110, 440, 220, 40); ctx.fill(); ctx.beginPath();
      // razele de lumină
      poly([[c - 60, 135], [30, 90], [30, 190]]); ctx.fill(); ctx.beginPath();
      poly([[c + 60, 135], [s - 30, 90], [s - 30, 190]]); ctx.fill();
      // dungi
      ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath();
      ctx.rect(0, 240, s, 34); ctx.rect(0, 340, s, 34); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.beginPath();
      break;
    }
    case 'laurel': {
      // cunună de lauri: două ramuri pe un arc, frunze alungite pe ambele părți
      const R = 175;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.lineWidth = 12; ctx.lineCap = 'round';
        for (let i = 0; i <= 30; i++) {
          const th = ((100 + (i / 30) * 140) * Math.PI) / 180;
          const x = c + side * -Math.cos(th) * -R, y = c + 20 + Math.sin(th) * R;
          if (i) ctx.lineTo(side < 0 ? x : 2 * c - x, y); else ctx.moveTo(side < 0 ? x : 2 * c - x, y);
        }
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const th = ((112 + i * 16) * Math.PI) / 180;
          let x = c + Math.cos(th) * R, y = c + 20 + Math.sin(th) * R;
          const tang = th + Math.PI / 2;
          for (const out of [-1, 1]) {
            ctx.save();
            ctx.translate(side < 0 ? x : 2 * c - x, y);
            const ang = tang + out * 0.55;
            ctx.rotate(side < 0 ? ang : Math.PI - ang);
            ctx.beginPath(); ctx.ellipse(-30, 0, 34, 13, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
        }
      }
      ctx.beginPath();
      break;
    }
    case 'dagger': {
      poly([[c, 30], [c + 34, 110], [c + 30, 330], [c - 30, 330], [c - 34, 110]]); ctx.fill(); ctx.beginPath();
      ctx.roundRect(c - 120, 330, 240, 34, 16); ctx.fill(); ctx.beginPath();
      ctx.roundRect(c - 22, 364, 44, 100, 12); ctx.fill(); ctx.beginPath();
      ctx.arc(c, 482, 26, 0, Math.PI * 2);
      break;
    }
    case 'rose': {
      // trandafir văzut de sus: petale în spirală + frunze
      for (let i = 0; i < 3; i++) {
        const r = 150 - i * 45;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + i * 0.6;
          ctx.moveTo(c + Math.cos(a) * r * 0.45 + r * 0.55, 210 + Math.sin(a) * r * 0.45);
          ctx.arc(c + Math.cos(a) * r * 0.45, 210 + Math.sin(a) * r * 0.45, r * 0.55, 0, Math.PI * 2);
        }
        ctx.fill(); ctx.beginPath();
        ctx.globalCompositeOperation = 'destination-out'; ctx.lineWidth = 8;
        ctx.arc(c, 210, r * 0.8, 0, Math.PI * 1.6); ctx.stroke(); ctx.beginPath();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.lineWidth = 18; ctx.moveTo(c, 330); ctx.quadraticCurveTo(c - 20, 420, c + 10, 490); ctx.stroke(); ctx.beginPath();
      ctx.ellipse(c - 70, 400, 60, 24, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath();
      ctx.ellipse(c + 70, 430, 60, 24, 0.5, 0, Math.PI * 2);
      break;
    }
    case 'wolf': {
      // cap de lup din profil (inspirat din stindardul dacic)
      poly([[110, 300], [200, 170], [230, 60], [290, 150], [330, 90], [350, 190], [450, 260], [470, 300], [380, 320], [330, 380], [300, 470], [200, 440], [150, 380]]);
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath();
      ctx.ellipse(330, 230, 22, 10, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath();
      poly([[400, 300], [470, 300], [400, 315]]); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.beginPath();
      break;
    }
    case 'shield': {
      ctx.moveTo(c, 30); ctx.lineTo(s - 50, 90); ctx.lineTo(s - 60, 260);
      ctx.quadraticCurveTo(s - 90, 420, c, 490); ctx.quadraticCurveTo(90, 420, 60, 260); ctx.lineTo(50, 90); ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.lineWidth = 14;
      ctx.moveTo(c, 64); ctx.lineTo(s - 82, 116); ctx.lineTo(s - 90, 262); ctx.quadraticCurveTo(s - 118, 396, c, 456); ctx.quadraticCurveTo(118, 396, 90, 262); ctx.lineTo(82, 116); ctx.closePath(); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over'; ctx.beginPath();
      break;
    }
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
