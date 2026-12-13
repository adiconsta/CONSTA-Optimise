// Encoder BC7 (modul 6: RGBA, un singur set de capete, indici pe 4 biți = 16 nuanțe pe bloc).
// Față de DXT1/DXT5 (4 nuanțe pe bloc, culori pe 16 biți), degradeurile, auriul și logo-urile fine ies mult mai curat.

const W4 = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];

/** Capătul pe 7 biți + bitul p (comun pe toate canalele) cel mai apropiat de valoarea dorită. */
function quantEndpoint(v: Float32Array | number[], out: Int32Array) {
  let best = Infinity;
  for (let p = 0; p < 2; p++) {
    let err = 0;
    const q = [0, 0, 0, 0];
    for (let c = 0; c < 4; c++) {
      const c7 = Math.max(0, Math.min(127, Math.round((v[c] - p) / 2)));
      q[c] = c7;
      const d = c7 * 2 + p - v[c];
      err += d * d;
    }
    if (err < best) { best = err; out[0] = q[0]; out[1] = q[1]; out[2] = q[2]; out[3] = q[3]; out[4] = p; }
  }
}

const e0q = new Int32Array(5), e1q = new Int32Array(5);
const pal = new Int32Array(64);
const idx = new Uint8Array(16);
const bestIdx = new Uint8Array(16);
const ea = new Float32Array(4), eb = new Float32Array(4);

function buildPalette() {
  for (let c = 0; c < 4; c++) {
    const a = e0q[c] * 2 + e0q[4], b = e1q[c] * 2 + e1q[4];
    for (let i = 0; i < 16; i++) pal[i * 4 + c] = ((64 - W4[i]) * a + W4[i] * b + 32) >> 6;
  }
}

/** Indicii cei mai buni pentru paleta curentă; întoarce eroarea totală. */
function assign(px: Uint8Array): number {
  let total = 0;
  for (let i = 0; i < 16; i++) {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], a = px[i * 4 + 3];
    let bd = Infinity, bi = 0;
    for (let k = 0; k < 16; k++) {
      const dr = pal[k * 4] - r, dg = pal[k * 4 + 1] - g, db = pal[k * 4 + 2] - b, da = pal[k * 4 + 3] - a;
      const d = dr * dr + dg * dg + db * db + da * da;
      if (d < bd) { bd = d; bi = k; }
    }
    idx[i] = bi;
    total += bd;
  }
  return total;
}

/** Capete noi din indici (cele mai mici pătrate), pentru fiecare canal. */
function refit(px: Uint8Array) {
  let aa = 0, ab = 0, bb = 0;
  const ax = [0, 0, 0, 0], bx = [0, 0, 0, 0];
  for (let i = 0; i < 16; i++) {
    const t = W4[idx[i]] / 64, s = 1 - t;
    aa += s * s; ab += s * t; bb += t * t;
    for (let c = 0; c < 4; c++) { ax[c] += s * px[i * 4 + c]; bx[c] += t * px[i * 4 + c]; }
  }
  const det = aa * bb - ab * ab;
  if (Math.abs(det) < 1e-6) return false;
  for (let c = 0; c < 4; c++) {
    ea[c] = Math.max(0, Math.min(255, (ax[c] * bb - bx[c] * ab) / det));
    eb[c] = Math.max(0, Math.min(255, (bx[c] * aa - ax[c] * ab) / det));
  }
  return true;
}

function encodeBlock(px: Uint8Array, out: Uint8Array, o: number) {
  // axa principală (RGBA) prin iterația puterii pe covarianță
  const mean = [0, 0, 0, 0];
  for (let i = 0; i < 16; i++) for (let c = 0; c < 4; c++) mean[c] += px[i * 4 + c];
  for (let c = 0; c < 4; c++) mean[c] /= 16;
  const cov = new Float64Array(16);
  for (let i = 0; i < 16; i++) {
    const d = [px[i * 4] - mean[0], px[i * 4 + 1] - mean[1], px[i * 4 + 2] - mean[2], px[i * 4 + 3] - mean[3]];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) cov[a * 4 + b] += d[a] * d[b];
  }
  let axis = [0.57, 0.57, 0.57, 0.1];
  for (let it = 0; it < 6; it++) {
    const n = [0, 0, 0, 0];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) n[a] += cov[a * 4 + b] * axis[b];
    const len = Math.hypot(n[0], n[1], n[2], n[3]);
    if (len < 1e-9) break;
    axis = n.map((v) => v / len);
  }
  let tmin = Infinity, tmax = -Infinity;
  for (let i = 0; i < 16; i++) {
    let t = 0;
    for (let c = 0; c < 4; c++) t += (px[i * 4 + c] - mean[c]) * axis[c];
    if (t < tmin) tmin = t;
    if (t > tmax) tmax = t;
  }
  for (let c = 0; c < 4; c++) {
    ea[c] = Math.max(0, Math.min(255, mean[c] + axis[c] * tmin));
    eb[c] = Math.max(0, Math.min(255, mean[c] + axis[c] * tmax));
  }

  let bestErr = Infinity;
  const b0 = new Int32Array(5), b1 = new Int32Array(5);
  for (let iter = 0; iter < 3; iter++) {
    quantEndpoint(ea, e0q); quantEndpoint(eb, e1q);
    buildPalette();
    const err = assign(px);
    if (err < bestErr) { bestErr = err; b0.set(e0q); b1.set(e1q); bestIdx.set(idx); }
    if (err === 0 || !refit(px)) break;
  }

  // indicele pixelului 0 trebuie să aibă bitul de sus 0: altfel inversăm capetele
  if (bestIdx[0] >= 8) {
    const t = Int32Array.from(b0); b0.set(b1); b1.set(t);
    for (let i = 0; i < 16; i++) bestIdx[i] = 15 - bestIdx[i];
  }

  // scrierea celor 128 de biți
  out.fill(0, o, o + 16);
  let bit = 0;
  const put = (v: number, n: number) => {
    for (let k = 0; k < n; k++) {
      if ((v >> k) & 1) out[o + ((bit + k) >> 3)] |= 1 << ((bit + k) & 7);
    }
    bit += n;
  };
  put(1 << 6, 7); // modul 6
  for (let c = 0; c < 4; c++) { put(b0[c], 7); put(b1[c], 7); }
  put(b0[4], 1); put(b1[4], 1);
  put(bestIdx[0], 3);
  for (let i = 1; i < 16; i++) put(bestIdx[i], 4);
}

/** Comprimă o imagine RGBA (rândul 0 = sus) în blocuri BC7, rândurile de blocuri [rowStart, rowEnd). */
export function bc7Rows(w: number, h: number, data: Uint8Array, rowStart: number, rowEnd: number): Uint8Array {
  const bw = Math.max(1, Math.ceil(w / 4));
  const out = new Uint8Array((rowEnd - rowStart) * bw * 16);
  const block = new Uint8Array(64);
  for (let by = rowStart; by < rowEnd; by++) {
    for (let bx = 0; bx < bw; bx++) {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const sx = Math.min(w - 1, bx * 4 + x), sy = Math.min(h - 1, by * 4 + y);
        const si = (sy * w + sx) * 4, di = (y * 4 + x) * 4;
        block[di] = data[si]; block[di + 1] = data[si + 1]; block[di + 2] = data[si + 2]; block[di + 3] = data[si + 3];
      }
      encodeBlock(block, out, ((by - rowStart) * bw + bx) * 16);
    }
  }
  return out;
}
