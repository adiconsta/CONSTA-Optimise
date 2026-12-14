// În joc: serverul de test, proba live și ghidul (în panou, sau pe toată pagina cu săgeata).
import { TestServerCard } from './TestServerCard';
import { HelpGuide } from './HelpGuide';

export function PlayPanel() {
  return (
    <div className="panel-scroll">
      <div className="step-title"><small>Server de test</small><h2>În joc</h2></div>
      <TestServerCard />
      <HelpGuide part="play" />
    </div>
  );
}
