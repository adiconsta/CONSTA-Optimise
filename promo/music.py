"""Original soundtrack for the CONSTA Optimise promo (generated in code, no samples, no copyright).
120 BPM, A minor, Am-F-C-G. Sections (seconds):
 0-4 intro | 4-8 hook | 8-14 dashboard | 14-20 fps | 20-26 fivem | 26-32 live | 32-38 safe | 38-44 montage | 44-50 outro
"""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 44100
BPM = 120
BEAT = 60 / BPM
DUR = 50.0
N = int(SR * DUR)
rng = np.random.default_rng(7)

def t_(d): return np.arange(int(SR * d)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], "band", fs=SR, output="sos"), x)
def add(bus, sig, at):
    i = int(at * SR)
    if i >= len(bus): return
    j = min(len(bus), i + len(sig))
    bus[i:j] += sig[: j - i]
def midi(n): return 440 * 2 ** ((n - 69) / 12)

drums = np.zeros(N); bass = np.zeros(N); pad = np.zeros(N); arp = np.zeros(N); fx = np.zeros(N); verb_send = np.zeros(N)

# ---------- sounds ----------
def kick(power=1.0):
    t = t_(0.45)
    f = 45 + 110 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 7.5)
    click = hp(rng.standard_normal(len(t)), 2000) * np.exp(-t * 300) * 0.25
    return np.tanh((s + click) * 1.6 * power) * 0.9

def clap():
    t = t_(0.35)
    n = bp(rng.standard_normal(len(t)), 900, 5000)
    env = np.zeros(len(t))
    for k, d in enumerate([0, 0.011, 0.022]):
        i = int(d * SR); env[i:] += np.exp(-(t[: len(t) - i]) * (60 if k < 2 else 16))
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.4
    return (n * env * 0.55 + body) * 0.8

def hat(open_=False):
    t = t_(0.25 if open_ else 0.05)
    n = hp(rng.standard_normal(len(t)), 7000, 4)
    return n * np.exp(-t * (14 if open_ else 90)) * (0.22 if open_ else 0.18)

def impact():
    t = t_(2.5)
    f = 30 + 60 * np.exp(-t * 6)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.8)
    n = lp(rng.standard_normal(len(t)), 1800) * np.exp(-t * 2.5) * 0.5
    return np.tanh((boom + n) * 1.8) * 0.9

def riser(d):
    t = t_(d)
    n = rng.standard_normal(len(t))
    out = np.zeros(len(t)); seg = 2048
    for i in range(0, len(t), seg):
        k = i / len(t); c = 300 + 7000 * k ** 2
        out[i:i + seg] = bp(n[i:i + seg], c, min(c * 1.8, 18000), 1)
    tone = np.sin(2 * np.pi * np.cumsum(200 + 900 * (t / d) ** 2) / SR) * 0.15
    return (out * 0.5 + tone) * (t / d) ** 2.2

def whoosh(d=0.6):
    t = t_(d)
    n = rng.standard_normal(len(t)); out = np.zeros(len(t)); seg = 1024
    for i in range(0, len(t), seg):
        k = i / len(t); c = 500 + 5000 * np.sin(np.pi * k)
        out[i:i + seg] = bp(n[i:i + seg], c, c * 1.6, 1)
    return out * np.sin(np.pi * t / d) ** 2 * 0.35

def saw(f, d, voices=5, det=0.12):
    t = t_(d); s = np.zeros(len(t))
    for v in range(voices):
        fv = f * 2 ** ((v - (voices - 1) / 2) * det / 12)
        ph = rng.random()
        s += 2 * ((t * fv + ph) % 1) - 1
    return s / voices

def pluck(f, d=0.22):
    t = t_(d)
    s = 2 * ((t * f) % 1) - 1 + 0.5 * np.sign(np.sin(2 * np.pi * f * 2 * t))
    return lp(s, 4500) * np.exp(-t * 16) * 0.22

# ---------- harmony ----------
# bar = 2 s ; chord per bar
CHORDS = [  # root midi, chord tones (midi)
    (45, [57, 60, 64, 69]),   # Am
    (41, [57, 60, 65, 69]),   # F
    (48, [55, 60, 64, 67]),   # C
    (43, [55, 59, 62, 67]),   # G
]
BAR = 4 * BEAT
nbars = int(DUR / BAR)

def sect(t):
    for name, a, b in [("intro", 0, 4), ("hook", 4, 8), ("dash", 8, 14), ("fps", 14, 20), ("fivem", 20, 26),
                       ("live", 26, 32), ("safe", 32, 38), ("mont", 38, 44), ("outro", 44, 50)]:
        if a <= t < b: return name
    return "outro"

kicks = []
for b in range(nbars):
    t0 = b * BAR
    root, tones = CHORDS[b % 4]
    s = sect(t0 + 0.01)
    # pad (everything except hook stabs)
    if s != "hook":
        lvl = {"intro": 0.5, "safe": 0.75, "outro": 0.7}.get(s, 0.42)
        chord = sum(saw(midi(n), BAR + 0.3) for n in tones) / len(tones)
        tt = t_(BAR + 0.3)
        env = np.minimum(1, tt / (0.6 if s in ("intro", "outro") else 0.08)) * np.clip((BAR + 0.3 - tt) / 0.3, 0, 1)
        cut = 900 if s == "intro" else 1800 if s in ("safe", "outro") else 2600
        sig = lp(chord, cut, 2) * env * lvl
        add(pad, sig, t0); add(verb_send, sig * 0.5, t0)
    # drums
    for beat in range(4):
        tb = t0 + beat * BEAT
        if s == "hook":
            if beat in (0, 2) or (b % 2 == 1 and beat == 3):
                add(drums, kick(1.1), tb); kicks.append(tb)
                st = sum(saw(midi(n), 0.35, 3) for n in tones) / 4
                add(pad, lp(st, 3000) * np.exp(-t_(0.35) * 9) * 0.9, tb); add(verb_send, lp(st, 3000) * np.exp(-t_(0.35) * 9) * 0.5, tb)
            continue
        if s in ("dash", "fps", "fivem", "live", "mont"):
            add(drums, kick(), tb); kicks.append(tb)
            if beat in (1, 3): add(drums, clap(), tb); add(verb_send, clap() * 0.35, tb)
            add(drums, hat(True), tb + BEAT / 2)
            add(drums, hat(), tb)
            if s == "mont" or (s == "live" and beat == 3):
                add(drums, hat() * 0.8, tb + BEAT / 4); add(drums, hat() * 0.7, tb + 3 * BEAT / 4)
        elif s == "safe":
            if beat == 0: add(drums, kick(0.7), tb); kicks.append(tb)
            if b % 2 == 1 and beat == 2: add(drums, clap() * 0.6, tb); add(verb_send, clap() * 0.5, tb)
            add(drums, hat() * 0.5, tb + BEAT / 2)
    # bass (808-ish sub, sidechained by kick spacing)
    if s in ("dash", "fps", "fivem", "live", "mont", "safe"):
        pattern = [0, 0.75, 1.5, 2, 2.75, 3.5] if s != "safe" else [0, 2]
        for p in pattern:
            d = 0.42 if s != "safe" else 1.8
            tt = t_(d)
            f = midi(root - 12 if root > 44 else root)
            sig = np.sin(2 * np.pi * f * tt + 0.6 * np.sin(2 * np.pi * f * 2 * tt))
            sig = np.tanh(sig * 1.4) * np.minimum(1, tt / 0.01) * np.exp(-tt * (3 if s != "safe" else 1.2)) * 0.5
            add(bass, sig, t0 + p * BEAT)
    # arp
    if s in ("fps", "fivem", "live", "mont", "safe", "outro"):
        seq = tones + [tones[2] + 12, tones[1] + 12, tones[3], tones[1]]
        for k in range(16):
            tk = t0 + k * BEAT / 4
            if s == "outro" and tk > 48: break
            lvl = 0.6 if s in ("safe", "outro") else 1.0
            n = seq[k % len(seq)] + 12
            sig = pluck(midi(n)) * lvl
            add(arp, sig, tk); add(verb_send, sig * 0.6, tk)

# ---------- fx ----------
add(fx, riser(3.6), 0.4)
add(fx, impact(), 4.0)
for tt in (8, 14, 20, 26, 32):
    add(fx, whoosh(0.7), tt - 0.45)
add(fx, riser(2.0) * 0.9, 36.0)
add(fx, impact() * 0.9, 38.0)
add(fx, riser(1.9) * 0.8, 42.1)
add(fx, impact(), 44.0)
add(verb_send, fx * 0.4, 0)

# sidechain pad/arp to kicks
duck = np.ones(N)
for k in kicks:
    i = int(k * SR); L = int(0.28 * SR)
    seg = 1 - 0.65 * np.exp(-np.arange(L) / SR * 14)
    j = min(N, i + L); duck[i:j] = np.minimum(duck[i:j], seg[: j - i])
pad *= duck; arp *= duck ** 0.6; bass *= duck ** 0.3

# reverb
ir_t = t_(2.2)
ir = rng.standard_normal(len(ir_t)) * np.exp(-ir_t * 3.2)
ir = lp(ir, 6000); ir /= np.sqrt((ir ** 2).sum())
verb = fftconvolve(hp(verb_send, 250), ir)[:N] * 0.55

mix = drums * 0.9 + bass * 0.85 + pad * 0.55 + arp * 0.5 + fx * 0.8 + verb
mix = hp(mix, 28)
# fade
fade = np.ones(N); fs = int(2.5 * SR); fade[-fs:] = np.linspace(1, 0, fs) ** 1.5
mix *= fade
mix = np.tanh(mix * 1.3)
mix /= np.abs(mix).max() / 0.89
st = np.stack([mix, np.roll(mix, int(0.004 * SR)) * 0.98 + verb * 0.1], axis=1)
st /= np.abs(st).max() / 0.89
wavfile.write("/tmp/promo/music.wav", SR, (st * 32767).astype(np.int16))
print("ok", DUR, "s")
