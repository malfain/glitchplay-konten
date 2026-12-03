import { Audio } from "@remotion/media";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useMemo } from "react";
import { AbsoluteFill, Easing, interpolate, random, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { z } from "zod";
import { loadFont as loadFredoka } from "@remotion/google-fonts/Fredoka";
import { Earth, Fish, StarField } from "./Kids3D";

// "Can We Drink the Whole Ocean?": an original 3D cartoon for the kids channel (user, 3 Des 2026). Everything is
// built in code (no AI pictures): Glitchy (the GlitchPlay mascot, backwards pink cap + headset) and Bubbles the crab
// in one Three.js world whose set changes per scene; the voice lines (Edge TTS) and their timings come in the props.
export const { fontFamily: FREDOKA } = loadFredoka("normal", { weights: ["500", "700"], subsets: ["latin"] });

const W = 1080;
const H = 1920;
export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const ease = { ...clamp, easing: Easing.inOut(Easing.cubic) };

export const oceanStorySchema = z.object({
  audio: z.string().nullable(),
  total: z.number(),
  title: z.string(),
  lines: z.array(z.object({ scene: z.string(), who: z.string(), text: z.string(), start: z.number(), end: z.number() })),
  scenes: z.array(z.object({ id: z.string(), start: z.number(), end: z.number() })),
});
export type OceanStoryProps = z.infer<typeof oceanStorySchema>;

export const SKIN = "#f3c9a4";
export const PINK = "#ff6fb5";
export const CYAN = "#29b6f6";
export const LIME = "#c6f02c";
export const INK = "#1d2b53";
export const WHO: Record<string, { name: string; color: string }> = {
  glitchy: { name: "Glitchy", color: PINK },
  bubbles: { name: "Bubbles", color: "#ff7043" },
  narrator: { name: "", color: CYAN },
};

const BG: Record<string, string> = {
  beach: "linear-gradient(180deg, #6fd3ff 0%, #b9ecff 55%, #fff4d6 100%)",
  crab: "linear-gradient(180deg, #6fd3ff 0%, #b9ecff 55%, #fff4d6 100%)",
  earth: "radial-gradient(circle at 50% 40%, #1d3a7a 0%, #070b22 75%)",
  slurp: "linear-gradient(180deg, #6fd3ff 0%, #b9ecff 55%, #fff4d6 100%)",
  counter: "linear-gradient(180deg, #2b7bd8 0%, #0d3d8a 100%)",
  salt: "linear-gradient(180deg, #8fe0ff 0%, #d4f4ff 100%)",
  deep: "linear-gradient(180deg, #0a4f8a 0%, #052446 40%, #01060f 100%)",
  animals: "linear-gradient(180deg, #4fc3f7 0%, #0277bd 55%, #01395e 100%)",
  duck: "linear-gradient(180deg, #6fd3ff 0%, #b9ecff 55%, #fff4d6 100%)",
  bath: "repeating-linear-gradient(0deg, #e8f7ff 0 118px, #cfeaf8 118px 122px), repeating-linear-gradient(90deg, #e8f7ff 0 118px, #cfeaf8 118px 122px)",
  end: "radial-gradient(circle at 50% 40%, #ffd23f 0%, #ff9f43 70%)",
};

// ---------------------------------------------------------------- helpers
export const Cam: React.FC<{ pos: [number, number, number]; look: [number, number, number] }> = ({ pos, look }) => {
  const { camera } = useThree();
  camera.position.set(...pos);
  camera.lookAt(...look);
  return null;
};
export const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];

export const Mat: React.FC<{ c: string; e?: string; ei?: number; r?: number; o?: number }> = ({ c, e, ei = 0, r = 0.55, o }) => (
  <meshStandardMaterial color={c} emissive={e || "#000"} emissiveIntensity={ei} roughness={r} transparent={o !== undefined} opacity={o ?? 1} />
);

// ---------------------------------------------------------------- Glitchy (3D version of the GlitchPlay mascot)
export const Glitchy: React.FC<{ t: number; talk: boolean; face?: "happy" | "pucker" | "wow"; straw?: number; wave?: boolean }> = ({
  t, talk, face = "happy", straw = 0, wave = false,
}) => {
  const mouthOpen = face === "wow" ? 0.9 : face === "pucker" ? 0.25 : talk ? 0.35 + Math.abs(Math.sin(t * 16)) * 0.55 : 0.18;
  const blink = t % 3.2 < 0.12 ? 0.12 : 1;
  const bob = Math.sin(t * 2.6) * 0.05;
  const armL = wave ? -2.4 + Math.sin(t * 9) * 0.35 : -0.35 + Math.sin(t * 2) * 0.08;
  return (
    <group position={[0, bob, 0]}>
      {/* legs + shoes */}
      {[-0.22, 0.22].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.35, 0]}><cylinderGeometry args={[0.13, 0.13, 0.7, 14]} /><Mat c="#3a4a6b" /></mesh>
          <mesh position={[0, 0.05, 0.08]} scale={[1, 0.6, 1.5]}><sphereGeometry args={[0.18, 16, 12]} /><Mat c="#f5f5f5" /></mesh>
        </group>
      ))}
      {/* body: dark tee with the lime GPC badge */}
      <mesh position={[0, 1.05, 0]}><capsuleGeometry args={[0.42, 0.55, 8, 20]} /><Mat c="#2b2f24" /></mesh>
      <mesh position={[0, 1.15, 0.41]}><boxGeometry args={[0.32, 0.18, 0.04]} /><Mat c={LIME} /></mesh>
      {/* arms */}
      <group position={[-0.5, 1.35, 0]} rotation={[0, 0, armL]}>
        <mesh position={[0, -0.32, 0]}><capsuleGeometry args={[0.11, 0.45, 6, 12]} /><Mat c={SKIN} /></mesh>
      </group>
      <group position={[0.5, 1.35, 0]} rotation={[straw ? -1.1 : 0, 0, 0.35 + Math.sin(t * 2 + 1) * 0.08]}>
        <mesh position={[0, -0.32, 0]}><capsuleGeometry args={[0.11, 0.45, 6, 12]} /><Mat c={SKIN} /></mesh>
      </group>
      {/* head */}
      <group position={[0, 2.12, 0]} rotation={[0, Math.sin(t * 0.9) * 0.15, Math.sin(t * 1.3) * 0.04]}>
        <mesh><sphereGeometry args={[0.62, 32, 24]} /><Mat c={SKIN} r={0.7} /></mesh>
        {/* backwards cap: dome + brim at the back + GPC patch */}
        <mesh position={[0, 0.16, 0]} scale={[1.04, 0.8, 1.04]}><sphereGeometry args={[0.62, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><Mat c={PINK} /></mesh>
        <mesh position={[0, 0.2, -0.62]} rotation={[-0.25, 0, 0]} scale={[1, 0.12, 1]}><cylinderGeometry args={[0.42, 0.42, 0.3, 24, 1, false, Math.PI * 0.15, Math.PI * 0.7]} /><Mat c={PINK} /></mesh>
        <mesh position={[0, 0.42, 0.44]} rotation={[-0.6, 0, 0]}><boxGeometry args={[0.3, 0.16, 0.03]} /><Mat c="#fbf8ec" /></mesh>
        {/* headset: band + cups + mic */}
        <mesh position={[0, 0.05, 0]} rotation={[0, 0, Math.PI / 2]}><torusGeometry args={[0.68, 0.045, 10, 40, Math.PI]} /><Mat c={INK} /></mesh>
        {[-0.66, 0.66].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.17, 0.17, 0.12, 20]} /><Mat c={CYAN} /></mesh>
        ))}
        <mesh position={[-0.52, -0.28, 0.3]} rotation={[0.9, 0.4, 0]}><cylinderGeometry args={[0.025, 0.025, 0.45, 8]} /><Mat c={INK} /></mesh>
        <mesh position={[-0.36, -0.42, 0.48]}><sphereGeometry args={[0.06, 12, 10]} /><Mat c={LIME} /></mesh>
        {/* eyes, brows, cheeks, mouth */}
        {[-0.22, 0.22].map((x) => (
          <group key={x} position={[x, 0.05, 0.55]} scale={[1, blink, 1]}>
            <mesh scale={[0.8, 1, 0.5]}><sphereGeometry args={[0.1, 16, 12]} /><Mat c="#141824" r={0.2} /></mesh>
            <mesh position={[0.03, 0.04, 0.05]}><sphereGeometry args={[0.032, 10, 8]} /><Mat c="#fff" e="#fff" ei={0.4} /></mesh>
          </group>
        ))}
        {[-0.22, 0.22].map((x) => (
          <mesh key={x} position={[x, 0.24 + (face === "wow" ? 0.06 : 0), 0.55]} rotation={[0, 0, x < 0 ? 0.15 : -0.15]}><boxGeometry args={[0.16, 0.035, 0.03]} /><Mat c={INK} /></mesh>
        ))}
        {[-0.36, 0.36].map((x) => (
          <mesh key={x} position={[x, -0.14, 0.5]} scale={[1, 0.6, 0.3]}><sphereGeometry args={[0.08, 12, 10]} /><Mat c="#ff9aa9" o={0.8} /></mesh>
        ))}
        <mesh position={[0, -0.24, 0.56]} scale={[face === "pucker" ? 0.45 : 1, mouthOpen, 0.4]}><sphereGeometry args={[0.12, 16, 12]} /><Mat c="#7a1f2b" /></mesh>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- Bubbles the crab
export const Crab: React.FC<{ t: number; talk: boolean }> = ({ t, talk }) => {
  const claw = talk ? Math.sin(t * 10) * 0.35 : Math.sin(t * 2) * 0.1;
  return (
    <group>
      <mesh position={[0, 0.35, 0]} scale={[1, 0.6, 0.8]}><sphereGeometry args={[0.5, 28, 20]} /><Mat c="#ff5a36" /></mesh>
      {[-0.18, 0.18].map((x) => (
        <group key={x} position={[x, 0.62, 0.15]} rotation={[0, 0, x * 0.6 + Math.sin(t * 3 + x * 9) * 0.1]}>
          <mesh position={[0, 0.15, 0]}><cylinderGeometry args={[0.035, 0.035, 0.3, 8]} /><Mat c="#ff5a36" /></mesh>
          <mesh position={[0, 0.34, 0]}><sphereGeometry args={[0.1, 16, 12]} /><Mat c="#fff" /></mesh>
          <mesh position={[0, 0.35, 0.08]}><sphereGeometry args={[0.05, 10, 8]} /><Mat c="#141824" /></mesh>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.55, 0.45, 0.2]} rotation={[0, 0, s * (0.5 + claw)]}>
          <mesh position={[s * 0.18, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.05, 0.05, 0.36, 8]} /><Mat c="#ff5a36" /></mesh>
          <mesh position={[s * 0.42, 0.05, 0]} scale={[1, 0.8, 0.6]}><sphereGeometry args={[0.17, 16, 12]} /><Mat c="#ff7043" /></mesh>
        </group>
      ))}
      {[-1, 1].flatMap((s) => [0, 1, 2].map((i) => (
        <mesh key={`${s}${i}`} position={[s * 0.45, 0.15, -0.15 + i * 0.18]} rotation={[0, 0, s * (1.1 + Math.sin(t * 8 + i) * 0.15)]}>
          <cylinderGeometry args={[0.03, 0.03, 0.4, 6]} /><Mat c="#e64a19" />
        </mesh>
      )))}
      <mesh position={[0, 0.3, 0.38]} scale={[1, talk ? 0.5 + Math.abs(Math.sin(t * 16)) * 0.6 : 0.3, 0.4]}><sphereGeometry args={[0.07, 12, 10]} /><Mat c="#7a1f2b" /></mesh>
    </group>
  );
};

// ---------------------------------------------------------------- world pieces
export const Water: React.FC<{ t: number; y: number; color?: string; size?: number; opacity?: number }> = ({ t, y, color = "#1e9be0", size = 80, opacity = 0.92 }) => {
  const geo = useMemo(() => new THREE.PlaneGeometry(size, size, 70, 70), [size]);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getY(i);
    pos.setZ(i, Math.sin(x * 0.35 + t * 1.6) * 0.18 + Math.cos(z * 0.28 + t * 1.2) * 0.14);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return (
    <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, y, -20]}>
      <meshStandardMaterial color={color} roughness={0.25} metalness={0.1} transparent opacity={opacity} />
    </mesh>
  );
};

export const Sand: React.FC = () => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 8]}>
    <planeGeometry args={[80, 30]} />
    <Mat c="#f6d9a0" r={0.95} />
  </mesh>
);

export const Sun: React.FC = () => (
  <mesh position={[9, 14, -40]}><sphereGeometry args={[3, 24, 16]} /><meshBasicMaterial color="#fff3b0" /></mesh>
);

export const Clouds: React.FC<{ t: number }> = ({ t }) => (
  <>
    {[0, 1, 2, 3].map((i) => (
      <group key={i} position={[-14 + i * 9 + ((t * 0.4) % 6), 11 + (i % 2) * 2, -32]}>
        {[0, 1, 2].map((j) => (
          <mesh key={j} position={[j * 1.3 - 1.3, j === 1 ? 0.5 : 0, 0]}><sphereGeometry args={[1.3, 16, 12]} /><Mat c="#ffffff" r={1} /></mesh>
        ))}
      </group>
    ))}
  </>
);

/** giant red-and-white striped straw, from the hand down into the water */
export const Straw: React.FC<{ len: number; r?: number }> = ({ len, r = 0.16 }) => (
  <group>
    {Array.from({ length: 10 }).map((_, i) => (
      <mesh key={i} position={[0, -len / 2 + (i + 0.5) * (len / 10), 0]}>
        <cylinderGeometry args={[r, r, len / 10, 16]} /><Mat c={i % 2 ? "#ffffff" : "#ff3b52"} />
      </mesh>
    ))}
  </group>
);

export const Duck: React.FC<{ s: number; t: number }> = ({ s, t }) => (
  <group scale={s} rotation={[0, -0.5 + Math.sin(t * 1.2) * 0.1, Math.sin(t * 1.8) * 0.05]}>
    <mesh position={[0, 0.9, 0]} scale={[1.35, 0.85, 1]}><sphereGeometry args={[1.2, 32, 24]} /><Mat c="#ffd21f" r={0.3} /></mesh>
    <mesh position={[-1.4, 1.3, 0]} rotation={[0, 0, 0.6]} scale={[0.8, 0.5, 0.7]}><sphereGeometry args={[0.6, 16, 12]} /><Mat c="#ffd21f" r={0.3} /></mesh>
    <mesh position={[0.9, 2.3, 0]}><sphereGeometry args={[0.8, 32, 24]} /><Mat c="#ffd21f" r={0.3} /></mesh>
    <mesh position={[1.65, 2.2, 0]} scale={[1.3, 0.45, 0.9]}><sphereGeometry args={[0.32, 16, 12]} /><Mat c="#ff8f1f" /></mesh>
    {[-0.32, 0.32].map((z) => (
      <mesh key={z} position={[1.35, 2.55, z]}><sphereGeometry args={[0.11, 12, 10]} /><Mat c="#141824" r={0.2} /></mesh>
    ))}
  </group>
);

export const Turtle: React.FC<{ t: number }> = ({ t }) => (
  <group position={[((t * 1.1) % 26) - 13, 1.5 + Math.sin(t) * 0.4, -5]} rotation={[0, Math.PI / 2, 0]}>
    <mesh scale={[1, 0.45, 1.25]}><sphereGeometry args={[1, 24, 16]} /><Mat c="#2e7d32" /></mesh>
    <mesh position={[0, 0, 1.35]}><sphereGeometry args={[0.38, 16, 12]} /><Mat c="#8bc34a" /></mesh>
    {[-1, 1].map((s) => (
      <mesh key={s} position={[s * 0.95, 0, 0.5]} rotation={[0, 0, s * (0.4 + Math.sin(t * 4) * 0.4)]} scale={[1, 0.15, 0.5]}><sphereGeometry args={[0.6, 12, 10]} /><Mat c="#8bc34a" /></mesh>
    ))}
  </group>
);

export const Whale: React.FC<{ t: number }> = ({ t }) => (
  <group position={[12 - ((t * 0.8) % 30), 5, -14]} rotation={[0, -Math.PI / 2, Math.sin(t * 0.8) * 0.05]}>
    <mesh scale={[1.3, 1, 3.2]}><sphereGeometry args={[1.6, 32, 20]} /><Mat c="#3f6fb5" /></mesh>
    <mesh position={[0, -0.6, 0.2]} scale={[1.2, 0.6, 2.9]}><sphereGeometry args={[1.5, 24, 16]} /><Mat c="#cfe3f7" /></mesh>
    <mesh position={[0, 0.3 + Math.sin(t * 2) * 0.3, -5.2]} rotation={[Math.PI / 2, 0, 0]} scale={[2.2, 0.2, 0.9]}><sphereGeometry args={[0.8, 16, 12]} /><Mat c="#3f6fb5" /></mesh>
    {[-1.3, 1.3].map((x) => (
      <mesh key={x} position={[x, 0.6, 3.2]}><sphereGeometry args={[0.18, 10, 8]} /><Mat c="#141824" /></mesh>
    ))}
  </group>
);

export const GlowFish: React.FC<{ i: number; t: number; depth: number }> = ({ i, t, depth }) => {
  const x = ((t * (0.6 + random(`gx${i}`)) + random(`go${i}`) * 20) % 20) - 10;
  const y = depth - random(`gy${i}`) * 14;
  const c = ["#7cf7ff", "#c6f02c", "#ff6fb5", "#ffd23f"][i % 4];
  return (
    <mesh position={[x, y + Math.sin(t * 2 + i) * 0.3, -3 - random(`gz${i}`) * 6]} scale={[1.6, 0.8, 0.6]}>
      <sphereGeometry args={[0.18, 12, 10]} />
      <meshStandardMaterial color={c} emissive={c} emissiveIntensity={2.5} />
    </mesh>
  );
};

export const Bubbles3D: React.FC<{ t: number; n: number; spread: number; y0: number; seed: string }> = ({ t, n, spread, y0, seed }) => (
  <>
    {Array.from({ length: n }).map((_, i) => {
      const y = y0 + ((t * (0.8 + random(`${seed}v${i}`)) + random(`${seed}o${i}`) * 10) % 10);
      return (
        <mesh key={i} position={[-spread + random(`${seed}x${i}`) * spread * 2, y, -2 + random(`${seed}z${i}`) * 4]}>
          <sphereGeometry args={[0.06 + random(`${seed}r${i}`) * 0.14, 10, 8]} />
          <meshStandardMaterial color="#e1f5fe" transparent opacity={0.55} />
        </mesh>
      );
    })}
  </>
);

// ---------------------------------------------------------------- scenes (lt = seconds into the scene, d = its length)
export type SceneArgs = { t: number; lt: number; d: number; talk: (who: string) => boolean };

const Beach: React.FC<SceneArgs & { crab?: boolean; slurp?: boolean }> = ({ t, lt, d, talk, crab, slurp }) => {
  const k = interpolate(lt, [0, d], [0, 1], clamp);
  const cam = slurp ? mix([2.6, 3.0, 11.5], [1.8, 2.6, 9.5], k) : crab ? mix([2.2, 2.6, 11.5], [1.6, 2.2, 9.8], k) : mix([0, 2.6, 11], [1.2, 2.4, 7.5], k);
  const look: [number, number, number] = crab || slurp ? [1.0, 1.5, 2.6] : [0.6, 1.6, 0];
  const pop = crab ? interpolate(lt, [0.1, 0.6], [-1.2, 0], { ...clamp, easing: Easing.out(Easing.back(2)) }) : 0;
  // slurping: the sea dips a tiny bit, then comes right back
  const level = slurp ? -0.05 - Math.sin(interpolate(lt, [0.2, d * 0.75], [0, Math.PI], clamp)) * 0.35 : -0.05;
  return (
    <>
      <Cam pos={cam} look={look} />
      <hemisphereLight args={["#ffffff", "#f6d9a0", 1.3]} />
      <directionalLight position={[6, 12, 8]} intensity={2.2} />
      <Sun />
      <Clouds t={t} />
      <Water t={t} y={level} />
      <Sand />
      <group position={[-0.4, 0, 2.2]} rotation={[0, 0.45, 0]}>
        <Glitchy t={t} talk={talk("glitchy")} straw={1} wave={!slurp && !crab && lt < 1.6} />
        {/* the straw leaves the hand and dips into the sea behind */}
        <group position={[0.75, 1.2, 0.1]} rotation={[1.15, 0, 0.25]}>
          <group position={[0, -3.1, 0]}><Straw len={6.2} /></group>
        </group>
      </group>
      {crab || slurp ? (
        <group position={[2.4, pop, 3.4]} rotation={[0, -0.6, 0]} scale={1.1}><Crab t={t} talk={talk("bubbles")} /></group>
      ) : null}
      {slurp ? <Bubbles3D t={t} n={14} spread={1.2} y0={-0.6} seed="sl" /> : null}
    </>
  );
};

const Space: React.FC<SceneArgs> = ({ t, lt, d }) => {
  const k = interpolate(lt, [0, d], [0, 1], ease);
  return (
    <>
      <Cam pos={mix([0, 1, 26], [0, 0.5, 15], k)} look={[0, 0, 0]} />
      <Earth t={t} />
      <StarField count={300} seed="os" spin={t * 0.02} />
    </>
  );
};

const Counter: React.FC<SceneArgs> = ({ t }) => (
  <>
    <Cam pos={[Math.sin(t * 0.3) * 2, 3, 12]} look={[0, 0, 0]} />
    <hemisphereLight args={["#ffffff", "#0d3d8a", 1.2]} />
    <directionalLight position={[4, 10, 6]} intensity={1.6} />
    <Water t={t} y={-1} color="#1565c0" opacity={1} />
    {/* a little hourglass floating on the waves */}
    <group position={[0, 1.2 + Math.sin(t * 1.5) * 0.25, 0]} rotation={[0, t * 0.6, Math.sin(t) * 0.15]}>
      <mesh position={[0, 1.1, 0]}><cylinderGeometry args={[0.9, 0.9, 0.15, 24]} /><Mat c="#8d6e63" /></mesh>
      <mesh position={[0, -1.1, 0]}><cylinderGeometry args={[0.9, 0.9, 0.15, 24]} /><Mat c="#8d6e63" /></mesh>
      <mesh position={[0, 0.5, 0]}><coneGeometry args={[0.75, 1.1, 24, 1, true]} /><meshStandardMaterial color="#e3f2fd" transparent opacity={0.5} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, -0.5, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.75, 1.1, 24, 1, true]} /><meshStandardMaterial color="#e3f2fd" transparent opacity={0.5} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, -0.75, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.5, 0.55, 20]} /><Mat c="#ffd54f" /></mesh>
    </group>
  </>
);

const Salt: React.FC<SceneArgs> = ({ t, lt, talk }) => {
  const pucker = lt < 2.2;
  return (
    <>
      <Cam pos={[0, 2.2, 3.6]} look={[0, 2, 0]} />
      <hemisphereLight args={["#ffffff", "#bde9ff", 1.3]} />
      <directionalLight position={[3, 6, 6]} intensity={2} />
      <group rotation={[0, Math.sin(t) * 0.1, pucker ? Math.sin(t * 30) * 0.03 : 0]}>
        <Glitchy t={t} talk={talk("glitchy")} face={pucker ? "pucker" : "happy"} />
      </group>
      {Array.from({ length: 26 }).map((_, i) => {
        const y = 4.5 - ((lt * (1.2 + random(`sy${i}`)) + random(`so${i}`) * 5) % 5);
        return (
          <mesh key={i} position={[-2 + random(`sx${i}`) * 4, y, -0.5 + random(`sz${i}`) * 1.5]} rotation={[t * 2 + i, t + i, 0]}>
            <boxGeometry args={[0.09, 0.09, 0.09]} /><Mat c="#ffffff" e="#ffffff" ei={0.25} r={0.2} />
          </mesh>
        );
      })}
    </>
  );
};

const Deep: React.FC<SceneArgs> = ({ t, lt, d }) => {
  const k = interpolate(lt, [0, d], [0, 1], ease);
  const camY = -k * 22;
  return (
    <>
      <Cam pos={[0, camY + 1, 14]} look={[0, camY - 1, 0]} />
      <ambientLight intensity={interpolate(k, [0, 1], [0.9, 0.12])} color="#9fd8ff" />
      <directionalLight position={[0, 20, 6]} intensity={interpolate(k, [0, 1], [1.6, 0.1])} />
      {/* trench walls */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 7.5, -14, -4]} rotation={[0, 0, s * 0.12]}><boxGeometry args={[6, 34, 6]} /><Mat c="#16324f" r={1} /></mesh>
      ))}
      {/* Mount Everest sinking into the trench */}
      <group position={[0, -26 + interpolate(k, [0.45, 1], [6, 0], ease), -4]}>
        <mesh><coneGeometry args={[4, 9, 6]} /><Mat c="#6d7b8c" r={0.9} /></mesh>
        <mesh position={[0, 3.2, 0]}><coneGeometry args={[1.45, 2.6, 6]} /><Mat c="#ffffff" r={0.6} /></mesh>
      </group>
      {Array.from({ length: 16 }).map((_, i) => <GlowFish key={i} i={i} t={t} depth={camY + 4} />)}
      <Bubbles3D t={t} n={20} spread={5} y0={camY - 6} seed="dp" />
    </>
  );
};

const Animals: React.FC<SceneArgs> = ({ t, talk }) => (
  <>
    <Cam pos={[Math.sin(t * 0.25) * 2.5, 2, 10]} look={[0, 1.5, 0]} />
    <ambientLight intensity={0.85} color="#b3e5fc" />
    <directionalLight position={[0, 12, 5]} intensity={1.6} color="#e1f5fe" />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.5, 0]}><planeGeometry args={[60, 60]} /><Mat c="#e8cf98" r={1} /></mesh>
    <group position={[-1.8, -1.4, 1]} rotation={[0, 0.4, 0]} scale={0.9}><Glitchy t={t} talk={talk("glitchy")} /></group>
    <group position={[1.6, -1.4, 2]} rotation={[0, -0.5, 0]} scale={1.2}><Crab t={t} talk={talk("bubbles")} /></group>
    {Array.from({ length: 8 }).map((_, i) => <Fish key={i} i={i} t={t} />)}
    <Turtle t={t} />
    <Whale t={t} />
    <Bubbles3D t={t} n={26} spread={7} y0={-1.5} seed="an" />
  </>
);

const DuckScene: React.FC<SceneArgs> = ({ t, lt, talk }) => {
  const rise = interpolate(lt, [0.2, 1.4], [-4.5, -0.6], { ...clamp, easing: Easing.out(Easing.back(1.4)) });
  return (
    <>
      <Cam pos={[-1, 2.6, 13]} look={[0, 2.5, -2]} />
      <hemisphereLight args={["#ffffff", "#f6d9a0", 1.3]} />
      <directionalLight position={[6, 12, 8]} intensity={2.2} />
      <Sun />
      <Clouds t={t} />
      <Water t={t * 2.2} y={-0.05} />
      <Sand />
      <group position={[2, rise, -6]}><Duck s={2.1} t={t} /></group>
      {Array.from({ length: 22 }).map((_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const up = interpolate(lt, [0.3, 1.6], [0, 1], clamp);
        return (
          <mesh key={i} position={[2 + Math.cos(a) * (2.5 + up * 2.5), Math.sin(up * Math.PI) * (2 + random(`dk${i}`) * 2), -6 + Math.sin(a) * 2]}>
            <sphereGeometry args={[0.18, 10, 8]} /><meshStandardMaterial color="#e1f5fe" transparent opacity={0.8} />
          </mesh>
        );
      })}
      <group position={[-2.6, 0, 3]} rotation={[0, 0.5, 0]}><Glitchy t={t} talk={talk("glitchy")} face="wow" /></group>
    </>
  );
};

const Bath: React.FC<SceneArgs> = ({ t, lt, d, talk }) => {
  const k = interpolate(lt, [0, Math.min(2.4, d)], [0, 1], ease);
  return (
    <>
      <Cam pos={mix([0, 2.3, 2.6], [0, 4.2, 9], k)} look={[0, 1.5, 0]} />
      <hemisphereLight args={["#ffffff", "#cfeaf8", 1.4]} />
      <directionalLight position={[3, 8, 6]} intensity={1.8} />
      {/* the tub */}
      <mesh position={[0, 0.7, 0]}><boxGeometry args={[5.2, 1.4, 2.6]} /><Mat c="#ffffff" r={0.3} /></mesh>
      <mesh position={[0, 1.36, 0]}><boxGeometry args={[4.8, 0.1, 2.2]} /><Mat c="#7fd4ff" r={0.15} o={0.85} /></mesh>
      {Array.from({ length: 34 }).map((_, i) => (
        <mesh key={i} position={[-2.2 + random(`fb${i}`) * 4.4, 1.45 + random(`fy${i}`) * 0.25, -0.9 + random(`fz${i}`) * 1.8]}>
          <sphereGeometry args={[0.12 + random(`fr${i}`) * 0.18, 12, 10]} /><Mat c="#ffffff" r={0.4} />
        </mesh>
      ))}
      <group position={[-0.6, 0.1, 0.1]} scale={0.9}><Glitchy t={t} talk={talk("glitchy")} /></group>
      <group position={[1.5, 1.42 + Math.sin(t * 2) * 0.05, 0.3]}><Duck s={0.28} t={t} /></group>
      <group position={[-0.1, 2.0, 0.55]} rotation={[-0.5, 0, 0.2]}><Straw len={0.9} r={0.035} /></group>
    </>
  );
};

// ---------------------------------------------------------------- 2D layers: title, fact cards, captions, end card
export const Card: React.FC<{ lt: number; children: React.ReactNode; top?: number }> = ({ lt, children, top = 300 }) => {
  const s = interpolate(lt, [0, 0.45], [0.6, 1], { ...clamp, easing: Easing.out(Easing.back(2)) });
  return (
    <div style={{ position: "absolute", left: 90, right: 90, top, display: "flex", justifyContent: "center", scale: String(s), opacity: interpolate(lt, [0, 0.2], [0, 1], clamp) }}>
      <div style={{ background: "#ffffff", color: INK, borderRadius: 40, padding: "26px 40px", textAlign: "center", fontFamily: FREDOKA, fontWeight: 700,
        boxShadow: `0 12px 0 ${INK}`, border: `6px solid ${INK}` }}>{children}</div>
    </div>
  );
};

export const Big: React.FC<{ children: React.ReactNode; c?: string; size?: number }> = ({ children, c = "#ff7a59", size = 120 }) => (
  <div style={{ fontSize: size, lineHeight: 1, color: c }}>{children}</div>
);
export const Small: React.FC<{ children: React.ReactNode }> = ({ children }) => <div style={{ fontSize: 46, lineHeight: 1.15, marginTop: 10 }}>{children}</div>;

const Overlays: React.FC<{ scene: string; lt: number; d: number; title: string }> = ({ scene, lt, d, title }) => {
  if (scene === "beach" && lt < 3.2) {
    return (
      <div style={{ position: "absolute", left: 60, right: 60, top: 180, textAlign: "center", fontFamily: FREDOKA, fontWeight: 700, fontSize: 92, lineHeight: 1.02,
        color: "#fff", textShadow: `0 8px 0 ${INK}, 0 0 30px rgba(0,0,0,.25)`, scale: String(interpolate(lt, [0, 0.5], [0.5, 1], { ...clamp, easing: Easing.out(Easing.back(2)) })),
        opacity: interpolate(lt, [2.7, 3.2], [1, 0], clamp) }}>{title}</div>
    );
  }
  if (scene === "earth") return <Card lt={lt}><Big c={CYAN} size={170}>71%</Big><Small>of Earth is ocean 🌊</Small></Card>;
  if (scene === "counter") {
    const years = Math.floor(interpolate(lt, [0.6, Math.max(1.2, d - 2)], [0, 40], ease));
    return (
      <Card lt={lt}>
        <Small>1 liter every second…</Small>
        <Big size={112}>{years >= 40 ? "40,000,000,000,000+" : `${years},000,000,000,000`}</Big>
        <Small>years ⏳</Small>
      </Card>
    );
  }
  if (scene === "salt" && lt > 2) return <Card lt={lt - 2} top={260}><Big c="#ff7a59" size={110}>1 L = 35 g</Big><Small>of salt 🧂 · don't drink seawater!</Small></Card>;
  if (scene === "deep" && lt > d * 0.45) return <Card lt={lt - d * 0.45} top={240}><Big c={CYAN} size={120}>11 km</Big><Small>deep · Everest is 8.8 km 🏔️</Small></Card>;
  if (scene === "end") {
    return (
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily: FREDOKA, fontWeight: 700, textAlign: "center", padding: 80 }}>
        <div style={{ fontSize: 96, color: "#fff", textShadow: `0 8px 0 ${INK}`, lineHeight: 1.05, scale: String(interpolate(lt, [0, 0.5], [0.6, 1], { ...clamp, easing: Easing.out(Easing.back(2)) })) }}>
          What should Glitchy try next?
        </div>
        <div style={{ marginTop: 50, fontSize: 56, background: PINK, color: "#fff", padding: "18px 44px", borderRadius: 999, border: `6px solid ${INK}` }}>Tell us in the comments! 💬</div>
        <div style={{ marginTop: 40, fontSize: 44, color: INK }}>Subscribe for more fun facts ⭐</div>
      </AbsoluteFill>
    );
  }
  return null;
};

const Caption: React.FC<{ line?: { who: string; text: string; start: number }; t: number }> = ({ line, t }) => {
  if (!line) return null;
  const w = WHO[line.who] || WHO.narrator;
  return (
    <div style={{ position: "absolute", left: 60, right: 60, bottom: 170, display: "flex", justifyContent: "center",
      opacity: interpolate(t - line.start, [0, 0.15], [0, 1], clamp) }}>
      <div style={{ background: "rgba(255,255,255,.95)", border: `5px solid ${INK}`, borderRadius: 34, padding: "18px 30px", fontFamily: FREDOKA, color: INK, textAlign: "center",
        boxShadow: `0 8px 0 ${INK}` }}>
        {w.name ? <div style={{ fontWeight: 700, fontSize: 38, color: w.color, marginBottom: 4 }}>{w.name}</div> : null}
        <div style={{ fontWeight: 500, fontSize: 50, lineHeight: 1.18 }}>{line.text}</div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- composition
export const OceanStory: React.FC<OceanStoryProps> = ({ audio, lines, scenes, title }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const sc = scenes.find((s) => t >= s.start && t < s.end) || scenes[scenes.length - 1];
  const lt = t - sc.start;
  const d = sc.end - sc.start;
  const line = lines.find((l) => t >= l.start && t < l.end + 0.25);
  const talk = (who: string) => Boolean(line && line.who === who && t < line.end);
  const args: SceneArgs = { t, lt, d, talk };
  const fade = Math.min(interpolate(lt, [0, 0.25], [0, 1], clamp), interpolate(lt, [d - 0.2, d], [1, 0], clamp));
  return (
    <AbsoluteFill style={{ background: BG[sc.id] || BG.beach, backgroundSize: sc.id === "bath" ? "auto" : undefined }}>
      {sc.id !== "end" ? (
        <AbsoluteFill style={{ opacity: fade }}>
          <ThreeCanvas width={W} height={H} camera={{ fov: 48 }} gl={{ alpha: true, antialias: true }}>
            {sc.id === "beach" && <Beach {...args} />}
            {sc.id === "crab" && <Beach {...args} crab />}
            {sc.id === "earth" && <Space {...args} />}
            {sc.id === "slurp" && <Beach {...args} slurp />}
            {sc.id === "counter" && <Counter {...args} />}
            {sc.id === "salt" && <Salt {...args} />}
            {sc.id === "deep" && <Deep {...args} />}
            {sc.id === "animals" && <Animals {...args} />}
            {sc.id === "duck" && <DuckScene {...args} />}
            {sc.id === "bath" && <Bath {...args} />}
          </ThreeCanvas>
        </AbsoluteFill>
      ) : null}
      <Overlays scene={sc.id} lt={lt} d={d} title={title} />
      {sc.id !== "end" ? <Caption line={line} t={t} /> : null}
      <div style={{ position: "absolute", top: 60, left: 60, fontFamily: FREDOKA, fontWeight: 700, fontSize: 34, color: "#fff", background: "rgba(29,43,83,.55)",
        padding: "8px 22px", borderRadius: 999 }}>GlitchPlayClips</div>
      {scenes.map((s, i) => (i ? (
        <Sequence key={s.id + i} from={Math.round(s.start * fps)} durationInFrames={Math.round(0.8 * fps)}>
          <Audio src={staticFile("sfx/whoosh.wav")} volume={0.12} />
        </Sequence>
      ) : null))}
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- channel profile picture (800x800, shown as a circle)
export const channelIconSchema = z.object({ variant: z.enum(["kuning", "laut", "pink"]) });
export const ChannelIcon: React.FC<z.infer<typeof channelIconSchema>> = ({ variant }) => {
  const bg = { kuning: "radial-gradient(circle at 50% 40%, #ffe66d 0%, #ffb627 75%)", laut: "radial-gradient(circle at 50% 35%, #6fd3ff 0%, #0277bd 80%)", pink: "radial-gradient(circle at 50% 40%, #ffb3d9 0%, #ff4fa3 80%)" }[variant];
  const q = { kuning: PINK, laut: "#ffd23f", pink: "#ffd23f" }[variant];
  return (
    <AbsoluteFill style={{ background: bg }}>
      <ThreeCanvas width={800} height={800} camera={{ fov: 32 }} gl={{ alpha: true, antialias: true }}>
        <Cam pos={[0.15, 2.15, 4.4]} look={[0.15, 1.95, 0]} />
        <hemisphereLight args={["#ffffff", "#ffd7a8", 1.4]} />
        <directionalLight position={[3, 5, 6]} intensity={2.3} />
        <group position={[-0.25, 0, 0]} rotation={[0, 0.25, 0]}>
          <Glitchy t={0.6} talk={false} face="wow" />
        </group>
        {variant === "laut" ? <group position={[1.25, 1.05, 0.6]} rotation={[0, -0.5, 0]} scale={0.75}><Crab t={0.4} talk={false} /></group> : null}
      </ThreeCanvas>
      <div style={{ position: "absolute", right: 120, top: 70, fontFamily: FREDOKA, fontWeight: 700, fontSize: 260, lineHeight: 1, color: q,
        WebkitTextStroke: `14px ${INK}`, paintOrder: "stroke", rotate: "14deg", textShadow: `0 12px 0 ${INK}` }}>?</div>
    </AbsoluteFill>
  );
};
