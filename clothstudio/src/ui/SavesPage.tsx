// „Salvări”: designurile salvate pe PC, cu previzualizare 3D care se rotește (trage cu mouse-ul) înainte să le deschizi.
import { useEffect, useRef, useState } from 'react';
import { saves, type SaveEntry, type SavePreview } from '../platform';
import { useStudio } from '../state/store';
import { openSave, saveProject, saveToSaves } from './actions';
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

export function SavesPage({ onClose }: { onClose: () => void }) {
  const docName = useStudio((s) => s.doc.name);
  const saveId = useStudio((s) => s.doc.saveId);
  const [list, setList] = useState<SaveEntry[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [preview, setPreview] = useState<SavePreview | null>(null);
  const [name, setName] = useState(docName === 'Design nou' ? '' : docName);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const reload = async (select?: string) => {
    const l = await saves.list();
    setList(l);
    const next = select ?? sel ?? l[0]?.id ?? null;
    setSel(l.some((x) => x.id === next) ? next : l[0]?.id ?? null);
  };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setPreview(null); setConfirmDel(false);
    if (!sel) return;
    let alive = true;
    saves.preview(sel).then((p) => { if (alive) setPreview(p); }).catch(() => {});
    return () => { alive = false; };
  }, [sel]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const current = list?.find((x) => x.id === sel);

  const saveNow = async () => {
    setBusy(true);
    const ok = await saveToSaves(name || 'Design');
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
          <button className="btn primary" disabled={busy} onClick={saveNow}>
            <Icon name="save" size={15} /> {saveId ? 'Actualizează salvarea' : 'Salvează designul de acum'}
          </button>
        </div>
        <div className="saves-tools">
          {saves.inApp() && <button className="btn ghost small" onClick={() => saves.openFolder()}><Icon name="folder" size={14} /> Deschide folderul</button>}
          <button className="btn ghost small" onClick={saveProject} title="Un fișier .cstudio unde alegi tu"><Icon name="download" size={14} /> Salvează ca fișier</button>
          <button className="icon-btn" onClick={onClose} title="Închide (Esc)">✕</button>
        </div>
      </header>

      {list && !list.length ? (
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
              </button>
            ))}
          </div>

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
                  {confirmDel ? (
                    <button className="btn danger" onClick={async () => { await saves.remove(current.id); setSel(null); reload(); }}>Sigur ștergi?</button>
                  ) : (
                    <button className="btn ghost" onClick={() => setConfirmDel(true)}><Icon name="trash" size={15} /> Șterge</button>
                  )}
                </div>
                {useStudio.getState().dirty && <p className="save-warn"><Icon name="warn" size={13} /> Designul de acum are modificări nesalvate: salvează-l înainte să deschizi altul.</p>}
              </>
            ) : <div className="tt empty">Alege o salvare</div>}
          </div>
        </div>
      )}
    </div>
  );
}
