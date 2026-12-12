import { useEffect, useMemo, useState } from 'react';
import { useStudio, DEMO_GARMENT } from '../state/store';
import { COMPONENTS, type ComponentKey, type Gender, type GarmentRef } from '../state/types';
import { Icon } from './Icons';
import { importModel, importBaseTexture } from './actions';
import { gtaList, gtaStatus, resetGtaList, thumbUrl, texUrl, type GtaGarment, type GtaStatus } from '../engine/gta';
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
          try { const l = await gtaList(); if (alive) setList(l); } catch { /* reîncercăm la următoarea deschidere */ resetGtaList(); }
          return;
        }
        if (st.state === 'missing' || st.state === 'error') return;
        await new Promise((r) => setTimeout(r, 1000));
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => setShown(PAGE), [gender, comp, q]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return list.filter((g) => g.gender === gender && g.component === comp
      && (!qq || `${g.index} ${g.dlc} ${dlcLabel(g.dlc)}`.toLowerCase().includes(qq)));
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
        {filtered.slice(0, shown).map((g) => (
          <button key={g.id} className={`garment-card gta ${garment.id === 'gta:' + g.id ? 'on' : ''}`} onClick={() => pickGta(g)} title={g.id}>
            <img src={thumbUrl(g.id)} alt="" loading="lazy" />
            <span>{g.index} · {dlcLabel(g.dlc)}</span>
            {g.variants.length > 1 && <small>{g.variants.length} texturi</small>}
          </button>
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
