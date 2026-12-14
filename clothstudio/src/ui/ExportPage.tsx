// Pagina întreagă (săgeata de pe marginea panoului): „În joc” cu ghidul alături, sau Exportul cu ghidul pentru server.
import { useStudio } from '../state/store';
import { ExportPanel } from './ExportPanel';
import { TestServerCard } from './TestServerCard';
import { HelpGuide } from './HelpGuide';

export function ExportPage({ kind }: { kind: 'play' | 'export' }) {
  const close = () => useStudio.setState({ exportFull: false });
  return (
    <div className="export-page">
      <button className="panel-expand open" onClick={close} title="Înapoi la panoul mic" aria-label="Micșorează">
        <svg viewBox="0 0 12 24" width="10" height="20" aria-hidden="true"><path d="M8 4l-4 8 4 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" transform="rotate(180 6 12)" /></svg>
      </button>
      <header className="ep-head">
        <div>
          <h2>{kind === 'play' ? 'În joc' : 'Export'}</h2>
          <p>{kind === 'play' ? 'Încearcă designul pe tine în FiveM, pe serverul tău de test.' : 'Pachetul FiveM și texturile, gata de pus pe server.'}</p>
        </div>
        <button className="icon-btn" onClick={close} title="Înapoi la panoul mic">✕</button>
      </header>
      <div className="ep-cols">
        {kind === 'play' ? (
          <>
            <div className="ep-col"><TestServerCard /></div>
            <div className="ep-col"><HelpGuide part="play" /></div>
          </>
        ) : (
          <>
            <div className="ep-col ep-export"><ExportPanel embedded /></div>
            <div className="ep-col"><HelpGuide part="export" /></div>
          </>
        )}
      </div>
    </div>
  );
}
