// Țesături premium, desenate de la zero (fără imagini de pe internet, fără mărci):
// regal (rețea aurie cu coroane și crini), marmură aurie, dungi regale, damasc, monogram, piele de șarpe, croco.
// Toate se repetă fără cusătură pe 512 px.
import type { PatternParams } from '../state/types';
import { ICON_PATHS } from './iconPaths';

const P2D = new Map<string, Path2D[]>();
const iconPath = (n: string) => { let p = P2D.get(n); if (!p) { p = ICON_PATHS[n].map((d) => new Path2D(d)); P2D.set(n, p); } return p; };

/** Pictograme împrăștiate (rotite, mărimi diferite), cu contur închis, ca un colaj brodat. Se închide pe margini. */
function scatter(ctx: CanvasRenderingContext2D, names: string[], count: number, size: number, fill: string, outline: string, seed: number, jitter = 0.5) {
  const r = rng(seed);
  const items = Array.from({ length: count }, () => ({ x: r() * S, y: r() * S, s: size * (1 - jitter / 2 + r() * jitter), a: (r() - 0.5) * 1.4, n: names[Math.floor(r() * names.length)] }));
  for (const it of items) tiled((ox, oy) => {
    const x = it.x + ox, y = it.y + oy;
    if (x < -it.s || x > S + it.s || y < -it.s || y > S + it.s) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(it.a); ctx.scale(it.s / 512, it.s / 512); ctx.translate(-256, -256);
    for (const p of iconPath(it.n)) { ctx.lineWidth = 34; ctx.strokeStyle = outline; ctx.lineJoin = 'round'; ctx.stroke(p); ctx.fillStyle = fill; ctx.fill(p); }
    ctx.restore();
  });
}

const S = 512;

type RGB = [number, number, number];
const hex = (c: string): RGB => { const n = parseInt(c.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (s ^ (s << 13)) >>> 0, s = (s ^ (s >>> 17)) >>> 0, s = (s ^ (s << 5)) >>> 0) / 4294967296);
}

/** zgomot care se închide pe margini */
function noise(seed: number) {
  const r = rng(seed);
  const t = new Float32Array(256 * 256).map(() => r());
  const sm = (x: number) => x * x * (3 - 2 * x);
  const at = (x: number, y: number, p: number) => t[((((y % p) + p) % p) * 256) + (((x % p) + p) % p)];
  const v = (u: number, w: number, p: number) => {
    const x = u * p, y = w * p, xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const a = at(xi, yi, p), b = at(xi + 1, yi, p), c = at(xi, yi + 1, p), d = at(xi + 1, yi + 1, p);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  return (u: number, w: number, p: number, oct = 5) => { let s = 0, a = 0.5, tot = 0, q = p; for (let i = 0; i < oct; i++) { s += v(u, w, q) * a; tot += a; a *= 0.5; q *= 2; } return s / tot; };
}

/** fundal de țesătură: culoare cu fir fin (granulație) */
function fabricBase(ctx: CanvasRenderingContext2D, base: RGB, seed: number, amount = 0.08) {
  const img = ctx.createImageData(S, S);
  const n = noise(seed);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    const grain = (n(u, v, 64, 2) - 0.5) * 2 * amount + Math.sin((x + y) * 1.3) * amount * 0.25;
    const i = (y * S + x) * 4;
    img.data[i] = base[0] * (1 + grain); img.data[i + 1] = base[1] * (1 + grain); img.data[i + 2] = base[2] * (1 + grain); img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/** auriu „metalic”: degradeu deschis → închis */
function goldFill(ctx: CanvasRenderingContext2D, gold: RGB, y0: number, y1: number) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, css(mix(gold, [255, 250, 225], 0.45)));
  g.addColorStop(0.5, css(gold));
  g.addColorStop(1, css(mix(gold, [40, 25, 5], 0.45)));
  return g;
}

function crown(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string | CanvasGradient) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-0.5 * s, 0.3 * s); ctx.lineTo(-0.55 * s, -0.25 * s); ctx.lineTo(-0.25 * s, 0.02 * s); ctx.lineTo(0, -0.38 * s);
  ctx.lineTo(0.25 * s, 0.02 * s); ctx.lineTo(0.55 * s, -0.25 * s); ctx.lineTo(0.5 * s, 0.3 * s); ctx.closePath();
  ctx.fill();
  ctx.fillRect(-0.52 * s, 0.34 * s, 1.04 * s, 0.13 * s);
  for (const [px, py] of [[-0.55, -0.3], [0, -0.45], [0.55, -0.3]]) { ctx.beginPath(); ctx.arc(px * s, py * s, 0.07 * s, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

/** crin heraldic stilizat (simbol vechi, liber de drepturi), desenat simetric */
function fleur(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string | CanvasGradient) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = fill;
  // petala din mijloc (lance)
  ctx.beginPath();
  ctx.moveTo(0, -0.62);
  ctx.bezierCurveTo(0.2, -0.42, 0.2, -0.12, 0.07, 0.08);
  ctx.lineTo(-0.07, 0.08);
  ctx.bezierCurveTo(-0.2, -0.12, -0.2, -0.42, 0, -0.62);
  ctx.fill();
  // petalele laterale: ies în afară și se întorc în jos ca niște cârlige
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(0.08, 0.06);
    ctx.bezierCurveTo(0.22, -0.28, 0.62, -0.34, 0.58, -0.02);
    ctx.bezierCurveTo(0.56, 0.14, 0.4, 0.18, 0.36, 0.06);
    ctx.bezierCurveTo(0.46, 0.06, 0.48, -0.1, 0.38, -0.12);
    ctx.bezierCurveTo(0.26, -0.12, 0.2, 0.02, 0.16, 0.12);
    ctx.closePath();
    ctx.fill();
    // picioarele de jos
    ctx.beginPath();
    ctx.moveTo(0.05, 0.22); ctx.bezierCurveTo(0.18, 0.28, 0.24, 0.42, 0.14, 0.52); ctx.bezierCurveTo(0.12, 0.42, 0.08, 0.34, 0.02, 0.3);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // banda care le leagă
  ctx.beginPath(); ctx.roundRect(-0.3, 0.1, 0.6, 0.11, 0.04); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-0.05, 0.21); ctx.lineTo(0.05, 0.21); ctx.lineTo(0, 0.4); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function star4(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string | CanvasGradient) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.28 : s; const a = (i * Math.PI) / 4 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** desenează ceva de 9 ori (cu decalaj de o placă), ca motivele de la margine să se închidă perfect */
function tiled(draw: (ox: number, oy: number) => void) {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) draw(ox, oy);
}

function marbleInto(ctx: CanvasRenderingContext2D, x0: number, w: number, a: RGB, b: RGB, vein: RGB, seed: number, detail: number) {
  const img = ctx.getImageData(x0, 0, w, S);
  const n1 = noise(seed), n2 = noise(seed + 9), n3 = noise(seed + 23);
  const f = 2 + Math.round(detail * 2);
  const veinHi = mix(vein, [255, 248, 225], 0.35), veinLo = mix(vein, [40, 25, 5], 0.35);
  for (let y = 0; y < S; y++) for (let x = 0; x < w; x++) {
    const u = (x0 + x) / S, v = y / S;
    // deformare de domeniu: curgerea „lichidă” a marmurei
    const wu = n1(u, v, f) * 1.6, wv = n2(u, v, f) * 1.6;
    const m = n3(u + wu * 0.25, v + wv * 0.25, f + 1);
    const flow = Math.sin((u * 2 + v + wu + wv) * Math.PI * 2) * 0.5 + 0.5;
    // fundal: albastru închis cu valuri mai deschise
    let c = mix(a, b, Math.pow(flow, 2.2) * 0.9 + (m - 0.5) * 0.3);
    // vene aurii: unde câmpul trece prin 0.5, cu grosime variabilă
    const d = Math.abs(m - 0.5);
    const width = 0.012 + n2(v, u, 3) * 0.035;
    if (d < width) {
      const t = 1 - d / width;
      c = mix(c, t > 0.6 ? veinHi : vein, Math.min(1, t * 1.6));
    } else if (d < width * 2.2) c = mix(c, veinLo, (1 - (d - width) / (width * 1.2)) * 0.35);
    // „râuri” mari de aur, ca în marmura de lux
    const river = Math.abs(Math.sin((v * 1 + u * 1 + wu * 0.7) * Math.PI * 2));
    if (river < 0.05) c = mix(c, veinHi, (1 - river / 0.05) * 0.9);
    const i = (y * w + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, x0, 0);
}

export function premiumCanvas(p: PatternParams, ctx: CanvasRenderingContext2D): boolean {
  const c = p.colors.map(hex);
  while (c.length < 4) c.push(c[c.length - 1] ?? [0, 0, 0]);
  const [base, gold, dark, light] = c;
  const detail = Math.max(0, Math.min(1, p.detail));

  switch (p.type) {
    case 'royal': {
      fabricBase(ctx, base, p.seed);
      const d = S / (2 + Math.round(detail * 2)); // distanța dintre liniile rețelei
      ctx.strokeStyle = css(gold, 0.55);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = -S; k <= 2 * S; k += d) {
        ctx.moveTo(k, 0); ctx.lineTo(k + S, S);   // diagonale \
        ctx.moveTo(k, 0); ctx.lineTo(k - S, S);   // diagonale /
      }
      ctx.stroke();
      const fill = goldFill(ctx, gold, -d * 0.2, d * 0.2);
      const n = Math.ceil((2 * S) / d) + 2;
      for (let i = -2; i <= n; i++) for (let j = -2; j <= n; j++) {
        const x = (i * d) / 2, y = (j * d) / 2;
        if (x < -d || x > S + d || y < -d || y > S + d) continue;
        if ((((i + j) % 2) + 2) % 2 === 0) star4(ctx, x, y, d * 0.07, fill);   // intersecțiile rețelei
        else if (((j % 2) + 2) % 2 === 0) crown(ctx, x, y, d * 0.22, goldFill(ctx, gold, y - d * 0.1, y + d * 0.1));
        else fleur(ctx, x, y, d * 0.2, goldFill(ctx, gold, y - d * 0.12, y + d * 0.12));
      }
      return true;
    }
    case 'marble': {
      marbleInto(ctx, 0, S, base, mix(base, light, 0.55), gold, p.seed, detail);
      return true;
    }
    case 'regalstripes': {
      fabricBase(ctx, base, p.seed);
      // benzi (în pixeli, total 512): bandă lată cu marmură aurie în mijloc, dungi fine aurii, panouri închise
      const bands: [number, 'gold' | 'dark' | 'marble' | 'base'][] = [
        [96, 'base'], [6, 'gold'], [10, 'dark'], [30, 'gold'], [10, 'dark'], [6, 'gold'], [10, 'dark'],
        [76, 'marble'], [10, 'dark'], [6, 'gold'], [10, 'dark'], [30, 'gold'], [10, 'dark'], [6, 'gold'], [96, 'base'], [10, 'dark'],
      ];
      const total = bands.reduce((a, b) => a + b[0], 0);
      let x = 0;
      for (const [w0, kind] of bands) {
        const w = Math.round((w0 / total) * S);
        if (kind === 'gold') { ctx.fillStyle = goldFill(ctx, gold, 0, S); ctx.fillRect(x, 0, w, S); }
        if (kind === 'dark') { ctx.fillStyle = css(dark); ctx.fillRect(x, 0, w, S); }
        if (kind === 'marble') marbleInto(ctx, x, w, mix(gold, [60, 40, 10], 0.25), mix(gold, [255, 245, 220], 0.35), mix(gold, [50, 30, 5], 0.6), p.seed + 3, detail);
        x += w;
      }
      // fir fin peste tot
      ctx.globalAlpha = 0.08;
      for (let i = 0; i < S; i += 3) { ctx.fillStyle = i % 6 ? '#000' : '#fff'; ctx.fillRect(0, i, S, 1); }
      ctx.globalAlpha = 1;
      return true;
    }
    case 'damask': {
      fabricBase(ctx, base, p.seed, 0.05);
      const tone = css(mix(mix(base, light, 0.5), gold, 0.25 + detail * 0.4));
      const toneDark = css(mix(base, [0, 0, 0], 0.25));
      const cell = S / 2;
      const motif = (cx: number, cy: number, s: number) => {
        ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
        ctx.fillStyle = tone; ctx.strokeStyle = tone; ctx.lineWidth = 0.025; ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          ctx.save(); ctx.scale(side, 1);
          // frunza mare de sus
          ctx.beginPath(); ctx.moveTo(0.03, -0.1); ctx.bezierCurveTo(0.1, -0.42, 0.42, -0.46, 0.4, -0.2); ctx.bezierCurveTo(0.3, -0.26, 0.16, -0.18, 0.03, -0.1); ctx.fill();
          // frunza de jos, întoarsă
          ctx.beginPath(); ctx.moveTo(0.03, 0.08); ctx.bezierCurveTo(0.22, 0.04, 0.46, 0.14, 0.42, 0.36); ctx.bezierCurveTo(0.3, 0.24, 0.14, 0.24, 0.03, 0.2); ctx.fill();
          // volute
          ctx.beginPath(); ctx.arc(0.44, -0.34, 0.07, Math.PI * 0.2, Math.PI * 1.9); ctx.stroke();
          ctx.beginPath(); ctx.arc(0.47, 0.06, 0.06, -Math.PI * 0.5, Math.PI * 1.2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0.4, -0.2); ctx.quadraticCurveTo(0.5, -0.05, 0.47, 0.0); ctx.stroke();
          // frunzulițe mici
          ctx.beginPath(); ctx.ellipse(0.22, 0.46, 0.05, 0.11, 0.6, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(0.16, -0.48, 0.04, 0.09, -0.5, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        // axul din mijloc: mugur sus, romb, vârf jos
        ctx.beginPath(); ctx.moveTo(0, -0.62); ctx.bezierCurveTo(0.12, -0.5, 0.08, -0.3, 0, -0.22); ctx.bezierCurveTo(-0.08, -0.3, -0.12, -0.5, 0, -0.62); ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -0.18); ctx.lineTo(0.1, 0); ctx.lineTo(0, 0.18); ctx.lineTo(-0.1, 0); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-0.05, 0.22); ctx.lineTo(0.05, 0.22); ctx.lineTo(0, 0.6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = toneDark;
        ctx.beginPath(); ctx.moveTo(0, -0.1); ctx.lineTo(0.05, 0); ctx.lineTo(0, 0.1); ctx.lineTo(-0.05, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      };
      // repetare cu jumătate de pas (half-drop), ca la tapet
      tiled((ox, oy) => {
        motif(ox + cell / 2, oy + cell / 2, cell * 0.85);
        motif(ox + cell * 1.5, oy + cell, cell * 0.85);
        star4(ctx, ox + cell * 1.5, oy, cell * 0.06, tone);
        star4(ctx, ox + cell / 2, oy + cell, cell * 0.06, tone);
      });
      return true;
    }
    case 'monogram': {
      fabricBase(ctx, base, p.seed, 0.06);
      const txt = (p.text || 'CS').slice(0, 3).toUpperCase();
      const cell = S / (3 + Math.round(detail * 2));
      const fill = goldFill(ctx, gold, -cell * 0.25, cell * 0.25);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(cell * (txt.length > 2 ? 0.28 : 0.38))}px Georgia, "Times New Roman", serif`;
      tiled((ox, oy) => {
        for (let gy = 0; gy < S / cell; gy++) for (let gx = 0; gx < S / cell; gx++) {
          const x = ox + gx * cell + cell / 2, y = oy + gy * cell + cell / 2;
          if ((gx + gy) % 2 === 0) {
            ctx.save(); ctx.translate(x, y); ctx.fillStyle = fill; ctx.fillText(txt, 0, 0);
            ctx.strokeStyle = css(gold, 0.6); ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(0, 0, cell * 0.33, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
          } else {
            star4(ctx, x, y, cell * 0.12, css(mix(gold, base, 0.25)));
            ctx.fillStyle = css(dark); ctx.beginPath(); ctx.arc(x, y, cell * 0.025, 0, Math.PI * 2); ctx.fill();
          }
        }
      });
      return true;
    }
    case 'snake': {
      const img = ctx.createImageData(S, S);
      const n = noise(p.seed);
      const cols = 16 + Math.round(detail * 16), sw = S / cols, sh = sw * 0.8;
      const rows = Math.round(S / sh);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const row = Math.floor(y / (S / rows));
        const off = row % 2 ? sw / 2 : 0;
        const fx = (((x + off) % sw) + sw) % sw / sw, fy = (y % (S / rows)) / (S / rows);
        const dx = fx - 0.5, dy = fy - 0.5;
        const edge = Math.min(1, Math.hypot(dx * 1.1, dy * 1.3) * 2);
        const spot = n(x / S, y / S, 4) > 0.55;
        let col = spot ? mix(dark, base, n(x / S, y / S, 16) * 0.5) : mix(base, light, 0.25);
        col = mix(col, [0, 0, 0], Math.pow(edge, 4) * 0.7);
        col = mix(col, gold, (1 - edge) * 0.12);
        const i = (y * S + x) * 4;
        img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'leather': {
      // piele: granulație de pori + cute fine + luciu
      const n = noise(p.seed), n2 = noise(p.seed + 9);
      const img = ctx.createImageData(S, S);
      const pores = 24 + Math.round(detail * 40);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const cell = n(u, v, pores, 2);
        const crease = Math.abs(n2(u, v, 6, 3) - 0.5);
        const pore = Math.pow(1 - Math.abs(cell - 0.5) * 2, 6);
        let t = 0.5 + (n(u, v, 4, 3) - 0.5) * 0.5 - pore * 0.35 + (crease < 0.03 ? -0.3 : 0);
        const sheen = Math.pow(n2(u, v, 3, 2), 3) * 0.6;
        const col = mix(mix(dark, base, Math.max(0, Math.min(1, t * 1.6))), light, sheen * 0.5);
        const i = (y * S + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'denim': {
      // twill 3/1 pe diagonală: fir albastru + fir alb, cu decolorare
      const n = noise(p.seed);
      const img = ctx.createImageData(S, S);
      const pitch = 4;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const tw = ((x + y) % pitch) / pitch;
        const warp = tw < 0.75 ? 1 : 0;
        const slub = (n(u * 0.25, v * 3, 32, 2) - 0.5) * 0.35;
        const fade = Math.max(0, n(u, v, 3, 3) - 0.45) * (0.6 + detail);
        let col = warp ? mix(base, dark, 0.2 - slub) : mix(light, [235, 235, 230], 0.5);
        col = mix(col, light, Math.min(0.7, fade));
        const i = (y * S + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'velvet': {
      // catifea: luciu moale care curge, fără model
      const n = noise(p.seed);
      const img = ctx.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const pile = n(u, v, 3, 4);
        const fine = (n(u, v, 128, 1) - 0.5) * 0.08;
        const t = Math.pow(pile, 1.8) * (0.8 + detail * 0.6);
        const col = mix(mix(dark, base, 0.55 + fine), light, Math.min(1, t));
        const i = (y * S + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'tartan': {
      // carouri scoțiene: benzi încrucișate, țesute (fir peste fir)
      fabricBase(ctx, base, p.seed, 0.05);
      const sett: [RGB, number][] = [[dark, 64], [light, 40], [dark, 10], [base, 70], [gold, 6], [base, 70], [dark, 10], [light, 40], [dark, 64]];
      const total = sett.reduce((a, b) => a + b[1], 0);
      const k = S / total;
      const bands: { c: RGB; a: number; b: number }[] = [];
      let o = 0; for (const [c, w] of sett) { bands.push({ c, a: o * k, b: (o + w) * k }); o += w; }
      const at = (t: number) => bands.find((b) => t >= b.a && t < b.b)?.c ?? base;
      const img = ctx.getImageData(0, 0, S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const twill = ((x + y) >> 1) % 2 === 0;
        const cv = at(x), ch = at(y);
        const col = twill ? mix(cv, ch, 0.35) : mix(ch, cv, 0.35);
        const i = (y * S + x) * 4;
        img.data[i] = img.data[i] * 0.15 + col[0] * 0.85; img.data[i + 1] = img.data[i + 1] * 0.15 + col[1] * 0.85; img.data[i + 2] = img.data[i + 2] * 0.15 + col[2] * 0.85;
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'houndstooth': {
      // pied-de-poule clasic: celula de 8x8 „dinți de câine”
      fabricBase(ctx, light, p.seed, 0.06);
      const cells = 8 + Math.round(detail * 8);
      const cs = S / cells, u = cs / 4;
      ctx.fillStyle = css(base);
      for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
        const x = i * cs, y = j * cs;
        ctx.save(); ctx.translate(x, y);
        ctx.fillRect(0, 0, u * 2, u * 2);
        ctx.beginPath();
        ctx.moveTo(u * 2, 0); ctx.lineTo(u * 3, 0); ctx.lineTo(u * 2, u); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, u * 2); ctx.lineTo(u * 2, u * 2); ctx.lineTo(u * 4, 0); ctx.lineTo(u * 4, u); ctx.lineTo(u * 2, u * 3); ctx.lineTo(u, u * 3); ctx.lineTo(0, u * 4); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(u * 2, u * 3); ctx.lineTo(u * 2, u * 4); ctx.lineTo(u * 3, u * 3); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      return true;
    }
    case 'argyle': {
      // romburi alternante + linii punctate aurii pe diagonală
      fabricBase(ctx, base, p.seed, 0.05);
      const n = 2 + Math.round(detail * 2);
      const w = S / n, h = w * 1.4;
      const rows = Math.ceil(S / (h / 2)) + 2;
      for (let r = -2; r < rows; r++) for (let i = -1; i <= n; i++) {
        const cx = i * w + (r % 2 ? w / 2 : 0), cy = (r * h) / 2;
        ctx.fillStyle = css(((r + 100) % 2) ? light : dark, 0.95);
        ctx.beginPath(); ctx.moveTo(cx, cy - h / 2); ctx.lineTo(cx + w / 2, cy); ctx.lineTo(cx, cy + h / 2); ctx.lineTo(cx - w / 2, cy); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = css(gold, 0.9); ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
      for (let k = -S * 2; k <= S * 2; k += w) {
        ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + (S * w) / h, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k - (S * w) / h, S); ctx.stroke();
      }
      ctx.setLineDash([]);
      return true;
    }
    case 'baroque': {
      // baroc: volute aurii simetrice, în oglindă
      fabricBase(ctx, base, p.seed, 0.06);
      const m = 2 + Math.round(detail);
      const cs = S / m;
      const scroll = (s: number) => {
        ctx.beginPath();
        ctx.moveTo(0, s * 0.45);
        ctx.bezierCurveTo(s * 0.35, s * 0.4, s * 0.45, s * 0.1, s * 0.25, 0);
        ctx.bezierCurveTo(s * 0.1, -s * 0.08, s * 0.05, s * 0.12, s * 0.18, s * 0.12);
        ctx.moveTo(0, -s * 0.45);
        ctx.bezierCurveTo(s * 0.3, -s * 0.42, s * 0.42, -s * 0.2, s * 0.3, -s * 0.08);
        ctx.moveTo(0, s * 0.45); ctx.bezierCurveTo(s * 0.12, s * 0.2, s * 0.06, -s * 0.2, 0, -s * 0.45);
        ctx.stroke();
      };
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) tiled((ox, oy) => {
        const x = i * cs + cs / 2 + ox, y = j * cs + cs / 2 + oy;
        if (x < -cs || x > S + cs || y < -cs || y > S + cs) return;
        ctx.save(); ctx.translate(x, y);
        ctx.strokeStyle = goldFill(ctx, gold, -cs * 0.4, cs * 0.4); ctx.lineWidth = Math.max(2, cs * 0.025); ctx.lineCap = 'round';
        scroll(cs * 0.8); ctx.scale(-1, 1); scroll(cs * 0.8);
        ctx.fillStyle = goldFill(ctx, gold, -cs * 0.08, cs * 0.08);
        fleur(ctx, 0, 0, cs * 0.12, ctx.fillStyle);
        ctx.restore();
        ctx.save(); ctx.translate(x + cs / 2, y + cs / 2);
        star4(ctx, 0, 0, cs * 0.05, css(gold, 0.8));
        ctx.restore();
      });
      return true;
    }
    case 'multicam': {
      // camuflaj în straturi: pete mari moi + pete mici + crenguțe
      const n1 = noise(p.seed), n2 = noise(p.seed + 3), n3 = noise(p.seed + 7);
      const img = ctx.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        let col = mix(base, light, n1(u, v, 3, 3));
        if (n2(u, v, 5, 3) > 0.56) col = mix(col, gold, 0.85);
        if (n3(u, v, 9, 3) > 0.6 + (1 - detail) * 0.05) col = mix(col, dark, 0.9);
        if (n1(u + 0.3, v, 24, 2) > 0.7) col = mix(col, light, 0.6);
        const i = (y * S + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'seawaves': {
      // valurile Mării Negre: arce suprapuse (solzi de val), linii aurii fine pe bleumarin
      fabricBase(ctx, base, p.seed, 0.05);
      const n = 4 + Math.round(detail * 4);
      const r = S / n / 2;
      for (let row = -1; row <= n * 2 + 1; row++) {
        const y = row * r;
        const off = row % 2 ? r : 0;
        for (let i = -1; i <= n + 1; i++) {
          const x = i * 2 * r + off;
          // fiecare val: arce concentrice
          for (let k = 0; k < 4; k++) {
            const rr = r * (1 - k * 0.22);
            ctx.beginPath();
            ctx.arc(x, y + r, rr, Math.PI, 2 * Math.PI);
            ctx.fillStyle = css(k % 2 ? light : dark, 1);
            if (k === 0) { ctx.fillStyle = css(mix(base, dark, 0.3)); ctx.fill(); }
            ctx.strokeStyle = css(gold, k === 0 ? 0.95 : 0.5);
            ctx.lineWidth = k === 0 ? 2.2 : 1.2;
            ctx.stroke();
          }
        }
      }
      return true;
    }
    case 'pinstripe': {
      // costum de mafie: dungi fine de cretă pe stofă închisă
      fabricBase(ctx, base, p.seed, 0.07);
      const gap = S / (8 + Math.round(detail * 8));
      const img = ctx.getImageData(0, 0, S, S);
      const n = noise(p.seed + 1);
      for (let x = 0; x < S; x++) {
        const d = Math.abs(((x % gap) + gap) % gap - gap / 2);
        if (d > 1.6) continue;
        const k = (1 - d / 1.6) * 0.85;
        for (let y = 0; y < S; y++) {
          const chalk = 0.6 + 0.4 * n(x / S, y / S, 64, 2);
          const i = (y * S + x) * 4;
          img.data[i] += (light[0] - img.data[i]) * k * chalk;
          img.data[i + 1] += (light[1] - img.data[i + 1]) * k * chalk;
          img.data[i + 2] += (light[2] - img.data[i + 2]) * k * chalk;
        }
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'anchors': {
      // ancore aurii mici în rețea, cu puncte între ele
      fabricBase(ctx, base, p.seed, 0.06);
      const m = 3 + Math.round(detail * 3);
      const d = S / m;
      const anchor = (x: number, y: number, sz: number) => {
        ctx.save(); ctx.translate(x, y);
        ctx.strokeStyle = goldFill(ctx, gold, -sz, sz); ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = sz * 0.12; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, -sz * 0.78, sz * 0.14, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -sz * 0.64); ctx.lineTo(0, sz * 0.8);
        ctx.moveTo(-sz * 0.38, -sz * 0.42); ctx.lineTo(sz * 0.38, -sz * 0.42);
        ctx.moveTo(-sz * 0.62, sz * 0.28); ctx.quadraticCurveTo(-sz * 0.55, sz * 0.82, 0, sz * 0.82); ctx.quadraticCurveTo(sz * 0.55, sz * 0.82, sz * 0.62, sz * 0.28);
        ctx.stroke(); ctx.restore();
      };
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) tiled((ox, oy) => {
        const x = i * d + d / 2 + ox, y = j * d + d / 2 + oy;
        if (x < -d || x > S + d || y < -d || y > S + d) return;
        anchor(x, y, d * 0.28);
        star4(ctx, x + d / 2, y + d / 2, d * 0.04, css(gold, 0.7));
      });
      return true;
    }
    case 'meander': {
      // meandru grecesc (cheia grecească), ca pe mozaicurile din Tomis: benzi orizontale
      fabricBase(ctx, base, p.seed, 0.05);
      const rows = 2 + Math.round(detail * 2);
      const bh = S / rows;
      const u = bh / 8;
      ctx.strokeStyle = goldFill(ctx, gold, 0, S); ctx.lineWidth = u * 0.9; ctx.lineCap = 'square';
      for (let r = 0; r < rows; r++) {
        const y0 = r * bh + u * 1.5;
        ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(S, y0); ctx.moveTo(0, y0 + u * 5); ctx.lineTo(S, y0 + u * 5); ctx.stroke();
        const step = u * 5;
        const n = Math.round(S / step);
        const st = S / n;
        const k = st / 5;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const x = i * st, y = y0 + u * 0.5;
          // un „cârlig” al meandrului
          ctx.moveTo(x, y + 4 * k); ctx.lineTo(x, y); ctx.lineTo(x + 4 * k, y); ctx.lineTo(x + 4 * k, y + 3 * k);
          ctx.lineTo(x + 2 * k, y + 3 * k); ctx.lineTo(x + 2 * k, y + 1.5 * k);
          ctx.moveTo(x, y + 4 * k); ctx.lineTo(x + st, y + 4 * k);
        }
        ctx.stroke();
      }
      return true;
    }
    case 'mosaic': {
      // mozaic roman: tessere mici, neregulate, în culori de piatră, cu rozete
      const r = rng(p.seed);
      ctx.fillStyle = css(mix(light, dark, 0.5)); ctx.fillRect(0, 0, S, S);
      const t = 10 + Math.round((1 - detail) * 8);
      const n = Math.floor(S / t);
      const cell = S / n;
      const nz = noise(p.seed);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, v = (j + 0.5) / n;
        // rozete: cercuri concentrice pe o rețea
        const gx = (u * 4) % 1 - 0.5, gy = (v * 4) % 1 - 0.5;
        const d = Math.sqrt(gx * gx + gy * gy);
        let col: RGB = d < 0.12 ? gold : d < 0.22 ? dark : d < 0.3 ? base : light;
        if (Math.abs(gx) > 0.47 || Math.abs(gy) > 0.47) col = gold;
        col = mix(col, [0, 0, 0], (nz(u, v, 32, 2) - 0.5) * 0.3 + r() * 0.08);
        ctx.fillStyle = css(col);
        const jx = (r() - 0.5) * 1.5, jy = (r() - 0.5) * 1.5;
        ctx.fillRect(i * cell + 1 + jx, j * cell + 1 + jy, cell - 2, cell - 2);
      }
      return true;
    }
    case 'folk': {
      // motive românești în cruciuliță (ca pe ie): romburi cu cârlige, stele în 8 colțuri
      fabricBase(ctx, base, p.seed, 0.06);
      const g = 64 + Math.round(detail * 32);      // puncte de cusătură pe placă
      const px = S / g;
      const stitch = (x: number, y: number, c: RGB) => {
        ctx.strokeStyle = css(c); ctx.lineWidth = px * 0.32;
        ctx.beginPath();
        ctx.moveTo(x * px + px * 0.15, y * px + px * 0.15); ctx.lineTo(x * px + px * 0.85, y * px + px * 0.85);
        ctx.moveTo(x * px + px * 0.85, y * px + px * 0.15); ctx.lineTo(x * px + px * 0.15, y * px + px * 0.85);
        ctx.stroke();
      };
      const m = g / 4;
      for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) {
        const lx = (x % m) - m / 2 + 0.5, ly = (y % m) - m / 2 + 0.5;
        const d = Math.abs(lx) + Math.abs(ly);
        const ring = Math.round(d);
        const R = m / 2 - 1;
        // romb cu contur dublu + steaua din mijloc + cârlige pe colțuri
        if (ring === Math.round(R) || ring === Math.round(R - 2)) stitch(x, y, gold);
        else if (d < R * 0.35 && (Math.abs(lx) < 0.6 || Math.abs(ly) < 0.6 || Math.abs(Math.abs(lx) - Math.abs(ly)) < 0.6)) stitch(x, y, light);
        else if (ring === Math.round(R * 0.6) && (Math.abs(lx) < 1 || Math.abs(ly) < 1)) stitch(x, y, light);
      }
      return true;
    }
    case 'herringbone': {
      // os de pește: diagonale alternante pe coloane, fir de lână
      const n = noise(p.seed);
      const img = ctx.createImageData(S, S);
      const col = 16 + Math.round((1 - detail) * 16);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const c = Math.floor(x / col);
        const dir = c % 2 ? 1 : -1;
        const t = (((x * dir + y) % 8) + 8) % 8;
        const fiber = (n(x / S, y / S, 128, 2) - 0.5) * 0.4;
        let k = t < 4 ? 0.75 : 0.35;
        if (x % col === 0) k = 0.15;
        const cc = mix(mix(dark, light, k + fiber), gold, n(x / S, y / S, 16, 2) > 0.62 ? 0.25 : 0);
        const i = (y * S + x) * 4; img.data[i] = cc[0]; img.data[i + 1] = cc[1]; img.data[i + 2] = cc[2]; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'paisley': {
      // paisley (ca la cravatele de mătase): picături curbate cu ornament interior
      fabricBase(ctx, base, p.seed, 0.05);
      const m = 2 + Math.round(detail * 2);
      const d = S / m;
      const drop = (s: number) => {
        ctx.beginPath();
        ctx.moveTo(0, s * 0.5);
        ctx.bezierCurveTo(-s * 0.55, s * 0.45, -s * 0.5, -s * 0.2, -s * 0.05, -s * 0.3);
        ctx.bezierCurveTo(s * 0.25, -s * 0.35, s * 0.35, -s * 0.6, s * 0.15, -s * 0.75);
        ctx.bezierCurveTo(s * 0.6, -s * 0.55, s * 0.55, s * 0.4, 0, s * 0.5);
        ctx.closePath();
      };
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) tiled((ox, oy) => {
        const x = i * d + d / 2 + (j % 2 ? d / 2 : 0) + ox, y = j * d + d / 2 + oy;
        if (x < -d || x > S + d || y < -d || y > S + d) return;
        ctx.save(); ctx.translate(x, y); ctx.rotate(((i + j) % 2 ? 0.5 : -0.4));
        drop(d * 0.62); ctx.fillStyle = css(light); ctx.fill();
        ctx.lineWidth = d * 0.018; ctx.strokeStyle = goldFill(ctx, gold, -d * 0.3, d * 0.3); ctx.stroke();
        ctx.scale(0.62, 0.62); drop(d * 0.62); ctx.fillStyle = css(dark); ctx.fill(); ctx.stroke();
        ctx.scale(0.5, 0.5); drop(d * 0.62); ctx.fillStyle = goldFill(ctx, gold, -d * 0.1, d * 0.1); ctx.fill();
        ctx.restore();
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; ctx.beginPath(); ctx.arc(x + d / 2 + Math.cos(a) * d * 0.06, y + Math.sin(a) * d * 0.06, d * 0.018, 0, Math.PI * 2); ctx.fillStyle = css(gold, 0.8); ctx.fill(); }
      });
      return true;
    }
    case 'satin': {
      // satin: luciu lung, care curge pe diagonală, fir foarte fin
      const n = noise(p.seed);
      const img = ctx.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const flow = n(u, v, 2, 3);
        const sheen = Math.pow(0.5 + 0.5 * Math.sin((u + v) * Math.PI * 4 + flow * 6), 6) * (0.6 + detail * 0.6);
        const fine = ((x * 3 + y) % 4 === 0 ? 0.04 : 0);
        const cc = mix(mix(dark, base, 0.7 + fine), light, Math.min(1, sheen));
        const i = (y * S + x) * 4; img.data[i] = cc[0]; img.data[i + 1] = cc[1]; img.data[i + 2] = cc[2]; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }
    case 'filigree': {
      // volute (filigran), ca pe vestele „La Familia”: S-uri în oglindă, cu spirale și o floare mică
      fabricBase(ctx, base, p.seed, 0.06);
      const m = 3 + Math.round(detail * 3);
      const d = S / m;
      const vol = (s: number) => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(s * 0.25, -s * 0.05, s * 0.4, -s * 0.3, s * 0.3, -s * 0.42);
        ctx.bezierCurveTo(s * 0.22, -s * 0.52, s * 0.1, -s * 0.44, s * 0.16, -s * 0.36);
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-s * 0.2, s * 0.05, -s * 0.38, s * 0.28, -s * 0.28, s * 0.4);
        ctx.bezierCurveTo(-s * 0.2, s * 0.5, -s * 0.06, s * 0.42, -s * 0.13, s * 0.33);
        ctx.stroke();
      };
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) tiled((ox, oy) => {
        const x = i * d + d / 2 + ox, y = j * d + d / 2 + oy;
        if (x < -d || x > S + d || y < -d || y > S + d) return;
        ctx.save(); ctx.translate(x, y);
        for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          ctx.save(); ctx.scale(sx, sy);
          ctx.strokeStyle = css(dark); ctx.lineWidth = d * 0.07; ctx.lineCap = 'round'; vol(d * 0.95);
          ctx.strokeStyle = css(gold); ctx.lineWidth = d * 0.04; vol(d * 0.95);
          ctx.strokeStyle = css(mix(gold, [255, 255, 255], 0.5), 0.6); ctx.lineWidth = d * 0.012; vol(d * 0.95);
          ctx.restore();
        }
        // floarea din colțul celulei
        ctx.translate(d / 2, d / 2);
        for (let k = 0; k < 4; k++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, -d * 0.07, d * 0.035, d * 0.07, 0, 0, Math.PI * 2); ctx.fillStyle = css(gold); ctx.fill(); ctx.strokeStyle = css(dark); ctx.lineWidth = d * 0.012; ctx.stroke(); }
        ctx.restore();
      });
      return true;
    }
    case 'roses': {
      fabricBase(ctx, base, p.seed, 0.05);
      scatter(ctx, ['rose', 'shut-rose'], 18 + Math.round(detail * 30), S * 0.2, css(light), css(dark), p.seed);
      scatter(ctx, ['rose', 'shut-rose'], 10 + Math.round(detail * 16), S * 0.26, css(gold), css(dark), p.seed + 5);
      return true;
    }
    case 'skulls': {
      fabricBase(ctx, base, p.seed, 0.05);
      scatter(ctx, ['death-skull', 'pirate-skull', 'crowned-skull'], 6 + Math.round(detail * 8), S * 0.32, css(light), css(dark), p.seed, 0.6);
      scatter(ctx, ['death-skull', 'pirate-skull', 'crowned-skull'], 6 + Math.round(detail * 8), S * 0.28, css(gold), css(dark), p.seed + 3, 0.6);
      return true;
    }
    case 'clouds': {
      // nori japonezi: spirale în ciorchine, contur deschis pe fond închis
      fabricBase(ctx, base, p.seed, 0.05);
      const r = rng(p.seed);
      const n = 7 + Math.round(detail * 8);
      const cloud = (x: number, y: number, s: number) => {
        ctx.save(); ctx.translate(x, y);
        const curls = [[-0.6, 0.1, 0.32], [-0.2, -0.15, 0.4], [0.25, -0.05, 0.36], [0.62, 0.12, 0.28]];
        ctx.beginPath(); ctx.moveTo(-s * 0.95, s * 0.3); ctx.lineTo(s * 0.95, s * 0.3);
        for (const [cx, cy, rr] of curls) { ctx.moveTo(cx * s + rr * s, cy * s); ctx.arc(cx * s, cy * s, rr * s, 0, Math.PI, true); }
        ctx.fillStyle = css(base); ctx.fill();
        ctx.lineWidth = s * 0.07; ctx.strokeStyle = css(gold); ctx.stroke();
        for (const [cx, cy, rr] of curls) {
          ctx.beginPath();
          for (let t = 0; t < 7.5; t += 0.15) { const rad = rr * s * (1 - t / 9); ctx.lineTo(cx * s + Math.cos(Math.PI + t) * rad * 0.8, cy * s + Math.sin(Math.PI + t) * rad * 0.8); }
          ctx.lineWidth = s * 0.04; ctx.stroke();
        }
        ctx.restore();
      };
      const items = Array.from({ length: n }, () => ({ x: r() * S, y: r() * S, s: S * (0.09 + r() * 0.06) }));
      for (const it of items) tiled((ox, oy) => { const x = it.x + ox, y = it.y + oy; if (x > -S * 0.2 && x < S * 1.2 && y > -S * 0.2 && y < S * 1.2) cloud(x, y, it.s); });
      return true;
    }
    case 'mafiamix': {
      fabricBase(ctx, base, p.seed, 0.05);
      scatter(ctx, ['revolver', 'money-stack', 'card-ace-spades', 'dagger-rose', 'death-skull', 'rose', 'anchor', 'fleur-de-lys'], 22 + Math.round(detail * 22), S * 0.2, css(gold), css(dark), p.seed, 0.6);
      scatter(ctx, ['card-ace-spades', 'rose', 'fleur-de-lys'], 10, S * 0.14, css(light), css(dark), p.seed + 9, 0.5);
      return true;
    }
    case 'croc': {
      fabricBase(ctx, base, p.seed, 0.04);
      const r = rng(p.seed);
      const rows = 6 + Math.round(detail * 6);
      const h = S / rows;
      for (let row = 0; row < rows; row++) {
        let x = (row % 2) * -h * 0.4;
        while (x < S) {
          const w = h * (0.8 + r() * 0.7);
          const pad = h * 0.07;
          for (const ox of [-S, 0, S]) {
            const g = ctx.createLinearGradient(0, row * h, 0, row * h + h);
            g.addColorStop(0, css(mix(base, light, 0.35)));
            g.addColorStop(1, css(mix(base, dark, 0.5)));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.roundRect(x + ox + pad, row * h + pad, w - pad * 2, h - pad * 2, h * 0.25);
            ctx.fill();
          }
          x += w;
        }
      }
      // luciu fin
      ctx.globalAlpha = 0.12; ctx.fillStyle = css(gold); ctx.fillRect(0, 0, S, S); ctx.globalAlpha = 1;
      return true;
    }
  }
  return false;
}
