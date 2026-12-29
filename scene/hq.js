// GlitchPlay HQ: an isometric cut-away of one dark office floor, after the design concept "Kantor AI Agent" (north = -z,
// the back corner of the view is the north-west corner). Near-black slab with a faint grid, glass outer walls on the two
// back sides, glass / smoke / dark-metal partitions and tinted, outlined room rugs with numbered labels:
//   back band (west):   02 Ruang Rapat (29 seats, morning meeting) · 03 Ruang CEO (Bos) · 04 Ruang Server · 13 Divisi Mistis
//                       (the dark back corner next to the servers: red-lit, candle-warm desks)
//   middle band:        05 Divisi Instagram · 06 Divisi YouTube · 07 Divisi TikTok · 08 Glitchplay Kids
//   front band (east):  01 Pusat Komando (Divisi Analisa + Divisi Inside) · 09 Kantin · 10 Toilet · 11 Lobby & Resepsionis (lift) · 12 Divisi Dracin
//                       (the north-east corner behind the lobby, formerly the Ruang Tamu: amber-lit, 3 + 3 desks)
// Furniture comes from furniture.js (merged into a few draw calls), people from agents.js. A walk grid keeps everyone in
// the aisles and doors; each agent's status from data/status.json maps to choreography (sit & type at the own desk,
// relax on the sofas, coffee in the canteen, wait for the lift …).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as F from './furniture.js';
import { Character, REDUCED_MOTION, createBlobShadows } from './agents.js';

// floor: x from the west facade (X0) to the open east edge, z from the north facade (Z0) to the open south edge
const X0 = -15;
const X1 = 15;
const Z0 = -15;
const Z1 = 15;
const H = 3.2; // outer glass walls
const HP = 1.9; // glass partitions
const HS = 2.4; // smoke glass (server room)
const HM = 1.5; // dark metal (toilet): kept low so the cut-away shows the stalls and basins

// bands (west → east) and the room cuts inside them
const XA = -6.0; // east wall of the back band (rapat / CEO / server)
const XB0 = -3.8; // division rooms between XB0 and XB1
const XB1 = 4.45;
const XC = 6.35; // west wall of the front band (komando / kantin / toilet / lobby / dracin)
const ZA = [-2.4, -10.7]; // rapat | CEO | server
const XM = -11.2; // server room (west) | Divisi Mistis (east), both between Z0 and ZA[1]
const ZB = [14.6, 4.4, -2.6, -8.2, -14.6]; // Instagram | YouTube | TikTok | Glitchplay Kids
const ZC = [9.0, 3.15, -0.75, -9.1]; // komando | kantin | toilet | lobby | dracin

const CAM_DIR = new THREE.Vector3(1, 1.05, 1).normalize();
const SUN_POS = new THREE.Vector3(-12, 26, 10);

// division desks face west (-x): monitor at the back, chair on +x, two rows per room like the design
const R1 = -2.1;
const R2 = 1.5;
const DESK_RY = Math.PI / 2; // desk rotation: its front (chair side) points +x
// `team`: the sign above each desk group (user, 8 Des 2026: people wear their own names, the job lives on the desk sign)
const CLUSTERS = [
  { ids: ['radar', 'detektif'], at: [[R1, 13.1], [R1, 11.5]], team: '📸 IG · Riset & Cek Fakta' },
  { ids: ['strategist', 'narator'], at: [[R1, 9.1], [R1, 7.5]], team: '📸 IG · Strategi & Naskah' },
  { ids: ['copywriter', 'affiliate'], at: [[R2, 13.1], [R2, 11.5]], team: '📸 IG · Caption & Affiliate' },
  { ids: ['qc', 'studio', 'editor'], at: [[R2, 9.1], [R2, 7.5], [R2, 5.9]], team: '🎬 IG · Studio & Publikasi' },
  { ids: ['yt_riset', 'yt_naskah', 'yt_qc'], at: [[R1, 2.5], [R1, 0.9], [R1, -0.7]], team: '▶️ YouTube · Riset & Naskah' },
  { ids: ['asisten', 'yt_editor'], at: [[R2, 1.7], [R2, 0.1]], team: '🎞️ YouTube · Studio & Publikasi' },
  { ids: ['tt_kurator', 'tt_copy', 'tt_editor'], at: [[R1, -4.6], [R1, -6.2], [R2, -4.6]], team: '🎵 Divisi TikTok' },
  { ids: ['gk_penulis', 'gk_bahasa', 'gk_animator', 'gk_editor'], at: [[R1, -10.6], [R1, -12.2], [R2, -10.6], [R2, -12.2]], team: '🌍 Glitchplay Kids' },
  { ids: ['analis', 'an_strategi'], at: [[9.4, 12.9], [9.4, 11.4]], team: '📈 Divisi Analisa' }, // Pusat Komando
  // 01 Pusat Komando, east of the Analisa desks (the free half of the room): Divisi Inside, two columns facing the
  // wall screen (2 + 3 desks); the aisle between the columns and the strip along the kantin wall stay walkable
  { ids: ['in_riset', 'in_penulis', 'in_animator', 'in_sound', 'in_editor'], at: [[11.7, 13.4], [11.7, 11.8], [13.9, 13.4], [13.9, 11.8], [13.9, 10.2]], team: '🫀 Divisi Inside' },
  // 13: two rows facing the north glass (chairs towards the camera side), 3 + 2 desks; the free east corner keeps the
  // way in from the corridor door open
  { ids: ['mh_riset', 'mh_penulis', 'mh_studio', 'mh_thumb', 'mh_editor'], at: [[-10.0, -14.4], [-8.4, -14.4], [-6.8, -14.4], [-10.0, -12.5], [-8.4, -12.5]], ry: 0, team: '🕯️ Divisi Mistis' },
  // 12: same layout facing the north glass, 3 + 3 desks; the west strip keeps the corridor door free and the aisle in
  // front of row 2 leads to the lobby door
  { ids: ['dc_riset', 'dc_penulis', 'dc_suara', 'dc_animator', 'dc_sound', 'dc_editor'], at: [[9.4, -14.4], [11.1, -14.4], [12.8, -14.4], [9.4, -12.0], [11.1, -12.0], [12.8, -12.0]], ry: 0, team: '🎬 Divisi Dracin' },
];
// [x, z, ry] of each desk centre; ry = desk rotation (chair side = +z rotated by ry). The Bos sits in the Ruang CEO
// facing the room (back to the window).
const DESKS = { bos: [-10.9, -5.6, -Math.PI / 2] };
for (const c of CLUSTERS) c.ids.forEach((id, i) => { DESKS[id] = [c.at[i][0], c.at[i][1], c.ry ?? DESK_RY]; });

// numbered rooms (dark pill labels like the design); rect = [x0, x1, z0, z1] for head counts / tap-to-zoom
const ZONES = [
  { id: 'komando', n: '01', name: 'Pusat Komando', c: '#3b8cff', rect: [XC, X1, ZC[0], Z1], anchor: [13.2, 0.1, 12.2], count: true },
  { id: 'rapat', n: '02', name: 'Ruang Rapat', c: '#3b8cff', rect: [X0, XA, ZA[0], Z1], anchor: [-14.4, 3.0, 6.6], count: true },
  { id: 'ceo', n: '03', name: 'Ruang CEO', c: '#f5b041', rect: [X0, XA, ZA[1], ZA[0]], anchor: [-13.6, 2.4, -8.6], count: true },
  { id: 'server', n: '04', name: 'Ruang Server', c: '#3b8cff', rect: [X0, XM, Z0, ZA[1]], anchor: [-13.1, 3.0, -13.6] },
  { id: 'div_mh', n: '13', name: 'Divisi Mistis', c: '#e11d48', rect: [XM, XA, Z0, ZA[1]], anchor: [XA - 0.45, 0.05, -11.4], count: true },
  { id: 'div_ig', n: '05', name: 'Divisi Instagram', c: '#3b8cff', rect: [XB0, XB1, ZB[1], ZB[0]], anchor: [XB1 - 0.45, 0.05, 9.5], count: true },
  { id: 'div_yt', n: '06', name: 'Divisi YouTube', c: '#8b5cf6', rect: [XB0, XB1, ZB[2], ZB[1]], anchor: [XB1 - 0.45, 0.05, 0.9], count: true },
  { id: 'div_tt', n: '07', name: 'Divisi TikTok', c: '#14b8a6', rect: [XB0, XB1, ZB[3], ZB[2]], anchor: [XB1 - 0.45, 0.05, -5.4], count: true },
  { id: 'div_gk', n: '08', name: 'Glitchplay Kids', c: '#f97316', rect: [XB0, XB1, ZB[4], ZB[3]], anchor: [XB1 - 0.45, 0.05, -11.4], count: true },
  { id: 'kantin', n: '09', name: 'Kantin', c: '#34c47c', rect: [XC, X1, ZC[1], ZC[0]], anchor: [10.4, 0.9, 5.2], count: true },
  { id: 'toilet', n: '10', name: 'Toilet', c: '#a1a1aa', rect: [XC, X1, ZC[2], ZC[1]], anchor: [12.6, 2.6, 1.2] },
  { id: 'lobby', n: '11', name: 'Lobby & Resepsionis', c: '#3b8cff', rect: [XC, X1, ZC[3], ZC[2]], anchor: [11.3, 1.5, -5.6], count: true },
  { id: 'div_dc', n: '12', name: 'Divisi Dracin', c: '#ff9f0a', rect: [XC, X1, Z0, ZC[3]], anchor: [X1 - 0.8, 0.05, -11.0], count: true },
];
const LOUNGE = { minX: 10.2, maxX: 12.8, minZ: -7.6, maxZ: -3.8 }; // first-load idle area (placeInitial): the lobby

const STATUS_MAP = { kerja: 'working', selesai: 'idle', error: 'error', idle: 'idle' };
const PILL = { kerja: 'SIBUK', selesai: 'SELESAI', error: 'ERROR' };
const SNAP_KEY = 'gp-hq-snap-v1';
const SNAP_VER = 11; // floor-plan version: snapshots from an older plan are ignored (v11 = Divisi Inside desks in 01 Pusat Komando)

// ---------------------------------------------------------------- walk grid (A* on 0.2 m cells + string pulling)
function createNav(obstacles) {
  const CELL = 0.2;
  const R = 0.2; // body radius
  const nx = Math.ceil((X1 - X0) / CELL);
  const nz = Math.ceil((Z1 - Z0) / CELL);
  const block = new Uint8Array(nx * nz);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      const x = X0 + (i + 0.5) * CELL;
      const z = Z0 + (k + 0.5) * CELL;
      let b = x < X0 + 0.3 || x > X1 - 0.3 || z < Z0 + 0.3 || z > Z1 - 0.3;
      if (!b) for (const [x0, z0, x1, z1] of obstacles) if (x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R) { b = true; break; }
      block[k * nx + i] = b ? 1 : 0;
    }
  }
  const ci = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - X0) / CELL)));
  const ck = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - Z0) / CELL)));
  const free = (i, k) => i >= 0 && k >= 0 && i < nx && k < nz && !block[k * nx + i];
  const center = (i, k) => new THREE.Vector3(X0 + (i + 0.5) * CELL, 0, Z0 + (k + 0.5) * CELL);
  // seats inside furniture (chairs, sofas, stools) are entered / left through their own approach point, never through
  // whatever free cell happens to be nearest (that could be behind a sofa back or on the other side of a glass wall)
  const exits = [];
  const exitAt = (p) => exits.find((e) => (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < 0.35 * 0.35) || null;
  function nearest(i, k) {
    if (free(i, k)) return [i, k];
    for (let r = 1; r < 40; r++) {
      let best = null;
      let bd = Infinity;
      for (let dk = -r; dk <= r; dk++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dk)) !== r || !free(i + di, k + dk)) continue;
          const d = di * di + dk * dk;
          if (d < bd) { bd = d; best = [i + di, k + dk]; }
        }
      }
      if (best) return best;
    }
    return [i, k];
  }
  function los(a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (CELL * 0.4)));
    for (let s = 0; s <= n; s++) if (!free(ci(a.x + (dx * s) / n), ck(a.z + (dz * s) / n))) return false;
    return true;
  }
  function astar(si, sk, gi, gk) {
    const N = nx * nz;
    const gs = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const heap = [];
    const push = (f, idx) => {
      heap.push([f, idx]);
      let c = heap.length - 1;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (heap[p][0] <= heap[c][0]) break;
        [heap[p], heap[c]] = [heap[c], heap[p]];
        c = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let c = 0;
        for (;;) {
          const l = 2 * c + 1;
          const r = l + 1;
          let m = c;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === c) break;
          [heap[m], heap[c]] = [heap[c], heap[m]];
          c = m;
        }
      }
      return top;
    };
    const hcost = (i, k) => {
      const dx = Math.abs(i - gi);
      const dz = Math.abs(k - gk);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    const s0 = sk * nx + si;
    const goal = gk * nx + gi;
    gs[s0] = 0;
    push(hcost(si, sk), s0);
    while (heap.length) {
      const [, cur] = pop();
      if (cur === goal) {
        const out = [];
        for (let c = cur; c !== -1; c = came[c]) out.push([c % nx, Math.floor(c / nx)]);
        return out.reverse();
      }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const i = cur % nx;
      const k = Math.floor(cur / nx);
      for (let dk = -1; dk <= 1; dk++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dk) continue;
          const ni = i + di;
          const nk = k + dk;
          if (!free(ni, nk)) continue;
          if (di && dk && (!free(i + di, k) || !free(i, k + dk))) continue; // no corner cutting
          const nIdx = nk * nx + ni;
          const g = gs[cur] + (di && dk ? 1.414 : 1);
          if (g < gs[nIdx]) {
            gs[nIdx] = g;
            came[nIdx] = cur;
            push(g + hcost(ni, nk), nIdx);
          }
        }
      }
    }
    return null;
  }
  function gridPath(from, to) {
    const goal = new THREE.Vector3(to.x, 0, to.z);
    const fi = ci(from.x);
    const fk = ck(from.z);
    const fromFree = free(fi, fk);
    const goalFree = free(ci(to.x), ck(to.z));
    const [si, sk] = nearest(fi, fk);
    const [gi, gk] = nearest(ci(to.x), ck(to.z));
    const cells = astar(si, sk, gi, gk);
    if (!cells || cells.length < 2) return [goal];
    const pts = cells.map(([i, k]) => center(i, k));
    if (fromFree) pts[0] = new THREE.Vector3(from.x, 0, from.z);
    if (goalFree) pts[pts.length - 1] = goal;
    const out = fromFree ? [] : [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !los(pts[i], pts[j])) j--;
      out.push(pts[j]);
      i = j;
    }
    if (!goalFree) out.push(goal); // final step into the chair / sofa
    return out;
  }
  return {
    isFree: (x, z) => free(ci(x), ck(z)) && x > X0 && x < X1 && z > Z0 && z < Z1,
    /** register a seat inside furniture with the free point in front of / behind it */
    addSeat(x, z, ax, az) { exits.push({ x, z, a: new THREE.Vector3(ax, 0, az) }); },
    snap(x, z) {
      const [i, k] = nearest(ci(x), ck(z));
      return free(ci(x), ck(z)) ? new THREE.Vector3(x, 0, z) : center(i, k);
    },
    path(from, to) {
      const goal = new THREE.Vector3(to.x, 0, to.z);
      const out = [];
      let start = from;
      const ex = !free(ci(from.x), ck(from.z)) && exitAt(from);
      if (ex) { out.push(ex.a.clone()); start = ex.a; }
      const en = !free(ci(to.x), ck(to.z)) && exitAt(to);
      const mid = en ? en.a : goal;
      if ((start.x - mid.x) ** 2 + (start.z - mid.z) ** 2 > 0.0004) out.push(...gridPath(start, mid));
      if (en) out.push(goal);
      return out.length ? out : [goal];
    },
  };
}

export function createHQ(host, { agents, colors, onAgentClick }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x000000, 0); // the dark dotted backdrop is CSS (.hq3d)
  host.appendChild(renderer.domElement);

  const labels = document.createElement('div');
  labels.className = 'hq-labels';
  host.appendChild(labels);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
  roomEnv.dispose?.();
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
  const target = new THREE.Vector3((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  camera.position.copy(target).addScaledVector(CAM_DIR, 80);
  camera.lookAt(target);
  camera.updateMatrixWorld();

  // night office: cool sky fill + one soft key light (the only shadow-casting light); the neon is unlit (MeshBasic)
  scene.add(new THREE.HemisphereLight('#e4eaff', '#2a2a31', 1.3));
  const sun = new THREE.DirectionalLight('#ffffff', 1.55);
  sun.position.copy(target).add(SUN_POS);
  sun.target.position.copy(target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 22, bottom: -22, near: 1, far: 70 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  sun.shadow.intensity = 0.55;
  scene.add(sun, sun.target);
  const sunDir = new THREE.Vector3(-SUN_POS.x, 0, -SUN_POS.z).normalize();

  // ---------------------------------------------------------------- static floor (merged afterwards)
  const room = new THREE.Group();
  const obstacles = [];
  const put = (obj, x, z, ry = 0, fp = null, y = 0) => {
    obj.position.set(x, y, z);
    obj.rotation.y = ry;
    room.add(obj);
    if (fp) {
      const [w, d] = Math.abs(Math.sin(ry)) > 0.5 ? [fp[1], fp[0]] : fp;
      obstacles.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
    }
    return obj;
  };
  const block = (x0, z0, x1, z1) => obstacles.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);

  // ---- tinted room rugs with a thin outline (rounded rects, one vertex-coloured material → one draw call)
  const rugMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const FLOOR_C = new THREE.Color('#222226');
  const mixC = (c, a) => FLOOR_C.clone().lerp(new THREE.Color(c), a);
  function rrPath(p, x0, y0, x1, y1, r) {
    p.moveTo(x0 + r, y0);
    p.lineTo(x1 - r, y0);
    p.quadraticCurveTo(x1, y0, x1, y0 + r);
    p.lineTo(x1, y1 - r);
    p.quadraticCurveTo(x1, y1, x1 - r, y1);
    p.lineTo(x0 + r, y1);
    p.quadraticCurveTo(x0, y1, x0, y1 - r);
    p.lineTo(x0, y0 + r);
    p.quadraticCurveTo(x0, y0, x0 + r, y0);
  }
  function flat(shape, color, y) {
    const g = new THREE.ShapeGeometry(shape, 8);
    g.rotateX(-Math.PI / 2); // shape (x, y) → world (x, -z)
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    const m = new THREE.Mesh(g, rugMat);
    m.position.y = y;
    m.receiveShadow = true;
    room.add(m);
  }
  /** rounded rug [x0..x1] × [z0..z1] in `color`: faint fill + brighter 5 cm outline */
  function rug(x0, x1, z0, z1, color, fill = 0.085, r = 0.3, w = 0.05) {
    const o = new THREE.Shape();
    rrPath(o, x0, -z1, x1, -z0, r);
    const hole = new THREE.Path();
    rrPath(hole, x0 + w, -z1 + w, x1 - w, -z0 - w, r - w);
    o.holes.push(hole);
    flat(o, mixC(color, 0.38), 0.008);
    const i = new THREE.Shape();
    rrPath(i, x0 + w, -z1 + w, x1 - w, -z0 - w, r - w);
    flat(i, mixC(color, fill), 0.006);
  }
  function roundRug(x, z, r, color, fill = 0.12, w = 0.05) {
    const o = new THREE.Shape();
    o.absarc(x, -z, r, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(x, -z, r - w, 0, Math.PI * 2, true);
    o.holes.push(hole);
    flat(o, mixC(color, 0.45), 0.012);
    const i = new THREE.Shape();
    i.absarc(x, -z, r - w, 0, Math.PI * 2, false);
    flat(i, mixC(color, fill), 0.01);
  }

  // ---- walls: glass (translucent white-blue, light frame), smoke glass, dark metal; registers nav walls
  function panel(x1, z1, x2, z2, kind = 'glass', h = HP, nav = true) {
    const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const len = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    if (len < 0.05) return;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const T = kind === 'metal' ? 0.08 : 0.03;
    const dims = (t) => (alongX ? [len, t] : [t, len]);
    const [w, d] = dims(T);
    const pane = kind === 'metal' ? F.MAT.mt : kind === 'smoke' ? F.MAT.smoke : F.MAT.glassPane;
    room.add(F.box(w, h, d, pane, cx, h / 2, cz, kind === 'metal'));
    const edge = kind === 'metal' ? F.MAT.mtTop : F.MAT.glassEdge;
    const [ew, ed] = dims(T + 0.03);
    room.add(F.box(ew, 0.035, ed, edge, cx, h, cz, false));
    if (kind !== 'metal') {
      room.add(F.box(ew, 0.03, ed, edge, cx, 0.015, cz, false));
      const n = Math.max(1, Math.round(len / 3.4));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const px = alongX ? Math.min(x1, x2) + len * t : cx;
        const pz = alongX ? cz : Math.min(z1, z2) + len * t;
        room.add(F.box(0.04, h, 0.04, edge, px, h / 2, pz, false));
      }
    }
    if (!nav) return;
    if (alongX) block(x1, z1 - 0.05, x2, z2 + 0.05);
    else block(x1 - 0.05, z1, x2 + 0.05, z2);
  }
  /** wall along one axis with door gaps [[a, b], …] (coordinates along that axis, ascending) */
  function wallWithDoors(fixed, from, to, doors, alongX, kind = 'glass', h = HP) {
    let a = from;
    for (const [d0, d1] of [...doors, [to, to]]) {
      if (d0 - a > 0.05) alongX ? panel(a, fixed, d0, fixed, kind, h) : panel(fixed, a, fixed, d0, kind, h);
      a = d1;
    }
  }

  // ---- slab, dark grid floor, glass facades on the two back sides
  const W = X1 - X0;
  const D = Z1 - Z0;
  const CX = (X0 + X1) / 2;
  const CZ = (Z0 + Z1) / 2;
  F.MAT.floorDark.map.repeat.set(W / 1.5, D / 1.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), F.MAT.floorDark);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(CX, 0, CZ);
  floor.receiveShadow = true;
  room.add(floor);
  room.add(F.box(W, 0.5, D, F.MAT.slabDark, CX, -0.251, CZ, false));
  panel(X0 - 0.02, Z0, X0 - 0.02, Z1, 'glass', H, false);
  panel(X0, Z0 - 0.02, X1, Z0 - 0.02, 'glass', H, false);

  // ---- room rugs (design colours)
  rug(X0 + 0.2, XA - 0.2, ZA[0] + 0.2, Z1 - 0.3, '#a1a1aa', 0.07); // 02 rapat
  rug(X0 + 0.2, XA - 0.2, ZA[1] + 0.2, ZA[0] - 0.2, '#f5b041'); // 03 CEO
  rug(X0 + 0.2, XM - 0.2, Z0 + 0.3, ZA[1] - 0.2, '#3b8cff', 0.12); // 04 server
  rug(XM + 0.2, XA - 0.2, Z0 + 0.3, ZA[1] - 0.2, '#e11d48', 0.1); // 13 mistis
  ['#3b8cff', '#8b5cf6', '#14b8a6', '#f97316'].forEach((c, i) => rug(XB0 + 0.2, XB1 - 0.2, ZB[i + 1] + 0.15, ZB[i] - 0.15, c)); // 05–08
  rug(XC + 0.2, X1 - 0.3, ZC[0] + 0.2, Z1 - 0.3, '#3b8cff'); // 01 komando
  rug(XC + 0.2, X1 - 0.3, ZC[1] + 0.2, ZC[0] - 0.2, '#34c47c'); // 09 kantin
  rug(XC + 0.2, X1 - 0.3, ZC[2] + 0.2, ZC[1] - 0.2, '#a1a1aa', 0.05); // 10 toilet
  rug(XC + 0.2, X1 - 0.3, ZC[3] + 0.2, ZC[2] - 0.2, '#3b8cff', 0.065); // 11 lobby
  rug(XC + 0.2, X1 - 0.3, Z0 + 0.3, ZC[3] - 0.2, '#ff9f0a', 0.08); // 12 dracin

  // ---- partitions + doors
  // back band: east wall (glass, smoke at the server room) + room dividers
  wallWithDoors(XA, ZA[0], Z1 - 0.4, [[-1.9, -0.6], [6.0, 7.5]], false); // rapat: two doors
  wallWithDoors(XA, ZA[1], ZA[0], [[-6.75, -5.25]], false); // CEO
  wallWithDoors(XA, Z0, ZA[1], [[-13.1, -12.0]], false, 'smoke', HS); // server
  panel(X0, ZA[0], XA, ZA[0]);
  wallWithDoors(ZA[1], X0, XA, [[-12.3, -11.45]], true, 'smoke', HS); // CEO | server + mistis (the server room's door)
  panel(XM, Z0 + 0.3, XM, ZA[1], 'smoke', HS); // server | mistis
  // division rooms: glass on both sides with a door into each room, glass dividers between the rooms
  const DOORS_B = [[-13.0, -11.6], [-7.0, -5.6], [-0.2, 1.2], [8.4, 9.8]];
  wallWithDoors(XB0, ZB[4], ZB[0], DOORS_B, false);
  wallWithDoors(XB1, ZB[4], ZB[0], [[-12.0, -10.6], [-7.6, -6.2], [2.6, 4.0], [10.0, 11.4]], false);
  for (const z of ZB.slice(1, -1)) panel(XB0, z, XB1, z);
  // front band: west wall (doors), dividers (glass / dark metal around the toilet)
  wallWithDoors(XC, ZC[0], Z1 - 0.4, [[9.5, 10.9]], false); // komando (wall screen on the rest)
  wallWithDoors(XC, ZC[1], ZC[0], [[5.6, 7.1]], false); // kantin
  wallWithDoors(XC, ZC[2], ZC[1], [[0.56, 1.9]], false, 'metal', HM); // toilet
  panel(XC, -9.1, XC, -5.9, 'metal', 2.6); // lift wall (lobby is open to the corridor from -5.9 to -0.75)
  wallWithDoors(XC, Z0 + 0.4, ZC[3], [[-12.4, -10.9]], false); // dracin
  panel(XC, ZC[0], X1 - 0.3, ZC[0]);
  panel(XC, ZC[1], X1 - 0.3, ZC[1], 'metal', HM);
  panel(XC, ZC[2], X1 - 0.3, ZC[2], 'metal', HM);
  wallWithDoors(ZC[3], XC, X1 - 0.3, [[11.6, 13.1]], true); // lobby ↔ dracin

  // ---------------------------------------------------------------- desks (light grey tops, blue monitors)
  const desks = {};
  /** desk at (x, z) turned by ry (front/chair side = (sin ry, cos ry)); blocks the top + chair for the walk grid */
  function workDesk(x, z, ry, opts) {
    const d = F.makeDesk(opts);
    put(d.group, x, z, ry);
    const fx = Math.round(Math.sin(ry) * 1e6) / 1e6;
    const fz = Math.round(Math.cos(ry) * 1e6) / 1e6;
    const side = Math.abs(fx) > 0.5;
    const hw = (side ? d.size[1] : d.size[0]) / 2;
    const hd = (side ? d.size[0] : d.size[1]) / 2;
    block(x - hw, z - hd, x + hw, z + hd);
    const sx = x + fx * d.seat.z;
    const sz = z + fz * d.seat.z;
    block(sx - 0.28, sz - 0.28, sx + 0.28, sz + 0.28);
    const heading = Math.atan2(-fx, -fz); // the person looks at the monitor
    return { screen: d.screen, glow: d.glow, seatWorld: new THREE.Vector3(sx, 0, sz), heading, owner: null, w: d.size[0], d: d.size[1], x, z, ry, fx, fz };
  }
  for (const [id, [x, z, ry]] of Object.entries(DESKS)) {
    desks[id] = workDesk(x, z, ry, id === 'bos' ? { accent: colors.bos, bos: true, deco: 0 } : { accent: colors[id] || '#8a94a6', deco: Object.keys(DESKS).indexOf(id) % 6, live: true });
  }
  // spare desk (static blue screen) in the TikTok room
  workDesk(R2, -6.2, DESK_RY, { accent: '#14b8a6', deco: 4, live: false });

  // ---------------------------------------------------------------- 02 Ruang Rapat (long table for everyone)
  // 14 chairs a side + the head = 29 seats (Bos + 28 staff in MEET_ORDER); the rest of the 39 staff stand by the east glass
  const MEET = { x: -10.3, z: 6.6, len: 11.2, depth: 1.2, perSide: 14 };
  put(F.makeMeetingTable(MEET.len, MEET.depth, MEET.perSide, { ends: 'head' }), MEET.x, MEET.z, Math.PI / 2);
  block(MEET.x - MEET.depth / 2, MEET.z - MEET.len / 2, MEET.x + MEET.depth / 2, MEET.z + MEET.len / 2); // table top only
  put(F.makeHoloRing(0.42), MEET.x, MEET.z, 0, null, 0.76);
  put(F.makeWallScreen(4.4, 1.7, 'rapat'), X0 + 0.02, MEET.z, Math.PI / 2, null, 0.85);
  put(F.makeGlowPad(3.2, 5.2, '#3b8cff', 0.18), X0 + 1.5, MEET.z);
  put(F.makePlant('snake', 0.95, 11), XA - 0.5, 14.1, 0, [0.4, 0.4]);
  put(F.makePlant('fiddle', 1, 12), X0 + 0.55, ZA[0] + 0.6, 0, [0.5, 0.5]);
  put(F.makePlant('snake', 0.95, 13), X0 + 0.5, 14.1, 0, [0.4, 0.4]);

  // ---------------------------------------------------------------- 03 Ruang CEO (Bos): wooden desk, dark sofa, plant
  put(F.makeSofa(2.2), -9.3, ZA[1] + 0.85, 0, [2.2, 0.92]);
  put(F.makeCoffeeTable(), -9.3, ZA[1] + 2.05, 0, [1.05, 0.56]);
  put(F.makePlant('fiddle', 1.05, 9), XA - 0.55, ZA[0] - 0.55, 0, [0.5, 0.5]);
  put(F.makePlant('monstera', 0.9, 10), X0 + 0.6, ZA[1] + 0.65, 0, [0.7, 0.7]);

  // ---------------------------------------------------------------- 04 Ruang Server: racks with LED stripes
  // two rows of racks (3 + 2) with a hot aisle between them (the east half of the old room is now 13 Divisi Mistis)
  ['#3b8cff', '#34c47c', '#3b8cff'].forEach((c, i) => put(F.makeRack(c), -13.95 + i * 0.95, -13.85));
  ['#3b8cff', '#34c47c'].forEach((c, i) => put(F.makeRack(c), -13.95 + i * 0.95, -11.75, Math.PI));
  block(-14.45, -14.4, -11.55, -13.3);
  block(-14.45, -12.3, -12.5, -11.2);
  put(F.makeGlowPad(3.2, 1.0, '#3b8cff', 0.22), -13.0, -12.8);

  // ---------------------------------------------------------------- 13 Divisi Mistis: dim red glow, a tall plant in the corner
  put(F.makeGlowPad(4.2, 3.4, '#e11d48', 0.16), (XM + XA) / 2, (Z0 + ZA[1]) / 2);
  put(F.makePlant('snake', 1, 24), XA - 0.45, ZA[1] - 0.45, 0, [0.4, 0.4]);

  // ---------------------------------------------------------------- 05–08 division rooms: plants in the spare corners
  put(F.makePlant('monstera', 0.95, 14), R1, 5.9, 0, [0.75, 0.75]);
  put(F.makePlant('snake', 1, 15), XB0 + 0.45, ZB[4] + 0.5, 0, [0.4, 0.4]);
  put(F.makePlant('fiddle', 1, 16), XB1 - 0.5, ZB[4] + 0.5, 0, [0.5, 0.5]);
  put(F.makePlant('snake', 1, 17), XB1 - 0.5, -7.7, 0, [0.4, 0.4]);
  put(F.makePlant('snake', 1, 18), XB0 + 0.45, 3.9, 0, [0.4, 0.4]);
  // corridors: plants at the ends
  for (const [x, z, k] of [[(XA + XB0) / 2, Z1 - 0.6, 'monstera'], [(XA + XB0) / 2, Z0 + 0.6, 'snake'], [(XB1 + XC) / 2, Z0 + 0.6, 'fiddle']]) put(F.makePlant(k, 0.9, Math.round(x * 7 + z)), x, z, 0, [0.5, 0.5]);

  // ---------------------------------------------------------------- 01 Pusat Komando (Divisi Analisa): big glowing wall screen
  put(F.makeWallScreen(3.4, 1.8, 'komando'), XC + 0.05, 12.75, Math.PI / 2, null, 0.55);
  room.add(F.box(0.12, 2.6, 3.7, F.MAT.mt, XC + 0.02, 1.3, 12.75)); // dark backing panel
  block(XC, 10.9, XC + 0.25, Z1 - 0.4);
  put(F.makeGlowPad(3.0, 4.4, '#3b8cff', 0.3), XC + 1.4, 12.75);
  put(F.makePlant('snake', 1, 19), X1 - 0.6, Z1 - 0.6, 0, [0.4, 0.4]);

  // ---------------------------------------------------------------- 09 Kantin: bar counter + small wooden tables
  put(F.makeCanteenCounter(6.2), 10.3, ZC[0] - 0.75, Math.PI, [6.2, 0.84]);
  const CAFE = [[8.65, 6.1], [12.05, 6.1], [8.65, 4.25], [12.05, 4.25]];
  for (const [x, z] of CAFE) {
    put(F.makeCafeTable(), x, z);
    block(x - 0.47, z - 0.47, x + 0.47, z + 0.47);
  }
  const clock = put(F.makeClock(), 10.3, ZC[1] + 0.05, 0, null, 1.18);

  // ---------------------------------------------------------------- 10 Toilet: basins, three stalls behind dark metal
  put(F.makeSinkCounter(1.2, 2), XC + 0.33, 2.52, Math.PI / 2, [1.2, 0.6]); // basins on the west wall, facing the camera
  for (const z of [1.84, 0.56]) panel(10.9, z, X1 - 0.3, z, 'metal', HM);
  for (const z of [2.5, 1.2, -0.1]) {
    put(F.makeToilet(), X1 - 0.75, z, -Math.PI / 2);
    block(X1 - 1.15, z - 0.25, X1 - 0.3, z + 0.25);
  }

  // ---------------------------------------------------------------- 11 Lobby & Resepsionis: counter, glowing rug, lift
  put(F.makeCounter(3.4, { depth: 0.8, stripe: '#3b8cff' }), 8.95, -3.45, Math.PI / 2, [3.4, 0.8]);
  put(F.makeCounter(1.3, { depth: 0.8, stripe: '#3b8cff' }), 9.95, -1.9, Math.PI, [1.3, 0.8]);
  roundRug(11.3, -5.7, 1.8, '#3b8cff');
  put(F.makeHoloRing(0.6), 11.3, -5.7);
  const lift = put(F.makeLiftDoors(2, 2.6), XC + 0.05, -7.5, Math.PI / 2);
  lift.scale.y = 1.1;
  put(F.makeSofa(2.2), 14.0, -3.4, -Math.PI / 2, [2.2, 0.92]);
  put(F.makeSofa(1.0), 14.0, -7.5, -Math.PI / 2, [1.0, 0.92]);
  put(F.makePlant('monstera', 0.9, 20), 7.05, -1.4, 0, [0.6, 0.6]);
  put(F.makePlant('fiddle', 1, 21), 14.1, -8.55, 0, [0.5, 0.5]);

  // ---------------------------------------------------------------- 12 Divisi Dracin (was the Ruang Tamu): warm amber glow, plants
  put(F.makeGlowPad(5.4, 3.6, '#ff9f0a', 0.14), 11.1, -13.0);
  put(F.makePlant('monstera', 0.95, 22), 13.9, -9.9, 0, [0.7, 0.7]);
  put(F.makePlant('snake', 1, 23), 7.0, -14.3, 0, [0.4, 0.4]);

  const baked = F.mergeStatic(room);
  scene.add(baked);

  // invisible pick boxes so a tap on a desk opens its agent
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });
  for (const id of Object.keys(DESKS)) {
    const k = desks[id];
    const pick = new THREE.Mesh(new THREE.BoxGeometry(k.w, 1.4, k.d + 0.9), pickMat);
    pick.position.set(k.x + k.fx * 0.35, 0.7, k.z + k.fz * 0.35);
    pick.rotation.y = k.ry;
    pick.userData.agentId = id;
    scene.add(pick);
  }

  // ---------------------------------------------------------------- idle places (seats inside furniture + standing spots)
  const nav = createNav(obstacles);
  const SEATS = [];
  const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  /** front = the person faces away from the furniture (sofa, bench): approach from the front; else from behind */
  function seat(x, z, h, label, poses, front = true, dist = 0.7) {
    const s = front ? dist : -dist;
    const ax = x + Math.sin(h) * s;
    const az = z + Math.cos(h) * s;
    nav.addSeat(x, z, ax, az);
    SEATS.push({ x, z, h, label, poses });
  }
  for (const id of Object.keys(desks)) {
    const k = desks[id];
    const p = k.seatWorld;
    nav.addSeat(p.x, p.z, p.x + k.fx * 0.7, p.z + k.fz * 0.7);
  }
  /** seats along a sofa at (x, z) turned by ry (front = (sin ry, cos ry)), `n` places over `span` metres */
  function sofaSeats(x, z, ry, n, span, label, poses) {
    const fx = Math.sin(ry);
    const fz = Math.cos(ry);
    for (let i = 0; i < n; i++) {
      const o = n === 1 ? 0 : -span / 2 + (span * i) / (n - 1);
      seat(x + fx * 0.12 + fz * o, z + fz * 0.12 - fx * o, ry, label, poses);
    }
  }
  sofaSeats(14.0, -3.4, -Math.PI / 2, 3, 1.26, 'Duduk di lobby', ['phone', 'idleSeat', 'drink']);
  sofaSeats(14.0, -7.5, -Math.PI / 2, 1, 0, 'Duduk di lobby', ['phone', 'idleSeat']);
  for (const [tx, tz] of CAFE) {
    for (const sx of [-1, 1]) {
      const x = tx + sx * 0.78;
      seat(x, tz, faceTo(x, tz, tx, tz), 'Makan di kantin', ['drink', 'talk', 'listen', 'phone'], false, 0.6);
    }
  }

  // places to stand while idle; heading = direction the person faces
  const SPOTS = [
    { x: 8.2, z: 7.25, face: 0, poses: ['drink'], label: 'Ngopi di kantin' },
    { x: 10.3, z: 7.25, face: 0, poses: ['drink', 'talk'], label: 'Ambil camilan' },
    { x: 12.6, z: 7.25, face: 0, poses: ['drink', 'phone'], label: 'Ambil minum' },
    { x: 7.35, z: 2.85, face: -Math.PI / 2, poses: ['stand'], label: 'Cuci tangan' },
    { x: 7.35, z: 2.2, face: -Math.PI / 2, poses: ['stand', 'phone'], label: 'Cuci tangan' },
    { x: 7.4, z: -6.9, face: -Math.PI / 2, poses: ['phone', 'stand'], label: 'Nunggu lift' },
    { x: 7.5, z: -8.1, face: -Math.PI / 2, poses: ['phone', 'stand'], label: 'Nunggu lift' },
    { x: 10.2, z: -3.3, face: -Math.PI / 2, poses: ['talk', 'listen'], label: 'Ngobrol di resepsionis' },
    { x: 7.6, z: -3.4, face: Math.PI / 2, poses: ['stand', 'phone'], label: 'Jaga resepsionis' },
    { x: 11.3, z: -4.5, to: [11.3, -5.7], poses: ['talk', 'listen', 'drink'], label: 'Ngobrol di lobby' },
    { x: 12.4, z: -6.3, to: [11.3, -5.7], poses: ['talk', 'listen'], label: 'Ngobrol di lobby' },
    { x: 7.9, z: 12.0, face: -Math.PI / 2, poses: ['stand', 'phone'], label: 'Pantau layar komando' },
    { x: -4.9, z: 9.6, to: [-4.9, 8.6], poses: ['talk', 'listen', 'drink'], label: 'Diskusi santai' },
    { x: -4.9, z: 8.6, to: [-4.9, 9.6], poses: ['talk', 'listen'], label: 'Diskusi santai' },
    { x: 5.4, z: -9.0, to: [5.4, -10.0], poses: ['talk', 'listen', 'drink'], label: 'Diskusi santai' },
    { x: 5.4, z: -10.0, to: [5.4, -9.0], poses: ['talk', 'listen'], label: 'Diskusi santai' },
    { x: -11.9, z: -12.8, face: Math.PI, poses: ['phone', 'stand'], label: 'Cek ruang server' },
    { x: -14.1, z: 13.2, face: -Math.PI / 2, poses: ['stretch', 'phone'], label: 'Peregangan' },
  ].filter((s) => nav.isFree(s.x, s.z));

  // ---------------------------------------------------------------- characters, labels, bubbles
  const blobs = createBlobShadows(scene, sunDir);
  const chars = {};
  for (const id of Object.keys(DESKS)) {
    const roomInfo = { id, desks: [desks[id]], wander: LOUNGE };
    const ch = new Character({ agent: { id, name: agents[id].nama, role: agents[id].peran, status: 'idle' }, color: colors[id], room: roomInfo, slot: 0, nav });
    ch.group.traverse((o) => { if (o.isMesh) o.userData.agentId = id; });
    ch.placeInitial();
    scene.add(ch.group);
    chars[id] = ch;

    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'hq-label';
    el.style.setProperty('--c', colors[id]);
    el.innerHTML = '<i></i><em></em><b></b><span>IDLE</span>';
    el.querySelector('em').textContent = agents[id].emoji;
    el.querySelector('b').textContent = agents[id].orang || agents[id].nama;
    el.setAttribute('aria-label', `${agents[id].orang || agents[id].nama}, ${agents[id].nama} (${agents[id].peran})`);
    el.onclick = (e) => { e.stopPropagation(); onAgentClick?.(id); };
    labels.appendChild(el);
    ch.labelEl = el;
    const bub = document.createElement('div');
    bub.className = 'hq-bubble';
    bub.setAttribute('aria-hidden', 'true');
    labels.appendChild(bub);
    ch.bubbleEl = bub;
    ch.bubbleVer = -1;
  }
  renderer.shadowMap.needsUpdate = true;

  // zone labels (grey dot + name, live head-count pill); a tap zooms to the zone
  // team signs above each desk cluster
  const teamSigns = CLUSTERS.map((c) => {
    const xs = c.at.map((p) => p[0]);
    const zs = c.at.map((p) => p[1]);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const mz = zs.reduce((a, b) => a + b, 0) / zs.length;
    const ry = c.ry ?? DESK_RY; // the sign floats over the monitors (the back of the desks)
    return { id: `team_${mx}_${mz}`, name: c.team, team: true, rect: [Math.min(...xs) - 1.2, Math.max(...xs) + 1.6, Math.min(...zs) - 1, Math.max(...zs) + 1],
             anchor: [mx - Math.sin(ry) * 0.55, 2.05, mz - Math.cos(ry) * 0.55] };
  });
  const zoneLabels = [...ZONES, ...teamSigns].map((z) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = z.team ? 'hq-zone hq-desk-sign' : 'hq-zone';
    el.innerHTML = z.team ? '<b></b><span hidden></span>' : '<i></i><b></b><span hidden></span>';
    el.querySelector('b').textContent = z.name;
    if (!z.team) { // numbered room label: coloured number disc like the design
      el.querySelector('i').textContent = z.n;
      el.style.setProperty('--acc', z.c);
    }
    const [x0, x1, z0, z1] = z.rect;
    el.onclick = (e) => { e.stopPropagation(); focusOn(new THREE.Vector3((x0 + x1) / 2, 0.5, (z0 + z1) / 2), 2.6); };
    labels.appendChild(el);
    return { ...z, el, anchor: new THREE.Vector3(...z.anchor), n: -1 };
  });

  // "Staf 9" pill (top-left) + vertical zoom buttons (bottom-right)
  const staff = document.createElement('div');
  staff.className = 'hq-staf';
  staff.innerHTML = `<i></i>Staf <b>${Object.keys(DESKS).length}</b>`;
  host.appendChild(staff);
  const zoomCtl = document.createElement('div');
  zoomCtl.className = 'hq-zoomctl';
  zoomCtl.innerHTML = '<button type="button" data-z="in" aria-label="Perbesar">+</button><button type="button" data-z="out" aria-label="Perkecil">−</button><button type="button" data-z="home" aria-label="Lihat seluruh lantai">⌂</button>';
  host.appendChild(zoomCtl);

  // ---------------------------------------------------------------- choreography
  const want = {}; // id -> {status, aktivitas}
  const rand = (a) => a[Math.floor(Math.random() * a.length)];
  const release = (ch) => {
    for (const s of SEATS) if (s.by === ch.id) s.by = null;
    for (const s of SPOTS) if (s.by === ch.id) s.by = null;
  };
  const propFor = (pose) => (pose === 'drink' ? 'cup' : pose === 'phone' ? 'phone' : null);
  const CHAT = { stretch: ['Hmmh... peregangan dulu'], drink: ['Ngopi dulu ☕', 'Segeer…'], talk: ['Ide konten baru nih!', 'Trending apa hari ini?', 'Mantap, lanjut!'], phone: ['Bentar, telepon dulu'] };
  const chatter = (pose) => {
    const p = { stretch: 1, drink: 0.3, talk: 0.3, phone: 0.15 }[pose] || 0;
    return Math.random() < p ? [{ type: 'say', text: rand(CHAT[pose]), dur: 4 }] : [];
  };
  function goSit(ch, key, label, pose) {
    release(ch);
    const seatW = ch.desk.seatWorld;
    ch.setPlan(key, [
      { type: 'do', fn: (c) => c.setProp(null) },
      { type: 'walk', to: seatW.clone(), speed: key === 'desk' ? 'hurry' : 'walk' },
      { type: 'sit', heading: ch.desk.heading },
      { type: 'pose', name: pose },
    ], label);
  }
  function wander(ch) {
    release(ch);
    const freeSeats = SEATS.filter((s) => !s.by);
    if (freeSeats.length && Math.random() < 0.45) {
      const s = rand(freeSeats);
      s.by = ch.id;
      const pose = rand(s.poses);
      ch.setPlan('wander', [
        { type: 'do', fn: (c) => c.setProp(null) },
        { type: 'walk', to: new THREE.Vector3(s.x, 0, s.z), speed: 'stroll' },
        { type: 'sit', heading: s.h },
        { type: 'do', fn: (c) => c.setProp(propFor(pose)) },
        ...chatter(pose),
        { type: 'pose', name: pose === 'drink' ? 'idleSeat' : pose, dur: 8 + Math.random() * 10 },
      ], s.label);
      return;
    }
    const spots = SPOTS.filter((s) => !s.by);
    const s = rand(spots.length ? spots : SPOTS);
    s.by = ch.id;
    const to = nav.snap(s.x + (Math.random() - 0.5) * 0.2, s.z + (Math.random() - 0.5) * 0.2);
    const face = s.to ? Math.atan2(s.to[0] - to.x, s.to[1] - to.z) : s.face ?? Math.random() * Math.PI * 2;
    const pose = rand(s.poses);
    ch.setPlan('wander', [
      { type: 'do', fn: (c) => c.setProp(null) },
      { type: 'walk', to, speed: 'stroll' },
      { type: 'do', fn: (c) => c.setProp(propFor(pose)) },
      ...chatter(pose),
      { type: 'pose', name: pose, dur: 6 + Math.random() * 8, face },
    ], s.label);
  }

  // ---------------------------------------------------------------- keep everyone where they were across page reloads
  let snap = null;
  try {
    const raw = JSON.parse(localStorage.getItem(SNAP_KEY) || 'null');
    if (raw && raw.v === SNAP_VER && Date.now() - raw.t < 30 * 60 * 1000) snap = raw.c; // older than 30 min: start fresh
  } catch { snap = null; }
  function saveSnap() {
    try {
      const c = {};
      for (const [id, ch] of Object.entries(chars)) {
        const p = ch.group.position;
        c[id] = { x: p.x, z: p.z, h: ch.heading, sit: ch.sit, pose: ch.pose, key: ch.planKey || '', prop: ch.propNow || null,
                  label: ch.activity || '', st: want[id]?.status || 'idle' };
      }
      localStorage.setItem(SNAP_KEY, JSON.stringify({ t: Date.now(), v: SNAP_VER, c }));
    } catch { /* storage blocked: nothing to keep */ }
  }
  window.addEventListener('pagehide', saveSnap);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveSnap(); });
  setInterval(saveSnap, 2000);

  /** first apply after a reload: put the person back exactly where they were and carry on from there (no walk-in) */
  function resume(id) {
    const s0 = snap?.[id];
    if (!s0) return false;
    delete snap[id];
    const ch = chars[id];
    const st = want[id]?.status || 'idle';
    if (s0.st !== st) return false; // status changed while away: let the normal plan move them
    const key = st === 'kerja' || st === 'error' ? 'desk' : st === 'selesai' ? 'desk-done' : 'wander';
    if (key !== 'wander') {
      ch.onPlanDone = null;
      if ((s0.x - ch.desk.seatWorld.x) ** 2 + (s0.z - ch.desk.seatWorld.z) ** 2 > 0.05) return false; // not at the desk: walk there
    }
    ch.group.position.set(s0.x, 0, s0.z);
    ch.heading = s0.h;
    ch.group.rotation.y = s0.h;
    ch.sit = s0.sit;
    if (key !== 'wander') {
      ch.setPlan(key, [{ type: 'pose', name: st === 'kerja' ? 'type' : st === 'error' ? 'frustrated' : 'idleSeat' }], want[id]?.aktivitas || '');
      return true;
    }
    // idle: re-claim the seat / spot they were using, hold the pose a little longer, then wander as usual
    for (const s of [...SEATS, ...SPOTS]) if (!s.by && Math.hypot(s.x - s0.x, s.z - s0.z) < 0.45) { s.by = id; break; }
    ch.onPlanDone = (c) => { if ((want[id]?.status || 'idle') === 'idle') wander(c); };
    // whoever was walking keeps walking right away; the others hold their pose only briefly and at different
    // moments (user, 9 Des 2026: everyone froze for 4–10 s on opening the app, then all moved at once)
    if (!s0.pose || s0.pose === 'walk') {
      ch.setProp(s0.prop);
      wander(ch);
      return true;
    }
    ch.setPlan('wander', [
      { type: 'do', fn: (c) => c.setProp(s0.prop) },
      { type: 'pose', name: s0.pose, dur: 0.3 + Math.random() * 2.2 },
    ], s0.label || (s0.sit > 0.5 ? 'Santai di lounge' : 'Santai'));
    return true;
  }

  /** first apply without a saved snapshot (first visit, or away > 30 min): drop everyone straight into the middle of
   *  their own activity across the floor instead of a crowd in the lobby that all starts walking at once
   *  (user, 9 Des 2026: "kek ada aktivitas sendiri2, biar kek real") */
  const fresh = new Set(Object.keys(chars).filter((id) => !snap?.[id]));
  function scatter(id, key, st, w) {
    if (!fresh.delete(id)) return false;
    const ch = chars[id];
    if (key !== 'wander') { // already at the desk, mid-task
      ch.group.position.copy(ch.desk.seatWorld);
      ch.heading = ch.desk.heading ?? Math.PI;
      ch.group.rotation.y = ch.heading;
      ch.sit = 1;
      ch.onPlanDone = null;
      ch.setPlan(key, [{ type: 'pose', name: st === 'kerja' ? 'type' : st === 'error' ? 'frustrated' : 'idleSeat' }], w.aktivitas || '');
      return true;
    }
    ch.onPlanDone = (c) => { if ((want[id]?.status || 'idle') === 'idle') wander(c); };
    const r = Math.random();
    const freeSeats = SEATS.filter((q) => !q.by);
    const freeSpots = SPOTS.filter((q) => !q.by);
    if (r < 0.25 || (!freeSeats.length && !freeSpots.length)) { // somewhere along the way, already walking
      const q = rand(SPOTS);
      ch.group.position.copy(nav.snap(q.x + (Math.random() - 0.5) * 1.6, q.z + (Math.random() - 0.5) * 1.6));
      wander(ch);
      return true;
    }
    const hold = 1 + Math.random() * 9; // each one is at a different point of what they are doing
    if (r < 0.65 && freeSeats.length) {
      const q = rand(freeSeats);
      q.by = id;
      const pose = rand(q.poses);
      ch.group.position.set(q.x, 0, q.z);
      ch.heading = q.h;
      ch.group.rotation.y = q.h;
      ch.sit = 1;
      ch.setPlan('wander', [
        { type: 'do', fn: (c) => c.setProp(propFor(pose)) },
        { type: 'pose', name: pose === 'drink' ? 'idleSeat' : pose, dur: hold },
      ], q.label);
      return true;
    }
    const q = rand(freeSpots.length ? freeSpots : SPOTS);
    q.by = id;
    const to = nav.snap(q.x + (Math.random() - 0.5) * 0.2, q.z + (Math.random() - 0.5) * 0.2);
    const face = q.to ? Math.atan2(q.to[0] - to.x, q.to[1] - to.z) : q.face ?? Math.random() * Math.PI * 2;
    const pose = rand(q.poses);
    ch.group.position.copy(to);
    ch.heading = face;
    ch.group.rotation.y = face;
    ch.setPlan('wander', [
      { type: 'do', fn: (c) => c.setProp(propFor(pose)) },
      { type: 'pose', name: pose, dur: hold, face },
    ], q.label);
    return true;
  }

  function apply(id) {
    const ch = chars[id];
    const w = want[id] || { status: 'idle' };
    const st = w.status;
    ch.applyAgent({ id, name: agents[id].nama, role: agents[id].peran, status: STATUS_MAP[st] || 'idle', currentTask: w.aktivitas });
    ch.deskMode = st === 'kerja' ? 'working' : 'idle';
    const key = st === 'kerja' || st === 'error' ? 'desk' : st === 'selesai' ? 'desk-done' : 'wander';
    if (ch.planKey === key && ch.plan) return;
    if (resume(id)) return;
    if (scatter(id, key, st, w)) return;
    if (key === 'wander') {
      ch.onPlanDone = (c) => { if ((want[id]?.status || 'idle') === 'idle') wander(c); };
      wander(ch);
    } else {
      ch.onPlanDone = null;
      goSit(ch, key, w.aktivitas || '', st === 'kerja' ? 'type' : st === 'error' ? 'frustrated' : 'idleSeat');
      if (st === 'selesai') ch.say('Selesai ✓', 4);
      if (st === 'error') ch.say('Aduh, error…', 4);
    }
  }

  // ---------------------------------------------------------------- rapat pagi (morning meeting in 02 Ruang Rapat)
  // Everyone walks into the meeting room and sits: 29 chairs around the long table (Bos at the head, screen-left end).
  // Then each speaker of the minutes talks in turn (speech bubble + talking pose), and afterwards
  // everybody goes back to what data/status.json says they are doing.
  // the table runs along z (MEET is set up with the room): head chair at the +z end, 12 chairs on each long side
  const MEET_SEATS = [];
  {
    const xc = MEET.depth / 2 + 0.36;
    const step = MEET.len / MEET.perSide;
    const zh = MEET.z + MEET.len / 2 + 0.4;
    MEET_SEATS.push({ x: MEET.x, z: zh, ax: MEET.x, az: zh + 0.7 }); // head
    for (let i = 0; i < MEET.perSide; i++) {
      const z = MEET.z + MEET.len / 2 - step * (i + 0.5);
      MEET_SEATS.push({ x: MEET.x - xc, z, ax: MEET.x - xc - 0.35, az: z });
      MEET_SEATS.push({ x: MEET.x + xc, z, ax: MEET.x + xc + 0.35, az: z });
    }
    for (const m of MEET_SEATS) { // the head faces along the table, the sides across it
      m.h = Math.abs(m.x - MEET.x) < 0.01 ? faceTo(m.x, m.z, MEET.x, MEET.z) : faceTo(m.x, m.z, MEET.x, m.z);
      nav.addSeat(m.x, m.z, m.ax, m.az);
    }
  }
  const MEET_STAND = [[XA - 0.9, 13.4], [XA - 0.9, 12.4], [XA - 0.9, 11.4], [XA - 0.9, 10.4], [XA - 0.9, 9.4], [XA - 0.9, 8.4], [XA - 0.9, 7.4], [XA - 0.9, 6.4], [XA - 0.9, 5.4], [XA - 0.9, 4.4]]; // overflow only (more agents than the 29 chairs)
  const MEET_ORDER = ['bos', 'editor', 'yt_editor', 'tt_kurator', 'strategist', 'yt_riset', 'tt_editor', 'qc', 'yt_qc', 'studio',
    'radar', 'detektif', 'narator', 'copywriter', 'affiliate', 'asisten', 'yt_naskah', 'tt_copy', 'analis', 'an_strategi', 'gk_editor', 'gk_penulis', 'gk_bahasa', 'gk_animator',
    'mh_editor', 'mh_riset', 'mh_penulis', 'mh_studio', 'mh_thumb', 'dc_editor', 'dc_riset', 'dc_penulis', 'dc_suara', 'dc_animator', 'dc_sound',
    'in_editor', 'in_riset', 'in_penulis', 'in_animator', 'in_sound'];
  const HEADS = { div_ig: 'editor', div_yt: 'yt_editor', div_tt: 'tt_kurator', div_an: 'analis', div_gk: 'gk_editor', div_mh: 'mh_editor', div_dc: 'dc_editor', div_in: 'in_editor' };
  let meeting = null;
  /** lines: [{dari, teks}] → plays the meeting; cb.onLine(i, line, speakerId) / cb.onEnd() */
  function playMeeting(lines, cb = {}) {
    stopMeeting(false);
    const ids = [...MEET_ORDER.filter((id) => chars[id]), ...Object.keys(chars).filter((id) => !MEET_ORDER.includes(id))];
    const stands = MEET_STAND.map(([x, z]) => nav.snap(x, z));
    const m = { events: [], cb, clock: 0, t0: -1, seats: [] };
    meeting = m;
    labels.classList.add('in-meeting'); // name tags off during the meeting so the speech bubbles stay readable
    ids.forEach((id, i) => {
      const ch = chars[id];
      release(ch);
      ch.onPlanDone = null;
      const delay = { type: 'pose', name: ch.sit > 0.5 ? 'idleSeat' : 'stand', dur: 0.15 * i }; // staggered walk-in
      if (i < MEET_SEATS.length) {
        const st = MEET_SEATS[i];
        m.seats.push(ch);
        ch.setPlan('rapat', [{ type: 'do', fn: (c) => c.setProp(null) }, delay, { type: 'walk', to: new THREE.Vector3(st.x, 0, st.z), speed: 'walk' },
          { type: 'sit', heading: st.h }, { type: 'pose', name: 'listen', dur: 999 }], 'Rapat pagi');
      } else {
        const p = stands[(i - MEET_SEATS.length) % stands.length];
        const face = Math.atan2(MEET.x - p.x, MEET.z - p.z);
        ch.setPlan('rapat', [{ type: 'do', fn: (c) => c.setProp(null) }, delay, { type: 'walk', to: p, speed: 'walk' },
          { type: 'pose', name: 'listen', dur: 999, face }], 'Rapat pagi');
      }
    });
    focusOn(new THREE.Vector3(MEET.x, 0.5, MEET.z), 2.0);
    // the minutes start once everyone has sat down (or after 40 s of animation); timing runs on animation time, so a
    // hidden/minimised app pauses the meeting instead of letting the talk run ahead of the walk-in
    let t = 1.2;
    const say = (id, text, dur) => {
      const ch = chars[id];
      if (!ch) return;
      for (const c of Object.values(chars)) c.labelEl.classList.toggle('speaking', c === ch); // only the speaker's name shows
      ch.setPlan('rapat', [{ type: 'pose', name: 'talk', dur }, { type: 'pose', name: 'listen', dur: 999 }], 'Rapat pagi');
    };
    lines.forEach((ln, i) => {
      const who = chars[ln.dari] ? ln.dari : HEADS[ln.dari] || 'bos';
      const dur = Math.min(10, Math.max(4.5, 2.5 + String(ln.teks).length / 22));
      m.events.push({ at: t, fn: () => { say(who, String(ln.teks), dur); cb.onLine?.(i, ln, who); } });
      t += dur + 0.6;
    });
    m.events.push({ at: t + 1.5, fn: () => stopMeeting(true) });
  }
  function meetingTick(dt) {
    const m = meeting;
    if (!m) return;
    m.clock += dt;
    if (m.t0 < 0) {
      if (m.clock > 25 || m.seats.every((c) => c.sit > 0.9 && !c.step?.path)) m.t0 = m.clock;
      return;
    }
    while (m.events.length && m.events[0].at <= m.clock - m.t0) m.events.shift().fn();
  }
  function stopMeeting(done) {
    const m = meeting;
    if (!m) return;
    meeting = null;
    labels.classList.remove('in-meeting');
    for (const c of Object.values(chars)) c.labelEl.classList.remove('speaking');
    for (const id of Object.keys(chars)) { chars[id].planKey = ''; apply(id); }
    if (done) animateTo(1, 0, 0);
    m.cb.onEnd?.(done);
  }

  function setAgents(map) {
    let busy = 0;
    for (const id of Object.keys(chars)) {
      const prev = want[id]?.status;
      want[id] = map[id] || { status: 'idle' };
      if (!meeting && (prev !== want[id].status || !chars[id].plan)) apply(id);
      const st = want[id].status;
      if (st === 'kerja') busy += 1;
      const lbl = chars[id].labelEl;
      lbl.dataset.st = st;
      lbl.querySelector('span').textContent = PILL[st] || 'IDLE';
    }
    staff.classList.toggle('busy', busy > 0);
    staff.title = busy ? `${busy} sedang kerja` : 'Semua siaga';
  }

  // ---------------------------------------------------------------- picking
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  renderer.domElement.addEventListener('click', (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.userData.agentId);
    if (hit) onAgentClick?.(hit.object.userData.agentId);
  });

  // ---------------------------------------------------------------- sizing: home view frames the whole floor
  const fit = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  {
    const p = new THREE.Vector3();
    for (const x of [X0 - 0.3, X1 + 0.15]) {
      for (const z of [Z0 - 0.3, Z1 + 0.15]) {
        for (const y of [-0.5, x < X1 || z < Z1 ? H + 0.1 : 0.2]) {
          p.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
          fit.minX = Math.min(fit.minX, p.x);
          fit.maxX = Math.max(fit.maxX, p.x);
          fit.minY = Math.min(fit.minY, p.y);
          fit.maxY = Math.max(fit.maxY, p.y);
        }
      }
    }
  }
  // zoom 1 = whole floor; pinch / wheel / buttons zoom up to ZMAX, drag pans while zoomed (view-space offset)
  let zoom = 1;
  const pan = { x: 0, y: 0 };
  const ZMAX = 7;
  const view = { w: 1, h: 1 }; // current world-units per canvas (set in resize)
  let anim = null;
  function animateTo(z, px, py, dur = 0.55) {
    if (REDUCED_MOTION.matches) dur = 0.01;
    anim = { z0: zoom, x0: pan.x, y0: pan.y, z1: Math.min(ZMAX, Math.max(1, z)), x1: px, y1: py, t0: performance.now(), dur: dur * 1000 };
  }
  /** fly so `world` is centred at zoom z */
  function focusOn(world, z) {
    const v = world.clone().applyMatrix4(camera.matrixWorldInverse);
    animateTo(z, v.x - (fit.minX + fit.maxX) / 2, v.y - (fit.minY + fit.maxY) / 2);
  }
  function setZoom(z, ax = 0.5, ay = 0.5) { // keep the point under the fingers/cursor still while zooming
    anim = null;
    const nz = Math.min(ZMAX, Math.max(1, z));
    const fx = (ax - 0.5) * view.w;
    const fy = (0.5 - ay) * view.h;
    pan.x += fx - fx * (zoom / nz);
    pan.y += fy - fy * (zoom / nz);
    zoom = nz;
    if (zoom <= 1.001) { pan.x = pan.y = 0; }
    resize();
  }
  zoomCtl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.stopPropagation();
    const k = b.dataset.z;
    if (k === 'home') animateTo(1, 0, 0);
    else {
      const base = anim ? anim.z1 : zoom; // quick repeated taps keep stepping
      const nz = Math.min(ZMAX, Math.max(1, base * (k === 'in' ? 1.5 : 1 / 1.5)));
      animateTo(nz, nz <= 1.001 ? 0 : anim ? anim.x1 : pan.x, nz <= 1.001 ? 0 : anim ? anim.y1 : pan.y, 0.3);
    }
  });
  const cv = renderer.domElement;
  const ptrs = new Map();
  let pinch = 0;
  let dragged = 0;
  cv.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 1) return;
    e.preventDefault();
    const r = cv.getBoundingClientRect();
    setZoom(zoom * Math.exp(-e.deltaY * 0.0022), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }, { passive: false });
  cv.addEventListener('pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged = 0;
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  cv.addEventListener('pointermove', (e) => {
    const prev = ptrs.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    ptrs.set(e.pointerId, cur);
    const r = cv.getBoundingClientRect();
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) setZoom(zoom * (d / pinch), ((a.x + b.x) / 2 - r.left) / r.width, ((a.y + b.y) / 2 - r.top) / r.height);
      pinch = d;
      dragged = 99;
    } else if (zoom > 1.001) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      dragged += Math.abs(dx) + Math.abs(dy);
      anim = null;
      pan.x -= (dx / r.width) * view.w;
      pan.y += (dy / r.height) * view.h;
      resize();
    }
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('click', (e) => { if (dragged > 6) e.stopImmediatePropagation(); }, true); // a drag is not a tap

  let fitted = false;
  function resize() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    fitted = true;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px';
    renderer.domElement.style.height = h + 'px';
    const aspect = w / h;
    const bw = (fit.maxX - fit.minX) * 1.02;
    const bh = (fit.maxY - fit.minY) * 1.02 + (36 / h) * (fit.maxY - fit.minY); // room for the top pills
    let vw = bw;
    let vh = bw / aspect;
    if (vh < bh) {
      vh = bh;
      vw = bh * aspect;
    }
    const bx = (fit.minX + fit.maxX) / 2;
    const by = (fit.minY + fit.maxY) / 2 + (18 / h) * vh;
    const fullW = vw;
    const fullH = vh;
    vw /= zoom;
    vh /= zoom;
    // keep the zoomed window inside the whole-floor view
    pan.x = Math.max(-(fullW - vw) / 2, Math.min((fullW - vw) / 2, pan.x));
    pan.y = Math.max(-(fullH - vh) / 2, Math.min((fullH - vh) / 2, pan.y));
    const cx = bx + pan.x;
    const cy = by + pan.y;
    view.w = vw;
    view.h = vh;
    // phones: let a one-finger swipe scroll the page until zoomed in; then it pans the office
    cv.style.touchAction = zoom > 1.001 || host.classList.contains('full') ? 'none' : 'pan-y';
    labels.classList.toggle('compact', w < 480 && zoom < 2.3);
    labels.classList.toggle('tiny', w < 480 && zoom < 1.35);
    camera.left = cx - vw / 2;
    camera.right = cx + vw / 2;
    camera.top = cy + vh / 2;
    camera.bottom = cy - vh / 2;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ---------------------------------------------------------------- loop
  const v = new THREE.Vector3();
  const hands = clock.userData.hands;
  let last = performance.now();
  let raf = 0;
  let running = false;
  let clockAt = 0;
  let countAt = 0;
  let declutterAt = 0;
  const inRect = (p, [x0, x1, z0, z1]) => p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1;
  function place(el, world, w, h, dy = 0) {
    v.copy(world).project(camera);
    const x = ((v.x + 1) / 2) * w;
    const y = ((1 - v.y) / 2) * h + dy;
    const off = x < -80 || x > w + 80 || y < -40 || y > h + 80;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    el.style.visibility = off ? 'hidden' : '';
  }
  /** zone labels never cover agent labels (or each other) */
  function declutter() {
    const placed = [];
    for (const ch of Object.values(chars)) {
      ch.lw = ch.labelEl.offsetWidth;
      ch.lh = ch.labelEl.offsetHeight;
      const r = ch.labelEl.getBoundingClientRect();
      if (r.width) placed.push(r);
    }
    const hit = (r) => placed.some((b) => r.left < b.right + 2 && r.right > b.left - 2 && r.top < b.bottom + 2 && r.bottom > b.top - 2);
    // team signs above the desks always show (they name the people below); room labels give way to them
    for (const z of zoneLabels.filter((q) => q.team)) {
      z.el.classList.remove('covered');
      const r = z.el.getBoundingClientRect();
      if (r.width) placed.push(r);
    }
    for (const z of zoneLabels) {
      if (z.team) continue;
      z.el.classList.remove('covered');
      const r = z.el.getBoundingClientRect();
      if (!r.width) continue;
      if (hit(r)) z.el.classList.add('covered');
      else placed.push(r);
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    // the meeting runs on real time (capped so a hidden/minimised app still pauses it): on a slow phone the 3D drops
    // frames and the 0.05 s cap would stretch the 40 s walk-in and every line to minutes
    const meetDt = Math.min(0.5, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    meetingTick(meetDt);
    if (!REDUCED_MOTION.matches) F.SWAY_U.value = t;
    if (anim) {
      const k0 = Math.min(1, (now - anim.t0) / anim.dur);
      const k = k0 < 0.5 ? 4 * k0 ** 3 : 1 - (-2 * k0 + 2) ** 3 / 2;
      zoom = anim.z0 + (anim.z1 - anim.z0) * k;
      pan.x = anim.x0 + (anim.x1 - anim.x0) * k;
      pan.y = anim.y0 + (anim.y1 - anim.y0) * k;
      if (k0 >= 1) anim = null;
      resize();
    }
    if (now - clockAt > 1000) {
      clockAt = now;
      const d = new Date();
      const mins = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
      hands.m.rotation.z = -((mins % 60) / 60) * Math.PI * 2;
      hands.h.rotation.z = -((mins % 720) / 720) * Math.PI * 2;
    }
    const list = Object.values(chars);
    for (const ch of list) {
      if (ch.status === 'working') ch.progress = ((t * 0.08 + ch.seed % 7 / 7) % 1);
      ch.update(dt, t, camera.quaternion);
      ch.desk.screen?.tick(now);
    }
    blobs.update(list);
    if (!fitted) resize();
    if (!fitted) return; // host still hidden: don't render with an unfitted camera
    renderer.render(scene, camera);
    const w = host.clientWidth;
    const h = host.clientHeight;
    // labels follow heads (neighbours that would overlap are stacked upwards); bubbles sit just above them
    const placed = [];
    const lab = list.map((ch) => {
      v.copy(ch.group.position);
      v.y += 2.15 - 0.37 * ch.sit;
      v.project(camera);
      return { ch, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, w: ch.lw || 40, h: ch.lh || 20 };
    }).sort((a, b) => b.y - a.y);
    const inMeet = Boolean(meeting);
    for (const L of lab) {
      const y0 = L.y; // above the head, before the name tags are stacked out of each other's way
      for (let k = 0; k < 4; k++) {
        const o = placed.find((p) => Math.abs(p.x - L.x) < (p.w + L.w) / 2 + 2 && Math.abs(p.y - L.y) < (p.h + L.h) / 2 + 1);
        if (!o) break;
        L.y = o.y - o.h - 2;
      }
      placed.push(L);
      const { ch } = L;
      const off = L.x < -80 || L.x > w + 80 || L.y < -40 || L.y > h + 80;
      ch.labelEl.style.transform = `translate(${L.x.toFixed(1)}px, ${(inMeet ? y0 : L.y).toFixed(1)}px) translate(-50%, -100%)`;
      ch.labelEl.style.visibility = off ? 'hidden' : '';
      const b = ch.bubble;
      const on = b.until > now && b.text;
      if (on && ch.bubbleVer !== b.ver) {
        ch.bubbleVer = b.ver;
        ch.bubbleEl.textContent = b.text;
      }
      ch.bubbleEl.classList.toggle('show', Boolean(on));
      // in the meeting the name tags are hidden, so the bubble sits right above the speaker's head
      if (on) ch.bubbleEl.style.transform = `translate(${L.x.toFixed(1)}px, ${(inMeet ? y0 : L.y - L.h - 3).toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const z of zoneLabels) place(z.el, z.anchor, w, h);
    if (now - countAt > 1000) {
      countAt = now;
      for (const z of zoneLabels) {
        if (!z.count) continue;
        const n = list.filter((ch) => inRect(ch.group.position, z.rect)).length;
        if (n === z.n) continue;
        z.n = n;
        const pill = z.el.querySelector('span');
        pill.textContent = `${n} orang`;
        pill.hidden = !n;
        z.el.classList.toggle('busy', n > 0);
      }
    }
    if (now - declutterAt > 300) {
      declutterAt = now;
      declutter();
    }
  }
  return {
    setAgents,
    playMeeting,
    stopMeeting: () => stopMeeting(false),
    get inMeeting() { return Boolean(meeting); },
    start() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
}
