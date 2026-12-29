// Effects + props for the generic Inside episodes. Effects are pure functions of time (Remotion renders frames in any
// order): every particle position comes from (effect seed, particle index, local time). Particles live in a few
// instanced pools (emissive glow spheres for bloom, soft additive halos, solid molecules, rings, arrows, white blood
// cells, light streaks) so one episode costs the same draw calls whatever it uses.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { AIR_LEN, BLOCK_D, airAt, type P } from "../AnatomiPixel";
import { canvasTex, v3, type Mats, type Tex } from "./kit";
import { NERVE_PATHS, nerveCurve } from "./organs";
import type { Stations } from "./stations";
import { clamp01, prand, smooth, type ActiveFx, type FS } from "./types";

type Pool = { mesh: THREE.InstancedMesh; n: number; max: number; color: boolean };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), _d = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// default anchor of each effect in the body (macro) when the episode gives none
const MACRO_AT: Record<string, string> = {
  bolus: "mouth", airflow: "throat", blockage: "throat", heat: "chest", cold: "mouth", sweat: "forehead", swelling: "belly_skin", histamine: "belly_skin",
  venom: "belly_skin", inflammation: "chest", pain: "head", caffeine: "heart", sugar: "heart", alcohol: "brain", adrenaline: "adrenals", sneeze: "nose",
  o2: "lungs", co2: "lungs", immune: "neck_nodes", uv: "belly_skin", light: "eye", tears: "eye", melatonin: "pineal", endorphins: "brain", cortisol: "adrenals",
  insulin: "pancreas", glow: "chest", adenosine: "brain", heartbeat: "heart",
};
const RELEASE: Record<string, string> = { melatonin: "#8aa0ff", endorphins: "#ff7ad0", cortisol: "#ffb040", insulin: "#5af0a0", adrenaline: "#ffa030" };
const SPACE_NERVE: Record<string, string> = { skin: "skin", muscle: "muscle", neuron: "axon", inner_ear: "ear", eyeball: "optic", body: "spinal" };

export const buildFx = (root: THREE.Group, T: Tex, M: Mats, stations: Stations, macroBlood: THREE.Curve<THREE.Vector3>[]) => {
  const pools: Pool[] = [];
  const pool = (geo: THREE.BufferGeometry, mat: THREE.Material, max: number, color = true) => {
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.frustumCulled = false;
    if (color) { mesh.setColorAt(0, new THREE.Color(1, 1, 1)); }
    root.add(mesh);
    const p = { mesh, n: 0, max, color };
    pools.push(p);
    return p;
  };
  const haloTex = canvasTex((ctx) => { const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256); }, true, 1);
  haloTex.wrapS = haloTex.wrapT = THREE.ClampToEdgeWrapping;
  const glow = pool(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 1400);
  const halo = pool(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 160);
  const solid = pool(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshPhysicalMaterial({ roughness: 0.15, clearcoat: 1, sheen: 0.4 }), 500);
  const water = pool(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshPhysicalMaterial({ color: "#d8f0ff", roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.6, emissive: new THREE.Color("#3a6a80").multiplyScalar(0.35) }), 260, false);
  const cube = pool(new RoundedBoxGeometry(1, 1, 1, 2, 0.12), new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.25, clearcoat: 1, transparent: true, opacity: 0.92, emissive: new THREE.Color("#606060") }), 260, false);
  const hex = pool(new THREE.CylinderGeometry(1, 1, 0.45, 6), new THREE.MeshPhysicalMaterial({ color: "#c88a3a", roughness: 0.3, clearcoat: 1, emissive: new THREE.Color("#7a4a10").multiplyScalar(0.8) }), 260, false);
  const ring = pool(new THREE.TorusGeometry(1, 0.04, 6, 48), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false }), 60);
  const arrowG = new THREE.ConeGeometry(0.045, 0.13, 8); arrowG.rotateZ(-Math.PI / 2);
  const arrow = pool(arrowG, new THREE.MeshBasicMaterial({ toneMapped: false }), 80);
  const wbcG = new THREE.IcosahedronGeometry(1, 3); { const p = wbcG.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { _p.set(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + 0.08 * Math.sin(_p.x * 9) * Math.sin(_p.y * 8) * Math.sin(_p.z * 7); p.setXYZ(i, _p.x * k, _p.y * k, _p.z * k); } wbcG.computeVertexNormals(); }
  const wbc = pool(wbcG, new THREE.MeshPhysicalMaterial({ color: "#f4f2ff", roughness: 0.3, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color("#d0d8ff"), emissive: new THREE.Color("#4a4a70").multiplyScalar(0.5), normalMap: T.bump, normalScale: new THREE.Vector2(0.6, 0.6) }), 30, false);
  const streakG = new THREE.CylinderGeometry(1, 1, 1, 6, 1); streakG.translate(0, 0.5, 0);
  const streak = pool(streakG, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }), 120);
  const accent = new THREE.PointLight("#ff5040", 0, 14, 2); root.add(accent);

  const put = (pl: Pool, pos: THREE.Vector3, scale: number | THREE.Vector3, color?: THREE.Color | string, q?: THREE.Quaternion) => {
    if (pl.n >= pl.max) return;
    _m.compose(pos, q ?? _q.identity(), typeof scale === "number" ? _s.setScalar(scale) : scale);
    pl.mesh.setMatrixAt(pl.n, _m);
    if (pl.color && color) pl.mesh.setColorAt(pl.n, typeof color === "string" ? _c.set(color) : color);
    pl.n++;
  };
  const camQ = new THREE.Quaternion();
  const haloAt = (pos: THREE.Vector3, size: number, color: string, k: number) => put(halo, pos, _d.set(size, size, size), _c.set(color).multiplyScalar(k), camQ);

  // ---- props ----
  const propM = {
    bee: (() => {
      const g = new THREE.Group();
      const stripeT = canvasTex((ctx) => { for (let x = 0; x < 256; x++) { ctx.fillStyle = Math.floor(x / 32) % 2 ? "#1a120a" : "#f2b62a"; ctx.fillRect(x, 0, 1, 256); } }, true, 1);
      const fuzz = new THREE.MeshPhysicalMaterial({ color: "#c8902c", roughness: 0.8, sheen: 1, sheenColor: new THREE.Color("#ffe0a0"), sheenRoughness: 0.3, normalMap: T.fiber, normalScale: new THREE.Vector2(1.2, 1.2) });
      const dark = new THREE.MeshPhysicalMaterial({ color: "#1c140c", roughness: 0.35, clearcoat: 1 });
      const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.33, 24, 18), fuzz); g.add(thorax);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), fuzz); head.scale.set(0.9, 1, 1.05); head.position.set(0.42, 0.02, 0); g.add(head);
      for (const z of [-0.12, 0.12]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), new THREE.MeshPhysicalMaterial({ color: "#120c08", roughness: 0.1, clearcoat: 1 })); e.position.set(0.5, 0.06, z * 1.25); e.scale.set(0.7, 1.3, 0.55); g.add(e); }
      const abdPiv = new THREE.Group(); abdPiv.position.set(-0.22, 0, 0); g.add(abdPiv);
      const abdG = new THREE.SphereGeometry(0.36, 28, 20); abdG.rotateZ(Math.PI / 2);
      const abd = new THREE.Mesh(abdG, new THREE.MeshPhysicalMaterial({ map: stripeT, roughness: 0.55, sheen: 0.8, sheenColor: new THREE.Color("#ffe0a0"), clearcoat: 0.3 })); abd.scale.set(1.45, 0.95, 0.95); abd.position.set(-0.45, -0.05, 0); abdPiv.add(abd);
      const sting = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.28, 8), dark); sting.rotation.z = Math.PI / 2; sting.position.set(-1.0, -0.08, 0); abdPiv.add(sting);
      const wingM = new THREE.MeshPhysicalMaterial({ color: "#eef6ff", roughness: 0.1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, iridescence: 1, iridescenceIOR: 1.6, depthWrite: false, emissive: new THREE.Color("#405060").multiplyScalar(0.2) });
      const wings = [-1, 1].map((sd) => { const piv = new THREE.Group(); piv.position.set(0.0, 0.25, sd * 0.12); g.add(piv); const w = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), wingM); w.scale.set(1, 0.34, 1); w.rotation.x = Math.PI / 2; w.position.set(-0.25, 0, sd * 0.42); piv.add(w); return { piv, sd }; });
      for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.5, 6), dark); const sd = i % 2 ? 1 : -1; l.position.set(0.15 - Math.floor(i / 2) * 0.17, -0.3, sd * 0.2); l.rotation.set(sd * 0.6, 0, 0.3); g.add(l); }
      for (const z of [-0.08, 0.08]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), dark); a.position.set(0.62, 0.22, z); a.rotation.z = -0.8; g.add(a); }
      return { g, abdPiv, wings };
    })(),
    mosquito: (() => {
      const g = new THREE.Group();
      const m = new THREE.MeshPhysicalMaterial({ color: "#3a3028", roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color("#a09080") });
      const th = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), m); g.add(th);
      const ab = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.6, 4, 10), m); ab.rotation.z = Math.PI / 2 + 0.25; ab.position.set(-0.42, 0.06, 0); g.add(ab);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), m); hd.position.set(0.2, -0.02, 0); g.add(hd);
      const prob = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.5, 5), m); prob.position.set(0.32, -0.2, 0); prob.rotation.z = 0.9; g.add(prob);
      const wingM = new THREE.MeshPhysicalMaterial({ color: "#e8eef4", roughness: 0.05, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
      const wings = [-1, 1].map((sd) => { const piv = new THREE.Group(); piv.position.set(-0.02, 0.12, sd * 0.06); g.add(piv); const w = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), wingM); w.scale.set(1, 0.22, 1); w.rotation.x = Math.PI / 2; w.position.set(-0.32, 0, sd * 0.12); piv.add(w); return { piv, sd }; });
      for (let i = 0; i < 6; i++) { const sd = i % 2 ? 1 : -1; const l = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.9, 4), m); l.position.set(0.08 - Math.floor(i / 2) * 0.1, -0.3, sd * 0.22); l.rotation.set(sd * 0.9, 0, 0.2 - Math.floor(i / 2) * 0.3); g.add(l); }
      return { g, prob, wings };
    })(),
    ice_drink: (() => {
      const g = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 1.3, 40, 1, true), new THREE.MeshPhysicalMaterial({ color: "#eef8ff", roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
      g.add(glass);
      const waterM = new THREE.MeshPhysicalMaterial({ color: "#9fd8f0", roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.45, emissive: new THREE.Color("#2a5a70").multiplyScalar(0.3) });
      const wat = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.34, 1.0, 40), waterM); wat.position.y = -0.13; g.add(wat);
      const iceM = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.7, emissive: new THREE.Color("#7ab8d8").multiplyScalar(0.35) });
      for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.3, 0.3, 2, 0.05), iceM); c.position.set(Math.cos(i * 1.7) * 0.15, 0.1 + i * 0.12, Math.sin(i * 1.7) * 0.15); c.rotation.set(i, i * 0.7, 0.3); g.add(c); }
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 10), new THREE.MeshPhysicalMaterial({ color: "#ff5a5a", roughness: 0.3, clearcoat: 1 })); straw.position.set(0.12, 0.45, 0); straw.rotation.z = -0.25; g.add(straw);
      return { g };
    })(),
    coffee: (() => {
      const g = new THREE.Group();
      const cer = new THREE.MeshPhysicalMaterial({ color: "#f2f0ea", roughness: 0.15, clearcoat: 1 });
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.9, 40, 1, true), new THREE.MeshPhysicalMaterial({ color: "#f2f0ea", roughness: 0.15, clearcoat: 1, side: THREE.DoubleSide })));
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.38, 32), cer); bottom.rotation.x = Math.PI / 2; bottom.position.y = -0.45; g.add(bottom);
      const cof = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), new THREE.MeshPhysicalMaterial({ color: "#3a1e0c", roughness: 0.1, clearcoat: 1 })); cof.rotation.x = -Math.PI / 2; cof.position.y = 0.32; g.add(cof);
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 10, 24, Math.PI * 1.3), cer); h.position.set(-0.45, 0, 0); h.rotation.z = Math.PI * 0.35; g.add(h);
      return { g };
    })(),
    phone: (() => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new RoundedBoxGeometry(0.85, 1.7, 0.08, 4, 0.08), new THREE.MeshPhysicalMaterial({ color: "#1a1c20", roughness: 0.3, clearcoat: 1, metalness: 0.3 })));
      const scrT = canvasTex((ctx) => { const gr = ctx.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#8ab8ff"); gr.addColorStop(1, "#d8f0ff"); ctx.fillStyle = gr; ctx.fillRect(0, 0, 256, 256); ctx.fillStyle = "rgba(255,255,255,0.55)"; for (let i = 0; i < 6; i++) ctx.fillRect(30, 30 + i * 36, 196, 18); }, true, 1);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.56), new THREE.MeshBasicMaterial({ map: scrT, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) })); scr.position.z = 0.045; g.add(scr);
      return { g };
    })(),
    sun: (() => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd27a").multiplyScalar(4), toneMapped: false })));
      return { g };
    })(),
    food: (() => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 3), new THREE.MeshPhysicalMaterial({ color: "#a8743c", roughness: 0.75, normalMap: T.bump, normalScale: new THREE.Vector2(1.4, 1.4), clearcoat: 0.25, sheen: 0.4, sheenColor: new THREE.Color("#f0c080") })));
      return { g };
    })(),
    needle: (() => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.3, 24, 1, true), new THREE.MeshPhysicalMaterial({ color: "#f4fbff", roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })));
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.7, 20), new THREE.MeshPhysicalMaterial({ color: "#d8f4ff", transparent: true, opacity: 0.55, roughness: 0.05 })); liq.position.y = -0.25; g.add(liq);
      const plunger = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 10), new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.3 })); plunger.position.y = 0.9; g.add(plunger);
      const n = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 8), M.metal); n.position.y = -1.05; g.add(n);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.12, 12), new THREE.MeshPhysicalMaterial({ color: "#47b0e6", roughness: 0.3 })); hub.position.y = -0.7; g.add(hub);
      return { g, plunger, liq };
    })(),
    pillow: (() => {
      const g = new THREE.Group();
      const geo = new RoundedBoxGeometry(2.2, 0.55, 1.3, 6, 0.25);
      g.add(new THREE.Mesh(geo, M.fabric("#e8eef4")));
      return { g };
    })(),
  };
  for (const p of Object.values(propM)) { p.g.visible = false; p.g.traverse((o) => { o.castShadow = true; }); root.add(p.g); }
  // venom stinger left in the skin
  const stinger = new THREE.Group();
  { const s = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.4, 8), new THREE.MeshPhysicalMaterial({ color: "#1c140c", roughness: 0.3, clearcoat: 1 })); s.rotation.z = Math.PI; s.position.y = -0.2; stinger.add(s); // tip down into the skin
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 12), new THREE.MeshPhysicalMaterial({ color: "#d8c8a0", roughness: 0.3, clearcoat: 1, transparent: true, opacity: 0.8, emissive: new THREE.Color("#8a40c0").multiplyScalar(0.4) })); sac.position.y = 0.55; sac.scale.set(1, 1.3, 1); stinger.add(sac); }
  stinger.visible = false; root.add(stinger);

  const stationOf = (space: string) => (space === "body" ? null : stations[space]);
  const bloodOf = (space: string) => { const st = stationOf(space); return st ? (st.paths.blood ? [st.paths.blood] : []) : macroBlood; };
  const nerveOf = (space: string, id?: string): THREE.Curve<THREE.Vector3> | null => {
    const st = stationOf(space);
    if (st) return st.paths[id && st.paths[id] ? id : SPACE_NERVE[space]] ?? Object.values(st.paths)[0] ?? null;
    return nerveCurve(id && NERVE_PATHS[id] ? id : "spinal");
  };
  const sizeK = (space: string) => (space === "body" ? 1 : 3.2);
  const MACRO_EXCL = new Set(["swelling", "goosebumps", "crack", "contract", "spin", "pupil", "rbc_speed", "constrict", "dilate", "shiver", "hiccup", "heartbeat"]);

  const update = (fs: FS, cam: THREE.Camera, all: ActiveFx[], props: { id: string; at: string; act: string; u: number; dur: number; k: number }[]) => {
    for (const p of pools) p.n = 0;
    camQ.copy(cam.quaternion);
    accent.intensity = 0;
    let accentK = 0;
    const space = fs.space, K = sizeK(space), st = stationOf(space);
    const tint = { warm: 0, cold: 0, red: 0 };
    const where = (f: ActiveFx): THREE.Vector3 | null => {
      const a = f.at ? fs.anchor(f.at) : null;
      if (a && (f.at.includes(".") ? f.at.split(".")[0] === space : space === "body" ? !stations[f.at] : f.at === space)) return a;
      if (st) return st.points.site?.[0] ?? st.origin;
      return fs.anchor(MACRO_AT[f.id] ?? "chest");
    };
    const light = (pos: THREE.Vector3, color: string, k: number) => { if (k > accentK) { accentK = k; accent.position.copy(pos); accent.color.set(color); accent.intensity = k * (space === "body" ? 6 : 30); accent.distance = space === "body" ? 6 : 18; } };
    for (const f of all) {
      if (Math.abs(f.k) < 0.01 || (space === "body" && MACRO_EXCL.has(f.id))) continue;
      const P = where(f);
      if (!P) continue;
      const k = clamp01(Math.abs(f.k)), u = f.u, sd = f.seed;
      switch (f.id) {
        case "bolus": {
          if (space !== "body") break;
          const path: P[] = [[206, 110], [190, 112], [174, 120], [165, 136], [160, 160], [159, 200], [159, 240], [163, 262], [178, 280]];
          const c = new THREE.CatmullRomCurve3(path.map((q, i) => v3(q[0], q[1], i < 3 ? 0.02 : 0.03)));
          c.getPointAt(smooth(0, 1, u / Math.max(0.5, f.dur * 0.9)), _p);
          put(solid, _p, 0.15, "#a8743c");
          break;
        }
        case "airflow": {
          const dir = String(f.p.dir ?? "both");
          const sp = (dir === "in" ? 1 : dir === "out" ? -1 : fs.inhale ? 1 : -1) * 34; // "both": arrows follow the breath
          if (space === "body") for (let i = 0; i < 22; i++) { const d = (((fs.t * sp + i * (AIR_LEN / 22)) % AIR_LEN) + AIR_LEN) % AIR_LEN; const { p, a } = airAt(d); _m.compose(v3(p[0], p[1], 0.12), _q.setFromAxisAngle(V(0, 0, 1), -a + (sp < 0 ? Math.PI : 0)), _s.setScalar(k)); if (arrow.n < arrow.max) { arrow.mesh.setMatrixAt(arrow.n, _m); arrow.mesh.setColorAt(arrow.n, _c.set("#47e6d0").multiplyScalar(2.3)); arrow.n++; } }
          else if (st?.paths.air) for (let i = 0; i < 16; i++) { const uu = (((fs.t * 0.25 * Math.sign(sp) + i / 16) % 1) + 1) % 1; st.paths.air.getPointAt(uu, _p); put(glow, _p, 0.08 * K * k, _c.set("#47e6d0").multiplyScalar(2.2)); }
          break;
        }
        case "blockage": {
          if (space !== "body") break;
          const bp = airAt(BLOCK_D - 4).p;
          put(solid, v3(bp[0], bp[1], 0.03), 0.16, "#a8743c");
          const blink = Math.floor(fs.t * 4) % 2 === 0 ? "#ff3d3d" : "#ffd43c";
          for (let i = 1; i <= 5; i++) { const { p, a } = airAt(BLOCK_D - 8 - i * 6); _m.compose(v3(p[0], p[1], 0.12), _q.setFromAxisAngle(V(0, 0, 1), -a), _s.setScalar(1.1)); if (arrow.n < arrow.max) { arrow.mesh.setMatrixAt(arrow.n, _m); arrow.mesh.setColorAt(arrow.n, _c.set(i === 1 ? blink : "#47e6d0").multiplyScalar(i === 1 ? 3.2 : 1.3)); arrow.n++; } }
          break;
        }
        case "nerve_pulse": {
          const c = nerveOf(space, f.p.path as string | undefined);
          if (!c) break;
          // dir "up" = toward the brain / spinal cord (sensory), "down" = away from it (motor)
          const pid = String(f.p.path ?? SPACE_NERVE[space] ?? "spinal");
          const fwdIsUp = ["trigeminal", "optic", "ear"].includes(pid);
          const forward = (String(f.p.dir ?? "up") === "down") === !fwdIsUp; // run along the stored point order?
          for (let tr = 0; tr < 3; tr++) for (let j = 0; j < 5; j++) {
            let uu = ((u * 0.7 + tr / 3) % 1) - j * 0.018;
            if (uu < 0) continue;
            if (!forward) uu = 1 - uu;
            c.getPointAt(clamp01(uu), _p);
            put(glow, _p, (0.045 - j * 0.006) * K * (0.6 + 0.4 * k), _c.set(j ? "#ffd27a" : "#fff6d8").multiplyScalar(3.2 * k));
          }
          break;
        }
        case "heat": case "cold": {
          const hot = f.id === "heat";
          if (hot) tint.warm = Math.max(tint.warm, 0.55 * k); else tint.cold = Math.max(tint.cold, 0.6 * k);
          for (let i = 0; i < 26; i++) {
            const a = prand(i, sd) * 6.283, r = (0.25 + prand(i, sd + 1) * 0.6) * K, ph = (u * (hot ? 0.35 : 0.22) + prand(i, sd + 2)) % 1;
            _p.copy(P).add(V(Math.cos(a) * r, (hot ? 1 : -1) * (ph - 0.3) * 0.9 * K, Math.sin(a) * r));
            put(glow, _p, 0.018 * K * (1 - ph) * k + 0.004, _c.set(hot ? "#ff9a40" : "#cdeeff").multiplyScalar(hot ? 2.6 : 3));
          }
          haloAt(P, 1.4 * K, hot ? "#ff7a30" : "#7ac8ff", 0.35 * k);
          light(P, hot ? "#ff7a30" : "#7ac8ff", 0.6 * k);
          break;
        }
        case "sweat": {
          if (space !== "body") break;
          for (let i = 0; i < 10; i++) {
            const ph = (u * 0.18 + prand(i, sd)) % 1;
            _p.copy(P).add(V((prand(i, sd + 1) - 0.5) * 0.15, (prand(i, sd + 2) - 0.5) * 0.9 - ph * 0.5, 0.25 + prand(i, sd + 3) * 0.55));
            put(water, _p, (0.02 + 0.035 * smooth(0, 0.4, ph)) * k);
          }
          break;
        }
        case "swelling": haloAt(P, 1.2 * K, "#ff5a4a", 0.25 * k); break;
        case "histamine": {
          const src = st?.points.mast ?? [P];
          src.forEach((m0, j) => { for (let i = 0; i < 18; i++) { const ph = (u * 0.35 + prand(i + j * 20, sd)) % 1; _d.set(prand(i, sd + j) - 0.5, prand(i, sd + j + 1) - 0.3, prand(i, sd + j + 2) - 0.5).normalize(); _p.copy(m0).addScaledVector(_d, ph * 1.4 * (K / 3.2) * 1.5); put(glow, _p, 0.035 * (K / 3.2) * (1 - ph * 0.6) * k, _c.set("#c8ff5a").multiplyScalar(2.4)); } });
          break;
        }
        case "venom": {
          stinger.visible = f.p.stinger !== false && space === "skin";
          if (stinger.visible) { stinger.position.copy(P).add(V(0, 0.25, 0)); stinger.rotation.set(0, 0, 0.35); const pump = 1 + 0.12 * Math.sin(fs.t * 9); (stinger.children[1] as THREE.Mesh).scale.set(pump, 1.3 * pump, pump); }
          for (let i = 0; i < 60; i++) {
            const ph = clamp01(u * 0.45 - prand(i, sd) * 0.5);
            if (ph <= 0) continue;
            const a = prand(i, sd + 1) * 6.283, r = ph * (0.4 + prand(i, sd + 2) * 1.6) * (K / 3.2) * 1.6;
            _p.copy(P).add(V(Math.cos(a) * r, -0.3 - ph * 1.1 * (K / 3.2) - prand(i, sd + 3) * 0.4, Math.sin(a) * r));
            put(glow, _p, 0.05 * (K / 3.2) * (1 - 0.5 * ph) * k, _c.set("#b05aff").multiplyScalar(2.6));
          }
          haloAt(P.clone().add(V(0, -0.6, 0)), 1.6 * (K / 3.2), "#a040ff", 0.3 * k);
          break;
        }
        case "inflammation": {
          const pul = 0.75 + 0.25 * Math.sin(fs.t * 4);
          haloAt(P, 2.2 * (space === "body" ? 0.5 : 1.3), "#ff3a2a", 0.55 * k * pul);
          light(P, "#ff3020", k * pul);
          break;
        }
        case "pain": {
          for (let i = 0; i < 3; i++) { const ph = (u * 0.9 + i / 3) % 1; const q = camQ.clone(); put(ring, P, (0.15 + ph * 0.7) * (space === "body" ? 0.5 : 1.2), _c.set("#ff3d3d").multiplyScalar(2.5 * (1 - ph) * k), q); }
          haloAt(P, 0.9 * (space === "body" ? 0.55 : 1.6), "#ff3030", 0.4 * k);
          light(P, "#ff2a2a", 0.7 * k);
          break;
        }
        case "caffeine": case "sugar": case "alcohol": case "adenosine": case "o2": case "co2": {
          const N = f.id === "o2" || f.id === "co2" ? 36 : 30;
          const rec = st?.points.receptors;
          const caf = fs.fx("caffeine");
          for (let i = 0; i < N; i++) {
            const ph = (u * 0.16 + prand(i, sd)) % 1;
            let pos: THREE.Vector3 | null = null;
            if ((f.id === "caffeine" || f.id === "adenosine") && rec && space === "neuron") {
              const r0 = rec[i % rec.length];
              const from = r0.clone().add(V(-1.2 + prand(i, sd + 1) * 0.6, (prand(i, sd + 2) - 0.5) * 2.2, (prand(i, sd + 3) - 0.5) * 2.2));
              const dock = smooth(0, 0.5, ((u * 0.45) + prand(i, sd + 4) * 0.4) % 1.4);
              const blocked = f.id === "adenosine" && caf > 0.3;
              pos = from.clone().lerp(r0, blocked ? dock * 0.6 : dock);
              if (blocked) pos.add(V(-0.4 * dock, 0.15 * Math.sin(fs.t * 3 + i), 0));
            } else if ((f.id === "o2" || f.id === "co2") && st?.points.sacs) {
              const sac = st.points.sacs[i % st.points.sacs.length];
              const cap = st.paths.blood!.getPointAt((i * 0.137) % 1, new THREE.Vector3());
              pos = f.id === "o2" ? sac.clone().lerp(cap, ph) : cap.clone().lerp(sac, ph);
            } else {
              const paths = bloodOf(space);
              if (!paths.length) break;
              const c = paths[i % paths.length];
              c.getPointAt((((prand(i, sd + 5) + fs.flow * 0.05 * (space === "body" ? 0.6 : 1)) % 1) + 1) % 1, _p);
              pos = _p.clone().add(V((prand(i, sd + 6) - 0.5) * 0.08 * K, (prand(i, sd + 7) - 0.5) * 0.08 * K, (prand(i, sd + 8) - 0.5) * 0.08 * K));
            }
            if (!pos) continue;
            const s = (space === "body" ? 0.035 : 0.13) * k;
            const q = _q.setFromEuler(new THREE.Euler(fs.t + i, fs.t * 0.7 + i * 2, 0)).clone();
            if (f.id === "caffeine") { _m.compose(pos, q, _s.set(s, s, s)); if (hex.n < hex.max) hex.mesh.setMatrixAt(hex.n++, _m); }
            else if (f.id === "sugar") { _m.compose(pos, q, _s.set(s * 1.3, s * 1.3, s * 1.3)); if (cube.n < cube.max) cube.mesh.setMatrixAt(cube.n++, _m); }
            else put(glow, pos, s * 0.75, _c.set(f.id === "alcohol" ? "#b07aff" : f.id === "o2" ? "#5ab8ff" : f.id === "co2" ? "#c8c0d8" : "#e8f0ff").multiplyScalar(f.id === "co2" ? 1.3 : 2.4));
          }
          break;
        }
        case "adrenaline": case "melatonin": case "endorphins": case "cortisol": case "insulin": {
          const colr = RELEASE[f.id];
          if (f.id === "adrenaline") tint.red = Math.max(tint.red, 0.35 * k * (0.6 + 0.4 * fs.beat));
          const paths = bloodOf(space);
          for (let i = 0; i < 40; i++) {
            const ph = (u * 0.3 + prand(i, sd)) % 1;
            if (i < 20 || !paths.length) {
              _d.set(prand(i, sd + 1) - 0.5, prand(i, sd + 2) - 0.4, prand(i, sd + 3) - 0.5).normalize();
              _p.copy(P).addScaledVector(_d, ph * (space === "body" ? 0.9 : 3.2));
            } else paths[i % paths.length].getPointAt((((prand(i, sd + 4) + fs.flow * 0.05) % 1) + 1) % 1, _p);
            put(glow, _p, (space === "body" ? 0.028 : 0.1) * (1 - 0.4 * ph) * k, _c.set(colr).multiplyScalar(2.6));
          }
          haloAt(P, space === "body" ? 0.8 : 2.4, colr, 0.4 * k);
          light(P, colr, 0.5 * k);
          break;
        }
        case "sneeze": {
          if (space !== "body") break;
          const burst = clamp01((u - f.dur * 0.55) / 1.6);
          if (burst <= 0 || burst >= 1) break;
          for (let i = 0; i < 140; i++) {
            const a = (prand(i, sd) - 0.5) * 0.9, b = (prand(i, sd + 1) - 0.5) * 0.9, sp = 3 + prand(i, sd + 2) * 6;
            const tt = burst * 1.6;
            _p.copy(P).add(V(Math.cos(a) * sp * tt, Math.sin(a) * sp * tt * 0.6 - 1.2 * tt * tt, Math.sin(b) * sp * tt * 0.5));
            put(i % 3 ? water : glow, _p, (i % 3 ? 0.025 : 0.012) * (1 - burst * 0.5), _c.set("#e8f6ff").multiplyScalar(2));
          }
          break;
        }
        case "immune": {
          const home = st?.points.home;
          const target = P;
          for (let i = 0; i < (home ? home.length : 0); i++) {
            const prog = smooth(0.1, 0.9, u / Math.max(1, f.dur) + prand(i, sd) * 0.15);
            _p.copy(home![i]).lerp(target, prog * 0.92).add(V(Math.sin(fs.t * 2 + i) * 0.1, Math.cos(fs.t * 1.7 + i) * 0.08, 0));
            const sq = 1 + 0.12 * Math.sin(fs.t * 5 + i);
            put(wbc, _p, _d.set(0.32 * sq, 0.32 / sq, 0.32));
          }
          if (!home) haloAt(P, 0.5, "#9fff8a", 0.45 * k);
          break;
        }
        case "uv": {
          tint.warm = Math.max(tint.warm, 0.15 * k);
          for (let i = 0; i < 14; i++) {
            const ph = (u * 0.8 + prand(i, sd)) % 1;
            _p.copy(P).add(V(3 * K / 3.2 - ph * 3 * K / 3.2 + (prand(i, sd + 1) - 0.5) * 2 * (K / 3.2), (1 - ph) * 5 * (K / 3.2), (prand(i, sd + 2) - 0.5) * 2 * (K / 3.2)));
            const q = _q.setFromUnitVectors(V(0, 1, 0), V(0.5, 0.85, 0).normalize()).clone();
            put(streak, _p, _d.set(0.025 * (K / 3.2) * 1.5, 0.9 * (K / 3.2), 0.025 * (K / 3.2) * 1.5), _c.set("#c07aff").multiplyScalar(2.6 * k), q);
          }
          break;
        }
        case "light": {
          const colr = f.p.color === "white" ? "#ffffff" : f.p.color === "warm" ? "#ffc070" : "#6aa8ff";
          if (space === "eyeball" && st) {
            const fov = st.points.fovea[0], o = st.origin;
            for (let i = 0; i < 7; i++) {
              const y = (i - 3) * 0.32, src = o.clone().add(V(10, y * 1.6, -0.05)), lens = o.clone().add(V(1.9, y, -0.05));
              for (const [a, b] of [[src, lens], [lens, fov]] as [THREE.Vector3, THREE.Vector3][]) {
                _d.copy(b).sub(a); const len = _d.length();
                put(streak, a, V(0.022, len * clamp01(u * 1.5), 0.022), _c.set(colr).multiplyScalar(2.2 * k), _q.setFromUnitVectors(V(0, 1, 0), _d.normalize()).clone());
              }
            }
          } else {
            for (let i = 0; i < 6; i++) {
              const src = P.clone().add(V(1.6 * K, (i - 2.5) * 0.06 * K, 0.6));
              _d.copy(P).sub(src); const len = _d.length();
              put(streak, src, V(0.01 * K, len, 0.01 * K), _c.set(colr).multiplyScalar(1.8 * k), _q.setFromUnitVectors(V(0, 1, 0), _d.normalize()).clone());
            }
          }
          break;
        }
        case "tears": {
          if (space !== "body") break;
          for (let i = 0; i < 6; i++) { const ph = (u * 0.3 + i / 6) % 1; _p.copy(P).add(V(0.04, -0.05 - ph * 0.9, 0.12)); put(water, _p, 0.035 * k * (1 - 0.3 * ph)); }
          break;
        }
        case "crack": {
          const flash = clamp01(1 - Math.abs(u / Math.max(0.5, f.dur) - 0.32) * 8);
          if (flash > 0) { haloAt(P, 3.5, "#bfe0ff", 0.7 * flash); light(P, "#bfe0ff", flash); }
          break;
        }
        case "glow": { const colr = String(f.p.color ?? "#7ae8ff"); haloAt(P, space === "body" ? 0.9 : 2.6, colr, 0.45 * k); light(P, colr, 0.5 * k); break; }
        default: break;
      }
    }
    if (!all.some((f) => f.id === "venom" && f.k > 0.01) || space !== "skin") stinger.visible = false;

    // ---- props ----
    for (const pm of Object.values(propM)) pm.g.visible = false;
    for (const pr of props) {
      const pm = (propM as Record<string, { g: THREE.Group }>)[pr.id];
      if (!pm) continue;
      const fa: ActiveFx = { id: pr.id, at: pr.at, k: 1, u: pr.u, dur: pr.dur, p: {}, seed: 0 };
      const P = where({ ...fa, id: "glow" });
      if (!P) continue;
      const S = space === "body" ? 1 : ({ bee: 2.4, mosquito: 3.2, needle: 2.6, sun: 2.5 } as Record<string, number>)[pr.id] ?? 2.5;
      const g = pm.g;
      g.visible = true;
      const u = clamp01(pr.u / Math.max(0.3, pr.dur));
      const inU = smooth(0, 0.4, u), outU = pr.act === "exit" ? smooth(0.5, 1, u) : 0;
      const from = V(2.2, 1.6, 1.2).multiplyScalar(S);
      g.scale.setScalar(S);
      g.rotation.set(0, 0, 0);
      if (pr.id === "bee" || pr.id === "mosquito") {
        const land = pr.act === "hover" || pr.act === "enter" ? 0.12 : 0;
        const bob = (1 - (pr.act === "sting" || pr.act === "bite" ? smooth(0.3, 0.45, u) : 0)) * 0.08 * S * Math.sin(fs.t * 9);
        g.position.copy(P).addScaledVector(from, (1 - inU) + outU).add(V(0, (pr.id === "bee" ? 0.42 : 0.5) * S + land * S + bob, 0));
        g.rotation.set(0, -0.6, (1 - inU) * 0.4 - outU * 0.4);
        const flap = Math.sin(fs.t * 2 * Math.PI * (pr.id === "bee" ? 23 : 31)) * 0.9;
        const wings = (pm as unknown as { wings: { piv: THREE.Group; sd: number }[] }).wings;
        wings.forEach((w) => { w.piv.rotation.x = w.sd * (0.3 + flap * 0.6); });
        if (pr.id === "bee") (pm as unknown as { abdPiv: THREE.Group }).abdPiv.rotation.z = pr.act === "sting" ? 0.75 * smooth(0.45, 0.6, u) : 0.1;
        if (pr.id === "mosquito") (pm as unknown as { prob: THREE.Mesh }).prob.scale.y = 1 + (pr.act === "bite" ? 0.25 * smooth(0.45, 0.6, u) : 0);
      } else if (pr.id === "ice_drink" || pr.id === "coffee" || pr.id === "food") {
        const near = pr.act === "sip" ? smooth(0, 0.3, u) * (1 - smooth(0.8, 1, u)) : inU * (1 - outU);
        const off = pr.id === "food" ? V(0.25, -0.05, 0.25) : V(0.85, -0.7, 0.55);
        g.position.copy(P).add(off.clone().multiplyScalar(S)).add(V(1.6, -0.6, 0.6).multiplyScalar(S * (1 - near)));
        g.rotation.z = pr.act === "sip" ? 0.55 * smooth(0.25, 0.45, u) * (1 - smooth(0.75, 0.9, u)) : 0;
        if (pr.id === "coffee") for (let i = 0; i < 10; i++) { const ph = (fs.t * 0.25 + i / 10) % 1; haloAt(g.position.clone().add(V(Math.sin(fs.t + i) * 0.1, 0.5 + ph * 1.1, 0).multiplyScalar(S)), 0.35 * S * (0.4 + ph), "#ffffff", 0.08 * (1 - ph)); }
        if (pr.id === "food" && pr.act === "sip") g.visible = u < 0.5;
      } else if (pr.id === "phone") {
        g.position.copy(P).add(V(1.4, -0.25, 0.4).multiplyScalar(S)).addScaledVector(from, (1 - inU) + outU);
        g.rotation.set(0, -Math.PI / 2 + 0.25, 0.15);
        haloAt(g.position, 1.8 * S, "#7ab0ff", 0.4);
        light(g.position.clone().add(V(-0.3, 0, 0)), "#8ab8ff", 0.9);
      } else if (pr.id === "sun") {
        g.position.copy(P).add(V(3.5, 5, 2).multiplyScalar(S)).addScaledVector(from, (1 - inU) + outU);
        haloAt(g.position, 5 * S, "#ffd27a", 0.7);
        haloAt(g.position, 2.2 * S, "#ffffff", 0.6);
      } else if (pr.id === "needle") {
        const inj = pr.act === "inject" ? smooth(0.25, 0.45, u) : 0;
        g.position.copy(P).add(V(0.5, 1.6 - inj * 0.55, 0).multiplyScalar(S)).addScaledVector(from, (1 - inU) + outU);
        g.rotation.z = 0.3;
        (pm as unknown as { plunger: THREE.Mesh }).plunger.position.y = 0.9 - 0.5 * (pr.act === "inject" ? smooth(0.5, 0.85, u) : 0);
        (pm as unknown as { liq: THREE.Mesh }).liq.scale.y = 1 - 0.85 * (pr.act === "inject" ? smooth(0.5, 0.85, u) : 0);
      } else if (pr.id === "pillow") {
        g.position.copy(P).add(V(-1.6, 0.2, -0.6).multiplyScalar(S)).add(V(0, 0.08 * Math.sin(fs.t * 1.3), 0)).addScaledVector(from, (1 - inU) + outU);
        g.rotation.set(0.1, 0.4, 0.15);
      }
    }

    for (const p of pools) {
      for (let i = p.n; i < p.max; i++) p.mesh.setMatrixAt(i, HIDE);
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
      p.mesh.count = Math.max(1, p.n);
    }
    return tint;
  };
  return { update, accent };
};
