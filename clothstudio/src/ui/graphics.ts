// Grafică din pachetul gratuit „FREE graphic pack 2” (DesignFamilyMarket), pregătită ca forme recolorabile.
export interface GraphicInfo { src: string; label: string; group: 'bse' | 'vesta' | 'nasturi' | 'sea' | 'mafia' | 'night' | 'crest' | 'beasts' | 'misc'; /** în culori (nu se recolorează) */ full?: boolean; /** se pune pe toată haina, repetat */ tile?: boolean }

export const GRAPHIC_GROUPS: { key: GraphicInfo['group']; label: string }[] = [
  { key: 'bse', label: 'BSE' },
  { key: 'vesta', label: 'Vestă tactică' },
  { key: 'nasturi', label: 'Nasturi' },
  { key: 'sea', label: 'Marea Neagră' },
  { key: 'mafia', label: 'Mafie' },
  { key: 'night', label: 'Cazino și noapte' },
  { key: 'crest', label: 'Blazon' },
  { key: 'beasts', label: 'Animale de blazon' },
  { key: 'misc', label: 'Diverse' },
];

// Embleme din game-icons.net (CC BY 3.0, autori Lorc, Delapouite și alții), transformate în forme recolorabile.
const GAME_ICONS: GraphicInfo[] = [{"src": "graphics/gi-nautilus-shell.png", "label": "Nautilus", "group": "sea"}, {"src": "graphics/gi-swirled-shell.png", "label": "Scoică", "group": "sea"}, {"src": "graphics/gi-sextant.png", "label": "Sextant", "group": "sea"}, {"src": "graphics/gi-telescope.png", "label": "Lunetă", "group": "sea"}, {"src": "graphics/gi-caravel.png", "label": "Caravelă", "group": "sea"}, {"src": "graphics/gi-fishing-hook.png", "label": "Cârlig", "group": "sea"}, {"src": "graphics/gi-rope-coil.png", "label": "Colac de frânghie", "group": "sea"}, {"src": "graphics/gi-barrel.png", "label": "Butoi", "group": "sea"}, {"src": "graphics/gi-seahorse.png", "label": "Căluț de mare", "group": "sea"}, {"src": "graphics/gi-anchor.png", "label": "Ancoră", "group": "sea"}, {"src": "graphics/gi-ship-wheel.png", "label": "Cârmă", "group": "sea"}, {"src": "graphics/gi-compass.png", "label": "Busolă", "group": "sea"}, {"src": "graphics/gi-lighthouse.png", "label": "Far", "group": "sea"}, {"src": "graphics/gi-waves.png", "label": "Valuri", "group": "sea"}, {"src": "graphics/gi-wave-crest.png", "label": "Creastă de val", "group": "sea"}, {"src": "graphics/gi-big-wave.png", "label": "Val mare", "group": "sea"}, {"src": "graphics/gi-kraken-tentacle.png", "label": "Tentacul de kraken", "group": "sea"}, {"src": "graphics/gi-octopus.png", "label": "Caracatiță", "group": "sea"}, {"src": "graphics/gi-sea-serpent.png", "label": "Șarpe de mare", "group": "sea"}, {"src": "graphics/gi-shark-jaws.png", "label": "Fălci de rechin", "group": "sea"}, {"src": "graphics/gi-dolphin.png", "label": "Delfin", "group": "sea"}, {"src": "graphics/gi-seagull.png", "label": "Pescăruș", "group": "sea"}, {"src": "graphics/gi-shooner-sailboat.png", "label": "Goeletă", "group": "sea"}, {"src": "graphics/gi-ship-bow.png", "label": "Proră", "group": "sea"}, {"src": "graphics/gi-battleship.png", "label": "Navă de război", "group": "sea"}, {"src": "graphics/gi-mermaid.png", "label": "Sirenă", "group": "sea"}, {"src": "graphics/gi-trident.png", "label": "Trident", "group": "sea"}, {"src": "graphics/gi-pirate-skull.png", "label": "Craniu de pirat", "group": "sea"}, {"src": "graphics/gi-fedora.png", "label": "Fedora", "group": "mafia"}, {"src": "graphics/gi-top-hat.png", "label": "Joben", "group": "mafia"}, {"src": "graphics/gi-cigar.png", "label": "Trabuc", "group": "mafia"}, {"src": "graphics/gi-revolver.png", "label": "Revolver", "group": "mafia"}, {"src": "graphics/gi-crossed-pistols.png", "label": "Pistoale încrucișate", "group": "mafia"}, {"src": "graphics/gi-pistol-gun.png", "label": "Pistol", "group": "mafia"}, {"src": "graphics/gi-brass-knuckles.png", "label": "Box", "group": "mafia"}, {"src": "graphics/gi-money-stack.png", "label": "Teanc de bani", "group": "mafia"}, {"src": "graphics/gi-coins.png", "label": "Monede", "group": "mafia"}, {"src": "graphics/gi-briefcase.png", "label": "Servietă", "group": "mafia"}, {"src": "graphics/gi-card-ace-spades.png", "label": "As de pică", "group": "mafia"}, {"src": "graphics/gi-card-king-spades.png", "label": "Rege de pică", "group": "mafia"}, {"src": "graphics/gi-dice-six-faces-six.png", "label": "Zar", "group": "mafia"}, {"src": "graphics/gi-dagger-rose.png", "label": "Pumnal cu trandafir", "group": "mafia"}, {"src": "graphics/gi-cloak-dagger.png", "label": "Pelerină și pumnal", "group": "mafia"}, {"src": "graphics/gi-crossed-swords.png", "label": "Săbii încrucișate", "group": "mafia"}, {"src": "graphics/gi-gun-rose.png", "label": "Pistol cu trandafir", "group": "mafia"}, {"src": "graphics/gi-wine-glass.png", "label": "Pahar de vin", "group": "mafia"}, {"src": "graphics/gi-diamond-ring.png", "label": "Inel cu diamant", "group": "mafia"}, {"src": "graphics/gi-handcuffs.png", "label": "Cătușe", "group": "mafia"}, {"src": "graphics/gi-black-hand-shield.png", "label": "Mâna Neagră", "group": "mafia"}, {"src": "graphics/gi-poker-hand.png", "label": "Mână de poker", "group": "night"}, {"src": "graphics/gi-slot-machine.png", "label": "Păcănea", "group": "night"}, {"src": "graphics/gi-card-ace-hearts.png", "label": "As de inimă", "group": "night"}, {"src": "graphics/gi-card-queen-hearts.png", "label": "Damă de inimă", "group": "night"}, {"src": "graphics/gi-card-jack-spades.png", "label": "Valet de pică", "group": "night"}, {"src": "graphics/gi-dice-six-faces-one.png", "label": "Zar (1)", "group": "night"}, {"src": "graphics/gi-brandy-bottle.png", "label": "Coniac", "group": "night"}, {"src": "graphics/gi-wine-bottle.png", "label": "Sticlă de vin", "group": "night"}, {"src": "graphics/gi-cigarette.png", "label": "Țigară", "group": "night"}, {"src": "graphics/gi-key.png", "label": "Cheie", "group": "night"}, {"src": "graphics/gi-hourglass.png", "label": "Clepsidră", "group": "night"}, {"src": "graphics/gi-diamond-trophy.png", "label": "Trofeu cu diamant", "group": "night"}, {"src": "graphics/gi-gems.png", "label": "Pietre prețioase", "group": "night"}, {"src": "graphics/gi-ribbon-medal.png", "label": "Medalie", "group": "night"}, {"src": "graphics/gi-star-medal.png", "label": "Medalie cu stea", "group": "night"}, {"src": "graphics/gi-bowie-knife.png", "label": "Cuțit", "group": "night"}, {"src": "graphics/gi-butterfly-knife.png", "label": "Briceag fluture", "group": "night"}, {"src": "graphics/gi-razor.png", "label": "Brici", "group": "night"}, {"src": "graphics/gi-barbed-wire.png", "label": "Sârmă ghimpată", "group": "night"}, {"src": "graphics/gi-skull-crossed-bones.png", "label": "Craniu și oase", "group": "night"}, {"src": "graphics/gi-bull.png", "label": "Taur", "group": "beasts"}, {"src": "graphics/gi-charging-bull.png", "label": "Taur la atac", "group": "beasts"}, {"src": "graphics/gi-tiger-head.png", "label": "Cap de tigru", "group": "beasts"}, {"src": "graphics/gi-bear-head.png", "label": "Cap de urs", "group": "beasts"}, {"src": "graphics/gi-dragon-head.png", "label": "Cap de dragon", "group": "beasts"}, {"src": "graphics/gi-sea-dragon.png", "label": "Dragon de mare", "group": "beasts"}, {"src": "graphics/gi-griffin-symbol.png", "label": "Grifon", "group": "beasts"}, {"src": "graphics/gi-scorpion.png", "label": "Scorpion", "group": "beasts"}, {"src": "graphics/gi-horse-head.png", "label": "Cap de cal", "group": "beasts"}, {"src": "graphics/gi-fleur-de-lys.png", "label": "Floare de crin", "group": "beasts"}, {"src": "graphics/gi-throne-king.png", "label": "Tron", "group": "beasts"}, {"src": "graphics/gi-winged-scepter.png", "label": "Sceptru înaripat", "group": "beasts"}, {"src": "graphics/gi-angel-wings.png", "label": "Aripi", "group": "beasts"}, {"src": "graphics/gi-lion.png", "label": "Leu", "group": "crest"}, {"src": "graphics/gi-wolf-head.png", "label": "Cap de lup", "group": "crest"}, {"src": "graphics/gi-wolf-howl.png", "label": "Lup urlând", "group": "crest"}, {"src": "graphics/gi-eagle-emblem.png", "label": "Vultur heraldic", "group": "crest"}, {"src": "graphics/gi-eagle-head.png", "label": "Cap de vultur", "group": "crest"}, {"src": "graphics/gi-raven.png", "label": "Corb", "group": "crest"}, {"src": "graphics/gi-snake.png", "label": "Șarpe", "group": "crest"}, {"src": "graphics/gi-crown.png", "label": "Coroană", "group": "crest"}, {"src": "graphics/gi-imperial-crown.png", "label": "Coroană imperială", "group": "crest"}, {"src": "graphics/gi-crowned-skull.png", "label": "Craniu încoronat", "group": "crest"}, {"src": "graphics/gi-laurel-crown.png", "label": "Cunună de lauri", "group": "crest"}, {"src": "graphics/gi-laurels.png", "label": "Lauri", "group": "crest"}, {"src": "graphics/gi-rose.png", "label": "Trandafir", "group": "crest"}, {"src": "graphics/gi-knight-banner.png", "label": "Stindard", "group": "crest"}, {"src": "graphics/gi-scroll-unfurled.png", "label": "Pergament", "group": "crest"}, {"src": "graphics/gi-crossed-chains.png", "label": "Lanțuri", "group": "crest"}, {"src": "graphics/gi-castle.png", "label": "Castel", "group": "crest"}, {"src": "graphics/gi-checked-shield.png", "label": "Scut", "group": "crest"}];

const DFM: GraphicInfo[] = ([
  { src: 'graphics/dfm-05.png', label: 'Panteră' },
  { src: 'graphics/dfm-09.png', label: 'Șarpe' },
  { src: 'graphics/dfm-08.png', label: 'Dinozaur' },
  { src: 'graphics/dfm-14.png', label: 'Fulger' },
  { src: 'graphics/dfm-02.png', label: 'Explozie' },
  { src: 'graphics/dfm-10.png', label: 'Stea' },
  { src: 'graphics/dfm-01.png', label: 'Glob' },
  { src: 'graphics/dfm-03.png', label: 'Semitonuri' },
  { src: 'graphics/dfm-11.png', label: 'Lanț' },
  { src: 'graphics/dfm-12.png', label: 'Săgeată puncte' },
  { src: 'graphics/dfm-13.png', label: 'Săgeată pixel' },
] as { src: string; label: string }[]).map((g) => ({ ...g, group: 'misc' as const }));

// designurile Black Sea Elite (făcute de Adi)
const BSE: GraphicInfo[] = [
  ['bse-lei-busola', 'Lei și busolă'], ['bse-craniu-capitan', 'Craniu căpitan'], ['bse-kraken', 'Kraken'], ['bse-lup-dacic', 'Lup dacic'],
  ['bse-craniu-marinar', 'Craniu marinar'], ['bse-monograma', 'Monogramă cu coroană'], ['bse-gotic', 'BSE gotic'], ['bse-coroana-guler', 'Coroană guler'],
  ['bse-sarpe-trident', 'Șarpe și trident'], ['bse-corabie-furtuna', 'Corabie în furtună'], ['bse-craniu-trabuc', 'Craniu cu trabuc'],
  ['bse-masca-craniu', 'Falcă de craniu (mască)'], ['bse-bandana', 'Bandana BSE'], ['bse-gotic-2', 'BSE gotic (mare)'],
  ['bse-citat-puterea', 'Puterea nu se vede, se simte'], ['bse-name-tape', 'Name tape vestă'],
  ['bse-masca-baroc', 'Mască baroc cu lei'], ['bse-bandana-lei', 'Bandana lei (pe negru)'], ['bse-ornament-lei', 'Ornament lei și valuri'],
  ['bse-rocker-umar', 'Rocker umăr'], ['bse-banner-revolvere', 'Banner cu revolvere'], ['bse-lant-trandafiri', 'Lanț cu trandafiri (mânecă)'], ['bse-valuri-vertical', 'Valuri BSE (mânecă)'],
].map(([n, label]) => ({ src: `graphics/${n}.webp`, label, group: 'bse' as const, full: true }));
BSE.push({ src: 'graphics/bse-model-monograma.webp', label: 'Model monogramă (toată haina)', group: 'bse', full: true, tile: true });
BSE.push({ src: 'graphics/bse-model-valuri.webp', label: 'Model valuri și ancore', group: 'bse', full: true, tile: true });
BSE.push({ src: 'graphics/bse-model-baroc.webp', label: 'Model baroc BSE', group: 'bse', full: true, tile: true });
BSE.push({ src: 'graphics/bse-model-valuri-noapte.webp', label: 'Valuri de noapte', group: 'bse', full: true, tile: true });
BSE.push({ src: 'graphics/bse-model-damasc-coroane.webp', label: 'Damasc cu coroane', group: 'bse', full: true, tile: true });
BSE.push({ src: 'graphics/bse-model-camo.webp', label: 'Camuflaj marin', group: 'bse', full: true, tile: true });
// ornamente lungi (benzi) și tapiserii baroce
for (const [n, label] of [['bse-ornament-busola', 'Ornament cu busolă'], ['bse-ornament-argint', 'Ornament argintiu cu dragoni'], ['bse-ornament-soare', 'Ornament cu soare și trident'],
  ['bse-tapiserie-soare', 'Tapiserie soare și grifoni'], ['bse-tapiserie-luna', 'Tapiserie lună și craniu'], ['bse-tapiserie-hipocampi', 'Tapiserie hipocampi']]) {
  BSE.push({ src: `graphics/${n}.webp`, label, group: 'bse', full: true });
}
// vesta tactică: petece (steag, etichete, PVC, blazon) și materiale pe toată vesta
for (const [n, label] of [['vesta-steag-ro', 'Steag România (brodat)'], ['vesta-steag-ancora', 'Steag cu ancoră'], ['vesta-eticheta-bse', 'Etichetă BSE (coyote)'],
  ['vesta-pvc-craniu', 'Petec PVC craniu căpitan'], ['vesta-indicativ', 'Indicativ BSE-01'], ['vesta-blazon-spate', 'Blazon de spate (lei)'], ['vesta-banda-spate', 'Bandă spate BSE (reflectorizant)']]) {
  BSE.push({ src: `graphics/${n}.webp`, label, group: 'vesta', full: true });
}
for (const [n, label] of [['vesta-model-camo', 'Camuflaj Marea Neagră'], ['vesta-model-cordura', 'Cordura neagră'], ['vesta-model-molle', 'Chingi MOLLE']]) {
  BSE.push({ src: `graphics/${n}.webp`, label, group: 'vesta', full: true, tile: true });
}
// nasturi aurii (decupați unul câte unul)
for (let i = 1; i <= 30; i++) BSE.push({ src: `graphics/nasture-${String(i).padStart(2, '0')}.webp`, label: `Nasture ${i}`, group: 'nasturi', full: true });
// gravuri care se repetă pe toată haina, recolorabile (aur, alb, argint…)
for (const [n, label] of [['ancore', 'Gravură ancore și valuri'], ['kraken', 'Gravură kraken și corăbii'], ['serpi', 'Gravură șerpi de mare'],
  ['lei', 'Gravură lei și coroane'], ['lei-aur', 'Gravură lei (fină)'], ['harta', 'Gravură hartă veche'],
  ['soare-luna', 'Gravură soare, lună și zodii'], ['kraken-aur', 'Gravură caracatițe și corăbii'], ['dragoni', 'Gravură dragoni de mare'],
  ['ancore-aur', 'Gravură ancore groase'], ['dungi-ancore', 'Dungi cu ancore și lanțuri']])
  BSE.push({ src: `graphics/bse-gravura-${n}.webp`, label, group: 'bse', tile: true });
BSE.push({ src: 'graphics/bse-model-ancore.webp', label: 'Model ancore și valuri (toată haina)', group: 'bse', tile: true });

export const GRAPHICS: GraphicInfo[] = [...BSE, ...GAME_ICONS, ...DFM];

/** Forma colorată, ca PNG (dataURL). */
export async function tintGraphic(src: string, color: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
