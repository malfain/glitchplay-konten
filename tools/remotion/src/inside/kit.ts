// Shared 3D kit for the anatomy cutaways (AnatomiPixel3D = the bespoke choking episode, Inside3D = the generic
// data-driven "Glitchplay Inside" episodes). Moved here unchanged from AnatomiPixel3D.tsx so both render the same:
// 2D-layout → 3D mapping, procedural PBR textures, materials, geometry helpers, the body profile loft, the hospital
// room (instanced tiles, planar floor reflection, volumetric lamp cone with dust), a jointed hand, and the post chain
// (selective emissive bloom → output → colour grade, optional palette quantise).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { BODY, io, lerp, rnd, type P } from "../AnatomiPixel";

export const W = 1080;
export const H = 1920;
export const K = 40; // 2D layout pixels per 3D unit
export const FOV = 30;
export const FLOOR_Y = (440 - 860) / K;
export const v3 = (x: number, y: number, zz = 0) => new THREE.Vector3((x - 176) / K, (440 - y) / K, zz);
export const v2 = (p: P) => new THREE.Vector2((p[0] - 176) / K, (440 - p[1]) / K);

// ---------- procedural textures ----------
export const hash = (x: number, y: number, s: number) => { const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
const vnoise = (x: number, y: number, s: number, period: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf2 = x - xi, yf = y - yi;
  const w = (a: number) => ((a % period) + period) % period;
  const u = xf2 * xf2 * (3 - 2 * xf2), v = yf * yf * (3 - 2 * yf);
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export const fbm = (x: number, y: number, s: number, period: number) => {
  let f = 0, amp = 0.5, fr = 1;
  for (let o = 0; o < 4; o++) { f += amp * vnoise(x * fr, y * fr, s + o, period * fr); amp *= 0.5; fr *= 2; }
  return f;
};
export const SZ = 256;
export const canvasTex = (draw: (ctx: CanvasRenderingContext2D, img: ImageData) => void, srgb: boolean, repeat = 1) => {
  const c = document.createElement("canvas"); c.width = SZ; c.height = SZ;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(SZ, SZ);
  draw(ctx, img);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
export const heightToNormal = (hf: (x: number, y: number) => number, strength: number, repeat = 1) => {
  const hgt = new Float32Array(SZ * SZ);
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) hgt[y * SZ + x] = hf(x / SZ, y / SZ);
  return canvasTex((ctx, img) => {
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
      const l = hgt[y * SZ + ((x + SZ - 1) % SZ)], r = hgt[y * SZ + ((x + 1) % SZ)], u = hgt[((y + SZ - 1) % SZ) * SZ + x], d = hgt[((y + 1) % SZ) * SZ + x];
      const nx = (l - r) * strength, ny = (u - d) * strength, nz = 1;
      const len = Math.hypot(nx, ny, nz), i = (y * SZ + x) * 4;
      img.data[i] = (nx / len * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / len * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / len * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, false, repeat);
};
export const colorNoise = (base: string, var1: string, scale: number, s: number, repeat = 1) => {
  const a = new THREE.Color(base), b = new THREE.Color(var1);
  return canvasTex((ctx, img) => {
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
      const n = fbm(x / SZ * scale, y / SZ * scale, s, scale);
      const c = a.clone().lerp(b, Math.min(1, Math.max(0, (n - 0.35) * 2.2))), i = (y * SZ + x) * 4;
      img.data[i] = c.r * 255; img.data[i + 1] = c.g * 255; img.data[i + 2] = c.b * 255; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, true, repeat);
};

export type Tex = ReturnType<typeof makeTextures>;
export const makeTextures = () => ({
  fiber: heightToNormal((x, y) => fbm(x * 3, y * 28, 1, 3) * 0.7 + fbm(x * 12, y * 12, 9, 12) * 0.3, 6, 2),
  pore: heightToNormal((x, y) => fbm(x * 10, y * 10, 3, 10) * 0.5 + (hash(Math.floor(x * 90), Math.floor(y * 90), 5) > 0.93 ? -0.25 : 0), 5, 2),
  bump: heightToNormal((x, y) => fbm(x * 8, y * 8, 7, 8), 5, 1),
  weave: heightToNormal((x, y) => (Math.sin(x * 2 * Math.PI * 48) * 0.5 + 0.5) * ((Math.floor(y * 48) % 2) ? 1 : 0.4) + (Math.sin(y * 2 * Math.PI * 48) * 0.5 + 0.5) * 0.4, 3, 3),
  tissueCol: colorNoise("#c9484c", "#f09a90", 6, 2),
  boneCol: colorNoise("#e9dcbc", "#bda57a", 10, 4),
  floorCol: canvasTex((ctx) => {
    ctx.fillStyle = "#16302f"; ctx.fillRect(0, 0, SZ, SZ);
    const r = rnd(3);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const l = 0.85 + r() * 0.15; ctx.fillStyle = `rgb(${Math.round(150 * l)},${Math.round(178 * l)},${Math.round(172 * l)})`; ctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
  }, true, 14),
  floorRough: canvasTex((ctx, img) => {
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) { const grout = x % 64 < 2 || y % 64 < 2; const n = fbm(x / SZ * 8, y / SZ * 8, 11, 8); const v = grout ? 230 : 60 + n * 90; const i = (y * SZ + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }, false, 14),
});

// ---------- materials ----------
export const CLIP = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)]; // keep the far half (z <= 0): the sagittal cut
export const makeMaterials = (T: Tex) => {
  const wet = (color: string, sheen = "#ffb7aa", clip = false) => new THREE.MeshPhysicalMaterial({
    color, map: T.tissueCol, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.24, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(sheen),
    normalMap: T.fiber, normalScale: new THREE.Vector2(0.45, 0.45), emissive: new THREE.Color(color).multiplyScalar(0.12), clippingPlanes: clip ? CLIP : [],
  });
  const bone = (clip = true) => new THREE.MeshPhysicalMaterial({ color: "#efe3c6", map: T.boneCol, roughness: 0.78, normalMap: T.pore, normalScale: new THREE.Vector2(0.7, 0.7), clearcoat: 0.15, clippingPlanes: clip ? CLIP : [] });
  const cartilage = (clip = true) => new THREE.MeshPhysicalMaterial({ color: "#f2dcb8", roughness: 0.3, clearcoat: 0.8, sheen: 0.6, sheenColor: new THREE.Color("#fff1d6"), transparent: true, opacity: 0.86, emissive: new THREE.Color("#7a4a2a").multiplyScalar(0.25), normalMap: T.bump, normalScale: new THREE.Vector2(0.2, 0.2), clippingPlanes: clip ? CLIP : [] });
  const skin = (color = "#e3a47e") => new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, sheen: 0.7, sheenColor: new THREE.Color("#ffd0b0"), sheenRoughness: 0.5, normalMap: T.pore, normalScale: new THREE.Vector2(0.25, 0.25), clearcoat: 0.1, emissive: new THREE.Color("#5a1e10").multiplyScalar(0.18) });
  const cap = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.BackSide, clippingPlanes: CLIP, emissive: new THREE.Color(color).multiplyScalar(0.28), normalMap: T.bump, normalScale: new THREE.Vector2(0.3, 0.3) });
  return {
    wet, bone, cartilage, skin, cap,
    inner: new THREE.MeshPhysicalMaterial({ color: "#4a1018", roughness: 0.42, clearcoat: 0.7, normalMap: T.fiber, normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.BackSide, emissive: new THREE.Color("#2a0408") }),
    fabric: (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.92, sheen: 1, sheenColor: new THREE.Color(color).offsetHSL(0, 0, 0.25), sheenRoughness: 0.6, normalMap: T.weave, normalScale: new THREE.Vector2(0.5, 0.5) }),
    metal: new THREE.MeshPhysicalMaterial({ color: "#b8c4c6", metalness: 1, roughness: 0.28, clearcoat: 0.4 }),
    darkMetal: new THREE.MeshPhysicalMaterial({ color: "#3b4749", metalness: 0.8, roughness: 0.4 }),
    hair: new THREE.MeshPhysicalMaterial({ color: "#2a1a10", roughness: 0.55, sheen: 1, sheenColor: new THREE.Color("#7a5a40"), normalMap: T.fiber, normalScale: new THREE.Vector2(1, 1) }),
    vessel: new THREE.MeshPhysicalMaterial({ color: "#b3242e", roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.38, depthWrite: false }),
    rbc: new THREE.MeshPhysicalMaterial({ color: "#d4262c", roughness: 0.35, clearcoat: 0.6, emissive: new THREE.Color("#6a0508") }),
    glowCart: new THREE.MeshPhysicalMaterial({ color: "#ffe7bf", roughness: 0.3, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color("#fff3dc"), emissive: new THREE.Color("#a86c38").multiplyScalar(0.5), clippingPlanes: CLIP }),
    glow: (hex: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false }),
  };
};
export type Mats = ReturnType<typeof makeMaterials>;

// ---------- geometry helpers ----------
export const shapeOf = (pts: P[]) => {
  const s = new THREE.Shape();
  const v = pts.map(v2);
  s.moveTo(v[0].x, v[0].y);
  s.splineThru([...v.slice(1), v[0]]);
  return s;
};
export const slab = (pts: P[], z0: number, depth: number, bevel: number) => {
  const g = new THREE.ExtrudeGeometry(shapeOf(pts), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 5, curveSegments: 14, steps: 1 });
  g.translate(0, 0, z0);
  return g;
};
// front material clipped at the cut + a back-face "cap" so the cut reads as a solid section
export const sect = (g: THREE.BufferGeometry, front: THREE.Material, capMat: THREE.Material) => {
  const grp = new THREE.Group();
  const a = new THREE.Mesh(g, front), b = new THREE.Mesh(g, capMat);
  a.castShadow = true;
  grp.add(a, b);
  return grp;
};
export const curve = (pts: P[], zz: number | number[]) => new THREE.CatmullRomCurve3(pts.map((p, i) => v3(p[0], p[1], Array.isArray(zz) ? zz[i] : zz)));
export const yAxis = new THREE.Vector3(0, 1, 0);
export const pointInPoly = (x: number, y: number, poly: P[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

// recursive branching tubes (bronchi, vessels)
export const tree = (start: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number, rng: () => number, out: THREE.BufferGeometry[], zSpread = 0.15) => {
  const end = start.clone().addScaledVector(dir, len);
  const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3((rng() - 0.5) * len * 0.3, (rng() - 0.5) * len * 0.3, (rng() - 0.5) * zSpread));
  const c = new THREE.QuadraticBezierCurve3(start, mid, end);
  out.push(new THREE.TubeGeometry(c, 6, r, 6, false));
  if (depth <= 0) return;
  for (const sgn of [-1, 1]) {
    const a = sgn * (0.35 + rng() * 0.4);
    const nd = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), a).add(new THREE.Vector3(0, 0, (rng() - 0.5) * zSpread)).normalize();
    tree(end, nd, len * (0.68 + rng() * 0.12), r * 0.7, depth - 1, rng, out, zSpread);
  }
};

// body profile (front / back x at a given y) from the 2D silhouette
const FRONT: P[] = BODY.slice(0, 40);
const BACK: P[] = [[160, 36], ...BODY.slice(40).reverse()];
const xAt = (poly: P[], y: number) => {
  if (y <= poly[0][1]) return poly[0][0];
  for (let i = 1; i < poly.length; i++) if (y <= poly[i][1]) return lerp(poly[i - 1][0], poly[i][0], (y - poly[i - 1][1]) / (poly[i][1] - poly[i - 1][1]));
  return poly[poly.length - 1][0];
};
const WM: P[] = [[36, 0.85], [135, 0.85], [160, 0.95], [185, 1.0], [212, 1.6], [240, 1.5], [300, 1.35], [370, 1.3], [420, 1.5], [460, 1.5]];
const wmAt = (y: number) => { for (let i = 1; i < WM.length; i++) if (y <= WM[i][0]) return lerp(WM[i - 1][1], WM[i][1], io((y - WM[i - 1][0]) / (WM[i][0] - WM[i - 1][0]))); return 1.5; };
export type Prof = (y: number) => { c: number; a: number; w: number; zc: number };
export const loft = (y0: number, y1: number, step: number, prof: Prof, th0: number, th1: number, segs: number, scale = 1) => {
  const rows = Math.ceil((y1 - y0) / step) + 1;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let r = 0; r < rows; r++) {
    const y = Math.min(y1, y0 + r * step);
    const { c, a, w, zc } = prof(y);
    for (let j = 0; j <= segs; j++) {
      const th = th0 + ((th1 - th0) * j) / segs;
      const x = c + a * scale * Math.cos(th), zz = zc - w * scale * Math.sin(th);
      pos.push((x - 176) / K, (440 - y) / K, zz);
      uv.push(j / segs * 2, (y - y0) / 60);
    }
  }
  for (let r = 0; r < rows - 1; r++) for (let j = 0; j < segs; j++) {
    const a = r * (segs + 1) + j, b = a + segs + 1;
    if (th1 > th0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
export const torsoProf: Prof = (y) => {
  const xf2 = xAt(FRONT, y), xb = xAt(BACK, y);
  const a = Math.max(0.01, (xf2 - xb) / 2);
  return { c: (xf2 + xb) / 2, a, w: (a * wmAt(y)) / K, zc: 0 };
};
const LEG: [number, number, number][] = [[430, 214, 136], [520, 210, 148], [640, 199, 166], [760, 197, 168], [850, 193, 176]];
export const legProf = (zc: number): Prof => (y) => {
  let i = 1; while (i < LEG.length - 1 && y > LEG[i][0]) i++;
  const u = Math.max(0, Math.min(1, (y - LEG[i - 1][0]) / (LEG[i][0] - LEG[i - 1][0])));
  const xf2 = lerp(LEG[i - 1][1], LEG[i][1], u), xb = lerp(LEG[i - 1][2], LEG[i][2], u);
  const a = (xf2 - xb) / 2;
  return { c: (xf2 + xb) / 2, a, w: (a * 0.92) / K, zc };
};

// cut-face texture: skin / fat / muscle bands with a transparent interior (drawn from the 2D silhouette)
export const CUT_X0 = 100, CUT_Y0 = 30, CUT_W = 150, CUT_H = 440, CUT_S = 6;
export const cutFaceTexture = () => {
  const c = document.createElement("canvas"); c.width = CUT_W * CUT_S; c.height = CUT_H * CUT_S;
  const ctx = c.getContext("2d")!;
  ctx.scale(CUT_S, CUT_S); ctx.translate(-CUT_X0, -CUT_Y0);
  const body = () => { ctx.beginPath(); BODY.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
  ctx.save(); body(); ctx.clip();
  const layers: [number, string, number[]][] = [[20, "#7a1c27", []], [18, "#9d2832", [2, 1]], [16, "#781c27", []], [14, "#c43e44", [1, 3]], [12, "#8d2430", []], [10, "#cfa54f", []], [8, "#ecd389", [2, 2]], [6, "#cfa54f", []], [4, "#b9724f", []], [2, "#da9b75", []]];
  ctx.lineJoin = "round";
  for (const [w, col, d] of layers) { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.setLineDash(d); body(); ctx.stroke(); }
  ctx.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};

// ---------- hospital room: instanced wall tiles, gas panel, ceiling panels, curtain, IV pole, planar mirror floor,
// surgical lamp with a volumetric light cone + dust, and the light rig. Everything is added to `root` (the lights
// directly, so a caller can hide the room and still use them). `rng` is shared with the caller: same call order.
export const LAMP_POS = v3(232, -95, 2.6), LAMP_AIM = v3(186, 260, 0);
export const buildRoom = (root: THREE.Group, T: Tex, M: Mats, pixel: boolean, rng: () => number) => {
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  const room = new THREE.Group(); root.add(room);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: "#0b1c1d", roughness: 0.9 }));
  wall.position.set(0, 4, -7.2); room.add(wall);
  // wall tiles (instanced)
  const tileG = new RoundedBoxGeometry(0.96, 0.96, 0.08, 2, 0.04);
  const tileM = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.25, clearcoat: 0.8, normalMap: T.bump, normalScale: new THREE.Vector2(0.08, 0.08) });
  const NX = 30, NY = 30;
  const tiles = new THREE.InstancedMesh(tileG, tileM, NX * NY);
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const k = i * NY + j;
    mtx.makeTranslation(-14 + i, FLOOR_Y + 0.5 + j, -7.1);
    tiles.setMatrixAt(k, mtx);
    const base = j < 12 ? new THREE.Color("#1d4b48") : new THREE.Color("#2a6460");
    tiles.setColorAt(k, col.copy(base).offsetHSL(0, 0, (rng() - 0.5) * 0.04));
  }
  tiles.receiveShadow = true;
  room.add(tiles);
  // wall rail + gas panel
  const rail = new THREE.Mesh(new THREE.BoxGeometry(40, 0.3, 0.25), M.metal); rail.position.set(0, (440 - 330) / K, -6.9); room.add(rail);
  const panel = new THREE.Mesh(new RoundedBoxGeometry(3, 0.45, 0.25, 2, 0.06), M.darkMetal); panel.position.set(-5.4, (440 - 292) / K, -6.85); room.add(panel);
  ["#3be27c", "#ffd43c", "#ff5a4a"].forEach((h, i) => { const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), M.glow(h, 4)); l.position.set(-6.4 + i * 0.3, (440 - 292) / K, -6.7); room.add(l); });
  // ceiling light panels (instanced, emissive)
  const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.08, 1.0), M.glow("#dff6f0", 3.2), 12);
  for (let i = 0; i < 12; i++) { mtx.makeTranslation(-9 + (i % 4) * 6, 17.5, -5 + Math.floor(i / 4) * 5); lights.setMatrixAt(i, mtx); }
  room.add(lights);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: "#0a1617", roughness: 0.9 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 17.6, 0); room.add(ceil);
  // curtain (folded plane)
  const curG = new THREE.PlaneGeometry(7, 26, 120, 4);
  const cp = curG.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 4.2) * 0.25 + Math.sin(cp.getX(i) * 1.3) * 0.15);
  curG.computeVertexNormals();
  const curtain = new THREE.Mesh(curG, M.fabric("#2f7a72")); curtain.position.set(7.6, 3.5, -5.5); curtain.rotation.y = -0.35; room.add(curtain);
  // IV pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 24, 10), M.metal); pole.position.set(-6, 1.5, -3.5); room.add(pole);
  const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.7, 4, 12), new THREE.MeshPhysicalMaterial({ color: "#dff2ee", roughness: 0.1, transparent: true, opacity: 0.55, clearcoat: 1 }));
  bag.position.set(-6, 12.2, -3.5); room.add(bag);
  // floor: planar mirror under a glossy, slightly rough tile layer (reflection visible but softened)
  const rs = pixel ? 384 : 1024;
  const mirror = new Reflector(new THREE.PlaneGeometry(60, 40), { textureWidth: rs, textureHeight: Math.round(rs * 1.4), color: 0x8a9c9a, clipBias: 0.003 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = FLOOR_Y; room.add(mirror);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshPhysicalMaterial({ map: T.floorCol, roughnessMap: T.floorRough, roughness: 0.6, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.72 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y + 0.004; floor.receiveShadow = true; room.add(floor);

  // ---- surgical lamp + volumetric cone + dust ----
  const lampPos = LAMP_POS, lampAim = LAMP_AIM;
  const lamp = new THREE.Group(); lamp.position.copy(lampPos); lamp.lookAt(lampAim); root.add(lamp);
  const lampHead = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.6, 40, 1, true), M.darkMetal); lampHead.rotation.x = Math.PI / 2; lamp.add(lampHead);
  const lampDisc = new THREE.Mesh(new THREE.CircleGeometry(1.45, 40), M.glow("#fff3df", 6)); lampDisc.position.z = 0.28; lamp.add(lampDisc);
  const armM = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 10), M.metal); armM.position.set(lampPos.x - 1.5, lampPos.y + 3, lampPos.z - 1); armM.rotation.z = 0.5; root.add(armM);
  const spot = new THREE.SpotLight("#ffe9cf", 140, 40, 0.42, 0.7, 1.6);
  spot.position.copy(lampPos); spot.target.position.copy(lampAim); spot.castShadow = true;
  spot.shadow.mapSize.set(pixel ? 512 : 1024, pixel ? 512 : 1024); spot.shadow.bias = -0.0004;
  root.add(spot, spot.target);
  const coneLen = lampPos.distanceTo(new THREE.Vector3(lampAim.x, FLOOR_Y, lampAim.z)) * 1.05;
  const vol = volumeCone(coneLen, Math.tan(0.2) * coneLen, "#ffe2bd", 0.32);
  const coneGrp = new THREE.Group(); coneGrp.position.copy(lampPos); coneGrp.lookAt(lampAim); root.add(coneGrp);
  coneGrp.add(vol.cone);
  const DUST = 380;
  const dustPos = new Float32Array(DUST * 3), dustSeed: number[] = [];
  for (let i = 0; i < DUST; i++) dustSeed.push(rng(), rng(), rng());
  const dustG = new THREE.BufferGeometry(); dustG.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustG, new THREE.PointsMaterial({ color: new THREE.Color("#fff1d8").multiplyScalar(1.6), size: pixel ? 0.05 : 0.035, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  coneGrp.add(dust);

  // other lights
  const hemi = new THREE.HemisphereLight("#6fc2b6", "#2a1214", 1.1); root.add(hemi);
  const rim = new THREE.DirectionalLight("#4fd8c6", 1.4); rim.position.set(-8, 6, -6); root.add(rim);
  const fill = new THREE.DirectionalLight("#ffd9b8", 1.5); fill.position.set(7, 4, 12); root.add(fill);
  const amb = new THREE.AmbientLight("#203838", 0.25); root.add(amb);

  const update = (t: number) => {
    vol.mat.uniforms.uTime.value = t;
    for (let i = 0; i < DUST; i++) {
      const [a, r, h2] = [dustSeed[i * 3] * 6.283 + t * 0.05 * (dustSeed[i * 3 + 1] - 0.5), Math.sqrt(dustSeed[i * 3 + 1]), dustSeed[i * 3 + 2]];
      const along = ((h2 + t * 0.012 * (0.5 + dustSeed[i * 3])) % 1) * coneLen * 0.95 + 0.4;
      const rad = Math.tan(0.2) * along * r * 0.9;
      dustPos[i * 3] = Math.cos(a) * rad + Math.sin(t * 0.7 + i) * 0.05; dustPos[i * 3 + 1] = Math.sin(a) * rad; dustPos[i * 3 + 2] = along;
    }
    dustG.attributes.position.needsUpdate = true;
  };
  return { room, lamp, armM, coneGrp, spot, hemi, rim, fill, amb, update };
};

// volumetric light cone (additive, noise shafts + haze, fades near the camera); apex at the group origin, pointing +z
export const volumeCone = (len: number, radius: number, color: string, strength: number) => {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uLen: { value: len }, uK: { value: strength } },
    vertexShader: `varying vec3 vLocal; varying vec3 vN; varying vec3 vView;
      void main(){ vLocal = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vView = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uLen; uniform float uK; varying vec3 vLocal; varying vec3 vN; varying vec3 vView;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        float ax = clamp(0.5 - vLocal.y / uLen, 0.0, 1.0);      // 0 at the lamp, 1 at the floor
        float rim = pow(abs(dot(normalize(vN), normalize(vView))), 1.3); // thicker through the middle of the cone
        float shafts = 0.55 + 0.45 * n3(vec3(atan(vLocal.x, vLocal.z) * 3.0, ax * 2.0 - uTime * 0.05, uTime * 0.07));
        float haze = 0.7 + 0.3 * n3(vLocal * 0.6 + vec3(0.0, uTime * 0.12, 0.0));
        float near = smoothstep(2.0, 9.0, length(vView));          // fade out where the camera sits inside the beam
        float a = rim * shafts * haze * near * smoothstep(0.0, 0.08, ax) * (1.0 - ax * 0.6) * uK;
        gl_FragColor = vec4(uColor * a, a);
      }`,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, len, 64, 1, true), mat);
  // ConeGeometry points +y with its apex at +len/2; aim the apex at the group origin, opening along +z
  cone.rotation.x = -Math.PI / 2; cone.position.z = len / 2;
  return { cone, mat };
};

// ---------- rig helpers: tapered limb segments, 2-bone IK, a jointed hand ----------
export const limb = (r0: number, r1: number, m: THREE.Material) => { const g = new THREE.CylinderGeometry(r1, r0, 1, 14, 1); g.translate(0, 0.5, 0); const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; return mesh; };
export const joint = (r: number, m: THREE.Material) => new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m);
export const segTo = (mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) => { mesh.position.copy(a); const d = b.clone().sub(a); mesh.quaternion.setFromUnitVectors(yAxis, d.clone().normalize()); mesh.scale.set(1, d.length(), 1); };
export const ik = (S: THREE.Vector3, Hh: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) => {
  const d = Hh.clone().sub(S); const dist = Math.min(d.length(), l1 + l2 - 0.001);
  const dir = d.normalize();
  const a = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const along = l1 * a, up = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const side = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return { E: S.clone().addScaledVector(dir, along).addScaledVector(side, up), Hc: S.clone().addScaledVector(dir, dist) };
};
// hand: palm + 4 fingers (2 segments each) + thumb; curl 0 = flat palm-heel, 1 = fist
export const makeHand = (skinMat: THREE.Material) => {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.46, 0.17, 3, 0.07), skinMat); palm.castShadow = true; g.add(palm);
  const fingers: { a: THREE.Group; b: THREE.Group }[] = [];
  for (let i = 0; i < 4; i++) {
    const a = new THREE.Group(); a.position.set(-0.15 + i * 0.1, 0.23, 0); g.add(a);
    const s1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 8), skinMat); s1.position.y = 0.09; a.add(s1);
    const b = new THREE.Group(); b.position.y = 0.19; a.add(b);
    const s2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.11, 4, 8), skinMat); s2.position.y = 0.075; b.add(s2);
    fingers.push({ a, b });
  }
  const th = new THREE.Group(); th.position.set(0.22, -0.02, 0.04); g.add(th);
  const ts = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.16, 4, 8), skinMat); ts.position.y = 0.1; th.add(ts);
  const setCurl = (c: number) => { fingers.forEach((f) => { f.a.rotation.x = c * 1.5; f.b.rotation.x = c * 1.7; }); th.rotation.z = -0.5 - c * 0.5; th.rotation.x = c * 0.9; };
  return { g, setCurl };
};
export const qLook = (fwd: THREE.Vector3, up: THREE.Vector3) => { const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), fwd, up); return new THREE.Quaternion().setFromRotationMatrix(m); };

// ---------- post: grade + optional pixel quantise ----------
export const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) }, uGrain: { value: 0.035 }, uCA: { value: 1 }, uTint: { value: new THREE.Vector3(0, 0, 0) } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uGrain; uniform float uCA; uniform vec3 uTint; varying vec2 vUv;
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      vec2 off = d * r2 * 0.018 * uCA;
      vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      vec3 lift = vec3(0.012, 0.026, 0.03), gamma = vec3(0.97, 1.0, 1.02), gain = vec3(1.05, 1.0, 0.96);
      c = c * gain + lift * (1.0 - c);
      c = pow(max(c, 0.0), 1.0 / gamma);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(c, c * vec3(0.86, 1.02, 1.07) + vec3(0.0, 0.008, 0.016), (1.0 - l) * 0.55);
      c = mix(c, c * vec3(1.08, 1.0, 0.9), smoothstep(0.35, 1.0, l) * 0.5);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);
      // scene tint (heat / cold / adrenaline): x warm, y cold, z red pulse at the edges
      c = mix(c, c * vec3(1.16, 0.97, 0.80) + vec3(0.035, 0.012, 0.0), uTint.x);
      c = mix(c, c * vec3(0.80, 0.97, 1.20) + vec3(0.0, 0.012, 0.04), uTint.y);
      c = mix(c, c * vec3(1.25, 0.75, 0.72), uTint.z * smoothstep(0.05, 0.4, r2));
      c *= 1.0 - smoothstep(0.12, 0.62, r2) * 0.42;
      float n = fract(sin(dot(floor(vUv * uRes) + uTime * 61.7, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};
const PAL3 = ["#081a1b", "#0d2627", "#123334", "#19423f", "#225653", "#2f716b", "#4e958b", "#7fb8ae", "#b6d6cf", "#e6f2ee", "#ffffff",
  "#1a080c", "#330d13", "#52131c", "#781c27", "#9d2832", "#c43e44", "#e06a66", "#f29f95", "#fbd3c6",
  "#5a2c20", "#8a4a33", "#b9724f", "#da9b75", "#f0c19c", "#cfa54f", "#ecd389", "#957d5c", "#c9b289", "#eee0c0",
  "#20150e", "#3d281b", "#4a2a15", "#7a4824", "#ab703e", "#0e504c", "#19746c", "#2c9c8d", "#47e6d0", "#9ff7ea",
  "#ff3d3d", "#ff8a6a", "#ffd43c", "#3be27c", "#3f4d50", "#71838a", "#b4c3c4", "#2a3436"];
export const QUANT = {
  uniforms: { tDiffuse: { value: null }, uPal: { value: PAL3.map((h) => new THREE.Color(h)) } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uPal[${PAL3.length}]; varying vec2 vUv;
    float bayer(vec2 p){ int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)); int i = x + y * 4;
      int b[16]; b[0]=0;b[1]=8;b[2]=2;b[3]=10;b[4]=12;b[5]=4;b[6]=14;b[7]=6;b[8]=3;b[9]=11;b[10]=1;b[11]=9;b[12]=15;b[13]=7;b[14]=13;b[15]=5;
      for (int k = 0; k < 16; k++) if (k == i) return float(b[k]) / 16.0; return 0.0; }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb + (bayer(gl_FragCoord.xy) - 0.47) * 0.075;
      vec3 best = uPal[0]; float bd = 1e9;
      for (int i = 0; i < ${PAL3.length}; i++){ vec3 e = c - uPal[i]; float dd = dot(e * e, vec3(3.0, 4.0, 2.0)); if (dd < bd){ bd = dd; best = uPal[i]; } }
      gl_FragColor = vec4(best, 1.0);
    }`,
};
// the palette colours above are sRGB hex values, compare in display space
QUANT.uniforms.uPal.value.forEach((c) => c.convertLinearToSRGB());

// renderer setup shared by both compositions (tone mapping, shadows, clipping)
export const setupRenderer = (gl: THREE.WebGLRenderer, scene: THREE.Scene) => {
  gl.localClippingEnabled = true;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  scene.background = new THREE.Color("#071415");
  scene.fog = new THREE.FogExp2("#0b2322", 0.018);
};
export const makeComposer = (gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, pixel: boolean) => {
  const c = new EffectComposer(gl);
  c.setPixelRatio(gl.getPixelRatio());
  c.setSize(width, height);
  c.addPass(new RenderPass(scene, camera));
  const res = new THREE.Vector2(width * gl.getPixelRatio(), height * gl.getPixelRatio());
  const bloom = new UnrealBloomPass(res, pixel ? 0.65 : 0.8, 0.5, 1.7);
  c.addPass(bloom);
  c.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE);
  grade.uniforms.uRes.value.copy(res);
  grade.uniforms.uGrain.value = pixel ? 0.0 : 0.035;
  grade.uniforms.uCA.value = pixel ? 0.0 : 1.0;
  c.addPass(grade);
  if (pixel) c.addPass(new ShaderPass(QUANT));
  return { c, grade, bloom };
};
