import { useMemo } from 'react';
import { shapeCanvas } from '../engine/sources';
import { patternCanvas, patternInfo } from '../engine/patterns';
import type { PatternType, ShapeType } from '../state/types';

const cache = new Map<string, string>();

/** Miniatură pentru un sticker sau un model (desenată o singură dată). */
export function Thumb({ kind, type, colors }: { kind: 'shape' | 'pattern'; type: string; colors?: string[] }) {
  const key = `${kind}:${type}:${colors?.join(',') ?? ''}`;
  const url = useMemo(() => {
    const hit = cache.get(key);
    if (hit) return hit;
    const src = kind === 'shape'
      ? shapeCanvas({ type: type as ShapeType, color: '#e8f6f8', color2: '#1b1e24' })
      : patternCanvas({ type: type as PatternType, colors: colors ?? patternInfo(type as PatternType).colors, detail: 0.5, seed: 7 });
    const small = document.createElement('canvas');
    small.width = small.height = 96;
    small.getContext('2d')!.drawImage(src, 0, 0, 96, 96);
    const u = small.toDataURL('image/png');
    cache.set(key, u);
    return u;
  }, [key, kind, type, colors]);
  return <img className="thumb" src={url} alt="" draggable={false} />;
}
