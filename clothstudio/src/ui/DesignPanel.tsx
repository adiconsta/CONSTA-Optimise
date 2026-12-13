import { useEffect, useState } from 'react';
import { useStudio } from '../state/store';
import type { Layer } from '../state/types';
import { STICKERS } from './stickers';
import { Icon, type IconName } from './Icons';
import { Section, ColorField, Swatches } from './controls';
import { addPanelBorder, addGraphic, addImageLayer, addTextLayer, setBaseColor, addSticker, addPatternLayer, addPaintLayer } from './actions';
import { LayerEditor } from './LayerEditor';
import { LayerMenu, GroupMenu } from './LayerMenu';
import { GroupEditor } from './GroupEditor';
import { VariantBar } from './VariantBar';
import { PATTERNS } from '../engine/patterns';
import { Thumb } from './Thumb';
import { GRAPHICS, GRAPHIC_GROUPS, type GraphicInfo } from './graphics';

const KIND_ICON: Record<Layer['kind'], IconName> = { color: 'palette', image: 'image', text: 'text', shape: 'shape', pattern: 'grid', paint: 'brush' };


/** Ce secțiuni din bibliotecă ai lăsat deschise (se ține minte între deschideri). */
const LIB_KEY = 'cstudio-lib-open';
type LibKey = 'premium' | 'color' | 'add';
const loadLib = (): Record<LibKey, boolean> => {
  try { return { premium: false, color: false, add: true, ...JSON.parse(localStorage.getItem(LIB_KEY) ?? '{}') }; } catch { return { premium: false, color: false, add: true }; }
};

/**
 * Panoul „smart”: când lucrezi pe un strat, setările lui sunt sus și biblioteca (țesături, culoare, grafice) se strânge.
 * Când nu ai niciun strat selectat, biblioteca revine cum ai lăsat-o.
 */
function useLibrary(selectedId: string | null) {
  const [saved, setSaved] = useState(loadLib);
  const [temp, setTemp] = useState<Partial<Record<LibKey, boolean>>>({});
  useEffect(() => { setTemp({}); }, [selectedId]);
  const isOpen = (k: LibKey) => (selectedId ? temp[k] ?? false : saved[k]);
  const toggle = (k: LibKey) => {
    if (selectedId) { setTemp((t) => ({ ...t, [k]: !isOpen(k) })); return; }
    const next = { ...saved, [k]: !saved[k] };
    setSaved(next);
    try { localStorage.setItem(LIB_KEY, JSON.stringify(next)); } catch { /* fără stocare */ }
  };
  return { isOpen, toggle };
}

export function DesignPanel() {
  const [gGroup, setGGroup] = useState<GraphicInfo['group']>('bse');
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const layers = useStudio((s) => s.doc.layers);
  const selectedId = useStudio((s) => s.selectedId);
  const select = useStudio((s) => s.select);
  const updateLayer = useStudio((s) => s.updateLayer);
  const moveLayer = useStudio((s) => s.moveLayer);
  const removeLayer = useStudio((s) => s.removeLayer);
  const base = layers[0]?.kind === 'color' && layers[0].parts === null ? layers[0] : null;
  const selected = layers.find((l) => l.id === selectedId) ?? null;
  const multi = useStudio((s) => s.multi);
  const toggleMulti = useStudio((s) => s.toggleMulti);
  const selectedGroup = useStudio((s) => s.selectedGroup);
  const selectGroup = useStudio((s) => s.selectGroup);
  const groups = useStudio((s) => s.doc.groups);
  const groupLayers = useStudio((s) => s.groupLayers);
  const updateGroup = useStudio((s) => s.updateGroup);
  const [gMenu, setGMenu] = useState<{ gid: string; x: number; y: number } | null>(null);
  const lib = useLibrary(selected?.id ?? selectedGroup ?? (multi.length ? 'multi' : null));
  const setGroupVisible = (gid: string, v: boolean) => useStudio.getState().edit((d) => ({ ...d, layers: d.layers.map((l) => (l.group === gid ? { ...l, visible: v } : l)) }));

  // rândurile listei: grupurile cu straturile lor dedesubt (de sus în jos, ca în listă)
  type Row = { type: 'layer'; l: Layer } | { type: 'group'; gid: string; name: string; count: number; visible: boolean; collapsed: boolean };
  const rows: Row[] = [];
  const seen = new Set<string>();
  for (const l of [...layers].reverse()) {
    const g = l.group && groups?.[l.group] ? l.group : null;
    if (!g) { rows.push({ type: 'layer', l }); continue; }
    if (seen.has(g)) continue;
    seen.add(g);
    const members = [...layers].reverse().filter((x) => x.group === g);
    const info = groups![g];
    rows.push({ type: 'group', gid: g, name: info.name, count: members.length, visible: members.every((m) => m.visible), collapsed: !!info.collapsed });
    if (!info.collapsed) for (const m of members) rows.push({ type: 'layer', l: m });
  }

  return (
    <div className="panel-scroll">
      <div className="step-title"><small>2 / 3</small><h2>Design</h2></div>

      <VariantBar />
      <Section icon="layers" title="Straturile tale" subtitle={`${layers.length} ${layers.length === 1 ? 'strat' : 'straturi'}`} defaultOpen>
        {!layers.length && <p className="empty">Încă nu ai straturi. Pornește de la un kit sau adaugă text, grafică ori un model. Click dreapta pe un strat pentru mai multe opțiuni.</p>}
        <ul className="layer-list">
          {rows.map((r) => r.type === 'group' ? (
            <li key={'g' + r.gid} className={`group-row ${selectedGroup === r.gid ? 'on' : ''}`}
              onClick={() => selectGroup(r.gid)}
              onContextMenu={(e) => { e.preventDefault(); selectGroup(r.gid); setGMenu({ gid: r.gid, x: e.clientX, y: e.clientY }); }}>
              <button className="g-chev" title={r.collapsed ? 'Arată straturile' : 'Strânge grupul'} onClick={(e) => { e.stopPropagation(); updateGroup(r.gid, { collapsed: !r.collapsed }); }}>
                <Icon name="chevron" size={12} className={r.collapsed ? 'rot' : ''} />
              </button>
              <span className="layer-kind group"><Icon name="layers" size={14} /></span>
              <span className="layer-name">{r.name} <small>{r.count}</small></span>
              <span className="layer-tools" onClick={(e) => e.stopPropagation()}>
                <button title={r.visible ? 'Ascunde grupul' : 'Arată grupul'} onClick={() => setGroupVisible(r.gid, !r.visible)}>
                  <Icon name={r.visible ? 'eye' : 'eyeOff'} size={14} />
                </button>
              </span>
            </li>
          ) : (
            <li key={r.l.id} className={`${r.l.id === selectedId || multi.includes(r.l.id) ? 'on' : ''} ${multi.includes(r.l.id) ? 'multi' : ''} ${r.l.visible ? '' : 'hidden'} ${r.l.group ? 'in-group' : ''}`}
              onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) toggleMulti(r.l.id); else select(r.l.id); }}
              onContextMenu={(e) => { e.preventDefault(); if (!multi.includes(r.l.id)) select(r.l.id); setMenu({ id: r.l.id, x: e.clientX, y: e.clientY }); }}>
              <span className="layer-kind" style={r.l.kind === 'color' ? { background: r.l.color } : undefined}>
                {r.l.kind !== 'color' && <Icon name={KIND_ICON[r.l.kind]} size={14} />}
              </span>
              <span className="layer-name">{r.l.locked && <Icon name="lock" size={11} />} {r.l.name}</span>
              <span className="layer-tools" onClick={(e) => e.stopPropagation()}>
                <button title="Mai sus" onClick={() => moveLayer(r.l.id, 1)}><Icon name="up" size={13} /></button>
                <button title="Mai jos" onClick={() => moveLayer(r.l.id, -1)}><Icon name="down" size={13} /></button>
                <button title={r.l.visible ? 'Ascunde' : 'Arată'} onClick={() => updateLayer(r.l.id, { visible: !r.l.visible })}>
                  <Icon name={r.l.visible ? 'eye' : 'eyeOff'} size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        {layers.length > 1 && !multi.length && <p className="help tiny">Ctrl + click pe mai multe straturi ca să le grupezi.</p>}
      </Section>

      {multi.length > 1 && (
        <div className="multi-bar">
          <b>{multi.length} straturi selectate</b>
          <button className="btn primary small" onClick={() => groupLayers(multi)}><Icon name="layers" size={14} /> Grupează</button>
          <button className="btn ghost small" onClick={() => useStudio.getState().edit((d) => ({ ...d, layers: d.layers.map((l) => (multi.includes(l.id) ? { ...l, visible: !l.visible } : l)) }))}>Ascunde / arată</button>
          <button className="btn link" onClick={() => select(null)}>Renunță</button>
        </div>
      )}
      {selectedGroup && <GroupEditor key={selectedGroup} gid={selectedGroup} />}
      {selected && <LayerEditor key={selected.id} layer={selected} />}
      {gMenu && <GroupMenu gid={gMenu.gid} x={gMenu.x} y={gMenu.y} onClose={() => setGMenu(null)} />}
      {menu && <LayerMenu id={menu.id} x={menu.x} y={menu.y} onClose={() => setMenu(null)} />}

      {selected && <div className="lib-divider"><span>Bibliotecă</span><small>se deschide la nevoie, ca să nu te încurce cât lucrezi pe strat</small></div>}

      <Section icon="crown" title="Țesături premium" subtitle="Regal, marmură aurie, damasc, monogram, croco…" open={lib.isOpen('premium')} onToggle={() => lib.toggle('premium')}>
        <div className="premium-grid">
          {PATTERNS.filter((p) => p.premium).map((p) => (
            <button key={p.type} onClick={() => addPatternLayer(p.type)} title={p.label}>
              <Thumb kind="pattern" type={p.type} />
              <span>{p.label}</span>
            </button>
          ))}
        </div>
        <p className="help">Se pun pe toată haina și se repetă fără cusătură. Din stratul selectat schimbi culorile (de ex. auriu → argintiu), mărimea și varianta.</p>
      </Section>

      <Section icon="palette" title="Culoare" subtitle={base ? base.color.toUpperCase() : 'Culoarea originală'} open={lib.isOpen('color')} onToggle={() => lib.toggle('color')}>
        <ColorField value={base?.color ?? '#1b1e24'} onChange={setBaseColor} />
        <Swatches value={base?.color ?? ''} onChange={setBaseColor} />
        {base && <button className="link" onClick={() => removeLayer(base.id)}>Înapoi la culoarea originală</button>}
      </Section>

      <Section icon="plus" title="Adaugă deasupra" subtitle="Text · Imagine · Grafică BSE · Stickere · Modele" open={lib.isOpen('add')} onToggle={() => lib.toggle('add')}>
        <div className="add-grid">
          <button onClick={addTextLayer}><Icon name="text" size={20} /><span>Text</span></button>
          <button onClick={addImageLayer}><Icon name="image" size={20} /><span>Imagine</span></button>
          <button onClick={addPaintLayer}><Icon name="brush" size={20} /><span>Pensulă</span></button>
          <button onClick={() => addPatternLayer('camo')}><Icon name="grid" size={20} /><span>Model</span></button>
          <button onClick={() => addPanelBorder()} title="Bordură cusută pe marginea fiecărui panou"><Icon name="shape" size={20} /><span>Chenar</span></button>
        </div>
        <div className="field-label">Stickere</div>
        <div className="sticker-grid">
          {STICKERS.map((s) => (
            <button key={s.type} onClick={() => addSticker(s.type)} title={s.label}>
              <Thumb kind="shape" type={s.type} />
            </button>
          ))}
        </div>
        <div className="field-label">Grafică</div>
        <div className="chips small">
          {GRAPHIC_GROUPS.map((g) => <button key={g.key} className={gGroup === g.key ? 'on' : ''} onClick={() => setGGroup(g.key)}>{g.label}</button>)}
        </div>
        <div className={gGroup === 'bse' || gGroup === 'vesta' || gGroup === 'nasturi' ? `full-grid ${gGroup === 'nasturi' ? 'dense' : ''}` : 'sticker-grid'}>
          {GRAPHICS.filter((g) => g.group === gGroup).map((g) => (
            <button key={g.src} onClick={() => addGraphic(g.src, g.label, undefined, g.full, g.tile)} title={g.label} className={`gfx ${g.full ? 'full' : ''}`}>
              <img src={g.src} alt="" loading="lazy" />
            </button>
          ))}
        </div>
        {gGroup === 'vesta' && <p className="help tiny">Pentru steag: Zonă → alege steagul de pe vestă → pune petecul → „Întinde pe zonă”. Camuflajul, cordura și chingile se pun pe toată vesta (sau doar în zonă).</p>}
        {!['misc', 'bse', 'vesta', 'nasturi'].includes(gGroup) && <small className="credit">Embleme: game-icons.net (CC BY 3.0)</small>}
        <div className="field-label">Modele pe toată haina</div>
        <div className="pattern-grid">
          {PATTERNS.filter((p) => !p.premium).map((p) => (
            <button key={p.type} onClick={() => addPatternLayer(p.type)} title={p.label}>
              <Thumb kind="pattern" type={p.type} />
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </Section>


    </div>
  );
}
