"""Genereaza core/fonts.h: Inter (SIL OFL) + iconitele Lucide (ISC), doar caracterele folosite.
Utilizare: make_fonts.py <Inter-Medium.ttf> <InterDisplay-Bold.ttf> <lucide.ttf> <lucide codepoints.json> <iesire.h>"""
import sys, json, io
from fontTools import subset
from fontTools.ttLib import TTFont
med, bold, luc, cps, out = sys.argv[1:]
TEXT = list(range(0x20, 0x7F)) + list(range(0xA0, 0x180)) + [0x218, 0x219, 0x21A, 0x21B, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x2192, 0x2212, 0x203A]
ICONS = dict(LOOKS='palette', IMAGE='sliders-horizontal', EFFECTS='cloud-lightning', SETTINGS='settings', POWER='power', CLOUD='cloud', RAIN='cloud-rain',
  SMOKE='cloud-fog', BOLT='zap', BLOOD='droplet', RESET='rotate-ccw', COPY='copy', PASTE='clipboard-paste', SAVE='save', CHECK='check', COMPARE='columns-2',
  SHIELD='shield-check', KEY='keyboard', CLOSE='x', WARN='triangle-alert', TRASH='trash-2', BOOK='bookmark', LEFT='chevron-left', RIGHT='chevron-right', EYE='eye', GLOBE='globe', SEARCH='search',
  HOME='house', WORLD='cloud-sun', LIGHT='lightbulb', CROSS='crosshair', CAMERA='camera', GAUGE='gauge', MOON='moon', SUN='sun', RAYS='sun-dim', PUDDLE='waves',
  HEAT='thermometer-sun', HALO='circle-dot', GLOW='sparkles', STAR='star', LOCK='lock', PLAY='play', FOLDER='folder-open', WIND='wind', LAYERS='layers', MONITOR='monitor', TIMER='timer')
cp = json.load(open(cps))
def sub(path, uni):
    f = TTFont(path)
    for t in ('GSUB', 'GPOS'):  # imgui nu le foloseste, iar Lucide are un GSUB pe care fontTools nu-l citeste
        if t in f: del f[t]
    o = subset.Options(); o.layout_features = ['kern']; o.hinting = False; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=uni); s.subset(f); b = io.BytesIO(); f.save(b); return b.getvalue()
HEAD = '// Generat de tools/make_fonts.py. Inter: SIL OFL 1.1 (rsms/inter). Lucide: licenta ISC.\n#pragma once\n'
with open(out.replace('fonts.h', 'fonts_icons.h'), 'w', encoding='utf-8', newline='\n') as h:
    h.write(HEAD)
    for k, n in ICONS.items():
        c = cp[n]; h.write(f'#define ICON_{k} "' + ''.join('\\x%02x' % b for b in chr(c).encode()) + '"\n')
with open(out, 'w', encoding='utf-8', newline='\n') as h:
    h.write(HEAD + '#include "fonts_icons.h"\n')
    for name, data in (('font_text', sub(med, TEXT)), ('font_title', sub(bold, TEXT)), ('font_icons', sub(luc, [cp[n] for n in ICONS.values()]))):
        h.write(f'static const unsigned int {name}_size = {len(data)};\nstatic const unsigned char {name}[{len(data)}] = {{\n')
        for i in range(0, len(data), 32): h.write(','.join(map(str, data[i:i+32])) + ',\n')
        h.write('};\n'); print(name, len(data))
