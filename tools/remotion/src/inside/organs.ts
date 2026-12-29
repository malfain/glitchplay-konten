// Macro organ systems added to the shared patient for the generic Inside episodes: brain (+ skull band, deep nuclei),
// liver, kidney / ureter / bladder, adrenal, pancreas, visceral fat, coronaries, the arm + brain arteries, nerve paths
// and lymph nodes. Every system registers its meshes so the episode can focus it (emissive highlight) and ghost the
// organs in front of it. All positions use the 2D layout (x forward, y down) of AnatomiPixel.tsx through v3().
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { spineX, type P } from "../AnatomiPixel";
import { CLIP, canvasTex, curve, sect, slab, tree, v2, v3, type Mats, type Tex } from "./kit";
import type { Patient } from "./patient";

export type FlowTube = { curve: THREE.Curve<THREE.Vector3>; mesh: THREE.Mesh; r: number; cells: THREE.InstancedMesh; seeds: { u: number; a: number; r: number; sp: number }[]; scale: number };
// a vessel tube with its own instanced red blood cells (used for the extra macro vessels and in the stations)
export const flowTube = (parent: THREE.Object3D, c: THREE.Curve<THREE.Vector3>, r: number, count: number, wallM: THREE.Material, cellG: THREE.BufferGeometry, cellM: THREE.Material, rng: () => number, cellScale = 1) => {
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(c, 80, r, 14), wallM);
  parent.add(mesh);
  const cells = new THREE.InstancedMesh(cellG, cellM, count);
  cells.frustumCulled = false;
  parent.add(cells);
  const seeds = Array.from({ length: count }, () => ({ u: rng(), a: rng() * 6.283, r: Math.sqrt(rng()), sp: 0.8 + rng() * 0.4 }));
  return { curve: c, mesh, r, cells, seeds, scale: cellScale } as FlowTube;
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);
// place the cells for a flow phase; `radiusK` follows constrict / dilate (the wall mesh is rebuilt by the caller)
export const updateFlow = (f: FlowTube, t: number, phase: number, radiusK = 1) => {
  f.seeds.forEach((s, i) => {
    const u = (((s.u + phase * s.sp) % 1) + 1) % 1;
    const p = f.curve.getPointAt(u), tg = f.curve.getTangentAt(u);
    const side = Math.abs(tg.y) > 0.9 ? Z.clone().cross(tg).normalize() : UP.clone().cross(tg).normalize();
    const up2 = tg.clone().cross(side).normalize();
    const rr = f.r * radiusK * 0.62 * s.r;
    p.addScaledVector(side, Math.cos(s.a + t * 0.6) * rr).addScaledVector(up2, Math.sin(s.a + t * 0.6) * rr);
    _q.setFromEuler(_e.set(s.a + t * 2, s.a * 2, t));
    _s.setScalar(f.scale);
    _m.compose(p, _q, _s);
    f.cells.setMatrixAt(i, _m);
  });
  f.cells.instanceMatrix.needsUpdate = true;
};
export const rbcGeometry = (s = 1) => new THREE.LatheGeometry([[0, -0.012], [0.03, -0.02], [0.05, -0.018], [0.06, 0], [0.05, 0.018], [0.03, 0.02], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x * s, y * s)), 12);

// nerve paths (2D layout + depth) shared by the nerves system and the nerve_pulse effect
export const NERVE_PATHS: Record<string, { pts: P[]; z: number[] }> = {
  spinal: { pts: [[spineX(110) - 8.5, 110], [spineX(200) - 8.5, 200], [spineX(300) - 8.5, 300], [spineX(430) - 8.5, 430]], z: [0, 0, 0, 0] },
  trigeminal: { pts: [[202, 96], [190, 94], [176, 90], [162, 90], [153, 92]], z: [0.05, -0.1, -0.25, -0.35, -0.35] },
  optic: { pts: [[190, 79], [180, 79], [170, 78], [160, 76]], z: [0.35, 0.05, -0.2, -0.35] },
  vagus: { pts: [[150, 96], [160, 130], [168, 170], [176, 205], [190, 236], [186, 270], [184, 290]], z: [-0.4, -0.55, -0.6, -0.65, -0.6, -0.9, -1.0] },
  phrenic: { pts: [[168, 150], [174, 185], [182, 220], [188, 252]], z: [-0.8, -0.9, -0.95, -0.9] },
  arm: { pts: [[146, 200], [156, 212], [152, 290], [158, 370]], z: [-0.4, -1.6, -2.3, -2.25] },
  leg: { pts: [[spineX(420) - 8, 420], [170, 440], [190, 470]], z: [-0.2, -0.6, -1.0] },
};
export const nerveCurve = (id: string) => { const n = NERVE_PATHS[id]; return n ? curve(n.pts, n.z) : null; };

export const buildOrgans = (pt: Patient, T: Tex, M: Mats, rng: () => number) => {
  const U = pt.U;
  const sys: Record<string, THREE.Object3D[]> = {
    airway: [pt.trachea, pt.rings, pt.ringsC, pt.larynx, pt.tongue, pt.softPalate, pt.epiPiv, ...pt.conchae],
    lungs: [pt.lung, pt.alv, pt.bronchi], heart: [pt.heartIn], blood: [...pt.vesselMeshes, pt.vesselTree, pt.rbc],
    brain: [], nerves: [pt.cord], stomach: [pt.stomach, pt.eso], intestines: [pt.coils, pt.coilsC, pt.colon], liver: [], kidneys: [],
    skin: [pt.cutFace], muscles: [pt.dia], bones: [pt.vert, pt.vertC, pt.disc, pt.spin, pt.ribs, pt.ribsC, pt.sternum, pt.sternumC, pt.pelvis, pt.palate, pt.jaw, pt.teeth],
    eyes: [pt.eyeW, pt.iris, pt.lid], ear: [pt.ear, pt.earIn], immune: [], pancreas: [], adrenals: [], fat: [],
  };
  const add = (id: string, o: THREE.Object3D) => { U.add(o); sys[id].push(o); return o; };

  // ---- brain: half brain slab with folds, cerebellum, brainstem, corpus callosum, deep nuclei; skull band ----
  const sulci = canvasTex((ctx) => {
    ctx.fillStyle = "#e9b9b0"; ctx.fillRect(0, 0, 256, 256);
    const r = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    ctx.lineCap = "round";
    for (let i = 0; i < 46; i++) {
      let x = r() * 256, y = r() * 256, a = r() * 6.28;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 1.6; x += Math.cos(a) * 9; y += Math.sin(a) * 9; ctx.lineTo(x, y); }
      ctx.strokeStyle = "rgba(110,36,44,0.95)"; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = "rgba(255,226,220,0.55)"; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }, true, 2.2);
  const brainM = new THREE.MeshPhysicalMaterial({ color: "#e6a29a", map: sulci, roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.3, sheen: 1, sheenColor: new THREE.Color("#ffd8d0"), normalMap: T.bump, normalScale: new THREE.Vector2(0.9, 0.9), emissive: new THREE.Color("#5a1a1e").multiplyScalar(0.5) });
  const CEREBRUM: P[] = [[191, 84], [196, 72], [194, 58], [185, 48], [170, 42], [152, 43], [137, 49], [128, 59], [125, 71], [129, 81], [140, 85], [153, 84], [166, 87], [180, 88]];
  add("brain", new THREE.Mesh(slab(CEREBRUM, -0.95, 0.5, 0.36), brainM));
  const cereM = brainM.clone(); cereM.color.set("#e2a9a2"); cereM.normalScale.set(1.4, 1.4);
  add("brain", new THREE.Mesh(slab([[128, 84], [140, 82], [151, 88], [148, 97], [136, 99], [127, 92]], -0.8, 0.4, 0.26), cereM));
  const stemM = M.wet("#e9b6a6", "#ffe0d6", true);
  add("brain", sect(new THREE.TubeGeometry(curve([[160, 78], [154, 90], [148, 102], [143, 112]], [-0.35, -0.3, -0.2, -0.05]), 40, 0.13, 14), stemM, M.cap("#c98a80")));
  add("brain", new THREE.Mesh(new THREE.TubeGeometry(curve([[140, 64], [152, 59], [166, 59], [179, 66]], -0.05), 40, 0.06, 10), new THREE.MeshPhysicalMaterial({ color: "#fbe6d8", roughness: 0.3, clearcoat: 1, clippingPlanes: CLIP })));
  const nucleus = (x: number, y: number, r: number, color: string) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 1, emissive: new THREE.Color(color).multiplyScalar(0.25), clippingPlanes: CLIP })); m.position.copy(v3(x, y, -0.02)); add("brain", m); return m; };
  const nuclei = { hypothalamus: nucleus(167, 80, 0.07, "#f08a7a"), pituitary: nucleus(169, 88, 0.05, "#e7a0c8"), pineal: nucleus(150, 71, 0.045, "#b9a2ff"), amygdala: nucleus(176, 83, 0.05, "#ffb36b"), thalamus: nucleus(158, 72, 0.085, "#f2b2a6") };
  // skull: bone band between the skin layers and the brain (shape with a hole), clipped like the other sections
  const skullOut: P[] = [[200, 86], [203, 66], [197, 50], [184, 41], [162, 37], [142, 41], [127, 51], [119, 68], [118, 86], [126, 100], [140, 102], [156, 96], [176, 94], [192, 94]];
  const skShape = new THREE.Shape(); { const v = skullOut.map((p) => v2(p)); skShape.moveTo(v[0].x, v[0].y); skShape.splineThru([...v.slice(1), v[0]]); }
  const HOLE: P[] = [[193, 86], [197, 72], [195, 58], [185, 48], [170, 43], [152, 44], [136, 49], [127, 59], [124, 72], [126, 86], [131, 95], [138, 98], [149, 96], [156, 90], [168, 90], [182, 90]];
  const hole = new THREE.Path(); { const v = HOLE.map((p) => v2(p)); hole.moveTo(v[0].x, v[0].y); hole.splineThru([...v.slice(1), v[0]]); }
  skShape.holes.push(hole);
  const skG = new THREE.ExtrudeGeometry(skShape, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.03, bevelSegments: 2, curveSegments: 18 });
  skG.translate(0, 0, -0.52);
  const skull = add("bones", sect(skG, M.bone(), pt.boneCap));

  // ---- liver + gallbladder, pancreas, kidney + adrenal, ureter, bladder ----
  add("liver", sect(slab([[186, 264], [200, 258], [216, 261], [225, 271], [223, 289], [211, 296], [197, 293], [187, 283]], -0.85, 0.45, 0.3), M.wet("#8a2f2c", "#d27a68", true), M.cap("#5a1714")));
  const gb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), M.wet("#6f8f3a", "#c8e08a")); gb.scale.set(1, 1.4, 1); gb.position.copy(v3(203, 296, -0.5)); add("liver", gb);
  add("pancreas", new THREE.Mesh(slab([[160, 305], [175, 300], [192, 302], [206, 306], [201, 312], [181, 312], [164, 312]], -1.75, 0.28, 0.14), M.wet("#f0c08e", "#fff0d6")));
  const KIDNEY: P[] = [[160, 302], [170, 297], [178, 305], [177, 318], [180, 326], [175, 338], [164, 340], [157, 329], [156, 314]];
  add("kidneys", new THREE.Mesh(slab(KIDNEY, -1.55, 0.36, 0.22), M.wet("#9c3a36", "#e0857a")));
  add("kidneys", new THREE.Mesh(new THREE.TubeGeometry(curve([[172, 334], [178, 360], [188, 390], [198, 406]], [-1.3, -1.2, -0.9, -0.55]), 40, 0.035, 8), M.wet("#e4b49a")));
  const bladderM = M.wet("#e6b0a0", "#fff0e0"); bladderM.transparent = true; bladderM.opacity = 0.9;
  add("kidneys", new THREE.Mesh(slab([[190, 404], [204, 400], [214, 406], [216, 418], [206, 426], [192, 422]], -0.75, 0.35, 0.2), bladderM));
  add("adrenals", new THREE.Mesh(slab([[160, 298], [167, 290], [175, 298], [168, 302]], -1.42, 0.16, 0.08), M.wet("#f2a93c", "#ffe0a0")));

  // ---- visceral fat (instanced blobs around the gut) ----
  const FATN = 46;
  const fat = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), M.wet("#f2cf5c", "#fff4c0"), FATN);
  for (let i = 0; i < FATN; i++) {
    const x = 160 + rng() * 60, y = 316 + rng() * 80, s = 0.06 + rng() * 0.08;
    _m.compose(v3(x, y, -1.45 + rng() * 0.5), _q.identity(), _s.set(s * 1.3, s, s)); fat.setMatrixAt(i, _m);
  }
  add("fat", fat);

  // ---- coronaries, arm + brain arteries with their own cells ----
  const corM = new THREE.MeshPhysicalMaterial({ color: "#d83a3a", roughness: 0.25, clearcoat: 1, emissive: new THREE.Color("#5a0606"), clippingPlanes: CLIP });
  const corG = mergeGeometries([
    new THREE.TubeGeometry(curve([[195, 226], [199, 236], [204, 246], [207, 253]], -0.02), 30, 0.025, 6),
    new THREE.TubeGeometry(curve([[195, 226], [188, 233], [186, 243], [190, 252]], -0.04), 30, 0.022, 6),
  ]);
  pt.heartPiv.children[0].add(new THREE.Mesh(corG, corM));
  const cellG = rbcGeometry(0.8);
  const armArt = flowTube(U, curve([[178, 200], [165, 205], [156, 230], [152, 290], [158, 370]], [-0.45, -1.4, -2.1, -2.32, -2.26]), 0.06, 40, M.vessel, cellG, M.rbc, rng);
  const brainArt = flowTube(U, curve([[178, 116], [173, 100], [176, 86], [171, 70], [160, 60], [146, 60]], [-0.38, -0.3, -0.22, -0.12, -0.08, -0.08]), 0.055, 34, M.vessel, cellG, M.rbc, rng);
  sys.blood.push(armArt.mesh, armArt.cells, brainArt.mesh, brainArt.cells);

  // ---- nerves: thin yellow tubes along the paths ----
  const nerveM = new THREE.MeshPhysicalMaterial({ color: "#f2d16b", roughness: 0.35, clearcoat: 1, emissive: new THREE.Color("#6a4e10").multiplyScalar(0.6) });
  for (const id of Object.keys(NERVE_PATHS)) if (id !== "spinal") add("nerves", new THREE.Mesh(new THREE.TubeGeometry(nerveCurve(id)!, 50, 0.022, 6), nerveM));
  const nb: THREE.BufferGeometry[] = [];
  tree(v3(176, 205, -0.65), new THREE.Vector3(0.4, -1, 0).normalize(), 0.18, 0.012, 2, rng, nb, 0.1);
  add("nerves", new THREE.Mesh(mergeGeometries(nb), nerveM));

  // ---- immune: lymph nodes ----
  const nodeM = M.wet("#9fd18a", "#e0ffd0");
  for (const [x, y, zz] of [[174, 150, -0.6], [168, 158, -0.7], [160, 206, -1.5], [190, 440, -0.8], [186, 446, -0.9]] as [number, number, number][]) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), nodeM); n.scale.set(1.4, 1, 1); n.position.copy(v3(x, y, zz)); add("immune", n);
  }

  return { sys, nuclei, armArt, brainArt, skull, brainM };
};
export type Organs = ReturnType<typeof buildOrgans>;
