// Anatomi Pixel 3D: the choking / back-blow / abdominal-thrust story from AnatomiPixel.tsx, rebuilt as a real-time 3D
// sagittal cutaway (@remotion/three). Same timeline, labels, hook and end card. Techniques: instanced meshes and
// procedural branching trees, procedural PBR maps, a planar floor reflection, selective emissive bloom, a volumetric
// lamp cone with dust, and a final grade pass. `pixel` renders the same scene at 1/4 resolution with palette dithering.
// The room, materials, patient body and post chain live in ./inside (shared with the generic Inside3D episodes); this
// file keeps the bespoke choking story: camera, monitor, food, airflow, the patient's hands and the rescuer.
import { loadFont as loadSilkscreen } from "@remotion/google-fonts/Silkscreen";
import { Audio } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import React, { useMemo, useRef } from "react";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { z } from "zod";
import {
  AIR, AIR_LEN, BEATS, BLOCK_D, EXPEL, EndCard, Hook, LABELS, LODGE, LabelLayer,
  airAt, backHand, baksoAt, blowP, bpmAt, breathAt, diaOffset, ecgVal, epiglottisAt, fistAt, handsAt, io, leanAt, lerp,
  rnd, seg, spo2At, thrustP, type Label, type P,
} from "./AnatomiPixel";
import { FOV, H, K, W, buildRoom, ik, joint, limb, makeComposer, makeHand, makeMaterials, makeTextures, qLook, segTo, setupRenderer, v3, type Mats, type Tex } from "./inside/kit";
import { buildPatient } from "./inside/patient";

const { fontFamily: SILK } = loadSilkscreen("normal", { weights: ["400"], subsets: ["latin"] });

export const anatomi3DSchema = z.object({ audio: z.string().nullable(), pixel: z.boolean() });
export type Anatomi3DProps = z.infer<typeof anatomi3DSchema>;

const FPS = 30;
// ---------- camera (shared by the 3D view and the label projection) ----------
const CAM3: [number, number, number, number][] = [
  [0, 196, 108, 9.0], [3.8, 192, 112, 8.6], [5.2, 180, 126, 7.6], [7.6, 172, 148, 7.2], [10.4, 175, 163, 6.6],
  [12.0, 186, 455, 2.05], [12.7, 186, 450, 2.1], [14.2, 182, 214, 4.4], [17.6, 182, 214, 4.4], [19.2, 196, 214, 4.0],
  [24.4, 196, 214, 4.0], [25.8, 196, 282, 4.0], [31.0, 196, 274, 4.0], [31.7, 202, 196, 3.9], [34.2, 192, 208, 4.3],
  [37.0, 188, 445, 2.15], [43, 188, 450, 2.05],
];
type CamState = { pos: THREE.Vector3; target: THREE.Vector3 };
const camState = (t: number): CamState => {
  let i = 1;
  while (i < CAM3.length - 1 && t > CAM3[i][0]) i++;
  const a = CAM3[i - 1], b = CAM3[i];
  const u = io(seg(t, a[0], b[0]));
  // interpolate the zoom in log space so wide <-> close moves feel even
  const s = Math.exp(lerp(Math.log(a[3]), Math.log(b[3]), u));
  const target = v3(lerp(a[1], b[1], u), lerp(a[2], b[2], u), 0);
  const sh = 1.6 * blowP(t) + 1.4 * thrustP(t);
  target.x += Math.sin(t * 93) * sh * 0.012;
  target.y += Math.cos(t * 71) * sh * 0.012;
  const D = H / (s * K * 2 * Math.tan((FOV / 2) * Math.PI / 180));
  const yaw = 0.2 + 0.05 * Math.sin(t * 0.21), pitch = 0.045;
  const pos = new THREE.Vector3(target.x + D * Math.sin(yaw) * Math.cos(pitch), target.y + D * Math.sin(pitch), D * Math.cos(yaw) * Math.cos(pitch));
  return { pos, target };
};
const projCam = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 200);
const project = (p: THREE.Vector3, t: number): P => {
  const c = camState(t);
  projCam.position.copy(c.pos); projCam.lookAt(c.target); projCam.updateMatrixWorld(); projCam.updateProjectionMatrix();
  const q = p.clone().project(projCam);
  return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H];
};
// 2D layout point (already leaned by the 2D anchor functions) -> screen
const proj2D = (t: number) => (p: P): P => project(v3(p[0], p[1], 0.06), t);

const LABELS3D: Label[] = LABELS.map((l) => {
  const box: Record<string, P> = {
    "FOOD": [640, 1310], "EPIGLOTTIS": [70, 560], "AIRWAY|BLOCKED": [640, 1360], "LUNGS": [690, 1150], "UNIVERSAL": [70, 230],
    "5 BACK": [60, 1250], "FIST ABOVE": [640, 1260], "THRUST IN": [640, 1260], "AIR PRESSURE": [70, 360], "AIRWAY|CLEAR": [640, 430], "BREATHING": [640, 1240],
  };
  const key = l.lines[0] === "AIRWAY" ? `AIRWAY|${l.lines[1]}` : l.lines[0];
  return { ...l, box: box[key] ?? l.box };
});

// ---------- scene ----------
type Scene3D = { root: THREE.Group; update: (t: number) => void };
const buildScene = (T: Tex, M: Mats, pixel: boolean): Scene3D => {
  const root = new THREE.Group();
  const rng = rnd(42);
  const mtx = new THREE.Matrix4();

  // ---- room, lamp, volumetric cone, lights (shared kit) ----
  const room = buildRoom(root, T, M, pixel, rng);

  // ---- monitor (emissive screen drawn on a canvas each frame) ----
  const mon = new THREE.Group(); mon.position.copy(v3(64, 160, -3.0)); mon.rotation.y = 0.32; mon.scale.setScalar(0.82); root.add(mon);
  const monBody = new THREE.Mesh(new RoundedBoxGeometry(3.6, 2.5, 0.4, 3, 0.12), new THREE.MeshPhysicalMaterial({ color: "#c3cfcf", roughness: 0.45, clearcoat: 0.6 }));
  mon.add(monBody);
  const scrC = document.createElement("canvas"); scrC.width = 512; scrC.height = 320;
  const scrT = new THREE.CanvasTexture(scrC); scrT.colorSpace = THREE.SRGBColorSpace;
  const scrMat = new THREE.MeshBasicMaterial({ map: scrT, toneMapped: false, color: new THREE.Color(1.35, 1.35, 1.35) });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.0), scrMat); scr.position.z = 0.205; mon.add(scr);
  const alarm = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), M.glow("#ff3d3d", 5)); alarm.position.set(1.5, 1.38, 0); mon.add(alarm);
  const alarmMat = alarm.material as THREE.MeshBasicMaterial;
  const monArm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.8, 10), M.metal); monArm.position.set(0, 0, -2.4); monArm.rotation.x = Math.PI / 2; mon.add(monArm);
  const monLight = new THREE.PointLight("#3be27c", 6, 9, 2); monLight.position.set(0, 0, 1.2); mon.add(monLight);
  const drawScreen = (t: number) => {
    const g = scrC.getContext("2d")!;
    const spo2 = Math.round(spo2At(t)), ok = spo2 >= 95, colr = ok ? "#3be27c" : "#ff3d3d";
    g.fillStyle = "#020807"; g.fillRect(0, 0, 512, 320);
    g.fillStyle = "#0a2420"; for (let x = 0; x < 512; x += 24) g.fillRect(x, 0, 2, 320); for (let y = 0; y < 320; y += 24) g.fillRect(0, y, 512, 2);
    g.strokeStyle = colr; g.lineWidth = 5; g.lineJoin = "round"; g.beginPath();
    for (let x = 0; x <= 300; x += 2) { const y = 200 - ecgVal(t - 2.4 + (x / 300) * 2.4) * 120; if (x) g.lineTo(x + 10, y); else g.moveTo(x + 10, y); }
    g.stroke();
    g.fillStyle = "#86aab6"; g.font = `28px ${SILK}`; g.fillText("SPO2", 330, 60);
    g.fillStyle = colr; g.font = `110px ${SILK}`; g.fillText(String(spo2), 318, 170);
    g.font = `40px ${SILK}`; g.fillText("%", 470, 170);
    g.fillStyle = "#c9d1cf"; g.font = `36px ${SILK}`; g.fillText(`HR ${Math.round(bpmAt(t))}`, 330, 240);
    if (!ok && Math.floor(t * 3) % 2 === 0) { g.fillStyle = "#ff3d3d"; g.font = `30px ${SILK}`; g.fillText("LOW O2", 330, 296); }
    scrT.needsUpdate = true;
    return ok;
  };

  // ---- patient (shared body) ----
  const pt = buildPatient(root, T, M, rng);
  const { upper, U, lungPiv, setDia, heartPiv, epiPiv, lid, iris, brow, eyeP, surf } = pt;

  // food (meatball)
  const baksoM = new THREE.MeshPhysicalMaterial({ color: "#8a5530", roughness: 0.75, normalMap: T.bump, normalScale: new THREE.Vector2(1.4, 1.4), clearcoat: 0.25, sheen: 0.4, sheenColor: new THREE.Color("#d8a070") });
  const bakso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 3), baksoM); bakso.castShadow = true; U.add(bakso);

  // airflow particles + pressure arrows (instanced, emissive)
  const AIRN = 44;
  const arrowG = new THREE.ConeGeometry(0.045, 0.13, 8); arrowG.rotateZ(-Math.PI / 2); // point along +x
  const airM = new THREE.MeshBasicMaterial({ toneMapped: false });
  const airI = new THREE.InstancedMesh(arrowG, airM, AIRN); airI.frustumCulled = false; U.add(airI);
  const PRN = 12;
  const prI = new THREE.InstancedMesh(arrowG, new THREE.MeshBasicMaterial({ toneMapped: false }), PRN); prI.frustumCulled = false; U.add(prI);
  const TEAL = new THREE.Color("#47e6d0").multiplyScalar(2.3), RED = new THREE.Color("#ff3d3d").multiplyScalar(3.4), YEL = new THREE.Color("#ffd43c").multiplyScalar(3), WHITE = new THREE.Color(3.2, 3.2, 3.2);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const setArrow = (im: THREE.InstancedMesh, i: number, p: P, ang: number, zz: number, s: number, c: THREE.Color) => {
    mtx.compose(v3(p[0], p[1], zz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -ang), new THREE.Vector3(s, s, s));
    im.setMatrixAt(i, mtx); im.setColorAt(i, c);
  };

  // patient's near arm for the choking sign (jointed, fades in)
  const pSkin = M.skin(); pSkin.transparent = true;
  const pArm = { up: limb(0.2, 0.17, pSkin), fo: limb(0.17, 0.13, pSkin), el: joint(0.18, pSkin), hand: makeHand(pSkin) };
  U.add(pArm.up, pArm.fo, pArm.el, pArm.hand.g);

  // rescuer: scrub sleeve upper arm, forearm, articulated hands (palm heel / fist)
  const rSkin = M.skin("#9c5f40"), scrub = M.fabric("#18756c");
  const mkArm = () => ({ up: limb(0.27, 0.24, scrub), fo: limb(0.2, 0.15, rSkin), el: joint(0.21, rSkin), cuff: limb(0.28, 0.28, scrub), hand: makeHand(rSkin) });
  const rA = mkArm(), rB = mkArm();
  [rA, rB].forEach((a) => root.add(a.up, a.fo, a.el, a.cuff, a.hand.g));
  const cupHand = makeHand(rSkin); root.add(cupHand.g);
  const poseArm = (arm: ReturnType<typeof mkArm>, S: THREE.Vector3, Hh: THREE.Vector3, pole: THREE.Vector3, handQ: THREE.Quaternion, curl: number, vis: boolean) => {
    [arm.up, arm.fo, arm.el, arm.cuff, arm.hand.g].forEach((o) => (o.visible = vis));
    if (!vis) return;
    const { E, Hc } = ik(S, Hh, 2.05, 1.95, pole);
    segTo(arm.up, S, E); segTo(arm.fo, E, Hc); arm.el.position.copy(E);
    segTo(arm.cuff, E.clone().lerp(S, 0.18), E.clone().lerp(S, 0.05));
    arm.hand.g.position.copy(Hc); arm.hand.g.quaternion.copy(handQ); arm.hand.setCurl(curl);
  };

  const update = (t: number) => {
    const lean = leanAt(t);
    upper.rotation.z = -lean;
    root.updateMatrixWorld(true);
    // planes that must follow the leaning head
    pt.followHead();

    // breathing: lungs from the apex, diaphragm dome
    const b = breathAt(t), tp = thrustP(t);
    lungPiv.scale.set(1 + 0.035 * (b - 0.5) - 0.03 * tp, 1 + 0.11 * (b - 0.5) - 0.12 * tp, 1 + 0.06 * (b - 0.5));
    setDia(diaOffset(t));
    const beat = BEATS.reduce((m, x) => (t >= x && t - x < 0.25 ? 1 - (t - x) / 0.25 : m), 0);
    heartPiv.scale.setScalar(1 + 0.06 * beat);
    epiPiv.rotation.z = epiglottisAt(t) * 1.25;

    // food
    const bk = baksoAt(t);
    bakso.visible = bk.vis > 0.02;
    bakso.position.copy(v3(bk.p[0], bk.p[1], 0.02)); bakso.rotation.set(bk.spin, bk.spin * 0.7, 0);
    bakso.scale.setScalar(Math.max(0.01, bk.vis));

    // red blood cells along the vessels (speed follows the heart rate, with a pulse on each beat)
    pt.setRBC(t, t * bpmAt(t) / 600 + beat * 0.01);

    // airflow
    let k = 0;
    const flowOn = t < LODGE ? 1 : t > 32.4 ? seg(t, 32.4, 33.0) : 0;
    if (flowOn > 0) {
      const sp = t > 32.4 ? 52 : 30;
      for (let i = 0; i < 28; i++, k++) { const d = (t * sp + i * (AIR_LEN / 28)) % AIR_LEN; const { p, a } = airAt(d); setArrow(airI, k, p, a, 0.12, flowOn, TEAL); }
    }
    if (t >= LODGE && t < EXPEL) {
      const settle = seg(t, LODGE, LODGE + 0.6), blink = Math.floor(t * 4) % 2 === 0 ? RED : YEL;
      for (let i = 1; i <= 5; i++, k++) { const { p, a } = airAt(BLOCK_D - 8 - i * 6 * settle - (1 - settle) * 20); setArrow(airI, k, p, a, 0.12, 1.1, i === 1 ? blink : TEAL.clone().multiplyScalar(0.55)); }
    }
    if (t >= EXPEL && t < 32.6) { // burst back out of the airway and the mouth with the food
      const u = seg(t, EXPEL, 32.6);
      for (let i = 0; i < 14; i++, k++) {
        const d = BLOCK_D + 30 - (u * 1.6 + i * 0.05) * (BLOCK_D + 30);
        if (d < 0) { const q = -d / 30; const p: P = [AIR[0][0] + q * 60 + i * 2, AIR[0][1] + 8 - q * (10 + i)]; setArrow(airI, k, p, -0.3, 0.12, 1.2 * (1 - q * 0.5), TEAL); }
        else { const { p, a } = airAt(d); setArrow(airI, k, p, a + Math.PI, 0.12, 1.2, TEAL); }
      }
    }
    for (; k < AIRN; k++) airI.setMatrixAt(k, hidden);
    airI.instanceMatrix.needsUpdate = true; if (airI.instanceColor) airI.instanceColor.needsUpdate = true;
    let q = 0;
    if (t > 26.5 && t < EXPEL + 0.5 && tp > 0.05) {
      const s = Math.min(1, tp * 1.6) * 1.3;
      for (let i = 0; i < 5; i++, q++) { const { p, a } = airAt(BLOCK_D + 10 + i * 9 + (1 - tp) * 6); setArrow(prI, q, p, a + Math.PI, 0.16, s, WHITE); }
      for (const [x, y] of [[190, 232], [160, 250], [200, 214], [170, 270], [185, 262]] as P[]) { const dx = 177 - x, dy = 205 - y; setArrow(prI, q++, [x + dx * 0.2 * tp, y + dy * 0.2 * tp], Math.atan2(dy, dx), 0.05, s, WHITE); }
    }
    for (; q < PRN; q++) prI.setMatrixAt(q, hidden);
    prI.instanceMatrix.needsUpdate = true; if (prI.instanceColor) prI.instanceColor.needsUpdate = true;

    // eye: worried while choking, closed in relief
    const worry = seg(t, LODGE, LODGE + 0.5) * (1 - seg(t, 32.2, 33.0));
    const closed = t > 33 && t < 35.5 ? 1 : 0;
    lid.rotation.set(0, 0, -0.62 + (1 - worry) * 0.35 + closed * 1.3);
    iris.position.copy(eyeP).add(new THREE.Vector3(0.06, 0, 0.055));
    brow.position.copy(surf(71 - worry * 2, -0.6, 0.01)); brow.rotation.z = Math.PI / 2 + worry * 0.3;

    // patient's hands to the throat
    const h = handsAt(t);
    const pv = h > 0.02;
    [pArm.up, pArm.fo, pArm.el, pArm.hand.g].forEach((o) => (o.visible = pv));
    if (pv) {
      pSkin.opacity = Math.min(1, h * 1.6);
      const S = v3(164, 206, 1.45), Hh = v3(lerp(214, 194, h), lerp(330, 170, h), lerp(1.4, 0.62, h));
      const { E, Hc } = ik(S, Hh, 2.1, 2.0, new THREE.Vector3(0.6, -1, 0.3));
      segTo(pArm.up, S, E); segTo(pArm.fo, E, Hc); pArm.el.position.copy(E);
      pArm.hand.g.position.copy(Hc).add(new THREE.Vector3(0.05, 0.12, 0));
      pArm.hand.g.quaternion.copy(qLook(new THREE.Vector3(-0.3, 0, -1), new THREE.Vector3(0.3, 1, 0)));
      pArm.hand.setCurl(0.55);
    }

    // rescuer
    const bh = backHand(t);
    const bvis = bh.vis > 0.02;
    const bH = v3(bh.p[0] + 3, bh.p[1] - 2, 0.42);
    poseArm(rA, v3(bh.p[0] - 78, bh.p[1] + 70, 1.7), bH, new THREE.Vector3(0, -1, 0.4), qLook(new THREE.Vector3(0.2, 0, 1), new THREE.Vector3(-0.15, 1, 0)), 0.05, bvis);
    const f = fistAt(t);
    const fvis = f.vis > 0.02;
    const fH = v3(f.p[0] - 2, f.p[1] + 1, 0.5);
    poseArm(rB, v3(f.p[0] - 105, f.p[1] - 55, 2.3), fH, new THREE.Vector3(-0.3, -1, 0.6), qLook(new THREE.Vector3(-1, 0.1, 0.2), new THREE.Vector3(0, 1, 0)), 1, fvis);
    cupHand.g.visible = fvis;
    if (fvis) { cupHand.g.position.copy(fH).add(new THREE.Vector3(-0.05, 0.08, 0.2)); cupHand.g.quaternion.copy(qLook(new THREE.Vector3(-0.6, -0.2, -1), new THREE.Vector3(1, 0.4, 0))); cupHand.setCurl(0.7); }

    // monitor + alarm glow
    const ok = drawScreen(t);
    const blinkOn = !ok && Math.floor(t * 3) % 2 === 0;
    alarmMat.color.set(ok ? "#3be27c" : "#ff3d3d").multiplyScalar(ok ? 3 : blinkOn ? 6 : 0.6);
    monLight.color.set(ok ? "#3be27c" : "#ff3d3d"); monLight.intensity = ok ? 5 : blinkOn ? 26 : 8;
    mon.visible = t > 9.6;

    // volumetric cone + dust
    room.update(t);
  };
  return { root, update };
};


const Stage: React.FC<{ t: number; pixel: boolean }> = ({ t, pixel }) => {
  const { gl, scene, camera, size } = useThree();
  const tRef = useRef(t);
  tRef.current = t;
  const s3d = useMemo(() => {
    setupRenderer(gl, scene);
    const T = makeTextures();
    const M = makeMaterials(T);
    const s = buildScene(T, M, pixel);
    scene.add(s.root);
    return s;
  }, [gl, scene, pixel]);
  const composer = useMemo(() => makeComposer(gl, scene, camera, size.width, size.height, pixel), [gl, scene, camera, size.width, size.height, pixel]);
  useFrame(() => {
    const tt = tRef.current;
    const cam = camera as THREE.PerspectiveCamera;
    const cs = camState(tt);
    cam.fov = FOV; cam.aspect = W / H; cam.near = 0.1; cam.far = 200;
    cam.position.copy(cs.pos); cam.lookAt(cs.target); cam.updateProjectionMatrix();
    s3d.update(tt);
    composer.grade.uniforms.uTime.value = tt;
    composer.c.render();
  }, 1);
  return null;
};

export const AnatomiPixel3D: React.FC<Anatomi3DProps> = ({ audio, pixel }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  // label anchors: the 2D anchor functions already include the lean
  const proj = proj2D(t);
  return (
    <AbsoluteFill style={{ backgroundColor: "#071415", imageRendering: pixel ? "pixelated" : "auto" }}>
      <ThreeCanvas width={W} height={H} dpr={pixel ? 0.25 : 1} gl={{ antialias: !pixel, preserveDrawingBuffer: true }} camera={{ fov: FOV, near: 0.1, far: 200 }} style={{ imageRendering: pixel ? "pixelated" : "auto" }}>
        <Stage t={t} pixel={pixel} />
      </ThreeCanvas>
      <div style={{ imageRendering: "auto", position: "absolute", inset: 0 }}>
        <LabelLayer t={t} proj={proj} labels={LABELS3D} />
        <Hook t={t} />
        <EndCard t={t} />
        <div style={{ position: "absolute", right: 36, bottom: 44, fontFamily: SILK, fontSize: 30, color: "rgba(255,255,255,0.55)", textShadow: "3px 3px 0 rgba(0,0,0,0.5)" }}>@glitchplay</div>
      </div>
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};
