// The patient for the anatomy cutaways: a standing figure facing +x, cut sagittally (the near half removed below the
// head), built from the 2D layout in AnatomiPixel.tsx. Moved unchanged from AnatomiPixel3D.tsx (same geometry, same
// random sequence) so the bespoke choking episode and the generic Inside3D episodes share one body.
//   upper (leans around PIVOT) > U (layout space): torso shell + cut face, spine, cord, lungs + alveoli + bronchi,
//   ribs, sternum, heart, vessels with red blood cells, diaphragm, stomach, intestines, colon, pelvis, airway
//   (oesophagus, trachea + rings, larynx, tongue, palate, teeth, jaw, epiglottis, conchae), the near half of the head
//   (skin, hair, ear, eye, brow), the far arm. lower: legs, shoes, waist.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BODY, PIVOT, diaOffset, lerp, lungPts, spineX, type P } from "../AnatomiPixel";
import {
  CLIP, CUT_H, CUT_W, CUT_X0, CUT_Y0, FLOOR_Y, K, cutFaceTexture, curve, legProf, limb, loft, pointInPoly, sect, segTo, slab, torsoProf, tree, v2, v3,
  yAxis, type Mats, type Tex,
} from "./kit";

export const buildPatient = (root: THREE.Group, T: Tex, M: Mats, rng: () => number) => {
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  const pivot = v3(PIVOT[0], PIVOT[1], 0);
  const upper = new THREE.Group(); upper.position.copy(pivot); root.add(upper);
  const U = new THREE.Group(); U.position.copy(pivot).negate(); upper.add(U);
  // torso shell (far half): skin outside, wet tissue inside
  const torsoG = loft(36, 462, 3, torsoProf, 0, Math.PI, 40);
  const skinM = M.skin();
  const torsoOut = new THREE.Mesh(torsoG, skinM); torsoOut.castShadow = true;
  const torsoIn = new THREE.Mesh(torsoG, M.inner);
  U.add(torsoOut, torsoIn);
  // cut face (tissue bands, open interior)
  const cutPts: P[] = BODY.filter((p) => p[1] <= 470).map((p) => [p[0], Math.min(462, p[1])] as P);
  const cutShape = new THREE.Shape(cutPts.map(v2));
  const cutG = new THREE.ShapeGeometry(cutShape, 24);
  const cuv = cutG.attributes.uv as THREE.BufferAttribute, cpos = cutG.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cuv.count; i++) {
    const x2 = cpos.getX(i) * K + 176, y2 = 440 - cpos.getY(i) * K;
    cuv.setXY(i, (x2 - CUT_X0) / CUT_W, 1 - (y2 - CUT_Y0) / CUT_H);
  }
  const cutFace = new THREE.Mesh(cutG, new THREE.MeshPhysicalMaterial({ map: cutFaceTexture(), alphaTest: 0.5, roughness: 0.42, clearcoat: 0.9, clearcoatRoughness: 0.15, normalMap: T.fiber, normalScale: new THREE.Vector2(0.3, 0.3), side: THREE.DoubleSide }));
  cutFace.position.z = 0.003; U.add(cutFace);

  // spine (instanced vertebrae, discs, spinous processes)
  const vy: number[] = []; for (let y = 104; y < 462; y += 10) vy.push(y);
  const vertG = new RoundedBoxGeometry(0.32, 0.2, 0.5, 2, 0.05);
  const boneM = M.bone(), boneCap = M.cap("#e9dcbc");
  const vert = new THREE.InstancedMesh(vertG, boneM, vy.length), vertC = new THREE.InstancedMesh(vertG, boneCap, vy.length);
  const disc = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), new THREE.MeshPhysicalMaterial({ color: "#8fb8c4", roughness: 0.3, clearcoat: 1, transparent: true, opacity: 0.9, clippingPlanes: CLIP }), vy.length);
  const spin = new THREE.InstancedMesh(new RoundedBoxGeometry(0.14, 0.12, 0.2, 2, 0.03), boneM, vy.length);
  vy.forEach((y, i) => {
    const big = y > 190 ? 1.12 : 1;
    mtx.compose(v3(spineX(y + 4), y + 4, 0), new THREE.Quaternion(), new THREE.Vector3(big, 1, big)); vert.setMatrixAt(i, mtx); vertC.setMatrixAt(i, mtx);
    mtx.makeTranslation(v3(spineX(y + 9), y + 9.5, 0).x, v3(0, y + 9.5).y, 0); disc.setMatrixAt(i, mtx);
    mtx.makeTranslation(v3(spineX(y + 4) - 12, y + 4).x, v3(0, y + 4).y, -0.05); spin.setMatrixAt(i, mtx);
  });
  vert.castShadow = true;
  U.add(vert, vertC, disc, spin);
  const cordC = curve(vy.filter((_, i) => i % 3 === 0).map((y) => [spineX(y) - 8.5, y] as P), 0);
  const cord = sect(new THREE.TubeGeometry(cordC, 60, 0.05, 8), new THREE.MeshPhysicalMaterial({ color: "#ecd389", roughness: 0.4, clearcoat: 1, clippingPlanes: CLIP }), M.cap("#d9b45a"));
  U.add(cord);

  // lungs (+ alveoli clusters and a bronchial tree), scaled from the apex for breathing
  const lungBase = lungPts(0).map((p, i) => (i >= 5 && i <= 12 ? ([p[0], p[1] - diaOffset(0) * 1] as P) : p));
  const apex = v3(183, 182, 0);
  const lungPiv = new THREE.Group(); lungPiv.position.copy(apex); U.add(lungPiv);
  const lungIn = new THREE.Group(); lungIn.position.copy(apex).negate(); lungPiv.add(lungIn);
  const lungM = M.wet("#f2a7a0", "#ffd0c8");
  const lung = new THREE.Mesh(slab(lungBase, -1.45, 0.55, 0.38), lungM); lung.castShadow = true; lungIn.add(lung);
  const ALV = 520;
  const alvM = M.wet("#ffffff", "#ffe0da");
  const alv = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), alvM, ALV);
  {
    let n = 0;
    const qq = new THREE.Quaternion();
    while (n < ALV) {
      const cx = 148 + rng() * 72, cy = 186 + rng() * 98;
      if (!pointInPoly(cx, cy, lungBase) || !pointInPoly(cx + 4, cy + 4, lungBase) || !pointInPoly(cx - 4, cy - 4, lungBase)) continue;
      for (let k = 0; k < 8 && n < ALV; k++, n++) {
        const s = 0.028 + rng() * 0.03;
        mtx.compose(v3(cx + (rng() - 0.5) * 7, cy + (rng() - 0.5) * 7, 0.53 + (rng() - 0.5) * 0.06 - 1.45 + 0.38 + 0.02), qq, new THREE.Vector3(s, s, s * 0.8));
        alv.setMatrixAt(n, mtx);
        alv.setColorAt(n, col.set(["#f6b3a8", "#ee8e86", "#fbd0c6", "#e57a74"][Math.floor(rng() * 4)]));
      }
    }
  }
  lungIn.add(alv);
  const bron: THREE.BufferGeometry[] = [];
  const hil = v3(168, 236, -0.25);
  for (const a of [2.3, 1.2, 3.4]) tree(hil, new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.9, 0.08).normalize(), 0.5, 0.05, 4, rng, bron, 0.12);
  const bronM = M.cartilage(false);
  const bronchi = new THREE.Mesh(mergeGeometries(bron), bronM);
  lungIn.add(bronchi);

  // ribs (instanced half-hoops around the far side) + sternum
  const ribG = new THREE.TorusGeometry(1, 0.05, 6, 40, Math.PI);
  ribG.rotateX(-Math.PI / 2);
  const RIBS = 9;
  const ribs = new THREE.InstancedMesh(ribG, boneM, RIBS), ribsC = new THREE.InstancedMesh(ribG, boneCap, RIBS);
  for (let i = 0; i < RIBS; i++) {
    const y = 192 + i * 11.5, pr = torsoProf(y + 10);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.24);
    mtx.compose(v3(pr.c, y + 10, 0), q, new THREE.Vector3((pr.a * 0.86) / K, 1, pr.w * 0.88));
    ribs.setMatrixAt(i, mtx); ribsC.setMatrixAt(i, mtx);
  }
  U.add(ribs, ribsC);
  const sternum = new THREE.Mesh(new RoundedBoxGeometry(0.16, 1.6, 0.36, 2, 0.05), boneM); sternum.position.copy(v3(213, 230, 0)); sternum.rotation.z = 0.12;
  const sternumC = new THREE.Mesh(sternum.geometry, boneCap); sternumC.position.copy(sternum.position); sternumC.rotation.copy(sternum.rotation);
  U.add(sternum, sternumC);

  // heart (pillow slab, clipped) + vessels with flowing red blood cells
  const heartPts: P[] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; const x = Math.cos(a) * 17, y = Math.sin(a) * 13; heartPts.push([201 + x * Math.cos(0.5) - y * Math.sin(0.5), 238 + x * Math.sin(0.5) + y * Math.cos(0.5)]); }
  const heartPiv = new THREE.Group(); heartPiv.position.copy(v3(201, 238)); U.add(heartPiv);
  const heartM = M.wet("#c9383e", "#ff9a90", true);
  const heartIn = sect(slab(heartPts, -0.55, 0.2, 0.32), heartM, M.cap("#8a1c24"));
  heartIn.position.copy(v3(201, 238)).negate(); heartPiv.add(heartIn);
  const aortaC = curve([[195, 226], [191, 208], [178, 199], [162, 204], [153, 220], [151, 262], [151, 320], [152, 410]], [-0.2, -0.3, -0.45, -0.5, -0.5, -0.5, -0.5, -0.5]);
  const carotC = curve([[178, 200], [172, 180], [170, 158], [172, 134], [178, 116]], -0.38);
  const mesC = curve([[151, 312], [170, 330], [186, 352], [196, 378]], [-0.5, -0.8, -0.95, -1.0]);
  const vessels = [aortaC, carotC, mesC];
  const vr = [0.14, 0.075, 0.07];
  const vesselMeshes = vessels.map((c, i) => { const m = new THREE.Mesh(new THREE.TubeGeometry(c, 80, vr[i], 12), M.vessel); U.add(m); return m; });
  const vt: THREE.BufferGeometry[] = [];
  tree(v3(186, 352, -0.95), new THREE.Vector3(0.6, -0.6, 0).normalize(), 0.45, 0.04, 4, rng, vt, 0.3);
  tree(v3(172, 134, -0.38), new THREE.Vector3(0.8, 0.5, 0).normalize(), 0.3, 0.03, 3, rng, vt, 0.1);
  const vtM = new THREE.MeshPhysicalMaterial({ color: "#b3242e", roughness: 0.3, clearcoat: 1, emissive: new THREE.Color("#3a0204") });
  const vesselTree = new THREE.Mesh(mergeGeometries(vt), vtM);
  U.add(vesselTree);
  const RBC = 300;
  const rbcG = new THREE.LatheGeometry([[0, -0.012], [0.03, -0.02], [0.05, -0.018], [0.06, 0], [0.05, 0.018], [0.03, 0.02], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  const rbc = new THREE.InstancedMesh(rbcG, M.rbc, RBC);
  const rbcSeed = Array.from({ length: RBC }, () => ({ v: Math.floor(rng() * 10) % 3, u: rng(), r: rng(), a: rng() * 6.28, sp: 0.8 + rng() * 0.4, rot: new THREE.Euler(rng() * 6, rng() * 6, rng() * 6) }));
  U.add(rbc);

  // diaphragm dome (rebuilt each frame from the breathing offset) + its cut edge
  const DR = 14, DA = 24;
  const diaG = new THREE.BufferGeometry();
  const diaPos = new Float32Array((DR + 1) * (DA + 1) * 3);
  diaG.setAttribute("position", new THREE.BufferAttribute(diaPos, 3));
  const dIdx: number[] = [], dUv: number[] = [];
  for (let r = 0; r <= DR; r++) for (let a = 0; a <= DA; a++) dUv.push(a / DA * 3, r / DR * 3);
  for (let r = 0; r < DR; r++) for (let a = 0; a < DA; a++) { const i0 = r * (DA + 1) + a, i1 = i0 + DA + 1; dIdx.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1); }
  diaG.setIndex(dIdx); diaG.setAttribute("uv", new THREE.Float32BufferAttribute(dUv, 2));
  const diaM = M.wet("#a52a34", "#ff8a80"); diaM.side = THREE.DoubleSide;
  const dia = new THREE.Mesh(diaG, diaM); U.add(dia);
  const diaPr = torsoProf(272);
  const setDia = (dd: number) => {
    for (let r = 0; r <= DR; r++) for (let a = 0; a <= DA; a++) {
      const rr = r / DR, ph = (a / DA) * Math.PI;
      const x2 = diaPr.c - 4 + rr * diaPr.a * 0.92 * Math.cos(ph), zz = -rr * diaPr.w * 0.9 * Math.sin(ph);
      const rimY = lerp(262, 304, (1 - Math.cos(ph)) / 2);
      const y2 = lerp(251 + dd, rimY + dd * 0.15, rr * rr);
      const i = (r * (DA + 1) + a) * 3;
      diaPos[i] = (x2 - 176) / K; diaPos[i + 1] = (440 - y2) / K; diaPos[i + 2] = zz;
    }
    diaG.attributes.position.needsUpdate = true; diaG.computeVertexNormals();
  };

  // stomach, intestines (instanced coil segments), colon, pelvis
  const stomachM = M.wet("#ef9a8e");
  const stomach = new THREE.Mesh(slab([[170, 270], [181, 264], [196, 268], [206, 278], [211, 291], [207, 304], [195, 309], [183, 304], [177, 292], [173, 281]], -1.35, 0.4, 0.4), stomachM); U.add(stomach);
  const area: P[] = [[150, 312], [180, 314], [214, 310], [224, 334], [220, 372], [212, 398], [176, 402], [152, 394], [148, 350]];
  const COILS = 95;
  const coilG = new THREE.TorusGeometry(0.15, 0.07, 10, 18, Math.PI * 1.35);
  const coilM = M.wet("#f0a093", "#ffd6cc", true);
  const coilCapM = M.cap("#c94d52");
  const coils = new THREE.InstancedMesh(coilG, coilM, COILS), coilsC = new THREE.InstancedMesh(coilG, coilCapM, COILS);
  for (let n = 0; n < COILS;) {
    const x = 152 + rng() * 70, y = 318 + rng() * 80;
    if (!pointInPoly(x, y, area)) continue;
    mtx.compose(v3(x, y, -1.3 + rng() * 1.32), new THREE.Quaternion().setFromEuler(new THREE.Euler(rng() * 6.3, rng() * 6.3, rng() * 6.3)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.8 + rng() * 0.5));
    coils.setMatrixAt(n, mtx); coilsC.setMatrixAt(n, mtx);
    coils.setColorAt(n, col.set(["#f3a596", "#e98a80", "#f7beb2"][n % 3]));
    n++;
  }
  U.add(coils, coilsC);
  const colonC = curve([[156, 398], [151, 352], [158, 318], [190, 312], [220, 318], [225, 352], [219, 398]], -0.7);
  const colonM = M.wet("#c85a5a", "#ffb0a0");
  const colon = new THREE.Mesh(new THREE.TubeGeometry(colonC, 80, 0.2, 14), colonM);
  U.add(colon);
  const pelvis = sect(slab([[134, 410], [160, 404], [170, 420], [158, 446], [136, 440]], -0.5, 0.3, 0.25), M.bone(), boneCap);
  U.add(pelvis);

  // airway structures: esophagus, trachea (+ instanced C-rings), larynx, tongue, palate, teeth, epiglottis
  const esoC = curve([[160, 150], [159, 175], [158, 205], [159, 240], [163, 262], [172, 272]], 0);
  const esoM = M.wet("#c24a50", "#ff9c90", true);
  const eso = sect(new THREE.TubeGeometry(esoC, 60, 0.14, 14), esoM, M.cap("#7a1a22"));
  U.add(eso);
  const larC = curve([[169, 151], [172, 160], [175, 168], [177, 180], [177, 218], [172, 230], [166, 240]], 0);
  const tracheaM = M.wet("#f0a8a0", "#ffd8d0", true);
  const trachea = sect(new THREE.TubeGeometry(larC, 80, 0.17, 16), tracheaM, M.cap("#1a0608"));
  U.add(trachea);
  const RINGS = 12;
  const ringG = new THREE.TorusGeometry(0.19, 0.035, 8, 24, Math.PI * 1.5);
  const ringM = M.cartilage();
  const rings = new THREE.InstancedMesh(ringG, ringM, RINGS), ringsC = new THREE.InstancedMesh(ringG, M.cap("#d9c39a"), RINGS);
  for (let i = 0; i < RINGS; i++) {
    const p = v3(177, 176 + i * 4, 0);
    // ring axis vertical, opening (missing quarter) toward the back (posterior wall is membranous)
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2).premultiply(new THREE.Quaternion().setFromAxisAngle(yAxis, Math.PI * 0.75));
    mtx.compose(p, q, new THREE.Vector3(1, 1, 1)); rings.setMatrixAt(i, mtx); ringsC.setMatrixAt(i, mtx);
  }
  U.add(rings, ringsC);
  const larynx = sect(slab([[179, 152], [186, 156], [187, 166], [182, 171], [178, 164]], -0.3, 0.2, 0.15), M.cartilage(), M.cap("#d9c39a"));
  U.add(larynx);
  const tongue = sect(slab([[206, 117], [197, 114], [185, 114], [176, 118], [171, 126], [170, 136], [172, 144], [178, 147], [186, 140], [193, 132], [201, 126], [206, 122]], -0.75, 0.5, 0.3), M.wet("#e0716e", "#ffb8b0", true), M.cap("#a0343a"));
  U.add(tongue);
  const palate = sect(slab([[206, 102], [194, 101], [180, 102], [180, 105], [194, 104], [206, 105]], -0.5, 0.4, 0.08), M.bone(), boneCap);
  U.add(palate);
  const softPalate = sect(slab([[181, 102], [174, 105], [169, 112], [168, 116], [171, 116], [176, 108], [182, 106]], -0.4, 0.3, 0.1), M.wet("#e57d78", "#ffc0b8", true), M.cap("#b04048"));
  U.add(softPalate);
  const teeth = new THREE.InstancedMesh(new RoundedBoxGeometry(0.09, 0.16, 0.12, 2, 0.03), new THREE.MeshPhysicalMaterial({ color: "#f6f1e6", roughness: 0.15, clearcoat: 1, clippingPlanes: CLIP }), 6);
  [[206.5, 108, 0], [206, 119, 0], [205, 108, -0.2], [204.5, 119, -0.2], [203, 108, -0.4], [202.5, 119, -0.4]].forEach(([x, y, zz], i) => { mtx.makeTranslation(v3(x, y).x, v3(x, y).y, zz - 0.02); teeth.setMatrixAt(i, mtx); });
  U.add(teeth);
  const jaw = sect(slab([[195, 124], [203, 125], [204, 134], [198, 137], [194, 131]], -0.5, 0.35, 0.12), M.bone(), boneCap);
  U.add(jaw);
  const epiPiv = new THREE.Group(); epiPiv.position.copy(v3(176, 151, 0)); U.add(epiPiv);
  const epi = sect(slab([[177, 152], [173, 146], [169, 139], [165, 131], [168, 130], [174, 138], [178, 145], [180, 152]], -0.34, 0.28, 0.07), M.glowCart, M.cap("#f2dcb0"));
  epi.position.copy(v3(176, 151, 0)).negate(); epiPiv.add(epi);
  // nasal conchae
  const conchae: THREE.Mesh[] = [];
  [[198, 97], [187, 97], [193, 100.5]].forEach(([x, y]) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.16, 4, 8), M.wet("#e57d78", "#ffc0b8", true)); m.position.copy(v3(x, y, -0.15)); m.rotation.z = Math.PI / 2; U.add(m); conchae.push(m); });

  // near half of the head above the cut (exterior skin, hair, ear, eye) with a raw cut cap underneath
  const YC = (440 - 94) / K;
  const headPlanesBase = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -YC)];
  const hl0 = v3(200, 50), hl1 = v3(132, 97);
  const hd = hl1.clone().sub(hl0).normalize();
  const hn = new THREE.Vector3(-hd.y, hd.x, 0); if (hn.dot(v3(150, 40).sub(hl0)) < 0) hn.negate();
  const hairPlaneBase = new THREE.Plane(hn, -hn.dot(hl0));
  const headPlanes = headPlanesBase.map((p) => p.clone()), hairPlane = hairPlaneBase.clone();
  const nearHeadG = loft(36, 100, 2, torsoProf, 0, -Math.PI, 40);
  const headSkin = M.skin(); headSkin.clippingPlanes = headPlanes;
  const headInner = new THREE.MeshStandardMaterial({ color: "#d9545a", roughness: 0.5, side: THREE.BackSide, clippingPlanes: headPlanes, emissive: new THREE.Color("#5a1418") });
  const nearHead = new THREE.Mesh(nearHeadG, headSkin); nearHead.castShadow = true;
  const nearHeadIn = new THREE.Mesh(nearHeadG, headInner);
  U.add(nearHead, nearHeadIn);
  const capPr = torsoProf(94);
  const capG = new THREE.CircleGeometry(1, 40, 0, Math.PI);
  const capMesh = new THREE.Mesh(capG, M.wet("#d9545a", "#ffb0a8")); capMesh.rotation.x = -Math.PI / 2;
  capMesh.scale.set(capPr.a / K, capPr.w, 1); capMesh.position.set((capPr.c - 176) / K, YC + 0.004, 0); U.add(capMesh);
  const hairM = M.hair.clone(); hairM.clippingPlanes = [hairPlane, ...headPlanes];
  const hairFar = M.hair.clone(); hairFar.clippingPlanes = [hairPlane];
  const hairNear = new THREE.Mesh(loft(34, 104, 2, torsoProf, 0, -Math.PI, 40, 1.045), hairM);
  U.add(hairNear, new THREE.Mesh(loft(34, 140, 2, torsoProf, 0, Math.PI, 40, 1.045), hairFar));
  const surf = (y: number, th: number, out = 0) => { const p = torsoProf(y); return new THREE.Vector3((p.c + p.a * (1 + out) * Math.cos(th) - 176) / K, (440 - y) / K, -p.w * (1 + out) * Math.sin(th)); };
  const ear = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.07, 10, 20), M.skin("#d08c66")); ear.position.copy(surf(86, -Math.PI * 0.62, 0.02)); ear.scale.set(0.8, 1.25, 0.6); ear.rotation.y = 0.3; U.add(ear);
  const earIn = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), M.skin("#b96f4f")); earIn.position.copy(ear.position); earIn.scale.set(0.7, 1.1, 0.4); U.add(earIn);
  const eyeP = surf(79, -0.62, -0.03);
  const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshPhysicalMaterial({ color: "#f4f1ea", roughness: 0.1, clearcoat: 1 })); eyeW.position.copy(eyeP); U.add(eyeW);
  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), new THREE.MeshPhysicalMaterial({ color: "#2a1a10", roughness: 0.05, clearcoat: 1 })); U.add(iris);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.skin()); lid.position.copy(eyeP); U.add(lid);
  const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.26, 4, 8), M.hair); brow.position.copy(surf(71, -0.6, 0.01)); brow.rotation.z = Math.PI / 2; U.add(brow);

  // far arm (static, hanging) and the legs (do not lean) in hospital trousers, shoes
  const farSkin = M.skin("#c98a66");
  const farArm = { up: limb(0.21, 0.18, farSkin), fo: limb(0.18, 0.14, farSkin) };
  segTo(farArm.up, v3(160, 205, -2.2), v3(150, 290, -2.35)); segTo(farArm.fo, v3(150, 290, -2.35), v3(158, 372, -2.3));
  U.add(farArm.up, farArm.fo);
  const lower = new THREE.Group(); root.add(lower);
  const pants = M.fabric("#2f4547");
  for (const zc of [-1.0, 1.0]) {
    const leg = new THREE.Mesh(loft(430, 850, 6, legProf(zc), 0, Math.PI * 2, 28), pants); leg.castShadow = true; lower.add(leg);
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.42, 0.9, 3, 0.15), new THREE.MeshPhysicalMaterial({ color: "#20262a", roughness: 0.4, clearcoat: 0.6 }));
    shoe.position.copy(v3(196, 850, zc)); shoe.position.y = FLOOR_Y + 0.21; shoe.castShadow = true; lower.add(shoe);
  }
  const waist = new THREE.Mesh(loft(420, 470, 5, (y) => { const p = torsoProf(Math.min(y, 455)); return { ...p, w: p.w * 1.05 }; }, 0, -Math.PI, 30, 1.04), pants); lower.add(waist);

  // per-frame helpers shared by both episodes
  const setRBC = (t: number, flow: number) => {
    rbcSeed.forEach((s, i) => {
      const c = vessels[s.v];
      const u = (((s.u + flow * s.sp * (s.v === 0 ? 1 : 1.4)) % 1) + 1) % 1;
      const p = c.getPointAt(u), tg = c.getTangentAt(u);
      const off = new THREE.Vector3(0, 0, 1).cross(tg).normalize().multiplyScalar(Math.cos(s.a) * vr[s.v] * 0.55 * s.r);
      p.add(off); p.z += Math.sin(s.a) * vr[s.v] * 0.55 * s.r;
      mtx.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(s.rot.x + t * 2, s.rot.y, s.rot.z + t)), new THREE.Vector3(1, 1, 1));
      rbc.setMatrixAt(i, mtx);
    });
    rbc.instanceMatrix.needsUpdate = true;
  };
  const followHead = () => {
    headPlanes.forEach((p, i) => p.copy(headPlanesBase[i]).applyMatrix4(U.matrixWorld));
    hairPlane.copy(hairPlaneBase).applyMatrix4(U.matrixWorld);
  };
  return {
    upper, U, lower, torsoOut, torsoIn, cutFace, vert, vertC, disc, spin, cord, lungPiv, lung, lungM, alv, alvM, bronchi, bronM, ribs, ribsC, sternum, sternumC,
    heartPiv, heartIn, heartM, vessels, vr, vesselMeshes, vesselTree, rbc, dia, diaM, setDia, stomach, stomachM, coils, coilsC, coilM, colon, colonM, pelvis,
    eso, esoM, trachea, tracheaM, rings, ringsC, larynx, tongue, palate, softPalate, teeth, jaw, epiPiv, epi, conchae,
    nearHead, nearHeadIn, headSkin, headInner, capMesh, hairNear, hairM, ear, earIn, eyeP, eyeW, iris, lid, brow, surf, farArm, farSkin, skinM,
    boneM, boneCap, setRBC, followHead,
  };
};
export type Patient = ReturnType<typeof buildPatient>;
