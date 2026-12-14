// Compozitorul: construiește textura finală a hainei din straturi, pe GPU.
//
// Ideea: o dată pe haină „coacem” în spațiul UV două hărți — poziția 3D și normala fiecărui texel.
// Apoi fiecare strat e un pas de shader care, pentru fiecare texel, știe unde se află pe haină.
// Așa un sticker sau o proiecție „din toate părțile” trece corect peste cusăturile UV.
import * as THREE from 'three';
import { maskTexture, clipTexture } from './mask';
import type { Garment } from './garment';
import type { Layer, StudioDocument } from '../state/types';
import { SourceCache, type SourceTex } from './sources';

const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BAKE_VERT = /* glsl */ `
attribute float island;
varying vec3 vP;
varying vec3 vN;
varying float vI;
void main() {
  vP = position;
  vN = normal;
  vI = island;
  gl_Position = vec4(uv.x * 2.0 - 1.0, uv.y * 2.0 - 1.0, 0.0, 1.0);
}`;

// alfa = 1 + numărul insulei UV (panoul); > 0.5 înseamnă texel acoperit
const BAKE_POS_FRAG = /* glsl */ `
varying vec3 vP;
varying float vI;
void main() { gl_FragColor = vec4(vP, 1.0 + vI); }`;

const BAKE_NRM_FRAG = /* glsl */ `
uniform float uPart;
varying vec3 vN;
void main() { gl_FragColor = vec4(normalize(vN), uPart); }`;

// umple texelii goi de lângă marginile insulelor UV (altfel apar linii la cusături)
const DILATE_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform sampler2D uCov;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  if (texture2D(uCov, vUv).a > 0.5) { gl_FragColor = texture2D(uSrc, vUv); return; }
  for (int i = 0; i < 8; i++) {
    vec2 o = i == 0 ? vec2(1,0) : i == 1 ? vec2(-1,0) : i == 2 ? vec2(0,1) : i == 3 ? vec2(0,-1)
           : i == 4 ? vec2(1,1) : i == 5 ? vec2(-1,-1) : i == 6 ? vec2(1,-1) : vec2(-1,1);
    vec2 q = vUv + o * uTexel;
    if (texture2D(uCov, q).a > 0.5) { vec4 v = texture2D(uSrc, q); gl_FragColor = vec4(v.rgb, floor(v.a + 0.1) + 0.4); return; }
  }
  gl_FragColor = texture2D(uSrc, vUv);
}`;

const COPY_FRAG = /* glsl */ `
uniform sampler2D uSrc;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(uSrc, vUv).rgb, 1.0); }`;

/**
 * Relieful 3D: din înălțimea adunată de straturi (în alfa, 1 - înălțime) facem o hartă de normale,
 * combinată cu relieful original al hainei. Pe ea, lumina din 3D „vede” broderia ieșită din material.
 */
const RELIEF_FRAG = /* glsl */ `
uniform sampler2D uH; uniform sampler2D uOrig; uniform sampler2D uPos;
uniform float uUseOrig; uniform float uOrigW; uniform float uK; uniform vec2 uTexel;
varying vec2 vUv;
float H(vec2 q) { return 1.0 - texture2D(uH, q).a; }
void main() {
  vec2 r1 = uTexel * 1.5, r2 = uTexel * 4.0;
  float dx = (H(vUv + vec2(r1.x, 0.0)) - H(vUv - vec2(r1.x, 0.0))) * 0.6 + (H(vUv + vec2(r2.x, 0.0)) - H(vUv - vec2(r2.x, 0.0))) * 0.4;
  float dy = (H(vUv + vec2(0.0, r1.y)) - H(vUv - vec2(0.0, r1.y))) * 0.6 + (H(vUv + vec2(0.0, r2.y)) - H(vUv - vec2(0.0, r2.y))) * 0.4;
  vec3 n = normalize(vec3(-dx * uK, -dy * uK, 1.0));
  if (uUseOrig > 0.5) {
    vec3 o = texture2D(uOrig, vUv).xyz * 2.0 - 1.0;
    o.xy *= uOrigW;
    o = normalize(vec3(o.xy, max(o.z, 0.05)));
    n = normalize(vec3(n.xy + o.xy, n.z * o.z));
  }
  gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
}`;

const LUM_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform sampler2D uPos;
varying vec2 vUv;
void main() {
  float cov = texture2D(uPos, vUv).a > 0.5 ? 1.0 : 0.0;
  float l = dot(texture2D(uSrc, vUv).rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(l * cov, cov, 0.0, 1.0);
}`;

const LAYER_FRAG = /* glsl */ `
uniform sampler2D uPrev;
uniform sampler2D uBase;
uniform sampler2D uPos;
uniform sampler2D uNrm;
uniform sampler2D uImg;
uniform int uMode;          // 0 culoare, 1 sticker, 2 toată haina, 3 UV
uniform float uOpacity;
uniform vec3 uColor;
uniform float uShading;
uniform float uMeanLum;
uniform float uParts[32];
uniform float uUseParts;
// sticker
uniform vec3 uP; uniform vec3 uN; uniform vec3 uT; uniform vec3 uB;
uniform vec2 uHalf; uniform float uDepth; uniform float uBoth; uniform float uCenterX;
// colțuri libere: omografia de la patrulaterul deformat la pătratul imaginii
uniform mat3 uQuadH; uniform float uUseQuad; uniform vec2 uExt;
// toată haina
uniform vec3 uBoxMin; uniform vec3 uBoxSize; uniform float uRepeat; uniform float uTile;
uniform float uRot; uniform float uFlip;
// UV
uniform vec2 uOffset; uniform vec2 uScale; uniform float uUvRepeat;
// panouri, ajustări, efecte, amestec
uniform sampler2D uIslands; uniform float uUseIslands;
uniform float uBright; uniform float uContrast; uniform float uHue; uniform float uSat; uniform float uGray; uniform float uInvert;
uniform float uEffect; uniform float uFxStrength; uniform vec3 uFxColor; uniform vec2 uTexel;
uniform float uFxDepth; uniform float uFxShadow; uniform vec2 uLight; uniform float uRaise;
uniform int uBlend;
uniform float uFxLum;
uniform int uHalfSide; uniform float uHalfAt; uniform float uHalfSoft;
uniform sampler2D uMask; uniform float uUseMask;
uniform sampler2D uClip; uniform float uUseClip;
uniform float uDuo; uniform vec3 uDuoA; uniform vec3 uDuoB; uniform float uDuoLo; uniform float uDuoKnock;
varying vec2 vUv;

vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
vec2 fixUv(vec2 uv) {
  uv = rot2(uv - 0.5, uRot) + 0.5;
  if (uFlip > 0.5) uv.x = 1.0 - uv.x;
  return uv;
}

vec4 stickerAt(vec3 p, vec3 n, bool mirrored) {
  vec3 d = p - uP;
  float x = dot(d, uT), y = dot(d, uB), z = dot(d, uN);
  vec2 q = vec2(x / uHalf.x, y / uHalf.y);
  if (abs(q.x) > uExt.x || abs(q.y) > uExt.y || abs(z) > uDepth || dot(n, uN) < 0.15) return vec4(0.0);
  if (uUseQuad > 0.5) {
    vec3 h = uQuadH * vec3(q, 1.0);
    if (h.z <= 0.0) return vec4(0.0);
    q = h.xy / h.z;
    if (abs(q.x) > 1.0 || abs(q.y) > 1.0) return vec4(0.0);
  }
  vec2 uv = q * 0.5 + 0.5;
  if (mirrored) uv.x = 1.0 - uv.x;
  if (uFlip > 0.5) uv.x = 1.0 - uv.x;
  // margine moale de 1-2 texeli ca să nu fie zimțat
  vec4 c = texture2D(uImg, uv);
  return c;
}

// sursa stratului (fără umbre și ajustări) într-un punct al foii UV
vec4 srcAt(vec2 tuv) {
  vec4 pos = texture2D(uPos, tuv);
  vec4 nrm = texture2D(uNrm, tuv);
  if (uMode == 0) return vec4(uColor, 1.0);
  if (uMode == 3) {
    vec2 local = rot2(tuv - uOffset, -uRot) / uScale + 0.5;
    if (uUseQuad > 0.5) {
      vec3 h = uQuadH * vec3(local * 2.0 - 1.0, 1.0);
      if (h.z <= 0.0) return vec4(0.0);
      local = h.xy / h.z * 0.5 + 0.5;
      if (local.x < 0.0 || local.x > 1.0 || local.y < 0.0 || local.y > 1.0) return vec4(0.0);
    }
    if (uFlip > 0.5) local.x = 1.0 - local.x;
    bool inside = local.x >= 0.0 && local.x <= 1.0 && local.y >= 0.0 && local.y <= 1.0;
    if (inside || uUvRepeat > 0.5) return texture2D(uImg, vec2(local.x, 1.0 - local.y));
    return vec4(0.0);
  }
  if (pos.a < 0.5) return vec4(0.0);
  if (uMode == 1) {
    vec4 c = stickerAt(pos.xyz, nrm.xyz, false);
    if (uBoth > 0.5 && c.a < 0.01) c = stickerAt(vec3(2.0 * uCenterX - pos.x, pos.yz), vec3(-nrm.x, nrm.yz), true);
    return c;
  }
  vec3 n = normalize(nrm.xyz);
  vec3 w = pow(abs(n), vec3(8.0));
  w /= (w.x + w.y + w.z + 1e-5);
  vec2 uz, ux, uy;
  if (uRepeat > 0.5) {
    vec3 q = pos.xyz / uTile;
    uz = vec2(n.z >= 0.0 ? q.x : -q.x, q.y);
    ux = vec2(n.x >= 0.0 ? -q.z : q.z, q.y);
    uy = vec2(q.x, q.z);
  } else {
    vec3 q = (pos.xyz - uBoxMin) / uBoxSize;
    uz = vec2(n.z >= 0.0 ? q.x : 1.0 - q.x, q.y);
    ux = vec2(n.x >= 0.0 ? 1.0 - q.z : q.z, q.y);
    uy = vec2(q.x, q.z);
  }
  return texture2D(uImg, fixUv(uz)) * w.z + texture2D(uImg, fixUv(ux)) * w.x + texture2D(uImg, fixUv(uy)) * w.y;
}

// înălțimea elementului într-un punct: transparența lui, sau luminozitatea (modele pe toată haina, imagini)
float heightAt(vec2 q) {
  vec4 s = srcAt(q);
  return s.a * (uFxLum > 0.5 ? dot(s.rgb, vec3(0.299, 0.587, 0.114)) : 1.0);
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
float sl(float a, float b) { return b < 0.5 ? 2.0 * a * b + a * a * (1.0 - 2.0 * b) : 2.0 * a * (1.0 - b) + sqrt(a) * (2.0 * b - 1.0); }

void main() {
  vec4 prev = texture2D(uPrev, vUv);
  vec4 pos = texture2D(uPos, vUv);
  vec4 nrm = texture2D(uNrm, vUv);
  bool covered = pos.a > 0.5;
  if (!covered && uMode != 3) { gl_FragColor = prev; return; }
  if (uUseParts > 0.5 && covered) {
    int idx = int(nrm.a + 0.5);
    float ok = 0.0;
    for (int i = 0; i < 32; i++) if (i == idx) ok = uParts[i];
    if (ok < 0.5) { gl_FragColor = prev; return; }
  }
  if (uUseIslands > 0.5) {
    if (!covered) { gl_FragColor = prev; return; }
    float id = floor(pos.a - 1.0 + 0.5);
    float on = texture2D(uIslands, vec2((mod(id, 256.0) + 0.5) / 256.0, (floor(id / 256.0) + 0.5) / 64.0)).r;
    if (on < 0.5) { gl_FragColor = prev; return; }
  }

  float lum = dot(texture2D(uBase, vUv).rgb, vec3(0.299, 0.587, 0.114));
  float shade = mix(1.0, clamp(lum / max(uMeanLum, 0.02), 0.0, 2.5), uShading);
  vec4 src = srcAt(vUv);

  // ---- ajustări de imagine ----
  vec3 c = src.rgb;
  if (uInvert > 0.5) c = 1.0 - c;
  c = (c - 0.5) * (1.0 + uContrast) + 0.5 + uBright;
  if (uHue != 0.0 || uSat != 0.0) { vec3 h = rgb2hsv(clamp(c, 0.0, 1.0)); h.x = fract(h.x + uHue); h.y = clamp(h.y * (1.0 + uSat), 0.0, 1.0); c = hsv2rgb(h); }
  if (uGray > 0.5) c = vec3(dot(c, vec3(0.299, 0.587, 0.114)));
  c = clamp(c, 0.0, 1.0);
  float a = src.a;
  // două culori (ca broderia): umbrele iau o culoare, luminile alta; „fără fundal” face umbrele transparente
  if (uDuo > 0.5) {
    float l = smoothstep(uDuoLo, uDuoLo + 0.18, dot(c, vec3(0.299, 0.587, 0.114)));
    c = mix(uDuoA, uDuoB, l);
    if (uDuoKnock > 0.5) a *= l;
  }

  // ---- efecte de material (relief „copt” în textură, din marginile elementului) ----
  // chenar cusut pe marginile panourilor (insulele UV): stratul desenează doar marginea
  if (uEffect > 7.5 && uEffect < 8.5) {
    float id0 = floor(pos.a + 0.1);
    float w = 2.0 + 12.0 * uFxStrength;
    float band = 0.0;
    for (int k = 0; k < 8; k++) {
      float an = float(k) * 0.785398;
      vec2 dir = vec2(cos(an), sin(an));
      for (int j = 1; j <= 3; j++) {
        vec2 q = vUv + dir * uTexel * w * float(j) / 3.0;
        float aq = texture2D(uPos, q).a;
        if (floor(aq + 0.1) != id0 || fract(aq) > 0.2) band = max(band, 1.0 - float(j - 1) / 3.0 * 0.4);
      }
    }
    vec2 g2 = vUv / uTexel;
    float rope = 0.55 + 0.45 * sin((g2.x + g2.y) * 1.3);
    c = uFxColor * (0.72 + 0.4 * rope);
    a = band;
  }
  else if (uEffect > 0.5 && a > 0.0) {
    // relief: panta înălțimii măsurată la 3 distanțe (până la „adâncimea 3D”), ca marginea să fie lată și netedă
    float rad = 1.5 + 22.0 * uFxDepth;
    float gx = 0.0, gy = 0.0, minA = 1.0;
    for (int j = 1; j <= 3; j++) {
      vec2 px = uTexel * rad * float(j) / 3.0;
      float aL = heightAt(vUv - vec2(px.x, 0.0)), aR = heightAt(vUv + vec2(px.x, 0.0));
      float aD = heightAt(vUv - vec2(0.0, px.y)), aU = heightAt(vUv + vec2(0.0, px.y));
      gx += (aL - aR) / float(j);
      gy += (aD - aU) / float(j);
      if (j == 1) minA = min(min(aL, aR), min(aD, aU));
    }
    float steep = (uFxLum > 0.5 ? 2.5 : 1.0) * (0.6 + 0.9 * uFxStrength);
    vec3 bump = normalize(vec3(gx * steep, gy * steep, 0.9));
    vec3 L = normalize(vec3(uLight, 0.65));
    // pe plat ≈ 0.64 (ca înainte); pantele spre lumină / spre umbră se întăresc cu intensitatea
    float light = 0.64 * (1.0 + (dot(bump, L) / max(L.z, 0.2) - 1.0) * (1.0 + uFxStrength));
    float edge = clamp(1.0 - minA, 0.0, 1.0);                        // aproape de margine
    vec2 g = vUv / uTexel;                                              // coordonate în texeli
    if (uEffect < 1.5) {          // broderie: fir satinat pe diagonală, relief, luciu
      float thread = 0.5 + 0.5 * sin((g.x + g.y) * 1.6);
      c *= 0.78 + 0.32 * thread;
      c += pow(thread, 8.0) * 0.18 * uFxStrength;
      c *= 0.75 + 0.5 * light;
    } else if (uEffect < 2.5) {   // petec: twill pe interior, margine overlock groasă
      float twill = 0.5 + 0.5 * sin((g.x - g.y) * 0.9);
      c *= 0.9 + 0.12 * twill;
      float band = smoothstep(0.15, 0.6, edge);
      vec2 eg = vUv / uTexel * 0.45;
      float wrap = 0.5 + 0.5 * sin((eg.x + eg.y) * 3.0);
      c = mix(c, uFxColor * (0.7 + 0.45 * wrap), band);
      c *= 0.8 + 0.4 * light;
    } else if (uEffect < 3.5) {   // folie metalică
      float n = vnoise(g * 0.06) * 0.6 + vnoise(g * 0.2) * 0.4;
      vec3 metal = uFxColor * (0.55 + 0.75 * n);
      metal += pow(max(light, 0.0), 6.0) * 0.6;
      c = mix(c, metal, 0.85);
      c *= 0.8 + 0.35 * light;
    } else if (uEffect < 4.5) {   // puff / cauciuc
      c *= 0.7 + 0.55 * light;
      c += pow(max(light, 0.0), 12.0) * 0.25;
    } else if (uEffect < 5.5) {   // glitter
      vec2 cell = floor(g / 3.0);
      float h = hash(cell);
      c *= 0.85 + 0.3 * vnoise(g * 0.3);
      c += step(1.0 - 0.18 * uFxStrength, h) * (0.6 + 0.4 * hash(cell + 7.0));
      c *= 0.85 + 0.25 * light;
    } else if (uEffect < 6.5) {   // uzat: crăpături și decolorare
      float cr = vnoise(g * 0.08) * 0.65 + vnoise(g * 0.35) * 0.35;
      float crack = smoothstep(0.47, 0.5, abs(vnoise(g * 0.05 + 3.0) - 0.5) * 2.0 - 0.0);
      a *= mix(1.0, smoothstep(0.25, 0.6, cr) * (1.0 - crack * 0.9), uFxStrength);
      c = mix(c, vec3(dot(c, vec3(0.33))), 0.3 * uFxStrength);
    } else if (uEffect < 7.5) {   // cusătură pe contur (linie punctată pe margine)
      float band = smoothstep(0.25, 0.5, edge) * (1.0 - smoothstep(0.7, 0.95, edge));
      float dash = step(0.45, fract((g.x + g.y) * 0.12));
      c = mix(c, uFxColor * (0.85 + 0.3 * light), band * dash);
    } else {                       // relief (embosat, ca un model țesut în material)
      c *= 0.62 + 0.7 * light;
      c += pow(max(light - 0.64, 0.0), 1.5) * 0.6 * uFxStrength;
    }
    c = clamp(c, 0.0, 1.0);
  }

  // ---- doar pe o jumătate din haină ----
  if (uHalfSide > 0 && covered) {
    vec3 q = (pos.xyz - uBoxMin) / uBoxSize;
    float t = uHalfSide <= 2 ? q.y : q.x;
    float k = smoothstep(uHalfAt - uHalfSoft, uHalfAt + uHalfSoft, t);
    a *= (uHalfSide == 1 || uHalfSide == 4) ? k : 1.0 - k;
  }

  c = clamp(c * shade, 0.0, 1.0);
  // ---- moduri de amestec ----
  vec3 b = prev.rgb;
  vec3 o = c;
  if (uBlend == 1) o = b * c;
  else if (uBlend == 2) o = 1.0 - (1.0 - b) * (1.0 - c);
  else if (uBlend == 3) o = vec3(b.r < 0.5 ? 2.0 * b.r * c.r : 1.0 - 2.0 * (1.0 - b.r) * (1.0 - c.r),
                                 b.g < 0.5 ? 2.0 * b.g * c.g : 1.0 - 2.0 * (1.0 - b.g) * (1.0 - c.g),
                                 b.b < 0.5 ? 2.0 * b.b * c.b : 1.0 - 2.0 * (1.0 - b.b) * (1.0 - c.b));
  else if (uBlend == 4) o = vec3(sl(b.r, c.r), sl(b.g, c.g), sl(b.b, c.b));
  else if (uBlend == 5) { vec3 hb = rgb2hsv(b), hc = rgb2hsv(c); o = hsv2rgb(vec3(hc.x, hc.y, hb.z)); }
  // radiera: unde ai șters pe stratul ăsta, nu se mai vede
  if (uUseMask > 0.5) a *= 1.0 - texture2D(uMask, vec2(vUv.x, 1.0 - vUv.y)).a;
  // zona stratului: doar unde masca e albă
  if (uUseClip > 0.5) a *= texture2D(uClip, vec2(vUv.x, 1.0 - vUv.y)).a;
  float al = clamp(a * uOpacity, 0.0, 1.0);
  // umbra 3D: elementul „stă” deasupra materialului și aruncă umbră în partea opusă luminii
  float shA = 0.0;
  if (uFxShadow > 0.001) {
    vec2 off = -normalize(uLight) * uTexel * (3.0 + 30.0 * uFxDepth);
    for (int k = 0; k < 5; k++) {
      float t = 0.55 + 0.15 * float(k);
      shA += srcAt(vUv - off * t).a;
    }
    shA = clamp(shA / 5.0 * uFxShadow * uOpacity, 0.0, 1.0);
    if (uUseClip > 0.5) shA *= texture2D(uClip, vec2(vUv.x, 1.0 - vUv.y)).a;
  }
  // înălțimea pentru relieful 3D (alfa = 1 - înălțime): broderia, petecul, puff-ul, folia și relieful ies din material
  float hPrev = 1.0 - prev.a;
  float micro = 1.0;
  if (uEffect > 0.5 && uEffect < 1.5) { vec2 gg = vUv / uTexel; micro = 0.82 + 0.18 * (0.5 + 0.5 * sin((gg.x + gg.y) * 1.6)); }
  float hNew = clamp(hPrev + uRaise * al * micro, 0.0, 1.0);
  gl_FragColor = vec4(mix(b * (1.0 - 0.7 * shA), o, al), 1.0 - hNew);
}`;

/** Efectele care ies în relief din material (în 3D). */
const RAISED = new Set(['embroidery', 'patch', 'foil', 'puff', 'emboss']);

const EFFECT_CODE: Record<string, number> = { none: 0, embroidery: 1, patch: 2, foil: 3, puff: 4, glitter: 5, distressed: 6, stitch: 7, border: 8, emboss: 9 };
const BLEND_CODE: Record<string, number> = { normal: 0, multiply: 1, screen: 2, overlay: 3, softlight: 4, color: 5 };

function hexToRgb(hex: string): THREE.Vector3 {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Axele unui sticker: tangenta și bitangenta din normală, rotite cu unghiul dat. */
export function stickerFrame(normal: THREE.Vector3, rotationDeg: number) {
  const N = normal.clone().normalize();
  const up = Math.abs(N.y) > 0.95 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const T = new THREE.Vector3().crossVectors(up, N).normalize();
  const B = new THREE.Vector3().crossVectors(N, T).normalize();
  const a = THREE.MathUtils.degToRad(rotationDeg);
  const T2 = T.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
  const B2 = B.clone().multiplyScalar(Math.cos(a)).addScaledVector(T, -Math.sin(a));
  return { N, T: T2, B: B2 };
}

/** Colțurile de bază ale dreptunghiului stratului, în jumătăți: stânga-sus, dreapta-sus, dreapta-jos, stânga-jos. */
export const QUAD_BASE: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/** Cât iese patrulaterul deformat din dreptunghiul de bază (≥ 1 pe fiecare axă). */
export function quadExtent(quad?: [number, number][]): [number, number] {
  if (!quad) return [1, 1];
  let ex = 1, ey = 1;
  QUAD_BASE.forEach(([sx, sy], i) => { ex = Math.max(ex, Math.abs(sx + quad[i][0])); ey = Math.max(ey, Math.abs(sy + quad[i][1])); });
  return [ex + 0.01, ey + 0.01];
}

/**
 * Omografia (8 numere, al 9-lea = 1) care duce patrulaterul deformat înapoi în pătratul [-1, 1]²:
 * cu ea, fiecare punct din colțurile trase își găsește pixelul din imagine.
 */
export function quadHomography(quad: [number, number][]): number[] | null {
  if (!quad || quad.length !== 4 || quad.every(([x, y]) => Math.abs(x) < 1e-4 && Math.abs(y) < 1e-4)) return null;
  const A: number[][] = [];
  QUAD_BASE.forEach(([sx, sy], i) => {
    const x = sx + quad[i][0], y = sy + quad[i][1];
    A.push([x, y, 1, 0, 0, 0, -sx * x, -sx * y, sx]);
    A.push([0, 0, 0, x, y, 1, -sy * x, -sy * y, sy]);
  });
  // eliminare Gauss cu pivot
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-9) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const k = A[r][c] / A[c][c];
      for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j];
    }
  }
  return A.map((row, i) => row[8] / row[i]);
}

export function stickerHalf(layer: Layer, src: SourceTex | null) {
  const w = layer.sticker.size / 100;
  const aspect = src?.aspect ?? 1;
  return new THREE.Vector2(w / 2, (w * aspect * (layer.sticker.stretch ?? 1)) / 2);
}

/**
 * Panourile hainei (insulele UV): triunghiurile legate prin vârfuri comune.
 * Hainele GTA au vârfuri separate la fiecare cusătură, deci o insulă = un panou (mânecă, spate, guler…).
 * Numerele sunt unice pe toată haina (toate piesele).
 */
export function ensureIslands(g: Garment) {
  if (g.parts.every((p) => p.getAttribute('island'))) return;
  let next = 0;
  for (const geo of g.parts) {
    const n = geo.getAttribute('position').count;
    const parent = new Int32Array(n);
    for (let i = 0; i < n; i++) parent[i] = i;
    const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const join = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
    const idx = geo.getIndex();
    if (idx) for (let i = 0; i < idx.count; i += 3) { join(idx.getX(i), idx.getX(i + 1)); join(idx.getX(i), idx.getX(i + 2)); }
    else {
      // fără index: unim vârfurile cu aceeași poziție și același UV
      const pos = geo.getAttribute('position'), uv = geo.getAttribute('uv');
      const key = new Map<string, number>();
      for (let i = 0; i < n; i++) {
        const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)},${uv ? uv.getX(i).toFixed(4) + ',' + uv.getY(i).toFixed(4) : ''}`;
        const o = key.get(k); if (o !== undefined) join(i, o); else key.set(k, i);
      }
      for (let i = 0; i + 2 < n; i += 3) { join(i, i + 1); join(i, i + 2); }
    }
    const ids = new Float32Array(n);
    const map = new Map<number, number>();
    for (let i = 0; i < n; i++) { const r = find(i); let id = map.get(r); if (id === undefined) { id = next++; map.set(r, id); } ids[i] = id; }
    geo.setAttribute('island', new THREE.BufferAttribute(ids, 1));
  }
}

export class Compositor {
  readonly out: THREE.WebGLRenderTarget;
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;
  private pos: THREE.WebGLRenderTarget;
  private nrm: THREE.WebGLRenderTarget;
  private base: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private layerMat: THREE.ShaderMaterial;
  private copyMat: THREE.ShaderMaterial;
  private reliefMat: THREE.ShaderMaterial;
  /** Harta de normale (relieful straturilor + cel original al hainei), pentru materialul 3D. */
  readonly normalOut: THREE.WebGLRenderTarget;
  /** Există relief de arătat (straturi în relief sau relieful original al hainei). */
  hasNormal = false;
  private origNormal: THREE.Texture | null = null;
  private origWeight = 1;
  /** Relieful original al hainei (normal map din joc) și cât de tare se vede. */
  setOrigNormal(tex: THREE.Texture | null, weight: number) { this.origNormal = tex; this.origWeight = weight; }
  private garment: Garment | null = null;
  private meanLum = 0.45;
  private blank: THREE.DataTexture;
  /** masca panourilor: 256 x 64 insule (r = 255 dacă panoul e ales) */
  private islandData = new Uint8Array(256 * 64 * 4);
  private islandTex = new THREE.DataTexture(this.islandData, 256, 64);
  readonly sources: SourceCache;
  width = 1024;
  height = 1024;

  private onMaskReady: () => void;
  constructor(private renderer: THREE.WebGLRenderer, onSourceReady: () => void) {
    this.sources = new SourceCache(onSourceReady);
    this.onMaskReady = onSourceReady;
    const color = () => new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.UnsignedByteType, depthBuffer: false });
    const float = () => new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.out = new THREE.WebGLRenderTarget(1024, 1024, {
      type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      // păstrăm valorile sRGB așa cum sunt (fără codare hardware); materialele le decodează în shader
      colorSpace: THREE.NoColorSpace,
    });
    this.out.texture.anisotropy = 8;
    this.a = color(); this.b = color(); this.base = color();
    this.pos = float(); this.nrm = float();
    this.blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    this.blank.needsUpdate = true;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.copyMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: COPY_FRAG, uniforms: { uSrc: { value: null } } });
    this.reliefMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: RELIEF_FRAG,
      uniforms: { uH: { value: null }, uOrig: { value: this.blank }, uPos: { value: null }, uUseOrig: { value: 0 }, uOrigW: { value: 1 }, uK: { value: 7 }, uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) } },
    });
    this.normalOut = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.UnsignedByteType, depthBuffer: false });
    this.layerMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: LAYER_FRAG,
      uniforms: {
        uPrev: { value: null }, uBase: { value: null }, uPos: { value: null }, uNrm: { value: null }, uImg: { value: this.blank },
        uMode: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: new THREE.Vector3() }, uShading: { value: 0 }, uMeanLum: { value: 0.45 },
        uParts: { value: new Array(32).fill(1) }, uUseParts: { value: 0 },
        uP: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() }, uT: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() },
        uHalf: { value: new THREE.Vector2() }, uQuadH: { value: new THREE.Matrix3() }, uUseQuad: { value: 0 }, uExt: { value: new THREE.Vector2(1, 1) }, uDepth: { value: 0.1 }, uBoth: { value: 0 }, uCenterX: { value: 0 },
        uBoxMin: { value: new THREE.Vector3() }, uBoxSize: { value: new THREE.Vector3(1, 1, 1) }, uRepeat: { value: 0 }, uTile: { value: 0.25 },
        uRot: { value: 0 }, uFlip: { value: 0 },
        uOffset: { value: new THREE.Vector2(0.5, 0.5) }, uScale: { value: new THREE.Vector2(0.3, 0.3) }, uUvRepeat: { value: 0 },
        uIslands: { value: this.islandTex }, uUseIslands: { value: 0 },
        uBright: { value: 0 }, uContrast: { value: 0 }, uHue: { value: 0 }, uSat: { value: 0 }, uGray: { value: 0 }, uInvert: { value: 0 },
        uEffect: { value: 0 }, uRaise: { value: 0 }, uFxDepth: { value: 0.15 }, uFxShadow: { value: 0 }, uLight: { value: new THREE.Vector2(-0.55, -0.62) }, uFxStrength: { value: 0.6 }, uFxColor: { value: new THREE.Vector3(0.9, 0.75, 0.3) }, uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
        uBlend: { value: 0 }, uFxLum: { value: 0 },
        uHalfSide: { value: 0 }, uHalfAt: { value: 0.5 }, uHalfSoft: { value: 0.01 },
        uMask: { value: this.blank }, uUseMask: { value: 0 },
        uClip: { value: this.blank }, uUseClip: { value: 0 },
        uDuo: { value: 0 }, uDuoA: { value: new THREE.Vector3() }, uDuoB: { value: new THREE.Vector3(1, 1, 1) }, uDuoLo: { value: 0.4 }, uDuoKnock: { value: 0 },
      },
    });
  }

  private pass(mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.cam);
  }

  private resize(w: number, h: number) {
    this.width = w; this.height = h;
    for (const rt of [this.out, this.a, this.b, this.base, this.pos, this.nrm]) rt.setSize(w, h);
  }

  /** Pregătește haina: dimensiunea texturii, harta de poziții / normale și textura de bază. */
  setGarment(g: Garment, textureSize: number) {
    this.garment = g;
    const img = g.baseMap?.image as { width?: number; height?: number } | undefined;
    const aspect = img?.width && img?.height ? img.height / img.width : 1;
    const w = textureSize;
    const h = Math.round(textureSize * aspect);
    this.resize(w, h);
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const clear = r.getClearColor(new THREE.Color()); const clearA = r.getClearAlpha();
    r.setClearColor(0x000000, 0);

    // coacerea poziției și normalei în spațiul UV
    const bakeScene = new THREE.Scene();
    const posMat = new THREE.ShaderMaterial({ vertexShader: BAKE_VERT, fragmentShader: BAKE_POS_FRAG, side: THREE.DoubleSide, depthTest: false });
    const nrmMats: THREE.ShaderMaterial[] = [];
    ensureIslands(g);
    const meshes = g.parts.map((geo, i) => {
      const m = new THREE.Mesh(geo, posMat);
      m.frustumCulled = false;
      bakeScene.add(m);
      nrmMats.push(new THREE.ShaderMaterial({ vertexShader: BAKE_VERT, fragmentShader: BAKE_NRM_FRAG, side: THREE.DoubleSide, depthTest: false, uniforms: { uPart: { value: i } } }));
      return m;
    });
    r.setRenderTarget(this.pos); r.clear(); r.render(bakeScene, this.cam);
    meshes.forEach((m, i) => { m.material = nrmMats[i]; });
    r.setRenderTarget(this.nrm); r.clear(); r.render(bakeScene, this.cam);

    // dilatare: 6 texeli peste marginea fiecărei insule
    const tmp = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const dil = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: DILATE_FRAG, uniforms: { uSrc: { value: null }, uCov: { value: null }, uTexel: { value: new THREE.Vector2(1 / w, 1 / h) } } });
    const copyF = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: 'uniform sampler2D uSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(uSrc, vUv); }', uniforms: { uSrc: { value: null } } });
    for (let i = 0; i < 6; i++) {
      // normalele întâi (folosesc acoperirea veche din poziții), apoi pozițiile
      dil.uniforms.uSrc.value = this.nrm.texture; dil.uniforms.uCov.value = this.pos.texture;
      this.pass(dil, tmp);
      copyF.uniforms.uSrc.value = tmp.texture; this.pass(copyF, this.nrm);
      dil.uniforms.uSrc.value = this.pos.texture; dil.uniforms.uCov.value = this.pos.texture;
      this.pass(dil, tmp);
      copyF.uniforms.uSrc.value = tmp.texture; this.pass(copyF, this.pos);
    }

    // textura de bază (originalul hainei, sau gri dacă nu există)
    const baseTex = g.baseMap ?? this.blank;
    this.copyMat.uniforms.uSrc.value = baseTex;
    if (!g.baseMap) { r.setRenderTarget(this.base); r.setClearColor(0x808080, 1); r.clear(); r.setClearColor(0x000000, 0); }
    else this.pass(this.copyMat, this.base);

    // luminozitatea medie a materialului (pentru culoare cu umbre păstrate)
    const small = new THREE.WebGLRenderTarget(64, Math.max(1, Math.round(64 * aspect)), { type: THREE.UnsignedByteType, depthBuffer: false });
    const lumMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: LUM_FRAG, uniforms: { uSrc: { value: this.base.texture }, uPos: { value: this.pos.texture } } });
    this.pass(lumMat, small);
    const px = new Uint8Array(small.width * small.height * 4);
    r.readRenderTargetPixels(small, 0, 0, small.width, small.height, px);
    let sl = 0, sc = 0;
    for (let i = 0; i < px.length; i += 4) { sl += px[i]; sc += px[i + 1]; }
    this.meanLum = sc > 0 ? sl / sc : 0.45;

    [tmp, small].forEach((t) => t.dispose());
    [posMat, dil, copyF, lumMat, ...nrmMats].forEach((m) => m.dispose());
    r.setRenderTarget(prevTarget);
    r.setClearColor(clear, clearA);
  }

  get uvBox() { return this.garment?.box; }

  dispose() {
    for (const rt of [this.out, this.a, this.b, this.base, this.pos, this.nrm, this.normalOut]) rt.dispose();
    this.layerMat.dispose(); this.copyMat.dispose(); this.reliefMat.dispose();
  }

  /** Recompune textura finală din toate straturile vizibile. */
  render(doc: StudioDocument) {
    const g = this.garment;
    if (!g) return;
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    this.copyMat.uniforms.uSrc.value = this.base.texture;
    this.pass(this.copyMat, this.a);
    let src = this.a, dst = this.b;
    let anyRaise = false;
    const u = this.layerMat.uniforms;
    u.uBase.value = this.base.texture;
    u.uPos.value = this.pos.texture;
    u.uNrm.value = this.nrm.texture;
    u.uMeanLum.value = this.meanLum;
    u.uCenterX.value = g.centerX;
    u.uBoxMin.value.copy(g.box.min);
    g.box.getSize(u.uBoxSize.value);

    for (const l of doc.layers) {
      if (!l.visible || l.opacity <= 0) continue;
      let s: SourceTex | null = null;
      if (l.kind !== 'color') {
        s = this.sources.get(l, doc.images);
        if (!s) continue; // imaginea se încarcă încă
      }
      u.uPrev.value = src.texture;
      u.uImg.value = s?.tex ?? this.blank;
      const mk = maskTexture(l, doc.images, this.width, this.height, this.onMaskReady);
      u.uMask.value = mk ?? this.blank;
      u.uUseMask.value = mk ? 1 : 0;
      const cl = clipTexture(l, doc.images, this.onMaskReady);
      u.uClip.value = cl ?? this.blank;
      // zona încă se încarcă: stratul nu se vede deloc până atunci (nu „scapă” pe toată haina)
      u.uUseClip.value = l.clipId ? 1 : 0;
      if (l.clipId && !cl) u.uClip.value = this.blank;
      u.uOpacity.value = l.opacity;
      u.uShading.value = l.shading;
      u.uColor.value.copy(hexToRgb(l.color));
      u.uUseParts.value = l.parts ? 1 : 0;
      const parts = u.uParts.value as number[];
      for (let i = 0; i < 32; i++) parts[i] = !l.parts || l.parts.includes(i) ? 1 : 0;

      // panouri
      if (l.islands && l.islands.length) {
        this.islandData.fill(0);
        for (const id of l.islands) if (id >= 0 && id < 256 * 64) this.islandData[id * 4] = 255;
        this.islandTex.needsUpdate = true;
        u.uUseIslands.value = 1;
      } else u.uUseIslands.value = 0;
      const ad = l.adjust;
      u.uBright.value = ad?.brightness ?? 0; u.uContrast.value = ad?.contrast ?? 0;
      u.uHue.value = (ad?.hue ?? 0) / 360; u.uSat.value = ad?.saturation ?? 0;
      u.uGray.value = ad?.gray ? 1 : 0; u.uInvert.value = ad?.invert ? 1 : 0;
      const fx = l.effect && l.effect.type !== 'none' ? l.effect : null;
      u.uEffect.value = fx ? EFFECT_CODE[fx.type] : 0;
      if (fx) { u.uFxStrength.value = fx.strength; u.uFxColor.value.copy(hexToRgb(fx.color)); }
      // adâncime 3D, umbră, lumină (straturile vechi: adâncimea de dinainte, fără umbră)
      u.uFxDepth.value = l.effect?.depth ?? 0.15;
      u.uFxShadow.value = l.effect && l.kind !== 'color' ? (l.effect.shadow ?? 0) : 0;
      const raise = fx && RAISED.has(fx.type) ? 0.08 + 0.5 * (l.effect?.depth ?? 0.15) * Math.min(2, 0.5 + fx.strength) : 0;
      u.uRaise.value = raise;
      if (raise > 0) anyRaise = true;
      const ang = THREE.MathUtils.degToRad(l.effect?.angle ?? 135);
      u.uLight.value.set(Math.cos(ang) * 0.78, -Math.sin(ang) * 0.78);
      u.uTexel.value.set(1 / this.width, 1 / this.height);
      u.uBlend.value = BLEND_CODE[l.blend ?? 'normal'];
      // stânga purtătorului = +x (pedul privește spre +z)
      u.uHalfSide.value = l.half ? { top: 1, bottom: 2, left: 4, right: 3 }[l.half.side] : 0;
      if (l.half) { u.uHalfAt.value = l.half.at; u.uHalfSoft.value = Math.max(0.001, l.half.soft); }
      u.uFxLum.value = fx && (fx.type === 'emboss' || l.kind === 'pattern' || (l.kind === 'image' && !l.graphic && !(ad?.duo?.knock))) ? 1 : 0;
      const duo = ad?.duo;
      u.uDuo.value = duo?.on ? 1 : 0;
      if (duo?.on) { u.uDuoA.value.copy(hexToRgb(duo.dark)); u.uDuoB.value.copy(hexToRgb(duo.light)); u.uDuoLo.value = duo.threshold; u.uDuoKnock.value = duo.knock ? 1 : 0; }

      const H = l.quad && l.kind !== 'color' ? quadHomography(l.quad) : null;
      u.uUseQuad.value = H ? 1 : 0;
      if (H) u.uQuadH.value.set(H[0], H[1], H[2], H[3], H[4], H[5], H[6], H[7], 1);
      const mode = l.kind === 'color' ? 0 : l.placement === 'sticker' ? 1 : l.placement === 'whole' ? 2 : 3;
      u.uMode.value = mode;
      if (mode === 1) {
        const f = stickerFrame(new THREE.Vector3(...l.sticker.normal), l.sticker.rotation);
        u.uP.value.set(...l.sticker.pos);
        u.uN.value.copy(f.N); u.uT.value.copy(f.T); u.uB.value.copy(f.B);
        const half = stickerHalf(l, s);
        u.uHalf.value.copy(half);
        const ext = quadExtent(l.quad);
        u.uExt.value.set(ext[0], ext[1]);
        u.uDepth.value = Math.max(0.05, Math.max(half.x * ext[0], half.y * ext[1]) * 0.9);
        u.uBoth.value = l.sticker.bothSides ? 1 : 0;
        u.uFlip.value = l.sticker.flip ? 1 : 0;
      } else if (mode === 2) {
        u.uRepeat.value = l.whole.mode === 'repeat' ? 1 : 0;
        u.uTile.value = Math.max(0.01, l.whole.tile / 100);
        u.uRot.value = THREE.MathUtils.degToRad(l.whole.rotation);
        u.uFlip.value = l.whole.flip ? 1 : 0;
      } else if (mode === 3) {
        u.uOffset.value.set(l.uv.offset[0], l.uv.offset[1]);
        // scale = lățimea imaginii ca fracție din foaie; înălțimea ține cont de proporțiile imaginii și ale foii
        const sx = l.uv.scale;
        u.uScale.value.set(sx, sx * (s?.aspect ?? 1) * (l.uv.stretch ?? 1) * (this.width / this.height));
        u.uRot.value = THREE.MathUtils.degToRad(l.uv.rotation);
        u.uFlip.value = l.uv.flip ? 1 : 0;
        u.uUvRepeat.value = l.uv.repeat ? 1 : 0;
      }
      if (mode !== 2 && mode !== 3) u.uRot.value = 0;
      this.pass(this.layerMat, dst);
      [src, dst] = [dst, src];
    }
    this.copyMat.uniforms.uSrc.value = src.texture;
    this.pass(this.copyMat, this.out);
    // relieful 3D: doar dacă un strat iese în relief sau haina are relief original
    const useOrig = !!this.origNormal && this.origWeight > 0;
    this.hasNormal = anyRaise || useOrig;
    if (this.hasNormal) {
      if (this.normalOut.width !== this.out.width || this.normalOut.height !== this.out.height) this.normalOut.setSize(this.out.width, this.out.height);
      const ru = this.reliefMat.uniforms;
      ru.uH.value = src.texture;
      ru.uPos.value = this.pos.texture;
      ru.uOrig.value = this.origNormal ?? this.blank;
      ru.uUseOrig.value = useOrig ? 1 : 0;
      ru.uOrigW.value = this.origWeight;
      ru.uTexel.value.set(1 / this.out.width, 1 / this.out.height);
      ru.uK.value = 7 * (this.out.width / 2048 + 0.5);
      this.pass(this.reliefMat, this.normalOut);
    }
    r.setRenderTarget(prevTarget);
    this.sources.prune(doc.layers, doc.images);
  }

  /** Culoarea texturii finale într-un punct (u, v; v = 0 sus), ca #rrggbb. */
  colorAt(u: number, v: number): string {
    const x = Math.min(this.width - 1, Math.max(0, Math.floor(u * this.width)));
    const y = Math.min(this.height - 1, Math.max(0, Math.floor(v * this.height)));
    const px = new Uint8Array(4);
    this.renderer.readRenderTargetPixels(this.out, x, y, 1, 1, px);
    return '#' + [px[0], px[1], px[2]].map((c) => c.toString(16).padStart(2, '0')).join('');
  }

  /** Panoul (insula UV) dintr-un punct al foii, sau -1. */
  islandAt(u: number, v: number): number {
    const x = Math.min(this.width - 1, Math.max(0, Math.floor(u * this.width)));
    const y = Math.min(this.height - 1, Math.max(0, Math.floor(v * this.height)));
    const px = new Float32Array(4);
    this.renderer.readRenderTargetPixels(this.pos, x, y, 1, 1, px);
    return px[3] > 0.5 ? Math.round(px[3] - 1) : -1;
  }

  /** Pixelii texturii finale, rând 0 = sus (gata pentru PNG / DDS). */
  readPixels(): { width: number; height: number; data: Uint8Array } {
    const data = new Uint8Array(this.width * this.height * 4);
    this.renderer.readRenderTargetPixels(this.out, 0, 0, this.width, this.height, data);
    return { width: this.width, height: this.height, data };
  }
}
