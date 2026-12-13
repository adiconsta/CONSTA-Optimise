// Verificarea dinainte de export: ce ar ieși greșit în joc, spus pe înțeles.
import type { StudioDocument, Layer } from '../state/types';
import { variantsOf, pieceVariants } from '../state/store';

export interface CheckItem { level: 'ok' | 'info' | 'warn' | 'error'; text: string; fix?: 'repair' }

export function exportChecks(d: StudioDocument): CheckItem[] {
  const out: CheckItem[] = [];
  const pieces = [
    { name: d.pieceLabel || d.garment.name, id: d.garment.id, size: d.textureSize, vars: d.pieceVariants?.length ? variantsOf(d) : [{ name: '', layers: d.layers }] },
    ...(d.others ?? []).filter((p) => !p.hidden).map((p) => ({ name: p.label || p.garment.name, id: p.garment.id, size: p.textureSize, vars: p.variants?.length ? pieceVariants(p) : [{ name: '', layers: p.layers }] })),
  ];
  const all: Layer[] = pieces.flatMap((p) => p.vars.flatMap((v) => v.layers));

  const missing = all.filter((l) => (l.imageId && !d.images[l.imageId]) || (l.clipId && !d.images[l.clipId]) || (l.maskId && !d.images[l.maskId]));
  if (missing.length) out.push({ level: 'error', text: `${missing.length} ${missing.length === 1 ? 'strat are' : 'straturi au'} imaginea pierdută: ar ieși goale în joc.`, fix: 'repair' });

  const empty = pieces.filter((p) => p.vars.every((v) => !v.layers.some((l) => l.visible)));
  if (empty.length) out.push({ level: 'info', text: `Fără design (rămân originale): ${empty.map((p) => p.name).join(', ')}.` });

  const glb = pieces.filter((p) => !p.id.startsWith('gta:') && !p.id.startsWith('demo'));
  if (glb.length) out.push({ level: 'warn', text: `${glb.map((p) => p.name).join(', ')}: model importat (.glb), nu intră în pachetul FiveM; trebuie legat de ped în Blender + Sollumz.` });

  const hidden = all.filter((l) => !l.visible).length;
  if (hidden) out.push({ level: 'info', text: `${hidden} ${hidden === 1 ? 'strat ascuns nu intră' : 'straturi ascunse nu intră'} în export.` });

  // mărimea texturilor în joc (BC7: 1 octet / pixel + mipmap-uri)
  let bytes = 0;
  for (const p of pieces) {
    if (!p.id.startsWith('gta:')) continue;
    const used = p.vars.filter((v) => v.layers.some((l) => l.visible)).length;
    bytes += used * p.size * p.size * (4 / 3);
  }
  const mb = bytes / 1048576;
  if (mb > 16) out.push({ level: 'warn', text: `Texturile au ~${mb.toFixed(0)} MB: FiveM avertizează la resurse peste 16 MB („oversized assets”). Coboară rezoluția la 1024 la hainele mici (pantofi, mască).` });
  else if (bytes) out.push({ level: 'ok', text: `Texturi ~${mb.toFixed(1)} MB în BC7: în limitele FiveM.` });

  const tooMany = pieces.find((p) => p.vars.length > 26);
  if (tooMany) out.push({ level: 'warn', text: `${tooMany.name} are peste 26 de variante: doar primele 26 au literă de textură.` });

  const offTiny = all.filter((l) => l.visible && l.placement === 'sticker' && l.kind !== 'color' && l.sticker.size < 1.5).length;
  if (offTiny) out.push({ level: 'info', text: `${offTiny} ${offTiny === 1 ? 'sticker e' : 'stickere sunt'} sub 1,5 cm: în joc s-ar putea să nu se vadă.` });

  if (!out.some((x) => x.level === 'error' || x.level === 'warn')) out.unshift({ level: 'ok', text: 'Totul e în regulă pentru export.' });
  return out;
}
