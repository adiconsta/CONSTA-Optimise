// „Scoate fundalul”: găsește culoarea fundalului pe marginile imaginii și o scoate pornind de la margini,
// cu margini netede (fără contur alb/negru în jurul logo-ului).

export interface BgResult { dataUrl: string; removed: number; already: boolean }

function dominantBorderColor(d: Uint8ClampedArray, w: number, h: number): [number, number, number] | null {
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  const add = (i: number) => {
    if (d[i + 3] < 200) return;
    const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
    const e = bins.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2];
    bins.set(k, e);
  };
  for (let x = 0; x < w; x++) { add(x * 4); add(((h - 1) * w + x) * 4); }
  for (let y = 0; y < h; y++) { add(y * w * 4); add((y * w + w - 1) * 4); }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const e of bins.values()) if (!best || e.n > best.n) best = e;
  if (!best) return null;
  return [best.r / best.n, best.g / best.n, best.b / best.n];
}

/**
 * tolerance: 0..100 (cât de diferită poate fi o nuanță ca să fie tot fundal).
 * holes: scoate și golurile din interior care au aceeași culoare (în litere, inele).
 */
export async function removeBackground(src: string, tolerance = 30, holes = false): Promise<BgResult> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;

  // marginile deja transparente: imaginea n-are fundal de scos
  let clear = 0, border = 0;
  for (let x = 0; x < w; x += 2) { border += 2; if (d[x * 4 + 3] < 20) clear++; if (d[((h - 1) * w + x) * 4 + 3] < 20) clear++; }
  if (clear / border > 0.6) return { dataUrl: src, removed: 0, already: true };

  const bg = dominantBorderColor(d, w, h);
  if (!bg) return { dataUrl: src, removed: 0, already: true };
  const tol = 12 + tolerance * 1.6; // distanță RGB
  const soft = tol * 0.9; // banda în care marginea devine semi-transparentă
  const dist = (i: number) => Math.hypot(d[i] - bg[0], d[i + 1] - bg[1], d[i + 2] - bg[2]);

  const n = w * h;
  const state = new Uint8Array(n); // 1 = fundal
  const queue = new Int32Array(n);
  let qh = 0, qt = 0;
  const seed = (p: number) => { if (!state[p] && (d[p * 4 + 3] < 20 || dist(p * 4) < tol)) { state[p] = 1; queue[qt++] = p; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (qh < qt) {
    const p = queue[qh++];
    const x = p % w, y = (p / w) | 0;
    if (x > 0) seed(p - 1);
    if (x < w - 1) seed(p + 1);
    if (y > 0) seed(p - w);
    if (y < h - 1) seed(p + w);
  }
  if (holes) {
    // golurile dinăuntru: doar zone care sunt foarte aproape de culoarea fundalului
    for (let p = 0; p < n; p++) if (!state[p] && dist(p * 4) < tol * 0.6) state[p] = 1;
  }

  let removed = 0;
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    if (state[p]) { d[i + 3] = 0; removed++; continue; }
    // marginea: pixelii lângă fundal, apropiați ca nuanță, devin parțial transparenți și își pierd tenta fundalului
    const x = p % w, y = (p / w) | 0;
    const nearBg = (x > 0 && state[p - 1]) || (x < w - 1 && state[p + 1]) || (y > 0 && state[p - w]) || (y < h - 1 && state[p + w]);
    if (!nearBg) continue;
    const dd = dist(i);
    if (dd >= tol + soft) continue;
    const a = Math.max(0.05, Math.min(1, (dd - tol * 0.5) / (soft + tol * 0.5)));
    for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, (d[i + k] - bg[k] * (1 - a)) / a));
    d[i + 3] = Math.round(d[i + 3] * a);
  }
  ctx.putImageData(data, 0, 0);
  return { dataUrl: c.toDataURL('image/png'), removed, already: false };
}
