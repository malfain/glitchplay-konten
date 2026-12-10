import { createPortal } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { cancelRender, continueRender, delayRender, staticFile } from "remotion";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

// Real assets for Horor3D (prepared by tools/horor_assets.py into public/_render/horor, gitignored):
// Microsoft Rocketbox avatars (MIT) driven by Rocketbox mocap clips, Poly Haven props/textures (CC0).
// Everything is loaded once per browser tab (module cache) behind one delayRender; animation time is always set
// from the frame (AnimationMixer at an explicit time), never from the wall clock.
const B = "_render/horor/";
type V3 = [number, number, number];

export const ROLES = {
  bayu: { fbx: "m024", body: "bayu_body", head: "m024_head", hair: "m024_hair", hairA: "m024_hair_a" },
  narator: { fbx: "m024", body: "narator_body", head: "m024_head", hair: "m024_hair", hairA: "m024_hair_a" },
  sari: { fbx: "f202", body: "sari_body", head: "sari_head", hair: "f202_hair", hairA: "f202_hair_a" },
  ibu: { fbx: "f011", body: "ibu_body", head: "ibu_head", hair: "f011_hair", hairA: "f011_hair_a" },
  hantu: { fbx: "f008", body: "hantu_body", head: "hantu_head", hair: "hantu_hair", hairA: "f008_hair_a" },
  ibumuda: { fbx: "f008", body: "ibu_muda_body", head: "ibu_muda_head", hair: "f008_hair", hairA: "f008_hair_a" },
  // Berkas Kasus: Pak Rusdi (61, the pendopo's guard: grey hair, older face) and the culprit
  rusdi: { fbx: "m004", body: "rusdi_body", head: "rusdi_head", hair: "rusdi_hair", hairA: "rusdi_hair_a" },
  pelaku: { fbx: "m024", body: "pelaku_body", head: "m024_head", hair: "m024_hair", hairA: "m024_hair_a" },
} as const;
export type Role = keyof typeof ROLES;

export const CLIPS = [
  "f_crouch_idle", "f_idle_look_around_01", "f_idle_nervous_03", "f_idle_neutral_01", "f_knock_door", "f_sit_chair_breathe_01",
  "f_sit_chair_idle_look_around", "f_sit_table_idle_neutral_01", "f_walk_slow_01", "m_idle_look_around_01", "m_idle_nervous_03",
  "m_idle_neutral_01", "m_knock_door", "m_listen_door", "m_run_fast_01", "m_run_neutral", "m_sit_chair_breathe_01",
  "m_sit_chair_idle_look_around", "m_walk_slow_01",
] as const;
export type Clip = (typeof CLIPS)[number];

export const PROPS = ["old_bed_frame", "vintage_day_bed", "throw_pillows_01", "mounted_fluorescent_lights", "ceiling_fan", "plastic_monobloc_chair_01", "painted_wooden_nightstand"] as const;
export type PropId = (typeof PROPS)[number];

type ClipMeta = { duration: number; speed: number; steps?: { t: number; foot: string }[]; hits?: number[] };
const store = {
  done: false,
  fbx: new Map<string, THREE.Group>(),
  tex: new Map<string, THREE.Texture>(),
  clips: new Map<string, THREE.AnimationClip>(),
  meta: {} as Record<string, ClipMeta>,
  props: new Map<string, THREE.Group>(),
};
export const clipMeta = (c: Clip) => store.meta[c];
export const texture = (name: string) => store.tex.get(name) as THREE.Texture;

let ready: Promise<void> | null = null;
const loadAll = () =>
  (ready ??= (async () => {
    const tl = new THREE.TextureLoader();
    const texNames = new Set<string>(["plastered_wall_04_diff_1k", "plastered_wall_04_rough_1k", "dark_wood_diff_1k", "dark_wood_rough_1k"]);
    for (const r of Object.values(ROLES)) [r.body, r.head, r.hair, r.hairA].forEach((n) => texNames.add(n));
    const texJobs = [...texNames].map(async (n) => {
      const t = await tl.loadAsync(staticFile(`${B}tex/${n}.jpg`));
      t.colorSpace = /_a$|_rough_/.test(n) ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.anisotropy = 4;
      store.tex.set(n, t);
    });
    const mgr = new THREE.LoadingManager();
    const dummy = { path: "", setPath() { return this; }, load: () => new THREE.Texture() };
    mgr.addHandler(/.*/, dummy as unknown as THREE.Loader);
    const fl = new FBXLoader(mgr);
    const fbxJobs = [...new Set(Object.values(ROLES).map((r) => r.fbx))].map(async (n) => {
      const buf = await (await fetch(staticFile(`${B}${n}.fbx`))).arrayBuffer();
      const g = fl.parse(buf, "");
      g.animations = [];
      store.fbx.set(n, g);
    });
    const clipJobs = CLIPS.map(async (c) => {
      const j = await (await fetch(staticFile(`${B}anims/${c}.json`))).json();
      const tracks = (j.tracks as { b: string; p: string; t: number[]; v: number[] }[]).map((x) =>
        x.p === "q" ? new THREE.QuaternionKeyframeTrack(`${x.b}.quaternion`, x.t, x.v) : new THREE.VectorKeyframeTrack(`${x.b}.position`, x.t, x.v));
      store.clips.set(c, new THREE.AnimationClip(c, j.duration, tracks));
    });
    const metaJob = (async () => { store.meta = await (await fetch(staticFile(`${B}anims/meta.json`))).json(); })();
    const gl = new GLTFLoader();
    const propJobs = PROPS.map(async (p) => {
      const g = await gl.loadAsync(staticFile(`${B}ph/${p}/${p}.gltf`));
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          const mat = m.material as THREE.MeshStandardMaterial;
          mat.normalMap = null; // the normal map was swapped for the colour map in horor_assets.py
          mat.needsUpdate = true;
        }
      });
      store.props.set(p, g.scene);
    });
    await Promise.all([...texJobs, ...fbxJobs, ...clipJobs, metaJob, ...propJobs]);
    store.done = true;
  })());

// one delayRender for everything; the scene renders only once all assets are in
export const useHororAssets = () => {
  const [ok, setOk] = useState(store.done);
  const [handle] = useState(() => (store.done ? null : delayRender("horor assets", { timeoutInMilliseconds: 180000 })));
  useEffect(() => {
    if (store.done) {
      if (handle !== null) continueRender(handle);
      return;
    }
    loadAll()
      .then(() => {
        setOk(true);
        if (handle !== null) continueRender(handle);
      })
      .catch((e) => cancelRender(e));
  }, [handle]);
  return ok;
};

// ---------------------------------------------------------------- materials
const matCache = new Map<string, THREE.Material[]>();
type Look = { tint?: string; emissive?: string; ei?: number; rough?: number; silhouette?: boolean };
const roleMats = (role: Role, look: Look) => {
  const key = `${role}|${JSON.stringify(look)}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  const r = ROLES[role];
  const mk = (map: string, rough: number) =>
    look.silhouette
      ? new THREE.MeshBasicMaterial({ color: "#000" })
      : new THREE.MeshStandardMaterial({ map: texture(map), roughness: look.rough ?? rough, metalness: 0, color: look.tint ?? "#ffffff", emissive: look.emissive ?? "#000", emissiveIntensity: look.ei ?? 0 });
  const body = mk(r.body, 0.88);
  const head = mk(r.head, 0.62);
  const hair = look.silhouette
    ? new THREE.MeshBasicMaterial({ color: "#000", alphaMap: texture(r.hairA), alphaTest: 0.45, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ map: texture(r.hair), alphaMap: texture(r.hairA), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, color: look.tint ?? "#ffffff" });
  const out = [body, head, hair];
  matCache.set(key, out);
  return out;
};

// ---------------------------------------------------------------- avatar instances
type Inst = { root: THREE.Group; mixer: THREE.AnimationMixer; bones: Map<string, THREE.Bone>; rest: Map<string, THREE.Quaternion> };
const makeInst = (role: Role, look: Look, shadow: boolean): Inst => {
  const tpl = store.fbx.get(ROLES[role].fbx) as THREE.Group;
  const root = cloneSkinned(tpl) as THREE.Group;
  const [body, head, hair] = roleMats(role, look);
  const bones = new Map<string, THREE.Bone>();
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    if (!/hipoly/i.test(m.name)) {
      m.visible = false; // only the high-detail LOD
      return;
    }
    const src = Array.isArray(m.material) ? m.material : [m.material];
    m.material = src.map((x) => (/opacity/i.test(x.name) ? hair : /head/i.test(x.name) ? head : body));
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
  });
  const rest = new Map<string, THREE.Quaternion>();
  bones.forEach((b, n) => rest.set(n, b.quaternion.clone()));
  return { root, mixer: new THREE.AnimationMixer(root), bones, rest };
};

// pose helpers on top of the clip: everything in true scene coordinates (the avatar's own group transform included)
export type PoseApi = {
  bone: (name: string) => THREE.Bone | undefined;
  // rotate `name` so that the direction from it to `child` points along `dir` (scene space), blended by w
  aim: (name: string, child: string, dir: V3, w?: number) => void;
  // extra local euler rotation on a bone
  twist: (name: string, x: number, y?: number, z?: number) => void;
  // world position of a bone (scene space)
  at: (name: string) => THREE.Vector3;
};
export type Pose = (api: PoseApi, t: number) => void;

const outerMatrix = (position: V3 | undefined, rotation: V3 | undefined) =>
  new THREE.Matrix4().compose(new THREE.Vector3(...(position ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rotation ?? [0, 0, 0]))), new THREE.Vector3(0.01, 0.01, 0.01));

const poseApi = (inst: Inst, outer: THREE.Matrix4): PoseApi => {
  const rootInv = () => new THREE.Matrix4().copy(inst.root.matrixWorld).invert();
  const W = (o: THREE.Object3D) => new THREE.Matrix4().copy(outer).multiply(inst.root.matrix).multiply(rootInv()).multiply(o.matrixWorld);
  const wq = (o: THREE.Object3D) => { const q = new THREE.Quaternion(); W(o).decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
  const wp = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(W(o));
  return {
    bone: (n) => inst.bones.get(n),
    twist: (n, x, y = 0, z = 0) => {
      const b = inst.bones.get(n);
      if (!b) return;
      b.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
      b.updateMatrixWorld(true);
    },
    aim: (n, c, dir, w = 1) => {
      const b = inst.bones.get(n), ch = inst.bones.get(c);
      if (!b || !ch || !b.parent || w <= 0) return;
      const cur = wp(ch).sub(wp(b)).normalize();
      const want = new THREE.Vector3(...dir).normalize();
      const delta = new THREE.Quaternion().setFromUnitVectors(cur, want);
      const full = new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(), delta, Math.min(1, w));
      const newW = full.multiply(wq(b));
      b.quaternion.copy(wq(b.parent).invert().multiply(newW));
      b.updateMatrixWorld(true);
    },
    at: (n) => { const b = inst.bones.get(n); return b ? wp(b) : new THREE.Vector3(); },
  };
};

export const Avatar: React.FC<{
  role: Role; clip: Clip; time: number; loop?: boolean; clip2?: Clip; time2?: number; mix?: number;
  position?: V3; rotation?: V3; look?: Look; shadow?: boolean; pose?: Pose; children?: React.ReactNode; attach?: string; visible?: boolean;
}> = ({ role, clip, time, loop = true, clip2, time2, mix = 0, position, rotation, look = {}, shadow = true, pose, children, attach, visible = true }) => {
  const lookKey = JSON.stringify(look);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const inst = useMemo(() => makeInst(role, look, shadow), [role, lookKey, shadow]);
  const set = (c: Clip, tm: number, w: number) => {
    const ac = store.clips.get(c) as THREE.AnimationClip;
    const a = inst.mixer.clipAction(ac);
    a.enabled = true;
    a.setEffectiveWeight(w);
    a.play();
    const d = ac.duration;
    a.time = loop ? ((tm % d) + d) % d : Math.min(Math.max(tm, 0), d - 1e-3);
  };
  inst.mixer.stopAllAction();
  set(clip, time, clip2 ? 1 - mix : 1);
  if (clip2 && clip2 !== clip) set(clip2, time2 ?? time, mix);
  inst.mixer.update(0);
  inst.root.updateMatrixWorld(true);
  if (pose) pose(poseApi(inst, outerMatrix(position, rotation)), time);
  const holder = attach ? inst.bones.get(attach) : undefined;
  return (
    <group position={position} rotation={rotation} visible={visible}>
      <group scale={0.01}>
        <primitive object={inst.root} />
      </group>
      {holder && children ? <BoneAttach bone={holder}>{children}</BoneAttach> : null}
    </group>
  );
};

// children follow a bone (e.g. a broom or a cup in a hand): rendered inside the bone itself, in metres
const BoneAttach: React.FC<{ bone: THREE.Bone; children: React.ReactNode }> = ({ bone, children }) => createPortal(<group scale={100}>{children}</group>, bone);

// ---------------------------------------------------------------- props
export const Prop: React.FC<{ id: PropId; position?: V3; rotation?: V3; scale?: number | V3; node?: string; tint?: string; shadow?: boolean; glow?: number; glowColor?: string }> = ({
  id, position, rotation, scale = 1, node, tint, shadow = true, glow, glowColor,
}) => {
  const obj = useMemo(() => {
    const src = store.props.get(id) as THREE.Group;
    const pick = node ? (src.getObjectByName(node) as THREE.Object3D) : src;
    const o = pick.clone(true);
    if (node) o.position.set(0, 0, 0);
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = shadow;
        m.receiveShadow = true;
        if (tint || glow !== undefined) {
          const mt = (m.material as THREE.MeshStandardMaterial).clone();
          if (tint) mt.color = new THREE.Color(tint);
          m.material = mt;
        }
      }
    });
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, node, tint, shadow, glow !== undefined]);
  if (glow !== undefined) {
    obj.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.isMesh) {
        const mt = m.material as THREE.MeshStandardMaterial;
        mt.emissive = new THREE.Color(glowColor ?? "#ffffff");
        mt.emissiveIntensity = glow;
        if (!mt.emissiveMap) mt.emissiveIntensity = glow * 0.15;
      }
    });
  }
  return <primitive object={obj} position={position} rotation={rotation} scale={scale} />;
};

// tiled Poly Haven surface materials (plaster walls, dark wood), cached per tint/repeat
const surfCache = new Map<string, THREE.MeshStandardMaterial>();
export const surface = (kind: "plaster" | "wood", tint: string, rx = 1, ry = 1, rot = 0, gain = 1) => {
  const key = `${kind}${tint}${rx}${ry}${rot}${gain}`;
  const hit = surfCache.get(key);
  if (hit) return hit;
  const base = kind === "plaster" ? "plastered_wall_04" : "dark_wood";
  const map = texture(`${base}_diff_1k`).clone();
  const rough = texture(`${base}_rough_1k`).clone();
  for (const t of [map, rough]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.rotation = rot;
    t.needsUpdate = true;
  }
  const m = new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, color: new THREE.Color(tint).multiplyScalar(gain) });
  surfCache.set(key, m);
  return m;
};
