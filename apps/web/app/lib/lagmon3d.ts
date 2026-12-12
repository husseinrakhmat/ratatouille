/**
 * Bosh sahifa hikoyasining 3D sahnasi (Three.js).
 *
 * Holat bitta son bilan boshqariladi — `state.p` (0..2), uni GSAP ScrollTrigger timeline'i suradi:
 *   p = 0 — ugra vilkaga o'ralgan, uchlari osilib turadi;
 *   p = 1 — ugra vilkadan sirpanib tushgan, uzun spiralga eshilgan, ingredientlar atrofida suzadi;
 *   p = 2 — spiral likopchaga o'ralib tushgan, ingredientlar ustiga qo'ngan.
 * `state.spin` (0..1) — 2-bobda spiralning sekin "baleti".
 *
 * Hamma narsa har kadrda ekranning o'z o'lchamida qayta chiziladi — rasm emas, shuning uchun
 * har qanday monitorda tiniq. Ugra iplari — har kadrda qayta quriladigan naychalar (tube),
 * har bir nuqta uch holat orasida egri chiziq (Bezier) bo'ylab, pastki uchidan boshlab siljiydi.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type LabelKey = 'noodles' | 'tomato' | 'beef' | 'chili' | 'pepper' | 'garlic';
export interface LagmonState { p: number; spin: number }
export interface LabelPoint { x: number; y: number }
export interface LagmonScene {
  setPointer(nx: number, ny: number): void;
  setActive(on: boolean): void;
  resize(): void;
  dispose(): void;
}
interface Options {
  reduced: boolean;
  /** Har kadrdan keyin: yorliq nuqtalari (canvas ichidagi CSS piksellarda). */
  onFrame?: (labels: Record<LabelKey, LabelPoint>) => void;
}

// ── Yordamchilar ──────────────────────────────────────────────────
const TAU = Math.PI * 2;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const easeOutBack = (x: number) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
const window01 = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise1(x: number) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash(i), hash(i + 1), u);
}
function noise3(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const h = (a: number, b: number, c: number) => hash(a * 157 + b * 113 + c * 271);
  const x00 = lerp(h(ix, iy, iz), h(ix + 1, iy, iz), ux);
  const x10 = lerp(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), ux);
  const x01 = lerp(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), ux);
  const x11 = lerp(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), ux);
  return lerp(lerp(x00, x10, uy), lerp(x01, x11, uy), uz);
}
/** Kvadratik Bezier: a → (c nazorat) → b. */
function bez(out: THREE.Vector3, a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number) {
  const u = 1 - t;
  out.set(
    u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    u * u * a.z + 2 * u * t * c.z + t * t * b.z,
  );
  return out;
}

/** Yumshoq "don" teksturasi (bump): xamir va go'shtning mayda notekisligi. */
function grainTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = noise3(x / 9, y / 9, 0.5) * 0.55 + noise3(x / 3, y / 3, 4.2) * 0.3 + hash(x * 9.1 + y * 77.3) * 0.15;
      const k = (y * size + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(v * 255);
      img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Yumshoq soya dog'i (likopcha ostida, krem fonda). */
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  r.addColorStop(0, 'rgba(60,20,10,0.55)');
  r.addColorStop(0.55, 'rgba(60,20,10,0.22)');
  r.addColorStop(1, 'rgba(60,20,10,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

// ── Naycha: har kadrda nuqtalari yangilanadigan tube ───────────────
class Tube {
  readonly pts: Float32Array;
  readonly geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private nor: Float32Array;
  private cos: Float32Array;
  private sin: Float32Array;
  constructor(
    readonly n: number,
    readonly radial: number,
    readonly radius: Float32Array,
    color?: (s: number, k: number) => [number, number, number],
    uvRepeat = 1,
  ) {
    const R1 = radial + 1;
    const verts = n * R1;
    this.pts = new Float32Array(n * 3);
    this.pos = new Float32Array(verts * 3);
    this.nor = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    const col = color ? new Float32Array(verts * 3) : undefined;
    this.cos = new Float32Array(R1);
    this.sin = new Float32Array(R1);
    for (let k = 0; k <= radial; k++) {
      this.cos[k] = Math.cos((k / radial) * TAU);
      this.sin[k] = Math.sin((k / radial) * TAU);
    }
    for (let i = 0; i < n; i++) {
      for (let k = 0; k <= radial; k++) {
        const v = i * R1 + k;
        uv[v * 2] = (i / (n - 1)) * uvRepeat;
        uv[v * 2 + 1] = k / radial;
        if (col && color) col.set(color(i / (n - 1), k / radial), v * 3);
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < radial; k++) {
        const a = i * R1 + k;
        const b = a + R1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) this.geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }

  /** `pts` asosida halqalarni quradi (parallel ko'chirish bilan — ip buralmaydi). */
  update() {
    const { n, radial, pts, pos, nor, radius } = this;
    const R1 = radial + 1;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1) * 3;
      const i1 = Math.min(n - 1, i + 1) * 3;
      let tx = pts[i1]! - pts[i0]!, ty = pts[i1 + 1]! - pts[i0 + 1]!, tz = pts[i1 + 2]! - pts[i0 + 2]!;
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      if (i === 0) {
        // Boshlang'ich normal: urinmaga perpendikulyar ixtiyoriy yo'nalish
        if (Math.abs(ty) < 0.9) { nx = tz; ny = 0; nz = -tx; } else { nx = 0; ny = -tz; nz = ty; }
      } else {
        const d = nx * tx + ny * ty + nz * tz;
        nx -= tx * d; ny -= ty * d; nz -= tz * d;
      }
      let nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-5) { nx = tz; ny = 0; nz = -tx; nl = Math.hypot(nx, ny, nz) || 1; }
      nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const r = radius[i]!;
      const px = pts[i * 3]!, py = pts[i * 3 + 1]!, pz = pts[i * 3 + 2]!;
      for (let k = 0; k <= radial; k++) {
        const c = this.cos[k]!, s = this.sin[k]!;
        const dx = nx * c + bx * s, dy = ny * c + by * s, dz = nz * c + bz * s;
        const v = (i * R1 + k) * 3;
        pos[v] = px + dx * r; pos[v + 1] = py + dy * r; pos[v + 2] = pz + dz * r;
        nor[v] = dx; nor[v + 1] = dy; nor[v + 2] = dz;
      }
    }
    this.geo.attributes.position!.needsUpdate = true;
    this.geo.attributes.normal!.needsUpdate = true;
  }
}

/** Ip uchlari yumaloq bo'lishi uchun radius profili. */
function capProfile(n: number, r: number, cap = 4, wobble = 0, seed = 0) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const e = Math.min(i, n - 1 - i);
    const k = e >= cap ? 1 : Math.sqrt(1 - Math.pow(1 - e / cap, 2));
    out[i] = r * k * (1 + wobble * (noise1(i * 0.21 + seed) - 0.5));
  }
  return out;
}

// ── Geometriyalar ─────────────────────────────────────────────────
function forkGeometry() {
  const s = new THREE.Shape();
  const tine = (x0: number, x1: number, last: boolean) => {
    s.quadraticCurveTo((x0 + x1) / 2, -0.03, x1, 0.12);
    if (!last) {
      s.lineTo(x1, 1.05);
      s.quadraticCurveTo(x1 + 0.04, 1.14, x1 + 0.08, 1.05);
      s.lineTo(x1 + 0.08, 0.12);
    }
  };
  s.moveTo(-0.38, 0.12);
  tine(-0.38, -0.25, false);
  tine(-0.17, -0.04, false);
  tine(0.04, 0.17, false);
  tine(0.25, 0.38, true);
  s.lineTo(0.38, 1.35);
  s.bezierCurveTo(0.38, 1.85, 0.12, 2.0, 0.1, 2.5);
  s.bezierCurveTo(0.08, 3.2, 0.2, 4.5, 0.22, 5.6);
  s.bezierCurveTo(0.24, 6.35, -0.24, 6.35, -0.22, 5.6);
  s.bezierCurveTo(-0.2, 4.5, -0.08, 3.2, -0.1, 2.5);
  s.bezierCurveTo(-0.12, 2.0, -0.38, 1.85, -0.38, 1.35);
  s.lineTo(-0.38, 0.12);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 4, curveSegments: 28 });
  g.translate(0, 0, -0.025);
  // Haqiqiy vilka kabi yon tomondan egilgan: tishlar va dasta biroz yuqoriga qayrilgan
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const bend = y < 2.2 ? 0.075 * Math.pow(2.2 - y, 2) : -0.018 * Math.pow(y - 2.2, 2);
    p.setZ(i, p.getZ(i) + bend);
  }
  g.computeVertexNormals();
  return g;
}

function plateGeometry() {
  // Profil (r, y): pastki halqa → tub → qirg'oq → yuqori yuz → markaz
  const pts: THREE.Vector2[] = [];
  const add = (r: number, y: number) => pts.push(new THREE.Vector2(r, y));
  add(0.001, 0.02);
  add(1.5, 0.02);
  add(1.55, -0.12);
  add(1.75, -0.12);
  add(1.8, -0.04);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    add(lerp(1.85, 2.72, t), -0.02 + 0.26 * Math.pow(t, 1.6));
  }
  add(2.76, 0.27);
  add(2.78, 0.3);
  add(2.74, 0.33);
  for (let i = 12; i >= 0; i--) {
    const t = i / 12;
    add(lerp(1.75, 2.7, t), 0.07 + 0.25 * Math.pow(t, 1.7));
  }
  add(1.6, 0.065);
  add(0.001, 0.065);
  const g = new THREE.LatheGeometry(pts, 128);
  // Qirg'oqda brendning vino rangidagi ingichka hoshiya
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const glaze = new THREE.Color('#f4efe7');
  const band = new THREE.Color('#6a1a1c');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    c.copy(glaze).lerp(band, r > 2.5 && r < 2.6 && pos.getY(i) > 0.2 ? 1 : 0);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function displace(g: THREE.BufferGeometry, amp: number, freq: number, seed: number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = (noise3(x * freq + seed, y * freq, z * freq) - 0.5) * amp;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}

function tomatoGeometry() {
  const g = new THREE.SphereGeometry(0.34, 56, 40);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const lobe = 1 + 0.035 * Math.cos(a * 5) * (1 - Math.abs(y) / 0.34);
    // Yuqori qismi biroz botiq (bandi joyi)
    const dip = y > 0.25 ? 1 - (y - 0.25) * 0.9 : 1;
    p.setXYZ(i, x * lobe, y * 0.84 * dip, z * lobe);
  }
  g.computeVertexNormals();
  return g;
}

function calyxGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.ConeGeometry(0.045, 0.26, 5);
    leaf.scale(1, 1, 0.35);
    leaf.translate(0, 0.13, 0);
    leaf.rotateZ(-1.25);
    leaf.rotateY((i / 5) * TAU + 0.3);
    parts.push(leaf);
  }
  const stem = new THREE.CylinderGeometry(0.02, 0.03, 0.12, 8);
  stem.translate(0, 0.05, 0);
  parts.push(stem);
  return mergeSimple(parts);
}

function beefGeometry(seed: number) {
  const g = new RoundedBoxGeometry(0.62, 0.3, 0.42, 5, 0.09);
  return displace(g, 0.09, 3.2, seed);
}

function stripGeometry(len: number, arc: number) {
  const g = new THREE.BoxGeometry(len, 0.15, 0.05, 32, 2, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const R = len / arc;
  for (let i = 0; i < p.count; i++) {
    const a = (p.getX(i) / len) * arc;
    const r = R + p.getZ(i);
    p.setXYZ(i, Math.sin(a) * r, p.getY(i) * (1 - 0.25 * Math.pow(p.getX(i) / (len / 2), 2)), Math.cos(a) * r - R);
  }
  g.computeVertexNormals();
  return g;
}

function garlicGeometry() {
  const g = new THREE.SphereGeometry(0.17, 40, 28);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i) * 1.7, z = p.getZ(i);
    const t = clamp01((y + 0.29) / 0.58);
    const pinch = 1 - 0.75 * Math.pow(t, 2.2);
    x *= pinch; z *= pinch;
    if (x < 0) x *= 0.55; // bir tomoni tekis — tishcha shakli
    x += 0.12 * Math.pow(t, 2);
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function leafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.12, 0.08, 0.16, 0.24, 0, 0.36);
  s.bezierCurveTo(-0.16, 0.24, -0.12, 0.08, 0, 0);
  const g = new THREE.ShapeGeometry(s, 12);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.12 * Math.pow(p.getX(i), 2) * 6 - 0.05 * p.getY(i));
  g.computeVertexNormals();
  return g;
}

/** Bir nechta geometriyani bitta qilib qo'shadi (indeksli/indekssiz aralash). */
function mergeSimple(parts: THREE.BufferGeometry[]) {
  const pos: number[] = [];
  const nor: number[] = [];
  for (const part of parts) {
    const g = part.index ? part.toNonIndexed() : part;
    g.computeVertexNormals();
    pos.push(...(g.attributes.position!.array as Float32Array));
    nor.push(...(g.attributes.normal!.array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

// ── Sahna ─────────────────────────────────────────────────────────
interface Piece {
  obj: THREE.Object3D;
  /** 2-bob: spiral atrofidagi orbita. */
  orbit: { a: number; r: number; y: number; bob: number };
  /** 3-bob: likopchadagi joyi (likopcha koordinatalarida) va burilishi. */
  rest: THREE.Vector3;
  restQ: THREE.Quaternion;
  spinAxis: THREE.Vector3;
  delay: number;
  scale: number;
}

const N_STRANDS = 22;
const N_PTS = 168;
const RADIAL = 12;

export function createLagmonScene(canvas: HTMLCanvasElement, state: LagmonState, opts: Options): LagmonScene | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100);
  camera.position.set(0, 0.3, 16);

  // Yorug'lik: issiq asosiy (soya beradi), orqadan kontur, yumshoq to'ldiruvchi
  const key = new THREE.DirectionalLight('#fff0db', 2.6);
  key.position.set(-6, 9, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -6; key.shadow.camera.right = 6;
  key.shadow.camera.top = 6; key.shadow.camera.bottom = -6;
  key.shadow.camera.near = 1; key.shadow.camera.far = 40;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#ffd2a8', 1.9);
  rim.position.set(7, 4, -7);
  scene.add(rim);
  const fill = new THREE.DirectionalLight('#ffe9d6', 0.45);
  fill.position.set(5, -2, 8);
  scene.add(fill);
  scene.add(new THREE.HemisphereLight('#fff4e6', '#5a2018', 0.35));

  const grain = grainTexture();
  const disposables: { dispose(): void }[] = [renderer, pmrem, env, grain];
  const track = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  // ── Likopcha ────────────────────────────────────────────────────
  const plate = new THREE.Group();
  const plateMesh = new THREE.Mesh(
    track(plateGeometry()),
    track(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 })),
  );
  plateMesh.castShadow = true;
  plateMesh.receiveShadow = true;
  plate.add(plateMesh);
  const catcher = new THREE.Mesh(track(new THREE.PlaneGeometry(14, 14)), track(new THREE.ShadowMaterial({ opacity: 0.22 })));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = -0.125;
  catcher.receiveShadow = true;
  plate.add(catcher);
  const blob = new THREE.Mesh(
    track(new THREE.PlaneGeometry(7.4, 7.4)),
    track(new THREE.MeshBasicMaterial({ map: track(blobTexture()), transparent: true, depthWrite: false })),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(0.25, -0.13, 0.1);
  plate.add(blob);
  scene.add(plate);

  // ── Vilka ───────────────────────────────────────────────────────
  const fork = new THREE.Mesh(
    track(forkGeometry()),
    track(new THREE.MeshPhysicalMaterial({ color: '#dcdcdf', metalness: 1, roughness: 0.16, envMapIntensity: 1.6, clearcoat: 0.4 })),
  );
  fork.castShadow = true;
  scene.add(fork);
  const forkU = new THREE.Vector3(0.55, 0.8, 0.24).normalize();
  const forkE1 = new THREE.Vector3().crossVectors(forkU, new THREE.Vector3(0, 0, 1)).normalize();
  const forkE2 = new THREE.Vector3().crossVectors(forkE1, forkU).normalize();
  {
    // Tishlar kameraga biroz yonboshlab qarasin
    const q = new THREE.Quaternion().setFromAxisAngle(forkU, 0.55);
    forkE1.applyQuaternion(q);
    forkE2.applyQuaternion(q);
  }
  const forkRest = new THREE.Matrix4();

  // ── Ugra iplari ─────────────────────────────────────────────────
  const noodleMat = track(new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.42,
    clearcoat: 0.85,
    clearcoatRoughness: 0.22,
    sheen: 0.35,
    sheenColor: new THREE.Color('#ffd9a0'),
    bumpMap: grain,
    bumpScale: 0.6,
  }));
  const dough = new THREE.Color('#f2c878');
  const sauce = new THREE.Color('#c9501f');
  const sauceDeep = new THREE.Color('#9a2f12');
  interface Strand { tube: Tube; mesh: THREE.Mesh; phase: number; rho: number; tail: number; ring: number; seed: number }
  const strands: Strand[] = [];
  for (let j = 0; j < N_STRANDS; j++) {
    const seed = hash(j * 3.7) * 100;
    const coverage = 0.62 + 0.3 * hash(j * 1.3);
    const c = new THREE.Color();
    const tube = new Tube(N_PTS, RADIAL, capProfile(N_PTS, 0.062 + 0.01 * hash(j * 5.1), 4, 0.12, seed), (s, k) => {
      const m = clamp01(noise1(s * 7 + seed) * 1.5 - 0.1) * coverage + 0.3;
      c.copy(dough).lerp(sauce, m);
      // Ip ustida sous qalinroq, ostida yupqaroq — halqa bo'ylab ham ozgina farq
      c.lerp(sauceDeep, 0.25 * m * (0.5 + 0.5 * Math.sin(k * TAU + seed)));
      return [c.r, c.g, c.b];
    }, 26);
    const mesh = new THREE.Mesh(tube.geo, noodleMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    track(tube.geo);
    scene.add(mesh);
    strands.push({ tube, mesh, phase: hash(j * 7.9), rho: hash(j * 2.3), tail: hash(j * 4.4), ring: j / N_STRANDS, seed });
  }

  // ── Ingredientlar ───────────────────────────────────────────────
  const mats = {
    tomato: track(new THREE.MeshPhysicalMaterial({ color: '#c42318', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.2, sheenColor: new THREE.Color('#ff8a6a') })),
    calyx: track(new THREE.MeshStandardMaterial({ color: '#3d6b23', roughness: 0.6 })),
    beef: track(new THREE.MeshPhysicalMaterial({ color: '#5a2716', roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.35, bumpMap: grain, bumpScale: 1.4 })),
    red: track(new THREE.MeshPhysicalMaterial({ color: '#bd2418', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06 })),
    green: track(new THREE.MeshPhysicalMaterial({ color: '#3f7d26', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 })),
    yellow: track(new THREE.MeshPhysicalMaterial({ color: '#e2a118', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 })),
    garlic: track(new THREE.MeshPhysicalMaterial({ color: '#efe3c8', roughness: 0.4, sheen: 0.6, sheenColor: new THREE.Color('#fff7e6'), clearcoat: 0.3 })),
    chili: track(new THREE.MeshPhysicalMaterial({ color: '#a8120c', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 })),
    leaf: track(new THREE.MeshStandardMaterial({ color: '#3f7a22', roughness: 0.55, side: THREE.DoubleSide })),
  };
  const geos = {
    tomato: track(tomatoGeometry()),
    calyx: track(calyxGeometry()),
    garlic: track(garlicGeometry()),
    leaf: track(leafGeometry()),
  };
  const pieces: Piece[] = [];
  const labelObj: Partial<Record<LabelKey, THREE.Object3D>> = {};
  const rnd = (i: number) => hash(i * 13.37);
  const qFrom = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  function addPiece(obj: THREE.Object3D, orbit: Piece['orbit'], rest: [number, number, number], restRot: [number, number, number], scale = 1, label?: LabelKey) {
    obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const i = pieces.length;
    scene.add(obj);
    pieces.push({
      obj,
      orbit,
      rest: new THREE.Vector3(...rest),
      restQ: qFrom(...restRot),
      spinAxis: new THREE.Vector3(rnd(i) - 0.5, rnd(i + 1) - 0.5, rnd(i + 2) - 0.5).normalize(),
      delay: rnd(i + 3) * 0.25,
      scale,
    });
    if (label) labelObj[label] = obj;
  }
  const tomato = () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geos.tomato, mats.tomato));
    const cx = new THREE.Mesh(geos.calyx, mats.calyx);
    cx.position.y = 0.24;
    g.add(cx);
    return g;
  };
  const beef = (seed: number) => new THREE.Mesh(track(beefGeometry(seed)), mats.beef);
  const strip = (mat: THREE.Material, len: number, arc: number) => new THREE.Mesh(track(stripGeometry(len, arc)), mat);
  const chili = () => {
    const n = 48;
    const t = new Tube(n, 16, (() => {
      const r = new Float32Array(n);
      for (let i = 0; i < n; i++) { const s = i / (n - 1); r[i] = 0.12 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 0.55 + 0.45)), 0.6) * (s < 0.05 ? Math.sqrt(s / 0.05) : 1); }
      return r;
    })());
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1);
      t.pts.set([Math.sin(s * 1.4) * 0.55 - 0.3, -s * 1.15 + 0.5, 0.12 * Math.sin(s * 3)], i * 3);
    }
    t.update();
    track(t.geo);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(t.geo, mats.chili));
    const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.05, 0.22, 10)), mats.calyx);
    stem.position.set(-0.32, 0.6, 0);
    stem.rotation.z = 0.4;
    g.add(stem);
    return g;
  };
  const leaf = () => new THREE.Mesh(geos.leaf, mats.leaf);

  // Orbita: a — burchak (0 = o'ng, π/2 = kameraga), r — radius, y — balandlik.
  // Yorliqli bo'laklar o'z tomonida, kameraga yaqin turadi (yorliq chizig'i ularga tegadi).
  addPiece(tomato(), { a: Math.PI - 0.45, r: 2.15, y: 0.55, bob: 0 }, [0.15, 0.98, 0.1], [0.3, 0, 0.2], 1, 'tomato');
  addPiece(tomato(), { a: 2.2, r: 2.6, y: 2.7, bob: 1 }, [-0.62, 0.82, 0.42], [-0.2, 1, 0.1]);
  addPiece(tomato(), { a: -0.9, r: 2.4, y: -1.2, bob: 2 }, [0.68, 0.72, -0.45], [0.1, 2, -0.3], 0.92);
  addPiece(beef(1), { a: Math.PI - 0.3, r: 2.3, y: -2.45, bob: 3 }, [-1.0, 0.5, -0.2], [0.1, 0.4, 0.05], 1, 'beef');
  addPiece(beef(2), { a: 1.0, r: 2.7, y: 1.2, bob: 4 }, [0.95, 0.52, 0.55], [0.05, 1.8, -0.1]);
  addPiece(beef(3), { a: 3.9, r: 2.5, y: -0.6, bob: 5 }, [-0.25, 0.75, -0.95], [-0.1, 2.6, 0.1], 0.9);
  addPiece(beef(4), { a: 2.6, r: 2.9, y: 1.8, bob: 6 }, [0.2, 0.62, 1.1], [0.1, -0.7, 0], 0.85);
  addPiece(chili(), { a: 0.4, r: 2.4, y: 2.0, bob: 7 }, [2.05, 0.18, 0.35], [Math.PI / 2, 0, 0.9], 0.9, 'chili');
  addPiece(chili(), { a: 4.6, r: 2.8, y: 3.0, bob: 8 }, [-1.9, 0.18, 0.9], [Math.PI / 2, 0, -2.2], 0.75);
  addPiece(strip(mats.red, 1.05, 1.1), { a: 0.3, r: 2.2, y: -0.25, bob: 9 }, [0.45, 1.02, 0.5], [0.15, 0.6, 0.1], 1, 'pepper');
  addPiece(strip(mats.green, 0.95, 1.3), { a: 5.5, r: 2.6, y: 0.6, bob: 10 }, [-0.55, 0.95, -0.35], [0.2, 2.1, -0.1]);
  addPiece(strip(mats.yellow, 0.9, 1.0), { a: 1.9, r: 2.5, y: -2.0, bob: 11 }, [0.0, 1.05, -0.6], [-0.1, -1.0, 0.2]);
  addPiece(strip(mats.red, 0.85, 1.4), { a: 3.4, r: 2.7, y: -3.0, bob: 12 }, [-0.9, 0.7, 0.75], [0.2, 0.3, 0]);
  addPiece(new THREE.Mesh(geos.garlic, mats.garlic), { a: 0.55, r: 2.3, y: -2.05, bob: 13 }, [1.55, 0.38, -0.9], [Math.PI / 2, 0, 0.4], 1, 'garlic');
  addPiece(new THREE.Mesh(geos.garlic, mats.garlic), { a: 4.2, r: 2.4, y: 1.5, bob: 14 }, [-1.5, 0.34, -1.1], [Math.PI / 2, 0, 2.1], 0.9);
  addPiece(new THREE.Mesh(geos.garlic, mats.garlic), { a: 2.9, r: 2.2, y: -1.4, bob: 15 }, [1.2, 0.4, 1.3], [Math.PI / 2, 0, -1.0], 0.85);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.4;
    addPiece(leaf(), { a: a * 1.3, r: 1.8 + rnd(i + 40) * 1.4, y: -3 + rnd(i + 50) * 6, bob: 16 + i }, [Math.cos(a) * (0.35 + rnd(i + 60) * 0.7), 1.0 + rnd(i + 70) * 0.15, Math.sin(a) * (0.35 + rnd(i + 60) * 0.7)], [-Math.PI / 2 + 0.3, a, 0], 0.9 + rnd(i + 80) * 0.3);
  }

  // ── Joylashuv (ekran nisbatiga qarab) ───────────────────────────
  const T = new THREE.Vector3(); // vilka tishlari uchi
  const Bc = new THREE.Vector3(); // spiral markazi
  const plateHome = new THREE.Vector3();
  let camZ = 16;
  function layout(aspect: number) {
    const wide = aspect >= 1.15;
    T.set(wide ? 2.3 : 0.6, wide ? -0.25 : 0.4, 0.6);
    Bc.set(wide ? 1.75 : 0, -0.15, 0);
    plateHome.set(0, wide ? -1.05 : -0.6, 0);
    camZ = wide ? 16 : 16 * Math.min(2.1, 1.25 / aspect + 0.35);
    const m = new THREE.Matrix4().makeBasis(forkE1, forkU, forkE2);
    m.setPosition(T);
    forkRest.copy(m);
  }

  // ── Holat funksiyalari ──────────────────────────────────────────
  const vA = new THREE.Vector3(), vM = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vP = new THREE.Vector3();
  const plateM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  let time = 0;
  const idle = opts.reduced ? 0 : 1;

  /** p=0: vilkaga o'ralgan (yuqori uchi) va osilib turgan dumi. */
  function stateA(out: THREE.Vector3, st: Strand, s: number) {
    const COIL = 0.6;
    const turns = 3.1 + st.rho * 0.6;
    const r = 0.5 + 0.13 * st.rho;
    const a0 = st.phase * TAU;
    const coilPt = (a: number) => {
      const along = lerp(1.38, 0.18, a) + 0.05 * Math.sin(a * 9 + st.seed);
      const ang = a0 + a * TAU * turns;
      const rr = r + 0.05 * Math.sin(a * 13 + st.seed);
      return out.set(Math.cos(ang) * rr, along, Math.sin(ang) * rr).applyMatrix4(forkRest);
    };
    if (s <= COIL) return coilPt(s / COIL);
    const b = (s - COIL) / (1 - COIL);
    coilPt(1);
    const len = 0.6 + st.tail * 3.4;
    const sway = idle * Math.sin(time * 1.15 + st.seed) * 0.12 * b * b;
    out.x += Math.sin(b * 2.6 + st.seed) * 0.28 * b + sway - 0.15 * b;
    out.y -= len * b * (1 - 0.18 * b);
    out.z += 0.18 * Math.sin(b * 3.1 + st.seed * 0.7) * b;
    return out;
  }
  /** A→B oralig'i: vilka uchidan pastga oqayotgan, bo'shroq eshilgan ip. */
  function stateM1(out: THREE.Vector3, st: Strand, s: number) {
    const ang = st.phase * TAU + s * TAU * 1.3;
    const r = 0.3 + 0.25 * st.rho;
    return out.set(lerp(T.x, Bc.x, 0.55) + Math.cos(ang) * r, T.y + 1.4 - s * 7.6, Math.sin(ang) * r);
  }
  /** p=1: uzun eshilgan spiral (lenta). */
  function stateB(out: THREE.Vector3, st: Strand, s: number) {
    const spin = state.spin * 2.6 + idle * time * 0.06;
    const ang = (st.phase - 0.5) * 1.25 + s * TAU * 2.1 + spin;
    const r = 0.55 + 0.8 * st.rho + 0.07 * Math.sin(s * 11 + st.seed);
    return out.set(Bc.x + Math.cos(ang) * r, Bc.y + 3.45 - s * 7.1 + 0.08 * Math.sin(s * 7 + st.seed), Math.sin(ang) * r);
  }
  /** p=2: likopchadagi in (likopcha koordinatalarida, keyin dunyo koordinatalariga). */
  function stateC(out: THREE.Vector3, st: Strand, s: number) {
    const r = lerp(0.18, 1.9, Math.pow(s, 0.85)) + 0.16 * (st.rho - 0.5) + 0.05 * Math.sin(s * 19 + st.seed);
    const ang = st.ring * TAU + (1 - s) * TAU * 2.4 + 0.3 * Math.sin(s * 5 + st.seed);
    const h = 0.12 + 0.82 * Math.max(0, 1 - Math.pow(r / 2.0, 2)) + 0.07 * st.rho + 0.04 * Math.sin(s * 23 + st.seed);
    return out.set(Math.cos(ang) * r, h, Math.sin(ang) * r).applyMatrix4(plateM);
  }

  function updatePlate(t2: number) {
    const rise = easeOutExpo(window01(t2, 0, 0.55));
    plate.visible = t2 > 0.001;
    plate.position.set(plateHome.x, lerp(-9, plateHome.y, rise), plateHome.z);
    plate.rotation.set(0.98, 0, 0);
    plate.rotateY(lerp(-0.9, 0, easeInOut(window01(t2, 0, 0.95))));
    plate.updateMatrixWorld();
    plateM.copy(plate.matrixWorld);
  }

  function updateStrands() {
    const p = state.p;
    const t1 = clamp01(p);
    const t2 = clamp01(p - 1);
    for (const st of strands) {
      const pts = st.tube.pts;
      for (let i = 0; i < N_PTS; i++) {
        const s = i / (N_PTS - 1);
        if (p <= 1) {
          // Pastki uchi birinchi bo'lib sirpanadi, yuqorisi vilkadan oxirida chiqadi
          const w = easeInOut(window01(t1, 0.42 * (1 - s), 0.42 * (1 - s) + 0.58));
          if (w <= 0) stateA(vP, st, s);
          else if (w >= 1) stateB(vP, st, s);
          else bez(vP, stateA(vA, st, s), stateM1(vM, st, s), stateB(vB, st, s), w);
        } else {
          // Spiralning pastki uchi likopchaga birinchi tushadi va tashqi halqani hosil qiladi
          const d = 0.1 + 0.5 * (1 - s);
          const w = easeInOut(window01(t2, d, d + 0.4));
          if (w <= 0) stateB(vP, st, s);
          else {
            stateC(vC, st, s);
            if (w >= 1) vP.copy(vC);
            else {
              stateB(vB, st, s);
              vM.copy(vB).lerp(vC, 0.5);
              vM.y = Math.max(vB.y, vC.y) + 0.8;
              bez(vP, vB, vM, vC, w);
            }
          }
        }
        pts[i * 3] = vP.x; pts[i * 3 + 1] = vP.y; pts[i * 3 + 2] = vP.z;
      }
      st.tube.update();
    }
  }

  const orbitQ = new THREE.Quaternion();
  function updatePieces() {
    const p = state.p;
    const t1 = clamp01(p);
    const t2 = clamp01(p - 1);
    pieces.forEach((pc, i) => {
      const o = pc.orbit;
      // Orbitadagi joyi va aylanishi
      const a = o.a + state.spin * 0.55 + idle * time * 0.035;
      vB.set(Bc.x + Math.cos(a) * o.r, Bc.y + o.y + idle * Math.sin(time * 0.8 + o.bob) * 0.09, Math.sin(a) * o.r);
      orbitQ.setFromAxisAngle(pc.spinAxis, 0.6 + o.bob + state.spin * 1.6 + idle * time * 0.18);
      // A→B: spiral ichidan portlab chiqadi
      const e = window01(t1, 0.5 + pc.delay * 0.6, 0.98);
      const out = easeOutExpo(e);
      vA.set(Bc.x, Bc.y + o.y * 0.35, 0);
      vP.copy(vA).lerp(vB, out);
      let sc = e <= 0 ? 0 : easeOutBack(Math.min(1, e * 1.4));
      tmpQ.copy(orbitQ);
      // B→C: yoy bo'ylab likopchaga qo'nadi
      if (t2 > 0) {
        const d = 0.32 + pc.delay * 1.2 + (i % 5) * 0.03;
        const w = easeInOut(window01(t2, d, d + 0.38));
        if (w > 0) {
          vC.copy(pc.rest).applyMatrix4(plateM);
          vM.copy(vB).lerp(vC, 0.5);
          vM.y = Math.max(vB.y, vC.y) + 1.6;
          bez(vP, vB, vM, vC, w);
          const plateQ = new THREE.Quaternion().setFromRotationMatrix(plateM).multiply(pc.restQ);
          tmpQ.slerp(plateQ, w);
          sc = lerp(sc, 1, w);
        }
      }
      pc.obj.position.copy(vP);
      pc.obj.quaternion.copy(tmpQ);
      pc.obj.scale.setScalar(Math.max(0.0001, sc * pc.scale));
      pc.obj.visible = sc > 0.001;
    });
  }

  function updateFork() {
    const t1 = clamp01(state.p);
    // Ugra sirpanib tushayotganda vilka yuqoriga, o'ng tomonga chiqib ketadi
    const k = easeInOut(window01(t1, 0.08, 0.72));
    fork.visible = k < 0.999;
    fork.matrixAutoUpdate = false;
    const m = fork.matrix.copy(forkRest);
    const lift = new THREE.Vector3().copy(forkU).multiplyScalar(k * 7.5);
    lift.y += idle * Math.sin(time * 0.9) * 0.04 * (1 - k);
    m.premultiply(new THREE.Matrix4().makeTranslation(lift.x, lift.y, lift.z));
    fork.matrixWorldNeedsUpdate = true;
  }

  // ── Kamera va sichqoncha ────────────────────────────────────────
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const look = new THREE.Vector3();
  function updateCamera() {
    pointer.sx += (pointer.x - pointer.sx) * 0.06;
    pointer.sy += (pointer.y - pointer.sy) * 0.06;
    const p = state.p;
    const dolly = camZ - 0.9 * easeInOut(clamp01(p - 1));
    camera.position.set(pointer.sx * 0.9, 0.3 - pointer.sy * 0.5, dolly);
    look.set(pointer.sx * 0.15, -0.1 * clamp01(p - 1), 0);
    camera.lookAt(look);
  }

  // ── Yorliqlar (2-bob) ───────────────────────────────────────────
  const labels = {} as Record<LabelKey, LabelPoint>;
  const proj = new THREE.Vector3();
  function project(v: THREE.Vector3, out: LabelPoint) {
    proj.copy(v).project(camera);
    out.x = (proj.x + 1) * 0.5 * canvas.clientWidth;
    out.y = (1 - proj.y) * 0.5 * canvas.clientHeight;
  }
  const noodleAnchor = new THREE.Vector3();
  function updateLabels() {
    if (!opts.onFrame) return;
    for (const k of ['tomato', 'beef', 'chili', 'pepper', 'garlic'] as const) {
      const o = labelObj[k];
      labels[k] ??= { x: 0, y: 0 };
      if (o) project(o.position, labels[k]);
    }
    // Ugra: spiral yuqori qismidagi eng chapdagi ip nuqtasi (yorliq haqiqiy ipga tegadi)
    const iA = Math.round(N_PTS * 0.2) * 3;
    let best = Infinity;
    for (const st of strands) {
      const x = st.tube.pts[iA]!;
      if (x < best && st.tube.pts[iA + 2]! > -0.2) { best = x; noodleAnchor.set(x, st.tube.pts[iA + 1]!, st.tube.pts[iA + 2]!); }
    }
    labels.noodles ??= { x: 0, y: 0 };
    project(noodleAnchor, labels.noodles);
    opts.onFrame(labels);
  }

  // ── Kadr sikli ──────────────────────────────────────────────────
  let active = true;
  let raf = 0;
  let last = performance.now();
  let lastP = -1, lastSpin = -1;
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    if (!active) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    const p = state.p;
    // Holat o'zgarmasa va harakatsiz rejim bo'lsa — qayta chizmaymiz
    const moving = idle > 0 || p !== lastP || state.spin !== lastSpin || Math.abs(pointer.x - pointer.sx) + Math.abs(pointer.y - pointer.sy) > 1e-4;
    if (!moving) return;
    lastP = p; lastSpin = state.spin;
    updatePlate(clamp01(p - 1));
    updateFork();
    updateStrands();
    updatePieces();
    updateCamera();
    renderer.render(scene, camera);
    updateLabels();
  }

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    layout(camera.aspect);
    camera.updateProjectionMatrix();
    lastP = -1;
  }
  resize();
  raf = requestAnimationFrame(frame);

  return {
    setPointer(nx, ny) { pointer.x = nx; pointer.y = ny; },
    setActive(on) { active = on; if (on) lastP = -1; },
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.geometry) m.geometry.dispose();
      });
      for (const d of disposables) d.dispose();
    },
  };
}
