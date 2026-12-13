// Variantele hainei: aceeași haină cu alte straturi / culori (Capo, Soldat, Boss…). La export devin texturile A, B, C.
import { useEffect, useState } from 'react';
import { useStudio, variantsOf } from '../state/store';
import { Icon } from './Icons';

export function VariantBar() {
  const doc = useStudio((s) => s.doc);
  const { addVariant, switchVariant, renameVariant, removeVariant } = useStudio.getState();
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const list = variantsOf(doc);
  const active = doc.pieceVariantId;

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.var-menu')) setMenu(null); };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [menu]);

  if (!list.length) {
    return (
      <button className="variant-empty" onClick={addVariant} title="Faci o copie a designului ca să-i schimbi culorile: Capo, Soldat, Boss…">
        <Icon name="copy" size={14} /> Fă variante (grade, culori)
      </button>
    );
  }
  return (
    <div className="variant-bar">
      <span className="vb-title">Variante</span>
      <div className="vb-list">
        {list.map((v, i) => (
          renaming?.id === v.id ? (
            <input key={v.id} className="vb-rename" autoFocus value={renaming.text} maxLength={24}
              onChange={(e) => setRenaming({ id: v.id, text: e.target.value })}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { renameVariant(v.id, renaming.text); setRenaming(null); } if (e.key === 'Escape') setRenaming(null); }}
              onBlur={() => { renameVariant(v.id, renaming.text); setRenaming(null); }} />
          ) : confirm === v.id ? (
            <span key={v.id} className="vb-confirm">
              Ștergi „{v.name}”?
              <button className="danger" onClick={() => { removeVariant(v.id); setConfirm(null); }}>Da</button>
              <button onClick={() => setConfirm(null)}>Nu</button>
            </span>
          ) : (
            <button key={v.id} className={v.id === active ? 'on' : ''} title={`Textura ${String.fromCharCode(97 + i).toUpperCase()} la export · dublu-click = redenumește · click dreapta = opțiuni`}
              onClick={() => switchVariant(v.id)}
              onDoubleClick={() => setRenaming({ id: v.id, text: v.name })}
              onContextMenu={(e) => { e.preventDefault(); setMenu({ id: v.id, x: e.clientX, y: e.clientY }); }}>
              {v.name}
            </button>
          )
        ))}
        <button className="vb-add" onClick={addVariant} title="O copie a variantei de acum, pe care o schimbi cum vrei"><Icon name="plus" size={13} /></button>
      </div>
      {menu && (
        <div className="ctx-menu var-menu" style={{ left: menu.x, top: menu.y }}>
          <button onClick={() => { const v = list.find((x) => x.id === menu.id); if (v) setRenaming({ id: v.id, text: v.name }); setMenu(null); }}><Icon name="text" size={14} /> Redenumește</button>
          <button onClick={() => { switchVariant(menu.id); addVariant(); setMenu(null); }}><Icon name="copy" size={14} /> Duplică</button>
          <div className="ctx-sep" />
          <button className="danger" onClick={() => { setConfirm(menu.id); setMenu(null); }}><Icon name="trash" size={14} /> Șterge…</button>
        </div>
      )}
    </div>
  );
}
