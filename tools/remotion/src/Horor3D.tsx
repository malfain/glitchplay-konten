import { Audio } from "@remotion/media";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadCreepster } from "@remotion/google-fonts/Creepster";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useEffect, useMemo } from "react";
import { AbsoluteFill, Img, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { z } from "zod";
import { Avatar, clipMeta, Prop, surface, useHororAssets, type PoseApi } from "./HororAssets";
import { clamp, ease, mix } from "./OceanStory";

// Glitchplay Horor (user, 9 Des 2026): a 3D horror story from data/horor/<slug>.json, rendered by tools/horor_3d.py.
// v2 (user: "buat seperti real"): real people and props instead of boxes. Microsoft Rocketbox avatars (MIT) play real
// mocap clips, set from the frame; Poly Haven beds/fan/chair/nightstand/fluorescent lights and plaster/wood textures
// (CC0); soft shadows, fog, warm practical lights against cold moonlight. Faces are never framed close (Rocketbox faces
// read as "game" up close): people are seen at medium distance, from behind, or backlit. Every scene still starts on its
// narration line's first word; key words (Whisper timings) and the pipeline's beats (knocks, footfalls, cradle swings)
// drive what happens, so picture and the recorded sound effects line up exactly.
const { fontFamily: CREEP } = loadCreepster("normal", { weights: ["400"], subsets: ["latin"] });
const { fontFamily: INTER } = loadInter("normal", { weights: ["500", "800", "900"], subsets: ["latin"] });
const { fontFamily: ANTON } = loadAnton("normal", { weights: ["400"], subsets: ["latin"] });

const word = z.object({ w: z.string(), s: z.number(), e: z.number() });
const span = z.object({ t0: z.number(), t1: z.number() });
export const horor3DSchema = z.object({
  audio: z.string().nullable(),
  grain: z.string().nullable(),
  total: z.number(),
  title: z.string(),
  parts: z.array(z.object({ nama: z.string(), start: z.number() })),
  // cue: the time of each beat the pipeline resolved for this scene (key word → seconds); param: the scene's settings
  scenes: z.array(z.object({ id: z.string(), start: z.number(), end: z.number(), lines: z.array(z.number()), k: z.number(), part: z.number(),
    cue: z.record(z.string(), z.number()).optional(), param: z.record(z.string(), z.any()).optional() })),
  lines: z.array(z.object({ text: z.string(), start: z.number(), end: z.number(), words: z.array(word) })),
  beats: z.object({
    flicks: z.array(z.object({ t: z.number(), d: z.number() })),
    knocks: z.array(z.number()),
    bangs: z.array(z.number()),
    glitches: z.array(z.object({ t: z.number(), d: z.number() })),
    // cradle / sling swings: angle = amp(t) · sin(2π (t − t0) / p); the pipeline puts a recorded creak on every turn-around
    swings: z.array(z.object({ id: z.string(), k: z.number(), t0: z.number(), t1: z.number(), p: z.number(), amp: z.number(), ramp: z.number() })),
    walk: span.nullable(),   // the span of "Pelan. Mendekat ... berhenti" (barefoot steps in the audio)
    // the ghost is only ever glimpsed: the dead corridor lights stutter on for a moment, she stands a little closer each time
    glimpses: z.array(z.object({ t: z.number(), d: z.number(), z: z.number() })),
    run: span.nullable(),    // the narrator running (his footfalls → recorded running steps)
    pound: z.array(z.number()), // first-hit times of the fist-pounding bursts on Mas Bayu's door (clip hits → recorded bangs)
    padam: z.number(), kunci: z.number(), matiin: z.number(), whisper: z.number(), cut: z.number(), endStart: z.number(),
    // beat library (stories after the first): the ghost glimpsed at the scene's spot; a phone vibrating (pulse starts)
    muncul: z.array(z.object({ t: z.number(), d: z.number(), sc: z.string(), dekat: z.boolean().optional() })).optional(),
    getar: z.array(z.number()).optional(),
  }),
  // outro: the line, the channel (name + optional handle) and an animated FOLLOW (9:16) / SUBSCRIBE (16:9) button
  ending: z.object({ big: z.string(), pill: z.string().optional(), sub: z.string(), channel: z.string().optional(), handle: z.string().optional(), tagline: z.string().optional(),
    cta: z.enum(["follow", "subscribe"]).optional() }),
  // Short: a 2-second hook card over the first scene, captions higher (clear of the app's buttons), faster pace
  mode: z.enum(["short", "panjang"]).optional(),
  hook: z.string().optional(),
  // thumbnail / cover stills: one clean frame (no captions, title or hook) at `detik`, with the hook text on top
  thumb: z.object({ teks: z.string().optional(), kutipan: z.string().optional(), detik: z.number().optional(), mata: z.array(z.number()).optional() }).optional(),
  clean: z.boolean().optional(),
  at: z.number().optional(),
});
export type Horor3DProps = z.infer<typeof horor3DSchema>;
type Scene = Horor3DProps["scenes"][number];
type V3 = [number, number, number];

// cue(name): this scene's beat time (NEVER when the story has none); par: the scene's parameters (set by the pipeline)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type A = { t: number; lt: number; d: number; k: number; sc: Scene; P: Horor3DProps; cue: (name: string) => number; par: Record<string, any>; tall: boolean };
const NEVER = 1e6;
const PI = Math.PI;
const after = (t: number, at: number, dur = 0.8) => (at >= NEVER ? 0 : interpolate(t, [at, at + dur], [0, 1], ease));
const c01 = (x: number) => Math.max(0, Math.min(1, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export const swingAngle = (P: Horor3DProps, id: string, k: number, t: number) => {
  const s = P.beats.swings.find((x) => x.id === id && x.k === k);
  if (!s || t < s.t0) return 0;
  const a = s.amp * c01((t - s.t0) / Math.max(0.01, s.ramp)) * (t > s.t1 ? Math.max(0, 1 - (t - s.t1) / 1.5) : 1);
  return a * Math.sin(((t - s.t0) / s.p) * PI * 2);
};

// ---------------------------------------------------------------- basics
const M: React.FC<{ c: string; e?: string; ei?: number; r?: number; m?: number; o?: number; map?: THREE.Texture; side?: THREE.Side }> = ({ c, e, ei = 0, r = 0.85, m = 0, o, map, side }) => (
  <meshStandardMaterial color={c} emissive={e || "#000"} emissiveIntensity={ei} roughness={r} metalness={m} transparent={o !== undefined} opacity={o ?? 1} map={map} side={side} />
);
const Box: React.FC<{ p: V3; s: V3; c?: string; e?: string; ei?: number; r?: number; m?: number; rot?: V3; o?: number; map?: THREE.Texture; mat?: THREE.Material; cast?: boolean }> = ({ p, s, c = "#888", e, ei, r, m, rot, o, map, mat, cast = true }) => (
  <mesh position={p} rotation={rot} material={mat} castShadow={cast} receiveShadow>
    <boxGeometry args={s} />
    {mat ? null : <M c={c} e={e} ei={ei} r={r} m={m} o={o} map={map} />}
  </mesh>
);
const Glow: React.FC<{ p: V3; s: V3; c: string; o?: number; rot?: V3 }> = ({ p, s, c, o = 1, rot }) => (
  <mesh position={p} rotation={rot}><boxGeometry args={s} /><meshBasicMaterial color={c} transparent={o < 1} opacity={o} toneMapped={false} /></mesh>
);
// a flat surface (wall/floor) with a tiled material; faces +z before rotation
const Plane: React.FC<{ p: V3; s: [number, number]; rot?: V3; mat: THREE.Material }> = ({ p, s, rot, mat }) => (
  <mesh position={p} rotation={rot} material={mat} receiveShadow><planeGeometry args={s} /></mesh>
);

const World: React.FC<{ bg: string; near?: number; far?: number }> = ({ bg, near = 6, far = 28 }) => (
  <>
    <color attach="background" args={[bg]} />
    <fog attach="fog" args={[bg, near, far]} />
  </>
);

// camera with a slow handheld sway; in 9:16 it backs off along its view line so the set still fits
// 9:16 reframing: `tf` scales the camera's distance from what it looks at (default backs off 1.32×), `tfov` overrides
// the vertical field of view, `tlook` re-centres the look target on the subject
const HCam: React.FC<{ pos: V3; look: V3; t: number; tall: boolean; sway?: number; shake?: number; fov?: number; tf?: number; tfov?: number; tlook?: V3; tpos?: V3 }> = ({ pos: pos0, look: look0, t, tall, sway = 1, shake = 0, fov, tf, tfov, tlook, tpos }) => {
  const look = tall && tlook ? tlook : look0;
  const pos = tall && tpos ? tpos : pos0;
  const { camera } = useThree();
  const f = tall ? (tpos ? 1 : tf ?? 1.32) : 1;
  const sx = (Math.sin(t * 0.53) * 0.04 + Math.sin(t * 1.31) * 0.015) * sway + (random(`sx${Math.floor(t * 30)}`) - 0.5) * shake;
  const sy = (Math.sin(t * 0.71 + 1) * 0.03 + Math.sin(t * 1.9) * 0.01) * sway + (random(`sy${Math.floor(t * 30)}`) - 0.5) * shake;
  camera.position.set(look[0] + (pos[0] - look[0]) * f + sx, look[1] + (pos[1] - look[1]) * f + sy, look[2] + (pos[2] - look[2]) * f);
  camera.lookAt(look[0] + sx * 0.4, look[1] + sy * 0.4, look[2]);
  const cam = camera as THREE.PerspectiveCamera;
  const want = tall && tfov ? tfov : (fov ?? 42) * (tall ? 62 / 42 : 1);
  if (cam.fov !== want) {
    cam.fov = want;
    cam.updateProjectionMatrix();
  }
  return null;
};

// canvas-drawn textures (signs, clock face, tiles, fabric)
const useTex = (key: string, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 256, h = 256, repeat?: [number, number]) =>
  useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d") as CanvasRenderingContext2D, w, h);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 8;
    if (repeat) {
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
      tx.repeat.set(repeat[0], repeat[1]);
    }
    return tx;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, w, h, repeat?.[0], repeat?.[1]]);

// ceramic floor tiles (kos floors): 4×4 tiles per texture, grout lines, a little dirt and wear
const useTiles = (key: string, a: string, b: string, grout: string, rep: [number, number]) =>
  useTex(`tiles${key}`, (g, W, H) => {
    const n = 4, s = W / n;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      g.fillStyle = (x + y) % 2 && a !== b ? b : a;
      g.fillRect(x * s, y * s, s, s);
      for (let i = 0; i < 60; i++) {
        g.fillStyle = `rgba(${random(`tc${key}${x}${y}${i}`) > 0.5 ? "255,255,255" : "40,30,20"},${0.03 + random(`ta${key}${x}${y}${i}`) * 0.05})`;
        g.fillRect(x * s + random(`tx${key}${x}${y}${i}`) * s, y * s + random(`ty${key}${x}${y}${i}`) * s, 4 + random(`tw${key}${i}`) * 30, 2 + random(`th${key}${i}`) * 14);
      }
    }
    g.strokeStyle = grout;
    g.lineWidth = 5;
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, H); g.stroke();
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(W, i * s); g.stroke();
    }
  }, 512, 512, rep);
const useTileMat = (key: string, a: string, b: string, grout: string, rep: [number, number], rough = 0.38) => {
  const tex = useTiles(key, a, b, grout, rep);
  return useMemo(() => new THREE.MeshStandardMaterial({ map: tex, roughness: rough }), [tex, rough]);
};

const Plate: React.FC<{ text: string; p: V3; w?: number; h?: number; bg?: string; fg?: string; rot?: V3; font?: number }> = ({ text, p, w = 0.22, h = 0.16, bg = "#c9b98f", fg = "#1b140c", rot, font = 150 }) => {
  const cw = w > 0.6 ? 1024 : 256;   // wide signs get a wider canvas (door numbers stay as they were)
  const tex = useTex(`plate${text}${bg}${fg}${font}`, (g, W, H) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.fillStyle = fg;
    g.font = `bold ${Math.round(font * (cw / 256))}px Georgia, serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, W / 2, H / 2 + 8);
    g.fillStyle = "rgba(60,40,20,.25)";
    for (let i = 0; i < 40; i++) g.fillRect(random(`pl${text}${i}`) * W, random(`pm${text}${i}`) * H, 6, 3);
  }, cw, Math.round(cw * (h / w)));
  return <mesh position={p} rotation={rot}><planeGeometry args={[w, h]} /><M c="#ffffff" map={tex} r={0.9} /></mesh>;
};

const Clock: React.FC<{ p: V3; hh: number; mm: number; r?: number; rot?: V3 }> = ({ p, hh, mm, r = 0.16, rot }) => {
  const tex = useTex(`clock${hh}:${mm}`, (g, W) => {
    const c = W / 2;
    g.fillStyle = "#e9e2cf";
    g.beginPath(); g.arc(c, c, c - 4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#2a2118"; g.lineWidth = 14; g.stroke();
    g.fillStyle = "#2a2118";
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillRect(c + Math.sin(a) * (c - 30) - 5, c - Math.cos(a) * (c - 30) - 5, 10, 10); }
    const hand = (a: number, len: number, wd: number) => { g.lineWidth = wd; g.lineCap = "round"; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(a) * len, c - Math.cos(a) * len); g.stroke(); };
    hand(((hh % 12) + mm / 60) / 12 * Math.PI * 2, c * 0.5, 14);
    hand((mm / 60) * Math.PI * 2, c * 0.78, 9);
  });
  return (
    <group position={p} rotation={rot}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[r * 1.08, r * 1.08, 0.04, 28]} /><M c="#3b2a1c" /></mesh>
      <mesh position={[0, 0, 0.022]}><circleGeometry args={[r, 32]} /><M c="#ffffff" map={tex} r={0.6} /></mesh>
    </group>
  );
};

const Phone: React.FC<{ p: V3; on?: number; rot?: V3; reach?: number }> = ({ p, on = 1, rot = [-Math.PI / 2, 0, 0.3], reach = 3.2 }) => (
  <group position={p}>
    <mesh rotation={rot}><boxGeometry args={[0.075, 0.155, 0.009]} /><M c="#111" r={0.3} /></mesh>
    <mesh rotation={rot} position={[0, 0.006, 0]}><planeGeometry args={[0.066, 0.14]} /><meshBasicMaterial color="#b9d3ff" toneMapped={false} transparent opacity={0.25 + 0.75 * on} /></mesh>
    <pointLight position={[0, 0.2, 0]} color="#9fbfff" intensity={1.4 * on} distance={reach} decay={1.6} />
  </group>
);

const Rain: React.FC<{ t: number; c: V3; w?: number; dz?: number; n?: number; o?: number }> = ({ t, c, w = 14, dz = 14, n = 170, o = 0.3 }) => (
  <>
    {Array.from({ length: n }).map((_, i) => {
      const y = 9 - ((t * 13 + random(`ry${i}`) * 9) % 9);
      return <Glow key={i} p={[c[0] - w / 2 + random(`rx${i}`) * w - y * 0.06, c[1] + y - 0.5, c[2] - dz / 2 + random(`rz${i}`) * dz]} s={[0.008, 0.55, 0.008]} c="#9fb5d9" o={o} rot={[0, 0, 0.06]} />;
    })}
  </>
);

// rain running down a window pane (in front of the glass, clipped to it): thin streaks and a few slow drops
const GlassRain: React.FC<{ t: number; p: V3; w: number; h: number }> = ({ t, p, w, h }) => (
  <group position={p}>
    {Array.from({ length: 46 }).map((_, i) => {
      const fast = i % 3 !== 0;
      const sp = fast ? 2.4 + random(`gr${i}`) * 1.5 : 0.18 + random(`gs${i}`) * 0.2;
      const y = h / 2 - ((t * sp + random(`gy${i}`) * h) % h);
      return <Glow key={i} p={[-w / 2 + 0.03 + random(`gx${i}`) * (w - 0.06), y, 0.004]} s={fast ? [0.003, 0.09, 0.002] : [0.008, 0.012, 0.002]} c="#a9bde6" o={fast ? 0.35 : 0.6} />;
    })}
  </group>
);

const Dust: React.FC<{ t: number; c: V3; s: V3; n?: number; col?: string }> = ({ t, c, s, n = 40, col = "#d8cfb8" }) => (
  <>
    {Array.from({ length: n }).map((_, i) => (
      <Glow key={i} c={col} o={0.4} s={[0.008, 0.008, 0.008]}
        p={[c[0] + (random(`dx${i}`) - 0.5) * s[0] + Math.sin(t * 0.3 + i) * 0.1, c[1] + (random(`dy${i}`) - 0.5) * s[1] + Math.sin(t * 0.2 + i * 2) * 0.12, c[2] + (random(`dz${i}`) - 0.5) * s[2]]} />
    ))}
  </>
);

const Bulb: React.FC<{ p: V3; i: number; c?: string; dist?: number; cord?: number; shadow?: boolean }> = ({ p, i, c = "#ffc36b", dist = 9, cord = 0.5, shadow }) => (
  <group position={p}>
    {cord ? <Box p={[0, cord / 2 + 0.06, 0]} s={[0.008, cord, 0.008]} c="#111" cast={false} /> : null}
    <mesh><sphereGeometry args={[0.045, 16, 12]} /><meshBasicMaterial color={i > 0.05 ? c : "#2a2620"} toneMapped={false} /></mesh>
    <pointLight color={c} intensity={i * (shadow ? 3 : 6)} distance={dist} decay={1.5} />
    {shadow ? (
      // shadows from a bare bulb: a wide downward spot (crisper and steadier than a cube shadow map)
      <spotLight color={c} intensity={i * 9} distance={dist} decay={1.5} angle={1.25} penumbra={1} target-position={[p[0], -10, p[2]]}
        castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0008} shadow-radius={4} />
    ) : null}
  </group>
);

const Door: React.FC<{ p: V3; num?: string; tint?: string; rot?: number; big?: boolean; lock?: boolean; frame?: string }> = ({ p, num, tint = "#8a6a4a", rot = 0, big, lock, frame = "#2a2017" }) => {
  const wood = surface("wood", tint, 1, 2, Math.PI / 2, 1.7);
  const panel = surface("wood", tint, 0.7, 0.7, Math.PI / 2, 1.45);
  return (
    <group position={p} rotation={[0, rot, 0]}>
      <Box p={[0, 1.04, -0.02]} s={[0.98, 2.12, 0.06]} c={frame} />
      <Box p={[0, 1.02, 0.02]} s={[0.84, 1.98, 0.045]} mat={wood} />
      {[0.55, 1.45].map((y) => <Box key={y} p={[0, y, 0.048]} s={[0.6, 0.62, 0.012]} mat={panel} />)}
      <mesh position={[0.32, 1.0, 0.07]} castShadow><sphereGeometry args={[0.03, 12, 8]} /><M c="#a08a5a" m={0.7} r={0.35} /></mesh>
      {num ? (big ? <Plate text={num} p={[0, 1.62, 0.058]} w={0.34} h={0.4} font={230} bg="#d8c9a0" /> : <Plate text={num} p={[0, 1.74, 0.058]} w={0.16} h={0.12} />) : null}
      {lock ? (
        <group position={[0.36, 1.05, 0.08]}>
          <Box p={[0, 0, 0]} s={[0.2, 0.04, 0.015]} c="#555" />
          <Box p={[0.05, -0.09, 0.02]} s={[0.08, 0.09, 0.035]} c="#6d5a33" />
          <mesh position={[0.05, -0.03, 0.02]}><torusGeometry args={[0.028, 0.007, 6, 14, Math.PI]} /><M c="#888" m={0.7} r={0.35} /></mesh>
        </group>
      ) : null}
    </group>
  );
};

// a soft pleated curtain panel
const Curtain: React.FC<{ p: V3; w: number; h: number; c: string; o?: number }> = ({ p, w, h, c, o = 0.92 }) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h, 24, 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w) * Math.PI * 9) * 0.025);
    g.computeVertexNormals();
    return g;
  }, [w, h]);
  return <mesh geometry={geo} position={p} castShadow receiveShadow><meshStandardMaterial color={c} roughness={0.95} transparent={o < 1} opacity={o} side={THREE.DoubleSide} /></mesh>;
};

const Window: React.FC<{ p: V3; w?: number; h?: number; glow?: string; gi?: number; rot?: number; curtain?: string; open?: number }> = ({ p, w = 0.9, h = 1.0, glow = "#16233f", gi = 1, rot = 0, curtain, open = 0.45 }) => (
  <group position={p} rotation={[0, rot, 0]}>
    <Box p={[0, 0, -0.02]} s={[w + 0.12, h + 0.12, 0.05]} c="#2a2017" />
    <Glow p={[0, 0, 0.0]} s={[w, h, 0.01]} c={glow} o={Math.min(1, gi)} />
    <Box p={[0, 0, 0.02]} s={[0.035, h, 0.03]} c="#2a2017" />
    <Box p={[0, 0, 0.02]} s={[w, 0.035, 0.03]} c="#2a2017" />
    {curtain ? <Curtain p={[-w * (0.5 - open / 2), 0, 0.07]} w={w * open} h={h * 1.08} c={curtain} /> : null}
  </group>
);

// ---------------------------------------------------------------- the boarding house exterior
const Kos: React.FC<{ t: number; day?: boolean; lit7?: number; sign?: string }> = ({ day, lit7 = 0.6, sign }) => {
  const wallM = surface("plaster", day ? "#b9b2a0" : "#6a675f", 6, 2);
  const wallU = surface("plaster", day ? "#c2bba8" : "#6f6c64", 6, 2);
  const doorC = day ? "#8a6a4a" : "#5a4632";
  return (
    <group>
      <Box p={[0, 1.5, -3]} s={[12, 3, 6]} mat={wallM} />
      <Box p={[0, 4.5, -3.7]} s={[12, 3, 4.6]} mat={wallU} />
      {[-4.5, -1.5, 1.5, 4.5].map((x, i) => <Door key={i} p={[x, 0, 0.01]} num={`${i + 1}`} tint={doorC} />)}
      {[-4.5, -1.5, 1.5, 4.5].map((x, i) => <Door key={`u${i}`} p={[x, 3.06, -1.39]} num={`${i + 5}`} tint={doorC} />)}
      {[-3.4, -0.4, 2.6].map((x, i) => <Window key={i} p={[x, 1.6, 0.03]} w={0.7} h={0.8} glow={day ? "#2b2d30" : "#101521"} />)}
      {[-3.4, -0.4, 2.6].map((x, i) => (
        <Window key={`u${i}`} p={[x, 4.6, -1.37]} w={0.7} h={0.8} glow={i === 2 ? (day ? "#3a3530" : "#c98a45") : day ? "#2b2d30" : "#101521"} gi={i === 2 ? (day ? 1 : lit7) : 1} curtain={i === 2 ? "#a86a3a" : undefined} />
      ))}
      <Box p={[0, 3.0, -0.6]} s={[12.2, 0.12, 1.7]} c={day ? "#8d877a" : "#47443f"} />
      <Box p={[0, 3.95, 0.2]} s={[12.2, 0.05, 0.05]} c="#2d2a26" />
      {Array.from({ length: 25 }).map((_, i) => <Box key={i} p={[-6 + i * 0.5, 3.5, 0.2]} s={[0.03, 0.9, 0.03]} c="#2d2a26" />)}
      {[-6, 6].map((x) => <Box key={x} p={[x, 1.5, 0.15]} s={[0.25, 3, 0.25]} mat={wallM} />)}
      {Array.from({ length: 10 }).map((_, i) => <Box key={i} p={[6.8, 0.15 + i * 0.3, 0.6 - i * 0.3]} s={[1.1, 0.08, 0.32]} c="#4b4741" />)}
      <mesh position={[0, 6 + 1.5, -3.7]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.95]} castShadow><cylinderGeometry args={[3, 3, 13, 3, 1, false, Math.PI / 2]} /><M c={day ? "#6e3b2c" : "#3a221b"} /></mesh>
      {Array.from({ length: 14 }).map((_, i) => (
        <Box key={i} p={[-5.5 + random(`pp${i}`) * 11, 0.4 + random(`py${i}`) * 5.2, i % 2 ? 0.02 : -1.38]} s={[0.2 + random(`pw${i}`) * 0.5, 0.12 + random(`ph${i}`) * 0.3, 0.01]} c={day ? "#7f7869" : "#403d39"} cast={false} />
      ))}
      {sign ? (
        <group position={[-2.9, 0, 1.6]}>
          <Box p={[0, 0.6, 0]} s={[0.06, 1.2, 0.06]} c="#3a2a1c" />
          <SignBoard p={[0, 1.35, 0.05]} text={sign} />
        </group>
      ) : null}
    </group>
  );
};

// a hand-painted sign: "LINE 1|LINE 2|line 3" (red title, bold line, small line)
const SignBoard: React.FC<{ p: V3; text: string }> = ({ p, text }) => {
  const [l1 = "", l2 = "", l3 = ""] = text.split("|");
  const tex = useTex(`papan${text}`, (g, W, H) => {
    g.fillStyle = "#f1ead8";
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#8b1a14";
    g.lineWidth = 10;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = "#8b1a14";
    g.textAlign = "center";
    g.font = "bold 92px Arial, sans-serif";
    g.fillText(l1, W / 2, 120);
    g.fillStyle = "#222";
    g.font = "bold 54px Arial, sans-serif";
    g.fillText(l2, W / 2, 200);
    g.font = "40px Arial, sans-serif";
    g.fillText(l3, W / 2, 262);
  }, 640, 320);
  return <mesh position={p} castShadow><planeGeometry args={[1.3, 0.65]} /><M c="#ffffff" map={tex} r={0.9} /></mesh>;
};

const Alley: React.FC<{ day?: boolean }> = ({ day }) => {
  const wallA = surface("plaster", day ? "#8a857a" : "#34343a", 8, 2);
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box p={[s * 2.7, 1.8, 15]} s={[0.3, 3.6, 22]} mat={wallA} />
          {Array.from({ length: 6 }).map((_, i) => <Box key={i} p={[s * 2.54, 0.6 + random(`am${s}${i}`) * 2.5, 6 + i * 3.4]} s={[0.02, 0.5 + random(`an${s}${i}`) * 0.6, 0.8]} c={day ? "#5f6b4c" : "#1d2420"} cast={false} />)}
          <Box p={[s * 3.6, 2.6, 15]} s={[1.6, 5.2, 22]} c={day ? "#8a857a" : "#1f1f24"} />
        </group>
      ))}
      <Box p={[0, -0.05, 12]} s={[40, 0.1, 40]} c={day ? "#4c4a45" : "#121317"} r={0.35} />
      {Array.from({ length: 10 }).map((_, i) => (
        <mesh key={i} position={[-1.6 + random(`pu${i}`) * 3.2, 0.005, 4 + random(`pv${i}`) * 18]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.3 + random(`pr${i}`) * 0.5, 9]} /><M c={day ? "#5c6066" : "#1b2433"} r={0.1} m={0.2} />
        </mesh>
      ))}
    </>
  );
};

const StreetLamp: React.FC<{ p: V3; i?: number }> = ({ p, i = 1 }) => (
  <group position={p}>
    <mesh position={[0, 2.2, 0]}><cylinderGeometry args={[0.05, 0.07, 4.4, 8]} /><M c="#1c1c1c" /></mesh>
    <Box p={[-0.45, 4.35, 0]} s={[0.9, 0.06, 0.06]} c="#1c1c1c" />
    <Bulb p={[-0.85, 4.2, 0]} i={i * 4} c="#ffb760" dist={14} cord={0} />
  </group>
);

// renders its children function AFTER the earlier siblings rendered: lets props read bone positions an Avatar's pose
// callback stored this very frame (React renders siblings in order)
const Later: React.FC<{ children: () => React.ReactNode }> = ({ children }) => <>{children()}</>;

// a thin rod between two points (broom handle)
const Stick: React.FC<{ a: THREE.Vector3; b: THREE.Vector3; r: number; c: string }> = ({ a, b, r, c }) => {
  const dir = new THREE.Vector3().subVectors(b, a);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  return <mesh position={mid} quaternion={q} castShadow><cylinderGeometry args={[r, r, dir.length(), 8]} /><M c={c} r={0.7} /></mesh>;
};

// ---------------------------------------------------------------- furniture
// old bed frame + mattress + sheet + pillow + a draped blanket shaped over the sleeper (`cover`).
// Local frame: long axis along x (pillow at −x), width along z.
type Cover = "none" | "side" | "curled";
// blanket height above the mattress along the bed (bed-local x, pillow at −x) for each sleeper pose; it sits a few cm
// above the body everywhere so the cloth never cuts into him
const COVER: Record<Cover, { L: number; cx: number; w0: number; h: [number, number][] }> = {
  none: { L: 1.35, cx: 0.22, w0: 0.2, h: [[-1, 0], [1, 0]] },
  side: { L: 1.45, cx: 0.27, w0: 0.15, h: [[-0.46, 0.3], [-0.25, 0.31], [0.0, 0.28], [0.3, 0.22], [0.6, 0.2], [0.85, 0.19], [0.99, 0.1]] },
  curled: { L: 1.72, cx: 0.04, w0: 0.2, h: [[-0.86, 0.06], [-0.76, 0.24], [-0.55, 0.31], [-0.3, 0.34], [-0.05, 0.33], [0.2, 0.3], [0.45, 0.26], [0.65, 0.16], [0.85, 0.06], [0.95, 0.04]] },
};
const lerpPts = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * ((x - x0) / (x1 - x0)); }
  return pts[pts.length - 1][1];
};

const BedSet: React.FC<{ p: V3; rot?: number; cover?: Cover; blanket?: string }> = ({ p, rot = 0, cover = "none", blanket = "#4a5a78" }) => {
  const sheet = useTex("sheet", (g, W, H) => {
    g.fillStyle = "#cfc8b8";
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 18; i++) { g.fillStyle = "rgba(120,110,95,.18)"; g.fillRect(0, i * (H / 18), W, 3); }
  }, 256, 256, [2, 2]);
  const plaid = useTex(`plaid${blanket}`, (g, W, H) => {
    g.fillStyle = blanket;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(i * (W / 8), 0, W / 22, H); g.fillRect(0, i * (H / 8), W, H / 22);
      g.fillStyle = "rgba(255,235,200,.12)"; g.fillRect(i * (W / 8) + W / 16, 0, 3, H); g.fillRect(0, i * (H / 8) + H / 16, W, 3);
    }
  }, 256, 256, [2, 2]);
  const mattress = useMemo(() => new RoundedBoxGeometry(1.9, 0.2, 0.86, 4, 0.06), []);
  const pillow = useMemo(() => new RoundedBoxGeometry(0.38, 0.12, 0.62, 5, 0.055), []);
  const cv = COVER[cover];
  const cloth = useMemo(() => {
    const g = new THREE.PlaneGeometry(cv.L, 1.3, 70, 60);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), zz = pos.getZ(i);
      const over = Math.max(0, Math.abs(zz) - 0.43);
      let y = over > 0 ? -Math.min(0.28, over * 2.4) : 0;
      y += Math.sin(x * 9 + zz * 3) * 0.012 + Math.sin(x * 3.1 - zz * 7) * 0.01;
      const az = Math.abs(zz);
      const across = az < cv.w0 ? 1 : az > 0.43 ? 0 : Math.cos(((az - cv.w0) / (0.43 - cv.w0)) * Math.PI * 0.5) ** 1.5;
      y += lerpPts(cv.h, x + cv.cx) * across;
      pos.setY(i, y);
      if (over > 0) pos.setZ(i, Math.sign(zz) * (0.43 + Math.min(over, 0.12)));
    }
    g.computeVertexNormals();
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cover]);
  const top = 0.42;
  return (
    <group position={p} rotation={[0, rot, 0]}>
      <Prop id="old_bed_frame" rotation={[0, Math.PI / 2, 0]} />
      <mesh geometry={mattress} position={[0, top, 0]} castShadow receiveShadow><meshStandardMaterial map={sheet} roughness={0.95} /></mesh>
      <mesh geometry={pillow} position={[-0.7, top + 0.15, 0]} rotation={[0, 0, 0.12]} castShadow receiveShadow><meshStandardMaterial color="#e4dfd2" roughness={0.95} /></mesh>
      <mesh geometry={cloth} position={[cv.cx, top + 0.115, 0]} castShadow receiveShadow><meshStandardMaterial map={plaid} roughness={0.96} side={THREE.DoubleSide} /></mesh>
    </group>
  );
};

// a wooden baby cradle on rockers: turned posts, slats, a thin mattress and a small blanket. `ang` rocks it.
const Cradle: React.FC<{ p: V3; ang: number; rot?: number; tint?: string; empty?: boolean }> = ({ p, ang, rot = 0, tint = "#a0714a", empty = true }) => {
  const wood = surface("wood", tint, 0.5, 0.5, 0, 1.6);
  const post = useMemo(() => {
    const prof = [[0.022, 0], [0.022, 0.08], [0.03, 0.1], [0.018, 0.14], [0.018, 0.3], [0.028, 0.34], [0.02, 0.38], [0.018, 0.52], [0.03, 0.55], [0.03, 0.6], [0.012, 0.64], [0, 0.66]];
    return new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  }, []);
  const R = 1.1;
  const rocker = useMemo(() => {
    const g = new THREE.TorusGeometry(R, 0.022, 6, 40, 0.9);
    g.rotateZ(-Math.PI / 2 - 0.45);
    g.scale(1, 1, 1.6);
    return g;
  }, []);
  const L = 0.86, W = 0.5, base = 0.16, railH = 0.58;
  return (
    <group position={p} rotation={[0, rot, 0]}>
      {/* rock around the rockers' centre of curvature: the contact point rolls, the body tilts */}
      <group position={[0, R, 0]} rotation={[0, 0, ang]}>
        <group position={[0, -R, 0]}>
          {[-W / 2 + 0.02, W / 2 - 0.02].map((zz) => <mesh key={zz} geometry={rocker} position={[0, R, zz]} material={wood} castShadow />)}
          {[-L / 2, L / 2].map((x) => [-W / 2, W / 2].map((zz) => <mesh key={`${x}${zz}`} geometry={post} position={[x, 0.04, zz]} material={wood} castShadow />))}
          <Box p={[0, base, 0]} s={[L, 0.03, W]} mat={wood} />
          {[-W / 2, W / 2].map((zz) => (
            <group key={zz}>
              <Box p={[0, railH, zz]} s={[L, 0.035, 0.035]} mat={wood} />
              <Box p={[0, base + 0.03, zz]} s={[L, 0.05, 0.03]} mat={wood} />
              {Array.from({ length: 9 }).map((_, i) => (
                <mesh key={i} position={[-L / 2 + 0.09 + i * ((L - 0.18) / 8), (base + railH) / 2 + 0.01, zz]} material={wood} castShadow>
                  <cylinderGeometry args={[0.011, 0.011, railH - base - 0.05, 8]} />
                </mesh>
              ))}
            </group>
          ))}
          {[-L / 2, L / 2].map((x) => <Box key={x} p={[x, (base + railH) / 2 + 0.03, 0]} s={[0.025, railH - base + 0.04, W]} mat={wood} />)}
          <Box p={[0, base + 0.045, 0]} s={[L - 0.04, 0.05, W - 0.04]} c="#d9cfbd" r={0.95} />
          {empty ? <Box p={[0.18, base + 0.08, 0]} s={[0.36, 0.02, W - 0.08]} c="#c7a7a7" r={0.95} rot={[0, 0, 0.03]} /> : (
            <mesh position={[0.05, base + 0.12, 0]} scale={[1.3, 0.7, 0.8]} castShadow><sphereGeometry args={[0.13, 16, 12]} /><M c="#e9dcc6" r={0.95} /></mesh>
          )}
        </group>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- the narrator's room (kamar 6)
// x ∈ [−2.1, 2.1], z ∈ [−2.1, 2.1], open towards +z. Bed along the back wall (head at the left wall), window above it,
// nightstand at the head, ceiling fan, fluorescent tube on the back wall, plastic chair, the shared wall with room 7 on
// the right (+x) with its crack.
const NarRoom: React.FC<{ t: number; fan: number; light: number; moon: number; hh: number; mm: number; phone?: number; phoneJit?: number; cover?: Cover; dim?: number; rain?: boolean; children?: React.ReactNode }> = ({ t, fan, light, moon, hh, mm, phone = 1, phoneJit = 0, cover = "none", dim = 1, rain, children }) => {
  const wall = surface("plaster", `#${new THREE.Color("#d8ceb4").multiplyScalar(dim).getHexString()}`, 2, 1.4);
  const ceil = surface("plaster", "#bdb6a6", 2, 2);
  const floorM = useTileMat("kamar", "#cbbfa6", "#c3b69c", "#6d6352", [5, 5], 0.35);
  return (
    <>
      <Plane p={[0, 0, 0]} s={[4.2, 4.2]} rot={[-PI / 2, 0, 0]} mat={floorM} />
      <Plane p={[0, 1.4, -2.1]} s={[4.2, 2.8]} mat={wall} />
      <Plane p={[-2.1, 1.4, 0]} s={[4.2, 2.8]} rot={[0, PI / 2, 0]} mat={wall} />
      <Plane p={[2.1, 1.4, 0]} s={[4.2, 2.8]} rot={[0, -PI / 2, 0]} mat={wall} />
      <Plane p={[0, 2.8, 0]} s={[4.2, 4.2]} rot={[PI / 2, 0, 0]} mat={ceil} />
      <Box p={[0, 0.05, -2.09]} s={[4.2, 0.1, 0.02]} c="#6e6252" />
      <BedSet p={[-1.08, 0, -1.6]} cover={cover} />
      {children}
      <Prop id="painted_wooden_nightstand" position={[-1.82, 0, -0.85]} rotation={[0, PI / 2, 0]} scale={0.95} />
      <Phone p={[-1.8 + phoneJit, 0.6, -0.78 + phoneJit * 0.7]} on={Math.min(1, phone)} reach={3.2 * Math.max(1, phone)} />
      <Prop id="plastic_monobloc_chair_01" position={[1.45, 0, -0.35]} rotation={[0, -0.9, 0]} tint="#e8e4dc" />
      <group position={[0.2, 2.8, -0.3]}>
        <Prop id="ceiling_fan" node="ceiling_fan" />
        <group rotation={[0, t * 9 * fan, 0]}><Prop id="ceiling_fan" node="ceiling_fan_blades" /></group>
      </group>
      <group position={[0.7, 2.45, -2.06]} rotation={[PI / 2, 0, 0]}>
        <Prop id="mounted_fluorescent_lights" node="mounted_fluorescent_lights_d" glow={light * 3} glowColor="#e8f4ff" shadow={false} />
      </group>
      <spotLight position={[0.7, 2.4, -1.95]} angle={1.3} penumbra={0.9} color="#e4f0ff" intensity={light * 40} distance={9} decay={1.6} target-position={[0.3, 0, 0.6]}
        castShadow={light > 0.05} shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} shadow-radius={5} />
      <Window p={[-1.0, 1.75, -2.06]} w={1.0} h={0.9} glow="#2b3d6b" gi={0.9 * Math.max(0.3, moon)} curtain="#46506a" />
      {rain ? <GlassRain t={t} p={[-1.0, 1.75, -2.045]} w={1.0} h={0.9} /> : null}
      <spotLight position={[-1.0, 2.4, -3.6]} angle={0.45} penumbra={0.6} color="#7f97e6" intensity={moon * 90} distance={10} decay={1.4} target-position={[-0.6, 0.2, 0.4]}
        castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} shadow-radius={3} />
      <Clock p={[1.0, 1.95, -2.08]} hh={hh} mm={mm} />
      {Array.from({ length: 6 }).map((_, i) => <Box key={i} p={[2.09, 1.0 + i * 0.22, -1.2 + Math.sin(i * 2.1) * 0.06]} s={[0.008, 0.24, 0.012]} c="#2a2520" rot={[Math.sin(i * 1.7) * 0.4, 0, 0]} cast={false} />)}
      <Box p={[1.95, 0.3, -1.9]} s={[0.28, 0.6, 0.35]} c="#2e3c4e" />
      <Box p={[1.95, 0.75, -1.9]} s={[0.22, 0.3, 0.3]} c="#7a5a3a" />
    </>
  );
};

// the narrator in his bed (head on the pillow at the left wall), lying on his side facing the wall, back to the camera.
// Scene axes here: towards his feet = +x, his front = −z, his upper side = +y.
const SIDE = (() => {
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)));
  return [e.x, e.y, e.z] as V3;
})();
const Sleeper: React.FC<{ t: number; mode: "side" | "curled"; wake?: number; ear?: number; reach?: number }> = ({ t, mode, wake = 0, ear = 0, reach = 0 }) => {
  const head = useMemo(() => new THREE.Vector3(), []);
  const breathe = Math.sin(t * 1.3) * 0.015;
  const pose = (api: PoseApi) => {
    if (mode === "curled") {
      api.aim("Bip01_Spine", "Bip01_Spine1", [-0.85, 0, -0.45]);
      api.aim("Bip01_Spine2", "Bip01_Neck", [-0.75, 0, -0.65]);
      api.aim("Bip01_Neck", "Bip01_Head", [-0.6, 0.05, -0.8]);
      for (const s of ["L", "R"]) {
        api.aim(`Bip01_${s}_Thigh`, `Bip01_${s}_Calf`, [0.3, s === "R" ? 0.05 : 0, -1]);
        api.aim(`Bip01_${s}_Calf`, `Bip01_${s}_Foot`, [0.55, 0, 0.85]);
        api.aim(`Bip01_${s}_UpperArm`, `Bip01_${s}_Forearm`, [0.1, s === "R" ? 0.1 : -0.1, -1]);
        api.aim(`Bip01_${s}_Forearm`, `Bip01_${s}_Hand`, [-1, 0, -0.25]);
      }
      // "hp_getar": the top arm slides out from under the blanket towards the phone on the nightstand
      if (reach > 0) {
        api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [-0.55, 0.05, 0.85], reach);
        api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [-0.6, -0.05, 0.8], reach);
        api.aim("Bip01_R_Hand", "Bip01_R_Finger2", [-0.5, -0.2, 0.85], reach);
      }
    } else {
      api.aim("Bip01_Spine2", "Bip01_Neck", [-1, 0.02 + breathe, -0.05]);
      api.aim("Bip01_Neck", "Bip01_Head", [-1, 0.08, -0.12]);
      for (const s of ["L", "R"]) {
        api.aim(`Bip01_${s}_Thigh`, `Bip01_${s}_Calf`, [0.85, s === "R" ? 0.06 : 0, -0.45]);
        api.aim(`Bip01_${s}_Calf`, `Bip01_${s}_Foot`, [0.9, 0, 0.3]);
      }
      api.aim("Bip01_L_UpperArm", "Bip01_L_Forearm", [-0.15, -0.1, -1]);
      api.aim("Bip01_L_Forearm", "Bip01_L_Hand", [-0.85, 0, -0.35]);
      api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [0.35, 0.1, -0.9]);
      api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [-0.4, -0.3, -0.8]);
      // "kebangun": startled, he pushes up onto his lower elbow, chest half raised, head turned to the wall
      api.aim("Bip01_Spine", "Bip01_Spine1", [-0.85, 0.45, -0.1], wake * 0.7);
      api.aim("Bip01_Spine1", "Bip01_Spine2", [-0.7, 0.68, -0.12], wake * 0.85);
      api.aim("Bip01_Spine2", "Bip01_Neck", [-0.6, 0.78, -0.15], wake);
      api.aim("Bip01_Neck", "Bip01_Head", [-0.35, 0.55, -0.75], wake);
      api.aim("Bip01_L_UpperArm", "Bip01_L_Forearm", [-0.15, -1, -0.15], wake);
      api.aim("Bip01_L_Forearm", "Bip01_L_Hand", [-0.55, -0.05, -0.83], wake);
      api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [0.1, -0.3, -0.95], wake * 0.6);
      // "tutup telinga pakai bantal": the top arm comes up and holds a pillow down over his head
      // elbow in front of his face, forearm laid over the pillow, the hand pressing it down on his ear
      api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [-0.62, 0.32, -0.72], ear);
      api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [-0.25, 0.18, 0.95], ear);
      api.aim("Bip01_R_Hand", "Bip01_R_Finger2", [-0.2, -0.6, 0.75], ear);
    }
    head.copy(api.at("Bip01_Head"));
  };
  const pillow = useMemo(() => new RoundedBoxGeometry(0.36, 0.11, 0.55, 5, 0.05), []);
  return (
    <>
      <Avatar role="narator" clip="m_idle_neutral_01" time={1} loop={false} position={[-0.22, 0.6, -1.62]} rotation={SIDE} pose={pose} />
      {ear > 0 ? (
        <Later>{() => (
          <mesh geometry={pillow} position={[head.x - 0.07, head.y + 0.13 * ear + 0.02, head.z + 0.01]} rotation={[0.15, 0, 0.25]} visible={ear > 0.05} castShadow>
            <meshStandardMaterial color="#d9d3c4" roughness={0.95} />
          </mesh>
        )}</Later>
      ) : null}
    </>
  );
};

const Kamar: React.FC<A> = ({ t, lt, d, k, cue, par, tall }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const begadang = par.mode === "begadang";
  const [hh, mm] = (par.jam as number[] | undefined) ?? [2, 12];
  const kb = cue("kaget");
  const wake = Math.min(1, after(t, kb, 1.1) + (t > kb ? 0.12 * Math.exp(-(t - kb) * 4) * Math.sin((t - kb) * 14) : 0));
  const cams: [V3, V3, V3, V3][] = [
    [[1.5, 1.55, 1.6], [0.9, 1.35, 0.9], [-1.0, 0.6, -1.5], [-1.3, 0.65, -1.6]],
    [[-0.2, 1.2, 0.6], [-0.6, 1.05, -0.1], [-1.8, 0.65, -1.6], [-1.8, 0.62, -1.6]],
    [[1.6, 1.6, 1.4], [1.1, 1.5, 0.9], [-0.6, 1.0, -1.6], [0.6, 1.3, -2.0]],
    [[1.4, 1.5, 1.7], [0.6, 1.55, 0.7], [-0.4, 1.1, -1.5], [0.9, 1.75, -2.0]],
  ];
  const c = cams[Math.min(k, 3)];
  // 9:16: from the foot end, so the bed runs into the depth of the frame and his head on the pillow sits mid-frame
  const tcams: [V3, V3, V3][] = [
    [[0.75, 1.75, 0.1], [0.35, 1.5, -0.35], [-1.5, 0.62, -1.62]],
    [[-0.45, 1.55, -0.3], [-0.75, 1.4, -0.55], [-1.8, 0.7, -1.62]],
    [[0.75, 1.75, 0.1], [0.4, 1.55, -0.3], [-1.4, 0.62, -1.62]],
    [[0.9, 1.55, 0.7], [0.55, 1.5, 0.35], [-0.75, 0.95, -1.2]],
  ];
  const tc = tcams[Math.min(k, 3)];
  return (
    <>
      <World bg={begadang ? "#0b0c0e" : "#05070c"} near={3} far={14} />
      <HCam t={t} tall={tall} sway={1 + wake * (1 - after(t, kb + 0.6, 0.6)) * 3} pos={mix(c[0], c[1], push)} look={mix(c[2], c[3], push)} tfov={56} tpos={mix(tc[0], tc[1], push)} tlook={tc[2]} />
      <hemisphereLight args={["#3b4f86", "#0b0b12", begadang ? 0.35 : 0.18]} />
      <NarRoom t={t} fan={1} light={begadang ? 1 : 0} moon={begadang ? 0.4 : 1} hh={hh} mm={mm} cover={begadang ? "none" : "side"} rain={!!par.hujan}>
        {begadang ? null : <Sleeper t={t} mode="side" wake={wake} ear={after(t, cue("tutup_telinga"), 0.9)} />}
      </NarRoom>
      {begadang ? (
        // awake on purpose: sitting on the edge of the bed, back to us, waiting
        <Avatar role="narator" clip="m_sit_chair_breathe_01" time={t} position={[-0.75, 0.04, -1.15]} rotation={[0, PI + 0.35, 0]} />
      ) : null}
    </>
  );
};

const KamarGelap: React.FC<A> = ({ t, lt, tall, P, cue, par }) => {
  const mati = cue("lampu_mati");
  const dark = mati < NEVER ? after(t, mati, 0.15) : par.lampu ? 0 : 1;
  const kunci = cue("kunci");
  const kick = kunci < NEVER && t >= kunci && t < kunci + 0.3 ? Math.exp(-(t - kunci) * 18) : 0;
  const settle = interpolate(lt, [0, 4], [0, 1], ease);
  const [hh, mm] = (par.jam as number[] | undefined) ?? [2, 14];
  // "hp_getar": the phone on the nightstand buzzes (two pulses per call) and lights up; his hand comes out from under
  // the blanket and reaches for it; the camera moves in to the glowing phone
  const g = cue("hp_getar");
  const buzz = (P.beats.getar ?? []).some((x) => t >= x && t < x + 1.4 && ((t - x) % 0.7) < 0.42);
  const lit = g < NEVER ? after(t, g, 0.12) : 0;
  const reach = g < NEVER ? after(t, g + 0.9, 1.6) : 0;
  const near = g < NEVER ? after(t, g + 0.2, 2.2) : 0;
  const jit = buzz ? (random(`pb${Math.floor(t * 60)}`) - 0.5) * 0.006 : 0;
  return (
    <>
      <World bg="#020203" near={2.5} far={10} />
      <HCam t={t} tall={tall} sway={0.35} shake={kick * 0.06} pos={mix(mix([1.4, 1.6, 1.6], [0.7, 1.25, 0.5], settle), [-0.55, 1.05, 0.25], near)} look={mix([-1.1, 0.55, -1.6], [-1.6, 0.62, -1.0], near)} tf={0.85}
        tlook={mix([-1.2, 0.6, -1.6], [-1.65, 0.62, -1.0], near)} />
      <hemisphereLight args={["#2b3660", "#050505", 0.16 * (1 - dark) + 0.05]} />
      <NarRoom t={t} fan={1 - dark} light={1 - dark} moon={0.55} hh={hh} mm={mm} phone={0.8 + 1.4 * lit} phoneJit={jit} cover="curled" rain={!!par.hujan}>
        <Sleeper t={t} mode="curled" reach={reach} />
      </NarRoom>
    </>
  );
};

// ---------------------------------------------------------------- the ghost (kuntilanak): white gown, hair over the face
// Long wet black hair, built strand by strand around the real head: a thin cap that follows the scalp (centre parting),
// then ~150 thin tapered ribbons that leave the hairline and fall with gravity. "face": they fall forward over the
// face and past the chest (the kuntilanak look). "back": they fall behind the ears and down the back past the
// shoulders, leaving the profile free (for the silhouette in the window). Strands never go below `floor`, so under
// the bed they spill onto the tiles. Built in scene space from the head's own frame each time the head moves ≥ 5 mm.
type HairFrame = { c: THREE.Vector3; up: THREE.Vector3; fwd: THREE.Vector3 };
const WetHair: React.FC<{ head: HairFrame; style?: "face" | "back"; len?: number; floor?: number; silhouette?: boolean; t?: number }> = ({ head, style = "face", len = 0.8, floor = -10, silhouette, t = 0 }) => {
  const key = [head.c.x, head.c.y, head.c.z, head.up.x, head.up.y, head.up.z, head.fwd.x, head.fwd.z].map((v) => Math.round(v * 200)).join(",") + style + len + Math.round(t * 4);
  const geo = useMemo(() => {
    const R = 0.098;
    const up = head.up.clone().normalize();
    const fwd = head.fwd.clone().sub(up.clone().multiplyScalar(head.fwd.dot(up))).normalize();
    const lat = new THREE.Vector3().crossVectors(up, fwd).normalize();
    const g = new THREE.Vector3(0, -1, 0);
    const P = (x: number, y: number, z: number) => head.c.clone().addScaledVector(lat, x).addScaledVector(up, y).addScaledVector(fwd, z);
    const pos: number[] = [], idx: number[] = [];
    const ribbon = (pts: THREE.Vector3[], w0: number) => {
      const base = pos.length / 3;
      for (let i = 0; i < pts.length; i++) {
        const d = (i < pts.length - 1 ? pts[i + 1].clone().sub(pts[i]) : pts[i].clone().sub(pts[i - 1])).normalize();
        let side = new THREE.Vector3().crossVectors(d, fwd);
        if (side.lengthSq() < 1e-4) side = lat.clone();
        side.normalize().multiplyScalar((w0 * Math.min(1, 0.25 + i / 3) * (1 - (i / (pts.length - 1)) * 0.85)) / 2);
        pos.push(pts[i].x - side.x, pts[i].y - side.y, pts[i].z - side.z, pts[i].x + side.x, pts[i].y + side.y, pts[i].z + side.z);
        if (i) { const k = base + (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    };
    const N = style === "face" ? 190 : 140;
    for (let i = 0; i < N; i++) {
      const r1 = random(`wh${i}`), r2 = random(`wv${i}`), r3 = random(`wl${i}`), r4 = random(`ww${i}`);
      // root on the parting line (top of the head), hairline point lower on the scalp
      const side = i % 2 ? 1 : -1;
      const az = style === "face" ? side * (0.05 + r1 * 1.75) : side * (1.2 + r1 * 1.9); // 0 = straight ahead
      const el0 = 1.52 - r2 * 0.42; // roots scattered round the crown (no ring of root ends)
      const el1 = style === "face" ? 0.25 + r2 * 0.25 : -0.15 + r2 * 0.25;
      const on = (a: number, e: number, rr = R * 1.03) => P(Math.sin(a) * Math.cos(e) * rr, Math.sin(e) * rr + 0.01, Math.cos(a) * Math.cos(e) * rr);
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push(on(az * (style === "face" ? 1 - 0.45 * u : 1), el0 + (el1 - el0) * u)); }
      // then gravity, a slight outward bow, a little wave; face strands hang in front of the face
      let p = pts[pts.length - 1].clone();
      const out = p.clone().sub(head.c).normalize();
      const L = len * (0.65 + 0.45 * r3) * (style === "face" && Math.abs(az) > 1.2 ? 0.85 : 1);
      const loose = random(`wx${i}`) > 0.93;
      const segs = 12;
      for (let k = 1; k <= segs; k++) {
        const u = k / segs;
        p = p.clone().addScaledVector(g, L / segs).addScaledVector(out, (0.012 + (loose ? 0.02 : 0)) * (1 - u))
          .addScaledVector(lat, Math.sin(u * 7 + i) * (loose ? 0.01 : 0.003) + Math.sin(t * 0.8 + i) * 0.0015);
        if (style === "face") p.addScaledVector(fwd, 0.004);
        if (p.y < floor + 0.003) { p.y = floor + 0.003; p.addScaledVector(out.clone().setY(0).normalize(), L / segs * 0.8); }
        pts.push(p);
      }
      ribbon(pts, 0.007 + r4 * 0.012);
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    bg.setIndex(idx);
    bg.computeVertexNormals();
    return bg;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => geo.dispose(), [geo]);
  const cap = useMemo(() => new THREE.SphereGeometry(0.096, 28, 16, 0, PI * 2, 0, PI * 0.5), []);
  const capQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), head.up.clone().normalize());
  const mat = silhouette ? <meshBasicMaterial color="#000" side={THREE.DoubleSide} /> : <meshStandardMaterial color="#0a0909" roughness={0.5} metalness={0.04} side={THREE.DoubleSide} />;
  const capMat = silhouette ? mat : <meshStandardMaterial color="#070606" roughness={0.6} metalness={0} />;
  return (
    <>
      <mesh geometry={geo} castShadow>{mat}</mesh>
      <mesh geometry={cap} position={head.c.clone().addScaledVector(head.up.clone().normalize(), 0.004)} quaternion={capQ} castShadow>{capMat}</mesh>
    </>
  );
};

// the lower half of a long house dress (daster): batik-print cloth from the waist to just above the floor
const DasterSkirt: React.FC<{ waist: THREE.Vector3; floor: number; yaw: number; t: number }> = ({ waist, floor, yaw, t }) => {
  const tex = useTex("daster", (g, W, H) => {
    g.fillStyle = "#6b1c22";
    g.fillRect(0, 0, W, H);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
      const cx = (x + (y % 2) * 0.5) * (W / 16), cy = (y + 0.5) * (H / 8);
      g.fillStyle = "#a98a3e";
      for (let k = 0; k < 5; k++) { const a = (k / 5) * PI * 2; g.beginPath(); g.ellipse(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7, 5.5, 3.2, a, 0, PI * 2); g.fill(); }
      g.fillStyle = "#3a120f"; g.beginPath(); g.arc(cx, cy, 3, 0, PI * 2); g.fill();
      g.fillStyle = "#4e6038"; g.beginPath(); g.ellipse(cx + 14, cy + 12, 6, 2.5, 0.6, 0, PI * 2); g.fill();
    }
  }, 512, 256, [1, 1]);
  const geo = useMemo(() => {
    const prof: [number, number][] = [[0.29, 0], [0.27, 0.15], [0.24, 0.4], [0.215, 0.62], [0.2, 0.78], [0.17, 0.9], [0.155, 1]];
    const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), zz = pos.getZ(i), a = Math.atan2(zz, x);
      const fold = 1 + Math.sin(a * 8) * 0.035 * (1 - y);
      pos.setXYZ(i, x * fold, y, zz * fold * 0.82);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const h = Math.max(0.4, waist.y - floor - 0.05);
  return (
    <group position={[waist.x, floor + 0.05, waist.z]} rotation={[Math.sin(t * 0.9) * 0.01, yaw, 0]}>
      <mesh geometry={geo} scale={[1, h, 1]} castShadow receiveShadow><meshStandardMaterial map={tex} roughness={0.9} side={THREE.DoubleSide} /></mesh>
    </group>
  );
};

// the head's frame from the neck and head bones: centre of the skull, its up axis, the face direction
const headFrame = (neck: THREE.Vector3, head: THREE.Vector3, fwdHint: THREE.Vector3): HairFrame => {
  const up = head.clone().sub(neck).normalize();
  return { c: head.clone().addScaledVector(up, 0.085).addScaledVector(fwdHint.clone().normalize(), 0.015), up, fwd: fwdHint.clone() };
};

// a long gown from the neckline to the ankles; hides the avatar's T-shirt and trousers completely
const Gown: React.FC<{ base: THREE.Vector3; floor: number; topY: number; yaw: number; t: number; silhouette?: boolean }> = ({ base, floor, topY, yaw, t, silhouette }) => {
  const geo = useMemo(() => {
    const prof: [number, number][] = [[0.33, 0], [0.3, 0.2], [0.26, 0.5], [0.235, 0.78], [0.215, 0.9], [0.185, 1.03], [0.18, 1.16], [0.175, 1.26], [0.15, 1.34], [0.08, 1.42]];
    const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y / 1.42)), 40, 0, PI * 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), zz = pos.getZ(i);
      const a = Math.atan2(zz, x);
      const fold = 1 + Math.sin(a * 9) * 0.04 * (1 - y) + Math.sin(a * 5 + 1) * 0.02;
      const hem = y < 0.02 ? Math.sin(a * 7) * 0.02 : 0;
      pos.setXYZ(i, x * fold, y + hem, zz * fold * 0.78);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const h = Math.max(0.5, topY - floor - 0.03);
  return (
    <group position={[base.x, floor + 0.03, base.z]} rotation={[Math.sin(t * 0.6) * 0.012, yaw, Math.sin(t * 0.47 + 1) * 0.015]}>
      <mesh geometry={geo} scale={[1, h, 1]} castShadow receiveShadow>
        {silhouette ? <meshBasicMaterial color="#000" side={THREE.DoubleSide} /> : <meshStandardMaterial color="#d8d4c8" roughness={0.92} side={THREE.DoubleSide} emissive="#1c2028" emissiveIntensity={0.6} />}
      </mesh>
    </group>
  );
};

// the standing ghost: barely moving (the idle clip at a quarter speed), arms limp, head bowed under her hair
export const Ghost: React.FC<{ t: number; position: V3; yaw: number; silhouette?: boolean; pose?: (api: PoseApi) => void; visible?: boolean }> = ({ t, position, yaw, silhouette, pose, visible = true }) => {
  // in the window she is a profile: head up, hair down her back, the gown only from the chest so neck and shoulders show
  const at = useMemo(() => ({ head: new THREE.Vector3(), neck: new THREE.Vector3(), pelvis: new THREE.Vector3() }), []);
  const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const P = (api: PoseApi) => {
    for (const s of ["L", "R"]) {
      api.aim(`Bip01_${s}_UpperArm`, `Bip01_${s}_Forearm`, [fwd.x * 0.12, -1, fwd.z * 0.12]);
      api.aim(`Bip01_${s}_Forearm`, `Bip01_${s}_Hand`, [fwd.x * 0.08, -1, fwd.z * 0.08]);
    }
    api.aim("Bip01_Neck", "Bip01_Head", silhouette ? [fwd.x * 0.25, 1, fwd.z * 0.25] : [fwd.x * 0.55, 0.8, fwd.z * 0.55]);
    if (pose) pose(api);
    at.head.copy(api.at("Bip01_Head"));
    at.neck.copy(api.at("Bip01_Neck"));
    at.pelvis.copy(api.at("Bip01_Pelvis"));
  };
  if (!visible) return null;
  return (
    <>
      <Avatar role="hantu" clip="f_idle_neutral_01" time={t * 0.25} position={position} rotation={[0, yaw, 0]} pose={P}
        look={silhouette ? { silhouette: true } : { tint: "#cfd4d8", emissive: "#141a22", ei: 0.3 }} shadow={!silhouette} />
      <Later>{() => (
        <>
          <Gown base={at.pelvis} floor={position[1]} topY={at.neck.y - (silhouette ? 0.24 : 0.06)} yaw={yaw} t={t} silhouette={silhouette} />
          <WetHair head={headFrame(at.neck, at.head, fwd)} style={silhouette ? "back" : "face"} len={silhouette ? 0.62 : 0.8} silhouette={silhouette} t={t} />
        </>
      )}</Later>
    </>
  );
};

// ---------------------------------------------------------------- under the bed
const PRONE = (() => {
  // lying face down, head towards +x: body up (+y) → +x, body front (+z) → −y
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0));
  const e = new THREE.Euler().setFromRotationMatrix(m);
  return [e.x, e.y, e.z] as V3;
})();

const HairSpill: React.FC<{ from: THREE.Vector3; grow: number }> = ({ from, grow }) => {
  const geo = useMemo(() => {
    const pts: number[] = [];
    for (let c = 0; c < 26; c++) {
      // a clump: strands that share a direction and a wave, each a little different
      const a = (random(`hca${c}`) - 0.5) * 2.0;
      const len = 0.3 + random(`hcl${c}`) * 0.45;
      const wav = 0.02 + random(`hcw${c}`) * 0.05, fr = 8 + random(`hcf${c}`) * 10;
      for (let k = 0; k < 18; k++) {
        const jit = (random(`hj${c}${k}`) - 0.5) * 0.25;
        const l = len * (0.7 + random(`hl${c}${k}`) * 0.4);
        let px = 0, pz = (random(`hz${c}${k}`) - 0.5) * 0.1;
        for (let s = 1; s <= 16; s++) {
          const u = s / 16;
          const ang = a + jit * u;
          const x = Math.cos(ang) * l * u - Math.sin(ang) * Math.sin(u * fr + c) * wav * u;
          const zz = pz + Math.sin(ang) * l / 16 + Math.cos(ang) * (Math.sin(u * fr + c) - Math.sin((u - 1 / 16) * fr + c)) * wav * u;
          pts.push(px, 0, pz, x, 0, zz);
          px = x; pz = zz;
        }
      }
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  }, []);
  return (
    <group position={[from.x - 0.05, 0.004, from.z]} scale={[0.2 + 0.8 * grow, 1, 0.6 + 0.4 * grow]}>
      <lineSegments geometry={geo}><lineBasicMaterial color="#060504" transparent opacity={0.85} /></lineSegments>
      <mesh rotation={[-PI / 2, 0, 0]} position={[0.1, -0.001, 0]} scale={[1.5, 1, 1]}><circleGeometry args={[0.14, 24]} /><meshBasicMaterial color="#020101" transparent opacity={0.9} /></mesh>
    </group>
  );
};

const BawahKasur: React.FC<A> = ({ t, lt, cue, tall }) => {
  const tilt = interpolate(lt, [0, 2.2], [0, 1], ease);
  const eyes = after(t, cue("mata"), 1.6);
  const hand = after(t, cue("tangan"), 3.0);
  const kok = cue("bisik");
  const zoom = after(t, kok, 1.6);
  const blink = Math.floor(t * 30) % 97 < 3 ? 0.1 : 1;
  const head = useMemo(() => ({ p: new THREE.Vector3(-0.2, 0.15, -1.62), n: new THREE.Vector3(-0.3, 0.13, -1.62) }), []);
  const crawl = 0.28 * hand;
  const pose = (api: PoseApi) => {
    // propped on the elbows, head raised towards the light; the right arm slides out across the floor
    api.aim("Bip01_Spine2", "Bip01_Neck", [1, 0.1, 0]);
    api.aim("Bip01_Neck", "Bip01_Head", [1, 0.12, 0.05]);
    api.aim("Bip01_L_UpperArm", "Bip01_L_Forearm", [0.5, -0.6, 0.6]);
    api.aim("Bip01_L_Forearm", "Bip01_L_Hand", [1, -0.05, 0.25]);
    api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [0.6 + 0.4 * hand, -0.55 + 0.4 * hand, -0.45 + 0.25 * hand]);
    api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [1, -0.12, -0.1 * (1 - hand)]);
    api.aim("Bip01_R_Hand", "Bip01_R_Finger2", [1, -0.25, 0]);
    for (const s of ["L", "R"]) {
      api.aim(`Bip01_${s}_Thigh`, `Bip01_${s}_Calf`, [-1, -0.02, s === "L" ? 0.08 : -0.08]);
      api.aim(`Bip01_${s}_Calf`, `Bip01_${s}_Foot`, [-1, 0.05, 0]);
    }
    head.p.copy(api.at("Bip01_Head"));
    head.n.copy(api.at("Bip01_Neck"));
  };
  return (
    <>
      <World bg="#010102" near={1.2} far={7} />
      <HCam t={t} tall={tall} sway={0.3} fov={44}
        pos={mix(mix([1.6, 1.45, 0.2], [1.25, 0.13, -1.45], tilt), [0.55, 0.1, -1.55], zoom)}
        look={mix(mix([-0.8, 0.45, -1.6], [-0.6, 0.12, -1.62], tilt), [-0.3, 0.12, -1.65], zoom)} />
      <hemisphereLight args={["#2b3660", "#030303", 0.06]} />
      <NarRoom t={t} fan={0} light={0} moon={0.3} hh={2} mm={14} phone={0} cover="curled" dim={0.6} />
      {/* a cold patch of moonlight on the floor at the foot of the bed; under the bed it is black. Her hand slides out
          into the light; only a faint bounce reaches her face */}
      <spotLight position={[1.4, 2.6, -1.3]} angle={0.32} penumbra={0.9} color="#8aa2e8" intensity={26} distance={6} decay={1.4} target-position={[0.1, 0, -1.6]}
        castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} />
      <pointLight position={[0.25, 0.04, -1.62]} color="#9fb4f0" intensity={0.03 + 0.05 * hand} distance={0.8} decay={1.5} />
      <Avatar role="hantu" clip="f_idle_neutral_01" time={2} loop={false} position={[-2.0 + crawl, 0.11, -1.62]} rotation={PRONE} pose={pose}
        look={{ tint: "#b4bbc0" }} />
      <HairSpill from={head.p} grow={0.35 + 0.65 * after(t, cue("mata"), 3)} />
      <Later>{() => <WetHair head={headFrame(head.n, head.p, new THREE.Vector3(0.35, -1, 0))} style="face" len={0.6} floor={0} />}</Later>
      <Later>{() => [-0.032, 0.032].map((dz) => (
        <mesh key={dz} position={[head.p.x + 0.095, head.p.y + 0.035, head.p.z + dz]} scale={[1, blink, 1]}>
          <sphereGeometry args={[0.005, 8, 6]} /><meshBasicMaterial color="#dfe8d8" transparent opacity={eyes * 0.75} toneMapped={false} />
        </mesh>
      ))}</Later>
    </>
  );
};

// ---------------------------------------------------------------- the wall with the crack (room 7 behind it)
const Dinding: React.FC<A> = ({ t, lt, d, tall }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const pulse = 0.5 + 0.5 * Math.sin(t * 1.9) * Math.sin(t * 0.7 + 1);
  const wall = surface("plaster", "#9a9080", 1.4, 1.2);
  const pts = useMemo(() => {
    const out: { x: number; y: number; a: number; l: number }[] = [];
    let x = 0, y = -1.1;
    for (let i = 0; i < 16; i++) {
      const a = (random(`cr${i}`) - 0.5) * 1.3;
      const l = 0.14 + random(`cl${i}`) * 0.12;
      out.push({ x: x + Math.sin(a) * l / 2, y: y + Math.cos(a) * l / 2, a, l });
      x += Math.sin(a) * l;
      y += Math.cos(a) * l;
    }
    return out;
  }, []);
  return (
    <>
      <World bg="#030407" near={1} far={7} />
      <HCam t={t} tall={tall} sway={0.6} pos={mix([0.5, 0.1, 3.0], [0.06, 0.05, 0.85], push)} look={[0, 0, 0]} />
      <hemisphereLight args={["#2b3660", "#050505", 0.25]} />
      <spotLight position={[2.2, 0.8, 2.4]} angle={0.7} penumbra={1} color="#7f97ff" intensity={14} distance={8} target-position={[0, 0, 0]} />
      <Plane p={[0, 0, 0]} s={[6, 5]} mat={wall} />
      {pts.map((p, i) => (
        <group key={i}>
          <Box p={[p.x, p.y, 0.006]} s={[0.03, p.l, 0.01]} rot={[0, 0, -p.a]} c="#100c08" cast={false} />
          <Glow p={[p.x, p.y, 0.012]} s={[0.01, p.l * 0.9, 0.004]} rot={[0, 0, -p.a]} c="#ffb35c" o={0.25 + 0.7 * pulse} />
        </group>
      ))}
      <pointLight position={[0, 0, 0.25]} color="#ff9a4a" intensity={0.5 + 1.4 * pulse} distance={1.6} decay={1.4} />
      <Dust t={t} c={[0, 0, 0.5]} s={[1.5, 2, 0.8]} n={25} />
    </>
  );
};

// ---------------------------------------------------------------- doors and corridors
const Pintu7: React.FC<A> = ({ t, lt, d, k, cue, par, tall }) => {
  const melati = !!par.bunga;
  const lock = cue("gembok");
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const toLock = after(t, lock, 1.4);
  const wall = surface("plaster", "#a8a18e", 2, 1.4);
  const fl = useTileMat("teras7", "#8f8676", "#857c6c", "#3e3a33", [3, 2], 0.4);
  return (
    <>
      <World bg="#0a0c12" near={3} far={14} />
      <HCam t={t} tall={tall} sway={0.7} pos={mix(mix([0.6, 1.4, 4.2 - k * 0.3], [0.2, 1.3, 2.6], push), [0.7, 1.05, 1.0], toLock)} look={mix([0, 1.2, 0], [0.4, 0.98, 0], toLock)} tf={1.05} tlook={mix([0.05, 1.15, 0], [0.4, 0.98, 0], toLock)} />
      <hemisphereLight args={["#4b5a8a", "#0d0d0f", 0.55]} />
      <spotLight position={[-1.6, 3.0, 2.4]} angle={0.5} penumbra={0.8} color="#a9baff" intensity={70} distance={9} target-position={[0, 0.8, 0]}
        castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} />
      <Bulb p={[1.0, 2.5, 1.2]} i={0.5 + 0.15 * Math.sin(t * 9) * (random(`fl${Math.floor(t * 8)}`) > 0.8 ? 1 : 0)} c="#e3e88a" dist={7} cord={0.3} />
      <Plane p={[0, 1.6, -0.06]} s={[5, 3.2]} mat={wall} />
      <Plane p={[0, 0, 1.5]} s={[5, 4]} rot={[-PI / 2, 0, 0]} mat={fl} />
      <Door p={[0, 0, 0]} num={par.nomor ? String(par.nomor) : undefined} big lock={!!par.gembok} tint="#6e5238" />
      {[0, 1, 2, 3].map((i) => <Glow key={i} p={[-0.5 + i * 0.03, 2.0 - i * 0.02, 0.09]} s={[0.4 - i * 0.08, 0.003, 0.003]} rot={[0, 0, -0.6 + i * 0.4]} c="#cfcfcf" o={0.35} />)}
      <Dust t={t} c={[-0.3, 1.2, 0.8]} s={[1.6, 2, 1.2]} n={45} />
      {Array.from({ length: melati ? 14 : 9 }).map((_, i) => {
        const x = -0.45 + random(`fx${i}`) * 0.9;
        const zz = 0.25 + random(`fz${i}`) * 0.35;
        return (
          <group key={i} position={[x, 0.01, zz]} rotation={[0, random(`fr${i}`) * 6, 0]}>
            <Box p={[0, 0.005, 0]} s={[0.006, 0.006, 0.2]} c={melati ? "#4f7a3a" : "#5a4a30"} cast={false} />
            <mesh position={[0, 0.02, 0.1]} castShadow><sphereGeometry args={[melati ? 0.022 : 0.026, 10, 8]} /><M c={melati ? "#f4f1e6" : "#6e4a2e"} e={melati ? "#ffffff" : undefined} ei={melati ? 0.2 : 0} /></mesh>
          </group>
        );
      })}
    </>
  );
};

// the upstairs corridor: tiled floor, two-tone painted plaster, wooden doors, real fluorescent fixtures
type CorridorStyle = "kos" | "sekolah" | "rs";
// the corridor sets: "kos" (upstairs of the boarding house), "sekolah" (school at night: cream & green paint,
// classroom doors, windows onto the yard, a notice board), "rs" (hospital: pale green, handrail, a gurney)
const CSTYLE: Record<CorridorStyle, { tile: [string, string, string]; up: string; low: string; doors: string[]; door: string }> = {
  kos: { tile: ["#8b8270", "#7d7462", "#3b362e"], up: "#bdb59f", low: "#5f6e60", doors: ["1", "2", "3", "5", "6"], door: "#7a5a3e" },
  sekolah: { tile: ["#a19d92", "#97938a", "#55524a"], up: "#d8cfa9", low: "#3e6a55", doors: ["7A", "7B", "8A", "8B", "9A"], door: "#6b4c33" },
  rs: { tile: ["#c9cec9", "#bfc5c0", "#8a918c"], up: "#dfe6e1", low: "#86ad9e", doors: ["101", "102", "103", "104", "105"], door: "#cfd6d2" },
};
const Corridor: React.FC<{ lights: (i: number) => number; len?: number; endNum?: string; style?: CorridorStyle; endSign?: string }> = ({ lights, len = 16, endNum, style = "kos", endSign }) => {
  const C = CSTYLE[style];
  const fl = useTileMat(`lorong${style === "kos" ? "" : style}`, C.tile[0], C.tile[1], C.tile[2], [2, 14], 0.3);
  const upper = surface("plaster", C.up, 6, 1);
  const lower = surface("plaster", C.low, 6, 0.5);
  const L = len + 4;
  return (
    <group>
      <Plane p={[0, 0, -len / 2 + 2]} s={[2.4, L]} rot={[-PI / 2, 0, 0]} mat={fl} />
      <Plane p={[0, 2.8, -len / 2 + 2]} s={[2.4, L]} rot={[PI / 2, 0, 0]} mat={surface("plaster", "#55524b", 1, 6)} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Plane p={[s * 1.2, 1.9, -len / 2 + 2]} s={[L, 1.8]} rot={[0, -s * PI / 2, 0]} mat={upper} />
          <Plane p={[s * 1.2, 0.5, -len / 2 + 2]} s={[L, 1.0]} rot={[0, -s * PI / 2, 0]} mat={lower} />
          <Box p={[s * 1.19, 1.0, -len / 2 + 2]} s={[0.02, 0.03, L]} c="#3a3a30" cast={false} />
        </group>
      ))}
      <Plane p={[0, 1.4, -len]} s={[2.4, 2.8]} mat={upper} />
      <Door p={[0, 0, -len + 0.06]} num={endNum} big lock={!!endNum} tint="#6e5238" />
      {C.doors.map((n, i) => (style === "sekolah" && i % 2 ? null :
        <Door key={n} p={[i % 2 ? 1.17 : -1.17, 0, -2 - i * 2.6]} rot={i % 2 ? -PI / 2 : PI / 2} num={n} tint={C.door} />
      ))}
      {style === "sekolah" ? (
        <>
          {/* windows onto the dark schoolyard on the right, a notice board on the left */}
          {[0, 1, 2, 3].map((i) => <Window key={i} p={[1.17, 1.55, -3.5 - i * 3.0]} rot={-PI / 2} w={1.5} h={1.0} glow="#141d33" gi={1} />)}
          <Box p={[-1.18, 1.5, -6.8]} s={[0.03, 0.8, 1.4]} c="#8a6a45" />
          {Array.from({ length: 7 }).map((_, i) => <Box key={i} p={[-1.16, 1.3 + (i % 2) * 0.32, -7.3 + i * 0.16]} s={[0.01, 0.22, 0.15]} c={["#efe9d8", "#e8d9a8", "#f2f2f2"][i % 3]} rot={[random(`nb${i}`) * 0.2 - 0.1, 0, 0]} cast={false} />)}
        </>
      ) : null}
      {style === "rs" ? (
        <>
          {[-1, 1].map((s) => <Box key={s} p={[s * 1.15, 0.92, -len / 2 + 2]} s={[0.05, 0.05, len + 3]} c="#b9c2bf" />)}
          {/* an empty hospital bed on wheels against the wall, half way down */}
          <group position={[-0.62, 0, -7.4]}>
            <Box p={[0, 0.62, 0]} s={[0.78, 0.14, 1.95]} c="#e9ece8" r={0.6} />
            <Box p={[0, 0.5, 0]} s={[0.82, 0.05, 2.0]} c="#9aa3a6" m={0.6} />
            {[-0.36, 0.36].map((x) => [-0.9, 0.9].map((z) => <group key={`${x}${z}`}><Box p={[x, 0.28, z]} s={[0.035, 0.46, 0.035]} c="#9aa3a6" m={0.6} /><mesh position={[x, 0.06, z]} rotation={[0, 0, PI / 2]}><cylinderGeometry args={[0.05, 0.05, 0.04, 12]} /><M c="#222" /></mesh></group>))}
            <Box p={[0, 0.85, -0.97]} s={[0.82, 0.5, 0.04]} c="#9aa3a6" m={0.6} />
            <Box p={[0.05, 0.72, 0.35]} s={[0.7, 0.05, 0.9]} c="#cfe0e6" r={0.9} rot={[0, 0.04, 0]} />
          </group>
        </>
      ) : null}
      {endSign ? <Plate text={endSign} p={[0, 2.38, -len + 0.08]} w={1.5} h={0.24} font={26} bg={style === "rs" ? "#e8efe9" : "#d8c9a0"} fg="#1b2a22" /> : null}
      {Array.from({ length: 5 }).map((_, i) => {
        const Lt = lights(i);
        return (
          <group key={i} position={[0, 2.79, -1 - i * 3.2]}>
            <group rotation={[0, PI / 2, 0]}><Prop id="mounted_fluorescent_lights" node="mounted_fluorescent_lights_d" glow={Lt * 3.5} glowColor="#eaf6ff" shadow={false} /></group>
            <pointLight position={[0, -0.25, 0]} color="#dcefff" intensity={Lt * 7} distance={6.5} decay={1.6} />
          </group>
        );
      })}
    </group>
  );
};

const Lorong: React.FC<A> = ({ t, lt, d, cue, par, sc, tall, P }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const dekat = after(t, cue("dekat"), 3);
  const off = t >= cue("padam");
  const lights = (i: number) => {
    if (off) {
      const g0 = P.beats.glimpses.find((x) => t >= x.t && t < x.t + x.d);
      return g0 ? (i === 1 || i === 2 ? 0.35 : 0.12) * (random(`gl${Math.floor(t * 40)}`) > 0.25 ? 1 : 0.3) : 0;
    }
    const f = P.beats.flicks.find((x) => t >= x.t && t < x.t + x.d);
    if (f) return i % 2 ? 0.05 : 0.2;
    return 0.9 + 0.1 * Math.sin(t * 50 + i);
  };
  // in the dark the dead tubes stutter on for a moment now and then; only then is she there, a little closer each time
  const gl = off ? P.beats.glimpses.find((x) => t >= x.t && t < x.t + x.d) : undefined;
  return (
    <>
      <World bg="#030406" near={3} far={off ? 13 : 20} />
      <HCam t={t} tall={tall} sway={1} pos={mix([0, 1.6, 2.5], [0, 1.55, -3.0 - dekat * 1.5], push)} look={[0, 1.35, -16]} tf={1} tfov={58} />
      <hemisphereLight args={["#2b3660", "#050505", off ? 0.35 : 0.22]} />
      <Corridor lights={lights} endNum={par.nomor_ujung ? String(par.nomor_ujung) : undefined} style={sc.id === "lorong_sekolah" ? "sekolah" : sc.id === "lorong_rs" ? "rs" : "kos"}
        endSign={par.papan_ujung ? String(par.papan_ujung) : undefined} />
      <Window p={[-1.17, 1.6, -13.5]} rot={PI / 2} w={1.0} h={1.1} glow="#334a86" gi={1} />
      <spotLight position={[-2.5, 2.3, -13.5]} angle={0.75} penumbra={0.8} color="#8aa0ff" intensity={off ? 170 : 20} distance={16} target-position={[0.5, 0.5, -11]}
        castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} />
      {off ? <pointLight position={[0, 2.2, -1]} color="#5d70b8" intensity={2.5} distance={9} decay={1.2} /> : null}
      {gl ? <Ghost t={t} position={[0.1, 0, gl.z]} yaw={0} /> : null}
    </>
  );
};

const LorongLari: React.FC<A> = ({ t, cue, tall, P }) => {
  const R = P.beats.run ?? { t0: 0, t1: 1 };
  const rm = clipMeta("m_run_neutral");
  const runZ = 1.2 - (Math.min(Math.max(t, R.t0), R.t1) - R.t0) * rm.speed;
  const arrive = after(t, R.t1, 0.35);
  const bang = P.beats.bangs.find((x) => t >= x && t < x + 0.2);
  const kick = bang !== undefined ? Math.exp(-(t - bang) * 22) : 0;
  const lights = (i: number) => (random(`ll${i}${Math.floor(t * 12)}`) > 0.82 ? 0.1 : 1);
  const shift = after(t, cue("redup"), 1.5);
  // knock clip time: each burst plays the clip's hit section so its first hit lands on the burst's first bang;
  // before/between bursts the clip holds just before its first hit
  const km = clipMeta("m_knock_door");
  const h0 = km.hits ? km.hits[0] : 2.93;
  const pound = P.beats.pound;
  const gi = pound.filter((x) => t >= x - 0.6).length - 1;
  const kt = gi < 0 ? h0 - 0.6 : Math.min(h0 + (t - pound[gi]), 4.6);
  const doorX = 1.17, doorZ = -9.8;
  const standZ = lerp(runZ, doorZ, arrive);
  const camRun: V3 = [0.25, 1.62, runZ + 2.3];
  const camDoor: V3 = [-0.75, 1.5, doorZ + 1.7];
  return (
    <>
      <World bg="#020305" near={2.5} far={14} />
      <HCam t={t} tall={tall} sway={1.2} shake={(t < R.t1 ? 0.05 : 0) + kick * 0.08} fov={46}
        pos={mix(camRun, camDoor, arrive)} look={mix([0, 1.3, runZ - 6], [doorX, 1.2, doorZ], arrive)} tf={1} tfov={60} tlook={mix([0, 1.15, runZ - 6], [doorX - 0.45, 1.15, doorZ], arrive)} />
      <hemisphereLight args={["#2b3660", "#050505", 0.3 * (1 - shift * 0.5)]} />
      <Corridor lights={(i) => lights(i) * (1 - shift * 0.8)} endNum={P.beats.muncul ? undefined : "7"} />
      <Avatar role="narator" clip="m_run_neutral" time={Math.max(0, t - R.t0)} clip2="m_knock_door" time2={kt} mix={arrive}
        position={[lerp(0, doorX - 0.62, arrive), 0, standZ]} rotation={[0, lerp(PI, PI / 2, arrive), 0]} />
    </>
  );
};

const PintuKamar: React.FC<A> = ({ t, lt, d, tall, P, cue, par }) => {
  const knock = P.beats.knocks.find((x) => t >= x && t < x + 0.25);
  const kick = knock !== undefined ? Math.exp(-(t - knock) * 25) : 0;
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const ingat = cue("dengar");
  // two still feet in the strip of light under the door: always (first story), or from the first knock / the "kaki" beat
  const kakiAt = Math.min(cue("kaki_bawah_pintu"), P.beats.knocks.length ? P.beats.knocks[0] : NEVER);
  const feet = par.kaki === "selalu" ? 1 : interpolate(t, [kakiAt, kakiAt + 0.5], [0, 1], clamp);
  const low = after(t, cue("kaki_bawah_pintu"), 2.2);
  // "muncul": a whip pan off the door to the corner of the room — she is already inside
  const turn = after(t, cue("muncul") - 0.12, 0.22);
  const listen = t >= ingat;
  const shiftW = Math.sin(t * 0.9) * 0.008;
  const wall = surface("plaster", "#bfb59c", 2, 1.4);
  const fl = useTileMat("kamar", "#cbbfa6", "#c3b69c", "#6d6352", [5, 5], 0.35);
  return (
    <>
      <World bg="#030406" near={2} far={10} />
      <HCam t={t} tall={tall} sway={0.5} shake={kick * 0.05}
        pos={listen ? mix([-0.9, 1.45, 2.6], [-0.6, 1.3, 2.1], c01((t - ingat) / 6)) : mix(mix(mix([0.6, 0.95, 3.0], [0.2, 0.42, 1.6], push), [0.12, 0.2, 1.05], low), [0.55, 1.25, 1.9], turn)}
        look={listen ? [0.1, 1.0, 0] : mix(mix(mix([0, 0.7, 0], [0, 0.1, 0], push), [0, 0.04, 0], low), [-1.0, 1.15, 0.3], turn)} />
      <hemisphereLight args={["#3b4a80", "#070707", 0.7]} />
      <pointLight position={[-2, 1.8, 2.5]} color="#7f97ff" intensity={18} distance={8} decay={1.2} />
      <Plane p={[0, 1.4, -0.06]} s={[5, 2.8]} mat={wall} />
      <Plane p={[0, 0, 1.5]} s={[5, 4]} rot={[-PI / 2, 0, 0]} mat={fl} />
      <group position={[0, 0, kick * 0.025]} rotation={[0, 0, kick * 0.01]}>
        <Door p={[0, 0.03, 0]} tint="#6e5238" />
      </group>
      {/* corridor light under the door, broken by two still feet; their shadows stretch into the room */}
      <Glow p={[0, 0.016, 0.05]} s={[0.84, 0.028, 0.01]} c="#dfe8ff" o={1} />
      {feet > 0.01 ? [-0.11, 0.11].map((x) => <Box key={x} p={[x + shiftW, 0.016, 0.058]} s={[0.1, 0.03, 0.008]} c="#000" cast={false} />) : null}
      <mesh position={[0, 0.003, 0.32]} rotation={[-PI / 2, 0, 0]}>
        <planeGeometry args={[0.84, 0.55]} />
        <meshBasicMaterial color="#9fb2e6" transparent opacity={0.3} toneMapped={false} />
      </mesh>
      {feet > 0.01 ? [-0.11, 0.11].map((x) => (
        <mesh key={x} position={[x * 1.6 + shiftW, 0.004, 0.36]} rotation={[-PI / 2, 0, x * 0.9]}>
          <planeGeometry args={[0.1, 0.6]} /><meshBasicMaterial color="#000" transparent opacity={0.6 * feet} />
        </mesh>
      )) : null}
      <Phone p={[-1.3, 0.01, 1.6]} on={0.6} />
      {listen ? <Avatar role="narator" clip="m_listen_door" time={t - ingat} loop={false} position={[0.1, 0, 0.55]} rotation={[0, PI, 0]} /> : null}
    </>
  );
};

// ---------------------------------------------------------------- window 7 across the yard: a woman's shadow on a lit curtain
// Layers behind the glass, back to front: the lamp-lit back of the room (warm glow, hot spot where the lamp is), the
// woman herself as a pure black silhouette (the real avatar, side-on, long hair, rocking a hanging cloth cradle), and
// a thin translucent curtain in front of her. Seen through the curtain she reads exactly like a shadow cast on it.
const Jendela7: React.FC<A> = ({ t, lt, d, k, cue, par, tall, P }) => {
  const lit = after(t, Math.min(cue("nyala"), cue("bayangan")), 1.5);
  const sil = after(t, cue("bayangan"), 1.2);
  const ang = swingAngle(P, "jendela7", k, t);
  const sw = par.ayun ? P.beats.swings.find((x) => x.id === "jendela7" && x.k === k) : undefined;
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const glowTex = useTex("lamp7", (g, W, H) => {
    const gr = g.createRadialGradient(W * 0.68, H * 0.42, 10, W * 0.6, H * 0.5, W * 0.75);
    gr.addColorStop(0, "#fff0c8");
    gr.addColorStop(0.25, "#ffb86a");
    gr.addColorStop(0.7, "#a5531c");
    gr.addColorStop(1, "#3a1606");
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }, 256, 256);
  const voile = useTex("voile", (g, W, H) => {
    g.fillStyle = "#e8c9a0";
    g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 2) {
      const f = 0.5 + 0.5 * Math.sin(x * 0.09) * Math.sin(x * 0.023 + 1);
      g.fillStyle = `rgba(60,30,10,${0.05 + 0.22 * f})`;
      g.fillRect(x, 0, 2, H);
    }
  }, 512, 64);
  const curtainGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.56, 1.38, 60, 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 26) * 0.01);
    g.computeVertexNormals();
    return g;
  }, []);
  const wallM = surface("plaster", "#6a675f", 3, 2);
  const pose = (api: PoseApi) => {
    // side-on, the right hand on the sling, following its swing; head bowed towards it
    const ph = sw ? Math.sin(((t - sw.t0) / sw.p) * PI * 2) : 0;
    api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [-0.55 - 0.2 * ph, -0.55, 0.05]);
    api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [-1, 0.05 + 0.1 * ph, 0]);
    api.aim("Bip01_L_UpperArm", "Bip01_L_Forearm", [-0.35, -0.8, 0.1]);
    api.aim("Bip01_L_Forearm", "Bip01_L_Hand", [-0.9, 0.2, 0.1]);
    api.aim("Bip01_Neck", "Bip01_Head", [-0.4, 1, 0]);
  };
  return (
    <>
      <World bg="#040509" near={4} far={22} />
      <HCam t={t} tall={tall} sway={0.35} fov={26} pos={mix([0, 1.7, 3.0], [0, 1.95, 1.4], push)} look={[0, 2.4, -6]} tf={0.88} tfov={30} />
      <hemisphereLight args={["#3b4f86", "#0b0b12", 0.35]} />
      <directionalLight position={[-6, 9, 5]} color="#7f97ff" intensity={0.7} />
      {/* our own curtains in the foreground, a gap in the middle */}
      {[-1, 1].map((s) => <Curtain key={s} p={[s * 0.95, 1.9, 0.3]} w={1.5} h={3.6} c="#1d2030" o={1} />)}
      <group position={[0, 0, -6]}>
        {/* wall with the window opening (x ±0.93, y 1.62–3.18) */}
        <Plane p={[-2.965, 2.4, 0]} s={[4.07, 6]} mat={wallM} />
        <Plane p={[2.965, 2.4, 0]} s={[4.07, 6]} mat={wallM} />
        <Plane p={[0, 0.81, 0]} s={[1.86, 1.62]} mat={wallM} />
        <Plane p={[0, 4.29, 0]} s={[1.86, 2.22]} mat={wallM} />
        {/* window frame, mullion, sill, a little roof edge above */}
        <Box p={[0, 1.66, 0.08]} s={[1.9, 0.07, 0.18]} c="#2a2118" />
        <Box p={[0, 3.14, 0.05]} s={[1.86, 0.08, 0.1]} c="#1b1510" />
        {[-0.89, 0.89].map((x) => <Box key={x} p={[x, 2.4, 0.05]} s={[0.08, 1.56, 0.1]} c="#1b1510" />)}
        <Box p={[0, 2.4, 0.06]} s={[0.045, 1.48, 0.05]} c="#1b1510" />
        <Box p={[0, 3.6, 0.35]} s={[10, 0.08, 0.8]} c="#2a1813" rot={[0.15, 0, 0]} />
        {/* the voile curtain just behind the glass */}
        <mesh geometry={curtainGeo} position={[0, 2.4, 0.02]}>
          <meshBasicMaterial map={voile} color={new THREE.Color("#c99868").multiplyScalar(0.35 + 0.65 * lit)} transparent opacity={0.5} toneMapped={false} />
        </mesh>
        {/* her, as a black shape, 20 cm behind it */}
        <group position={[0, 0, -0.22]} visible={sil > 0.01}>
          <Ghost t={t} position={[0.22, 1.02, 0]} yaw={-PI / 2} pose={pose} silhouette />
          <group position={[-0.42, 3.3, 0]} rotation={[0, 0, ang]} visible={!!par.ayun}>
            <mesh position={[0, -0.5, 0]}><cylinderGeometry args={[0.008, 0.008, 1.0, 6]} /><meshBasicMaterial color="#000" /></mesh>
            <mesh position={[0, -1.12, 0]} scale={[1, 0.55, 0.5]}><sphereGeometry args={[0.24, 16, 12, 0, PI * 2, PI * 0.45, PI * 0.55]} /><meshBasicMaterial color="#000" side={THREE.DoubleSide} /></mesh>
            <mesh position={[0, -0.92, 0]}><coneGeometry args={[0.23, 0.42, 14, 1, true]} /><meshBasicMaterial color="#000" side={THREE.DoubleSide} /></mesh>
          </group>
        </group>
        {/* the lamp-lit room behind her */}
        <mesh position={[0, 2.4, -0.6]}><planeGeometry args={[2.4, 2.0]} /><meshBasicMaterial map={glowTex} color={new THREE.Color("#ffffff").multiplyScalar(0.08 + 0.92 * lit)} toneMapped={false} /></mesh>
        <pointLight position={[0, 2.4, 0.5]} color="#ff9a4a" intensity={2.2 * lit} distance={4} decay={1.5} />
      </group>
      <Box p={[0, -0.05, -2]} s={[12, 0.1, 10]} c="#141418" />
      <Rain t={t} c={[0, 0, -2.5]} w={5} dz={4} n={110} o={0.16} />
    </>
  );
};

// ---------------------------------------------------------------- daytime porch, kitchen, night porch
const Porch: React.FC<{ night?: boolean }> = ({ night }) => {
  const wall = surface("plaster", night ? "#6f6a5e" : "#cfc4a8", 4, 1.6);
  const fl = useTileMat(night ? "terasN" : "teras", night ? "#6a6256" : "#b4a690", night ? "#625a4e" : "#a99b84", night ? "#2d2924" : "#5d5446", [4, 2.4], 0.4);
  const pillar = surface("plaster", night ? "#5f5a50" : "#bdb299", 0.5, 2);
  return (
    <>
      <Box p={[0, -0.05, 0]} s={[14, 0.1, 12]} c={night ? "#26241f" : "#7d756a"} />
      <Plane p={[0, 0.161, -0.8]} s={[8, 3]} rot={[-PI / 2, 0, 0]} mat={fl} />
      <Box p={[0, 0.08, -0.8]} s={[8, 0.16, 3]} c={night ? "#3d3832" : "#93897a"} />
      <Plane p={[0, 1.7, -2.3]} s={[8, 3.4]} mat={wall} />
      {[-2.5, 0.0, 2.5].map((x, i) => <Door key={i} p={[x, 0.16, -2.28]} num={`${i + 1}`} tint={night ? "#5a4632" : "#8a6a4a"} />)}
      {[-3.6, 3.6].map((x) => <Box key={x} p={[x, 1.6, 0.5]} s={[0.2, 3.2, 0.2]} mat={pillar} />)}
      <Box p={[0, 3.3, -0.7]} s={[8.4, 0.1, 3.6]} c={night ? "#2a1813" : "#6e3b2c"} rot={[0.12, 0, 0]} />
    </>
  );
};

const IbuKos: React.FC<A> = ({ t, lt, d, k, cue, tall }) => {
  const pale = after(t, cue("pucat"), 1.6);
  const stop = cue("gugup");
  const nervous = after(t, stop, 1.2);
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const warm = new THREE.Color("#ffe2b8").lerp(new THREE.Color("#9eb2d8"), pale);
  // she holds a lidi broom upright beside her; the handle runs from her fist down to the floor
  const hand = useMemo(() => new THREE.Vector3(), []);
  const pose = (api: PoseApi) => {
    api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [0.3, -1, 0.15]);
    api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [0.25, 0.35, 0.9]);
    hand.copy(api.at("Bip01_R_Hand"));
    waist.copy(api.at("Bip01_Spine1"));
  };
  const waist = useMemo(() => new THREE.Vector3(), []);
  const footOf = () => new THREE.Vector3(hand.x + 0.22, 0.2, hand.z + 0.18);
  return (
    <>
      <World bg={pale > 0.5 ? "#5a6478" : "#a9b4b8"} near={10} far={40} />
      <HCam t={t} tall={tall} sway={0.5} fov={38}
        pos={mix(k === 0 ? [2.4, 1.65, 4.6] : [1.9, 1.6, 4.2], k === 0 ? [1.6, 1.55, 3.4] : [2.6, 1.35, 3.0], k === 0 ? push * 0.6 : Math.max(push * 0.4, pale))}
        look={mix([-0.2, 1.1, -0.4], [-0.3, 1.05, -0.2], k === 0 ? push * 0.6 : pale)} tf={0.78} tlook={[-0.3, 1.0, -0.2]} />
      <hemisphereLight args={[warm, "#6d6256", 1.7 - 1.0 * pale]} />
      <directionalLight position={[-5, 2, 0.5]} color="#9fb2d8" intensity={1.6 * pale} />
      <directionalLight position={[5, 7, 6]} color={warm} intensity={3.6 - 2.4 * pale} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-0.0005} />
      <Porch />
      <Window p={[1.25, 1.7, -2.26]} w={1.1} h={0.9} glow="#3a3a36" curtain="#8a6a6a" />
      <Box p={[2.6, 0.71, 0.2]} s={[1.4, 0.05, 0.7]} mat={surface("wood", "#a07850", 1, 0.5)} />
      {[-0.6, 0.6].map((x) => [-0.3, 0.3].map((zz) => <Box key={`${x}${zz}`} p={[2.6 + x, 0.43, 0.2 + zz]} s={[0.05, 0.55, 0.05]} mat={surface("wood", "#8a6440", 0.3, 1)} />))}
      {[0, 1, 2, 3].map((i) => <mesh key={i} position={[2.1 + i * 0.32, 0.87, 0.2]} castShadow><cylinderGeometry args={[0.09, 0.09, 0.26, 16]} /><M c={["#d9b45a", "#a8c07a", "#d77a5a", "#c9c2b5"][i]} o={0.85} r={0.25} /></mesh>)}
      <Avatar role="ibu" clip="f_idle_neutral_01" time={t} clip2="f_idle_nervous_03" time2={Math.max(0, t - stop)} mix={nervous} position={[-0.3, 0.16, -0.2]} rotation={[0, 0.45, 0]} pose={pose}
        look={{ tint: `#${new THREE.Color("#ffffff").lerp(new THREE.Color("#d8dde4"), pale).getHexString()}` }} />
      <Later>{() => <DasterSkirt waist={waist} floor={0.16} yaw={0.45} t={t} />}</Later>
      <Later>{() => {
        const foot = footOf();
        return (
          <>
            <Stick a={new THREE.Vector3(hand.x, hand.y + 0.12, hand.z)} b={foot} r={0.011} c="#8a6a3a" />
            {/* the lidi bundle: a fan of thin palm ribs tied at the bottom of the handle */}
            {Array.from({ length: 22 }).map((_, i) => {
              const tip = new THREE.Vector3(foot.x + 0.1 + (i / 21 - 0.5) * 0.28, 0.165, foot.z + 0.12 + Math.sin(i * 1.7) * 0.05);
              return <Stick key={i} a={new THREE.Vector3(foot.x, foot.y + 0.04, foot.z)} b={tip} r={0.0025} c="#b59a5a" />;
            })}
          </>
        );
      }}</Later>
      {[-3.0, -2.4].map((x, i) => (
        <group key={x} position={[x, 0.16, 0.6]}>
          <mesh position={[0, 0.18, 0]} castShadow><cylinderGeometry args={[0.18, 0.13, 0.36, 16]} /><M c="#8f4e33" /></mesh>
          {Array.from({ length: 9 }).map((_, j) => (
            <mesh key={j} position={[Math.sin(j * 2.4) * 0.1, 0.5 + (j % 3) * 0.08, Math.cos(j * 2.4) * 0.1]} rotation={[Math.cos(j * 2.4) * 0.6, 0, -Math.sin(j * 2.4) * 0.6]} castShadow>
              <planeGeometry args={[0.09, 0.42 + i * 0.05]} /><meshStandardMaterial color="#4f6b3a" side={THREE.DoubleSide} roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
};

const Teras: React.FC<A> = ({ t, lt, d, cue, tall }) => {
  const bayu = after(t, cue("fokus"), 2.5);
  const push = interpolate(lt, [0, d], [0, 1], ease);
  return (
    <>
      <World bg="#b5bec2" near={10} far={40} />
      <HCam t={t} tall={tall} sway={0.5} fov={38} pos={mix(mix([0.6, 1.6, 5.6], [0.3, 1.5, 4.6], push), [-0.4, 1.45, 3.2], bayu * 0.6)} look={mix([0, 0.95, -0.8], [-0.8, 1.0, -0.8], bayu * 0.6)} />
      <hemisphereLight args={["#fff1d6", "#7a6d5c", 1.7]} />
      <directionalLight position={[4, 7, 6]} color="#ffe2b0" intensity={3.6} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-0.0005} />
      <Porch />
      <Prop id="plastic_monobloc_chair_01" position={[-0.95, 0.16, -1.05]} rotation={[0, 0.45, 0]} tint="#2f5d8a" />
      <Prop id="plastic_monobloc_chair_01" position={[1.0, 0.16, -1.15]} rotation={[0, -0.45, 0]} tint="#b03a3a" />
      <Avatar role="bayu" clip="m_sit_chair_idle_look_around" time={t} position={[-0.95, 0.16, -1.05]} rotation={[0, 0.45, 0]} />
      <Avatar role="sari" clip="f_sit_chair_breathe_01" time={t + 3} position={[1.0, 0.16, -1.15]} rotation={[0, -0.45, 0]} />
      <Box p={[0.1, 0.4, -1.2]} s={[0.5, 0.05, 0.5]} mat={surface("wood", "#a07850", 0.5, 0.5)} />
      {[-0.2, 0.2].map((x) => [-0.2, 0.2].map((zz) => <Box key={`${x}${zz}`} p={[0.1 + x, 0.28, -1.2 + zz]} s={[0.04, 0.24, 0.04]} c="#5a3f29" />))}
      <mesh position={[0.05, 0.47, -1.15]} castShadow><cylinderGeometry args={[0.035, 0.03, 0.09, 16]} /><M c="#e8e2d4" r={0.3} /></mesh>
      <Box p={[-2.6, 0.31, 0.6]} s={[0.6, 0.3, 0.4]} c="#5b6a7a" />
    </>
  );
};

const Dapur: React.FC<A> = ({ t, lt, cue, tall }) => {
  const hands = after(t, cue("gemetar"), 1.2);
  const push = interpolate(lt, [0, 5], [0, 1], ease);
  const wall = surface("plaster", "#c9d2c6", 2, 1.2);
  const tm = useTileMat("dapurW", "#e8e6df", "#e8e6df", "#a9a59a", [8, 2], 0.2);
  const fm = useTileMat("dapurF", "#9c9384", "#938a7b", "#4f4a40", [4, 4], 0.4);
  const cup = useMemo(() => new THREE.Vector3(0, 0.85, 0.1), []);
  const amp = 0.012 + 0.03 * hands;
  const pose = (api: PoseApi, tt: number) => {
    // both forearms forward onto the table, hands meeting round the glass; the tremble lives only in the hands
    const tr = (s: number) => amp * (Math.sin(tt * 43 + s) + 0.6 * Math.sin(tt * 61 + s * 2));
    api.aim("Bip01_L_UpperArm", "Bip01_L_Forearm", [0.16, -0.9, 0.38]);
    api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [-0.16, -0.9, 0.38]);
    api.aim("Bip01_L_Forearm", "Bip01_L_Hand", [-0.48, -0.26, 0.84]);
    api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [0.48, -0.26, 0.84]);
    api.twist("Bip01_L_Hand", tr(3), 0, tr(4));
    api.twist("Bip01_R_Hand", tr(5), 0, tr(6));
    api.aim("Bip01_Neck", "Bip01_Head", [0, 1, 0.3]);
    cup.copy(api.at("Bip01_L_Hand")).add(api.at("Bip01_R_Hand")).multiplyScalar(0.5);
  };
  return (
    <>
      <World bg="#9aa3a4" near={6} far={25} />
      <HCam t={t} tall={tall} sway={0.35} fov={34} pos={mix(mix([2.4, 1.6, 2.6], [2.0, 1.5, 2.2], push), [0.85, 0.98, 0.8], hands)} look={mix([0, 0.95, -0.3], [0.0, 0.76, 0.08], hands)} tfov={hands > 0.5 ? 40 : 50} tpos={mix([1.6, 1.55, 1.9], [0.75, 1.2, 0.85], hands)} tlook={mix([0, 0.85, -0.25], [0.08, 0.78, 0.12], hands)} />
      <hemisphereLight args={["#e8eef0", "#6a6258", 1.3]} />
      <directionalLight position={[-3, 5, -4]} color="#fff0d8" intensity={3.2} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4} shadow-bias={-0.0005} />
      <Plane p={[0, 0, 0]} s={[5, 5]} rot={[-PI / 2, 0, 0]} mat={fm} />
      <Plane p={[0, 1.4, -2.5]} s={[5, 2.8]} mat={wall} />
      <Plane p={[0, 0.6, -2.49]} s={[5, 1.2]} mat={tm} />
      <Plane p={[-2.5, 1.4, 0]} s={[5, 2.8]} rot={[0, PI / 2, 0]} mat={wall} />
      <Window p={[-0.8, 1.75, -2.47]} w={1.4} h={0.9} glow="#e6eeee" />
      <pointLight position={[-0.8, 1.75, -2.2]} color="#e8f0f0" intensity={4} distance={5} />
      <Box p={[0, 0.45, -2.1]} s={[4.6, 0.9, 0.7]} mat={surface("wood", "#8a7050", 2, 0.5)} />
      <Box p={[0, 0.92, -2.1]} s={[4.7, 0.05, 0.75]} c="#b7b0a2" r={0.3} />
      <Box p={[1.3, 0.98, -2.1]} s={[0.7, 0.08, 0.45]} c="#2c2c2c" r={0.4} />
      <group position={[1.15, 1.13, -2.1]}>
        <mesh castShadow><cylinderGeometry args={[0.11, 0.15, 0.22, 24]} /><M c="#b8bcc0" m={0.6} r={0.3} /></mesh>
        <mesh position={[0.16, 0.04, 0]} rotation={[0, 0, -0.9]}><cylinderGeometry args={[0.018, 0.028, 0.18, 12]} /><M c="#b8bcc0" m={0.6} r={0.3} /></mesh>
      </group>
      {Array.from({ length: 10 }).map((_, i) => {
        const ph = (t * 0.6 + i / 10) % 1;
        return <mesh key={i} position={[1.3 + ph * 0.15 + Math.sin(t + i) * 0.03, 1.2 + ph * 0.7, -2.1]}><sphereGeometry args={[0.04 + ph * 0.07, 10, 8]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.12 * (1 - ph)} /></mesh>;
      })}
      {/* Sari at the table on a plastic chair, both hands round a glass of tea */}
      <Box p={[0, 0.74, 0.25]} s={[1.3, 0.04, 0.75]} mat={surface("wood", "#9a7a56", 1, 0.6)} />
      {[-0.6, 0.6].map((x) => [-0.32, 0.32].map((zz) => <Box key={`${x}${zz}`} p={[x, 0.36, 0.25 + zz]} s={[0.045, 0.72, 0.045]} c="#5a3f29" />))}
      <Prop id="plastic_monobloc_chair_01" position={[0, 0, -0.3]} tint="#3b6e5a" />
      <Avatar role="sari" clip="f_sit_chair_breathe_01" time={t} position={[0, 0, -0.3]} pose={pose} />
      <Later>{() => (
        <group position={[cup.x, 0.76, cup.z + 0.075]}>
          <mesh position={[0, 0.05, 0]} castShadow><cylinderGeometry args={[0.034, 0.028, 0.1, 20, 1, true]} /><meshStandardMaterial color="#ddeeff" transparent opacity={0.35} roughness={0.05} side={THREE.DoubleSide} /></mesh>
          <mesh position={[0, 0.035, 0]}><cylinderGeometry args={[0.031, 0.027, 0.07, 20]} /><meshStandardMaterial color="#7a3a10" roughness={0.15} transparent opacity={0.85} /></mesh>
        </group>
      )}</Later>
    </>
  );
};

const TerasMalam: React.FC<A> = ({ t, lt, d, k, tall }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const flick = random(`tm${Math.floor(t * 10)}`) > 0.95 ? 0.6 : 1;
  return (
    <>
      <World bg="#06080d" near={5} far={22} />
      <HCam t={t} tall={tall} sway={0.6} fov={38}
        pos={mix(k === 0 ? [-1.2, 1.6, 3.3] : [0.9, 1.5, 2.3], k === 0 ? [-0.95, 1.5, 2.7] : [0.7, 1.42, 1.9], push)}
        look={k === 0 ? [0.15, 0.85, -1.0] : [-0.75, 0.95, -1.2]} />
      <hemisphereLight args={["#3b4f86", "#0b0b12", 0.15]} />
      <Porch night />
      <Bulb p={[-0.7, 2.5, -2.12]} i={1.7 * flick} c="#ffc070" dist={7} cord={0.4} shadow />
      <pointLight position={[1.5, 1.2, 1.5]} color="#3b4f86" intensity={1.2} distance={6} decay={1.5} />
      {Array.from({ length: 5 }).map((_, i) => <Glow key={i} p={[-0.35 + Math.sin(t * 3 + i * 2) * 0.25, 2.5 + Math.cos(t * 4 + i) * 0.15, -2.0 + Math.sin(t * 2.3 + i) * 0.12]} s={[0.012, 0.012, 0.012]} c="#e0d6b0" />)}
      <Prop id="plastic_monobloc_chair_01" position={[-0.85, 0.16, -1.3]} rotation={[0, 0.5, 0]} tint="#2f5d8a" />
      <Avatar role="bayu" clip={k === 1 ? "m_sit_chair_breathe_01" : "m_sit_chair_idle_look_around"} time={t} position={[-0.85, 0.16, -1.3]} rotation={[0, 0.5, 0]} />
      <Prop id="plastic_monobloc_chair_01" position={[0.85, 0.16, -1.4]} rotation={[0, -0.5, 0]} tint="#b03a3a" />
      <Avatar role="sari" clip="f_sit_chair_breathe_01" time={t + 5} position={[0.85, 0.16, -1.4]} rotation={[0, -0.5, 0]} />
      <Prop id="plastic_monobloc_chair_01" position={[0.8, 0.16, 0.35]} rotation={[0, PI - 0.55, 0]} tint="#2a8a5a" />
      <Avatar role="narator" clip="m_sit_chair_breathe_01" time={t + 2} position={[0.8, 0.16, 0.35]} rotation={[0, PI - 0.55, 0]} />
      <Rain t={t} c={[0, 0, 3.5]} w={10} dz={3} n={120} o={0.22} />
    </>
  );
};

// ---------------------------------------------------------------- room 7, two years ago (flashback) and now
const Room7: React.FC<{ warm: boolean; dim?: number }> = ({ warm, dim = 1 }) => {
  const wall = surface("plaster", `#${new THREE.Color(warm ? "#b49a78" : "#8a8a92").multiplyScalar(dim).getHexString()}`, 2, 1.4);
  const fm = useTileMat(warm ? "k7w" : "k7c", warm ? "#9a8668" : "#6a6662", warm ? "#927e60" : "#625e5a", "#3a3228", [5, 5], 0.4);
  return (
    <>
      <Plane p={[0, 0, 0]} s={[4.2, 4.2]} rot={[-PI / 2, 0, 0]} mat={fm} />
      <Plane p={[0, 1.4, -2.1]} s={[4.2, 2.8]} mat={wall} />
      <Plane p={[-2.1, 1.4, 0]} s={[4.2, 2.8]} rot={[0, PI / 2, 0]} mat={wall} />
      <Plane p={[2.1, 1.4, 0]} s={[4.2, 2.8]} rot={[0, -PI / 2, 0]} mat={wall} />
      <Plane p={[0, 2.8, 0]} s={[4.2, 4.2]} rot={[PI / 2, 0, 0]} mat={surface("plaster", "#8a8478", 2, 2)} />
    </>
  );
};

const Kenangan: React.FC<A> = ({ t, lt, d, tall, P }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const ang = swingAngle(P, "kenangan", 0, t);
  // the young mother sits by the cradle, one hand on its rail, swaying with it — backlit by the lamp and the window
  const pose = (api: PoseApi) => {
    api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [-0.55, -0.6, 0.35]);
    api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [-0.8, -0.25 + ang * 2, 0.3]);
    api.aim("Bip01_Neck", "Bip01_Head", [-0.35, 1, 0.25]);
  };
  return (
    <>
      <World bg="#1a120a" near={3} far={12} />
      <HCam t={t} tall={tall} sway={0.5} fov={38} pos={mix([1.9, 1.45, 2.6], [1.3, 1.3, 1.8], push)} look={[-0.1, 0.75, -0.9]} />
      <hemisphereLight args={["#ffd8a8", "#2a1a10", 0.25]} />
      <Room7 warm />
      <Window p={[-0.2, 1.7, -2.07]} w={1.0} h={1.0} glow="#3a3a50" curtain="#a8784a" />
      <Prop id="painted_wooden_nightstand" position={[0.35, 0, -1.85]} />
      <group position={[0.35, 0.62, -1.85]}>
        <mesh position={[0, 0.12, 0]} castShadow><cylinderGeometry args={[0.04, 0.07, 0.24, 16]} /><M c="#c9a46a" r={0.4} /></mesh>
        <mesh position={[0, 0.33, 0]}><cylinderGeometry args={[0.1, 0.16, 0.2, 20, 1, true]} /><meshStandardMaterial color="#f4d8a8" emissive="#ffb766" emissiveIntensity={1.2} side={THREE.DoubleSide} /></mesh>
        <pointLight position={[0, 0.3, 0]} color="#ffb766" intensity={7} distance={7} decay={1.4} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.002} shadow-radius={5} />
      </group>
      <Cradle p={[-0.55, 0, -0.85]} ang={ang} rot={0.25} empty={false} />
      <Prop id="plastic_monobloc_chair_01" position={[0.35, 0, -1.0]} rotation={[0, -1.25, 0]} tint="#7a6a5a" />
      <Avatar role="ibumuda" clip="f_sit_chair_breathe_01" time={t} position={[0.35, 0, -1.0]} rotation={[0, -1.25, ang * 0.5]} pose={pose} />
      <Dust t={t} c={[0, 1.2, -0.5]} s={[2.5, 1.8, 2]} n={30} col="#ffd8a0" />
    </>
  );
};

const Buaian: React.FC<A> = ({ t, lt, d, k, cue, par, tall, P }) => {
  const flash = !!par.kenangan;
  const ang = swingAngle(P, "buaian", k, t);
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const look = after(t, cue("lihat"), 2.2);
  const morning = flash ? after(t, cue("pagi"), 1.2) : 0;
  const pose = (api: PoseApi) => api.aim("Bip01_Neck", "Bip01_Head", [-0.5, 0.8, 0.2]);
  return (
    <>
      <World bg={flash ? "#1c140d" : "#0a0c12"} near={3} far={12} />
      <HCam t={t} tall={tall} sway={0.6} fov={40} pos={mix(mix([1.6, 1.4, 2.6], [1.0, 1.25, 1.7], push), [0.25, 1.9, 0.2], look)} look={mix([0, 0.45, -0.7], [0, 0.2, -0.7], look)} tf={0.9} />
      <hemisphereLight args={[flash ? "#cdb08a" : "#4b5a90", "#101012", flash ? 0.45 + 0.35 * morning : 0.55]} />
      <Room7 warm={flash} dim={flash ? 1 : 0.9} />
      <Window p={[-0.2, 1.7, -2.07]} w={1.0} h={1.0} glow={flash ? (morning > 0.5 ? "#9a958a" : "#2a3350") : "#3b4d7b"} gi={1} />
      <spotLight position={[-0.2, 2.3, -3.6]} angle={0.55} penumbra={0.7} color={flash ? "#d8c8b0" : "#8fa5ff"} intensity={flash ? 30 + 50 * morning : 110} distance={10} decay={1.4}
        target-position={[0, 0, -0.6]} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} shadow-radius={3} />
      <pointLight position={[1.4, 1.6, 1.0]} color={flash ? "#ffc890" : "#6d7fc0"} intensity={flash ? 1.5 : 2.2} distance={5} decay={1.5} />
      <Cradle p={[0, 0, -0.7]} ang={ang} />
      {flash && morning > 0 ? (
        <>
          <Prop id="plastic_monobloc_chair_01" position={[0.95, 0, -0.95]} rotation={[0, -1.35, 0]} tint="#7a6a5a" />
          <Avatar role="ibumuda" clip="f_sit_chair_breathe_01" time={t} position={[0.95, 0, -0.95]} rotation={[0, -1.35, 0]} pose={pose} />
        </>
      ) : null}
      {flash ? <Rain t={t} c={[-0.2, 0, -2.6]} w={1.0} dz={0.4} n={40} o={0.22 * (1 - morning)} /> : null}
      <Dust t={t} c={[0, 1, -0.6]} s={[2, 1.6, 1.5]} n={20} />
    </>
  );
};

// ---------------------------------------------------------------- exteriors
const KosLuar: React.FC<A> = ({ t, lt, d, tall }) => {
  const k = interpolate(lt, [0, d], [0, 1], ease);
  return (
    <>
      <World bg="#080b14" near={8} far={40} />
      <HCam t={t} tall={tall} pos={mix([0.3, 1.7, 26], [0, 2.4, 11.5], k)} look={mix([0, 2.8, 0], [0, 3.3, 0], k)} />
      <hemisphereLight args={["#3b4f86", "#0b0b12", 0.55]} />
      <directionalLight position={[-6, 9, 5]} color="#7f97ff" intensity={0.8} />
      <Alley />
      <StreetLamp p={[2.2, 0, 13]} />
      <Kos t={t} lit7={0.55 + 0.1 * Math.sin(t * 2)} />
      <Bulb p={[0, 2.6, 0.6]} i={0.9} c="#d9e27a" dist={8} cord={0.2} />
      <pointLight position={[-3, 4.5, 5]} color="#7f97ff" intensity={10} distance={14} decay={1.2} />
      <pointLight position={[3, 1.5, 4]} color="#8fa2d8" intensity={5} distance={10} decay={1.2} />
      <Rain t={t} c={[0, 0, mix([0, 0, 18], [0, 0, 6], k)[2]]} />
    </>
  );
};

const KosPagi: React.FC<A> = ({ t, lt, d, cue, par, tall }) => {
  const sign = par.papan ? after(t, cue("papan"), 2.5) : 0;
  const push = interpolate(lt, [0, d], [0, 1], ease);
  return (
    <>
      <World bg="#9aa0a6" near={10} far={40} />
      <HCam t={t} tall={tall} sway={0.5} pos={mix(mix([0.4, 2.0, 18], [0.2, 2.0, 12], push), [-2.4, 1.4, 4.6], sign)} look={mix([0, 3.0, 0], [-2.9, 1.3, 1.6], sign)} />
      <hemisphereLight args={["#d9dde2", "#5a5852", 1.6]} />
      <directionalLight position={[3, 8, 6]} color="#eef0f2" intensity={2.4} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={9} shadow-camera-bottom={-9} />
      <Alley day />
      <Kos t={t} day sign={par.papan ? String(par.papan) : undefined} />
    </>
  );
};

// ---------------------------------------------------------------- new settings (stories beyond the boarding house)
// an old family house at night: plaster with a wooden wainscot, a carved day bed, an oil lamp on a side table, a
// faded portrait, a wall clock, moonlight through a curtained window and a black doorway at the back
const RumahTua: React.FC<A> = ({ t, lt, d, k, cue, par, tall }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const wall = surface("plaster", "#9c8c70", 3, 1.6);
  const wood = surface("wood", "#5a3c26", 3, 0.6, 0, 1.1);
  const fl = surface("wood", "#4a3324", 1.5, 4, Math.PI / 2, 1.0);
  const [hh, mm] = (par.jam as number[] | undefined) ?? [12, 0];
  const out = t >= Math.min(cue("padam"), cue("lampu_mati"));
  const flame = out ? 0 : 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.3 + 1);
  const portrait = useTex("potret", (g, W, H) => {
    g.fillStyle = "#3b2e22"; g.fillRect(0, 0, W, H);
    const gr = g.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.45, W * 0.6);
    gr.addColorStop(0, "#8a7a62"); gr.addColorStop(1, "#2a2018");
    g.fillStyle = gr; g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.42, H * 0.44, 0, 0, PI * 2); g.fill();
    g.fillStyle = "#1a130d"; g.beginPath(); g.ellipse(W / 2, H * 0.4, W * 0.14, H * 0.16, 0, 0, PI * 2); g.fill();
    g.beginPath(); g.ellipse(W / 2, H * 0.78, W * 0.3, H * 0.22, 0, PI, 0); g.fill();
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,240,200,${random(`pt${i}`) * 0.06})`; g.fillRect(random(`px${i}`) * W, random(`py${i}`) * H, 3, 3); }
  }, 256, 320);
  const cams: [V3, V3][] = [[[1.3, 1.6, 3.4], [0.8, 1.45, 2.4]], [[-0.2, 1.4, 2.9], [-0.5, 1.3, 1.9]], [[1.8, 1.7, 2.2], [1.2, 1.5, 1.4]]];
  const c = cams[k % 3];
  return (
    <>
      <World bg="#050403" near={3} far={11} />
      <HCam t={t} tall={tall} sway={0.6} fov={40} pos={mix(c[0], c[1], push)} look={[-0.3, 1.05, -2.2]} tf={0.95} />
      <hemisphereLight args={["#4a5680", "#0a0806", 0.14]} />
      <Plane p={[0, 0, 0]} s={[5, 6]} rot={[-PI / 2, 0, 0]} mat={fl} />
      <Plane p={[0, 1.6, -3]} s={[5, 3.2]} mat={wall} />
      <Plane p={[-2.5, 1.6, 0]} s={[6, 3.2]} rot={[0, PI / 2, 0]} mat={wall} />
      <Plane p={[2.5, 1.6, 0]} s={[6, 3.2]} rot={[0, -PI / 2, 0]} mat={wall} />
      <Plane p={[0, 3.2, 0]} s={[5, 6]} rot={[PI / 2, 0, 0]} mat={surface("wood", "#2e2118", 2, 2)} />
      <Box p={[0, 0.45, -2.98]} s={[5, 0.9, 0.04]} mat={wood} />
      <Box p={[-2.48, 0.45, 0]} s={[0.04, 0.9, 6]} mat={wood} />
      {/* the black doorway at the back left, a curtain half drawn */}
      <Box p={[-1.35, 1.05, -2.97]} s={[0.95, 2.1, 0.02]} c="#000" cast={false} />
      <Box p={[-1.35, 2.14, -2.95]} s={[1.05, 0.08, 0.06]} c="#2a1c12" />
      <Curtain p={[-1.62, 1.05, -2.9]} w={0.45} h={2.1} c="#4a2a22" />
      <Prop id="vintage_day_bed" position={[0.7, 0, -2.45]} />
      <Prop id="throw_pillows_01" position={[0.3, 0.45, -2.6]} scale={0.8} />
      <Prop id="painted_wooden_nightstand" position={[-0.4, 0, -2.6]} tint="#6b4a30" />
      <group position={[-0.4, 0.62, -2.6]}>
        <mesh position={[0, 0.06, 0]} castShadow><cylinderGeometry args={[0.06, 0.07, 0.12, 16]} /><M c="#7a5a2a" m={0.6} r={0.4} /></mesh>
        <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.045, 0.06, 0.18, 16, 1, true]} /><meshStandardMaterial color="#fff0d0" transparent opacity={0.35} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, 0.17, 0]} scale={[1, 1.8, 1]}><sphereGeometry args={[0.018, 10, 8]} /><meshBasicMaterial color={out ? "#331a00" : "#ffc060"} toneMapped={false} /></mesh>
        <pointLight position={[0, 0.25, 0.1]} color="#ff9a40" intensity={6 * flame} distance={6} decay={1.5} castShadow={!out} shadow-mapSize={[1024, 1024]} shadow-bias={-0.002} shadow-radius={5} />
      </group>
      <mesh position={[0.7, 1.9, -2.96]}><planeGeometry args={[0.55, 0.7]} /><M c="#ffffff" map={portrait} r={0.8} /></mesh>
      <Box p={[0.7, 1.9, -2.975]} s={[0.66, 0.81, 0.03]} c="#3a2416" />
      <Clock p={[1.85, 2.15, -2.95]} hh={hh} mm={mm} r={0.17} />
      <Window p={[2.47, 1.6, -0.6]} rot={-PI / 2} w={1.0} h={1.2} glow="#1d2a4d" gi={1} curtain="#3d2a2a" open={0.6} />
      <spotLight position={[4.2, 2.6, -0.6]} angle={0.5} penumbra={0.8} color="#7f97e6" intensity={55} distance={10} decay={1.4} target-position={[0, 0, -1.2]} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.001} />
      {par.hujan ? <GlassRain t={t} p={[2.44, 1.6, -0.6]} w={1.0} h={1.2} /> : null}
      <Dust t={t} c={[0, 1.4, -1.2]} s={[3, 2, 2.5]} n={40} col="#e0c89a" />
    </>
  );
};

// a village road at night under a huge banyan (beringin): aerial roots, a bamboo fence, one dim street lamp, fog.
// The narrator walks away from us down the road (seen from behind).
const BeringinTree: React.FC<{ p: V3; t: number }> = ({ p, t }) => {
  const bark = surface("wood", "#3a3128", 1, 3, 0, 0.9);
  const roots = useMemo(() => Array.from({ length: 46 }).map((_, i) => ({ x: (random(`bx${i}`) - 0.5) * 6, z: (random(`bz${i}`) - 0.5) * 5, l: 2 + random(`bl${i}`) * 3.4, r: 0.01 + random(`br${i}`) * 0.025 })), []);
  return (
    <group position={p}>
      <mesh position={[0, 2.4, 0]} material={bark} castShadow><cylinderGeometry args={[0.7, 1.15, 4.8, 14]} /></mesh>
      {[0, 1.3, 2.5, 3.8, 5.0].map((a, i) => <mesh key={i} position={[Math.sin(a) * 0.9, 0.35, Math.cos(a) * 0.9]} rotation={[Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6]} material={bark} castShadow><cylinderGeometry args={[0.12, 0.3, 1.2, 8]} /></mesh>)}
      {[[-1.6, 5.2, 0.3, 0.9], [1.8, 5.0, -0.4, -0.8], [0.2, 5.6, 1.2, 0.2]].map(([x, y, z, rz], i) => <mesh key={i} position={[x / 2, y - 0.4, z / 2]} rotation={[0, 0, rz]} material={bark} castShadow><cylinderGeometry args={[0.2, 0.35, 2.4, 10]} /></mesh>)}
      {[[0, 6.6, 0, 3.4], [-2.6, 6.0, 0.8, 2.6], [2.4, 6.1, -0.6, 2.7], [0.6, 6.2, 2.2, 2.4], [-0.8, 6.3, -2.3, 2.5], [1.6, 7.3, 0.7, 2.2], [-1.7, 7.2, -0.5, 2.1]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} scale={[1, 0.62, 1]} castShadow><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color="#0f1a12" roughness={1} flatShading /></mesh>
      ))}
      {roots.map((r, i) => (
        <mesh key={i} position={[r.x, 5.6 - r.l / 2, r.z]} rotation={[Math.sin(t * 0.4 + i) * 0.015, 0, Math.sin(t * 0.3 + i * 2) * 0.02]}>
          <cylinderGeometry args={[r.r * 0.6, r.r, r.l, 5]} /><meshStandardMaterial color="#2a241d" roughness={1} />
        </mesh>
      ))}
    </group>
  );
};
const JalanDesa: React.FC<A> = ({ t, lt, d, k, cue, par, tall }) => {
  const wm = clipMeta("m_walk_slow_01");
  const walk = par.jalan === false ? 0 : Math.min(lt, d) * (wm?.speed || 1.1);
  const nz = 1.5 - walk;
  const flick = t >= Math.min(cue("padam"), cue("lampu_mati")) ? 0 : random(`jl${Math.floor(t * 9)}`) > 0.93 ? 0.2 : 1;
  const ground = useTex("tanah", (g, W, H) => {
    g.fillStyle = "#2c2620"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2500; i++) { const c = 30 + random(`tn${i}`) * 40; g.fillStyle = `rgba(${c + 10},${c},${c - 8},0.5)`; g.fillRect(random(`tx${i}`) * W, random(`ty${i}`) * H, 2 + random(`ts${i}`) * 5, 2); }
  }, 512, 512, [4, 24]);
  const side = k % 2 ? -1 : 1;
  return (
    <>
      <World bg="#05070c" near={4} far={26} />
      <HCam t={t} tall={tall} sway={0.8} fov={44} pos={[0.55 * side, 1.65, nz + 3.4]} look={[0, 1.2, nz - 8]} tf={1} tfov={58} />
      <hemisphereLight args={["#34446e", "#070806", 0.32]} />
      <directionalLight position={[-6, 10, -4]} color="#7f97e6" intensity={0.55} />
      <mesh rotation={[-PI / 2, 0, 0]} position={[0, 0, -10]} receiveShadow><planeGeometry args={[3.2, 50]} /><meshStandardMaterial map={ground} roughness={1} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} rotation={[-PI / 2, 0, 0]} position={[s * 6.6, -0.01, -10]} receiveShadow><planeGeometry args={[10, 50]} /><meshStandardMaterial color="#0c140d" roughness={1} /></mesh>)}
      {Array.from({ length: 60 }).map((_, i) => <Box key={i} p={[2.6 + (i % 2) * 0.05, 0.75, 4 - i * 0.55]} s={[0.05, 1.5 + random(`bf${i}`) * 0.2, 0.05]} c="#3f3a26" />)}
      {[0.5, 1.1].map((y) => <Box key={y} p={[2.62, y, -12]} s={[0.04, 0.04, 33]} c="#3a3422" />)}
      <BeringinTree p={[-3.6, 0, -12.5]} t={t} />
      <StreetLamp p={[2.2, 0, -6]} i={0.55 * flick} />
      <group position={[7, 0, -18]}>
        <Box p={[0, 1.3, 0]} s={[4, 2.6, 3]} c="#2b2822" />
        <mesh position={[0, 3.2, 0]} rotation={[0, 0, PI / 2]} scale={[1, 1, 1.1]}><cylinderGeometry args={[1.4, 1.4, 3.3, 3, 1, false, PI / 2]} /><M c="#3a221b" /></mesh>
        <Window p={[-2.02, 1.4, 0]} rot={-PI / 2} w={0.7} h={0.7} glow="#d08a40" gi={1} />
        <pointLight position={[-2.6, 1.4, 0]} color="#ffa050" intensity={2} distance={5} decay={1.5} />
      </group>
      {par.jalan === false ? null : <Avatar role="narator" clip="m_walk_slow_01" time={lt} position={[0.15, 0, nz]} rotation={[0, PI, 0]} />}
      {par.hujan ? <Rain t={t} c={[0, 0, nz - 4]} w={9} dz={12} n={160} o={0.24} /> : null}
      <Dust t={t} c={[0, 1.2, nz - 5]} s={[8, 2.4, 10]} n={30} col="#9aa6c0" />
    </>
  );
};

// a small Indonesian bathroom at night: white tiles, a tiled water tub (bak mandi) with a dipper (gayung), a dripping
// tap, a mirror over a small sink, one bare bulb that flickers, a high vent window
const KamarMandi: React.FC<A> = ({ t, lt, d, k, cue, tall, P }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const wallT = useTileMat("kmW", "#dfe6e3", "#d7dfdc", "#9aa5a2", [6, 4], 0.15);
  const floorT = useTileMat("kmF", "#4d5a5e", "#46525a", "#25292b", [5, 5], 0.3);
  const tubT = useTileMat("kmB", "#8fb7c4", "#86aebc", "#4e6670", [3, 1], 0.15);
  const off = t >= Math.min(cue("padam"), cue("lampu_mati"));
  const fl = P.beats.flicks.some((x) => t >= x.t && t < x.t + x.d);
  const bulb = off ? 0 : fl ? 0.08 : 0.85 + 0.15 * (random(`km${Math.floor(t * 12)}`) > 0.9 ? -1 : 1) * 0.3;
  const drop = (t * 0.8) % 1;
  const cam: [V3, V3][] = [[[0.1, 1.6, 1.5], [0.05, 1.5, 1.0]], [[-0.6, 1.45, 1.4], [-0.4, 1.4, 0.9]]];
  const c = cam[k % 2];
  return (
    <>
      <World bg="#030405" near={2} far={9} />
      <HCam t={t} tall={tall} sway={0.5} fov={46} pos={mix(c[0], c[1], push)} look={[0.2, 0.95, -1.2]} tf={0.9} tfov={62} />
      <hemisphereLight args={["#56627a", "#0a0a0a", off ? 0.05 : 0.14]} />
      <Plane p={[0, 0, 0]} s={[2.4, 3.2]} rot={[-PI / 2, 0, 0]} mat={floorT} />
      <Plane p={[0, 1.2, -1.6]} s={[2.4, 2.4]} mat={wallT} />
      <Plane p={[-1.2, 1.2, 0]} s={[3.2, 2.4]} rot={[0, PI / 2, 0]} mat={wallT} />
      <Plane p={[1.2, 1.2, 0]} s={[3.2, 2.4]} rot={[0, -PI / 2, 0]} mat={wallT} />
      <Plane p={[0, 2.4, 0]} s={[2.4, 3.2]} rot={[PI / 2, 0, 0]} mat={surface("plaster", "#8a8e8c", 1, 1)} />
      {/* bak mandi in the back right corner, still dark water, a floating dipper */}
      <group position={[0.62, 0, -1.18]}>
        <Box p={[0, 0.38, 0]} s={[0.95, 0.76, 0.8]} mat={tubT} />
        <mesh position={[0, 0.7, 0]} rotation={[-PI / 2, 0, 0]}><planeGeometry args={[0.8, 0.65]} /><meshStandardMaterial color="#0b1a22" roughness={0.04} metalness={0.6} /></mesh>
        <group position={[-0.1, 0.72, 0.08]} rotation={[0, t * 0.05, 0]}>
          <mesh><cylinderGeometry args={[0.09, 0.07, 0.08, 18, 1, true]} /><M c="#d94a3a" r={0.4} side={THREE.DoubleSide} /></mesh>
          <Box p={[0.16, 0.02, 0]} s={[0.18, 0.02, 0.025]} c="#d94a3a" />
        </group>
        <Box p={[0.3, 1.05, -0.36]} s={[0.05, 0.05, 0.14]} c="#a7adb0" m={0.8} r={0.3} />
        <mesh position={[0.3, 1.02 - drop * 0.3, -0.3]} visible={drop < 0.9}><sphereGeometry args={[0.007, 8, 6]} /><meshStandardMaterial color="#cfe3ff" transparent opacity={0.8} /></mesh>
      </group>
      {/* sink + mirror on the left wall */}
      <Box p={[-1.0, 0.8, -0.5]} s={[0.38, 0.12, 0.5]} c="#eceeea" r={0.2} />
      <mesh position={[-1.18, 1.55, -0.5]} rotation={[0, PI / 2, 0]}><planeGeometry args={[0.5, 0.65]} /><meshStandardMaterial color="#20262b" roughness={0.05} metalness={0.9} /></mesh>
      <Box p={[-1.19, 1.55, -0.5]} s={[0.02, 0.69, 0.54]} c="#7b8286" m={0.5} />
      <Window p={[0.2, 2.05, -1.58]} w={0.5} h={0.25} glow="#1a2440" gi={1} />
      <Bulb p={[0, 2.25, -0.3]} i={bulb * 0.6} c="#ffd9a0" dist={5} cord={0.15} shadow />
    </>
  );
};

// ---------------------------------------------------------------- 2D layers
const chunk = (ws: { w: string; s: number; e: number }[], max: number) => {
  const out: (typeof ws)[] = [];
  let cur: typeof ws = [];
  for (const w of ws) {
    cur.push(w);
    if (cur.length >= max || (/[.,?!…]$/.test(w.w) && cur.length >= Math.ceil(max / 2))) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
};

const Captions: React.FC<{ P: Horor3DProps; t: number; tall: boolean }> = ({ P, t, tall }) => {
  const li = P.lines.findIndex((l, i) => t >= l.start - 0.05 && t < Math.min(l.end + 0.5, P.lines[i + 1]?.start ?? NEVER));
  if (li < 0) return null;
  const line = P.lines[li];
  const cs = chunk(line.words, tall ? 4 : 7);
  let ci = 0;
  cs.forEach((c, i) => { if (t >= c[0].s - 0.05) ci = i; });
  const c = cs[ci];
  // while the ghost is glimpsed in the corridor the caption moves to the top, so text never covers her
  const g = P.beats.glimpses;
  const up = g.length > 0 && t >= g[0].t - 0.4 && t < g[g.length - 1].t + g[g.length - 1].d + 0.6;
  // a Short sits higher: clear of the YouTube Shorts / TikTok title, buttons and progress bar
  const vpos = up ? { top: tall ? 230 : 46 } : { bottom: tall ? (P.mode === "short" ? 640 : 400) : 90 };
  return (
    <div style={{ position: "absolute", left: tall ? 90 : 200, right: tall ? 160 : 200, ...vpos, display: "flex", justifyContent: "center", flexWrap: "wrap",
      gap: tall ? "4px 20px" : "4px 18px", fontFamily: INTER, fontWeight: 900, fontSize: tall ? 66 : 58, lineHeight: 1.18, textAlign: "center" }}>
      {c.map((w, i) => {
        const on = t >= w.s - 0.02 && t < Math.max(w.e, (c[i + 1]?.s ?? w.e) - 0.02);
        const said = t >= w.s;
        return (
          <span key={i} style={{ color: on ? "#ff4b3e" : "#ffffff", opacity: said ? 1 : 0.55, WebkitTextStroke: `${tall ? 12 : 10}px #000`, paintOrder: "stroke",
            textShadow: "0 4px 18px rgba(0,0,0,.9)", transform: `scale(${on ? 1.06 : 1})`, display: "inline-block" }}>{w.w}</span>
        );
      })}
    </div>
  );
};

const flickIn = (x: number, seed: string) => (x < 0 ? 0 : x > 0.6 ? 1 : random(`${seed}${Math.floor(x * 30)}`) > 0.45 ? x / 0.6 : 0.1);

// the main title only (user: no "BAGIAN n" cards)
const TitleCard: React.FC<{ P: Horor3DProps; t: number; tall: boolean }> = ({ P, t, tall }) => {
  const out = interpolate(t, [P.parts[0].start + 2.2, P.parts[0].start + 3.0], [1, 0], clamp);
  if (out <= 0) return null;
  const o = flickIn(t - 0.2, "tt") * out;
  return (
    <div style={{ position: "absolute", left: 40, right: 40, top: tall ? 330 : 190, textAlign: "center", opacity: o }}>
      <div style={{ fontFamily: CREEP, fontSize: tall ? 150 : 170, lineHeight: 0.95, color: "#e9e1cf", textShadow: "0 0 30px rgba(190,0,0,.65), 0 6px 0 #000", letterSpacing: 2 }}>{P.title}</div>
    </div>
  );
};

// the outro (≈6 s): the line, then the channel and a big button that a cursor clicks (CLICK_AT s into the outro, the
// pipeline puts the click sound there). 9:16 → TikTok "+ FOLLOW"; 16:9 → YouTube "SUBSCRIBE" with a bell.
export const CLICK_AT = 3.4;
const Bell: React.FC<{ size: number; ring: number }> = ({ size, ring }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ transform: `rotate(${Math.sin(ring * 30) * 18 * Math.max(0, 1 - ring)}deg)`, transformOrigin: "50% 10%" }}>
    <path d="M12 2a1.5 1.5 0 0 0-1.5 1.5v.6A6.5 6.5 0 0 0 5.5 10.5V15l-2 2.5v1h17v-1l-2-2.5v-4.5a6.5 6.5 0 0 0-5-6.4v-.6A1.5 1.5 0 0 0 12 2zm-2.2 17.5a2.3 2.3 0 0 0 4.4 0z" fill="currentColor" />
  </svg>
);
export const EndCard: React.FC<{ P: Horor3DProps; t: number; tall: boolean }> = ({ P, t, tall }) => {
  const lt = t - P.beats.endStart;
  const parts = P.ending.big.split(/\*(.+?)\*/);
  const channel = P.ending.channel || "Glitchplay Mistis";
  const handle = P.ending.handle || "";
  const tagline = P.ending.tagline || "Cerita baru setiap minggu";
  const ch = interpolate(lt, [1.4, 1.9], [0, 1], clamp);
  const pop = interpolate(lt, [1.9, 2.15, 2.35], [0, 1.08, 1], clamp);
  const press = lt >= CLICK_AT && lt < CLICK_AT + 0.14 ? 0.9 : 1;
  const clicked = lt >= CLICK_AT;
  const cur = interpolate(lt, [2.4, CLICK_AT - 0.05], [0, 1], ease);
  const curOn = interpolate(lt, [2.3, 2.5, CLICK_AT + 0.9, CLICK_AT + 1.2], [0, 1, 1, 0], clamp);
  const ripple = clicked ? interpolate(lt, [CLICK_AT, CLICK_AT + 0.6], [0, 1], clamp) : 0;
  const fade = interpolate(lt, [0, 0.5], [0, 1], clamp);
  const flick = lt < 1 ? (random(`oc${Math.floor(lt * 24)}`) > 0.3 ? 1 : 0.35) : 1;
  const btnW = tall ? 560 : 620, btnH = tall ? 150 : 130;
  // TikTok "+ FOLLOW" or YouTube "SUBSCRIBE 🔔": by default 9:16 = TikTok, 16:9 = YouTube; a Short is a YouTube Short
  const follow = (P.ending.cta ?? (tall && P.mode !== "short" ? "follow" : "subscribe")) === "follow";
  const bg = follow ? (clicked ? "#3a3a3a" : "linear-gradient(90deg, #fe2c55, #ff3b6b)") : clicked ? "#3a3a3a" : "#ff0000";
  const label = follow ? (clicked ? "✓ FOLLOWING" : "+ FOLLOW") : clicked ? "SUBSCRIBED" : "SUBSCRIBE";
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #2a0606 0%, #070203 55%, #000 100%)", alignItems: "center", justifyContent: "center", textAlign: "center",
      padding: tall ? "200px 150px 350px 90px" : 80, opacity: fade }}>
      <div style={{ fontFamily: CREEP, fontSize: tall ? 96 : 110, lineHeight: 1.05, color: "#efe7d6", textShadow: "0 0 30px rgba(190,0,0,.55), 0 6px 0 #000", opacity: flick }}>
        {parts.map((x, i) => (i % 2 ? <span key={i} style={{ color: "#ff3b30" }}>{x}</span> : <span key={i}>{x}</span>))}
      </div>
      <div style={{ marginTop: tall ? 90 : 60, display: "flex", flexDirection: "column", alignItems: "center", opacity: ch, transform: `translateY(${(1 - ch) * 20}px)` }}>
        <div style={{ width: tall ? 150 : 120, height: tall ? 150 : 120, borderRadius: 999, background: "radial-gradient(circle at 50% 35%, #5a0c0c, #120203)", border: "4px solid #ff3b30",
          display: "flex", alignItems: "center", justifyContent: "center", fontFamily: CREEP, fontSize: tall ? 84 : 66, color: "#efe7d6" }}>M</div>
        <div style={{ marginTop: 18, fontFamily: INTER, fontWeight: 900, fontSize: tall ? 52 : 46, color: "#fff" }}>{channel}</div>
        {handle ? <div style={{ fontFamily: INTER, fontWeight: 600, fontSize: tall ? 34 : 30, color: "#b9aaa4" }}>{handle}</div> : null}
      </div>
      <div style={{ position: "relative", marginTop: tall ? 46 : 36, transform: `scale(${pop * press})` }}>
        <div style={{ width: btnW, height: btnH, borderRadius: follow ? 18 : 999, background: bg, display: "flex", alignItems: "center", justifyContent: "center", gap: 18,
          fontFamily: INTER, fontWeight: 900, fontSize: tall ? 64 : 56, color: "#fff", letterSpacing: 2, boxShadow: clicked ? "none" : "0 12px 40px rgba(255,30,60,.45)" }}>
          {label}{!follow ? <span style={{ display: "flex", color: "#fff" }}><Bell size={tall ? 64 : 56} ring={clicked ? (lt - CLICK_AT) : 0} /></span> : null}
        </div>
        {ripple > 0 && ripple < 1 ? <div style={{ position: "absolute", left: "50%", top: "50%", width: btnW * (0.3 + ripple), height: btnW * (0.3 + ripple), marginLeft: -btnW * (0.3 + ripple) / 2,
          marginTop: -btnW * (0.3 + ripple) / 2, borderRadius: 999, border: "6px solid rgba(255,255,255,.7)", opacity: 1 - ripple }} /> : null}
        {/* the cursor: comes in from the lower right and clicks the button */}
        <svg width={tall ? 90 : 76} height={tall ? 90 : 76} viewBox="0 0 24 24" style={{ position: "absolute", opacity: curOn,
          left: btnW * (0.62 + (1 - cur) * 0.55), top: btnH * (0.45 + (1 - cur) * 1.6), transform: `scale(${press < 1 ? 0.85 : 1})`, filter: "drop-shadow(0 4px 8px rgba(0,0,0,.8))" }}>
          <path d="M4 2l15 11.5-6.6.9 4 7.4-2.8 1.5-4-7.5L4 20z" fill="#fff" stroke="#000" strokeWidth="1.3" />
        </svg>
      </div>
      <div style={{ marginTop: tall ? 40 : 30, fontFamily: INTER, fontWeight: 700, fontSize: tall ? 40 : 34, color: "#d8cfc6", opacity: interpolate(lt, [2.6, 3.0], [0, 1], clamp) }}>{tagline}</div>
      <div style={{ marginTop: 22, fontFamily: INTER, fontWeight: 500, fontSize: tall ? 30 : 26, color: "#8f827a", opacity: interpolate(lt, [3.0, 3.4], [0, 1], clamp) }}>{P.ending.sub}</div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- composition
const SCENES: Record<string, React.FC<A>> = {
  kos_luar: KosLuar, ibukos: IbuKos, teras: Teras, kamar: Kamar, dinding: Dinding, pintu7: Pintu7, lorong: Lorong, dapur: Dapur,
  teras_malam: TerasMalam, kenangan: Kenangan, buaian: Buaian, pintu_kamar: PintuKamar, jendela7: Jendela7, lorong_lari: LorongLari,
  kamar_gelap: KamarGelap, bawah_kasur: BawahKasur, kos_pagi: KosPagi,
  lorong_sekolah: Lorong, lorong_rs: Lorong, rumah_tua: RumahTua, jalan_desa: JalanDesa, kamar_mandi: KamarMandi,
};
const GRADE: Record<string, string> = {
  kenangan: "sepia(0.75) saturate(1.15) contrast(1.05) brightness(1.08)",
  kos_pagi: "saturate(0.45) contrast(0.95)",
  ibukos: "saturate(0.8) contrast(1.04)", teras: "saturate(0.8) contrast(1.04)", dapur: "saturate(0.7) contrast(1.04)",
  pintu7: "brightness(1.12)", buaian: "brightness(1.15)",
};

// the ghost glimpsed in a scene ("muncul" / "kejut" beats): where she stands in each set [x, y, z, yaw]
const SPOT: Record<string, [number, number, number, number]> = {
  kamar: [1.55, 0, -1.55, -0.35], kamar_gelap: [1.45, 0, -1.7, -0.5], pintu_kamar: [-1.0, 0, 0.3, 0.75], dapur: [-1.9, 0, -1.3, 1.0],
  teras_malam: [2.7, 0.16, -1.5, -0.9], kos_luar: [1.6, 3.06, -1.0, 0], buaian: [1.25, 0, -1.45, -0.6], pintu7: [0.95, 0, 0.45, -0.2],
  lorong: [0.1, 0, -9.5, 0], lorong_sekolah: [0.1, 0, -9.5, 0], lorong_rs: [0.1, 0, -9.5, 0], lorong_lari: [-0.4, 0, -13.5, 0],
  rumah_tua: [-1.35, 0, -2.6, 0.35], jalan_desa: [-2.2, 0, -11.5, 0.3], kamar_mandi: [0.85, 0, -0.42, -0.45], kenangan: [1.4, 0, -1.6, -0.5],
};
const CORRIDOR_IDS = ["lorong", "lorong_sekolah", "lorong_rs", "lorong_lari", "rumah_tua", "jalan_desa", "kamar_mandi"];   // + sets that light themselves

// Short: the hook card, the first 2 seconds (big, over the first scene, while the narrator starts)
export const HOOK_DUR = 2.0;
const HookText: React.FC<{ text: string; size: number; tall: boolean; align?: "center" | "left" }> = ({ text, size, align = "center" }) => {
  const toks = text.match(/\*[^*]+\*|\S+/g) ?? [];
  const words = toks.flatMap((w) => w.replace(/\*/g, "").split(/\s+/).map((x) => ({ x, red: w.startsWith("*") })));
  const anyRed = words.some((w) => w.red);
  return (
    <div style={{ fontFamily: ANTON, fontSize: size, lineHeight: 1.02, textAlign: align, letterSpacing: 1, textTransform: "uppercase" }}>
      {words.map((w, i) => {
        const red = anyRed ? w.red : i >= words.length - Math.max(1, Math.floor(words.length / 2));
        return (
          <span key={i} style={{ color: red ? "#ff2a2a" : "#ffffff", WebkitTextStroke: `${Math.round(size / 11)}px #000`, paintOrder: "stroke",
            textShadow: red ? "0 0 34px rgba(255,0,0,.75), 0 8px 0 #000" : "0 8px 0 #000" }}>{w.x}{i < words.length - 1 ? " " : ""}</span>
        );
      })}
    </div>
  );
};
const HookCard: React.FC<{ P: Horor3DProps; t: number; tall: boolean }> = ({ P, t, tall }) => {
  if (!P.hook || t >= HOOK_DUR) return null;
  const o = (t < 0.12 ? t / 0.12 : 1) * interpolate(t, [HOOK_DUR - 0.25, HOOK_DUR], [1, 0], clamp) * (random(`hk${Math.floor(t * 30)}`) > 0.12 || t > 0.5 ? 1 : 0.4);
  const s = interpolate(t, [0, 0.18, HOOK_DUR], [1.25, 1, 0.96], clamp);
  return (
    <AbsoluteFill style={{ background: `rgba(0,0,0,${0.35 * o})` }}>
      <div style={{ position: "absolute", left: 70, right: 70, top: tall ? 470 : 250, opacity: o, transform: `scale(${s})` }}>
        <HookText text={P.hook} size={tall ? 170 : 150} tall={tall} />
      </div>
    </AbsoluteFill>
  );
};

export const Horor3D: React.FC<Horor3DProps> = (P) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const ready = useHororAssets();
  const tall = height > width;
  const t = P.at ?? frame / fps;
  const B = P.beats;
  const end = t >= B.endStart;
  const sc = P.scenes.find((s) => s.start <= t && t < s.end) || P.scenes[P.scenes.length - 1];
  const lt = t - sc.start;
  const d = Math.max(0.5, sc.end - sc.start);
  const cue = (name: string) => sc.cue?.[name] ?? NEVER;
  const par = sc.param ?? {};
  const a: A = { t, lt, d, k: sc.k, sc, P, cue, par, tall };
  const Comp = SCENES[sc.id] as React.FC<A> | undefined;
  const g = B.glitches.find((x) => t >= x.t && t < x.t + x.d);
  const gs = g ? Math.floor(t * 30) : 0;
  const flash = sc.id === "kenangan" || (sc.id === "buaian" && !!par.kenangan);
  const fadeIn = interpolate(lt, [0, 0.35], [0, 1], clamp);
  const grade = flash ? GRADE.kenangan : GRADE[sc.id] || "none";
  // beat library (stories after the first): the ghost at the scene's spot; lights that flicker / die in rooms that
  // have no light rig of their own (corridors and the dark bedroom handle that themselves)
  const v2 = !!B.muncul;
  const seen = v2 ? B.muncul?.find((x) => x.sc === sc.id && t >= x.t && t < x.t + x.d) : undefined;
  const spot = SPOT[sc.id];
  const ownLights = CORRIDOR_IDS.includes(sc.id) || sc.id === "kamar_gelap";
  const dimOff = v2 && !ownLights ? Math.max(t >= cue("padam") ? 0.55 : 0, t >= cue("lampu_mati") ? 0.55 : 0) : 0;
  const dimFlick = v2 && !ownLights && B.flicks.some((x) => t >= x.t && t < x.t + x.d) ? 0.7 : 0;
  const clean = !!P.clean;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {!end && Comp && ready ? (
        <AbsoluteFill style={{ opacity: clean ? 1 : fadeIn, filter: `${grade}${g && !clean ? " url(#hrgb)" : ""}`, transform: g && !clean ? `translateX(${(random(`gx${gs}`) - 0.5) * 40}px)` : undefined }}>
          <ThreeCanvas width={width} height={height} shadows camera={{ fov: tall ? 62 : 42, near: 0.03, far: 80 }} gl={{ antialias: true }}>
            <Comp {...a} />
            {seen && spot ? <Ghost t={t} position={[spot[0], spot[1], spot[2]]} yaw={spot[3]} /> : null}
          </ThreeCanvas>
          {dimOff || dimFlick ? <AbsoluteFill style={{ background: "#000", opacity: Math.max(dimOff, dimFlick) }} /> : null}
        </AbsoluteFill>
      ) : null}
      {/* RGB split used on glitch frames */}
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="hrgb">
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
          <feOffset in="r" dx={14} dy={0} result="r2" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="gb" />
          <feOffset in="gb" dx={-10} dy={0} result="gb2" />
          <feBlend in="r2" in2="gb2" mode="screen" />
        </filter>
      </svg>
      {g && !clean ? Array.from({ length: 5 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: 0, right: 0, top: `${random(`gy${gs}${i}`) * 100}%`, height: 6 + random(`gh${gs}${i}`) * 40,
          background: i % 2 ? "rgba(255,40,40,.25)" : "rgba(40,220,255,.18)", transform: `translateX(${(random(`gz${gs}${i}`) - 0.5) * 120}px)`, mixBlendMode: "screen" }} />
      )) : null}
      {flash && !end ? (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} style={{ position: "absolute", top: 0, bottom: 0, left: `${random(`sc${frame}${i}`) * 100}%`, width: 2, background: "rgba(255,240,210,.35)", opacity: random(`so${frame}${i}`) > 0.5 ? 1 : 0 }} />
          ))}
          <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(40,20,5,.65) 100%)", opacity: 0.9 + 0.1 * random(`fw${frame}`) }} />
        </AbsoluteFill>
      ) : null}
      {/* vignette + grain */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 50%, rgba(0,0,0,.72) 100%)" }} />
      {P.grain ? (
        <AbsoluteFill style={{ opacity: 0.14, mixBlendMode: "overlay", overflow: "hidden" }}>
          <Img src={staticFile(P.grain)} style={{ position: "absolute", width: Math.max(width, height) + 300, height: Math.max(width, height) + 300,
            left: -Math.floor(random(`g1${frame}`) * 300), top: -Math.floor(random(`g2${frame}`) * 300) }} />
        </AbsoluteFill>
      ) : null}
      {!clean && !end && sc.id !== "hitam" && P.mode !== "short" ? <TitleCard P={P} t={t} tall={tall} /> : null}
      {!clean && !end && sc.id !== "hitam" ? <Captions P={P} t={t} tall={tall} /> : null}
      {!clean && P.mode === "short" ? <HookCard P={P} t={t} tall={tall} /> : null}
      {!clean && end ? <EndCard P={P} t={t} tall={tall} /> : null}
      {P.audio && !clean ? <Audio src={staticFile(P.audio)} /> : null}
    </AbsoluteFill>
  );
};

// thumbnail (1280x720, YouTube; the user uploads it by hand) / cover (1080x1920, the app): one clean frame of the story
// with the hook in Anton (white with red), an optional red ring around the glowing ghost eyes, a yellow quote tag
export const HororThumb: React.FC<Horor3DProps> = (P) => {
  const { width, height } = useVideoConfig();
  const tall = height > width;
  const th = P.thumb ?? {};
  const at = th.detik ?? (P.beats.whisper ? P.beats.whisper + 0.6 : Math.max(0.5, P.beats.endStart - 3));
  const text = th.teks ?? (P.hook ?? P.title).toUpperCase();
  const ring = th.mata;
  const R = width * 0.075;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Horor3D {...P} at={at} clean />
      <AbsoluteFill style={{ background: tall ? "linear-gradient(180deg, rgba(0,0,0,.65) 0%, rgba(0,0,0,0) 38%, rgba(0,0,0,0) 70%, rgba(0,0,0,.55) 100%)"
        : "linear-gradient(90deg, rgba(0,0,0,.78) 0%, rgba(0,0,0,.35) 48%, rgba(0,0,0,0) 70%)" }} />
      {ring ? (
        <div style={{ position: "absolute", left: ring[0] * width - R, top: ring[1] * height - R, width: R * 2, height: R * 2, borderRadius: 999,
          border: `${Math.round(width / 150)}px solid #ff1f1f`, boxShadow: "0 0 26px rgba(255,0,0,.9), inset 0 0 22px rgba(255,0,0,.6)" }} />
      ) : null}
      <div style={{ position: "absolute", left: tall ? 60 : 54, right: tall ? 60 : width * 0.36, top: tall ? 150 : 46, textAlign: tall ? "center" : "left" }}>
        <HookText text={text} size={tall ? 150 : 118} tall={tall} align={tall ? "center" : "left"} />
        {th.kutipan ? (
          <div style={{ display: "inline-block", marginTop: tall ? 34 : 22, padding: tall ? "14px 26px" : "8px 18px", borderRadius: 14, background: "#ffd60a",
            fontFamily: ANTON, fontSize: tall ? 64 : 46, color: "#140e00", boxShadow: "0 8px 0 rgba(0,0,0,.6)" }}>“{th.kutipan}”</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
