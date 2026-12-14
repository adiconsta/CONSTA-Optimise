import { gameFit, FIT_LEVELS } from './gameFit';
import { protectedIds } from '../engine/gta';
import { useEffect, useMemo, useState } from 'react';
import { NumberBox } from './controls';
import { useStudio, DEMO_GARMENT } from '../state/store';
import { COMPONENTS, type ComponentKey, type Gender, type GarmentRef } from '../state/types';
import { Icon } from './Icons';
import { importModel, importBaseTexture, importClothesFolder, newProject } from './actions';
import { DEFAULT_FIT } from '../state/types';
import { gtaList, gtaStatus, resetGtaList, thumbUrl, thumb3dUrl, texUrl, type GtaGarment, type GtaStatus } from '../engine/gta';
import { render3dThumb } from '../engine/thumbs3d';
import { useRef } from 'react';
import { isDesktop } from '../platform';

const PAGE = 60;
const dlcLabel = (d: string) => (d === 'base' ? 'bază' : d.startsWith('imp_') ? d.slice(4).replace(/_/g, ' ')
  : d.replace(/^mp_[mf]_/, '').replace(/^(male|female)_/, '').replace(/^freemode_/, '').replace(/_/g, ' '));
const packRank = (d: string) => (d.startsWith('imp_') ? 0 : d === 'base' ? 1 : 2);

export function GarmentPanel() {
  const garment = useStudio((s) => s.doc.garment);
  const hasModel = useStudio((s) => !!s.doc.modelFile);
  const hasBase = useStudio((s) => !!s.doc.baseTexture || s.garmentHasTex);
  const setGarment = useStudio((s) => s.wearGarment);
  const [reload, setReload] = useState(0);
  const setStep = useStudio((s) => s.setStep);
  const [gender, setGender] = useState<Gender>(garment.gender);
  // „mods” = secțiunea separată cu tot ce ai importat din mod-uri, din toate categoriile
  const [comp, setComp] = useState<ComponentKey | 'mods' | 'fav'>(garment.id.includes('|imp_') ? 'mods' : garment.component);
  const importCat: ComponentKey = comp === 'mods' || comp === 'fav' ? garment.component : comp;
  const favorites = useStudio((s) => s.favorites);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);

  const onImportFolder = async () => {
    const added = await importClothesFolder();
    if (added === null) return;
    resetGtaList();
    setComp('mods');
    setReload((r) => r + 1);
  };

  useEffect(() => setShown(PAGE), [gender, comp, q]);

  // ordonate: jocul de bază întâi, apoi pachetele DLC în ordine alfabetică, fiecare după număr
  // hainele care nu merg în joc nu apar în catalog: cele găsite de verificare, cele ascunse de tine și (dacă vrei) cele „pe piele”
  const [safeOnly, setSafeOnly] = useState(() => { try { return localStorage.getItem('cs.safeOnly') !== '0'; } catch { return true; } });
  const toggleSafe = () => setSafeOnly((v) => { try { localStorage.setItem('cs.safeOnly', v ? '0' : '1'); } catch { /* fără stocare */ } return !v; });
  const [hidden, setHidden] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('cs.hiddenGarments') || '[]'); } catch { return []; } });
  const toggleHidden = (id: string) => setHidden((h) => {
    const next = h.includes(id) ? h.filter((x) => x !== id) : [...h, id];
    try { localStorage.setItem('cs.hiddenGarments', JSON.stringify(next)); } catch { /* fără stocare */ }
    return next;
  });
  const [showOut, setShowOut] = useState(false);
  const outReason = (g: GtaGarment): string | null =>
    g.problem ? g.problem : hidden.includes(g.id) ? 'ascunsă de tine' : safeOnly && gameFit(g.id).level === 'skin' ? 'pe piele' : null;
  const inCategory = (g: GtaGarment) => g.gender === gender && (comp === 'fav' ? favorites.includes(g.id) : comp === 'mods' ? g.dlc.startsWith('imp_') : g.component === comp && !g.dlc.startsWith('imp_'));
  const outHere = useMemo(() => list.filter((g) => inCategory(g) && outReason(g)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list, gender, comp, favorites, hidden, safeOnly]);

  // cât timp aplicația verifică hainele, reîmprospătăm lista ca să dispară pe rând cele care nu merg
  useEffect(() => {
    if (!isDesktop || status?.state !== 'ready') return;
    let alive = true; let wasChecking = false; let tick = 0;
    const loop = async () => {
      while (alive) {
        const st = await gtaStatus();
        if (!alive) return;
        if (st.state !== 'ready') return;
        setStatus(st);
        if (st.checking || wasChecking) {
          if (!st.checking || ++tick % 3 === 0) { resetGtaList(); try { const l = await gtaList(); if (alive) setList(l); } catch { resetGtaList(); } }
          if (!st.checking) return;
          wasChecking = true;
        } else if (!wasChecking) { return; }
        await new Promise((r) => setTimeout(r, 2500));
      }
    };
    loop();
    return () => { alive = false; };
  }, [status?.state, reload]);
  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return list
      .filter((g) => (showOut || !outReason(g)) && inCategory(g)
        && (!qq || `${g.index} ${g.dlc} ${dlcLabel(g.dlc)}`.toLowerCase().includes(qq)))
      .sort((a, b) => (a.dlc === b.dlc ? a.index - b.index : packRank(a.dlc) - packRank(b.dlc) || a.dlc.localeCompare(b.dlc)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, gender, comp, q, favorites, safeOnly, hidden, showOut]);
  const favCount = useMemo(() => list.filter((g) => g.gender === gender && favorites.includes(g.id)).length, [list, gender, favorites]);
  const modsCount = useMemo(() => list.filter((g) => g.gender === gender && g.dlc.startsWith('imp_')).length, [list, gender]);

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
    <>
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

      {hasModel && <FitEditor />}
      {hasModel && !hasBase && (
        <div className="note">
          <p>Modelul importat nu are textură. Poți adăuga textura originală (diffuse), ca designul să păstreze umbrele și detaliile.</p>
          <button className="btn ghost small" onClick={importBaseTexture}><Icon name="image" size={14} /> Adaugă textura originală</button>
        </div>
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
        <button className={`fav ${comp === 'fav' ? 'on' : ''}`} onClick={() => setComp('fav')} title="Hainele marcate cu stea">
          ★ Favorite ({favCount})
        </button>
        {modsCount > 0 && (
          <button className={`mods ${comp === 'mods' ? 'on' : ''}`} onClick={() => setComp('mods')} title="Tot ce ai importat din mod-uri, separat de hainele din joc">
            Din mod-uri ({modsCount})
          </button>
        )}
        {COMPONENTS.map((c) => (
          <button key={c.key} className={c.key === comp ? 'on' : ''} onClick={() => setComp(c.key)}>{c.label}</button>
        ))}
      </div>

      {gtaReady && status?.checking && (status.checkTotal ?? 0) > 0 && (
        <div className="check-row" title="Se face o singură dată; data viitoare lista e curată de la început">
          <span>Verific care haine merg în joc… {Math.round(100 * (status.checkDone ?? 0) / (status.checkTotal || 1))}%</span>
          <i><b style={{ width: `${100 * (status.checkDone ?? 0) / (status.checkTotal || 1)}%` }} /></i>
        </div>
      )}
      <div className="fit-legend">
        <span title={FIT_LEVELS.ok.tip}><i className="fit-dot ok" /> merge în joc</span>
        <span title={FIT_LEVELS.skin.tip}><i className="fit-dot skin" /> pe piele</span>
        <span title={FIT_LEVELS.mod.tip}><i className="fit-dot mod" /> mod</span>
        <span title={FIT_LEVELS.protected.tip}><i className="fit-dot prot" /> protejat</span>
        <label className="fit-safe" title={'Ascunde și hainele „pe piele” (textura lor se amestecă în joc cu pielea pedului). ' + FIT_LEVELS.skin.tip}>
          <input type="checkbox" checked={safeOnly} onChange={toggleSafe} /> ascunde „pe piele”
        </label>
        {outHere > 0 && (
          <button className="fit-out" onClick={() => setShowOut((v) => !v)} title="Haine care nu merg în joc: modele goale, plăci plate, texturi de umplutură, plus cele ascunse de tine">
            {showOut ? `Ascunde iar cele ${outHere} care nu merg` : `${outHere} ascunse aici (nu merg) · arată-le`}
          </button>
        )}
      </div>

      {isDesktop && !gtaReady && (
        <div className={`note ${status?.state === 'loading' || !status ? 'muted' : ''}`}>
          {(!status || status.state === 'loading' || status.state === 'idle') && <div className="spinner-row"><span className="spinner" /><p>{status?.message || 'Pornesc cititorul GTA V…'}</p></div>}
          {status && (status.state === 'missing' || status.state === 'error') && <p className="warn"><Icon name="warn" size={14} /> {status.message}</p>}
        </div>
      )}

      <div className="garment-grid">
        {filtered.slice(0, shown).map((g, i, arr) => (
          <GtaCardGroup key={g.id} g={g} prev={arr[i - 1]} on={garment.id === 'gta:' + g.id} onPick={() => pickGta(g)} showComp={comp === 'mods' || comp === 'fav'}
            out={outReason(g)} manual={hidden.includes(g.id)} onHide={() => toggleHidden(g.id)} />
        ))}
        {filtered.length > shown && (
          <button className="btn ghost small more" onClick={() => setShown(shown + PAGE)}>
            <Icon name="chevron" size={14} /> Arată mai multe ({filtered.length - shown})
          </button>
        )}
        {isDesktop && (
          <button className="garment-card import" onClick={onImportFolder} title="Folderul unui mod descărcat (cu .ydd și .ytd), de ex. o bandană cu fizică">
            <Icon name="folder" size={26} />
            <span>Haine din mod-uri</span>
            <small>folder .ydd · .ytd</small>
          </button>
        )}
        <button className="garment-card import" onClick={() => importModel(importCat, gender)}>
          <Icon name="upload" size={26} />
          <span>Importă model 3D</span>
          <small>.glb · .gltf · .obj</small>
        </button>
      </div>
      {gtaReady && !filtered.length && <p className="empty">Nicio haină în categoria asta{q ? ' pentru căutarea ta' : ''}.</p>}


      {!isDesktop && (
        <div className="note muted">
          <Icon name="info" size={14} />
          <p>Hainele originale din GTA V apar doar când editorul rulează în CONSTA Optimise.</p>
        </div>
      )}

    </div>
    <div className="panel-dock">
      <button className="btn primary wide" onClick={() => setStep('design')}>Continuă la design</button>
    </div>
    </>
  );
}

/** „Hainele tale”: tot ce ai lucrat, cu ochi ca să le pui / scoți de pe ped, click ca s-o editezi, click dreapta pentru mai mult. */
export function OutfitBar() {
  const doc = useStudio((s) => s.doc);
  const switchPiece = useStudio((s) => s.switchPiece);
  const removePiece = useStudio((s) => s.removePiece);
  const togglePiece = useStudio((s) => s.togglePiece);
  const renamePiece = useStudio((s) => s.renamePiece);
  const newPiece = useStudio((s) => s.newPiece);
  const [open, setOpen] = useState(true);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  // ce a găsit verificarea despre hainele din listă (model gol, placă plată…)
  const [problems, setProblems] = useState<Map<string, string>>(new Map());
  const idsKey = [doc.garment.id, ...(doc.others ?? []).map((p) => p.garment.id)].join(',');
  useEffect(() => {
    if (!isDesktop) return;
    let alive = true;
    gtaList().then((l) => { if (alive) setProblems(new Map(l.filter((g) => g.problem).map((g) => ['gta:' + g.id, g.problem as string]))); }).catch(() => { /* lista vine mai târziu */ });
    return () => { alive = false; };
  }, [idsKey]);
  const activeId = doc.pieceId ?? 'p0';
  const pieces = [
    { id: activeId, g: doc.garment, hidden: false, layers: doc.layers.length, label: doc.pieceLabel },
    ...(doc.others ?? []).map((p) => ({ id: p.id, g: p.garment, hidden: !!p.hidden, layers: p.layers.length, label: p.label })),
  ].filter((p) => p.g.id !== DEMO_GARMENT.id || p.id === activeId)
    .sort((a, b) => order(a.g.component) - order(b.g.component));
  const reset = () => { if (window.confirm('Ștergi toate hainele din listă și începi de la zero?')) newProject(); };
  const title = (p: (typeof pieces)[number]) => p.label || (p.g.id === DEMO_GARMENT.id ? 'Haină nouă (alege din catalog)' : COMPONENTS.find((c) => c.key === p.g.component)?.label ?? p.g.component);
  const finishRename = () => { if (renaming) renamePiece(renaming.id, renaming.text); setRenaming(null); };

  // confirmarea și meniul se închid la click în altă parte
  useEffect(() => {
    if (!menu && !confirmId) return;
    const close = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('.ward-menu') || t.closest('.ward-confirm')) return;
      setMenu(null); setConfirmId(null);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenu(null); setConfirmId(null); } };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('keydown', key, true); };
  }, [menu, confirmId]);

  const menuPiece = menu ? pieces.find((p) => p.id === menu.id) : null;
  return (
    <div className={`wardrobe ${open ? '' : 'closed'}`}>
      <button className="wardrobe-head" onClick={() => setOpen(!open)}>
        <Icon name="hanger" size={15} /> <b>Hainele tale</b> <small>{pieces.length}</small>
        <span className="wardrobe-chev"><Icon name="chevron" size={13} /></span>
      </button>
      {open && (
        <>
          <div className="wardrobe-list">
            {pieces.map((p) => confirmId === p.id ? (
              <div key={p.id} className="wardrobe-item ward-confirm">
                <span className="wi-text"><b>Ștergi „{title(p)}”?</b><small>{p.layers ? `Se pierd și cele ${p.layers} straturi.` : 'Haina iese din listă.'}</small></span>
                <button className="btn small danger" onClick={() => { removePiece(p.id); setConfirmId(null); }}>Șterge</button>
                <button className="btn small ghost" onClick={() => setConfirmId(null)}>Nu</button>
              </div>
            ) : (
              <div key={p.id} className={`wardrobe-item ${p.id === activeId ? 'on' : ''} ${p.hidden ? 'off' : ''}`}
                onClick={() => { if (!renaming) switchPiece(p.id); }}
                onDoubleClick={() => setRenaming({ id: p.id, text: title(p) })}
                onContextMenu={(e) => { e.preventDefault(); setMenu({ id: p.id, x: e.clientX, y: e.clientY }); }}
                title={p.id === activeId ? 'Haina pe care o editezi acum · click dreapta pentru opțiuni' : 'Click ca s-o editezi · click dreapta pentru opțiuni'}>
                <button className="eye" title={p.hidden ? 'Pune pe ped' : 'Scoate de pe ped'} onClick={(e) => { e.stopPropagation(); togglePiece(p.id); }}>
                  <Icon name={p.hidden ? 'eyeOff' : 'eye'} size={14} />
                </button>
                <span className="wi-text">
                  {renaming?.id === p.id ? (
                    <input className="wi-rename" autoFocus value={renaming.text} maxLength={40}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setRenaming({ id: p.id, text: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter') finishRename(); if (e.key === 'Escape') setRenaming(null); e.stopPropagation(); }}
                      onBlur={finishRename} />
                  ) : <b>{title(p)}</b>}
                  <small>{p.g.id === DEMO_GARMENT.id ? '' : p.g.name}{p.layers ? ` · ${p.layers} straturi` : ''}</small>
                </span>
                {p.g.id !== DEMO_GARMENT.id && (() => { const f = gameFit(p.g.id, problems.get(p.g.id), protectedIds.has(p.g.id.replace(/^gta:/, ''))); return <span className={`fit-pill ${f.level}`} title={f.tip}>{f.label}</span>; })()}
                {pieces.length > 1 && <button className="x" title="Șterge haina din listă" onClick={(e) => { e.stopPropagation(); setConfirmId(p.id); }}>×</button>}
              </div>
            ))}
          </div>
          <div className="wardrobe-foot">
            <button className="btn primary small" onClick={newPiece}><Icon name="plus" size={13} /> Haină nouă</button>
            <button className="btn ghost small" onClick={reset} title="Golește lista și începe de la zero">Golește</button>
          </div>
        </>
      )}
      {menu && menuPiece && (
        <div className="ctx-menu ward-menu" style={{ left: menu.x, top: menu.y }}>
          <button onClick={() => { setRenaming({ id: menuPiece.id, text: title(menuPiece) }); setMenu(null); }}><Icon name="text" size={14} /> Redenumește</button>
          {menuPiece.id !== activeId && <button onClick={() => { switchPiece(menuPiece.id); setMenu(null); }}><Icon name="brush" size={14} /> Editează</button>}
          <button onClick={() => { togglePiece(menuPiece.id); setMenu(null); }}><Icon name={menuPiece.hidden ? 'eye' : 'eyeOff'} size={14} /> {menuPiece.hidden ? 'Pune pe ped' : 'Scoate de pe ped'}</button>
          {menuPiece.label && <button onClick={() => { renamePiece(menuPiece.id, ''); setMenu(null); }}><Icon name="undo" size={14} /> Numele original</button>}
          {pieces.length > 1 && <><div className="ctx-sep" /><button className="danger" onClick={() => { setConfirmId(menuPiece.id); setMenu(null); }}><Icon name="trash" size={14} /> Șterge…</button></>}
        </div>
      )}
    </div>
  );
}
const ORDER = ['berd', 'hair', 'teef', 'jbib', 'uppr', 'accs', 'task', 'decl', 'hand', 'lowr', 'feet'];
const order = (c: string) => { const i = ORDER.indexOf(c); return i < 0 ? 99 : i; };

/** Așezarea pe ped a unui model importat (.glb / .obj): mărime, poziție, rotire. */
function FitEditor() {
  const garment = useStudio((s) => s.doc.garment);
  const edit = useStudio((s) => s.edit);
  const fit = garment.fit ?? DEFAULT_FIT;
  const set = (f: Partial<typeof fit>, tag?: string) =>
    edit((d) => ({ ...d, garment: { ...d.garment, fit: { ...(d.garment.fit ?? DEFAULT_FIT), ...f } } }), tag);
  const off = (i: number, v: number) => { const o = [...fit.offset] as [number, number, number]; o[i] = v; set({ offset: o }, 'fit' + i); };
  return (
    <div className="note fit">
      <div className="row between"><b>Așezare pe ped</b>
        <label className={`check ${fit.auto ? 'on' : ''}`}><input type="checkbox" checked={fit.auto} onChange={(e) => set({ auto: e.target.checked })} /><span className="box"><Icon name="check" size={12} /></span> automat</label>
      </div>
      <div className="fit-rot">
        {[0, 90, 180, 270].map((r) => <button key={r} className={fit.rot === r ? 'on' : ''} onClick={() => set({ rot: r })}>{r}°</button>)}
      </div>
      <Slider label="Mărime" min={0.5} max={1.6} step={0.01} value={fit.scale} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set({ scale: v }, 'fits')} />
      <Slider label="Sus / jos" min={-0.4} max={0.4} step={0.005} value={fit.offset[1]} fmt={(v) => `${Math.round(v * 100)} cm`} onChange={(v) => off(1, v)} />
      <Slider label="Față / spate" min={-0.3} max={0.3} step={0.005} value={fit.offset[2]} fmt={(v) => `${Math.round(v * 100)} cm`} onChange={(v) => off(2, v)} />
      <Slider label="Stânga / dreapta" min={-0.3} max={0.3} step={0.005} value={fit.offset[0]} fmt={(v) => `${Math.round(v * 100)} cm`} onChange={(v) => off(0, v)} />
      <button className="btn ghost small" onClick={() => set({ ...DEFAULT_FIT, rot: fit.rot })}>Resetează</button>
      <p className="help">Modelele de pe net nu sunt legate de scheletul pedului: aici le așezi ca să vezi outfit-ul. În joc trebuie legate de oase în Blender (Sollumz).</p>
    </div>
  );
}

function Slider({ label, min, max, step, value, fmt, onChange }: { label: string; min: number; max: number; step: number; value: number; fmt(v: number): string; onChange(v: number): void }) {
  const suffix = fmt(1).endsWith('%') ? '%' : 'cm';
  return (
    <label className="fit-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <NumberBox value={value} min={min} max={max} step={step} scale={100} suffix={suffix} onChange={onChange} />
    </label>
  );
}

/** O haină din joc, cu miniatura 3D (randată o singură dată și păstrată de aplicație). */
function GtaCardGroup({ g, prev, on, onPick, showComp, out, manual, onHide }: { g: GtaGarment; prev?: GtaGarment; on: boolean; onPick(): void; showComp?: boolean; out?: string | null; manual?: boolean; onHide?(): void }) {
  const fav = useStudio((s) => s.favorites.includes(g.id));
  const toggleFav = useStudio((s) => s.toggleFavorite);
  const fit = gameFit(g.id, null, g.protected);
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
      {(!prev || prev.dlc !== g.dlc) && <div className="pack-head">{g.dlc === 'base' ? 'Jocul de bază' : g.dlc.startsWith('imp_') ? `Importat · ${dlcLabel(g.dlc)}` : `Pachet ${dlcLabel(g.dlc)}`}</div>}
      <button ref={ref} className={`garment-card gta ${on ? 'on' : ''} ${out ? 'out' : ''}`} onClick={onPick} title={out ? `Nu merge în joc: ${out}` : g.id}>
        {src ? <img src={src} alt="" onError={src.startsWith('data:') || src.includes('/thumb?') ? undefined : onError} /> : <span className="thumb-wait" />}
        <span>{showComp ? `${COMPONENTS.find((c) => c.key === g.component)?.label.split(' /')[0] ?? g.component} #${g.index}` : `#${g.index}`}</span>
        {g.variants.length > 1 && <small>{g.variants.length} texturi</small>}
        {g.physics && <i className="badge-phys" title="Are fizică: flutură în joc">fizică</i>}
        {out ? <i className="badge-fit broken">{out}</i> : fit.level === 'skin' ? <i className="badge-fit skin" title={fit.tip}>pe piele</i> : fit.level === 'protected' && <i className="badge-fit prot" title={fit.tip}>protejat</i>}
        {onHide && !g.problem && (
          <span className="hide-btn" role="button" title={manual ? 'Pune haina înapoi în catalog' : 'Ascunde haina: nu e bună (nu mai apare în catalog)'}
            onClick={(e) => { e.stopPropagation(); onHide(); }}>{manual ? '↺' : '⊘'}</span>
        )}
        <span className={`fav-star ${fav ? 'on' : ''}`} role="button" title={fav ? 'Scoate de la favorite' : 'Pune la favorite'}
          onClick={(e) => { e.stopPropagation(); toggleFav(g.id); }}>{fav ? '★' : '☆'}</span>
      </button>
    </>
  );
}
