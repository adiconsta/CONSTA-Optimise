// Ctrl+T: transformarea liberă, ca în Photoshop.
// - colțurile: tragi de un colț, colțul opus stă pe loc; proporțiile se păstrează (Shift = liber, Alt = din centru);
// - mijlocul marginilor: întinzi doar spre partea aia (marginea opusă stă pe loc);
// - Ctrl + colț (sau „Colțuri libere”): muți doar colțul ăla, imaginea se deformează după el (umple un panou strâmb);
// - puțin în afara colțurilor: rotești (Shift = din 15 în 15 grade);
// - în interior: muți, ca de obicei.
// Enter / „Aplică” păstrează, Esc / „Anulează” revine la cum era la Ctrl+T.
import { useEffect, useRef, useState } from 'react';
import type { Viewport } from '../engine/viewport';
import { useStudio } from '../state/store';
import type { Layer } from '../state/types';
import { currentViewport } from './actions';
import { QUAD_BASE } from '../engine/compositor';

type Frame = NonNullable<ReturnType<Viewport['screenFrame']>>;
type Handle = 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w' | 'rot';

const CORNER: Record<'nw' | 'ne' | 'se' | 'sw', number> = { nw: 0, ne: 1, se: 2, sw: 3 };
const EDGE_CORNERS: Record<'n' | 'e' | 's' | 'w', number[]> = { n: [0, 1], e: [1, 2], s: [2, 3], w: [3, 0] };
const EDGE_MID: Record<'n' | 'e' | 's' | 'w', [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const ROT_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M5 12a7 7 0 1 1 2.05 4.95" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/><path d="M5 12a7 7 0 1 1 2.05 4.95" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M2 9l3 4 3-4z" fill="#fff" stroke="#000"/></svg>',
)}") 12 12, crosshair`;

const sub = (a: [number, number], b: [number, number]): [number, number] => [a[0] - b[0], a[1] - b[1]];
const len = (a: [number, number]) => Math.hypot(a[0], a[1]);
const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const norm180 = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/** Cursorul de redimensionare potrivit cu direcția mânerului pe ecran (cutia poate fi rotită). */
function resizeCursor(dir: [number, number]) {
  const a = ((Math.atan2(dir[1], dir[0]) * 180) / Math.PI + 180) % 180;
  return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][Math.round(a / 45) % 4];
}

function sameFrame(a: Frame | null, b: Frame | null) {
  if (!a || !b) return a === b;
  if (a.region !== b.region || a.facing !== b.facing) return false;
  return a.corners.every((c, i) => Math.abs(c[0] - b.corners[i][0]) < 0.25 && Math.abs(c[1] - b.corners[i][1]) < 0.25);
}

export function FreeTransform() {
  const t = useStudio((s) => s.transform);
  const vp = t ? currentViewport() : null;
  const [frame, setFrame] = useState<Frame | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<null | {
    h: Handle; start: [number, number]; center: [number, number]; l0: Layer; sign: number; distort: boolean;
  }>(null);

  // urmărim cutia pe ecran (se mișcă odată cu camera, zoom-ul pe UV, stratul)
  useEffect(() => {
    if (!t || !vp) { setFrame(null); return; }
    let raf = 0;
    const tick = () => {
      const s = useStudio.getState();
      const l = s.doc.layers.find((x) => x.id === t.id);
      if (!l || l.kind === 'color' || l.kind === 'paint' || (l.placement !== 'sticker' && l.placement !== 'uv')) { s.setTransform(null); return; }
      const f = vp.screenFrame(l);
      setFrame((prev) => (sameFrame(prev, f) ? prev : f));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [t, vp]);

  if (!t || !frame || !vp) return null;
  const c = frame.corners;
  const center = mid(c[0], c[2]);

  const point = (e: PointerEvent | React.PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const begin = (h: Handle) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const s = useStudio.getState();
    const l0 = s.doc.layers.find((x) => x.id === t.id);
    if (!l0) return;
    // în ce sens se rotește pe ecran când crește rotația (depinde din ce parte privești haina)
    let sign = 1;
    if (h === 'rot') {
      const probe = l0.placement === 'sticker' ? { ...l0, sticker: { ...l0.sticker, rotation: l0.sticker.rotation + 10 } } : { ...l0, uv: { ...l0.uv, rotation: l0.uv.rotation + 10 } };
      const f2 = vp.screenFrame(probe);
      if (f2) {
        const a1 = Math.atan2(c[1][1] - center[1], c[1][0] - center[0]);
        const cc = mid(f2.corners[0], f2.corners[2]);
        const a2 = Math.atan2(f2.corners[1][1] - cc[1], f2.corners[1][0] - cc[0]);
        sign = norm180(((a2 - a1) * 180) / Math.PI) >= 0 ? 1 : -1;
      }
    }
    drag.current = { h, start: point(e), center, l0, sign, distort: h !== 'rot' && (e.ctrlKey || e.metaKey || !!t.distort) };
    const move = (ev: PointerEvent) => onMove(ev);
    const up = () => { drag.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onMove = (ev: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const s = useStudio.getState();
    const p = point(ev);
    const v = sub(p, d.center);
    const l0 = d.l0;
    if (d.h === 'rot') {
      const a0 = Math.atan2(d.start[1] - d.center[1], d.start[0] - d.center[0]);
      const a1 = Math.atan2(v[1], v[0]);
      const base = l0.placement === 'sticker' ? l0.sticker.rotation : l0.uv.rotation;
      let rot = base + d.sign * ((a1 - a0) * 180) / Math.PI;
      if (ev.shiftKey) rot = Math.round(rot / 15) * 15;
      rot = Math.round(norm180(rot) * 10) / 10;
      s.updateLayer(t.id, (l) => (l.placement === 'sticker' ? { sticker: { ...l.sticker, rotation: rot } } : { uv: { ...l.uv, rotation: rot } }), 'ft-rot');
      return;
    }
    const q = vp.screenToLocal(l0, p[0], p[1]);
    if (!q) return;
    const base = (l0.quad ?? QUAD_BASE.map(() => [0, 0] as [number, number]));
    // colțuri libere: mutăm doar colțul (sau cele două colțuri ale marginii) trase
    if (d.distort) {
      const idx = d.h in CORNER ? [CORNER[d.h as keyof typeof CORNER]] : EDGE_CORNERS[d.h as 'n' | 'e' | 's' | 'w'];
      const ref = idx.reduce<[number, number]>((a, i) => [a[0] + (QUAD_BASE[i][0] + base[i][0]) / idx.length, a[1] + (QUAD_BASE[i][1] + base[i][1]) / idx.length], [0, 0]);
      const dx = q[0] - ref[0], dy = q[1] - ref[1];
      const quad = base.map((o, i) => (idx.includes(i) ? [o[0] + dx, o[1] + dy] : [o[0], o[1]]) as [number, number]);
      s.updateLayer(t.id, { quad: quad.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] as [number, number]) }, 'ft-quad');
      return;
    }
    // punctul tras (S) și punctul care stă pe loc (A): colțul / marginea opusă, sau centrul cu Alt
    const S: [number, number] = d.h in CORNER ? QUAD_BASE[CORNER[d.h as keyof typeof CORNER]] : EDGE_MID[d.h as 'n' | 'e' | 's' | 'w'];
    const A: [number, number] = ev.altKey ? [0, 0] : [-S[0], -S[1]];
    const span: [number, number] = [S[0] - A[0], S[1] - A[1]];
    let fx = 1, fy = 1;
    if (d.h === 'e' || d.h === 'w') fx = (q[0] - A[0]) / span[0];
    else if (d.h === 'n' || d.h === 's') fy = (q[1] - A[1]) / span[1];
    else if (ev.shiftKey) { fx = (q[0] - A[0]) / span[0]; fy = (q[1] - A[1]) / span[1]; }
    else { fx = fy = ((q[0] - A[0]) * span[0] + (q[1] - A[1]) * span[1]) / (span[0] * span[0] + span[1] * span[1]); }
    fx = Math.max(0.03, fx); fy = Math.max(0.03, fy);
    // centrul nou (în jumătăți din dreptunghiul de la început): punctul ancorat A nu se mișcă
    const ncx = ev.altKey || !span[0] ? 0 : A[0] * (1 - fx);
    const ncy = ev.altKey || !span[1] ? 0 : A[1] * (1 - fy);
    let patch: Partial<Layer>;
    if (l0.placement === 'sticker') {
      const size = clamp(l0.sticker.size * fx, 1, 150);
      const k = size / l0.sticker.size;
      const stretch = clamp((l0.sticker.stretch ?? 1) * (fy / k), 0.05, 20);
      patch = { sticker: { ...l0.sticker, size: Math.round(size * 10) / 10, stretch: Math.round(stretch * 1000) / 1000 } };
    } else {
      const scale = clamp(l0.uv.scale * fx, 0.01, 4);
      const k = scale / l0.uv.scale;
      const stretch = clamp((l0.uv.stretch ?? 1) * (fy / k), 0.05, 20);
      patch = { uv: { ...l0.uv, scale, stretch: Math.round(stretch * 1000) / 1000 } };
    }
    if (ncx || ncy) {
      const moved = vp.shiftLocal(l0, ncx, ncy);
      if (moved.sticker && patch.sticker) patch.sticker = { ...patch.sticker, pos: moved.sticker.pos };
      if (moved.uv && patch.uv) patch.uv = { ...patch.uv, offset: moved.uv.offset };
    }
    s.updateLayer(t.id, patch, 'ft-size');
  };

  const edges: [Handle, [number, number], [number, number]][] = [
    ['n', mid(c[0], c[1]), sub(c[0], c[3])], ['e', mid(c[1], c[2]), sub(c[1], c[0])],
    ['s', mid(c[2], c[3]), sub(c[3], c[0])], ['w', mid(c[3], c[0]), sub(c[0], c[1])],
  ];
  const poly = c.map((p) => p.join(',')).join(' ');
  const dim = !frame.facing;

  return (
    <svg ref={svg} className={`ft ${dim ? 'behind' : ''} ${t.distort ? 'distort' : ''}`}>
      <polygon points={poly} className="ft-box" />
      <line x1={c[0][0]} y1={c[0][1]} x2={c[2][0]} y2={c[2][1]} className="ft-diag" />
      <line x1={c[1][0]} y1={c[1][1]} x2={c[3][0]} y2={c[3][1]} className="ft-diag" />
      {/* zona de rotire: un inel puțin în afara fiecărui colț */}
      {(Object.keys(CORNER) as (keyof typeof CORNER)[]).map((k) => {
        const p = c[CORNER[k]];
        const out = sub(p, center), L = Math.max(1, len(out));
        const q: [number, number] = [p[0] + (out[0] / L) * 14, p[1] + (out[1] / L) * 14];
        return <circle key={'r' + k} cx={q[0]} cy={q[1]} r={16} className="ft-rot" style={{ cursor: ROT_CURSOR }} onPointerDown={begin('rot')} />;
      })}
      {edges.map(([h, p, dir]) => (
        <rect key={h} x={p[0] - 5} y={p[1] - 5} width={10} height={10} rx={2} className="ft-h edge" style={{ cursor: resizeCursor(dir) }} onPointerDown={begin(h)} />
      ))}
      {(Object.keys(CORNER) as (keyof typeof CORNER)[]).map((k) => {
        const p = c[CORNER[k]];
        return <rect key={k} x={p[0] - 6} y={p[1] - 6} width={12} height={12} rx={2} className="ft-h" style={{ cursor: resizeCursor(sub(p, center)) }} onPointerDown={begin(k)} />;
      })}
      <circle cx={center[0]} cy={center[1]} r={4} className="ft-center" />
    </svg>
  );
}
