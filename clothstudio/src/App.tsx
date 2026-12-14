import { Fragment, useEffect, useRef, useState } from 'react';
import { useStudio, type Step, type ViewMode, type CameraView } from './state/store';
import { Icon, type IconName } from './ui/Icons';
import { ViewportPane } from './ui/ViewportPane';
import { OutfitBar } from './ui/GarmentPanel';
import { BootScreen } from './ui/BootScreen';
import { GarmentPanel } from './ui/GarmentPanel';
import { DesignPanel } from './ui/DesignPanel';
import { ExportPanel } from './ui/ExportPanel';
import { ExportPage } from './ui/ExportPage';
import { PresentPanel } from './ui/PresentPanel';
import { PlayPanel } from './ui/PlayPanel';
import { stopLive } from './ui/live';
import { repairMissingImages, openProject, saveToSaves, nudgeSelected, toggleTransform, cancelTransform } from './ui/actions';
import { SavesPage } from './ui/SavesPage';
import { StageBar, ZoneChip } from './ui/StageBar';
import { autosaveRead, autosaveWrite, autosaveClear, isDesktop, callHost } from './platform';
import { parse, serialize } from './engine/project';
import type { StudioDocument } from './state/types';

const STEPS: { key: Step; label: string; icon: IconName; desktop?: boolean }[] = [
  { key: 'garment', label: 'HAINĂ', icon: 'hanger' },
  { key: 'design', label: 'DESIGN', icon: 'brush' },
  { key: 'present', label: 'PREZENTARE', icon: 'image' },
  { key: 'play', label: 'ÎN JOC', icon: 'play', desktop: true },
  { key: 'export', label: 'EXPORT', icon: 'download' },
];

function ago(ms: number) {
  const s = Math.max(1, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'acum câteva secunde';
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? 'acum un minut' : `acum ${m} minute`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'acum o oră' : `acum ${h} ore`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ieri' : `acum ${d} zile`;
}

export function App() {
  const live = useStudio((s) => s.live);
  const exportFull = useStudio((s) => s.exportFull);
  const step = useStudio((s) => s.step);
  const setStep = useStudio((s) => s.setStep);
  const view = useStudio((s) => s.view);
  const setView = useStudio((s) => s.setView);
  const setCamera = useStudio((s) => s.setCamera);
  const showBody = useStudio((s) => s.showBody);
  const toggleBody = useStudio((s) => s.toggleBody);
  const showWire = useStudio((s) => s.showWire);
  const toggleWire = useStudio((s) => s.toggleWire);
  const tool = useStudio((s) => s.tool);
  const setTool = useStudio((s) => s.setTool);
  const light = useStudio((s) => s.light);
  const setLight = useStudio((s) => s.setLight);
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const docName = useStudio((s) => s.doc.name);
  const dirty = useStudio((s) => s.dirty);
  const toast = useStudio((s) => s.toast);
  const relief = useStudio((s) => s.relief);
  const setRelief = useStudio((s) => s.setRelief);
  const [resume, setResume] = useState<{ doc: StudioDocument; mtime: number } | null>(null);
  const [savesOpen, setSavesOpen] = useState(false);
  // „Salvează”: actualizează salvarea deschisă; un design nou primește întâi un nume, în Salvări
  // „Ieși”: salvăm acum ce e de salvat, apoi aplicația închide editorul de tot
  const exitStudio = async () => {
    try { await autosaveWrite(serialize(useStudio.getState().doc)); } catch { /* fără salvare automată */ }
    if (useStudio.getState().live) await stopLive();
    callHost('exitStudio').catch(() => {});
  };
  const quickSave = () => { if (useStudio.getState().doc.saveId) saveToSaves(); else setSavesOpen(true); };
  const quickSaveRef = useRef(quickSave); quickSaveRef.current = quickSave;

  // proiectul de data trecută
  useEffect(() => {
    autosaveRead().then((r) => {
      if (!r) return;
      try {
        const doc = parse(r.text);
        if (doc.layers.length) setResume({ doc, mtime: r.mtime });
      } catch { /* autosave stricat: îl ignorăm */ }
    });
  }, []);

  // autosave la 1,5 s după ultima schimbare
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    repairMissingImages();
    const unsub = useStudio.subscribe((s, prev) => {
      if (s.doc === prev.doc) return;
      if (s.doc.images !== prev.doc.images || s.doc.layers !== prev.doc.layers || s.doc.others !== prev.doc.others) repairMissingImages();
      if (!s.doc.layers.length) return;
      clearTimeout(t);
      t = setTimeout(() => autosaveWrite(serialize(useStudio.getState().doc)), 1500);
    });
    return () => { unsub(); clearTimeout(t); };
  }, []);

  // scurtături
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, select');
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); quickSaveRef.current(); return; }
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); openProject(); return; }
      if (typing) return;
      if (mod && e.key.toLowerCase() === 't') { e.preventDefault(); toggleTransform(); return; }
      if (e.key === 'Escape' && useStudio.getState().transform) { cancelTransform(); return; }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      else if (e.key.startsWith('Arrow') && !mod) {
        const st = useStudio.getState();
        if (!st.selectedId && !st.selectedGroup) return;
        const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
        if (nudgeSelected(dx, dy, e.shiftKey)) e.preventDefault();
      }
      else if (e.key === 'Delete') {
        const s = useStudio.getState();
        if (s.selectedId) s.removeLayer(s.selectedId);
      } else if (e.key === 'Escape') {
        const st = useStudio.getState();
        if (st.tool !== 'none') st.setTool('none'); else st.select(null);
      }
      else if (e.key === '1') setView('3d');
      else if (e.key === '2') setView('both');
      else if (e.key === '3') setView('uv');
      else if (!mod && e.key.toLowerCase() === 'i') { const st = useStudio.getState(); st.setTool(st.tool === 'picker' ? 'none' : 'picker'); }
      else if (!mod && e.key.toLowerCase() === 'f') { const st = useStudio.getState(); st.setTool(st.tool === 'fill' ? 'none' : 'fill'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, setView]);

  // avertisment la închidere cu modificări nesalvate (autosave-ul le păstrează oricum)
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (useStudio.getState().dirty && !isDesktop) e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  const views: { key: ViewMode; label: string; icon: IconName }[] = [
    { key: '3d', label: '3D', icon: 'cube' },
    { key: 'both', label: 'AMBELE', icon: 'split' },
    { key: 'uv', label: 'UV', icon: 'grid' },
  ];
  const cams: { key: CameraView; label: string }[] = [
    { key: 'front', label: 'FAȚĂ' }, { key: 'back', label: 'SPATE' }, { key: 'left', label: 'STÂNGA' }, { key: 'right', label: 'DREAPTA' },
  ];

  return (
    <div className="app">
      <BootScreen />
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" />
          <b>CONSTA</b><span>CLOTH STUDIO</span>
        </div>
        <div className="doc-name">
          {docName}{dirty && <i title="Modificări nesalvate"> •</i>}
        </div>
        <div className="top-actions">
          <button className="btn ghost small" onClick={() => useStudio.getState().newPiece()} title="Haină nouă (cea de acum rămâne în „Hainele tale”)"><Icon name="plus" size={14} /> Nou</button>
          <button className="btn ghost small" onClick={openProject} title="Ctrl+O"><Icon name="open" size={14} /> Deschide</button>
          <button className="btn ghost small" onClick={quickSave} title="Salvează în Salvări (Ctrl+S)"><Icon name="save" size={14} /> Salvează</button>
          {live && (
            <button className="btn live-pill small" onClick={() => stopLive()} title="Designul se trimite live pe serverul de test. Click ca să oprești proba.">
              <span className="live-dot" /> Live în joc
            </button>
          )}
          {isDesktop && (
            <button className="btn exit-btn small" onClick={exitStudio} title="Închide Cloth Studio și eliberează memoria și placa video (lucrul tău rămâne salvat)">
              <Icon name="power" size={14} /> Ieși
            </button>
          )}
        </div>
      </header>

      <div className="main">
        <nav className="rail">
          {STEPS.filter((s) => !s.desktop || isDesktop).map((s) => (
            <Fragment key={s.key}>
              {s.key === 'present' && (
                <button className={savesOpen ? 'on' : ''} onClick={() => setSavesOpen((x) => !x)} title="Designurile salvate pe PC">
                  <Icon name="save" size={20} />
                  <span>SALVĂRI</span>
                </button>
              )}
              <button className={step === s.key && !savesOpen ? 'on' : ''} onClick={() => { setSavesOpen(false); setStep(s.key); }}>
                <Icon name={s.icon} size={20} />
                <span>{s.label}</span>
              </button>
            </Fragment>
          ))}
          <div className="rail-spacer" />
          <button onClick={openProject}>
            <Icon name="folder" size={20} />
            <span>PROIECTE</span>
          </button>
        </nav>

        <section className="stage">
          <div className="toolbar">
            <button className="icon-btn" disabled={!canUndo} onClick={undo} title="Anulează (Ctrl+Z)"><Icon name="undo" /></button>
            <button className="icon-btn" disabled={!canRedo} onClick={redo} title="Refă (Ctrl+Y)"><Icon name="redo" /></button>
            <div className="view-switch">
              {views.map((v) => (
                <button key={v.key} className={view === v.key ? 'on' : ''} onClick={() => setView(v.key)}>
                  <Icon name={v.icon} size={15} /> {v.label}
                </button>
              ))}
            </div>
            <label className={`check ${showBody ? 'on' : ''}`} title="Arată sau ascunde pedul de sub haină">
              <input type="checkbox" checked={showBody} onChange={toggleBody} />
              <span className="box"><Icon name="check" size={12} /></span>
              Arată pedul
            </label>
            <div className="tools">
              <button className={`pill ${tool === 'picker' ? 'on' : ''}`} onClick={() => setTool(tool === 'picker' ? 'none' : 'picker')} title="Pipetă: ia o culoare de pe haină (I)"><Icon name="picker" size={14} /> Pipetă</button>
              <button className={`pill ${tool === 'fill' ? 'on' : ''}`} onClick={() => setTool(tool === 'fill' ? 'none' : 'fill')} title="Umple doar panoul pe care dai click (F)"><Icon name="bucket" size={14} /> Umple panou</button>
              <button className={`pill ${tool === 'zone' ? 'on' : ''}`} onClick={() => setTool(tool === 'zone' ? 'none' : 'zone')} title="Alegi o parte a hainei (un panou, steagul, cartușierele) și lucrezi doar pe ea (Z)"><Icon name="target" size={14} /> Zonă</button>
              <button className={`pill ${tool === 'erase' ? 'on' : ''}`} onClick={() => setTool(tool === 'erase' ? 'none' : 'erase')} title="Radiezi doar din stratul selectat (E)"><Icon name="eraser" size={14} /> Radieră</button>
            </div>
            <div className="cams">
              {cams.map((c) => <button key={c.key} onClick={() => setCamera(c.key)}>{c.label}</button>)}
            </div>
            <div className="spacer" />
            <button className={`pill ${showWire ? 'on' : ''}`} onClick={toggleWire}><Icon name="grid" size={14} /> Plasă UV</button>
          </div>

          <div className="stage-body">
            <ViewportPane />
            <OutfitBar />

            <div className="light">
              <Icon name="sun" size={15} />
              <span>LUMINĂ</span>
              <input type="range" min={0} max={1} step={0.01} value={light} onChange={(e) => setLight(Number(e.target.value))}
                style={{ ['--p' as string]: `${light * 100}%` }} />
              <b>{Math.round(light * 100)}%</b>
              <span className="light-sep" />
              <span title="Relieful original al hainei din joc: cute, cusături, textura materialului">RELIEF</span>
              <input type="range" min={0} max={2} step={0.05} value={relief} onChange={(e) => setRelief(Number(e.target.value))}
                style={{ ['--p' as string]: `${relief * 50}%` }} />
              <b>{Math.round(relief * 100)}%</b>
            </div>

            {resume && (
              <div className="resume">
                <Icon name="history" size={16} />
                <div>
                  <p>Lucrai la <b>{resume.doc.name}</b> pe {resume.doc.garment.name}, {ago(resume.mtime)}.</p>
                  <div className="row gap">
                    <button className="btn primary small" onClick={() => { useStudio.getState().loadDocument(resume.doc); setResume(null); }}>CONTINUĂ</button>
                    <button className="btn link" onClick={() => { autosaveClear(); setResume(null); }}>Începe de la zero</button>
                  </div>
                </div>
              </div>
            )}

            <StageBar />
            <ZoneChip />
          </div>
        </section>

        {savesOpen && <SavesPage onClose={() => setSavesOpen(false)} />}

        {(step === 'export' || step === 'play') && exportFull && !savesOpen ? <ExportPage kind={step} /> : (
          <aside className="panel">
            {(step === 'export' || step === 'play') && (
              <button className="panel-expand" onClick={() => useStudio.setState({ exportFull: true })} title="Deschide pe toată pagina, cu ghidul" aria-label="Pe toată pagina">
                <svg viewBox="0 0 12 24" width="10" height="20" aria-hidden="true"><path d="M4 4l4 8-4 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" transform="rotate(180 6 12)" /></svg>
              </button>
            )}
            {step === 'garment' && <GarmentPanel />}
            {step === 'design' && <DesignPanel />}
            {step === 'present' && <PresentPanel />}
            {step === 'play' && <PlayPanel />}
            {step === 'export' && <ExportPanel />}
          </aside>
        )}
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
