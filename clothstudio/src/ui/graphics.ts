// Grafică din pachetul gratuit „FREE graphic pack 2” (DesignFamilyMarket), pregătită ca forme recolorabile.
export interface GraphicInfo { src: string; label: string; group: 'sea' | 'mafia' | 'crest' | 'misc' }

export const GRAPHIC_GROUPS: { key: GraphicInfo['group']; label: string }[] = [
  { key: 'sea', label: 'Marea Neagră' },
  { key: 'mafia', label: 'Mafie' },
  { key: 'crest', label: 'Blazon' },
  { key: 'misc', label: 'Diverse' },
];

// Embleme din game-icons.net (CC BY 3.0, autori Lorc, Delapouite și alții), transformate în forme recolorabile.
const GAME_ICONS: GraphicInfo[] = [{"src": "graphics/gi-anchor.png","label": "Ancoră","group": "sea"},{"src": "graphics/gi-ship-wheel.png","label": "Cârmă","group": "sea"},{"src": "graphics/gi-compass.png","label": "Busolă","group": "sea"},{"src": "graphics/gi-lighthouse.png","label": "Far","group": "sea"},{"src": "graphics/gi-waves.png","label": "Valuri","group": "sea"},{"src": "graphics/gi-wave-crest.png","label": "Creastă de val","group": "sea"},{"src": "graphics/gi-big-wave.png","label": "Val mare","group": "sea"},{"src": "graphics/gi-kraken-tentacle.png","label": "Tentacul de kraken","group": "sea"},{"src": "graphics/gi-octopus.png","label": "Caracatiță","group": "sea"},{"src": "graphics/gi-sea-serpent.png","label": "Șarpe de mare","group": "sea"},{"src": "graphics/gi-shark-jaws.png","label": "Fălci de rechin","group": "sea"},{"src": "graphics/gi-dolphin.png","label": "Delfin","group": "sea"},{"src": "graphics/gi-seagull.png","label": "Pescăruș","group": "sea"},{"src": "graphics/gi-shooner-sailboat.png","label": "Goeletă","group": "sea"},{"src": "graphics/gi-ship-bow.png","label": "Proră","group": "sea"},{"src": "graphics/gi-battleship.png","label": "Navă de război","group": "sea"},{"src": "graphics/gi-mermaid.png","label": "Sirenă","group": "sea"},{"src": "graphics/gi-trident.png","label": "Trident","group": "sea"},{"src": "graphics/gi-pirate-skull.png","label": "Craniu de pirat","group": "sea"},{"src": "graphics/gi-fedora.png","label": "Fedora","group": "mafia"},{"src": "graphics/gi-top-hat.png","label": "Joben","group": "mafia"},{"src": "graphics/gi-cigar.png","label": "Trabuc","group": "mafia"},{"src": "graphics/gi-revolver.png","label": "Revolver","group": "mafia"},{"src": "graphics/gi-crossed-pistols.png","label": "Pistoale încrucișate","group": "mafia"},{"src": "graphics/gi-pistol-gun.png","label": "Pistol","group": "mafia"},{"src": "graphics/gi-brass-knuckles.png","label": "Box","group": "mafia"},{"src": "graphics/gi-money-stack.png","label": "Teanc de bani","group": "mafia"},{"src": "graphics/gi-coins.png","label": "Monede","group": "mafia"},{"src": "graphics/gi-briefcase.png","label": "Servietă","group": "mafia"},{"src": "graphics/gi-card-ace-spades.png","label": "As de pică","group": "mafia"},{"src": "graphics/gi-card-king-spades.png","label": "Rege de pică","group": "mafia"},{"src": "graphics/gi-dice-six-faces-six.png","label": "Zar","group": "mafia"},{"src": "graphics/gi-dagger-rose.png","label": "Pumnal cu trandafir","group": "mafia"},{"src": "graphics/gi-cloak-dagger.png","label": "Pelerină și pumnal","group": "mafia"},{"src": "graphics/gi-crossed-swords.png","label": "Săbii încrucișate","group": "mafia"},{"src": "graphics/gi-gun-rose.png","label": "Pistol cu trandafir","group": "mafia"},{"src": "graphics/gi-wine-glass.png","label": "Pahar de vin","group": "mafia"},{"src": "graphics/gi-diamond-ring.png","label": "Inel cu diamant","group": "mafia"},{"src": "graphics/gi-handcuffs.png","label": "Cătușe","group": "mafia"},{"src": "graphics/gi-black-hand-shield.png","label": "Mâna Neagră","group": "mafia"},{"src": "graphics/gi-lion.png","label": "Leu","group": "crest"},{"src": "graphics/gi-wolf-head.png","label": "Cap de lup","group": "crest"},{"src": "graphics/gi-wolf-howl.png","label": "Lup urlând","group": "crest"},{"src": "graphics/gi-eagle-emblem.png","label": "Vultur heraldic","group": "crest"},{"src": "graphics/gi-eagle-head.png","label": "Cap de vultur","group": "crest"},{"src": "graphics/gi-raven.png","label": "Corb","group": "crest"},{"src": "graphics/gi-snake.png","label": "Șarpe","group": "crest"},{"src": "graphics/gi-crown.png","label": "Coroană","group": "crest"},{"src": "graphics/gi-imperial-crown.png","label": "Coroană imperială","group": "crest"},{"src": "graphics/gi-crowned-skull.png","label": "Craniu încoronat","group": "crest"},{"src": "graphics/gi-laurel-crown.png","label": "Cunună de lauri","group": "crest"},{"src": "graphics/gi-laurels.png","label": "Lauri","group": "crest"},{"src": "graphics/gi-rose.png","label": "Trandafir","group": "crest"},{"src": "graphics/gi-knight-banner.png","label": "Stindard","group": "crest"},{"src": "graphics/gi-scroll-unfurled.png","label": "Pergament","group": "crest"},{"src": "graphics/gi-crossed-chains.png","label": "Lanțuri","group": "crest"},{"src": "graphics/gi-castle.png","label": "Castel","group": "crest"},{"src": "graphics/gi-checked-shield.png","label": "Scut","group": "crest"}];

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

export const GRAPHICS: GraphicInfo[] = [...GAME_ICONS, ...DFM];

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
