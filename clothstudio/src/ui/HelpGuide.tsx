// Ghidul din Export: cum îți faci cheia, cum pornești serverul de test, ce faci în joc și ce faci când ceva nu merge.
import { Icon } from './Icons';

const PORTAL = 'https://portal.cfx.re/servers/registration-keys';
const FORUM = 'https://forum.cfx.re/';

export function HelpGuide({ part }: { part: 'play' | 'export' }) {
  if (part === 'export') return <ExportGuide />;
  return (
    <div className="guide">
      <section>
        <h3>Probează în joc: prima dată</h3>
        <ol className="g-steps">
          <li>
            <b>Contul Cfx.re.</b> Dacă joci FiveM, îl ai deja (e contul de pe forumul FiveM). Dacă nu, îl faci gratuit.
            <a className="btn link" href={FORUM} target="_blank" rel="noreferrer">Deschide forum.cfx.re</a>
          </li>
          <li>
            <b>Cheia de server (gratuită).</b> Pe portal: <i>Servers → Registration Keys → Generate Key</i>. Completezi Name, Tagline,
            Description și Language cu orice (serverul e doar al tău, nu apare nicăieri), apoi <i>Generate Key</i> și copiezi cheia (începe cu <code>cfxk_</code>).
            <a className="btn link" href={PORTAL} target="_blank" rel="noreferrer">Deschide portal.cfx.re</a>
          </li>
          <li><b>Instalarea.</b> Lipești cheia în „Probează în joc” și apeși <i>Instalează serverul de test</i>. Aplicația descarcă și configurează tot singură, în câteva minute.</li>
          <li><b>Pornirea.</b> <i>Pornește</i> deschide fereastra neagră a serverului (minimizată). Las-o deschisă și nu da click în ea.</li>
          <li><b>Proba live.</b> Bifezi <i>Probă live</i>, apoi <i>Intră în joc</i>. FiveM se deschide direct pe serverul tău, iar designul ți se pune singur pe ped.</li>
        </ol>
      </section>

      <section>
        <h3>În joc</h3>
        <ul className="g-keys">
          <li><kbd>F5</kbd><span>Meniul Studio: cameră 360°, arme, ped, poziții, lumină și vreme, locuri pentru poze.</span></li>
          <li><kbd>/cs</kbd><span>Pune designul din nou pe tine.</span></li>
          <li><kbd>/csoff</kbd><span>Scoate proba live (vezi pachetul trimis sau haina originală).</span></li>
          <li><kbd>M</kbd><span>vMenu: noclip, haine, vreme.</span></li>
        </ul>
        <p className="help">Ce schimbi în editor apare pe tine în 1–2 secunde. Pentru varianta finală, la calitate maximă, apasă <i>Trimite pachetul pe server</i> și scrie <code>/csoff</code> în joc.</p>
      </section>

      <section>
        <h3>Dacă ceva nu merge</h3>
        <dl className="g-faq">
          <dt>FiveM spune că nu merge „ca administrator”</dt>
          <dd>Deschide FiveM din Start, apasă <kbd>F8</kbd> și scrie <code>connect 127.0.0.1:30120</code>.</dd>
          <dt>În titlul ferestrei serverului scrie „Select”</dt>
          <dd>Ai dat click în ea și Windows a oprit-o: apasă <kbd>Esc</kbd> în fereastră.</dd>
          <dt>O haină dintr-un mod nu apare</dt>
          <dd>Mod-ul se pune singur pe server, dar FiveM îl descarcă doar la intrare: ieși din joc și intră din nou.</dd>
          <dt>Designul nu apare pe o haină</dt>
          <dd>Deschide <i>Ce vede jocul</i> (în „Probează în joc”) și trimite o poză cu el.</dd>
          <dt>Textura pare neclară</dt>
          <dd>În GTA: <i>Settings → Graphics → Texture Quality: Very High</i>.</dd>
          <dt>Pot folosi cheia altcuiva?</dt>
          <dd>Nu: fiecare își face cheia lui (o cheie merge pe un singur server pornit; maxim 3 chei pe cont). Nu da cheia ta altcuiva.</dd>
        </dl>
      </section>

      <p className="g-foot"><Icon name="info" size={13} /> Serverul de test e doar pe PC-ul tău: nu apare în lista FiveM și nu atinge serverele pe care joci.</p>
    </div>
  );
}

function ExportGuide() {
  return (
    <div className="guide">
      <section>
        <h3>Pachetul pentru un server adevărat</h3>
        <p className="help">
          <i>Pachet FiveM</i> face un folder gata de pus în <code>resources/</code> pe server; în <code>server.cfg</code> se adaugă <code>ensure numele_folderului</code>.
          Pe serverele cu mai mult de 10 locuri, hainele custom merg doar dacă proprietarul serverului are abonamentul Cfx.re Element Club Argentum.
        </p>
      </section>
      <section>
        <h3>Ce primești</h3>
        <ul className="g-keys">
          <li><kbd>stream/</kbd><span>Texturile noi (.ytd) peste varianta aleasă a hainelor din joc.</span></li>
          <li><kbd>fxmanifest</kbd><span>Resursa FiveM, gata de pornit cu <code>ensure</code>.</span></li>
          <li><kbd>Variante</kbd><span>Fiecare variantă (Capo, Soldat…) devine o textură a hainei: A, B, C.</span></li>
          <li><kbd>Mod-uri</kbd><span>Hainele din mod-uri vin cu pachetul lor întreg (cu fizica), într-un folder separat.</span></li>
        </ul>
      </section>
      <section>
        <h3>Înainte să-l pui pe server</h3>
        <p className="help">Încearcă-l întâi pe serverul de test (<i>În joc → Trimite pachetul pe server</i>). Verificarea de sus îți spune dacă lipsește ceva sau dacă texturile trec de limita FiveM.</p>
      </section>
    </div>
  );
}
