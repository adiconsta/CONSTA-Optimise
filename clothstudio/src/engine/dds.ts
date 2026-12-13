// Scrierea texturilor în formatul DDS (cel din care se construiește .ytd-ul pentru GTA V).
// DXT1 / DXT5 (BC1 / BC3) cu mipmap-uri, sau necomprimat (A8R8G8B8).

export type DdsFormat = 'dxt1' | 'dxt5' | 'rgba' | 'bc7';

interface Mip { w: number; h: number; data: Uint8Array }

/** Lanțul de mipmap-uri (fiecare nivel e jumătate din cel anterior), până la 1×1. */
export function buildMips(width: number, height: number, rgba: Uint8Array): Mip[] {
  const mips: Mip[] = [{ w: width, h: height, data: rgba }];
  let cur = mips[0];
  while (cur.w > 1 || cur.h > 1) {
    const w = Math.max(1, cur.w >> 1), h = Math.max(1, cur.h >> 1);
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 4; c++) {
          let s = 0, n = 0;
          for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
            const sx = Math.min(cur.w - 1, x * 2 + dx), sy = Math.min(cur.h - 1, y * 2 + dy);
            s += cur.data[(sy * cur.w + sx) * 4 + c]; n++;
          }
          out[(y * w + x) * 4 + c] = Math.round(s / n);
        }
      }
    }
    cur = { w, h, data: out };
    mips.push(cur);
  }
  return mips;
}

const to565 = (r: number, g: number, b: number) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
const from565 = (c: number): [number, number, number] => {
  const r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
};

/** Un bloc 4×4 de culoare (BC1): capetele pe axa principală, apoi cel mai apropiat dintre 4 tonuri. */
function encodeColorBlock(px: Uint8Array, out: Uint8Array, o: number) {
  // media și axa de variație maximă (aproximată din min/max pe fiecare canal, orientată după covarianță)
  let mr = 0, mg = 0, mb = 0;
  for (let i = 0; i < 16; i++) { mr += px[i * 4]; mg += px[i * 4 + 1]; mb += px[i * 4 + 2]; }
  mr /= 16; mg /= 16; mb /= 16;
  let crg = 0, crb = 0, cgb = 0, crr = 0, cgg = 0, cbb = 0;
  for (let i = 0; i < 16; i++) {
    const r = px[i * 4] - mr, g = px[i * 4 + 1] - mg, b = px[i * 4 + 2] - mb;
    crr += r * r; cgg += g * g; cbb += b * b; crg += r * g; crb += r * b; cgb += g * b;
  }
  // iterație de putere pentru vectorul propriu dominant
  let vr = 1, vg = 1, vb = 1;
  for (let k = 0; k < 6; k++) {
    const nr = crr * vr + crg * vg + crb * vb;
    const ng = crg * vr + cgg * vg + cgb * vb;
    const nb = crb * vr + cgb * vg + cbb * vb;
    const len = Math.hypot(nr, ng, nb) || 1;
    vr = nr / len; vg = ng / len; vb = nb / len;
  }
  let minT = Infinity, maxT = -Infinity;
  for (let i = 0; i < 16; i++) {
    const t = (px[i * 4] - mr) * vr + (px[i * 4 + 1] - mg) * vg + (px[i * 4 + 2] - mb) * vb;
    if (t < minT) minT = t;
    if (t > maxT) maxT = t;
  }
  // mică retragere spre centru, reduce eroarea medie
  const inset = (maxT - minT) / 32;
  minT += inset; maxT -= inset;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  let c0 = to565(clamp(mr + vr * maxT), clamp(mg + vg * maxT), clamp(mb + vb * maxT));
  let c1 = to565(clamp(mr + vr * minT), clamp(mg + vg * minT), clamp(mb + vb * minT));
  if (c0 < c1) [c0, c1] = [c1, c0];
  let indices = 0;
  if (c0 !== c1) {
    const a = from565(c0), b = from565(c1);
    const pal = [a, b, a.map((v, i) => (2 * v + b[i]) / 3), a.map((v, i) => (v + 2 * b[i]) / 3)];
    for (let i = 15; i >= 0; i--) {
      let best = 0, bd = Infinity;
      for (let k = 0; k < 4; k++) {
        const dr = px[i * 4] - pal[k][0], dg = px[i * 4 + 1] - pal[k][1], db = px[i * 4 + 2] - pal[k][2];
        const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if (d < bd) { bd = d; best = k; }
      }
      indices = (indices << 2) | best;
    }
  }
  out[o] = c0 & 255; out[o + 1] = c0 >> 8; out[o + 2] = c1 & 255; out[o + 3] = c1 >> 8;
  out[o + 4] = indices & 255; out[o + 5] = (indices >>> 8) & 255; out[o + 6] = (indices >>> 16) & 255; out[o + 7] = (indices >>> 24) & 255;
}

/** Bloc de alfa (BC3): 8 trepte între min și max. */
function encodeAlphaBlock(px: Uint8Array, out: Uint8Array, o: number) {
  let a0 = 0, a1 = 255;
  for (let i = 0; i < 16; i++) { const a = px[i * 4 + 3]; if (a > a0) a0 = a; if (a < a1) a1 = a; }
  out[o] = a0; out[o + 1] = a1;
  const pal = [a0, a1];
  for (let k = 1; k < 7; k++) pal.push(a0 === a1 ? a0 : ((7 - k) * a0 + k * a1) / 7);
  let bits = 0n;
  for (let i = 0; i < 16; i++) {
    const a = px[i * 4 + 3];
    let best = 0, bd = Infinity;
    for (let k = 0; k < 8; k++) { const d = Math.abs(a - pal[k]); if (d < bd) { bd = d; best = k; } }
    bits |= BigInt(best) << BigInt(i * 3);
  }
  for (let i = 0; i < 6; i++) out[o + 2 + i] = Number((bits >> BigInt(i * 8)) & 255n);
}

function compress(m: Mip, fmt: 'dxt1' | 'dxt5'): Uint8Array {
  const bw = Math.max(1, Math.ceil(m.w / 4)), bh = Math.max(1, Math.ceil(m.h / 4));
  const bs = fmt === 'dxt1' ? 8 : 16;
  const out = new Uint8Array(bw * bh * bs);
  const block = new Uint8Array(64);
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const sx = Math.min(m.w - 1, bx * 4 + x), sy = Math.min(m.h - 1, by * 4 + y);
        const si = (sy * m.w + sx) * 4, di = (y * 4 + x) * 4;
        block[di] = m.data[si]; block[di + 1] = m.data[si + 1]; block[di + 2] = m.data[si + 2]; block[di + 3] = m.data[si + 3];
      }
      const o = (by * bw + bx) * bs;
      if (fmt === 'dxt5') { encodeAlphaBlock(block, out, o); encodeColorBlock(block, out, o + 8); }
      else encodeColorBlock(block, out, o);
    }
  }
  return out;
}

export function hasAlpha(rgba: Uint8Array) {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) return true;
  return false;
}

/** Fișier .dds complet. Rândul 0 al imaginii = sus. (BC7: folosește encodeDdsAsync.) */
export function encodeDds(width: number, height: number, rgba: Uint8Array, format: DdsFormat): Uint8Array {
  if (format === 'bc7') throw new Error('BC7 se face cu encodeDdsAsync');
  const mips = buildMips(width, height, rgba);
  const bodies = mips.map((m) => {
    if (format === 'rgba') {
      const b = new Uint8Array(m.w * m.h * 4);
      for (let i = 0; i < m.w * m.h; i++) {
        b[i * 4] = m.data[i * 4 + 2]; b[i * 4 + 1] = m.data[i * 4 + 1]; b[i * 4 + 2] = m.data[i * 4]; b[i * 4 + 3] = m.data[i * 4 + 3];
      }
      return b;
    }
    return compress(m, format as 'dxt1' | 'dxt5');
  });
  return writeDds(width, height, format, bodies);
}

function writeDds(width: number, height: number, format: DdsFormat, bodies: Uint8Array[]): Uint8Array {
  const dx10 = format === 'bc7';
  const headerSize = dx10 ? 148 : 128;
  const header = new DataView(new ArrayBuffer(headerSize));
  const u32 = (off: number, v: number) => header.setUint32(off, v >>> 0, true);
  u32(0, 0x20534444); // "DDS "
  u32(4, 124);
  const compressed = format !== 'rgba';
  u32(8, 0x1 | 0x2 | 0x4 | 0x1000 | 0x20000 | (compressed ? 0x80000 : 0x8));
  u32(12, height);
  u32(16, width);
  u32(20, compressed ? bodies[0].length : width * 4);
  u32(24, 0);
  u32(28, bodies.length);
  // pixel format @ 76
  u32(76, 32);
  if (compressed) {
    u32(80, 0x4);
    u32(84, dx10 ? 0x30315844 : format === 'dxt1' ? 0x31545844 : 0x35545844); // "DX10" / "DXT1" / "DXT5"
  } else {
    u32(80, 0x41);
    u32(88, 32);
    u32(92, 0x00ff0000); u32(96, 0x0000ff00); u32(100, 0x000000ff); u32(104, 0xff000000);
  }
  u32(108, 0x1000 | 0x400000 | 0x8);
  if (dx10) {
    u32(128, 98); // DXGI_FORMAT_BC7_UNORM
    u32(132, 3); // TEXTURE2D
    u32(136, 0);
    u32(140, 1); // arraySize
    u32(144, 0);
  }
  const total = headerSize + bodies.reduce((s, b) => s + b.length, 0);
  const out = new Uint8Array(total);
  out.set(new Uint8Array(header.buffer), 0);
  let o = headerSize;
  for (const b of bodies) { out.set(b, o); o += b.length; }
  return out;
}

/** PNG din pixeli RGBA (prin canvas). */
export async function encodePng(width: number, height: number, rgba: Uint8Array): Promise<Uint8Array> {
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  const blob = await new Promise<Blob>((res) => cv.toBlob((b) => res(b!), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

/** Ca encodeDds, dar BC7 se comprimă pe mai multe fire (Web Workers), fără să înghețe editorul. */
export async function encodeDdsAsync(width: number, height: number, rgba: Uint8Array, format: DdsFormat, onProgress?: (f: number) => void): Promise<Uint8Array> {
  if (format !== 'bc7') return encodeDds(width, height, rgba, format);
  const mips = buildMips(width, height, rgba);
  const threads = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
  const workers = Array.from({ length: threads }, () => new Worker(new URL('./bc7.worker.ts', import.meta.url), { type: 'module' }));
  try {
    const totalRows = mips.reduce((s, m) => s + Math.max(1, Math.ceil(m.h / 4)), 0);
    let doneRows = 0;
    const bodies: Uint8Array[] = [];
    for (const m of mips) {
      const rows = Math.max(1, Math.ceil(m.h / 4));
      const per = Math.ceil(rows / threads);
      const parts = await Promise.all(workers.map((wk, i) => {
        const rowStart = i * per, rowEnd = Math.min(rows, rowStart + per);
        if (rowStart >= rowEnd) return Promise.resolve(new Uint8Array(0));
        return new Promise<Uint8Array>((resolve, reject) => {
          wk.onmessage = (e: MessageEvent<{ out: Uint8Array }>) => { doneRows += rowEnd - rowStart; onProgress?.(doneRows / totalRows); resolve(e.data.out); };
          wk.onerror = (e) => reject(new Error('BC7: ' + e.message));
          wk.postMessage({ w: m.w, h: m.h, data: m.data, rowStart, rowEnd, job: i });
        });
      }));
      const body = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
      let o = 0;
      for (const p of parts) { body.set(p, o); o += p.length; }
      bodies.push(body);
    }
    return writeDds(width, height, 'bc7', bodies);
  } finally {
    workers.forEach((w) => w.terminate());
  }
}
