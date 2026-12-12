import { useEffect, useMemo, useState } from 'react';
import { useStudio, DEMO_GARMENT } from '../state/store';
import { COMPONENTS, type ComponentKey, type Gender, type GarmentRef } from '../state/types';
import { Icon } from './Icons';
import { importModel, importBaseTexture } from './actions';
import { gtaList, gtaStatus, resetGtaList, thumbUrl, thumb3dUrl, texUrl, type GtaGarment, type GtaStatus } from '../engine/gta';
import { render3dThumb } from '../engine/thumbs3d';
import { useRef } from 'react';
import { isDesktop } from '../platform';

const PAGE = 60;
const dlcLabel = (d: string) => (d === 'base' ? 'bază' : d.replace(/^mp_[mf]_/, ''));

export function GarmentPanel() {
  const garment = useStudio((s) => s.doc.garment);
  const hasModel = useStudio((s) => !!s.doc.modelFile);
  const hasBase = useStudio((s) => !!s.doc.baseTexture);
  const setGarment = useStudio((s) => s.setGarment);
  const setStep = useStudio((s) => s.setStep);
  const [gender, setGender] = useState<Gender>(garment.gender);
  const [comp, setComp] = useState<ComponentKey>(garment.component);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [status, setStatus] = useState<GtaStatus | null>(null);
  const [list, setList] = useState<GtaGarment[]>([]);
  const compInfo = COMPONENTS.find((c) => c.key === garment.component);

  // așteptăm ca aplicația să termine de citit jocul, apoi luăm lista
  useEffect(() => {
    if (!isDesktop) return;
    let alive = true;
    (async () => {
      for (;;) {
        const st = await gtaStatus();
        if (!alive) return;
        setStatus(st);
        if (st.state === 'ready') {
          try {
            const l = await gtaList();
            if (!alive) return;
            setList(l);
            // la un design gol pornim direct pe prima geacă reală din joc, nu pe paltonul demo
            const st = useStudio.getState();
            if (st.doc.garment.id === DEMO_GARMENT.id && !st.doc.layers.length) {
              const first = l.filter((g) => g.gender === 'male' && g.component === 'jbib')
                .sort((a, b) => (a.dlc === b.dlc ? a.index - b.index : a.dlc === 'base' ? -1 : b.dlc === 'base' ? 1 : a.dlc.localeCompare(b.dlc)))[0];
              if (first) pickGta(first);
            }
          } catch { /* reîncercăm la următoarea deschidere */ resetGtaList(); }
          return;
        }
        if (st.state === 'missing' || st.state === 'error') return;
        await new Promise((r) => setTimeout(r, 1000));
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => setShown(PAGE), [gender, comp, q]);

  // ordonate: jocul de bază întâi, apoi pachetele DLC în ordine alfabetică, fiecare după număr
  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return list
      .filter((g) => g.gender === gender && g.component === comp
        && (!qq || `${g.index} ${g.dlc} ${dlcLabel(g.dlc)}`.toLowerCase().includes(qq)))
      .sort((a, b) => (a.dlc === b.dlc ? a.index - b.index : a.dlc === 'base' ? -1 : b.dlc === 'base' ? 1 : a.dlc.localeCompare(b.dlc)));
  }, [list, gender, comp, q]);

  const pickGta = (g: GtaGarment, variant?: string) => {
    const ref: GarmentRef = {
      id: 'gta:' + g.id,
      name: `${COMPONENTS.find((c) => c.key === g.component)?.label ?? g.component} ${g.index} · ${dlcLabel(g.dlc)}`,
      component: g.component as ComponentKey,
      gender: g.gender,
      variant: variant ?? g.variants[0] ?? 'a',
      index: g.index,
    };
    setGarment(ref, undefined);
  };

  const current = garment.id.startsWith('gta:') ? list.find((g) => 'gta:' + g.id === garment.id) : undefined;
  const gtaReady = status?.state === 'ready';

  return (
    <div className="panel-scroll">
      <div className="step-title"><small>1 / 3</small><h2>Alege haina</h2></div>

      <div className="current-card">
        <span className="section-icon"><Icon name="hanger" size={18} /></span>
        <div>
          <b>{garment.name}</b>
          <small>{compInfo?.label} · {garment.component} · {garment.gender === 'male' ? 'Bărbat' : 'Femeie'}{garment.variant ? ` · textura ${garment.variant.toUpperCase()}` : ''}</small>
        </div>
      </div>

      {current && current.variants.length > 1 && (
        <>
          <div className="field-label">Textura de pornire</div>
          <div className="variant-row">
            {current.variants.map((v) => (
              <button key={v} className={garment.variant === v ? 'on' : ''} onClick={() => pickGta(current, v)} title={`Varianta ${v.toUpperCase()}`}>
                <img src={texUrl(current.id, v, 64)} alt="" loading="lazy" />
                <span>{v.toUpperCase()}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="row gap">
        <div className="segmented icon-only">
          <button className={gender === 'male' ? 'on' : ''} onClick={() => setGender('male')} title="Bărbat (mp_m_freemode_01)"><Icon name="male" /></button>
          <button className={gender === 'female' ? 'on' : ''} onClick={() => setGender('female')} title="Femeie (mp_f_freemode_01)"><Icon name="female" /></button>
        </div>
        <label className="search">
          <Icon name="search" size={14} />
          <input placeholder={gtaReady ? `Caută în ${list.length} haine` : 'Caută o haină'} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <div className="chips">
        {COMPONENTS.map((c) => (
          <button key={c.key} className={c.key === comp ? 'on' : ''} onClick={() => setComp(c.key)}>{c.label}</button>
        ))}
      </div>

      {isDesktop && !gtaReady && (
        <div className={`note ${status?.state === 'loading' || !status ? 'muted' : ''}`}>
          {(!status || status.state === 'loading' || status.state === 'idle') && <div className="spinner-row"><span className="spinner" /><p>{status?.message || 'Pornesc cititorul GTA V…'}</p></div>}
          {status && (status.state === 'missing' || status.state === 'error') && <p className="warn"><Icon name="warn" size={14} /> {status.message}</p>}
        </div>
      )}

      <div className="garment-grid">
        {filtered.slice(0, shown).map((g, i, arr) => (
          <GtaCardGroup key={g.id} g={g} prev={arr[i - 1]} on={garment.id === 'gta:' + g.id} onPick={() => pickGta(g)} />
        ))}
        {(!isDesktop || gtaReady) && comp === 'jbib' && gender === 'male' && (
          <button className={`garment-card ${garment.id === DEMO_GARMENT.id ? 'on' : ''}`} onClick={() => setGarment(DEMO_GARMENT, undefined)}>
            <Icon name="hanger" size={30} />
            <span>Palton demo</span>
          </button>
        )}
        <button className="garment-card import" onClick={() => importModel(comp, gender)}>
          <Icon name="upload" size={26} />
          <span>Importă model 3D</span>
          <small>.glb · .gltf · .obj</small>
        </button>
      </div>
      {filtered.length > shown && (
        <button className="btn ghost small more" onClick={() => setShown(shown + PAGE)}>
          <Icon name="chevron" size={14} /> Arată mai multe ({filtered.length - shown})
        </button>
      )}
      {gtaReady && !filtered.length && <p className="empty">Nicio haină în categoria asta{q ? ' pentru căutarea ta' : ''}.</p>}

      {hasModel && (
        <div className="note">
          <p>Modelul importat {hasBase ? 'are textura originală încărcată.' : 'nu are textură. Poți adăuga textura originală (diffuse), ca designul să păstreze umbrele și detaliile.'}</p>
          <button className="btn ghost small" onClick={importBaseTexture}><Icon name="image" size={14} /> {hasBase ? 'Schimbă textura originală' : 'Adaugă textura originală'}</button>
        </div>
      )}

      {!isDesktop && (
        <div className="note muted">
          <Icon name="info" size={14} />
          <p>Hainele originale din GTA V apar doar când editorul rulează în CONSTA Optimise.</p>
        </div>
      )}

      <div className="panel-foot">
        <button className="btn primary wide" onClick={() => setStep('design')}>Continuă la design</button>
      </div>
    </div>
  );
}

/** O haină din joc, cu miniatura 3D (randată o singură dată și păstrată de aplicație). */
function GtaCardGroup({ g, prev, on, onPick }: { g: GtaGarment; prev?: GtaGarment; on: boolean; onPick(): void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setVisible(true); io.disconnect(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => { if (visible) setSrc(thumb3dUrl(g.id)); }, [visible, g.id]);
  const onError = () => {
    // nu e încă pe disc: o randăm acum (sau, dacă nu merge, arătăm textura)
    render3dThumb(g).then((url) => setSrc(url ?? thumbUrl(g.id)));
  };
  return (
    <>
      {(!prev || prev.dlc !== g.dlc) && <div className="pack-head">{g.dlc === 'base' ? 'Jocul de bază' : `Pachet ${dlcLabel(g.dlc)}`}</div>}
      <button ref={ref} className={`garment-card gta ${on ? 'on' : ''}`} onClick={onPick} title={g.id}>
        {src ? <img src={src} alt="" onError={src.startsWith('data:') || src.includes('/thumb?') ? undefined : onError} /> : <span className="thumb-wait" />}
        <span>#{g.index}</span>
        {g.variants.length > 1 && <small>{g.variants.length} texturi</small>}
      </button>
    </>
  );
}
