import { Audio } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Easing, interpolate, random, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { z } from "zod";
import { Atom, Earth, Nature, Prehistoric, SKY, SolarSystem, Space, StarField, Volcano } from "./Kids3D";
import { Crab, Hewan, HEWAN, SeaFish, Turtle, Whale } from "./Animals3D";
import {
  Big, Bubbles3D, Cam, Card, Clouds, CYAN, Duck, ease, clamp, FREDOKA, Glitchy, GlowFish, INK, LIME, Mat, mix, PINK, Sand, Small, Straw, Sun, Water, WHO,
} from "./OceanStory";

// Glitchplay Kids story engine (user, 3 Des 2026): any story from data/cerita/<date>.json plays here. Each line picks
// a scene from the library below (the writers' list is in ROUTINE_GLITCHPLAY_KIDS.md), may show a fact card, and the
// "Guess the Animal" stories reveal one of the 3D animals from Animals3D.tsx.
const W = 1080;
const H = 1920;

export const SCENES = ["pantai", "dekat", "bawahlaut", "lautdalam", "permukaan", "bakmandi", "bumi", "luarangkasa", "tatasurya", "bulan",
  "gunungberapi", "dinosaurus", "sains", "alam", "hutan", "kutub", "kota", "lab", "tebak", "hewan"] as const;

export const cerita3DSchema = z.object({
  audio: z.string().nullable(),
  total: z.number(),
  title: z.string(),
  series: z.string(),
  lines: z.array(z.object({
    scene: z.string(), who: z.string(), text: z.string(), start: z.number(), end: z.number(),
    face: z.string().optional(), card: z.object({ big: z.string(), small: z.string().optional() }).optional(),
  })),
  scenes: z.array(z.object({ id: z.string(), start: z.number(), end: z.number(), hewan: z.string().optional(), benda: z.string().optional() })),
  ending: z.object({ big: z.string(), pill: z.string(), sub: z.string() }),
});
export type Cerita3DProps = z.infer<typeof cerita3DSchema>;

const BG: Record<string, string> = {
  pantai: "linear-gradient(180deg, #6fd3ff 0%, #b9ecff 55%, #fff4d6 100%)",
  dekat: "radial-gradient(circle at 50% 40%, #fff1a8 0%, #ffc94d 80%)",
  bawahlaut: "linear-gradient(180deg, #4fc3f7 0%, #0277bd 55%, #01395e 100%)",
  lautdalam: "linear-gradient(180deg, #0a4f8a 0%, #052446 40%, #01060f 100%)",
  permukaan: "linear-gradient(180deg, #2b7bd8 0%, #0d3d8a 100%)",
  bakmandi: "repeating-linear-gradient(0deg, #e8f7ff 0 118px, #cfeaf8 118px 122px)",
  bulan: "radial-gradient(circle at 50% 30%, #1a1f4a 0%, #04050f 75%)",
  hutan: "linear-gradient(180deg, #8fdcff 0%, #d9f6ff 60%, #eaffd9 100%)",
  kutub: "linear-gradient(180deg, #9fd4ff 0%, #e6f4ff 60%, #ffffff 100%)",
  kota: "linear-gradient(180deg, #ffb37a 0%, #ffd9a8 50%, #fff3dc 100%)",
  lab: "linear-gradient(180deg, #e9e2ff 0%, #f7f4ff 100%)",
  tebak: "radial-gradient(circle at 50% 40%, #b388ff 0%, #5e35b1 80%)",
  hewan: "radial-gradient(circle at 50% 40%, #8fe0ff 0%, #2b9be0 80%)",
  ...SKY,
};
// habitat behind each revealed animal
const SAVANA = "linear-gradient(180deg, #8fdcff 0%, #ffeec2 62%, #f0cf7a 100%)";
const HABITAT: Record<string, string> = {
  ikan: BG.bawahlaut, paus: BG.bawahlaut, penyu: BG.bawahlaut, gurita: BG.bawahlaut, kepiting: BG.pantai,
  penguin: BG.kutub, rubahArktik: BG.kutub, narwhal: "linear-gradient(180deg, #9fd4ff 0%, #2f6fb0 60%, #0d2f57 100%)", axolotl: "linear-gradient(180deg, #a8e6cf 0%, #4db6ac 60%, #00695c 100%)",
  kungkang: BG.hutan, trenggiling: BG.hutan, kolibri: BG.hutan,
  koala: BG.hutan, panda: BG.hutan, bunglon: BG.hutan, udangMantis: BG.bawahlaut, kudaLaut: BG.bawahlaut, flamingo: BG.pantai,
  olm: "radial-gradient(circle at 50% 42%, #7a6fa3 0%, #2c2547 75%)", gajah: SAVANA, jerapah: SAVANA, singa: SAVANA,
};

type A = { t: number; lt: number; d: number; talk: (who: string) => boolean; face: (who: string) => "happy" | "pucker" | "wow"; withBubbles: boolean; hewan?: string; benda?: string; wide?: boolean };

// ---------------------------------------------------------------- small set pieces
const Tree: React.FC<{ x: number; z: number; s: number; t: number; i: number }> = ({ x, z, s, t, i }) => (
  <group position={[x, 0, z]} scale={s} rotation={[0, 0, Math.sin(t * 0.8 + i) * 0.02]}>
    <mesh position={[0, 1, 0]}><cylinderGeometry args={[0.18, 0.28, 2, 10]} /><Mat c="#8d6e63" r={0.9} /></mesh>
    {[[0, 2.4, 0, 1.1], [0.55, 2.0, 0.2, 0.75], [-0.5, 2.1, -0.1, 0.8], [0, 3.1, 0, 0.75]].map(([a, b, c, r], k) => (
      <mesh key={k} position={[a, b, c]}><sphereGeometry args={[r, 18, 14]} /><Mat c={["#43a047", "#66bb6a", "#2e7d32", "#7cb342"][k]} r={0.8} /></mesh>
    ))}
  </group>
);
const Butterfly: React.FC<{ t: number; i: number }> = ({ t, i }) => {
  const x = Math.sin(t * 0.6 + i * 2) * 3.5;
  const y = 2.2 + Math.sin(t * 1.3 + i) * 0.8;
  const flap = Math.sin(t * 18 + i) * 0.9;
  const c = ["#ff6fb5", "#ffd23f", "#7c4dff"][i % 3];
  return (
    <group position={[x, y, 1 + (i % 3) - 1]} rotation={[0, t * 0.6 + i, 0]}>
      {[1, -1].map((s) => <mesh key={s} position={[s * 0.15, 0, 0]} rotation={[0, s * flap, 0]} scale={[0.32, 0.03, 0.25]}><sphereGeometry args={[1, 12, 8]} /><Mat c={c} /></mesh>)}
      <mesh scale={[0.04, 0.04, 0.22]}><sphereGeometry args={[1, 8, 6]} /><Mat c="#2b2f24" /></mesh>
    </group>
  );
};
const Snow: React.FC<{ t: number; n?: number }> = ({ t, n = 70 }) => (
  <>
    {Array.from({ length: n }).map((_, i) => (
      <mesh key={i} position={[-8 + random(`sx${i}`) * 16, 9 - ((t * (0.6 + random(`sv${i}`) * 0.6) + random(`so${i}`) * 10) % 10), -4 + random(`sz${i}`) * 8]}>
        <sphereGeometry args={[0.05 + random(`sr${i}`) * 0.05, 8, 6]} /><Mat c="#ffffff" e="#ffffff" ei={0.3} />
      </mesh>
    ))}
  </>
);
const Building: React.FC<{ x: number; z: number; w: number; h: number; c: string }> = ({ x, z, w, h, c }) => (
  <group position={[x, h / 2, z]}>
    <mesh><boxGeometry args={[w, h, w * 0.8]} /><Mat c={c} r={0.8} /></mesh>
    {Array.from({ length: Math.floor(h / 0.9) }).flatMap((_, r) => [-1, 0, 1].map((k) => (
      <mesh key={`${r}${k}`} position={[k * w * 0.28, -h / 2 + 0.6 + r * 0.9, w * 0.4 + 0.01]}><planeGeometry args={[w * 0.16, 0.36]} /><Mat c="#fff6c2" e="#fff2a0" ei={0.3} /></mesh>
    )))}
  </group>
);
const MysteryBox: React.FC<{ t: number; lt: number }> = ({ t, lt }) => {
  const shake = Math.sin(lt * 22) * 0.06 * (0.5 + 0.5 * Math.sin(lt * 1.3));
  return (
    <group position={[0, 1.1 + Math.abs(Math.sin(lt * 3)) * 0.15, 0]} rotation={[0, t * 0.4, shake]}>
      <mesh><boxGeometry args={[1.8, 1.8, 1.8]} /><Mat c="#ffd23f" r={0.35} /></mesh>
      <mesh><boxGeometry args={[1.84, 0.35, 1.84]} /><Mat c={PINK} /></mesh>
      <mesh><boxGeometry args={[0.35, 1.84, 1.84]} /><Mat c={PINK} /></mesh>
      {[1, -1].map((s) => <mesh key={s} position={[s * 0.3, 1.05, 0]} rotation={[0, 0, s * 0.7]} scale={[1, 0.5, 0.35]}><torusGeometry args={[0.3, 0.09, 10, 24]} /><Mat c={PINK} /></mesh>)}
    </group>
  );
};

const Light: React.FC<{ sky?: string; ground?: string; i?: number }> = ({ sky = "#ffffff", ground = "#f6d9a0", i = 1.3 }) => (
  <>
    <hemisphereLight args={[sky, ground, i]} />
    <directionalLight position={[6, 12, 8]} intensity={2.1} />
  </>
);

// ---------------------------------------------------------------- the scene library
const Pantai: React.FC<A> = ({ t, lt, d, talk, face, withBubbles, benda }) => {
  const k = interpolate(lt, [0, d], [0, 1], clamp);
  const rise = benda === "bebek" ? interpolate(lt, [0.2, 1.4], [-4.5, -0.6], { ...clamp, easing: Easing.out(Easing.back(1.4)) }) : 0;
  return (
    <>
      <Cam pos={mix([1.5, 2.8, 11.5], [1.2, 2.4, 9.5], k)} look={[0.8, 1.5, 1.8]} />
      <Light />
      <Sun /><Clouds t={t} /><Water t={t} y={-0.05} /><Sand />
      <group position={[-0.6, 0, 2.2]} rotation={[0, 0.45, 0]}>
        <Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} straw={benda === "sedotan" ? 1 : 0} />
        {benda === "sedotan" ? <group position={[0.75, 1.2, 0.1]} rotation={[1.15, 0, 0.25]}><group position={[0, -3.1, 0]}><Straw len={6.2} /></group></group> : null}
      </group>
      {withBubbles ? <group position={[1.9, 0, 3.4]} rotation={[0, -0.6, 0]} scale={1.05}><Crab t={t} talk={talk("bubbles")} /></group> : null}
      {benda === "bebek" ? <group position={[3, rise, -6]}><Duck s={2.1} t={t} /></group> : null}
    </>
  );
};

const Dekat: React.FC<A> = ({ t, talk, face }) => (
  <>
    <Cam pos={[0, 2.2, 3.6]} look={[0, 2, 0]} />
    <Light sky="#ffffff" ground="#ffe0a3" />
    <group rotation={[0, Math.sin(t) * 0.1, 0]}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
    {Array.from({ length: 22 }).map((_, i) => {
      const y = 4.5 - ((t * (0.6 + random(`kx${i}`)) + random(`ko${i}`) * 5) % 5);
      return (
        <mesh key={i} position={[-2.2 + random(`kk${i}`) * 4.4, y, -1.2 + random(`kz${i}`)]} rotation={[t + i, t * 1.3, 0]}>
          <octahedronGeometry args={[0.07, 0]} /><Mat c={[PINK, LIME, CYAN, "#ffd23f"][i % 4]} e="#ffffff" ei={0.2} />
        </mesh>
      );
    })}
  </>
);

const BawahLaut: React.FC<A> = ({ t, talk, face, withBubbles }) => (
  <>
    <Cam pos={[Math.sin(t * 0.25) * 2.5, 2, 10]} look={[0, 1.5, 0]} />
    <ambientLight intensity={0.85} color="#b3e5fc" />
    <directionalLight position={[0, 12, 5]} intensity={1.6} color="#e1f5fe" />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.5, 0]}><planeGeometry args={[60, 60]} /><Mat c="#e8cf98" r={1} /></mesh>
    <group position={[-1.8, -1.4, 1]} rotation={[0, 0.4, 0]} scale={0.9}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
    {withBubbles ? <group position={[1.5, -0.35, 2.2]} rotation={[0.15, -0.5, 0]} scale={1.35}><Crab t={t} talk={talk("bubbles")} /></group> : null}
    {Array.from({ length: 8 }).map((_, i) => <SeaFish key={i} i={i} t={t} />)}
    <Turtle t={t} /><Whale t={t} />
    <Bubbles3D t={t} n={26} spread={7} y0={-1.5} seed="an" />
  </>
);

const LautDalam: React.FC<A> = ({ t, lt, d, talk, face, withBubbles }) => {
  const k = interpolate(lt, [0, d], [0, 1], ease);
  const camY = -k * 18;
  return (
    <>
      <Cam pos={[0, camY + 1, 14]} look={[0, camY - 1, 0]} />
      <ambientLight intensity={interpolate(k, [0, 1], [0.9, 0.32])} color="#9fd8ff" />
      {/* Glitchy and Bubbles dive along, lit by Glitchy's headlamp (user, 7 Des 2026: they vanished in this scene) */}
      <pointLight position={[0, camY + 1.5, 9]} color="#e8f7ff" intensity={30} distance={9} />
      <group position={[-1.7, camY - 1.6 + Math.sin(t * 1.5) * 0.12, 6]} rotation={[0.25, 0.35, Math.sin(t) * 0.08]} scale={0.8}>
        <Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} />
      </group>
      {withBubbles ? <group position={[1.8, camY - 1.1 + Math.sin(t * 1.7 + 1) * 0.12, 6.5]} rotation={[0.3, -0.5, 0]} scale={1.05}><Crab t={t} talk={talk("bubbles")} /></group> : null}
      {[-1, 1].map((s) => <mesh key={s} position={[s * 7.5, -12, -4]} rotation={[0, 0, s * 0.12]}><boxGeometry args={[6, 30, 6]} /><Mat c="#16324f" r={1} /></mesh>)}
      {Array.from({ length: 24 }).map((_, i) => <GlowFish key={i} i={i} t={t} depth={camY + 4} />)}
      <Bubbles3D t={t} n={20} spread={5} y0={camY - 6} seed="dp" />
    </>
  );
};

const Permukaan: React.FC<A> = ({ t, lt, d, talk, face, withBubbles }) => (
  <>
    <Cam pos={[Math.sin(t * 0.3) * 2, 3, 12]} look={[0, 0, 0]} />
    <Light ground="#0d3d8a" i={1.2} />
    <Water t={t} y={-1} color="#1565c0" />
    <group position={[-1.2, interpolate(lt, [0, d], [-3.2, -1.4], clamp), 3]} rotation={[0.5, 0.3, 0]} scale={0.75}>
      <Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} />
    </group>
    {withBubbles ? <group position={[1.4, interpolate(lt, [0, d], [-2.4, -0.75], clamp), 3.4]} rotation={[0.4, -0.5, 0]}><Crab t={t} talk={talk("bubbles")} /></group> : null}
    <Bubbles3D t={t} n={18} spread={4} y0={-4} seed="up" />
    {Array.from({ length: 5 }).map((_, i) => <group key={i} position={[-4 + i * 2, -0.6 + Math.sin(t * 2 + i) * 0.2, -2 - (i % 2) * 2]}><SeaFish i={i} t={0} at={[0, 0, 0]} scale={0.6} /></group>)}
  </>
);

const BakMandi: React.FC<A> = ({ t, lt, d, talk, face }) => {
  const k = interpolate(lt, [0, Math.min(2.4, d)], [0, 1], ease);
  return (
    <>
      <Cam pos={mix([0, 2.3, 2.6], [0, 4.2, 9], k)} look={[0, 1.5, 0]} />
      <Light ground="#cfeaf8" i={1.4} />
      <mesh position={[0, 0.7, 0]}><boxGeometry args={[5.2, 1.4, 2.6]} /><Mat c="#ffffff" r={0.3} /></mesh>
      <mesh position={[0, 1.36, 0]}><boxGeometry args={[4.8, 0.1, 2.2]} /><Mat c="#7fd4ff" r={0.15} /></mesh>
      {Array.from({ length: 34 }).map((_, i) => (
        <mesh key={i} position={[-2.2 + random(`fb${i}`) * 4.4, 1.45 + random(`fy${i}`) * 0.25, -0.9 + random(`fz${i}`) * 1.8]}><sphereGeometry args={[0.12 + random(`fr${i}`) * 0.18, 12, 10]} /><Mat c="#ffffff" r={0.4} /></mesh>
      ))}
      <group position={[-0.6, 0.1, 0.1]} scale={0.9}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
      <group position={[1.5, 1.42 + Math.sin(t * 2) * 0.05, 0.3]}><Duck s={0.28} t={t} /></group>
    </>
  );
};

const Bumi: React.FC<A> = ({ t, lt, d }) => {
  const k = interpolate(lt, [0, d], [0, 1], ease);
  return (<><Cam pos={mix([0, 1, 26], [0, 0.5, 15], k)} look={[0, 0, 0]} /><Earth t={t} /><StarField count={300} seed="os" spin={t * 0.02} /></>);
};

const Bulan: React.FC<A> = ({ t, lt, talk, face }) => {
  const hop = Math.abs(Math.sin(lt * 1.6)) * 1.6; // slow, floaty moon jumps
  const craters = Array.from({ length: 14 }).map((_, i) => [-9 + random(`cx${i}`) * 18, -3 - random(`cz${i}`) * 14, 0.5 + random(`cr${i}`) * 1.6]);
  return (
    <>
      <Cam pos={[2, 3, 10]} look={[0, 2, 0]} />
      <ambientLight intensity={0.35} /><directionalLight position={[-6, 8, 6]} intensity={2.4} />
      <StarField count={350} seed="mn" spin={t * 0.01} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[60, 60]} /><Mat c="#b9b9c2" r={1} /></mesh>
      {craters.map(([x, z, r], i) => (
        <mesh key={i} position={[x, 0.02, z]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[r * 0.7, r, 28]} /><Mat c="#9a9aa6" r={1} /></mesh>
      ))}
      <group position={[7, 9, -25]} scale={0.9}><Earth t={t} /></group>
      <group position={[-0.5, hop, 1.5]} rotation={[0, 0.3, 0]}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
    </>
  );
};

const Hutan: React.FC<A> = ({ t, talk, face, withBubbles }) => (
  <>
    <Cam pos={[Math.sin(t * 0.2) * 1.5, 2.6, 10]} look={[0, 1.8, 0]} />
    <Light ground="#7cb342" />
    <Sun /><Clouds t={t} />
    <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[80, 80]} /><Mat c="#8bc34a" r={1} /></mesh>
    {[[-5, -4, 1.3], [-2.5, -7, 1.1], [3.2, -5, 1.4], [6, -3, 1.2], [-6.5, 0, 1.0], [0.5, -9, 1.5], [7, -8, 1.1]].map(([x, z, s], i) => <Tree key={i} x={x} z={z} s={s} t={t} i={i} />)}
    {Array.from({ length: 4 }).map((_, i) => <Butterfly key={i} t={t} i={i} />)}
    <group position={[-0.8, 0, 2]} rotation={[0, 0.35, 0]}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
    {withBubbles ? <group position={[1.4, 0, 3.0]} rotation={[0, -0.6, 0]} scale={1.05}><Crab t={t} talk={talk("bubbles")} /></group> : null}
  </>
);

const Kutub: React.FC<A> = ({ t, talk, face, withBubbles }) => (
  <>
    <Cam pos={[1, 2.8, 10]} look={[0, 1.6, 0]} />
    <Light sky="#ffffff" ground="#dbeeff" i={1.4} />
    <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[80, 80]} /><Mat c="#ffffff" r={0.95} e="#e8f4ff" ei={0.55} /></mesh>
    {[[-5, -5, 2.2], [4.5, -6, 3], [7, -2, 1.6], [-7, -1, 1.4]].map(([x, z, h], i) => (
      <mesh key={i} position={[x, h / 2, z]} rotation={[0, i, 0]}><boxGeometry args={[h * 1.2, h, h]} /><Mat c="#cfe9ff" r={0.2} /></mesh>
    ))}
    <Snow t={t} />
    <group position={[-0.8, 0, 2]} rotation={[0, 0.35, 0]}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
    {withBubbles ? <group position={[1.4, 0, 3.0]} rotation={[0, -0.6, 0]} scale={1.05}><Crab t={t} talk={talk("bubbles")} /></group> : null}
  </>
);

const Kota: React.FC<A> = ({ t, talk, face, withBubbles }) => (
  <>
    <Cam pos={[1, 2.6, 10]} look={[0, 1.8, 0]} />
    <Light ground="#ffcf9e" />
    <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[80, 80]} /><Mat c="#b0b7c3" r={1} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 4]}><planeGeometry args={[80, 3]} /><Mat c="#59606d" r={1} /></mesh>
    {[[-7, -6, 1.8, 6, "#ff8a65"], [-4, -8, 2.2, 9, "#4fc3f7"], [-1, -7, 1.6, 5, "#ffd54f"], [2, -9, 2.4, 11, "#9575cd"], [5, -6, 1.9, 7, "#81c784"], [8, -8, 2, 8, "#f06292"]].map(([x, z, w, h, c], i) => (
      <Building key={i} x={x as number} z={z as number} w={w as number} h={h as number} c={c as string} />
    ))}
    <group position={[-0.8, 0, 2]} rotation={[0, 0.35, 0]}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
    {withBubbles ? <group position={[1.4, 0, 3.0]} rotation={[0, -0.6, 0]} scale={1.05}><Crab t={t} talk={talk("bubbles")} /></group> : null}
  </>
);

const Lab: React.FC<A> = ({ t, talk, face, withBubbles }) => (
  <>
    <Cam pos={[0.5, 2.6, 8]} look={[0, 1.6, 0]} />
    <Light ground="#d1c4e9" />
    <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[30, 30]} /><Mat c="#d7ccc8" r={0.9} /></mesh>
    <mesh position={[0, 4, -4]}><planeGeometry args={[30, 10]} /><Mat c="#ede7f6" r={0.9} /></mesh>
    <mesh position={[1.6, 0.9, -0.6]}><boxGeometry args={[3.6, 0.12, 1.4]} /><Mat c="#8d6e63" /></mesh>
    {[[0.6, "#69f0ae"], [1.5, "#ff6fb5"], [2.4, "#40c4ff"]].map(([x, c], i) => (
      <group key={i} position={[x as number, 1.3, -0.6]}>
        <mesh><cylinderGeometry args={[0.18, 0.28, 0.7, 20, 1, true]} /><meshStandardMaterial color="#e3f2fd" transparent opacity={0.45} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, -0.12, 0]}><cylinderGeometry args={[0.2, 0.26, 0.4, 20]} /><Mat c={c as string} e={c as string} ei={0.5} /></mesh>
        {[0, 1, 2].map((j) => <mesh key={j} position={[Math.sin(t * 3 + j) * 0.05, 0.4 + ((t * 0.8 + j * 0.33) % 1) * 0.8, 0]}><sphereGeometry args={[0.05, 8, 6]} /><Mat c={c as string} e={c as string} ei={0.6} /></mesh>)}
      </group>
    ))}
    {[-0.3, 3.4].map((x) => <mesh key={x} position={[x, 0.45, -0.6]}><boxGeometry args={[0.12, 0.9, 1.2]} /><Mat c="#6d4c41" /></mesh>)}
    <group position={[-1.4, 0, 1.2]} rotation={[0, 0.4, 0]}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
    {withBubbles ? <group position={[0.6, 0.98, -0.2]} rotation={[0, -0.4, 0]} scale={0.8}><Crab t={t} talk={talk("bubbles")} /></group> : null}
  </>
);

const Tebak: React.FC<A> = ({ t, lt, talk, face, withBubbles }) => (
  <>
    <Cam pos={[0, 2.8, 10.5]} look={[0, 1.4, 0]} />
    <Light sky="#ffffff" ground="#b39ddb" />
    <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[4, 40]} /><Mat c="#d1c4e9" r={0.7} /></mesh>
    <group position={[0, 0, -1]} scale={0.85}><MysteryBox t={t} lt={lt} /></group>
    <group position={[-1.5, 0, 2.2]} rotation={[0, 0.5, 0]} scale={0.85}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
    {withBubbles ? <group position={[1.5, 0, 2.8]} rotation={[0, -0.7, 0]} scale={1.05}><Crab t={t} talk={talk("bubbles")} /></group> : null}
  </>
);

const HewanScene: React.FC<A> = ({ t, lt, hewan, wide, talk, face, withBubbles }) => {
  const pop = interpolate(lt, [0, 0.7], [0.2, 1], { ...clamp, easing: Easing.out(Easing.back(2)) });
  return (
    <>
      <Cam pos={[0, 1.8, 6]} look={[0, 1.1, 0]} />
      <Light sky="#ffffff" ground="#b3e5fc" i={1.4} />
      <group scale={pop} rotation={[0, -0.4 + Math.sin(t * 0.6) * 0.35, 0]}><Hewan nama={hewan || "penguin"} t={t} /></group>
      {wide ? (
        <>
          <group position={[-2.55, -0.2, -0.6]} rotation={[0, 0.6, 0]} scale={0.52}><Glitchy t={t} talk={talk("glitchy")} face={face("glitchy")} /></group>
          {withBubbles ? <group position={[2.6, -0.1, -0.4]} rotation={[0, -0.65, 0]} scale={0.72}><Crab t={t} talk={talk("bubbles")} /></group> : null}
        </>
      ) : null}
      {Array.from({ length: 18 }).map((_, i) => {
        const a = (i / 18) * Math.PI * 2 + t * 0.4;
        const r = 2.6 + Math.sin(t * 2 + i) * 0.2;
        return <mesh key={i} position={[Math.cos(a) * r, 1.2 + Math.sin(a * 2) * 0.8, Math.sin(a) * r - 1]}><octahedronGeometry args={[0.08, 0]} /><Mat c="#fff59d" e="#fff59d" ei={0.8} /></mesh>;
      })}
    </>
  );
};

// cutaways made for the kids fact channel (they bring their own camera)
const Cut: React.FC<{ id: string; t: number }> = ({ id, t }) => (
  <>
    {id === "luarangkasa" && <Space t={t} />}
    {id === "tatasurya" && <SolarSystem t={t} />}
    {id === "gunungberapi" && <Volcano t={t} />}
    {id === "dinosaurus" && <Prehistoric t={t} />}
    {id === "sains" && <Atom t={t} />}
    {id === "alam" && <Nature t={t} />}
  </>
);

// ---------------------------------------------------------------- 2D layers
const Caption: React.FC<{ line?: Cerita3DProps["lines"][number]; t: number; wide?: boolean }> = ({ line, t, wide }) => {
  if (!line) return null;
  const w = WHO[line.who] || WHO.narrator;
  return (
    <div style={{ position: "absolute", left: wide ? 260 : 60, right: wide ? 260 : 60, bottom: wide ? 50 : 170, display: "flex", justifyContent: "center", opacity: interpolate(t - line.start, [0, 0.15], [0, 1], clamp) }}>
      <div style={{ background: "rgba(255,255,255,.95)", border: `5px solid ${INK}`, borderRadius: 34, padding: "18px 30px", fontFamily: FREDOKA, color: INK, textAlign: "center", boxShadow: `0 8px 0 ${INK}` }}>
        {w.name ? <div style={{ fontWeight: 700, fontSize: wide ? 30 : 38, color: w.color, marginBottom: 4 }}>{w.name}</div> : null}
        <div style={{ fontWeight: 500, fontSize: wide ? 40 : 50, lineHeight: 1.18 }}>{line.text}</div>
      </div>
    </div>
  );
};

export const Cerita3D: React.FC<Cerita3DProps> = ({ audio, lines, scenes, title, series, ending }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const wide = width > height; // Cerita3DWide: 16:9 long episodes for TV / YouTube Kids
  const t = frame / fps;
  const sc = scenes.find((s) => t >= s.start && t < s.end) || scenes[scenes.length - 1];
  const lt = t - sc.start;
  const d = sc.end - sc.start;
  const line = lines.find((l) => t >= l.start && t < l.end + 0.25);
  const talk = (who: string) => Boolean(line && line.who === who && t < line.end);
  const face = (who: string) => (line && line.who === who && (line.face === "wow" || line.face === "pucker") ? line.face : "happy") as "happy" | "pucker" | "wow";
  const withBubbles = lines.some((l) => l.who === "bubbles" && l.start >= sc.start && l.start < sc.end) || scenes.indexOf(sc) === 0 && lines.some((l) => l.who === "bubbles");
  const a: A = { t, lt, d, talk, face, withBubbles, hewan: sc.hewan, benda: sc.benda, wide };
  const fade = Math.min(interpolate(lt, [0, 0.25], [0, 1], clamp), interpolate(lt, [d - 0.2, d], [1, 0], clamp));
  const end = sc.id === "akhir";
  const bg = sc.id === "hewan" ? HABITAT[sc.hewan || ""] || BG.hewan : BG[sc.id] || BG.pantai;
  const cardLine = line?.card ? line : undefined;
  return (
    <AbsoluteFill style={{ background: end ? "radial-gradient(circle at 50% 40%, #ffd23f 0%, #ff9f43 70%)" : bg }}>
      {!end ? (
        <AbsoluteFill style={{ opacity: fade }}>
          <ThreeCanvas width={wide ? width : W} height={wide ? height : H} camera={{ fov: wide ? 40 : 48 }} gl={{ alpha: true, antialias: true }}>
            {sc.id === "pantai" && <Pantai {...a} />}
            {sc.id === "dekat" && <Dekat {...a} />}
            {sc.id === "bawahlaut" && <BawahLaut {...a} />}
            {sc.id === "lautdalam" && <LautDalam {...a} />}
            {sc.id === "permukaan" && <Permukaan {...a} />}
            {sc.id === "bakmandi" && <BakMandi {...a} />}
            {sc.id === "bumi" && <Bumi {...a} />}
            {sc.id === "bulan" && <Bulan {...a} />}
            {sc.id === "hutan" && <Hutan {...a} />}
            {sc.id === "kutub" && <Kutub {...a} />}
            {sc.id === "kota" && <Kota {...a} />}
            {sc.id === "lab" && <Lab {...a} />}
            {sc.id === "tebak" && <Tebak {...a} />}
            {sc.id === "hewan" && <HewanScene {...a} />}
            <Cut id={sc.id} t={t} />
          </ThreeCanvas>
        </AbsoluteFill>
      ) : null}
      {sc === scenes[0] && lt < 3.2 ? (
        <div style={{ position: "absolute", left: 60, right: 60, top: wide ? 90 : 170, textAlign: "center", fontFamily: FREDOKA, fontWeight: 700, color: "#fff",
          scale: String(interpolate(lt, [0, 0.5], [0.5, 1], { ...clamp, easing: Easing.out(Easing.back(2)) })), opacity: interpolate(lt, [2.7, 3.2], [1, 0], clamp) }}>
          <div style={{ display: "inline-block", fontSize: 40, background: PINK, padding: "8px 26px", borderRadius: 999, border: `5px solid ${INK}`, marginBottom: 18 }}>{series}</div>
          <div style={{ fontSize: 90, lineHeight: 1.03, WebkitTextStroke: `12px ${INK}`, paintOrder: "stroke", textShadow: `0 8px 0 ${INK}` }}>{title}</div>
        </div>
      ) : null}
      {cardLine?.card && !end ? (
        <Card lt={t - cardLine.start} top={wide ? 110 : sc === scenes[0] && lt < 3.2 ? 560 : 300}>
          <Big c={CYAN} size={(cardLine.card.big.length > 12 ? 96 : 140) * (wide ? 0.75 : 1)}>{cardLine.card.big}</Big>
          {cardLine.card.small ? <Small>{cardLine.card.small}</Small> : null}
        </Card>
      ) : null}
      {end ? (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily: FREDOKA, fontWeight: 700, textAlign: "center", padding: 80 }}>
          <div style={{ fontSize: 92, color: "#fff", textShadow: `0 8px 0 ${INK}`, lineHeight: 1.05, scale: String(interpolate(lt, [0, 0.5], [0.6, 1], { ...clamp, easing: Easing.out(Easing.back(2)) })) }}>{ending.big}</div>
          <div style={{ marginTop: 50, fontSize: 56, background: PINK, color: "#fff", padding: "18px 44px", borderRadius: 999, border: `6px solid ${INK}` }}>{ending.pill}</div>
          <div style={{ marginTop: 40, fontSize: 44, color: INK }}>{ending.sub}</div>
        </AbsoluteFill>
      ) : (
        <Caption line={line} t={t} wide={wide} />
      )}
      <div style={{ position: "absolute", top: 60, left: 60, fontFamily: FREDOKA, fontWeight: 700, fontSize: 34, color: "#fff", background: "rgba(29,43,83,.55)", padding: "8px 22px", borderRadius: 999 }}>Glitchplay Kids</div>
      {scenes.map((s, i) => (i ? (
        <Sequence key={s.id + i} from={Math.round(s.start * fps)} durationInFrames={Math.round(0.8 * fps)}>
          <Audio src={staticFile(s.id === "hewan" ? "sfx/ding.wav" : "sfx/whoosh.wav")} volume={s.id === "hewan" ? 0.3 : 0.12} />
        </Sequence>
      ) : null))}
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};

export { HEWAN };

// ---------------------------------------------------------------- channel banner (2560x1440; the safe area every
// device shows is the middle 1546x423, so the name, tagline and the two hosts stay inside it)
export const ChannelBanner: React.FC = () => (
  <AbsoluteFill style={{ background: "linear-gradient(180deg, #6fd3ff 0%, #b9ecff 48%, #fff4d6 100%)" }}>
    <ThreeCanvas width={2560} height={1440} camera={{ fov: 26 }} gl={{ alpha: true, antialias: true }}>
      <Cam pos={[0, 3.2, 30]} look={[0, 2.2, 0]} />
      <Light />
      <Sun /><Clouds t={1} />
      <group position={[0, 0, -14]}><Water t={1} y={-0.05} /></group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 14]}><planeGeometry args={[120, 40]} /><Mat c="#f6d9a0" r={0.95} /></mesh>
      <group position={[-5.75, 0.45, 3]} rotation={[0, 0.5, 0]} scale={0.98}><Glitchy t={0.6} talk={false} face="wow" /></group>
      <group position={[5.7, 0.45, 3.5]} rotation={[0, -0.6, 0]} scale={1.3}><Crab t={0.4} talk={false} /></group>
      <group position={[-11.6, 0.3, -1]} rotation={[0, 0.6, 0]} scale={1.5}><Hewan nama="penguin" t={0.5} /></group>
      <group position={[11.2, 0.2, -1]} rotation={[0, -0.5, 0]} scale={1.25}><Hewan nama="gurita" t={0.8} /></group>
      <group position={[-17, 4.6, -4]} rotation={[0, 0.3, 0]}><SeaFish i={0} t={0} at={[0, 0, 0]} scale={1.4} /></group>
      <group position={[17.5, 5.2, -4]} rotation={[0, Math.PI - 0.3, 0]}><SeaFish i={1} t={0} at={[0, 0, 0]} scale={1.4} /></group>
    </ThreeCanvas>
    <div style={{ position: "absolute", left: 0, right: 0, top: 560, textAlign: "center", fontFamily: FREDOKA, fontWeight: 700 }}>
      <div style={{ fontSize: 148, lineHeight: 1, color: "#fff", WebkitTextStroke: `16px ${INK}`, paintOrder: "stroke", textShadow: `0 14px 0 ${INK}` }}>
        Glitchplay <span style={{ color: "#ffd23f" }}>Kids</span>
      </div>
      <div style={{ display: "inline-block", marginTop: 30, fontSize: 52, color: "#fff", background: PINK, padding: "12px 46px", borderRadius: 999, border: `8px solid ${INK}` }}>
        Big questions · Fun facts · Cute animals!
      </div>
    </div>
  </AbsoluteFill>
);

// banner variant that shows the range of the channel: space on the left, the beach in the middle, snow on the right
export const ChannelBannerMix: React.FC = () => (
  <AbsoluteFill style={{ background: "linear-gradient(90deg, #070b2a 0%, #1a2470 20%, #5fc4f5 36%, #8fdcff 64%, #d7efff 80%, #f4faff 100%)" }}>
    <ThreeCanvas width={2560} height={1440} camera={{ fov: 26 }} gl={{ alpha: true, antialias: true }}>
      <Cam pos={[0, 3.2, 30]} look={[0, 2.2, 0]} />
      <Light />
      {/* space: stars, moon, a ringed planet */}
      {Array.from({ length: 90 }).map((_, i) => (
        <mesh key={i} position={[-21 + random(`bs${i}`) * 11, 1 + random(`by${i}`) * 13, -12]}><sphereGeometry args={[0.06 + random(`br${i}`) * 0.07, 6, 4]} /><Mat c="#fff6d8" e="#fff6d8" ei={1} /></mesh>
      ))}
      <mesh position={[-14.2, 8.4, -8]}><sphereGeometry args={[1.5, 32, 24]} /><Mat c="#d9d9e0" r={0.9} /></mesh>
      {[[-14.6, 8.9, 0.33], [-13.7, 7.9, 0.26], [-13.9, 9.1, 0.19]].map(([x, y, r], k) => (
        <mesh key={k} position={[x, y, -6.45]}><circleGeometry args={[r, 20]} /><Mat c="#b9b9c4" r={1} /></mesh>
      ))}
      <group position={[-9.6, 6.1, -6]} rotation={[0.35, 0, 0.3]}>
        <mesh><sphereGeometry args={[1.0, 32, 24]} /><Mat c="#ffb74d" r={0.6} /></mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1.65, 0.16, 8, 48]} /><Mat c="#ffe0b2" r={0.5} /></mesh>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-20, 0.02, 6]}><planeGeometry args={[22, 40]} /><Mat c="#b9b9c2" r={1} /></mesh>
      {/* beach in the middle */}
      <group position={[0, 0, -14]}><Water t={1} y={-0.05} size={40} /></group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 14]}><planeGeometry args={[18, 40]} /><Mat c="#f6d9a0" r={0.95} /></mesh>
      {/* snow on the right */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[18, 0.03, 6]}><planeGeometry args={[18, 40]} /><Mat c="#ffffff" r={0.95} e="#e8f4ff" ei={0.55} /></mesh>
      {[[12.2, -4, 2.0], [10.0, -7, 2.8]].map(([x, z, h], i) => (
        <mesh key={i} position={[x, h / 2, z]} rotation={[0, i, 0]}><boxGeometry args={[h * 1.2, h, h]} /><Mat c="#cfe9ff" r={0.2} /></mesh>
      ))}
      {Array.from({ length: 55 }).map((_, i) => (
        <mesh key={i} position={[8.2 + random(`nx${i}`) * 5, 0.5 + random(`ny${i}`) * 10, -2 + random(`nz${i}`) * 5]}><sphereGeometry args={[0.07 + random(`nr${i}`) * 0.06, 8, 6]} /><Mat c="#ffffff" e="#ffffff" ei={0.3} /></mesh>
      ))}
      <group position={[-5.75, 0.45, 3]} rotation={[0, 0.5, 0]} scale={0.98}><Glitchy t={0.6} talk={false} face="wow" /></group>
      <group position={[5.7, 0.45, 3.5]} rotation={[0, -0.6, 0]} scale={1.3}><Crab t={0.4} talk={false} /></group>
      <group position={[11.2, 0.3, -1.5]} rotation={[0, -0.5, 0]} scale={1.4}><Hewan nama="penguin" t={0.5} /></group>
      <group position={[8.9, 0.3, 1.6]} rotation={[0, -0.6, 0]} scale={1.1}><Hewan nama="rubahArktik" t={0.7} /></group>
    </ThreeCanvas>
    <div style={{ position: "absolute", left: 0, right: 0, top: 560, textAlign: "center", fontFamily: FREDOKA, fontWeight: 700 }}>
      <div style={{ fontSize: 148, lineHeight: 1, color: "#fff", WebkitTextStroke: `16px ${INK}`, paintOrder: "stroke", textShadow: `0 14px 0 ${INK}` }}>
        Glitchplay <span style={{ color: "#ffd23f" }}>Kids</span>
      </div>
      <div style={{ display: "inline-block", marginTop: 30, fontSize: 52, color: "#fff", background: PINK, padding: "12px 46px", borderRadius: 999, border: `8px solid ${INK}` }}>
        Big questions · Fun facts · Cute animals!
      </div>
    </div>
  </AbsoluteFill>
);
