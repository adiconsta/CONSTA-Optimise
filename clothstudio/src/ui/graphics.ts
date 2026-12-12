// Grafică din pachetul gratuit „FREE graphic pack 2” (DesignFamilyMarket), pregătită ca forme recolorabile.
export const GRAPHICS = [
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
];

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
