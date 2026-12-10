// Glitchplay Horor: Rocketbox animation FBX → compact JSON clips for Horor3D.tsx, plus timing metadata.
// Run by tools/horor_assets.py (cwd tools/remotion). Reads ~/.glitchplay/assets/rocketbox, writes public/_render/horor/anims.
// - only tracks for bones the avatars actually have; scale tracks dropped; root (Bip01) horizontal drift removed from
//   the "xy" locomotion clips so they loop in place (the speed is stored, the scene moves the body itself)
// - footfalls (heel strikes) and knock hits are measured on a real avatar skeleton, so the pipeline can put the
//   recorded footsteps / knocks exactly on the frames where a foot or a fist lands
import fs from "fs";
import path from "path";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";

const HOME = process.env.HOME;
const SRC = path.join(HOME, ".glitchplay/assets/rocketbox");
const OUT = path.resolve("public/_render/horor/anims");
fs.mkdirSync(OUT, { recursive: true });

const dummy = { path: "", setPath() { return this; }, load() { return new THREE.Texture(); } };
const mgr = new THREE.LoadingManager();
mgr.addHandler(/.*/, dummy);
const loader = new FBXLoader(mgr);
const parse = (f) => {
  const b = fs.readFileSync(f);
  return loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "");
};

const avatars = { m: parse(path.join(SRC, "Male_Adult_10/Male_Adult_10.fbx")), f: parse(path.join(SRC, "Female_Adult_08/Female_Adult_08.fbx")) };
const boneSet = new Set();
for (const a of Object.values(avatars)) a.traverse((c) => c.isBone && boneSet.add(c.name));

const r4 = (x) => Math.round(x * 10000) / 10000;
const meta = {};
for (const file of fs.readdirSync(path.join(SRC, "anims")).filter((f) => f.endsWith(".fbx")).sort()) {
  const name = file.replace(/\.fbx$/, "");
  const o = parse(path.join(SRC, "anims", file));
  const clip = o.animations[0];
  const loco = /walk|run/.test(name);
  let speed = 0;
  const tracks = [];
  for (const tr of clip.tracks) {
    const [bone, prop] = tr.name.split(".");
    if (!boneSet.has(bone) || prop === "scale") continue;
    if (prop === "position" && bone !== "Bip01") continue; // biped: only the root translates
    const v = Array.from(tr.values);
    const t = Array.from(tr.times);
    if (prop === "position" && loco) {
      const n = t.length - 1;
      const dx = v[n * 3] - v[0], dz = v[n * 3 + 2] - v[2];
      speed = Math.hypot(dx, dz) / (t[n] - t[0]) / 100;
      const x0 = v[0], z0 = v[2];
      for (let i = 0; i <= n; i++) {
        const k = (t[i] - t[0]) / (t[n] - t[0]);
        v[i * 3] -= x0 + dx * k; // now sways around 0 instead of travelling
        v[i * 3 + 2] -= z0 + dz * k;
      }
    }
    tracks.push({ b: bone, p: prop === "position" ? "p" : "q", t: t.map(r4), v: v.map(r4) });
  }
  const out = { name, duration: r4(clip.duration), speed: r4(speed), tracks };
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(out));

  // measure on a skeleton: feet heights and right-hand reach
  const av = avatars[name[0] === "f" ? "f" : "m"];
  const three = new THREE.AnimationClip(name, clip.duration, tracks.map((x) =>
    x.p === "q" ? new THREE.QuaternionKeyframeTrack(`${x.b}.quaternion`, x.t, x.v) : new THREE.VectorKeyframeTrack(`${x.b}.position`, x.t, x.v)));
  const mixer = new THREE.AnimationMixer(av);
  const act = mixer.clipAction(three);
  act.play();
  const get = (n) => av.getObjectByName(n);
  const L = get("Bip01_L_Foot"), R = get("Bip01_R_Foot"), H = get("Bip01_R_Hand"), P = get("Bip01_Pelvis");
  const samples = [];
  const dt = 1 / 120;
  const w = new THREE.Vector3();
  for (let tt = 0; tt <= clip.duration + 1e-6; tt += dt) {
    mixer.setTime(tt);
    av.updateMatrixWorld(true);
    const s = { t: tt };
    L.getWorldPosition(w); s.l = w.y;
    R.getWorldPosition(w); s.r = w.y;
    H.getWorldPosition(w); s.hz = w.z; s.hy = w.y; s.hx = w.x;
    P.getWorldPosition(w); s.pz = w.z;
    samples.push(s);
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(av);
  const m = { duration: out.duration, speed: out.speed };
  if (loco) {
    // heel strike: once per foot per cycle, when the foot drops back to within 12% of its lowest height
    const steps = [];
    for (const k of ["l", "r"]) {
      const ys = samples.map((s) => s[k]);
      const lo = Math.min(...ys), hi = Math.max(...ys);
      const n = ys.length;
      for (let i = 0; i < n; i++) {
        const prev = ys[(i - 1 + n) % n];
        if (ys[i] < lo + (hi - lo) * 0.12 && prev >= lo + (hi - lo) * 0.12) steps.push({ t: r4(samples[i].t), foot: k });
      }
    }
    m.steps = steps.sort((a, b) => a.t - b.t);
  }
  if (/knock/.test(name)) {
    // the fist hits the door at the hand's furthest forward point (local maxima of the hand's z, i.e. +z = facing)
    const zs = samples.map((s) => s.hz);
    const lo = Math.min(...zs), hi = Math.max(...zs);
    const hits = [];
    for (let i = 1; i < zs.length - 1; i++) if (zs[i] >= zs[i - 1] && zs[i] > zs[i + 1] && zs[i] > lo + (hi - lo) * 0.7) hits.push(r4(samples[i].t));
    m.hits = hits;
    m.handMax = r4(hi);
  }
  const pz = samples.map((s) => s.pz);
  m.pelvisZ = [r4(Math.min(...pz)), r4(Math.max(...pz))];
  meta[name] = m;
  console.log(name, JSON.stringify(m).slice(0, 300));
}
fs.writeFileSync(path.join(OUT, "meta.json"), JSON.stringify(meta, null, 1));
