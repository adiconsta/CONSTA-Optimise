// Compozitorul: construiește textura finală a hainei din straturi, pe GPU.
//
// Ideea: o dată pe haină „coacem” în spațiul UV două hărți — poziția 3D și normala fiecărui texel.
// Apoi fiecare strat e un pas de shader care, pentru fiecare texel, știe unde se află pe haină.
// Așa un sticker sau o proiecție „din toate părțile” trece corect peste cusăturile UV.
import * as THREE from 'three';
import type { Garment } from './garment';
import type { Layer, StudioDocument } from '../state/types';
import { SourceCache, type SourceTex } from './sources';

const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BAKE_VERT = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
void main() {
  vP = position;
  vN = normal;
  gl_Position = vec4(uv.x * 2.0 - 1.0, uv.y * 2.0 - 1.0, 0.0, 1.0);
}`;

const BAKE_POS_FRAG = /* glsl */ `
varying vec3 vP;
void main() { gl_FragColor = vec4(vP, 1.0); }`;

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
    if (texture2D(uCov, q).a > 0.5) { gl_FragColor = texture2D(uSrc, q); return; }
  }
  gl_FragColor = texture2D(uSrc, vUv);
}`;

const COPY_FRAG = /* glsl */ `
uniform sampler2D uSrc;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(uSrc, vUv).rgb, 1.0); }`;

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
// toată haina
uniform vec3 uBoxMin; uniform vec3 uBoxSize; uniform float uRepeat; uniform float uTile;
uniform float uRot; uniform float uFlip;
// UV
uniform vec2 uOffset; uniform vec2 uScale; uniform float uUvRepeat;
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
  if (abs(x) > uHalf.x || abs(y) > uHalf.y || abs(z) > uDepth || dot(n, uN) < 0.15) return vec4(0.0);
  vec2 uv = vec2(x / (2.0 * uHalf.x) + 0.5, y / (2.0 * uHalf.y) + 0.5);
  if (mirrored) uv.x = 1.0 - uv.x;
  if (uFlip > 0.5) uv.x = 1.0 - uv.x;
  // margine moale de 1-2 texeli ca să nu fie zimțat
  vec4 c = texture2D(uImg, uv);
  return c;
}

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

  float lum = dot(texture2D(uBase, vUv).rgb, vec3(0.299, 0.587, 0.114));
  float shade = mix(1.0, clamp(lum / max(uMeanLum, 0.02), 0.0, 2.5), uShading);
  vec4 src = vec4(0.0);

  if (uMode == 0) {
    src = vec4(uColor, 1.0);
  } else if (uMode == 1) {
    src = stickerAt(pos.xyz, nrm.xyz, false);
    if (uBoth > 0.5 && src.a < 0.01) {
      vec3 mp = vec3(2.0 * uCenterX - pos.x, pos.yz);
      vec3 mn = vec3(-nrm.x, nrm.yz);
      src = stickerAt(mp, mn, true);
    }
  } else if (uMode == 2) {
    vec3 n = normalize(nrm.xyz);
    vec3 w = pow(abs(n), vec3(4.0));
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
    src = texture2D(uImg, fixUv(uz)) * w.z + texture2D(uImg, fixUv(ux)) * w.x + texture2D(uImg, fixUv(uy)) * w.y;
  } else {
    // UV: imaginea pusă direct pe foaia de textură (v = 0 sus)
    vec2 local = rot2(vUv - uOffset, -uRot) / uScale + 0.5;
    if (uFlip > 0.5) local.x = 1.0 - local.x;
    bool inside = local.x >= 0.0 && local.x <= 1.0 && local.y >= 0.0 && local.y <= 1.0;
    if (inside || uUvRepeat > 0.5) src = texture2D(uImg, vec2(local.x, 1.0 - local.y));
  }

  src.rgb = clamp(src.rgb * shade, 0.0, 1.0);
  float a = clamp(src.a * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(mix(prev.rgb, src.rgb, a), 1.0);
}`;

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

export function stickerHalf(layer: Layer, src: SourceTex | null) {
  const w = layer.sticker.size / 100;
  const aspect = src?.aspect ?? 1;
  return new THREE.Vector2(w / 2, (w * aspect) / 2);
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
  private garment: Garment | null = null;
  private meanLum = 0.45;
  private blank: THREE.DataTexture;
  readonly sources: SourceCache;
  width = 1024;
  height = 1024;

  constructor(private renderer: THREE.WebGLRenderer, onSourceReady: () => void) {
    this.sources = new SourceCache(onSourceReady);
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
    this.layerMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: LAYER_FRAG,
      uniforms: {
        uPrev: { value: null }, uBase: { value: null }, uPos: { value: null }, uNrm: { value: null }, uImg: { value: this.blank },
        uMode: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: new THREE.Vector3() }, uShading: { value: 0 }, uMeanLum: { value: 0.45 },
        uParts: { value: new Array(32).fill(1) }, uUseParts: { value: 0 },
        uP: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() }, uT: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() },
        uHalf: { value: new THREE.Vector2() }, uDepth: { value: 0.1 }, uBoth: { value: 0 }, uCenterX: { value: 0 },
        uBoxMin: { value: new THREE.Vector3() }, uBoxSize: { value: new THREE.Vector3(1, 1, 1) }, uRepeat: { value: 0 }, uTile: { value: 0.25 },
        uRot: { value: 0 }, uFlip: { value: 0 },
        uOffset: { value: new THREE.Vector2(0.5, 0.5) }, uScale: { value: new THREE.Vector2(0.3, 0.3) }, uUvRepeat: { value: 0 },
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
    for (const rt of [this.out, this.a, this.b, this.base, this.pos, this.nrm]) rt.dispose();
    this.layerMat.dispose(); this.copyMat.dispose();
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
      u.uOpacity.value = l.opacity;
      u.uShading.value = l.shading;
      u.uColor.value.copy(hexToRgb(l.color));
      u.uUseParts.value = l.parts ? 1 : 0;
      const parts = u.uParts.value as number[];
      for (let i = 0; i < 32; i++) parts[i] = !l.parts || l.parts.includes(i) ? 1 : 0;

      const mode = l.kind === 'color' ? 0 : l.placement === 'sticker' ? 1 : l.placement === 'whole' ? 2 : 3;
      u.uMode.value = mode;
      if (mode === 1) {
        const f = stickerFrame(new THREE.Vector3(...l.sticker.normal), l.sticker.rotation);
        u.uP.value.set(...l.sticker.pos);
        u.uN.value.copy(f.N); u.uT.value.copy(f.T); u.uB.value.copy(f.B);
        const half = stickerHalf(l, s);
        u.uHalf.value.copy(half);
        u.uDepth.value = Math.max(0.05, Math.max(half.x, half.y) * 0.9);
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
        u.uScale.value.set(sx, sx * (s?.aspect ?? 1) * (this.width / this.height));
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
    r.setRenderTarget(prevTarget);
    this.sources.prune(doc.layers, doc.images);
  }

  /** Pixelii texturii finale, rând 0 = sus (gata pentru PNG / DDS). */
  readPixels(): { width: number; height: number; data: Uint8Array } {
    const data = new Uint8Array(this.width * this.height * 4);
    this.renderer.readRenderTargetPixels(this.out, 0, 0, this.width, this.height, data);
    return { width: this.width, height: this.height, data };
  }
}
