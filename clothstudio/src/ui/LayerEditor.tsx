import { DEFAULT_SOLID } from '../engine/solid';
import { useEffect, useRef, useState } from 'react';
import { useStudio } from '../state/store';
import type { Layer, Placement, ShapeType, TextParams, BlendMode, EffectType } from '../state/types';
import { BLEND_MODES, DEFAULT_ADJUST, EFFECTS } from '../state/types';
import { Icon, type IconName } from './Icons';
import { Slider, Segmented, Toggle, ColorField, Swatches } from './controls';
import { replaceLayerImage, recolorGraphic, imageToEmbroidery, stretchOnGarment, removeLayerBackground, alignSticker, layerToZone, layerFreeOfZone, stretchOnZone, type AlignPreset } from './actions';
import { loadImage, imageHasAlpha, livePaint } from '../engine/sources';
import { forgetMask } from '../engine/mask';
import { FONTS } from '../engine/fonts';
import { PATTERNS, patternInfo } from '../engine/patterns';
import { Thumb } from './Thumb';
import { STICKERS } from './stickers';

const BASIC_SHAPES: { type: ShapeType; label: string }[] = [
  { type: 'circle', label: 'Cerc' }, { type: 'rect', label: 'Pătrat' }, { type: 'rounded', label: 'Rotunjit' },
  { type: 'chevron', label: 'Chevron' }, { type: 'stripes', label: 'Dungi' },
];

/** Stiluri de text gata făcute. */
const TEXT_PRESETS: { label: string; p: Partial<TextParams> }[] = [
  { label: 'Aur', p: { color: '#fff1a8', gradient: '#b8860b', outline: '#3a2a00', outlineWidth: 5, shadow: 6, shadowColor: '#000000' } },
  { label: 'Crom', p: { color: '#ffffff', gradient: '#6d7680', outline: '#1a1d21', outlineWidth: 5, shadow: 5, shadowColor: '#000000' } },
  { label: 'Sânge', p: { color: '#ff3b3b', gradient: '#5c0000', outline: '#000000', outlineWidth: 6, shadow: 6, shadowColor: '#000000' } },
  { label: 'Neon', p: { color: '#7df9ff', gradient: null, outline: '#003b46', outlineWidth: 3, shadow: 14, shadowColor: '#00e5ff' } },
  { label: 'Gheață', p: { color: '#e8fbff', gradient: '#5ab8e6', outline: '#0b2a3d', outlineWidth: 4, shadow: 4, shadowColor: '#000000' } },
  { label: 'Simplu', p: { gradient: null, outlineWidth: 0, shadow: 0 } },
];

const ALIGN: { key: AlignPreset; label: string; tip: string }[] = [
  { key: 'chest', label: 'Piept', tip: 'Centrat pe piept' },
  { key: 'heart', label: 'Inimă', tip: 'Pe piept, în stânga (unde e inima)' },
  { key: 'chestR', label: 'Piept dreapta', tip: 'Pe piept, în dreapta' },
  { key: 'centerH', label: 'Centrează', tip: 'Pe mijloc, la aceeași înălțime' },
  { key: 'back', label: 'Spate', tip: 'Centrat pe spate' },
  { key: 'nape', label: 'Sus pe spate', tip: 'Sub guler, pe spate' },
  { key: 'sleeveL', label: 'Mânecă stânga', tip: 'Pe umărul / mâneca stângă' },
  { key: 'sleeveR', label: 'Mânecă dreapta', tip: 'Pe umărul / mâneca dreaptă' },
];

const KIND_ICON: Record<Layer['kind'], IconName> = { color: 'palette', image: 'image', text: 'text', shape: 'shape', pattern: 'grid', paint: 'brush' };

export function LayerEditor({ layer: l }: { layer: Layer }) {
  const update = useStudio((s) => s.updateLayer);
  const remove = useStudio((s) => s.removeLayer);
  const duplicate = useStudio((s) => s.duplicateLayer);
  const edit = useStudio((s) => s.edit);
  const parts = useStudio((s) => s.parts);
  const image = useStudio((s) => (l.imageId && l.kind === 'image' ? s.doc.images[l.imageId] : undefined));
  const [noAlpha, setNoAlpha] = useState(false);
  const tool = useStudio((s) => s.tool);
  const zone = useStudio((s) => s.zone);
  const symmetry = useStudio((s) => s.symmetry);
  const setSymmetry = useStudio((s) => s.setSymmetry);
  const setTool = useStudio((s) => s.setTool);

  useEffect(() => {
    if (!image) { setNoAlpha(false); return; }
    let alive = true;
    loadImage(image).then((img) => alive && setNoAlpha(!imageHasAlpha(img)));
    return () => { alive = false; };
  }, [image]);

  const set = (patch: Partial<Layer>, key?: string) => update(l.id, patch, key);
  const setSticker = (p: Partial<Layer['sticker']>, key?: string) => update(l.id, (x) => ({ sticker: { ...x.sticker, ...p } }), key);
  const setWhole = (p: Partial<Layer['whole']>, key?: string) => update(l.id, (x) => ({ whole: { ...x.whole, ...p } }), key);
  const setUv = (p: Partial<Layer['uv']>, key?: string) => update(l.id, (x) => ({ uv: { ...x.uv, ...p } }), key);
  const setText = (p: Partial<NonNullable<Layer['text']>>, key?: string) => update(l.id, (x) => ({ text: { ...x.text!, ...p } }), key);
  const setShape = (p: Partial<NonNullable<Layer['shape']>>, key?: string) => update(l.id, (x) => ({ shape: { ...x.shape!, ...p } }), key);
  const setPattern = (p: Partial<NonNullable<Layer['pattern']>>, key?: string) => update(l.id, (x) => ({ pattern: { ...x.pattern!, ...p } }), key);
  const setPaint = (p: Partial<NonNullable<Layer['paint']>>, key?: string) => update(l.id, (x) => ({ paint: { ...x.paint!, ...p } }), key);

  const clearPaint = () => {
    livePaint.delete(l.id);
    edit((d) => ({ ...d, layers: d.layers.map((x) => (x.id === l.id ? { ...x, imageId: undefined } : x)) }));
  };

  // la alegerea unui strat, setările lui vin în fața ochilor
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => { boxRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, []);

  return (
    <div className="section open accent layer-editor" ref={boxRef}>
      <div className="section-head static">
        <span className="section-icon"><Icon name={KIND_ICON[l.kind]} size={18} /></span>
        <span className="section-titles">
          <input className="name-input" value={l.name} onChange={(e) => set({ name: e.target.value }, 'name')} />
          <small>Stratul selectat</small>
        </span>
        <button className={`icon-btn ${l.locked ? 'on' : ''}`} title={l.locked ? 'Deblochează stratul' : 'Blochează stratul (nu se mai mută din greșeală)'} onClick={() => set({ locked: !l.locked })}><Icon name={l.locked ? 'lock' : 'unlock'} size={15} /></button>
        <button className="icon-btn" title="Duplică" onClick={() => duplicate(l.id)}><Icon name="copy" size={15} /></button>
        <button className="icon-btn danger" title="Șterge (Delete)" onClick={() => remove(l.id)}><Icon name="trash" size={15} /></button>
      </div>

      <div className="section-body">
        {(zone || l.clipId) && (
          <div className="zone-row">
            <span><Icon name="target" size={13} /> {l.clipId ? 'Stratul stă doar pe o zonă' : 'Ai o zonă aleasă'}</span>
            {zone && l.clipId !== zone.clip.id && <button className="btn ghost small" onClick={() => layerToZone(l.id)} title="Stratul se vede doar pe zona aleasă acum">Doar pe zona aleasă</button>}
            {zone && l.kind === 'image' && <button className="btn primary small" onClick={() => stretchOnZone(l.id)} title="Imaginea acoperă exact zona (steag, petec, etichetă)">Întinde pe zonă</button>}
            {l.clipId && <button className="btn link" onClick={() => layerFreeOfZone(l.id)} title="Stratul se vede din nou pe toată haina">Scoate din zonă</button>}
          </div>
        )}
        <div className="erase-row">
          <button className={`btn ghost small ${tool === 'erase' ? 'on' : ''}`} onClick={() => setTool(tool === 'erase' ? 'none' : 'erase')} title="Radiezi doar din stratul ăsta (E)">
            <Icon name="eraser" size={14} /> {tool === 'erase' ? 'Radiera e pornită' : 'Radiază din strat'}
          </button>
          {l.maskId && <button className="btn link" onClick={() => { forgetMask(l.id); set({ maskId: undefined }); }}>Resetează radiera</button>}
        </div>
        {l.islands && (
          <div className="note muted">
            <Icon name="bucket" size={14} />
            <p>Umple {l.islands.length} {l.islands.length === 1 ? 'panou' : 'panouri'}. Cu „Umple panou” activ, click pe alt panou îl adaugă, click pe unul umplut îl scoate.</p>
          </div>
        )}
        <div className="field-label">Doar pe o parte a hainei</div>
        <div className="fit-rot">
          {([['none', 'Toată'], ['top', 'Sus'], ['bottom', 'Jos'], ['left', 'Stânga'], ['right', 'Dreapta']] as const).map(([v, lab]) => (
            <button key={v} className={(l.half?.side ?? 'none') === v ? 'on' : ''}
              onClick={() => set({ half: v === 'none' ? null : { side: v, at: l.half?.at ?? 0.5, soft: l.half?.soft ?? 0.01 } })}>{lab}</button>
          ))}
        </div>
        {l.half && (
          <>
            <Slider label="Unde taie" min={0.05} max={0.95} step={0.01} value={l.half.at} format={(v) => `${Math.round(v * 100)}%`} onChange={(at) => set({ half: { ...l.half!, at } }, 'halfat')} />
            <Slider label="Margine moale" min={0.001} max={0.2} step={0.001} value={l.half.soft} format={(v) => (v < 0.005 ? 'tăiat drept' : `${Math.round(v * 100)}%`)} onChange={(soft) => set({ half: { ...l.half!, soft } }, 'halfsoft')} />
            <p className="help">Stânga / dreapta sunt ale celui care poartă haina (ca în oglindă când te uiți din față).</p>
          </>
        )}
        <div className="field-label">Unde apare</div>
        <Segmented
          value={l.parts ? 'some' : 'all'}
          options={[{ value: 'all', label: 'Peste tot', icon: 'hanger' }, { value: 'some', label: 'Doar pe unele părți', icon: 'grid' }]}
          onChange={(v) => set({ parts: v === 'all' ? null : parts.map((_, i) => i) })}
        />
        {l.parts && (
          <div className="chips small">
            {parts.map((name, i) => (
              <button key={i} className={l.parts!.includes(i) ? 'on' : ''}
                onClick={() => set({ parts: l.parts!.includes(i) ? l.parts!.filter((p) => p !== i) : [...l.parts!, i] })}>{name}</button>
            ))}
          </div>
        )}

        {l.kind === 'color' && (
          <>
            <div className="field-label">Culoare</div>
            <ColorField value={l.color} onChange={(color) => set({ color }, 'color')} />
            <Swatches value={l.color} onChange={(color) => set({ color })} />
          </>
        )}

        {l.kind === 'text' && l.text && (
          <>
            <div className="field-label">Text</div>
            <textarea rows={2} value={l.text.text} onChange={(e) => setText({ text: e.target.value }, 'text')} />
            <div className="field-label">Font</div>
            <div className="font-list">
              {FONTS.map((f) => (
                <button key={f.family} className={l.text!.font === f.family ? 'on' : ''} style={{ fontFamily: f.family, fontWeight: f.weight }} onClick={() => setText({ font: f.family })}>
                  {l.text!.text.split('\n')[0].slice(0, 14) || 'Abc'}
                  <small>{f.label}</small>
                </button>
              ))}
            </div>
            <div className="field-label">Stil rapid</div>
            <div className="text-presets">
              {TEXT_PRESETS.map((p) => <button key={p.label} onClick={() => setText(p.p)}>{p.label}</button>)}
            </div>
            <div className="field-label">Culoare</div>
            <ColorField value={l.text.color} onChange={(color) => setText({ color }, 'tcolor')} />
            <Toggle label="Degradeu (a doua culoare jos)" value={!!l.text.gradient} onChange={(v) => setText({ gradient: v ? '#b8860b' : null })} />
            {l.text.gradient && <ColorField value={l.text.gradient} onChange={(gradient) => setText({ gradient }, 'grad')} />}
            <Slider label="Contur" min={0} max={24} value={l.text.outlineWidth} unit=" px" onChange={(v) => setText({ outlineWidth: v }, 'outline')} />
            {l.text.outlineWidth > 0 && <ColorField value={l.text.outline} onChange={(outline) => setText({ outline }, 'ocolor')} />}
            <Slider label="Umbră" min={0} max={24} value={l.text.shadow ?? 0} unit=" px" onChange={(v) => setText({ shadow: v }, 'shadow')} />
            {(l.text.shadow ?? 0) > 0 && <ColorField value={l.text.shadowColor ?? '#000000'} onChange={(shadowColor) => setText({ shadowColor }, 'scolor')} />}
            <Slider label="Curbură" min={-100} max={100} value={l.text.curve ?? 0} format={(v) => (v === 0 ? 'dreaptă' : v > 0 ? `arc sus ${v}` : `arc jos ${-v}`)} onChange={(v) => setText({ curve: v }, 'curve')} />
            <Slider label="Spațiere" min={-10} max={60} value={l.text.spacing ?? 0} unit=" px" onChange={(v) => setText({ spacing: v }, 'spacing')} />
          </>
        )}

        {l.kind === 'shape' && l.shape && (
          <>
            <div className="field-label">Sticker</div>
            <div className="sticker-grid">
              {[...STICKERS, ...BASIC_SHAPES].map((s) => (
                <button key={s.type} className={l.shape!.type === s.type ? 'on' : ''} onClick={() => setShape({ type: s.type })} title={s.label}>
                  <Thumb kind="shape" type={s.type} />
                </button>
              ))}
            </div>
            <ColorField value={l.shape.color} onChange={(color) => setShape({ color }, 'scolor')} />
            <Swatches value={l.shape.color} onChange={(color) => setShape({ color })} />
            {l.shape.type === 'stripes' && <ColorField value={l.shape.color2} onChange={(color2) => setShape({ color2 }, 'scolor2')} />}
          </>
        )}

        {l.kind === 'pattern' && l.pattern && (
          <>
            <div className="field-label">Model</div>
            <div className="pattern-grid">
              {PATTERNS.map((p) => (
                <button key={p.type} className={l.pattern!.type === p.type ? 'on' : ''} onClick={() => {
                  setPattern({ type: p.type, colors: [...p.colors], text: p.type === 'monogram' ? (l.pattern!.text || 'CS') : l.pattern!.text });
                  setWhole({ mode: p.tile ? 'repeat' : 'stretch' });
                }}>
                  <Thumb kind="pattern" type={p.type} />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
            {l.pattern.type === 'monogram' && (
              <>
                <div className="field-label">Inițialele (max. 3 litere)</div>
                <input className="text-input" maxLength={3} value={l.pattern.text ?? ''} onChange={(e) => setPattern({ text: e.target.value }, 'mono')} />
              </>
            )}
            <div className="field-label">Culorile modelului{patternInfo(l.pattern.type).premium ? ' (fundal, auriu, închis, deschis)' : ''}</div>
            <div className="colors4">
              {l.pattern.colors.slice(0, 4).map((c, i) => (
                <input key={i} type="color" value={c} onChange={(e) => {
                  const colors = [...l.pattern!.colors]; colors[i] = e.target.value;
                  setPattern({ colors }, 'pcolor' + i);
                }} />
              ))}
            </div>
            <Slider label="Detaliu" min={0} max={1} step={0.01} value={l.pattern.detail} format={(v) => `${Math.round(v * 100)}%`} onChange={(detail) => setPattern({ detail }, 'detail')} />
            <div className="row gap">
              <button className="btn ghost small" onClick={() => setPattern({ seed: Math.floor(Math.random() * 100000) })}><Icon name="dice" size={14} /> Altă variantă</button>
              <button className="btn ghost small" onClick={() => setPattern({ colors: [...patternInfo(l.pattern!.type).colors] })}>Culorile inițiale</button>
              {patternInfo(l.pattern.type).premium && (
                <button className="btn ghost small" onClick={() => {
                  const c = [...l.pattern!.colors]; c[1] = c[1].toLowerCase() === '#c0c6cc' ? '#c9a45c' : '#c0c6cc';
                  setPattern({ colors: c });
                }}>Auriu ↔ Argintiu</button>
              )}
            </div>
          </>
        )}

        {l.kind === 'paint' && l.paint && (
          <>
            <p className="help">Ține click stânga și pictează direct pe haină sau pe foaia UV. Fiecare trăsătură se poate anula cu Ctrl+Z.</p>
            <Segmented
              value={l.paint.erase ? 'erase' : 'brush'}
              options={[{ value: 'brush', label: 'Pensulă', icon: 'brush' }, { value: 'erase', label: 'Radieră', icon: 'eraser' }]}
              onChange={(v) => setPaint({ erase: v === 'erase' })}
            />
            <Toggle label="Simetrie stânga-dreapta (pe haina 3D)" value={symmetry} onChange={setSymmetry} />
            <Slider label="Mărime" min={2} max={200} value={l.paint.size} unit=" px" onChange={(size) => setPaint({ size }, 'psize')} />
            <Slider label="Duritate" min={0} max={1} step={0.01} value={l.paint.hardness} format={(v) => `${Math.round(v * 100)}%`} onChange={(hardness) => setPaint({ hardness }, 'phard')} />
            <ColorField value={l.paint.color} onChange={(color) => setPaint({ color }, 'pcolor')} />
            <Swatches value={l.paint.color} onChange={(color) => setPaint({ color })} />
            <button className="link" onClick={clearPaint}>Șterge tot desenul</button>
          </>
        )}

        {l.kind !== 'color' && l.kind !== 'paint' && (
          <>
            <div className="field-label">Plasare</div>
            <Segmented<Placement>
              size="big"
              value={l.placement}
              options={[
                { value: 'sticker', label: 'Sticker', icon: 'image' },
                { value: 'whole', label: 'Toată haina', icon: 'hanger' },
                { value: 'uv', label: 'Foaie UV', icon: 'grid' },
              ]}
              onChange={(placement) => set({ placement })}
            />

            {l.placement === 'sticker' && (
              <>
                <p className="help">Pus pe haină din punctul în care dai click, ca un abțibild. Trage-l pe model ca să-l muți (se lipește singur pe mijloc); săgețile îl mută fin, Shift + săgeți mai mult.</p>
                <div className="field-label">Aliniere rapidă</div>
                <div className="align-grid">
                  {ALIGN.map((a) => (
                    <button key={a.key} onClick={() => alignSticker(l.id, a.key)} title={a.tip}>{a.label}</button>
                  ))}
                </div>
                <Slider label="Mărime" min={2} max={120} step={0.5} value={l.sticker.size} unit=" cm" onChange={(size) => setSticker({ size }, 'size')} />
                <Slider label="Rotație" min={-180} max={180} value={l.sticker.rotation} unit="°" onChange={(rotation) => setSticker({ rotation }, 'rot')} />
                <div className="row gap">
                  <Toggle icon="mirror" label="Ambele părți" value={l.sticker.bothSides} onChange={(bothSides) => setSticker({ bothSides })} />
                  <Toggle icon="flip" label="Oglindește" value={l.sticker.flip} onChange={(flip) => setSticker({ flip })} />
                </div>
              </>
            )}

            {l.placement === 'whole' && (
              <>
                <Segmented
                  value={l.whole.mode}
                  options={[{ value: 'stretch', label: 'Întinde' }, { value: 'repeat', label: 'Repetă' }]}
                  onChange={(mode) => setWhole({ mode })}
                />
                <p className="help">
                  Proiectată pe haină din toate părțile: față, spate, laterale și umeri.
                  {l.whole.mode === 'stretch' ? ' Întinde pune câte o copie pe fiecare parte.' : ' Repetă o așază ca model pe toată haina; mărimea e a unei plăci.'}
                </p>
                {l.whole.mode === 'repeat' && (
                  <Slider label="Mărime placă" min={3} max={100} value={l.whole.tile} unit=" cm" onChange={(tile) => setWhole({ tile }, 'tile')} />
                )}
                <Slider label="Rotație" min={-180} max={180} value={l.whole.rotation} unit="°" onChange={(rotation) => setWhole({ rotation }, 'wrot')} />
                <Toggle icon="flip" label="Oglindește" value={l.whole.flip} onChange={(flip) => setWhole({ flip })} />
              </>
            )}

            {l.placement === 'uv' && (
              <>
                <p className="help">Așezată direct pe foaia de textură. Util pentru modele care trebuie să urmeze exact cusăturile.</p>
                <Slider label="Mărime" min={0.02} max={3} step={0.01} value={l.uv.scale} format={(v) => `${Math.round(v * 100)}%`} onChange={(scale) => setUv({ scale }, 'scale')} />
                <Slider label="Rotație" min={-180} max={180} value={l.uv.rotation} unit="°" onChange={(rotation) => setUv({ rotation }, 'urot')} />
                <Slider label="Poziție X" min={0} max={1} step={0.001} value={l.uv.offset[0]} format={(v) => `${Math.round(v * 100)}%`} onChange={(x) => setUv({ offset: [x, l.uv.offset[1]] }, 'ox')} />
                <Slider label="Poziție Y" min={0} max={1} step={0.001} value={l.uv.offset[1]} format={(v) => `${Math.round(v * 100)}%`} onChange={(y) => setUv({ offset: [l.uv.offset[0], y] }, 'oy')} />
                <div className="row gap">
                  <Toggle label="Repetă" value={l.uv.repeat} onChange={(repeat) => setUv({ repeat })} />
                  <Toggle icon="flip" label="Oglindește" value={l.uv.flip} onChange={(flip) => setUv({ flip })} />
                </div>
              </>
            )}

            {l.kind === 'image' && (
              <>
                {!l.graphic && (
                  <div className="row gap bg-row">
                    <button className="btn ghost small" onClick={() => removeLayerBackground(l.id)} title="Găsește culoarea fundalului pe margini și o scoate"><Icon name="eraser" size={14} /> Scoate fundalul</button>
                    <button className="btn link" onClick={() => removeLayerBackground(l.id, true)} title="Scoate și zonele de aceeași culoare din interior (golurile din litere, inele)">și golurile dinăuntru</button>
                  </div>
                )}
                <button className="btn ghost small" onClick={() => stretchOnGarment(l.id)} title="Imaginea acoperă toată haina, oricum ar fi împăturită (bandane, eșarfe)"><Icon name="grid" size={14} /> Întinde pe toată haina</button>
                {l.graphic ? (
                  <>
                    <div className="field-label">Culoare</div>
                    <ColorField value={l.graphic.color} onChange={(c) => recolorGraphic(l.id, c)} />
                    <Swatches value={l.graphic.color} onChange={(c) => recolorGraphic(l.id, c)} />
                  </>
                ) : (
                  <>
                    <button className="btn ghost small" onClick={() => replaceLayerImage(l.id)}><Icon name="image" size={14} /> Schimbă imaginea</button>
                    <button className="btn primary small" onClick={() => imageToEmbroidery(l.id)}><Icon name="brush" size={14} /> Transformă în broderie (2 culori)</button>
                  </>
                )}
                {noAlpha && l.placement === 'sticker' && (
                  <p className="warn"><Icon name="warn" size={14} /> Imaginea nu are transparență, așa că apare ca un dreptunghi plin. Apasă „Scoate fundalul” de mai sus.</p>
                )}
              </>
            )}
          </>
        )}

        <Slider label="Opacitate" min={0} max={1} step={0.01} value={l.opacity} format={(v) => `${Math.round(v * 100)}%`} onChange={(opacity) => set({ opacity }, 'opacity')} />
        <Slider label="Umbre material" min={0} max={1} step={0.01} value={l.shading} format={(v) => `${Math.round(v * 100)}%`} onChange={(shading) => set({ shading }, 'shading')} />

        <div className="field-label">Amestec cu ce e dedesubt</div>
        <select className="text-input" value={l.blend ?? 'normal'} onChange={(e) => set({ blend: e.target.value as BlendMode })}>
          {BLEND_MODES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </select>

        {l.placement === 'sticker' && ['image', 'text', 'shape'].includes(l.kind) && (
          <div className={`solid-box ${l.solid?.on ? 'on' : ''}`}>
            <label className="solid-head">
              <input type="checkbox" checked={!!l.solid?.on} onChange={(e) => set({ solid: { ...(l.solid ?? DEFAULT_SOLID), on: e.target.checked } })} />
              <span><b>Obiect 3D</b><small>Conturul imaginii devine obiect cu grosime, lipit pe haină (nasture, emblemă, petec)</small></span>
            </label>
            {l.solid?.on && (
              <>
                <Slider label="Grosime" min={0.5} max={15} step={0.1} value={l.solid.thickness} format={(v) => `${v.toFixed(1)} mm`} onChange={(thickness) => set({ solid: { ...l.solid!, thickness } }, 'sth')} />
                <Slider label="Margine rotunjită" min={0} max={1} step={0.01} value={l.solid.bevel} format={(v) => `${Math.round(v * 100)}%`} onChange={(bevel) => set({ solid: { ...l.solid!, bevel } }, 'sbv')} />
                <Slider label="Luciu" min={0} max={1} step={0.01} value={l.solid.gloss} format={(v) => `${Math.round(v * 100)}%`} onChange={(gloss) => set({ solid: { ...l.solid!, gloss } }, 'sgl')} />
                <div className="row gap fx-presets">
                  <button className="btn ghost small" onClick={() => set({ solid: { on: true, thickness: 4, bevel: 0.9, gloss: 0.45 } })}>Nasture</button>
                  <button className="btn ghost small" onClick={() => set({ solid: { on: true, thickness: 2, bevel: 0.35, gloss: 0.9 } })}>Emblemă metal</button>
                  <button className="btn ghost small" onClick={() => set({ solid: { on: true, thickness: 1.5, bevel: 0.6, gloss: 0.15 } })}>Petec cauciuc</button>
                </div>
                <p className="help">În joc, până intră obiectul în modelul hainei, se vede relieful pictat în textură.</p>
              </>
            )}
          </div>
        )}

        {l.kind !== 'color' && (
          <>
            <div className="field-label">Efect de material</div>
            <div className="fx-grid">
              {EFFECTS.map((f) => (
                <button key={f.value} className={(l.effect?.type ?? 'none') === f.value ? 'on' : ''} title={f.hint}
                  onClick={() => set({ effect: { type: f.value as EffectType, strength: l.effect?.strength ?? 0.6, color: f.value === l.effect?.type ? l.effect.color : f.value === 'foil' ? '#e8c341' : f.value === 'patch' ? '#e8c341' : f.value === 'stitch' ? '#e8c341' : '#ffffff' } })}>
                  {f.label}
                </button>
              ))}
            </div>
            {l.effect && l.effect.type !== 'none' && (
              <>
                <Slider label="Intensitate" min={0} max={['embroidery', 'patch', 'foil', 'puff', 'emboss'].includes(l.effect.type) ? 2 : 1} step={0.01} value={l.effect.strength} format={(v) => `${Math.round(v * 100)}%`} onChange={(strength) => set({ effect: { ...l.effect!, strength } }, 'fxs')} />
                {!['distressed', 'border', 'stitch', 'glitter'].includes(l.effect.type) && (
                  <>
                    <Slider label="Adâncime 3D" min={0} max={1} step={0.01} value={l.effect.depth ?? 0.15} format={(v) => `${Math.round(v * 100)}%`} onChange={(depth) => set({ effect: { ...l.effect!, depth } }, 'fxd')} />
                    <Slider label="Umbră pe haină" min={0} max={1} step={0.01} value={l.effect.shadow ?? 0} format={(v) => `${Math.round(v * 100)}%`} onChange={(shadow) => set({ effect: { ...l.effect!, shadow } }, 'fxsh')} />
                    <div className="field-label">Lumina vine din</div>
                    <Segmented value={String(l.effect.angle ?? 135)}
                      options={[{ value: '135', label: '↖' }, { value: '90', label: '↑' }, { value: '45', label: '↗' }, { value: '180', label: '←' }, { value: '0', label: '→' }, { value: '270', label: '↓' }]}
                      onChange={(v) => set({ effect: { ...l.effect!, angle: Number(v) } })} />
                    <div className="row gap fx-presets">
                      <button className="btn ghost small" onClick={() => set({ effect: { ...l.effect!, strength: 1.2, depth: 0.45, shadow: 0.55 } })} title="Relief mare și umbră: elementul pare că iese din material">3D puternic</button>
                      <button className="btn ghost small" onClick={() => set({ effect: { ...l.effect!, strength: 0.7, depth: 0.2, shadow: 0.25 } })}>3D discret</button>
                      <button className="btn ghost small" onClick={() => set({ effect: { ...l.effect!, strength: 0.6, depth: 0.15, shadow: 0 } })}>Plat</button>
                    </div>
                  </>
                )}
                {['patch', 'foil', 'stitch'].includes(l.effect.type) && (
                  <>
                    <div className="field-label">{l.effect.type === 'foil' ? 'Metal' : 'Culoarea firului'}</div>
                    {l.effect.type === 'foil' ? (
                      <Segmented value={l.effect.color === '#c9ccd2' ? 'silver' : l.effect.color === '#c27a4a' ? 'copper' : 'gold'}
                        options={[{ value: 'gold', label: 'Auriu' }, { value: 'silver', label: 'Argintiu' }, { value: 'copper', label: 'Cupru' }]}
                        onChange={(v) => set({ effect: { ...l.effect!, color: v === 'silver' ? '#c9ccd2' : v === 'copper' ? '#c27a4a' : '#e8c341' } })} />
                    ) : (
                      <ColorField value={l.effect.color} onChange={(color) => set({ effect: { ...l.effect!, color } }, 'fxc')} />
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}

        <details className="adjust">
          <summary>Ajustări de imagine{l.adjust && JSON.stringify(l.adjust) !== JSON.stringify(DEFAULT_ADJUST) ? ' · active' : ''}</summary>
          {(() => {
            const a = l.adjust ?? DEFAULT_ADJUST;
            const setA = (p: Partial<typeof a>, key?: string) => set({ adjust: { ...a, ...p } }, key);
            return (
              <>
                <Slider label="Luminozitate" min={-1} max={1} step={0.01} value={a.brightness} format={(v) => `${Math.round(v * 100)}`} onChange={(brightness) => setA({ brightness }, 'adb')} />
                <Slider label="Contrast" min={-1} max={1} step={0.01} value={a.contrast} format={(v) => `${Math.round(v * 100)}`} onChange={(contrast) => setA({ contrast }, 'adc')} />
                <Slider label="Nuanță" min={-180} max={180} step={1} value={a.hue} format={(v) => `${v}°`} onChange={(hue) => setA({ hue }, 'adh')} />
                <Slider label="Saturație" min={-1} max={1} step={0.01} value={a.saturation} format={(v) => `${Math.round(v * 100)}`} onChange={(saturation) => setA({ saturation }, 'ads')} />
                <Toggle label="Două culori (broderie)" value={!!a.duo?.on} onChange={(on) => setA({ duo: { dark: '#000000', light: '#e8c341', threshold: 0.35, knock: true, ...a.duo, on } })} />
                {a.duo?.on && (
                  <>
                    <div className="row gap">
                      <div style={{ flex: 1 }}><div className="field-label">Fir</div><ColorField value={a.duo.light} onChange={(light) => setA({ duo: { ...a.duo!, light } }, 'duol')} /></div>
                      <div style={{ flex: 1 }}><div className="field-label">Umbre</div><ColorField value={a.duo.dark} onChange={(dark) => setA({ duo: { ...a.duo!, dark } }, 'duod')} /></div>
                    </div>
                    <Slider label="Prag" min={0.05} max={0.9} step={0.01} value={a.duo.threshold} format={(v) => `${Math.round(v * 100)}%`} onChange={(threshold) => setA({ duo: { ...a.duo!, threshold } }, 'duot')} />
                    <Toggle label="Fără fundal (umbrele devin transparente)" value={a.duo.knock} onChange={(knock) => setA({ duo: { ...a.duo!, knock } })} />
                  </>
                )}
                <div className="row gap">
                  <Toggle label="Alb-negru" value={a.gray} onChange={(gray) => setA({ gray })} />
                  <Toggle label="Inversează" value={a.invert} onChange={(invert) => setA({ invert })} />
                </div>
                <button className="btn ghost small" onClick={() => set({ adjust: undefined })}>Resetează ajustările</button>
              </>
            );
          })()}
        </details>
      </div>
    </div>
  );
}
