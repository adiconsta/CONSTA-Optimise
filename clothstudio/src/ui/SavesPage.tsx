// „Salvări”: designurile salvate pe PC, cu previzualizare 3D care se rotește (trage cu mouse-ul) înainte să le deschizi.
import { useEffect, useRef, useState } from 'react';
import { saves, type SaveEntry, type SavePreview, type SaveVersion } from '../platform';
import { useStudio } from '../state/store';
import { addSaveToCurrent, openSave, openSaveVersion, openSavesTogether, saveProject, saveToSaves } from './actions';
import { Icon } from './Icons';

function when(ms: number) {
  const d = new Date(ms);
  const today = new Date();
  const time = d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `azi, ${time}`;
  return `${d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}, ${time}`;
}

/** Previzualizarea care se rotește: 24 de cadre, se învârte singură până tragi de ea. */
function Turntable({ frames }: { frames: string[] }) {
  const [i, setI] = useState(0);
  const drag = useRef<{ x: number; i: number } | null>(null);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || frames.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % frames.length), 140);
    return () => clearInterval(t);
  }, [auto, frames.length]);
  useEffect(() => { frames.forEach((f) => { const im = new Image(); im.src = f; }); }, [frames]);
  if (!frames.length) return <div className="tt empty">Fără previzualizare</div>;
  return (
    <div
      className="tt"
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, i }; setAuto(false); }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const step = Math.round((e.clientX - drag.current.x) / 14);
        const n = frames.length;
        setI((((drag.current.i - step) % n) + n) % n);
      }}
      onPointerUp={() => { drag.current = null; }}
      title="Trage stânga / dreapta ca să rotești"
    >
      <img src={frames[i]} alt="" draggable={false} />
      <span className="tt-hint"><Icon name="cube" size={13} /> Trage ca să rotești</span>
    </div>
  );
}


/** Planșa: salvările bifate una lângă alta, rotite împreună (tragi de oricare, se rotesc toate). */
function CompareBoard({ ids, list, onBack, onTogether, onOpen }: {
  ids: string[]; list: SaveEntry[]; onBack: () => void; onTogether: () => void; onOpen: (id: string) => void;
}) {
  const [previews, setPreviews] = useState<Record<string, SavePreview | null>>({});
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const drag = useRef<{ x: number; i: number } | null>(null);
  useEffect(() => {
    let alive = true;
    ids.forEach((id) => saves.preview(id).then((p) => {
      if (!alive) return;
      p?.frames?.forEach((f) => { const im = new Image(); im.src = f; });
      setPreviews((x) => ({ ...x, [id]: p }));
    }).catch(() => { if (alive) setPreviews((x) => ({ ...x, [id]: null })); }));
    return () => { alive = false; };
  }, [ids]);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setI((x) => (x + 1) % 24), 140);
    return () => clearInterval(t);
  }, [auto]);
  const frameOf = (id: string) => {
    const f = previews[id]?.frames ?? [];
    const cover = list.find((x) => x.id === id)?.meta?.cover;
    if (!f.length) return cover;
    return f[Math.floor((i / 24) * f.length) % f.length];
  };
  return (
    <div className="board">
      <div className="board-bar">
        <button className="btn ghost small" onClick={onBack}><Icon name="arrowLeft" size={14} /> Înapoi la salvări</button>
        <span className="muted">Trage de oricare ca să le rotești pe toate deodată</span>
        <span className="spacer" />
        <button className={`btn ghost small ${auto ? 'on' : ''}`} onClick={() => setAuto((a) => !a)}>{auto ? 'Oprește rotirea' : 'Rotește singur'}</button>
        <button className="btn primary small" onClick={onTogether} title="Un design nou cu toate hainele pe același ped; salvările rămân neschimbate">
          <Icon name="hanger" size={14} /> Pune pe același ped
        </button>
      </div>
      <div className="board-grid" style={{ gridTemplateColumns: `repeat(${Math.min(ids.length, 4)}, minmax(0, 1fr))` }}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, i }; setAuto(false); }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const step = Math.round((e.clientX - drag.current.x) / 14);
          setI((((drag.current.i - step) % 24) + 24) % 24);
        }}
        onPointerUp={() => { drag.current = null; }}>
        {ids.map((id) => {
          const e = list.find((x) => x.id === id);
          const p = previews[id];
          const src = frameOf(id);
          return (
            <div key={id} className="board-cell">
              <div className="board-img">{src ? <img src={src} alt="" draggable={false} /> : <Icon name="hanger" size={28} />}</div>
              <b>{p?.name ?? e?.meta?.name ?? id}</b>
              <span className="muted">{(p?.pieces ?? e?.meta?.pieces ?? []).join(', ')}</span>
              <button className="btn ghost small" onPointerDown={(ev) => ev.stopPropagation()} onClick={() => onOpen(id)}><Icon name="open" size={13} /> Deschide doar pe asta</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SavesPage({ onClose }: { onClose: () => void }) {
  const docName = useStudio((s) => s.doc.name);
  const saveId = useStudio((s) => s.doc.saveId);
  const [list, setList] = useState<SaveEntry[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [preview, setPreview] = useState<SavePreview | null>(null);
  const [name, setName] = useState(docName === 'Design nou' ? '' : docName);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [versions, setVersions] = useState<SaveVersion[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [board, setBoard] = useState(false);
  const togglePick = (id: string) => setPicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id].slice(-6)));
  const together = async () => { if (await openSavesTogether(picked)) onClose(); };

  const reload = async (select?: string) => {
    const l = await saves.list();
    setList(l);
    const next = select ?? sel ?? l[0]?.id ?? null;
    setSel(l.some((x) => x.id === next) ? next : l[0]?.id ?? null);
  };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setPreview(null); setConfirmDel(false); setVersions([]);
    if (!sel) return;
    let alive = true;
    saves.preview(sel).then((p) => { if (alive) setPreview(p); }).catch(() => {});
    saves.versions(sel).then((v) => { if (alive) setVersions(v); }).catch(() => {});
    return () => { alive = false; };
  }, [sel]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (board) setBoard(false); else onClose(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, board]);

  const current = list?.find((x) => x.id === sel);

  const saveNow = async (asNew = false) => {
    setBusy(true);
    const ok = await saveToSaves(name || 'Design', asNew);
    setBusy(false);
    if (ok) reload(useStudio.getState().doc.saveId);
  };

  return (
    <div className="saves-page">
      <header className="saves-head">
        <div>
          <h2>Salvări</h2>
          <p>Designurile tale, păstrate pe PC în Documente › CONSTA Cloth Studio › Salvări.</p>
        </div>
        <div className="saves-new">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Numele designului (ex. BSE iarnă)" maxLength={60}
            onKeyDown={(e) => { if (e.key === 'Enter') saveNow(); }} autoFocus={!saveId} />
          <button className="btn primary" disabled={busy} onClick={() => saveNow()} title={saveId ? 'Suprascrie salvarea deschisă (versiunea veche rămâne în istoric)' : undefined}>
            <Icon name="save" size={15} /> {saveId ? 'Actualizează salvarea' : 'Salvează designul de acum'}
          </button>
          {saveId && (
            <button className="btn ghost" disabled={busy} onClick={() => saveNow(true)} title="O salvare separată, cu numele scris în stânga; cea deschisă rămâne neschimbată">
              <Icon name="copy" size={15} /> Salvează ca design nou
            </button>
          )}
        </div>
        <div className="saves-tools">
          {saves.inApp() && <button className="btn ghost small" onClick={() => saves.openFolder()}><Icon name="folder" size={14} /> Deschide folderul</button>}
          <button className="btn ghost small" onClick={saveProject} title="Un fișier .cstudio unde alegi tu"><Icon name="download" size={14} /> Salvează ca fișier</button>
          <button className="icon-btn" onClick={onClose} title="Închide (Esc)">✕</button>
        </div>
      </header>

      {board && list ? (
        <CompareBoard ids={picked} list={list} onBack={() => setBoard(false)} onTogether={together}
          onOpen={async (id) => { if (await openSave(id)) onClose(); }} />
      ) : list && !list.length ? (
        <div className="saves-empty">
          <Icon name="save" size={28} />
          <p>Nu ai nicio salvare încă.</p>
          <span>Scrie un nume sus și apasă „Salvează designul de acum”: se salvează tot outfit-ul, cu toate straturile.</span>
        </div>
      ) : (
        <div className="saves-body">
          <div className="saves-grid">
            {(list ?? []).map((s) => (
              <button key={s.id} className={`save-card ${s.id === sel ? 'on' : ''} ${s.id === saveId ? 'open' : ''}`}
                onClick={() => setSel(s.id)} onDoubleClick={async () => { if (await openSave(s.id)) onClose(); }}>
                <div className="save-cover">{s.meta?.cover ? <img src={s.meta.cover} alt="" /> : <Icon name="hanger" size={26} />}</div>
                <b>{s.meta?.name ?? s.id}</b>
                <span>{when(s.mtime)} · {s.meta?.pieces?.length ?? 1} {(s.meta?.pieces?.length ?? 1) === 1 ? 'haină' : 'haine'}</span>
                {s.id === saveId && <i className="save-tag">deschis acum</i>}
                <span role="checkbox" aria-checked={picked.includes(s.id)} tabIndex={0}
                  className={`save-pick ${picked.includes(s.id) ? 'on' : ''}`}
                  title="Bifează două sau mai multe ca să le vezi împreună"
                  onClick={(e) => { e.stopPropagation(); togglePick(s.id); }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); togglePick(s.id); } }}>
                  {picked.includes(s.id) ? picked.indexOf(s.id) + 1 : ''}
                </span>
              </button>
            ))}
          </div>
          {picked.length > 0 && (
            <div className="pick-bar">
              <span><b>{picked.length}</b> {picked.length === 1 ? 'salvare bifată: mai bifează una' : 'salvări bifate'}</span>
              <button className="btn ghost small" disabled={picked.length < 2} onClick={() => setBoard(true)}><Icon name="columns" size={14} /> Compară pe planșă</button>
              <button className="btn primary small" disabled={picked.length < 2} onClick={together} title="Un design nou cu toate hainele pe același ped; salvările rămân neschimbate">
                <Icon name="hanger" size={14} /> Pune pe același ped
              </button>
              <button className="icon-btn" onClick={() => setPicked([])} title="Debifează tot">✕</button>
            </div>
          )}

          <div className="saves-preview">
            {current ? (
              <>
                <Turntable key={current.id} frames={preview?.frames ?? (current.meta?.cover ? [current.meta.cover] : [])} />
                <h3>{preview?.name ?? current.meta?.name ?? current.id}</h3>
                <span className="muted">Salvat {when(current.mtime)} · {(current.size / 1048576).toFixed(1)} MB</span>
                {!!preview?.pieces?.length && (
                  <ul className="save-pieces">{preview.pieces.map((p, i) => <li key={i}><Icon name="hanger" size={13} /> {p}</li>)}</ul>
                )}
                <div className="save-actions">
                  <button className="btn primary" onClick={async () => { if (await openSave(current.id)) onClose(); }}><Icon name="open" size={15} /> Deschide</button>
                  {current.id !== saveId && (
                    <button className="btn ghost" onClick={async () => { if (await addSaveToCurrent(current.id)) onClose(); }}
                      title="Hainele din salvarea asta se pun pe ped lângă designul deschis acum (Ctrl+Z ca să anulezi)">
                      <Icon name="plus" size={15} /> Adaugă la designul deschis
                    </button>
                  )}
                  {confirmDel ? (
                    <button className="btn danger" onClick={async () => { await saves.remove(current.id); setSel(null); reload(); }}>Sigur ștergi?</button>
                  ) : (
                    <button className="btn ghost" onClick={() => setConfirmDel(true)}><Icon name="trash" size={15} /> Șterge</button>
                  )}
                </div>
                {!!versions.length && (
                  <div className="save-versions">
                    <div className="field-label">Istoric ({versions.length} {versions.length === 1 ? 'versiune mai veche' : 'versiuni mai vechi'})</div>
                    <ul>
                      {versions.map((v) => (
                        <li key={v.ver}>
                          <span className="sv-cover">{v.cover ? <img src={v.cover} alt="" /> : <Icon name="history" size={14} />}</span>
                          <span className="sv-text"><b>{when(v.mtime)}</b><small>{(v.size / 1048576).toFixed(1)} MB</small></span>
                          <button className="btn ghost small" onClick={async () => { if (await openSaveVersion(current.id, v.ver)) onClose(); }}>Deschide</button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {useStudio.getState().dirty && <p className="save-warn"><Icon name="warn" size={13} /> Designul de acum are modificări nesalvate: salvează-l înainte să deschizi altul.</p>}
              </>
            ) : <div className="tt empty">Alege o salvare</div>}
          </div>
        </div>
      )}
    </div>
  );
}
