// Modele generate (fără imagini de pe internet): camuflaj, digital, tigru, leopard, bandana,
// flăcări, tie-dye, carouri, gradient, carbon. Cele marcate „tile” se repetă fără cusătură.
import type { PatternParams, PatternType } from '../state/types';
import { premiumCanvas } from './premium';

const SIZE = 512;

export interface PatternInfo { type: PatternType; label: string; colors: string[]; tile: boolean; premium?: boolean }

export const PATTERNS: PatternInfo[] = [
  { type: 'camo', label: 'Camuflaj', colors: ['#3d4a2c', '#6b6b3a', '#2a2219', '#a39468'], tile: true },
  { type: 'digital', label: 'Camo digital', colors: ['#5a5f63', '#8e9396', '#2f3336', '#c3c6c8'], tile: true },
  { type: 'tiger', label: 'Tigru', colors: ['#d98b2b', '#1a1410', '#f3e3c3', '#1a1410'], tile: true },
  { type: 'leopard', label: 'Leopard', colors: ['#d7b27a', '#2a1c10', '#8a5a2b', '#2a1c10'], tile: true },
  { type: 'bandana', label: 'Bandana', colors: ['#b01e23', '#ffffff', '#111111', '#ffffff'], tile: true },
  { type: 'flames', label: 'Flăcări', colors: ['#111111', '#d6261e', '#ff9a1f', '#ffe066'], tile: false },
  { type: 'tiedye', label: 'Tie-dye', colors: ['#7b2ff7', '#f107a3', '#ffb400', '#00c2ff'], tile: false },
  { type: 'checker', label: 'Carouri', colors: ['#111111', '#f2f2f2', '#111111', '#f2f2f2'], tile: true },
  { type: 'gradient', label: 'Degradeu', colors: ['#111111', '#6a1b9a', '#111111', '#6a1b9a'], tile: false },
  { type: 'carbon', label: 'Carbon', colors: ['#1a1a1a', '#3a3a3a', '#1a1a1a', '#3a3a3a'], tile: true },
  // țesături premium (culori: fundal, auriu, închis, deschis)
  { type: 'filigree', label: 'Filigran (volute)', colors: ['#0c0c0e', '#d9d4c7', '#050506', '#8a8478'], tile: true, premium: true },
  { type: 'roses', label: 'Trandafiri', colors: ['#0d0d10', '#b9b3c7', '#050507', '#5a4f6a'], tile: true, premium: true },
  { type: 'skulls', label: 'Cranii', colors: ['#0a0a0a', '#e3b400', '#000000', '#7a6000'], tile: true, premium: true },
  { type: 'clouds', label: 'Nori japonezi', colors: ['#111214', '#e8e6e0', '#050506', '#6a6a70'], tile: true, premium: true },
  { type: 'mafiamix', label: 'Mafia (colaj)', colors: ['#101012', '#c9a45c', '#050506', '#6a5a3a'], tile: true, premium: true },
  { type: 'seawaves', label: 'Valuri (Marea Neagră)', colors: ['#0b1a2e', '#c9a45c', '#06101d', '#123352'], tile: true, premium: true },
  { type: 'pinstripe', label: 'Dungi de costum', colors: ['#1a1b1f', '#c9a45c', '#0d0d10', '#c8c3b6'], tile: true, premium: true },
  { type: 'meander', label: 'Meandru (Tomis)', colors: ['#0d1a28', '#c9a45c', '#070f18', '#1d3550'], tile: true, premium: true },
  { type: 'mosaic', label: 'Mozaic roman', colors: ['#c9b48a', '#1d3550', '#7a2a1c', '#e8dcc0'], tile: true, premium: true },
  { type: 'folk', label: 'Motive românești', colors: ['#111111', '#b01e23', '#0a0a0a', '#e8e2d4'], tile: true, premium: true },
  { type: 'herringbone', label: 'Herringbone (tweed)', colors: ['#3a3630', '#8a7a5c', '#1e1c18', '#6a6050'], tile: true, premium: true },
  { type: 'paisley', label: 'Paisley', colors: ['#2a0a12', '#c9a45c', '#140508', '#6a1a28'], tile: true, premium: true },
  { type: 'satin', label: 'Satin', colors: ['#0e1a28', '#c9a45c', '#050a12', '#5a7090'], tile: true, premium: true },
  { type: 'anchors', label: 'Ancore', colors: ['#0b1626', '#c9a45c', '#050a12', '#1d3550'], tile: true, premium: true },
  { type: 'royal', label: 'Regal', colors: ['#0d1424', '#c9a45c', '#070b14', '#2a3550'], tile: true, premium: true },
  { type: 'marble', label: 'Marmură aurie', colors: ['#0b1220', '#c9a45c', '#070b14', '#2b3a5c'], tile: true, premium: true },
  { type: 'regalstripes', label: 'Dungi regale', colors: ['#0d1424', '#c9a45c', '#05080f', '#2a3550'], tile: true, premium: true },
  { type: 'damask', label: 'Damasc', colors: ['#141018', '#c9a45c', '#0a080c', '#5a4a6a'], tile: true, premium: true },
  { type: 'monogram', label: 'Monogram', colors: ['#1a120c', '#c9a45c', '#0c0806', '#3a2a1c'], tile: true, premium: true },
  { type: 'snake', label: 'Piele de șarpe', colors: ['#2b2a24', '#c9a45c', '#0e0d0a', '#8a8470'], tile: true, premium: true },
  { type: 'croc', label: 'Croco', colors: ['#1d140e', '#c9a45c', '#080503', '#5a3a26'], tile: true, premium: true },
  { type: 'leather', label: 'Piele', colors: ['#16110e', '#6b4a33', '#050403', '#3a2a20'], tile: true, premium: true },
  { type: 'denim', label: 'Denim', colors: ['#1f3556', '#c9a45c', '#0e1a2c', '#6d86a8'], tile: true, premium: true },
  { type: 'velvet', label: 'Catifea', colors: ['#4a0d1a', '#c9a45c', '#1a0408', '#8a2a3a'], tile: true, premium: true },
  { type: 'tartan', label: 'Tartan', colors: ['#7a1018', '#c9a45c', '#0c1a12', '#1a2a4a'], tile: true, premium: true },
  { type: 'houndstooth', label: 'Pied-de-poule', colors: ['#111111', '#c9a45c', '#000000', '#e8e2d4'], tile: true, premium: true },
  { type: 'argyle', label: 'Argyle', colors: ['#14213d', '#c9a45c', '#0a1020', '#5b2a3a'], tile: true, premium: true },
  { type: 'baroque', label: 'Baroc', colors: ['#0a0a0a', '#c9a45c', '#000000', '#3a2f1a'], tile: true, premium: true },
  { type: 'multicam', label: 'Multicam', colors: ['#8a7d5c', '#5c6448', '#3e3a2c', '#b8a77e'], tile: true, premium: true },
];

export const patternInfo = (t: PatternType) => PATTERNS.find((p) => p.type === t)!;

function hex(c: string): [number, number, number] {
  const n = parseInt(c.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (s ^ (s << 13)) >>> 0, s = (s ^ (s >>> 17)) >>> 0, s = (s ^ (s << 5)) >>> 0) / 4294967296);
}

/** Zgomot pe o rețea care se închide pe margini (deci textura se repetă fără cusătură). */
function makeNoise(seed: number) {
  const r = rng(seed);
  const table = new Float32Array(256 * 256).map(() => r());
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const at = (x: number, y: number, p: number) => table[((((y % p) + p) % p) * 256) + (((x % p) + p) % p)];
  const value = (u: number, v: number, period: number) => {
    const x = u * period, y = v * period;
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = smooth(x - xi), fy = smooth(y - yi);
    const a = at(xi, yi, period), b = at(xi + 1, yi, period), c = at(xi, yi + 1, period), d = at(xi + 1, yi + 1, period);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (u: number, v: number, period: number, octaves = 4) => {
    let s = 0, amp = 0.5, tot = 0, p = period;
    for (let o = 0; o < octaves; o++) { s += value(u, v, p) * amp; tot += amp; amp *= 0.5; p *= 2; }
    return s / tot;
  };
}

export function patternCanvas(p: PatternParams): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const ctx = cv.getContext('2d')!;
  const cols = p.colors.map(hex);
  while (cols.length < 4) cols.push(cols[cols.length - 1] ?? [0, 0, 0]);
  const detail = Math.max(0, Math.min(1, p.detail));
  const img = ctx.createImageData(SIZE, SIZE);
  const d = img.data;
  const put = (i: number, c: [number, number, number]) => { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
  if (premiumCanvas(p, ctx)) return cv;
  const n1 = makeNoise(p.seed), n2 = makeNoise(p.seed + 17), n3 = makeNoise(p.seed + 41);

  const pixels = (fn: (u: number, v: number) => [number, number, number]) => {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) put((y * SIZE + x) * 4, fn(x / SIZE, y / SIZE));
    ctx.putImageData(img, 0, 0);
  };
  const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] =>
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  switch (p.type) {
    case 'camo': {
      const f = 2 + Math.round(detail * 4);
      pixels((u, v) => {
        if (n3(u, v, f + 1) > 0.6) return cols[3];
        if (n2(u, v, f) > 0.56) return cols[2];
        if (n1(u, v, f) > 0.5) return cols[1];
        return cols[0];
      });
      break;
    }
    case 'digital': {
      const block = Math.round(24 - detail * 16); // pixeli mari sau mărunți
      const f = 3 + Math.round(detail * 3);
      pixels((u, v) => {
        const q = (t: number) => (Math.floor((t * SIZE) / block) * block) / SIZE;
        const qu = q(u), qv = q(v);
        if (n3(qu, qv, f + 2) > 0.6) return cols[3];
        if (n2(qu, qv, f) > 0.55) return cols[2];
        if (n1(qu, qv, f) > 0.5) return cols[1];
        return cols[0];
      });
      break;
    }
    case 'tiger': {
      const k = 3 + Math.round(detail * 5);
      pixels((u, v) => {
        const w = n1(u, v, 3) * 1.4;
        const s = Math.sin((u * k + w) * Math.PI * 2);
        const thick = 0.55 + (n2(u, v, 4) - 0.5) * 0.6;
        if (s > thick) return cols[1];
        return mix(cols[0], cols[2], Math.max(0, n3(u, v, 2) - 0.45) * 1.2);
      });
      break;
    }
    case 'leopard': {
      ctx.fillStyle = `rgb(${cols[0].join(',')})`;
      ctx.fillRect(0, 0, SIZE, SIZE);
      const r = rng(p.seed);
      const count = Math.round(40 + detail * 80);
      for (let i = 0; i < count; i++) {
        const x = r() * SIZE, y = r() * SIZE, rad = 10 + r() * (30 - detail * 14);
        for (const [ox, oy] of [[0, 0], [SIZE, 0], [-SIZE, 0], [0, SIZE], [0, -SIZE]]) {
          // inel neregulat + mijloc mai închis
          ctx.fillStyle = `rgb(${cols[1].join(',')})`;
          ctx.beginPath();
          for (let a = 0; a <= 12; a++) {
            const ang = (a / 12) * Math.PI * 2, rr = rad * (0.75 + r() * 0.4);
            ctx.lineTo(x + ox + Math.cos(ang) * rr, y + oy + Math.sin(ang) * rr * 0.8);
          }
          ctx.fill();
          ctx.fillStyle = `rgb(${cols[2].join(',')})`;
          ctx.beginPath(); ctx.ellipse(x + ox, y + oy, rad * 0.5, rad * 0.4, r() * 3, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;
    }
    case 'bandana': {
      ctx.fillStyle = `rgb(${cols[0].join(',')})`;
      ctx.fillRect(0, 0, SIZE, SIZE);
      const cell = SIZE / (2 + Math.round(detail * 2));
      const ink = `rgb(${cols[1].join(',')})`, dark = `rgb(${cols[2].join(',')})`;
      // motive „lacrimă” rotite alternativ, cu puncte și cârlige: stil bandana, desenat de la zero
      for (let gy = 0; gy < SIZE / cell; gy++) {
        for (let gx = 0; gx < SIZE / cell; gx++) {
          const cx = gx * cell + cell / 2, cy = gy * cell + cell / 2;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(((gx + gy) % 2 ? 1 : -1) * 0.7 + (gy % 2) * Math.PI);
          const s = cell * 0.32;
          const drop = () => {
            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.bezierCurveTo(s * 0.9, -s * 0.4, s * 0.8, s * 0.9, 0, s * 0.8);
            ctx.bezierCurveTo(-s * 0.9, s * 0.6, -s * 0.5, -s * 0.2, s * 0.35, -s * 0.55);
          };
          ctx.lineWidth = s * 0.12; ctx.strokeStyle = ink; drop(); ctx.stroke();
          ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, s * 0.25, s * 0.28, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(0, s * 0.25, s * 0.13, 0, Math.PI * 2); ctx.fill();
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            ctx.beginPath(); ctx.arc(Math.cos(a) * s * 1.15, Math.sin(a) * s * 1.15, s * 0.07, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
          // floricele în colțuri
          ctx.fillStyle = ink;
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            ctx.beginPath(); ctx.arc(gx * cell + Math.cos(a) * cell * 0.07, gy * cell + Math.sin(a) * cell * 0.07, cell * 0.035, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      break;
    }
    case 'flames': {
      pixels((u, v) => {
        const h = 1 - v; // înălțimea de jos
        const turb = (n1(u, v * 0.5, 4 + Math.round(detail * 4)) - 0.5) * 0.7;
        const t = h + turb - 0.25 * (1 - detail);
        if (t < 0.15) return mix(cols[3], cols[2], t / 0.15);
        if (t < 0.35) return mix(cols[2], cols[1], (t - 0.15) / 0.2);
        if (t < 0.45) return mix(cols[1], cols[0], (t - 0.35) / 0.1);
        return cols[0];
      });
      break;
    }
    case 'tiedye': {
      pixels((u, v) => {
        const x = u - 0.5, y = v - 0.5;
        const r = Math.hypot(x, y), a = Math.atan2(y, x);
        const t = (a / (Math.PI * 2) + r * (3 + detail * 6) + n1(u, v, 4) * 0.6) % 1;
        const tt = (t + 1) % 1 * 4;
        const i = Math.floor(tt);
        return mix(cols[i % 4], cols[(i + 1) % 4], tt - i);
      });
      break;
    }
    case 'checker': {
      const n = 4 + Math.round(detail * 12);
      pixels((u, v) => ((Math.floor(u * n) + Math.floor(v * n)) % 2 ? cols[1] : cols[0]));
      break;
    }
    case 'gradient': {
      pixels((_u, v) => mix(cols[0], cols[1], Math.pow(v, 0.6 + detail)));
      break;
    }
    case 'carbon': {
      const n = 16 + Math.round(detail * 32);
      pixels((u, v) => {
        const cx = Math.floor(u * n), cy = Math.floor(v * n);
        const fx = u * n - cx, fy = v * n - cy;
        const dir = (cx + cy) % 2;
        const t = dir ? fx : fy;
        return mix(cols[0], cols[1], Math.sin(t * Math.PI) * 0.9);
      });
      break;
    }
  }
  return cv;
}
