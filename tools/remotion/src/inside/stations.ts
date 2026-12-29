// Micro "stations" for the generic Inside episodes: close-up dioramas placed far from the hospital room, each inside
// its own backdrop sphere, lit by the shared light rig (re-aimed per station so no shader ever recompiles).
//   skin       open-front block: epidermis with live bumps / swelling, dermis with follicles + goosebump muscles,
//              sweat glands, capillary loops, a nerve, mast cells; fat cells below (instanced, cut with caps)
//   vessel     cut-open artery: instanced red cells, platelets, a muscular ring wall that constricts / dilates
//   alveoli    grape cluster of air sacs wrapped in capillaries, breathing
//   neuron     glowing neurons, a myelinated axon and a synapse with receptors
//   eyeball    eye cut in half: sclera / choroid / retina shells, cornea, iris with a live pupil, lens, optic nerve
//   inner_ear  cochlea spiral, vestibule, three balance canals, the nerve
//   joint      finger knuckle: bone ends with cartilage, capsule, synovial fluid; the gap opens on "crack"
//   muscle     bundle of striated fibres, a capillary and a motor nerve; contracts / shivers
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { canvasTex, tree, volumeCone, type Mats, type Tex } from "./kit";
import { flowTube, rbcGeometry, updateFlow, type FlowTube } from "./organs";
import { clamp01, type Anchor, type Env, type FS } from "./types";

export type Station = {
  id: string; group: THREE.Group; origin: THREE.Vector3; env: Env; anchors: Record<string, Anchor>;
  paths: Record<string, THREE.Curve<THREE.Vector3>>; // world-space curves (nerves, blood) for effects
  points: Record<string, THREE.Vector3[]>; // world-space spawn points (mast cells, receptors …)
  update: (fs: FS) => void;
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

// backdrop sphere: deep gradient with soft out-of-focus blobs (cells / tissue), never fogged
const backdrop = (c0: string, c1: string, blob: string, seed: number) => {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: true,
    uniforms: { uA: { value: new THREE.Color(c0) }, uB: { value: new THREE.Color(c1) }, uC: { value: new THREE.Color(blob) }, uS: { value: seed } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform float uS; varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)) + uS) * 43758.5453); }
      void main(){
        float g = smoothstep(-0.7, 0.9, vP.y);
        vec3 c = mix(uA, uB, g);
        vec3 q = vP * 7.0; vec3 i = floor(q); vec3 f = fract(q);
        float b = 0.0;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 o = vec3(float(x), float(y), float(z)); vec3 cc = i + o;
          vec3 r = vec3(h(cc), h(cc + 3.1), h(cc + 7.7));
          float d = length(f - o - r);
          b = max(b, smoothstep(0.42, 0.0, d) * step(0.55, h(cc + 11.0)));
        }
        c += uC * b * 0.55;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), mat);
};

const env = (o: Partial<Env>): Env => ({
  bg: "#1a0608", fog: "#2a0a0e", density: 0.012, exposure: 1.05,
  hemi: ["#ffd0c8", "#2a0a10", 1.0], rim: ["#7fd8ff", 1.2, [-8, 6, -6]], fill: ["#ffe0c8", 1.4, [7, 5, 12]], amb: ["#301014", 0.3],
  spot: ["#fff0e0", 120, [3, 14, 9], [0, -1, 0]], ...o,
});

export const buildStations = (root: THREE.Group, T: Tex, M: Mats, rng: () => number) => {
  const all: Record<string, Station> = {};
  let n = 0;
  const make = (id: string, e: Env, bd: [string, string, string]) => {
    const origin = V(400 + n * 160, 0, 0); n++;
    const group = new THREE.Group(); group.position.copy(origin); root.add(group);
    group.add(backdrop(bd[0], bd[1], bd[2], n * 3.7));
    const st: Station = { id, group, origin, env: e, anchors: {}, paths: {}, points: {}, update: () => {} };
    all[id] = st;
    return st;
  };
  const anchor = (st: Station, name: string, p: [number, number, number], dist: number, yaw: number, pitch: number) => {
    st.anchors[name] = { space: st.id, pos: st.origin.clone().add(V(...p)), dist: dist * 2, yaw, pitch }; // portrait frame: ×2 to fit the width
  };
  const world = (st: Station, c: THREE.Curve<THREE.Vector3>) => {
    const pts = c.getPoints(60).map((p) => p.clone().add(st.origin));
    return new THREE.CatmullRomCurve3(pts);
  };
  const clipMat = <Mt extends THREE.Material>(m: Mt, planes: THREE.Plane[]) => { m.clippingPlanes = planes; return m; };
  const capOf = (color: string, planes: THREE.Plane[]) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.BackSide, clippingPlanes: planes, emissive: new THREE.Color(color).multiplyScalar(0.3), normalMap: T.bump, normalScale: new THREE.Vector2(0.3, 0.3) });
  const glowMat = (hex: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false });
  const rbcG = rbcGeometry(4);
  const rbcM = M.rbc;

  // ======================================================================== skin
  {
    const st = make("skin", env({ bg: "#1c0809", fog: "#3a1416", density: 0.01, spot: ["#fff2e2", 150, [4, 15, 10], [0, -1.5, 0]] }), ["#12050a", "#3a1218", "#7a2a30"]);
    const g = st.group, O = st.origin;
    const X0 = -4, X1 = 4, Z0 = -2.5, Z1 = 2.5, EPI = 0.35, BOT = -4.2;
    const planes = [new THREE.Plane(V(0, 0, -1), O.z + Z1), new THREE.Plane(V(-1, 0, 0), O.x + X1)];
    const FOL: [number, number][] = [[-2.7, 0.2], [-0.6, -1.0], [2.6, -0.3], [1.7, 1.55], [-1.9, 1.75]];
    const SITE: [number, number] = [0.5, 0.7];
    const height = (x: number, z: number, gb: number, sw: number) => {
      let h = 0.025 * Math.sin(x * 7.1 + z * 3.3) + 0.02 * Math.sin(z * 8.7 - x * 2.1);
      for (const [fx, fz] of FOL) h += gb * 0.14 * Math.exp(-((x - fx) ** 2 + (z - fz) ** 2) / 0.1);
      h += gb * 0.05 * Math.max(0, Math.sin(x * 9) * Math.sin(z * 9));
      h += sw * 0.62 * Math.exp(-((x - SITE[0]) ** 2 + (z - SITE[1]) ** 2) / 1.5);
      return h;
    };
    // epidermis: displaced top + offset underside + front / right skirts (the layered band)
    const topG = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, 110, 70); topG.rotateX(-Math.PI / 2);
    const botG = topG.clone();
    const skinM = M.skin("#e2a283"); skinM.normalScale.set(0.6, 0.6);
    const top = new THREE.Mesh(topG, skinM); top.castShadow = true; g.add(top);
    const under = new THREE.Mesh(botG, new THREE.MeshPhysicalMaterial({ color: "#e79a8c", roughness: 0.5, side: THREE.DoubleSide, normalMap: T.bump, normalScale: new THREE.Vector2(0.5, 0.5) })); g.add(under);
    const bandTex = canvasTex((ctx) => {
      const gr = ctx.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, "#f6dcc4"); gr.addColorStop(0.12, "#f0c7a8"); gr.addColorStop(0.2, "#a8664e"); gr.addColorStop(0.55, "#d98c72"); gr.addColorStop(1, "#c56b5c");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(120,50,40,${0.15 + (i % 5) * 0.05})`; ctx.beginPath(); ctx.ellipse((i * 37) % 256, 70 + ((i * 53) % 180), 6, 3, 0, 0, 6.3); ctx.fill(); }
    }, true, 1);
    bandTex.repeat.set(4, 1);
    const bandM = new THREE.MeshPhysicalMaterial({ map: bandTex, roughness: 0.45, clearcoat: 0.6, side: THREE.DoubleSide });
    const NS = 110;
    const skirt = (axis: "x" | "z") => {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array((NS + 1) * 2 * 3), uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= NS; i++) { uv.push(i / NS, 1, i / NS, 0); if (i < NS) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, bandM); g.add(mesh);
      return { geo, pos, axis };
    };
    const skirts = [skirt("z"), skirt("x")];
    const setSkin = (gb: number, sw: number) => {
      const tp = topG.attributes.position as THREE.BufferAttribute, bp = botG.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i), h = height(x, z, gb, sw); tp.setY(i, h); bp.setY(i, h - EPI + 0.05 * Math.sin(x * 11) * Math.sin(z * 9)); }
      tp.needsUpdate = true; bp.needsUpdate = true; topG.computeVertexNormals(); botG.computeVertexNormals();
      for (const s of skirts) {
        for (let i = 0; i <= NS; i++) {
          const u = i / NS;
          const x = s.axis === "z" ? X0 + u * (X1 - X0) : X1, z = s.axis === "z" ? Z1 : Z1 - u * (Z1 - Z0);
          const h = height(x, z, gb, sw);
          s.pos.set([x, h, z, x, h - EPI, z], i * 6);
        }
        s.geo.attributes.position.needsUpdate = true; s.geo.computeVertexNormals();
      }
    };
    // inner walls (back, left, floor) + faint collagen fibres
    const wallM = M.wet("#a8434c", "#ff9a90");
    const back = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, -BOT), wallM); back.position.set(0, BOT / 2 - EPI / 2, Z0); g.add(back);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(Z1 - Z0, -BOT), wallM); left.rotation.y = Math.PI / 2; left.position.set(X0, BOT / 2 - EPI / 2, 0); g.add(left);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), M.wet("#c8a050", "#fff0b0")); floor.rotation.x = -Math.PI / 2; floor.position.y = BOT; g.add(floor);
    const col: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 46; i++) {
      const y = -0.6 - rng() * 1.7, z = Z0 + 0.3 + rng() * 4.4, x0 = X0 + rng() * 3;
      const pts = Array.from({ length: 7 }, (_, k) => V(x0 + k * 0.8, y + Math.sin(k * 1.7 + i) * 0.12, z + Math.cos(k * 1.3 + i) * 0.2));
      col.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.025, 5));
    }
    g.add(new THREE.Mesh(mergeGeometries(col), new THREE.MeshPhysicalMaterial({ color: "#f6d0c4", roughness: 0.4, transparent: true, opacity: 0.42, depthWrite: false })));
    // fat cells (cut by the open faces, caps show the section)
    const FATN = 230;
    const fatG = new THREE.IcosahedronGeometry(1, 2);
    const fatM = new THREE.MeshPhysicalMaterial({ color: "#f4d77a", roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.4, sheen: 1, sheenColor: new THREE.Color("#fff6d0"), transmission: 0, normalMap: T.bump, normalScale: new THREE.Vector2(0.25, 0.25), emissive: new THREE.Color("#5a4410").multiplyScalar(0.35), clippingPlanes: planes });
    const fat = new THREE.InstancedMesh(fatG, fatM, FATN), fatC = new THREE.InstancedMesh(fatG, capOf("#e6b640", planes), FATN);
    for (let i = 0; i < FATN; i++) {
      const s = 0.3 + rng() * 0.14;
      _m.compose(V(X0 + 0.2 + rng() * 7.9, -2.55 - rng() * 1.45, Z0 + 0.2 + rng() * 4.9), _q.setFromEuler(new THREE.Euler(rng() * 3, rng() * 3, 0)), _s.set(s * 1.1, s * 0.9, s));
      fat.setMatrixAt(i, _m); fatC.setMatrixAt(i, _m);
      fat.setColorAt(i, new THREE.Color().setHSL(0.13 + rng() * 0.02, 0.6, 0.72 + rng() * 0.08));
    }
    g.add(fat, fatC);
    // hair follicles: sheath, bulb, sebaceous gland, hair shaft (pivots up on goosebumps), arrector pili muscle
    const sheathM = M.wet("#d98f7c", "#ffd0c0"), hairM = new THREE.MeshPhysicalMaterial({ color: "#3a2416", roughness: 0.35, clearcoat: 0.6, sheen: 1, sheenColor: new THREE.Color("#8a6040") });
    const muscleM = M.wet("#c0404a", "#ff9088"), sebM = M.wet("#f4dc8a", "#fff6d0");
    const follicles = FOL.map(([fx, fz]) => {
      const a = V(fx - 0.4, -2.1, fz), b = V(fx, -0.02, fz);
      const sheath = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 8, 0.15, 12), sheathM); g.add(sheath);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), sheathM); bulb.position.copy(a); g.add(bulb);
      const shaftIn = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 4, 0.05, 6), hairM); g.add(shaftIn);
      const seb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 2), sebM); seb.position.set(fx - 0.05, -0.85, fz + 0.18); seb.scale.set(1, 1.3, 0.8); g.add(seb);
      const piv = new THREE.Group(); piv.position.copy(b); g.add(piv);
      const hairG = new THREE.CylinderGeometry(0.035, 0.05, 1.35, 8); hairG.translate(0, 0.675, 0);
      const hair = new THREE.Mesh(hairG, hairM); hair.castShadow = true; piv.add(hair);
      const mus = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 1, 4, 10), muscleM); g.add(mus);
      return { fx, fz, piv, mus, a: V(fx - 0.22, -1.15, fz), b: V(fx - 1.0, -0.42, fz), b0: b };
    });
    // sweat glands: coiled tube deep in the dermis, duct up to a pore
    const glandM = M.wet("#f0b2a0", "#fff0e8");
    const glands = [V(1.3, -2.25, -0.7), V(-2.1, -2.3, 0.9)].map((c) => {
      const coil: THREE.Vector3[] = [];
      for (let k = 0; k <= 60; k++) { const th = (k / 60) * Math.PI * 6; coil.push(V(c.x + 0.36 * Math.cos(th), c.y + 0.22 * Math.sin(th * 1.3) + k * 0.004, c.z + 0.36 * Math.sin(th))); }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 160, 0.07, 8), glandM));
      const pore = V(c.x + 0.25, 0, c.z + 0.1);
      const duct = new THREE.CatmullRomCurve3([coil[60].clone(), V(c.x + 0.1, -1.4, c.z + 0.05), V(c.x + 0.25, -0.8, c.z), V(c.x + 0.18, -0.4, c.z + 0.12), V(c.x + 0.3, -0.18, c.z + 0.02), pore]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(duct, 60, 0.05, 8), glandM));
      return { duct, pore };
    });
    const dropM = new THREE.MeshPhysicalMaterial({ color: "#dff4ff", roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.6, ior: 1.33, emissive: new THREE.Color("#4a7a90").multiplyScalar(0.3) });
    const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), dropM, 30); drops.frustumCulled = false; g.add(drops);
    // vessels: arteriole (red) + venule (violet) along x, capillary loops up into the papillae
    const artG = new THREE.Group(); artG.position.set(0, -1.95, -0.45); g.add(artG);
    const venG = new THREE.Group(); venG.position.set(0, -2.1, -1.35); g.add(venG);
    const artM = new THREE.MeshPhysicalMaterial({ color: "#c0262e", roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.55, depthWrite: false });
    const venM = new THREE.MeshPhysicalMaterial({ color: "#5e3a8e", roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.6, depthWrite: false });
    const art = flowTube(artG, new THREE.LineCurve3(V(X0, 0, 0), V(X1, 0, 0)), 0.18, 46, artM, rbcG, rbcM, rng, 0.55);
    const ven = flowTube(venG, new THREE.LineCurve3(V(X1, 0, 0), V(X0, 0, 0)), 0.21, 46, venM, rbcG, rbcM, rng, 0.55);
    const capM = new THREE.MeshPhysicalMaterial({ color: "#d8343a", roughness: 0.3, clearcoat: 1, emissive: new THREE.Color("#5a0808") });
    const capG: THREE.BufferGeometry[] = [];
    for (const x of [-3.2, -2.0, -0.8, 0.4, 1.6, 2.8]) capG.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x, -1.95, -0.45), V(x + 0.1, -0.9, -0.6), V(x + 0.15, -0.48, -0.8), V(x + 0.3, -0.48, -1.0), V(x + 0.35, -1.0, -1.15), V(x + 0.4, -2.1, -1.35)]), 40, 0.04, 6));
    const caps = new THREE.Mesh(mergeGeometries(capG), capM); g.add(caps);
    // nerve with free endings toward the site
    const nerveM = new THREE.MeshPhysicalMaterial({ color: "#f2d16b", roughness: 0.35, clearcoat: 1, emissive: new THREE.Color("#7a5a10").multiplyScalar(0.7) });
    const nerveC = new THREE.CatmullRomCurve3([V(-3.7, -4.0, 1.6), V(-2.6, -3.0, 1.4), V(-1.2, -1.9, 1.1), V(0.0, -1.0, 0.9), V(0.45, -0.45, 0.75)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(nerveC, 60, 0.06, 8), nerveM));
    const ne: THREE.BufferGeometry[] = [];
    tree(V(0.45, -0.45, 0.75), V(0.3, 0.8, 0).normalize(), 0.18, 0.02, 2, rng, ne, 0.3);
    g.add(new THREE.Mesh(mergeGeometries(ne), nerveM));
    // mast cells with granules
    const mastM = M.wet("#b28ad8", "#efe0ff"), granM = glowMat("#ffd860", 1.6);
    const mast = [V(0.1, -1.35, 0.3), V(1.35, -1.5, 1.0), V(-0.7, -1.55, 1.35)];
    const gran = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), granM, mast.length * 14);
    mast.forEach((p, i) => {
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), mastM); c.position.copy(p); g.add(c);
      for (let k = 0; k < 14; k++) { const d = V(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(0.2); _m.makeTranslation(p.x + d.x, p.y + d.y, p.z + d.z); gran.setMatrixAt(i * 14 + k, _m); }
    });
    g.add(gran);
    // sunlight shaft from above (volumetric)
    const sun = volumeCone(16, 3.4, "#ffe6c8", 0.12); const sunG = new THREE.Group(); sunG.position.set(2, 14, 4); sunG.lookAt(O.clone().add(V(0.5, 0, 0.6))); sunG.position.add(O); sunG.lookAt(O.clone().add(V(0.5, 0, 0.6))); g.attach(sunG); sunG.add(sun.cone);
    const site = V(SITE[0], 0, SITE[1]);
    anchor(st, "skin", [0, -1.2, 0], 13, 0.55, 0.36);
    anchor(st, "skin.surface", [SITE[0], 0.1, SITE[1]], 6.5, 0.45, 0.6);
    anchor(st, "skin.site", [SITE[0], 0.0, SITE[1]], 5.5, 0.4, 0.5);
    anchor(st, "skin.follicle", [-0.8, -0.7, -0.6], 5.5, 0.55, 0.25);
    anchor(st, "skin.gland", [1.4, -1.8, -0.5], 5.5, 0.5, 0.2);
    anchor(st, "skin.vessel", [0.2, -1.6, -0.7], 5, 0.5, 0.25);
    anchor(st, "skin.nerve", [-0.6, -1.4, 1.0], 5, 0.45, 0.2);
    anchor(st, "skin.fat", [0.5, -3.2, 1.0], 6, 0.5, 0.25);
    st.paths.skin = world(st, nerveC);
    st.paths.blood = world(st, new THREE.LineCurve3(V(X0, -1.95, -0.45), V(X1, -1.95, -0.45)));
    st.points.mast = mast.map((p) => p.clone().add(O));
    st.points.home = [V(-3, -1.95, -0.45), V(-2, -1.95, -0.45), V(-1, -1.95, -0.45), V(1, -2.1, -1.35), V(2, -2.1, -1.35), V(3, -2.1, -1.35)].map((p) => p.add(O));
    st.points.site = [site.clone().add(O)];
    const baseSkin = new THREE.Color("#e2a283"), red = new THREE.Color("#e2705c"), pale = new THREE.Color("#e8c0b0");
    st.update = (fs) => {
      const gb = fs.fx("goosebumps"), sw = fs.fx("swelling"), sweat = fs.fx("sweat");
      const dil = clamp01(fs.fx("dilate") + 0.6 * fs.fx("heat") + 0.5 * fs.fx("histamine") + 0.4 * fs.fx("inflammation")), con = clamp01(fs.fx("constrict") + 0.7 * fs.fx("cold"));
      const redK = clamp01(0.7 * fs.fx("uv") + 0.55 * fs.fx("inflammation") + 0.35 * dil + 0.3 * sw);
      setSkin(gb, sw);
      skinM.color.copy(baseSkin).lerp(red, redK).lerp(pale, con * 0.5);
      follicles.forEach((f, i) => {
        const up = gb * (0.85 + 0.15 * Math.sin(fs.t * 30 + i) * gb);
        _p.set(0, 0, 1);
        f.piv.position.copy(f.b0).setY(height(f.fx, f.fz, gb, sw) - 0.02);
        f.piv.rotation.set(0, 0, lerpN(0.95, 0.12, up)); // lying toward +x → standing
        const shorten = 1 - 0.28 * gb;
        const a = f.a, b = f.b.clone().lerp(f.a, 1 - shorten);
        f.mus.position.copy(a).lerp(b, 0.5);
        f.mus.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
        f.mus.scale.set(1 + 0.7 * gb, a.distanceTo(b) / 1.14, 1 + 0.7 * gb);
      });
      (muscleM.emissive as THREE.Color).set("#c0404a").multiplyScalar(0.12 + 0.6 * gb);
      // sweat: drops climbing the ducts, then beads growing on the pores
      let d = 0;
      if (sweat > 0.01) glands.forEach((gl, gi) => {
        for (let k = 0; k < 9; k++, d++) {
          const u = ((fs.t * 0.32 + k / 9 + gi * 0.37) % 1);
          gl.duct.getPointAt(u, _p);
          _m.compose(_p, _q.identity(), _s.setScalar(0.065 * sweat)); drops.setMatrixAt(d, _m);
        }
        const pr = 0.08 + 0.17 * sweat * (0.8 + 0.2 * Math.sin(fs.t * 2 + gi));
        _p.copy(gl.pore).setY(height(gl.pore.x, gl.pore.z, gb, sw) + pr * 0.35);
        _m.compose(_p, _q.identity(), _s.set(pr, pr * 0.7, pr)); drops.setMatrixAt(d++, _m);
      });
      for (; d < 30; d++) { _m.makeScale(0, 0, 0); drops.setMatrixAt(d, _m); }
      drops.instanceMatrix.needsUpdate = true;
      const rk = 1 + 0.45 * dil - 0.42 * con;
      art.mesh.scale.set(1, rk, rk); ven.mesh.scale.set(1, 1 + 0.25 * dil - 0.2 * con, 1 + 0.25 * dil - 0.2 * con);
      updateFlow(art, fs.t, fs.flow * 0.5, rk); updateFlow(ven, fs.t, fs.flow * 0.42, rk);
      capM.emissive.set("#5a0808").multiplyScalar(1 + 3 * dil - 0.8 * con);
      capM.color.set("#d8343a").lerp(pale, con * 0.6);
      artM.opacity = 0.55 + 0.25 * dil;
      granM.color.set("#ffd860").multiplyScalar(1.6 * (1 - 0.7 * fs.fx("histamine")));
    };
  }

  // ======================================================================== vessel
  {
    const st = make("vessel", env({ bg: "#14030a", fog: "#2a060c", density: 0.02, hemi: ["#ff9a90", "#200408", 0.9], spot: ["#ffe8e0", 110, [2, 12, 10], [0, 0, 0]] }), ["#0e0206", "#3a0812", "#9a1a24"]);
    const g = st.group, O = st.origin;
    const R = 1.6, L = 13;
    const planes = [new THREE.Plane(V(0, 0, -1), O.z + 0.35)];
    const wallG = new THREE.Group(); g.add(wallG);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L * 2, 64, 1, true).rotateZ(Math.PI / 2), clipMat(new THREE.MeshPhysicalMaterial({ color: "#d86a6e", roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2, sheen: 1, sheenColor: new THREE.Color("#ffc0b8"), normalMap: T.bump, normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.DoubleSide, emissive: new THREE.Color("#3a0a0c") }), planes));
    wallG.add(inner);
    const RINGS = 52;
    const ringG = new THREE.TorusGeometry(R + 0.16, 0.15, 10, 56); ringG.rotateY(Math.PI / 2);
    const ringM = clipMat(M.wet("#b8444c", "#ff9a90"), planes);
    const rings = new THREE.InstancedMesh(ringG, ringM, RINGS), ringsC = new THREE.InstancedMesh(ringG, capOf("#8a2028", planes), RINGS);
    for (let i = 0; i < RINGS; i++) { _m.makeTranslation(-L + (i + 0.5) * (2 * L / RINGS), 0, 0); rings.setMatrixAt(i, _m); ringsC.setMatrixAt(i, _m); }
    wallG.add(rings, ringsC);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.34, R + 0.34, L * 2, 64, 1, true).rotateZ(Math.PI / 2), clipMat(new THREE.MeshPhysicalMaterial({ color: "#e8a49a", roughness: 0.5, transparent: true, opacity: 0.35, depthWrite: false, normalMap: T.fiber, normalScale: new THREE.Vector2(0.4, 0.4) }), planes));
    wallG.add(outer);
    const N = 420;
    const cells = new THREE.InstancedMesh(rbcG, rbcM, N); cells.frustumCulled = false; g.add(cells);
    const seeds = Array.from({ length: N }, () => ({ x: rng(), a: rng() * 6.283, r: Math.sqrt(rng()), sp: 0.75 + rng() * 0.5, rot: rng() * 6 }));
    const PL = 70;
    const plt = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 10, 6), M.wet("#f4d8a8", "#fff4e0"), PL); plt.frustumCulled = false; g.add(plt);
    const pseed = Array.from({ length: PL }, () => ({ x: rng(), a: rng() * 6.283, r: Math.sqrt(rng()) }));
    anchor(st, "vessel", [0, 0, 0], 13, 0.62, 0.22);
    anchor(st, "vessel.wall", [0.5, 1.2, -0.6], 6, 0.5, 0.35);
    anchor(st, "vessel.flow", [0, 0, -0.3], 6.5, 0.3, 0.12);
    st.paths.blood = world(st, new THREE.LineCurve3(V(-L, 0, 0), V(L, 0, 0)));
    st.points.home = [V(-6, -R + 0.5, -0.3), V(-3, -R + 0.5, 0), V(0, -R + 0.5, -0.4), V(3, -R + 0.5, 0.1), V(6, -R + 0.5, -0.2)].map((p) => p.add(O));
    st.points.site = [V(2, R - 0.2, -0.4).add(O)];
    st.update = (fs) => {
      const dil = clamp01(fs.fx("dilate") + 0.5 * fs.fx("heat") + 0.4 * fs.fx("histamine")), con = clamp01(fs.fx("constrict") + 0.6 * fs.fx("cold") + 0.4 * fs.fx("adrenaline") + 0.3 * fs.fx("caffeine"));
      const k = 1 + 0.35 * dil - 0.4 * con;
      wallG.scale.set(1, k, k);
      ringM.emissive.set("#b8444c").multiplyScalar(0.12 + 0.6 * con);
      seeds.forEach((s, i) => {
        const x = -L + ((((s.x + fs.flow * 0.11 * s.sp / (k * k)) % 1) + 1) % 1) * 2 * L;
        const rr = (R * k - 0.25) * s.r;
        _p.set(x, Math.cos(s.a + fs.t * 0.3) * rr, Math.sin(s.a + fs.t * 0.3) * rr);
        _q.setFromEuler(new THREE.Euler(s.rot + fs.t * 1.5 * s.sp, s.rot * 2, fs.t * s.sp));
        _m.compose(_p, _q, _s.setScalar(1)); cells.setMatrixAt(i, _m);
      });
      cells.instanceMatrix.needsUpdate = true;
      pseed.forEach((s, i) => {
        const x = -L + ((((s.x + fs.flow * 0.1 / (k * k)) % 1) + 1) % 1) * 2 * L, rr = (R * k - 0.2) * s.r;
        _m.makeTranslation(x, Math.cos(s.a) * rr, Math.sin(s.a) * rr); plt.setMatrixAt(i, _m);
      });
      plt.instanceMatrix.needsUpdate = true;
    };
  }

  // ======================================================================== alveoli
  {
    const st = make("alveoli", env({ bg: "#180812", fog: "#2c0e1c", density: 0.012, hemi: ["#ffd4dc", "#200a14", 1.1], spot: ["#fff0f0", 120, [3, 12, 10], [0, 0, 0]] }), ["#100410", "#3c1428", "#c06080"]);
    const g = st.group;
    const cluster = new THREE.Group(); g.add(cluster);
    const sacM = new THREE.MeshPhysicalMaterial({ color: "#f4a8b4", roughness: 0.25, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color("#ffe0e8"), transparent: true, opacity: 0.62, normalMap: T.bump, normalScale: new THREE.Vector2(0.3, 0.3), emissive: new THREE.Color("#5a1a28").multiplyScalar(0.4) });
    const capM = new THREE.MeshPhysicalMaterial({ color: "#d42a36", roughness: 0.3, clearcoat: 1, emissive: new THREE.Color("#5a0610") });
    const sacs: THREE.Vector3[] = [];
    const capGs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 15; i++) {
      const th = i * 2.399, y = 1 - (i / 14) * 2, r = Math.sqrt(1 - y * y);
      const c = V(Math.cos(th) * r * 1.9, y * 1.7, Math.sin(th) * r * 1.6 - 0.3), rad = 0.85 + rng() * 0.3;
      sacs.push(c);
      const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 28, 20), sacM); m.position.copy(c); cluster.add(m);
      for (let k = 0; k < 5; k++) {
        const ax = V(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(), b1 = V(1, 0, 0).cross(ax).normalize(), b2 = ax.clone().cross(b1);
        const pts = Array.from({ length: 25 }, (_, j) => { const a = (j / 24) * Math.PI * 2; return c.clone().addScaledVector(b1, Math.cos(a) * rad * 1.02).addScaledVector(b2, Math.sin(a) * rad * 1.02); });
        capGs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 48, 0.035, 5, true));
      }
    }
    cluster.add(new THREE.Mesh(mergeGeometries(capGs), capM));
    const bron = new THREE.CatmullRomCurve3([V(-7, 5, -2), V(-4.5, 3.4, -1.2), V(-2.4, 2.0, -0.6), V(-0.6, 0.4, -0.3)]);
    cluster.add(new THREE.Mesh(new THREE.TubeGeometry(bron, 40, 0.42, 16), new THREE.MeshPhysicalMaterial({ color: "#f2c2b8", roughness: 0.3, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color("#fff0e8"), transparent: true, opacity: 0.8, normalMap: T.fiber, normalScale: new THREE.Vector2(0.5, 0.5) })));
    const artC = new THREE.CatmullRomCurve3([V(6, -4, 1), V(3.5, -2.2, 1.8), V(1.6, -0.6, 2.1), V(-1.5, 0.6, 2.0), V(-4, 2.4, 1.6)]);
    const art = flowTube(cluster, artC, 0.3, 40, new THREE.MeshPhysicalMaterial({ color: "#a02a50", roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.5, depthWrite: false }), rbcG, rbcM, rng, 0.7);
    anchor(st, "alveoli", [0, 0, 0], 11, 0.5, 0.2);
    anchor(st, "alveoli.sac", sacs[3].toArray() as [number, number, number], 5, 0.4, 0.2);
    anchor(st, "alveoli.capillary", [1.6, -0.6, 2.1], 4.5, 0.35, 0.15);
    st.paths.blood = world(st, artC);
    st.paths.air = world(st, bron);
    st.points.sacs = sacs.map((p) => p.clone().add(st.origin));
    st.points.site = [sacs[3].clone().add(st.origin)];
    st.update = (fs) => {
      const s = 1 + 0.07 * (fs.breath - 0.5);
      cluster.scale.setScalar(s);
      updateFlow(art, fs.t, fs.flow * 0.3);
      capM.emissive.set("#5a0610").multiplyScalar(1 + 1.5 * fs.fx("o2"));
    };
  }

  // ======================================================================== neuron
  {
    const st = make("neuron", env({ bg: "#060818", fog: "#0c1030", density: 0.015, hemi: ["#a0b8ff", "#08061a", 0.9], rim: ["#ff7ad8", 1.6, [-8, 6, -6]], fill: ["#b8d0ff", 1.2, [7, 5, 12]], amb: ["#101030", 0.4], spot: ["#d8e4ff", 90, [3, 12, 10], [0, 0, 0]] }), ["#03040e", "#141a44", "#4a5ad0"]);
    const g = st.group;
    const cellM = new THREE.MeshPhysicalMaterial({ color: "#8a9cff", roughness: 0.3, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color("#d0d8ff"), emissive: new THREE.Color("#3040b0").multiplyScalar(0.55), normalMap: T.bump, normalScale: new THREE.Vector2(0.5, 0.5) });
    const myeM = new THREE.MeshPhysicalMaterial({ color: "#f2ecff", roughness: 0.25, clearcoat: 1, emissive: new THREE.Color("#6a60a0").multiplyScalar(0.35) });
    // synapse at the origin: terminal bulb (left) + dendritic spine (right), vesicles, receptors
    const term = new THREE.Mesh(new THREE.SphereGeometry(1.15, 32, 24), cellM); term.position.set(-1.45, 0.5, 0); term.scale.set(1, 0.9, 0.9); g.add(term);
    const spine = new THREE.Mesh(new THREE.SphereGeometry(1.0, 32, 24), cellM); spine.position.set(1.4, -0.45, 0); spine.scale.set(0.9, 1, 0.9); g.add(spine);
    const ves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshPhysicalMaterial({ color: "#ffe28a", roughness: 0.2, clearcoat: 1, emissive: new THREE.Color("#a07010").multiplyScalar(0.6) }), 16);
    for (let i = 0; i < 16; i++) { const d = V(rng() - 0.2, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(0.3 + rng() * 0.55); _m.makeTranslation(-1.45 + d.x, 0.5 + d.y, d.z); ves.setMatrixAt(i, _m); }
    g.add(ves);
    const receptors: THREE.Vector3[] = [];
    const recM = new THREE.MeshPhysicalMaterial({ color: "#7af0d0", roughness: 0.3, clearcoat: 1, emissive: new THREE.Color("#108a70").multiplyScalar(0.6) });
    for (let i = 0; i < 9; i++) {
      const a = -0.9 + (i / 8) * 1.8, n = V(-Math.cos(a), Math.sin(a) * 0.9 + 0.25, Math.sin(i * 1.7) * 0.35).normalize();
      const p = V(1.4, -0.45, 0).addScaledVector(n, 0.95);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.22, 10), recM); r.position.copy(p); r.quaternion.setFromUnitVectors(V(0, 1, 0), n); g.add(r);
      receptors.push(p.clone().addScaledVector(n, 0.16));
    }
    // three neurons: somas, dendrite trees, axons (myelin sheaths)
    const somas = [V(-9, 4.5, -4), V(8, 5.5, -6), V(-6, -5, -3)];
    const axonEnd = V(-2.3, 1.0, 0);
    const dend: THREE.BufferGeometry[] = [];
    const axons: THREE.CatmullRomCurve3[] = [];
    somas.forEach((s, i) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 3), cellM); m.position.copy(s); g.add(m);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.28 + i; tree(s.clone(), V(Math.cos(a), Math.sin(a), (rng() - 0.5) * 0.6).normalize(), 1.6, 0.14, 3, rng, dend, 0.8); }
      const end = i === 0 ? axonEnd : V(s.x * 0.2 + (i === 1 ? 3 : -3), s.y * 0.15, -2.5);
      const c = new THREE.CatmullRomCurve3([s.clone(), s.clone().lerp(end, 0.33).add(V(0, 1.2, 0.5)), s.clone().lerp(end, 0.7).add(V(0, -0.6, 0.3)), end]);
      axons.push(c);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 80, 0.12, 10), cellM));
      for (let k = 1; k < 9; k++) { const p = c.getPointAt(k / 9.5), tg = c.getTangentAt(k / 9.5); const my = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 4, 12), myeM); my.position.copy(p); my.quaternion.setFromUnitVectors(V(0, 1, 0), tg); g.add(my); }
    });
    g.add(new THREE.Mesh(mergeGeometries(dend), cellM));
    anchor(st, "neuron", [-2.5, 1.0, -1.5], 16, 0.45, 0.15);
    anchor(st, "neuron.axon", axons[0].getPointAt(0.5).toArray() as [number, number, number], 7, 0.4, 0.15);
    anchor(st, "neuron.synapse", [0, 0, 0], 5.5, 0.35, 0.12);
    st.paths.axon = world(st, axons[0]);
    st.paths.blood = world(st, new THREE.CatmullRomCurve3([V(-12, -7, -5), V(-4, -6, -4), V(4, -7, -6), V(12, -6, -5)]));
    st.points.receptors = receptors.map((p) => p.clone().add(st.origin));
    st.points.site = [V(0, 0, 0).add(st.origin)];
    st.update = (fs) => {
      const caf = fs.fx("caffeine"), ad = fs.fx("adenosine");
      cellM.emissive.set("#3040b0").multiplyScalar(0.55 + 0.6 * fs.fx("nerve_pulse") + 0.4 * caf - 0.25 * ad);
      recM.emissive.set("#108a70").multiplyScalar(0.6 + 0.8 * Math.max(caf, ad));
    };
  }

  // ======================================================================== eyeball
  {
    const st = make("eyeball", env({ bg: "#070a10", fog: "#10141e", density: 0.01, hemi: ["#e0ecff", "#100a0a", 1.0], spot: ["#ffffff", 120, [6, 10, 10], [0, 0, 0]] }), ["#04060a", "#182030", "#6080b0"]);
    const g = st.group, O = st.origin;
    const planes = [new THREE.Plane(V(0, 0, -1), O.z)];
    const shell = (r: number, color: string, side: THREE.Side, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, side, clippingPlanes: planes, normalMap: T.bump, normalScale: new THREE.Vector2(0.25, 0.25), ...extra }));
      g.add(m); return m;
    };
    shell(3, "#f4efe8", THREE.FrontSide, { sheen: 0.5, sheenColor: new THREE.Color("#ffffff") });
    shell(2.93, "#5a1418", THREE.BackSide, { emissive: new THREE.Color("#2a0406") });
    const retina = shell(2.86, "#e8805a", THREE.BackSide, { emissive: new THREE.Color("#5a2010").multiplyScalar(0.6) });
    // retinal vessels on the inner wall
    const rv: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 7; k++) {
      const a0 = (k / 7) * 6.28; const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 12; j++) { const th = Math.PI * (0.92 - j * 0.035), ph = a0 + Math.sin(j * 0.7 + k) * 0.25; pts.push(V(Math.cos(th) * 2.82, Math.sin(th) * Math.cos(ph) * 2.82, Math.sin(th) * Math.sin(ph) * 2.82)); }
      rv.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.035, 5));
    }
    g.add(new THREE.Mesh(mergeGeometries(rv), new THREE.MeshPhysicalMaterial({ color: "#b0202a", roughness: 0.3, emissive: new THREE.Color("#4a0408"), clippingPlanes: planes })));
    const fovea = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb070").multiplyScalar(1.2), toneMapped: false, clippingPlanes: planes })); fovea.position.set(-2.83, 0, 0); g.add(fovea);
    const cornea = new THREE.Mesh(new THREE.SphereGeometry(1.45, 48, 32, 0, Math.PI * 2, 0, 0.95), new THREE.MeshPhysicalMaterial({ color: "#dff4ff", roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.28, depthWrite: false, clippingPlanes: planes, side: THREE.DoubleSide }));
    cornea.rotation.z = -Math.PI / 2; cornea.position.set(1.95, 0, 0); g.add(cornea);
    const irisTex = canvasTex((ctx) => {
      const gr = ctx.createRadialGradient(128, 128, 20, 128, 128, 128); gr.addColorStop(0, "#2a1a0c"); gr.addColorStop(0.45, "#6a4420"); gr.addColorStop(0.85, "#3a6050"); gr.addColorStop(1, "#1a2a22");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 160; i++) { const a = (i / 160) * 6.283; ctx.strokeStyle = `rgba(${i % 2 ? 230 : 40},${i % 2 ? 180 : 30},90,0.3)`; ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30); ctx.lineTo(128 + Math.cos(a) * 126, 128 + Math.sin(a) * 126); ctx.stroke(); }
    }, true, 1);
    const irisG = new THREE.RingGeometry(0.55, 1.32, 64, 1);
    const irisM = new THREE.MeshPhysicalMaterial({ map: irisTex, roughness: 0.5, clearcoat: 0.6, side: THREE.DoubleSide, clippingPlanes: planes });
    const iris = new THREE.Mesh(irisG, irisM); iris.rotation.y = Math.PI / 2; iris.position.set(2.42, 0, 0); g.add(iris);
    const irisUV = (irisG.attributes.uv as THREE.BufferAttribute).clone();
    const lens = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 30), new THREE.MeshPhysicalMaterial({ color: "#eaf6ff", roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.55, depthWrite: false, clippingPlanes: planes, emissive: new THREE.Color("#2a3a4a").multiplyScalar(0.4) }));
    lens.scale.set(0.48, 1.05, 1.05); lens.position.set(1.9, 0, 0); g.add(lens);
    const nerve = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-2.7, 0, 0), V(-4, -0.2, 0), V(-6.5, -0.6, 0)]), 30, 0.5, 18), clipMat(new THREE.MeshPhysicalMaterial({ color: "#f2d48a", roughness: 0.35, clearcoat: 1, emissive: new THREE.Color("#6a4a10").multiplyScalar(0.5) }), planes));
    g.add(nerve);
    anchor(st, "eyeball", [0, 0, 0], 13, 0.4, 0.12);
    anchor(st, "eyeball.pupil", [2.42, 0, 0], 5, 0.75, 0.1);
    anchor(st, "eyeball.lens", [1.9, 0, 0], 5, 0.35, 0.1);
    anchor(st, "eyeball.retina", [-2.6, 0.6, -0.3], 5.5, 0.35, 0.1);
    anchor(st, "eyeball.nerve", [-3.8, -0.2, 0], 6, 0.35, 0.1);
    st.paths.optic = world(st, new THREE.CatmullRomCurve3([V(-2.8, 0, -0.05), V(-4, -0.2, -0.05), V(-6.5, -0.6, -0.05)]));
    st.points.fovea = [V(-2.83, 0, -0.05).add(O)];
    st.points.site = [V(-2.83, 0, -0.05).add(O)];
    st.update = (fs) => {
      const pk = fs.list("pupil").reduce((a, f) => a + f.k * Number(f.p.size ?? f.p.k_size ?? 1), 0);
      const inner = THREE.MathUtils.clamp(0.55 * (1 + 0.5 * pk), 0.28, 1.0);
      const pos = irisG.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), r = Math.hypot(x, y); const isInner = r < 0.94; if (isInner) { pos.setXY(i, (x / r) * inner, (y / r) * inner); } }
      pos.needsUpdate = true; void irisUV;
      (retina.material as THREE.MeshPhysicalMaterial).emissive.set("#5a2010").multiplyScalar(0.6 + 1.5 * fs.fx("light"));
    };
  }

  // ======================================================================== inner ear
  {
    const st = make("inner_ear", env({ bg: "#120a06", fog: "#24160c", density: 0.012, hemi: ["#ffe8d0", "#1a0c06", 1.0], spot: ["#fff2e0", 120, [3, 12, 10], [0, 0, 0]] }), ["#0a0604", "#2e1c10", "#a07040"]);
    const g = st.group;
    const boneM = new THREE.MeshPhysicalMaterial({ color: "#f2e2cc", roughness: 0.3, clearcoat: 1, sheen: 0.6, sheenColor: new THREE.Color("#fff4e4"), transparent: true, opacity: 0.82, normalMap: T.bump, normalScale: new THREE.Vector2(0.3, 0.3), emissive: new THREE.Color("#6a4a2a").multiplyScalar(0.25) });
    const coil: THREE.Vector3[] = [];
    for (let k = 0; k <= 120; k++) { const u = k / 120, th = u * Math.PI * 2 * 2.6, r = 1.7 - 1.25 * u; coil.push(V(1.8 + Math.cos(th) * r, -0.6 + u * 1.5, Math.sin(th) * r)); }
    const coilC = new THREE.CatmullRomCurve3(coil);
    const cochG = new THREE.TubeGeometry(coilC, 300, 0.32, 14);
    // taper the cochlea toward the apex
    { const p = cochG.attributes.position as THREE.BufferAttribute; const ring = 15; for (let i = 0; i < p.count; i++) { const u = Math.floor(i / ring) / 300, c = coilC.getPointAt(Math.min(1, u)); _p.set(p.getX(i), p.getY(i), p.getZ(i)).sub(c).multiplyScalar(1 - 0.55 * u).add(c); p.setXYZ(i, _p.x, _p.y, _p.z); } cochG.computeVertexNormals(); }
    g.add(new THREE.Mesh(cochG, boneM));
    const vest = new THREE.Mesh(new THREE.SphereGeometry(0.75, 28, 20), boneM); vest.position.set(-0.3, 0.1, 0); vest.scale.set(1.2, 0.9, 0.9); g.add(vest);
    const canals: THREE.Curve<THREE.Vector3>[] = [];
    const cc = V(-1.6, 1.3, 0);
    for (const [rx, ry, rz] of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0.3]] as [number, number, number][]) {
      const e = new THREE.Euler(rx, ry, rz);
      const pts = Array.from({ length: 33 }, (_, j) => { const a = (j / 32) * Math.PI * 1.75 - 0.4; return V(Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0).applyEuler(e).add(cc); });
      const c = new THREE.CatmullRomCurve3(pts); canals.push(c);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 80, 0.14, 10), boneM));
    }
    const nerveC = new THREE.CatmullRomCurve3([V(0.6, -0.2, 0), V(-0.8, -1.0, 0.3), V(-2.6, -1.5, 0.4), V(-5, -2.2, 0.2)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(nerveC, 40, 0.22, 12), new THREE.MeshPhysicalMaterial({ color: "#f2d16b", roughness: 0.35, clearcoat: 1, emissive: new THREE.Color("#7a5a10").multiplyScalar(0.6) })));
    const fluid = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 10, 8), glowMat("#7ae8ff", 2.2), 60); fluid.frustumCulled = false; g.add(fluid);
    anchor(st, "inner_ear", [0, 0.4, 0], 12, 0.45, 0.2);
    anchor(st, "inner_ear.cochlea", [1.8, 0.1, 0], 6, 0.4, 0.3);
    anchor(st, "inner_ear.canals", [-1.6, 1.3, 0], 6, 0.5, 0.2);
    anchor(st, "inner_ear.nerve", [-2.6, -1.4, 0.4], 6, 0.4, 0.15);
    st.paths.ear = world(st, nerveC.clone());
    st.points.site = [cc.clone().add(st.origin)];
    st.update = (fs) => {
      const sp = fs.fx("spin");
      for (let i = 0; i < 60; i++) {
        const c = canals[i % 3];
        const u = (((i / 60) * 3 + fs.t * (0.03 + 0.5 * sp) * (i % 2 ? 1 : 0.8)) % 1 + 1) % 1;
        c.getPointAt(u, _p);
        _m.compose(_p, _q.identity(), _s.setScalar(0.6 + 0.8 * sp)); fluid.setMatrixAt(i, _m);
      }
      fluid.instanceMatrix.needsUpdate = true;
    };
  }

  // ======================================================================== joint (finger knuckle)
  {
    const st = make("joint", env({ bg: "#0a0c10", fog: "#161a22", density: 0.012, hemi: ["#f0f4ff", "#140c0a", 1.0], spot: ["#fff4e8", 120, [3, 12, 10], [0, 0, 0]] }), ["#05060a", "#1c2230", "#7a8aa0"]);
    const g = st.group, O = st.origin;
    const planes = [new THREE.Plane(V(0, 0, -1), O.z + 0.1)];
    const boneM = M.bone(false), cartM = new THREE.MeshPhysicalMaterial({ color: "#e8f2ff", roughness: 0.12, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color("#ffffff"), emissive: new THREE.Color("#4a5a7a").multiplyScalar(0.3) });
    const lathe = (pts: [number, number][], m: THREE.Material) => { const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40); geo.rotateZ(-Math.PI / 2); return new THREE.Mesh(geo, m); };
    // metacarpal (left, head rounded at x≈-0.25) and phalanx (right, concave base at x≈0.25)
    const meta = lathe([[0.0, -6.5], [0.7, -6.4], [0.62, -4], [0.66, -2], [0.95, -1.0], [1.05, -0.6], [0.95, -0.3], [0.6, -0.08], [0, -0.02]], boneM); g.add(meta);
    const metaCart = new THREE.Mesh(new THREE.SphereGeometry(1.0, 32, 20, 0, Math.PI * 2, 0, 0.9), cartM); metaCart.rotation.z = -Math.PI / 2; metaCart.position.set(-1.02, 0, 0); metaCart.scale.setScalar(1.0); g.add(metaCart);
    const phal = new THREE.Group(); g.add(phal);
    phal.add(lathe([[0, 0.35], [0.85, 0.2], [0.98, 0.5], [0.8, 1.2], [0.58, 2.5], [0.6, 4.5], [0.72, 5.6], [0, 5.7]], boneM));
    const phalCart = new THREE.Mesh(new THREE.SphereGeometry(1.15, 32, 16, 0, Math.PI * 2, 0, 0.55), cartM); phalCart.rotation.z = Math.PI / 2; phalCart.position.set(1.3, 0, 0); phal.add(phalCart);
    const capsule = lathe([[1.05, -1.6], [1.38, -0.8], [1.5, 0], [1.38, 0.8], [1.05, 1.6]], clipMat(new THREE.MeshPhysicalMaterial({ color: "#e8c8b8", roughness: 0.4, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, sheen: 1, sheenColor: new THREE.Color("#fff0e8"), normalMap: T.fiber, normalScale: new THREE.Vector2(0.4, 0.4) }), planes));
    g.add(capsule);
    const fluid = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), clipMat(new THREE.MeshPhysicalMaterial({ color: "#f8e6a0", roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.38, depthWrite: false, emissive: new THREE.Color("#6a5a20").multiplyScalar(0.3) }), planes));
    fluid.scale.set(0.45, 1.15, 1.15); g.add(fluid);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0, clearcoat: 1, transparent: true, opacity: 0.55, emissive: new THREE.Color("#a0c8ff").multiplyScalar(0.6) }));
    g.add(bubble);
    const ligM = M.wet("#f0e0d0", "#ffffff");
    for (const y of [1.1, -1.1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.7), ligM); l.position.set(0, y, -0.4); g.add(l); }
    anchor(st, "joint", [0, 0, 0], 13, 0.45, 0.2);
    anchor(st, "joint.gap", [0.1, 0, 0], 5, 0.4, 0.15);
    anchor(st, "joint.capsule", [0, 1.3, 0], 6, 0.45, 0.25);
    st.points.site = [V(0.1, 0, 0).add(O)];
    st.update = (fs) => {
      const cr = fs.list("crack");
      let gap = 0, bub = 0;
      for (const f of cr) { const u = f.u / Math.max(0.5, f.dur); gap = Math.max(gap, f.k * Math.sin(Math.PI * Math.min(1, u * 1.6)) * 0.55); bub = Math.max(bub, f.k * clamp01((u - 0.25) * 4) * (1 - 0.3 * clamp01((u - 0.7) * 3))); }
      phal.position.x = gap;
      fluid.scale.set(0.45 + gap * 0.6, 1.15, 1.15); fluid.position.x = gap / 2;
      bubble.visible = bub > 0.02; bubble.position.set(gap / 2, 0.15, -0.1); bubble.scale.setScalar(0.08 + 0.38 * bub);
    };
  }

  // ======================================================================== muscle
  {
    const st = make("muscle", env({ bg: "#140606", fog: "#2a0c0c", density: 0.012, spot: ["#fff0e8", 120, [3, 12, 10], [0, 0, 0]] }), ["#0c0404", "#341010", "#a03a30"]);
    const g = st.group, O = st.origin;
    const planes = [new THREE.Plane(V(0, 0, -1), O.z + 0.6)];
    const stripe = canvasTex((ctx) => { for (let x = 0; x < 256; x++) { const v = Math.sin((x / 256) * Math.PI * 2 * 24); ctx.fillStyle = v > 0.2 ? "#c84a46" : v < -0.6 ? "#7a1e22" : "#a8343a"; ctx.fillRect(x, 0, 1, 256); } }, true, 1);
    stripe.repeat.set(3, 1);
    const fibM = new THREE.MeshPhysicalMaterial({ color: "#ffffff", map: stripe, roughness: 0.35, clearcoat: 0.8, sheen: 0.8, sheenColor: new THREE.Color("#ffb0a0"), normalMap: T.fiber, normalScale: new THREE.Vector2(0.4, 0.4), clippingPlanes: planes, emissive: new THREE.Color("#3a0a0a") });
    const fibG = new THREE.CylinderGeometry(0.21, 0.21, 12, 18, 1); fibG.rotateZ(Math.PI / 2);
    const N = 46;
    const fib = new THREE.InstancedMesh(fibG, fibM, N), fibC = new THREE.InstancedMesh(fibG, capOf("#8a2a2a", planes), N);
    const fseed: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) { const a = i * 2.4, r = 1.7 * Math.sqrt((i + 0.5) / N); fseed.push(V((rng() - 0.5) * 0.6, Math.cos(a) * r, Math.sin(a) * r)); }
    g.add(fib, fibC);
    const sheath = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 12.4, 48, 1, true).rotateZ(Math.PI / 2), clipMat(new THREE.MeshPhysicalMaterial({ color: "#f0d0c8", roughness: 0.4, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, normalMap: T.fiber, normalScale: new THREE.Vector2(0.5, 0.5) }), planes));
    g.add(sheath);
    const capC = new THREE.CatmullRomCurve3([V(-7, 2.4, 0.6), V(-2, 2.3, 1.0), V(3, 2.35, 0.8), V(7, 2.2, 0.4)]);
    const cap = flowTube(g, capC, 0.16, 30, new THREE.MeshPhysicalMaterial({ color: "#c0262e", roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.55, depthWrite: false }), rbcG, rbcM, rng, 0.4);
    const nerveC = new THREE.CatmullRomCurve3([V(-2, 7, 2), V(-0.8, 4.5, 1.4), V(0, 2.6, 1.1), V(0.4, 2.0, 1.0)]);
    const nerveM = new THREE.MeshPhysicalMaterial({ color: "#f2d16b", roughness: 0.35, clearcoat: 1, emissive: new THREE.Color("#7a5a10").multiplyScalar(0.6) });
    g.add(new THREE.Mesh(new THREE.TubeGeometry(nerveC, 40, 0.1, 10), nerveM));
    const nb: THREE.BufferGeometry[] = []; tree(V(0.4, 2.0, 1.0), V(0.2, -1, 0).normalize(), 0.5, 0.04, 3, rng, nb, 0.8);
    g.add(new THREE.Mesh(mergeGeometries(nb), nerveM));
    anchor(st, "muscle", [0, 0, 0], 12, 0.55, 0.22);
    anchor(st, "muscle.fibres", [0.5, 0.4, 0.8], 5.5, 0.4, 0.15);
    anchor(st, "muscle.nerve", [0.2, 2.6, 1.1], 6, 0.4, 0.2);
    st.paths.muscle = world(st, nerveC);
    st.paths.blood = world(st, capC);
    st.points.site = [V(0, 0, 0).add(O)];
    st.update = (fs) => {
      const c = clamp01(fs.fx("contract") + 0.5 * fs.fx("shiver") * (0.5 + 0.5 * Math.sin(fs.t * 2 * Math.PI * 9)));
      fseed.forEach((s, i) => {
        const jit = fs.fx("shiver") * 0.04 * Math.sin(fs.t * 57 + i);
        _m.compose(_p.set(s.x * (1 - 0.15 * c), s.y * (1 + 0.1 * c) + jit, s.z * (1 + 0.1 * c)), _q.identity(), _s.set(1 - 0.16 * c, 1 + 0.2 * c, 1 + 0.2 * c));
        fib.setMatrixAt(i, _m); fibC.setMatrixAt(i, _m);
      });
      fib.instanceMatrix.needsUpdate = true; fibC.instanceMatrix.needsUpdate = true;
      fibM.emissive.set("#3a0a0a").multiplyScalar(1 + 2.5 * c);
      updateFlow(cap, fs.t, fs.flow * 0.4);
    };
  }
  return all;
};
const lerpN = (a: number, b: number, u: number) => a + (b - a) * u;
export type Stations = ReturnType<typeof buildStations>;
export type { FlowTube };
