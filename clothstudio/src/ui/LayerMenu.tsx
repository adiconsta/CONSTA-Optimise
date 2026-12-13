// Meniul de click dreapta pe un strat: tot ce faci des cu un strat, fără să cauți prin panou.
import { useEffect, useRef } from 'react';
import { useStudio, newId } from '../state/store';
import type { Layer, Placement } from '../state/types';
import { Icon, type IconName } from './Icons';

type Item = { label: string; icon?: IconName; run(): void; danger?: boolean; on?: boolean } | 'sep';

export function LayerMenu({ id, x, y, onClose }: { id: string; x: number; y: number; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const s = useStudio.getState();
  const l = useStudio((st) => st.doc.layers.find((q) => q.id === id));
  const others = useStudio((st) => st.doc.others ?? []);
  const multi = useStudio((st) => st.multi);

  useEffect(() => {
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', onClose);
    return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('keydown', key, true); window.removeEventListener('blur', onClose); };
  }, [onClose]);

  if (!l) return null;
  const set = (p: Partial<Layer>) => s.updateLayer(id, p);
  const reorder = (toTop: boolean) => s.edit((d) => {
    const rest = d.layers.filter((q) => q.id !== id);
    return { ...d, layers: toTop ? [...rest, l] : [rest[0]?.kind === 'color' && rest[0].parts === null ? rest[0] : l, ...(rest[0]?.kind === 'color' && rest[0].parts === null ? [l, ...rest.slice(1)] : rest)] };
  });
  const copyToOutfit = () => s.edit((d) => ({
    ...d,
    others: (d.others ?? []).map((p) => ({ ...p, layers: [...p.layers, { ...l, id: newId() }] })),
  }));
  const place = (placement: Placement) => set({ placement });

  const items: Item[] = [
    { label: 'Duplică', icon: 'copy', run: () => s.duplicateLayer(id) },
    { label: l.visible ? 'Ascunde' : 'Arată', icon: l.visible ? 'eyeOff' : 'eye', run: () => set({ visible: !l.visible }) },
    { label: l.locked ? 'Deblochează' : 'Blochează', icon: l.locked ? 'unlock' : 'lock', run: () => set({ locked: !l.locked }) },
    'sep',
    { label: 'Adu deasupra tuturor', icon: 'up', run: () => reorder(true) },
    { label: 'Trimite dedesubt', icon: 'down', run: () => reorder(false) },
    'sep',
    ...(l.kind !== 'color' ? [
      { label: 'Ca sticker (pe un loc)', icon: 'shape' as IconName, on: l.placement === 'sticker', run: () => place('sticker') },
      { label: 'Pe toată haina (repetat)', icon: 'hanger' as IconName, on: l.placement === 'whole', run: () => { place('whole'); set({ whole: { ...l.whole, mode: 'repeat' } }); } },
      { label: 'Pe foaia UV', icon: 'grid' as IconName, on: l.placement === 'uv', run: () => place('uv') },
      ...(l.placement === 'sticker' ? [{ label: 'Pe ambele părți (oglindit)', icon: 'mirror' as IconName, on: l.sticker.bothSides, run: () => set({ sticker: { ...l.sticker, bothSides: !l.sticker.bothSides } }) }] : []),
      'sep' as const,
    ] : []),
    { label: 'Doar sus', on: l.half?.side === 'top', run: () => set({ half: { side: 'top', at: l.half?.at ?? 0.5, soft: l.half?.soft ?? 0.01 } }) },
    { label: 'Doar jos', on: l.half?.side === 'bottom', run: () => set({ half: { side: 'bottom', at: l.half?.at ?? 0.5, soft: l.half?.soft ?? 0.01 } }) },
    { label: 'Doar stânga', on: l.half?.side === 'left', run: () => set({ half: { side: 'left', at: l.half?.at ?? 0.5, soft: l.half?.soft ?? 0.01 } }) },
    { label: 'Doar dreapta', on: l.half?.side === 'right', run: () => set({ half: { side: 'right', at: l.half?.at ?? 0.5, soft: l.half?.soft ?? 0.01 } }) },
    ...(l.half ? [{ label: 'Pe toată haina din nou', run: () => set({ half: null }) }] : []),
    'sep',
    { label: 'Broderie', icon: 'brush', on: l.effect?.type === 'embroidery', run: () => set({ effect: { type: 'embroidery', strength: 0.7, color: '#ffffff' } }) },
    { label: 'Relief (embosat)', on: l.effect?.type === 'emboss', run: () => set({ effect: { type: 'emboss', strength: 0.7, color: '#ffffff' } }) },
    { label: 'Fără efecte și ajustări', run: () => set({ effect: undefined, adjust: undefined, blend: undefined }) },
    ...(others.length ? ['sep' as const, { label: `Copiază pe celelalte haine (${others.length})`, icon: 'copy' as IconName, run: copyToOutfit }] : []),
    'sep',
    ...(multi.length > 1 ? [{ label: `Grupează cele ${multi.length} straturi`, icon: 'layers' as IconName, run: () => s.groupLayers(multi) }] : []),
    ...(l.group
      ? [{ label: 'Scoate din grup', icon: 'layers' as IconName, run: () => s.edit((d) => ({ ...d, layers: d.layers.map((q) => (q.id === id ? { ...q, group: undefined } : q)) })) }]
      : multi.length > 1 ? [] : [{ label: 'Pune într-un grup nou', icon: 'layers' as IconName, run: () => s.groupLayers([id]) }]),
    'sep',
    { label: 'Șterge', icon: 'trash', danger: true, run: () => s.removeLayer(id) },
  ];

  // meniul nu iese din ecran
  const top = Math.min(y, window.innerHeight - items.length * 30 - 20);
  const left = Math.min(x, window.innerWidth - 250);
  return (
    <div className="ctx-menu" ref={ref} style={{ top: Math.max(8, top), left }} onContextMenu={(e) => e.preventDefault()}>
      <div className="ctx-title">{l.name}</div>
      {items.map((it, i) => it === 'sep'
        ? <div key={i} className="ctx-sep" />
        : (
          <button key={i} className={`${it.danger ? 'danger' : ''} ${it.on ? 'on' : ''}`} onClick={() => { it.run(); onClose(); }}>
            <span className="ctx-ic">{it.icon && <Icon name={it.icon} size={14} />}</span>
            {it.label}
            {it.on && <span className="ctx-check"><Icon name="check" size={12} /></span>}
          </button>
        ))}
    </div>
  );
}


/** Meniul de click dreapta pe un grup. */
export function GroupMenu({ gid, x, y, onClose }: { gid: string; x: number; y: number; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const s = useStudio.getState();
  const g = useStudio((st) => st.doc.groups?.[gid]);
  const others = useStudio((st) => (st.doc.others ?? []).length);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('keydown', key, true); };
  }, [onClose]);
  if (!g) return null;
  const items: Item[] = [
    { label: 'Duplică grupul', icon: 'copy', run: () => s.duplicateGroup(gid) },
    ...(others ? [{ label: `Copiază pe celelalte haine (${others})`, icon: 'copy' as IconName, run: () => import('./actions').then((a) => a.copyGroupToOutfit(gid)) }] : []),
    { label: g.linked === false ? 'Se mută împreună' : 'Se mută separat', icon: 'layers', run: () => s.updateGroup(gid, { linked: g.linked === false }) },
    { label: g.collapsed ? 'Arată straturile' : 'Strânge în listă', icon: 'chevron', run: () => s.updateGroup(gid, { collapsed: !g.collapsed }) },
    'sep',
    { label: 'Desfă grupul (straturile rămân)', run: () => s.ungroup(gid) },
    { label: 'Șterge grupul cu straturi', icon: 'trash', danger: true, run: () => { if (window.confirm(`Ștergi grupul „${g.name}” cu toate straturile lui?`)) s.removeGroup(gid); } },
  ];
  const top = Math.min(y, window.innerHeight - items.length * 30 - 20);
  const left = Math.min(x, window.innerWidth - 250);
  return (
    <div className="ctx-menu" ref={ref} style={{ top: Math.max(8, top), left }} onContextMenu={(e) => e.preventDefault()}>
      <div className="ctx-title">{g.name}</div>
      {items.map((it, i) => it === 'sep'
        ? <div key={i} className="ctx-sep" />
        : (
          <button key={i} className={`${it.danger ? 'danger' : ''} ${it.on ? 'on' : ''}`} onClick={() => { it.run(); onClose(); }}>
            <span className="ctx-ic">{it.icon && <Icon name={it.icon} size={14} />}</span>
            {it.label}
          </button>
        ))}
    </div>
  );
}
