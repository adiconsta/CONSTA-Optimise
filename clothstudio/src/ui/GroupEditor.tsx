// Grupul selectat: nume, mutare împreună, aliniere, mărime, copiere pe outfit.
import { useState } from 'react';
import { useStudio } from '../state/store';
import { Icon } from './Icons';
import { Toggle } from './controls';
import { alignSticker, copyGroupToOutfit, resizeStickerTo, type AlignPreset } from './actions';

const ALIGN: { key: AlignPreset; label: string }[] = [
  { key: 'chest', label: 'Piept' }, { key: 'heart', label: 'Inimă' }, { key: 'centerH', label: 'Centrează' }, { key: 'back', label: 'Spate' },
  { key: 'nape', label: 'Sus pe spate' }, { key: 'sleeveL', label: 'Mânecă stânga' }, { key: 'sleeveR', label: 'Mânecă dreapta' },
];

export function GroupEditor({ gid }: { gid: string }) {
  const g = useStudio((s) => s.doc.groups?.[gid]);
  const members = useStudio((s) => s.doc.layers.filter((l) => l.group === gid));
  const others = useStudio((s) => (s.doc.others ?? []).length);
  const { updateGroup, ungroup, removeGroup, duplicateGroup, edit } = useStudio.getState();
  const [confirm, setConfirm] = useState(false);
  if (!g || !members.length) return null;
  const anchor = members.find((m) => m.placement === 'sticker');
  const allVisible = members.every((m) => m.visible);
  const linked = g.linked !== false;

  const scale = (f: number) => {
    if (!anchor) return;
    // mărirea pornește de la stratul „ancoră” și ia tot grupul
    resizeStickerTo(anchor.id, Math.max(1, anchor.sticker.size * f), true);
  };

  return (
    <div className="section open accent layer-editor group-editor">
      <div className="section-head static">
        <span className="section-icon"><Icon name="layers" size={18} /></span>
        <span className="section-titles">
          <input className="name-input" value={g.name} onChange={(e) => updateGroup(gid, { name: e.target.value })} />
          <small>Grup · {members.length} {members.length === 1 ? 'strat' : 'straturi'}</small>
        </span>
        <button className="icon-btn" title={allVisible ? 'Ascunde grupul' : 'Arată grupul'}
          onClick={() => edit((d) => ({ ...d, layers: d.layers.map((l) => (l.group === gid ? { ...l, visible: !allVisible } : l)) }))}>
          <Icon name={allVisible ? 'eye' : 'eyeOff'} size={15} />
        </button>
        <button className="icon-btn" title="Duplică grupul" onClick={() => duplicateGroup(gid)}><Icon name="copy" size={15} /></button>
        <button className={`icon-btn danger ${confirm ? 'on' : ''}`} title="Șterge grupul cu tot cu straturi" onClick={() => setConfirm(true)}><Icon name="trash" size={15} /></button>
      </div>
      <div className="section-body">
        {confirm && (
          <div className="confirm-row">
            <span>Ștergi grupul și cele {members.length} straturi?</span>
            <button className="btn small danger" onClick={() => removeGroup(gid)}>Șterge</button>
            <button className="btn small ghost" onClick={() => setConfirm(false)}>Nu</button>
          </div>
        )}
        <Toggle label="Se mută și se mărește împreună" value={linked} onChange={(v) => updateGroup(gid, { linked: v })} />
        <p className="help">Trage oricare strat din grup pe haină și vine tot grupul după el. Săgețile mută grupul fin (Shift = pas mare); Ctrl + rotiță îl mărește.</p>

        {anchor ? (
          <>
            <div className="field-label">Aliniere rapidă (tot grupul)</div>
            <div className="align-grid">
              {ALIGN.map((a) => (
                <button key={a.key} onClick={() => alignSticker(anchor.id, a.key, true)}>{a.label}</button>
              ))}
            </div>
            <div className="field-label">Mărime grup</div>
            <div className="row gap">
              <button className="btn ghost small" onClick={() => scale(0.9)}>− 10%</button>
              <button className="btn ghost small" onClick={() => scale(1.1)}>+ 10%</button>
            </div>
          </>
        ) : <p className="help">Grupul n-are stickere: alinierea și mărimea se fac din fiecare strat.</p>}

        <div className="field-label">Straturi</div>
        <ul className="group-members">
          {[...members].reverse().map((m) => (
            <li key={m.id} onClick={() => useStudio.getState().select(m.id)} title="Editează doar stratul ăsta">
              <Icon name={m.visible ? 'eye' : 'eyeOff'} size={13} /> {m.name}
            </li>
          ))}
        </ul>

        <div className="row gap wrap">
          {others > 0 && <button className="btn ghost small" onClick={() => copyGroupToOutfit(gid)}><Icon name="copy" size={14} /> Copiază pe celelalte haine ({others})</button>}
          <button className="btn ghost small" onClick={() => ungroup(gid)}>Desfă grupul</button>
        </div>
      </div>
    </div>
  );
}
