import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useMemo } from "react";
import { AbsoluteFill, random } from "remotion";
import * as THREE from "three";
import { Eye, Mat } from "./AnimalParts";
import { Chameleon, Elephant, Flamingo, Giraffe, Koala, Lion, MantisShrimp, Olm, Panda, Seahorse } from "./Animals3DMore";

// Detailed toy-style sea animals for the Glitchplay Kids cartoons (user, 3 Des 2026: "perbaiki gambar hewannya biar
// bagus"): proper fins and tails that move, eyes with whites and pupils, two-tone bodies, patterns.

/** flat fin made from a triangle-ish shape, extruded thin */
const useFin = (w: number, h: number, kind: "tri" | "fork" | "round" = "tri") =>
  useMemo(() => {
    const s = new THREE.Shape();
    if (kind === "fork") {
      s.moveTo(0, 0); s.quadraticCurveTo(w * 0.5, h * 0.2, w, h); s.quadraticCurveTo(w * 0.7, 0, w, -h); s.quadraticCurveTo(w * 0.5, -h * 0.2, 0, 0);
    } else if (kind === "round") {
      s.moveTo(0, 0); s.quadraticCurveTo(w * 0.2, h, w, h * 0.6); s.quadraticCurveTo(w * 1.05, 0, w * 0.6, -h * 0.25); s.lineTo(0, 0);
    } else {
      s.moveTo(0, 0); s.quadraticCurveTo(w * 0.35, h * 1.05, w, h * 0.7); s.lineTo(w * 0.85, 0); s.lineTo(0, 0);
    }
    return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
  }, [w, h, kind]);

const FISH = [
  { body: "#ff8a3d", belly: "#ffe0b2", stripe: "#ffffff", fin: "#ff6d00" }, // clownfish-like
  { body: "#29b6f6", belly: "#e1f5fe", stripe: "#ffd600", fin: "#0288d1" },
  { body: "#ffca28", belly: "#fff8e1", stripe: "#1d2b53", fin: "#ffa000" },
  { body: "#ab47bc", belly: "#f3e5f5", stripe: "#ffd54f", fin: "#7b1fa2" },
  { body: "#26c6a6", belly: "#e0f2f1", stripe: "#ff7043", fin: "#00897b" },
];

/** one fish: torpedo body, belly, two stripes, forked tail that wags, dorsal + side fins, big eyes */
export const SeaFish: React.FC<{ i: number; t: number; scale?: number; at?: [number, number, number] }> = ({ i, t, scale = 1, at }) => {
  const p = FISH[i % FISH.length];
  const y = -2.5 + random(`fy${i}`) * 6.5;
  const z = -6 + random(`fz${i}`) * 6;
  const speed = 1.0 + random(`fs${i}`) * 1.1;
  const x = ((t * speed + random(`fx${i}`) * 26) % 26) - 13;
  const wag = Math.sin(t * 9 + i) * 0.45;
  const tail = useFin(0.7, 0.5, "fork");
  const dorsal = useFin(0.6, 0.32);
  const side = useFin(0.26, 0.14, "round");
  return (
    <group position={at || [x, y + Math.sin(t * 1.8 + i) * 0.35, z]} scale={at ? scale : scale * (0.8 + random(`fk${i}`) * 0.5)} rotation={[0, wag * 0.15, Math.sin(t * 2 + i) * 0.06]}>
      <mesh scale={[1.5, 0.78, 0.48]}><sphereGeometry args={[0.6, 32, 20]} /><Mat c={p.body} /></mesh>
      <mesh position={[0.08, -0.22, 0]} scale={[1.2, 0.42, 0.44]}><sphereGeometry args={[0.6, 24, 16]} /><Mat c={p.belly} /></mesh>
      {[0.25, -0.25].map((sx) => (
        <mesh key={sx} position={[sx, 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1.01, 1, 0.65]}>
          <cylinderGeometry args={[0.47, 0.47, 0.09, 28, 1, true]} /><meshStandardMaterial color={p.stripe} roughness={0.4} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <group position={[-0.82, 0, -0.015]} rotation={[0, wag, 0]}>
        <mesh geometry={tail} rotation={[0, Math.PI, 0]} position={[0, 0, 0.03]}><Mat c={p.fin} /></mesh>
      </group>
      <mesh geometry={dorsal} position={[-0.3, 0.42, -0.015]} rotation={[0, 0, 0.1]}><Mat c={p.fin} /></mesh>
      {[1, -1].map((s) => (
        <group key={s} position={[0.25, -0.12, s * 0.3]} rotation={[s * 0.4, s * (0.6 + Math.sin(t * 7 + i) * 0.35), -0.4]}>
          <mesh geometry={side} rotation={[0, Math.PI, 0]}><Mat c={p.fin} /></mesh>
        </group>
      ))}
      {[1, -1].map((s) => (
        <group key={s} position={[0.5, 0.1, s * 0.25]} rotation={[0, s * 0.9, 0]}><Eye s={0.95} /></group>
      ))}
      <mesh position={[0.79, -0.08, 0]} rotation={[0, 0, Math.PI / 2]}><torusGeometry args={[0.07, 0.022, 8, 16, Math.PI]} /><Mat c="#7a1f2b" /></mesh>
    </group>
  );
};

/** blue whale: long body (head at -x, it swims that way), pale belly, side flippers, a small dorsal fin and
 * horizontal flukes that beat up and down */
export const Whale: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at }) => {
  const beat = Math.sin(t * 2.2) * 0.3;
  return (
    <group position={at || [12 - ((t * 0.9) % 30), 4.2 + Math.sin(t * 0.7) * 0.3, -13]} rotation={[0, 0, Math.sin(t * 0.8) * 0.04]} scale={0.85}>
      <mesh scale={[3.0, 1.15, 1.25]}><sphereGeometry args={[1, 40, 24]} /><Mat c="#4a78c2" r={0.5} /></mesh>
      <mesh position={[-0.3, -0.42, 0]} scale={[2.6, 0.72, 1.05]}><sphereGeometry args={[1, 32, 20]} /><Mat c="#dce9f7" /></mesh>
      {Array.from({ length: 5 }).map((_, k) => (
        <mesh key={k} position={[-1.6, -0.9, -0.5 + k * 0.25]} rotation={[0, 0, Math.PI / 2 - 0.08]} scale={[1, 1, 1]}>
          <capsuleGeometry args={[0.025, 1.6, 4, 8]} /><Mat c="#b6cbe4" />
        </mesh>
      ))}
      {/* tail stock tapering to the flukes */}
      <mesh position={[3.2, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}><coneGeometry args={[0.75, 2.2, 28]} /><Mat c="#4a78c2" r={0.5} /></mesh>
      <group position={[4.2, 0.12, 0]} rotation={[0, 0, beat]}>
        {[1, -1].map((s) => (
          <mesh key={s} position={[0.35, 0, s * 0.55]} rotation={[0, s * 0.5, 0]} scale={[0.75, 0.1, 0.55]}><sphereGeometry args={[1, 24, 12]} /><Mat c="#3f6ab0" /></mesh>
        ))}
      </group>
      <mesh position={[1.4, 1.05, 0]} rotation={[0, 0, -0.5]} scale={[0.45, 0.35, 0.08]}><sphereGeometry args={[1, 16, 10]} /><Mat c="#3f6ab0" /></mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[-1.0, -0.55, s * 1.15]} rotation={[s * (0.5 + Math.sin(t * 2) * 0.15), s * 0.4, 0.35]} scale={[0.9, 0.08, 0.32]}>
          <sphereGeometry args={[1, 20, 10]} /><Mat c="#3f6ab0" />
        </mesh>
      ))}
      {[1, -1].map((s) => (
        <group key={s} position={[-2.15, 0.15, s * 0.92]} rotation={[0, s > 0 ? -0.4 : Math.PI + 0.4, 0]}><Eye s={1.5} /></group>
      ))}
      <mesh position={[-2.85, -0.25, 0]} rotation={[Math.PI / 2, 0, 0.25]}><torusGeometry args={[0.55, 0.035, 8, 24, Math.PI * 0.9]} /><Mat c="#26436f" /></mesh>
    </group>
  );
};

/** sea turtle: patterned shell, pale plastron, head with eyes, paddling front flippers */
export const Turtle: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at }) => {
  const front = useFin(1.0, 0.35, "round");
  const back = useFin(0.45, 0.25, "round");
  const paddle = Math.sin(t * 3.2) * 0.55;
  const plates = useMemo(() => {
    const out: [number, number, number][] = [[0, 0.52, 0]];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; out.push([Math.cos(a) * 0.55, 0.42, Math.sin(a) * 0.68]); }
    return out;
  }, []);
  return (
    <group position={at || [((t * 1.1) % 26) - 13, 1.4 + Math.sin(t) * 0.4, -5]} rotation={[0, Math.PI / 2, Math.sin(t * 1.5) * 0.05]}>
      <mesh scale={[1, 0.5, 1.25]}><sphereGeometry args={[1, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2]} /><Mat c="#3f8f3a" r={0.6} /></mesh>
      {plates.map((p, k) => (
        <mesh key={k} position={p} rotation={[k ? 0.35 * Math.sin((k / 6) * Math.PI * 2) : 0, 0, k ? -0.35 * Math.cos((k / 6) * Math.PI * 2) : 0]} scale={[1, 0.25, 1]}>
          <cylinderGeometry args={[0.26, 0.28, 0.2, 6]} /><Mat c="#6fbf4a" r={0.5} />
        </mesh>
      ))}
      <mesh position={[0, -0.05, 0]} scale={[0.95, 0.18, 1.18]}><sphereGeometry args={[1, 24, 12]} /><Mat c="#f2e3a6" /></mesh>
      <group position={[0, 0.05, 1.35]}>
        <mesh scale={[0.85, 0.75, 1.1]}><sphereGeometry args={[0.36, 20, 14]} /><Mat c="#9ccc65" /></mesh>
        {[1, -1].map((s) => <group key={s} position={[s * 0.2, 0.12, 0.22]} rotation={[0, s * 0.5, 0]}><Eye s={0.85} /></group>)}
        <mesh position={[0, -0.08, 0.38]} rotation={[0, 0, Math.PI]}><torusGeometry args={[0.08, 0.02, 6, 12, Math.PI]} /><Mat c="#33691e" /></mesh>
      </group>
      {[1, -1].map((s) => (
        <group key={s} position={[s * 0.8, -0.02, 0.55]} rotation={[0, s * (0.5 + paddle * 0.5), s * paddle * 0.6]}>
          <mesh geometry={front} rotation={[Math.PI / 2, 0, s > 0 ? 0 : Math.PI]}><Mat c="#9ccc65" /></mesh>
        </group>
      ))}
      {[1, -1].map((s) => (
        <group key={s} position={[s * 0.6, -0.02, -0.95]} rotation={[0, s * (2.4 - paddle * 0.3), 0]}>
          <mesh geometry={back} rotation={[Math.PI / 2, 0, s > 0 ? 0 : Math.PI]}><Mat c="#9ccc65" /></mesh>
        </group>
      ))}
    </group>
  );
};

/** Bubbles the crab: spotted shell, eye stalks, real pincers that open and close, eight walking legs */
export const Crab: React.FC<{ t: number; talk: boolean }> = ({ t, talk }) => {
  const snip = talk ? 0.25 + Math.abs(Math.sin(t * 9)) * 0.35 : 0.15 + Math.sin(t * 2) * 0.05;
  const wave = talk ? Math.sin(t * 6) * 0.25 : Math.sin(t * 1.6) * 0.08;
  const blink = t % 2.8 < 0.12 ? 0.15 : 1;
  return (
    <group>
      <mesh position={[0, 0.36, 0]} scale={[1.1, 0.55, 0.85]}><sphereGeometry args={[0.5, 32, 20]} /><Mat c="#ff5a36" r={0.4} /></mesh>
      <mesh position={[0, 0.28, 0.05]} scale={[1.0, 0.3, 0.8]}><sphereGeometry args={[0.5, 24, 12]} /><Mat c="#ffb199" /></mesh>
      {[[-0.2, 0.18], [0.15, 0.25], [0.28, 0.05], [-0.05, 0.02], [-0.3, -0.1]].map(([x, z], k) => (
        <mesh key={k} position={[x, 0.6, z]} scale={[1, 0.35, 1]}><sphereGeometry args={[0.05 + (k % 2) * 0.02, 10, 8]} /><Mat c="#d84315" /></mesh>
      ))}
      {[-0.17, 0.17].map((x) => (
        <group key={x} position={[x, 0.58, 0.2]} rotation={[0.2, 0, x * 0.8 + Math.sin(t * 3 + x * 9) * 0.1]}>
          <mesh position={[0, 0.16, 0]}><cylinderGeometry args={[0.03, 0.04, 0.32, 10]} /><Mat c="#ff5a36" /></mesh>
          <group position={[0, 0.36, 0.02]}><Eye s={1.1} blink={blink} /></group>
        </group>
      ))}
      {/* arms + pincers */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.5, 0.42, 0.25]} rotation={[0, s * -0.35, s * (0.35 + wave)]}>
          <mesh position={[s * 0.16, 0, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[0.05, 0.22, 4, 10]} /><Mat c="#ff5a36" /></mesh>
          <group position={[s * 0.42, 0.06, 0]}>
            <mesh scale={[1.15, 0.85, 0.7]}><sphereGeometry args={[0.17, 20, 14]} /><Mat c="#ff7043" r={0.35} /></mesh>
            {/* fixed finger + moving finger */}
            <mesh position={[s * 0.2, 0.06, 0]} rotation={[0, 0, s * -Math.PI / 2 + s * 0.1]}><coneGeometry args={[0.07, 0.3, 12]} /><Mat c="#ff7043" /></mesh>
            <group position={[s * 0.08, -0.05, 0]} rotation={[0, 0, s * -snip]}>
              <mesh position={[s * 0.14, -0.04, 0]} rotation={[0, 0, s * -Math.PI / 2 - s * 0.2]}><coneGeometry args={[0.055, 0.26, 12]} /><Mat c="#ff8a65" /></mesh>
            </group>
          </group>
        </group>
      ))}
      {/* legs: two segments each, stepping */}
      {[-1, 1].flatMap((s) => [0, 1, 2, 3].map((k) => {
        const step = Math.sin(t * 7 + k * 1.3 + (s > 0 ? 0 : Math.PI)) * 0.15;
        return (
          <group key={`${s}${k}`} position={[s * 0.42, 0.22, -0.25 + k * 0.15]} rotation={[0, 0, s * (0.9 + step)]}>
            <mesh position={[s * 0.15, 0, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[0.028, 0.22, 4, 8]} /><Mat c="#e64a19" /></mesh>
            <group position={[s * 0.29, 0, 0]} rotation={[0, 0, s * 1.1]}>
              <mesh position={[s * 0.12, 0, 0]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[0.022, 0.2, 4, 8]} /><Mat c="#e64a19" /></mesh>
            </group>
          </group>
        );
      }))}
      <mesh position={[0, 0.3, 0.42]} scale={[1, talk ? 0.5 + Math.abs(Math.sin(t * 16)) * 0.6 : 0.3, 0.4]}><sphereGeometry args={[0.07, 12, 10]} /><Mat c="#7a1f2b" /></mesh>
    </group>
  );
};

/** octopus: round head, big eyes, eight curling tentacles with suckers */
export const Octopus: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at = [0, 0, 0] }) => (
  <group position={at}>
    <mesh position={[0, 1.15, 0]} scale={[1, 1.15, 0.95]}><sphereGeometry args={[0.75, 32, 24]} /><Mat c="#b05ad6" r={0.35} /></mesh>
    {[[-0.3, 1.5, 0.45], [0.25, 1.75, 0.3], [0.05, 1.35, 0.62]].map((p, k) => (
      <mesh key={k} position={p as [number, number, number]} scale={[1, 1, 0.3]}><sphereGeometry args={[0.08, 10, 8]} /><Mat c="#d38bef" /></mesh>
    ))}
    {[1, -1].map((s) => <group key={s} position={[s * 0.3, 1.0, 0.6]} rotation={[0, s * 0.35, 0]}><Eye s={1.6} blink={t % 3 < 0.12 ? 0.15 : 1} /></group>)}
    <mesh position={[0, 0.72, 0.68]} rotation={[0, 0, Math.PI]}><torusGeometry args={[0.12, 0.03, 8, 16, Math.PI]} /><Mat c="#6a1b9a" /></mesh>
    {Array.from({ length: 8 }).map((_, k) => {
      const a = (k / 8) * Math.PI * 2;
      return (
        <group key={k} position={[Math.cos(a) * 0.45, 0.55, Math.sin(a) * 0.45]} rotation={[0, -a, 0]}>
          {Array.from({ length: 7 }).map((__, j) => {
            const curl = Math.sin(t * 2.5 + k * 0.8 + j * 0.5) * 0.25 + j * 0.12;
            const x = 0.18 * j + Math.sin(curl) * 0.1 * j;
            const y = -0.12 * j + Math.cos(t * 2 + k + j * 0.6) * 0.04 * j;
            const r = 0.17 - j * 0.019;
            return (
              <group key={j} position={[x, y, 0]}>
                <mesh><sphereGeometry args={[r, 14, 10]} /><Mat c="#b05ad6" r={0.35} /></mesh>
                {j % 2 ? <mesh position={[0, -r * 0.8, 0]} scale={[1, 0.4, 1]}><sphereGeometry args={[r * 0.45, 10, 6]} /><Mat c="#f3c1ff" /></mesh> : null}
              </group>
            );
          })}
        </group>
      );
    })}
  </group>
);

/** emperor-style penguin: black back, white belly with a yellow neck patch, orange beak and feet, flapping flippers */
export const Penguin: React.FC<{ t: number; at?: [number, number, number]; scale?: number }> = ({ t, at = [0, 0, 0], scale = 1 }) => {
  const flap = Math.sin(t * 6) * 0.35;
  const waddle = Math.sin(t * 4) * 0.08;
  return (
    <group position={at} scale={scale} rotation={[0, 0, waddle]}>
      <mesh position={[0, 0.85, 0]} scale={[0.72, 1.05, 0.68]}><sphereGeometry args={[0.75, 32, 24]} /><Mat c="#1d2433" r={0.4} /></mesh>
      <mesh position={[0, 0.8, 0.2]} scale={[0.58, 0.9, 0.5]}><sphereGeometry args={[0.75, 28, 20]} /><Mat c="#f7f7f2" /></mesh>
      <mesh position={[0, 1.42, 0.2]} scale={[0.6, 0.25, 0.35]}><sphereGeometry args={[0.6, 20, 12]} /><Mat c="#ffc93c" /></mesh>
      <mesh position={[0, 1.72, 0]} scale={[0.95, 0.9, 0.95]}><sphereGeometry args={[0.42, 28, 20]} /><Mat c="#1d2433" r={0.4} /></mesh>
      {[1, -1].map((s) => <group key={s} position={[s * 0.16, 1.8, 0.33]} rotation={[0, s * 0.3, 0]}><Eye s={0.9} /></group>)}
      <mesh position={[0, 1.66, 0.43]} rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[0.08, 0.28, 12]} /><Mat c="#ff8a1f" /></mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * 0.55, 0.95, 0]} rotation={[0, 0, s * (0.25 + flap)]} scale={[0.14, 0.6, 0.35]}><sphereGeometry args={[0.75, 16, 12]} /><Mat c="#1d2433" /></mesh>
      ))}
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * 0.2, 0.06, 0.18]} scale={[0.6, 0.18, 1]}><sphereGeometry args={[0.25, 14, 8]} /><Mat c="#ff8a1f" /></mesh>
      ))}
    </group>
  );
};

/** axolotl: pink body, wide smiling head, three feathery gills each side, little legs, tail fin */
export const Axolotl: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at = [0, 0, 0] }) => {
  const swim = Math.sin(t * 3) * 0.25;
  return (
    <group position={at} rotation={[0, 0, Math.sin(t * 1.5) * 0.04]}>
      <mesh position={[-0.2, 0.55, 0]} scale={[1.5, 0.55, 0.6]}><sphereGeometry args={[0.6, 32, 20]} /><Mat c="#ffb3c7" r={0.3} /></mesh>
      <group position={[-1.2, 0.58, 0]} rotation={[0, swim, 0]}>
        <mesh position={[-0.35, 0, 0]} scale={[0.9, 0.45, 0.08]}><sphereGeometry args={[0.6, 20, 12]} /><Mat c="#ffc7d6" /></mesh>
      </group>
      <mesh position={[0.85, 0.65, 0]} scale={[0.75, 0.6, 0.9]}><sphereGeometry args={[0.55, 32, 20]} /><Mat c="#ffb3c7" r={0.3} /></mesh>
      {[1, -1].map((s) => [0, 1, 2].map((k) => (
        <group key={`${s}${k}`} position={[0.62, 0.85 + k * 0.17 - 0.1, s * 0.42]} rotation={[s * (0.6 + k * 0.35), 0, 0.5 - k * 0.15 + Math.sin(t * 4 + k) * 0.08]}>
          {[0, 1, 2, 3].map((j) => (
            <mesh key={j} position={[0, 0.1 + j * 0.1, 0]}><sphereGeometry args={[0.07 - j * 0.008, 10, 8]} /><Mat c="#ff4f7b" /></mesh>
          ))}
        </group>
      )))}
      {[1, -1].map((s) => <group key={s} position={[1.12, 0.78, s * 0.3]} rotation={[0, s * 0.8 + 0.6, 0]}><Eye s={0.8} /></group>)}
      <mesh position={[1.22, 0.62, 0]} rotation={[0, Math.PI / 2, Math.PI]} scale={[1, 0.6, 1]}><torusGeometry args={[0.14, 0.022, 8, 20, Math.PI]} /><Mat c="#c2185b" /></mesh>
      {[[0.35, 1], [0.35, -1], [-0.75, 1], [-0.75, -1]].map(([x, s], k) => (
        <mesh key={k} position={[x, 0.2, s * 0.35]} rotation={[s * 0.4, 0, Math.sin(t * 5 + k) * 0.4]}><capsuleGeometry args={[0.06, 0.25, 4, 8]} /><Mat c="#ffb3c7" /></mesh>
      ))}
    </group>
  );
};

/** narwhal: spotted grey whale with a long spiral tusk */
export const Narwhal: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at = [0, 0, 0] }) => {
  const beat = Math.sin(t * 2.6) * 0.3;
  const spots = useMemo(() => Array.from({ length: 14 }).map((_, k) => [-1.2 + random(`nx${k}`) * 2.6, 0.2 + random(`ny${k}`) * 0.55, -0.55 + random(`nz${k}`) * 1.1] as [number, number, number]), []);
  return (
    <group position={at} rotation={[0, 0, Math.sin(t) * 0.04]}>
      <mesh scale={[2.0, 0.75, 0.8]}><sphereGeometry args={[1, 36, 22]} /><Mat c="#8a9bb0" r={0.5} /></mesh>
      <mesh position={[0, -0.25, 0]} scale={[1.8, 0.5, 0.72]}><sphereGeometry args={[1, 28, 16]} /><Mat c="#e3e8ef" /></mesh>
      {spots.map((p, k) => <mesh key={k} position={p} scale={[1, 0.4, 1]}><sphereGeometry args={[0.1, 8, 6]} /><Mat c="#5b6b80" /></mesh>)}
      <mesh position={[2.05, 0.05, 0]} rotation={[0, 0, Math.PI / 2]}><coneGeometry args={[0.5, 1.3, 24]} /><Mat c="#8a9bb0" /></mesh>
      <group position={[2.75, 0.06, 0]} rotation={[0, 0, beat]}>
        {[1, -1].map((s) => <mesh key={s} position={[0.3, 0, s * 0.42]} rotation={[0, s * 0.5, 0]} scale={[0.55, 0.08, 0.42]}><sphereGeometry args={[1, 20, 10]} /><Mat c="#6f8199" /></mesh>)}
      </group>
      {/* the tusk: a long thin cone with spiral rings */}
      <group position={[-2.0, 0.15, 0]} rotation={[0, 0, Math.PI / 2 + 0.08]}>
        <mesh position={[0, 1.2, 0]}><coneGeometry args={[0.09, 2.4, 16]} /><Mat c="#f4ecd8" r={0.3} /></mesh>
        {Array.from({ length: 9 }).map((_, k) => (
          <mesh key={k} position={[0, 0.25 + k * 0.24, 0]} rotation={[Math.PI / 2 + 0.3, 0, 0]}><torusGeometry args={[0.085 - k * 0.008, 0.012, 6, 16]} /><Mat c="#d9cdb0" /></mesh>
        ))}
      </group>
      {[1, -1].map((s) => <mesh key={s} position={[-0.6, -0.45, s * 0.7]} rotation={[s * 0.6, s * 0.3, 0.4 + Math.sin(t * 2) * 0.15]} scale={[0.5, 0.06, 0.2]}><sphereGeometry args={[1, 14, 8]} /><Mat c="#6f8199" /></mesh>)}
      {[1, -1].map((s) => <group key={s} position={[-1.55, 0.18, s * 0.55]} rotation={[0, s > 0 ? -0.5 : Math.PI + 0.5, 0]}><Eye s={1.1} /></group>)}
    </group>
  );
};

/** arctic fox: fluffy white body, pointy ears, black nose, big bushy tail */
export const ArcticFox: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at = [0, 0, 0] }) => {
  const wag = Math.sin(t * 5) * 0.35;
  return (
    <group position={at}>
      <mesh position={[0, 0.75, 0]} scale={[1.1, 0.62, 0.6]}><sphereGeometry args={[0.7, 32, 22]} /><Mat c="#f4f6fb" r={0.8} /></mesh>
      <group position={[-0.62, 0.85, 0]} rotation={[0, wag, 0.45]}>
        <mesh position={[-0.38, 0, 0]} scale={[1.0, 0.46, 0.46]}><sphereGeometry args={[0.6, 22, 16]} /><Mat c="#ffffff" r={0.9} /></mesh>
        <mesh position={[-0.92, 0.02, 0]} scale={[0.5, 0.34, 0.34]}><sphereGeometry args={[0.5, 16, 12]} /><Mat c="#dfe6f2" r={0.9} /></mesh>
      </group>
      <group position={[0.85, 1.2, 0]} rotation={[0, 0, Math.sin(t * 1.5) * 0.08]}>
        <mesh scale={[0.85, 0.75, 0.75]}><sphereGeometry args={[0.45, 28, 20]} /><Mat c="#f4f6fb" r={0.8} /></mesh>
        <mesh position={[0.42, -0.08, 0]} rotation={[0, 0, -Math.PI / 2]}><coneGeometry args={[0.18, 0.4, 16]} /><Mat c="#f4f6fb" r={0.8} /></mesh>
        <mesh position={[0.63, -0.08, 0]}><sphereGeometry args={[0.055, 10, 8]} /><Mat c="#141824" /></mesh>
        {[1, -1].map((s) => (
          <mesh key={s} position={[-0.02, 0.38, s * 0.2]} rotation={[s * 0.25, 0, 0]}><coneGeometry args={[0.12, 0.32, 12]} /><Mat c="#f4f6fb" r={0.8} /></mesh>
        ))}
        {[1, -1].map((s) => <group key={s} position={[0.22, 0.08, s * 0.24]} rotation={[0, s > 0 ? 0.4 : Math.PI - 0.4, 0]}><Eye s={0.75} /></group>)}
      </group>
      {[[0.45, 0.25], [0.45, -0.25], [-0.45, 0.25], [-0.45, -0.25]].map(([x, z], k) => (
        <mesh key={k} position={[x, 0.22, z]} rotation={[0, 0, Math.sin(t * 6 + k * 1.6) * 0.15]}><capsuleGeometry args={[0.11, 0.28, 4, 10]} /><Mat c="#e8ecf4" r={0.8} /></mesh>
      ))}
    </group>
  );
};

/** three-toed sloth: hangs under a branch by its long hooked claws, pale face with a dark eye mask, slow sway */
export const Sloth: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at = [0, 0, 0] }) => {
  const sway = Math.sin(t * 0.9) * 0.05;
  const blink = t % 3.6 < 0.3 ? 0.12 : 0.8; // sleepy eyes
  const fur = "#a58a6b";
  return (
    <group position={at}>
      <mesh position={[0, 2.3, 0]} rotation={[0, 0, Math.PI / 2 + 0.03]}><cylinderGeometry args={[0.12, 0.15, 3.4, 16]} /><Mat c="#7a5236" r={0.9} /></mesh>
      {[[-1.35, 2.5, 0.1, 0.5], [-1.1, 2.1, 0.12, -0.6], [1.3, 2.52, 0.1, -0.4], [1.45, 2.08, 0.1, 0.5]].map(([x, y, z, r], k) => (
        <mesh key={k} position={[x, y, z]} rotation={[0.3, 0, r + Math.sin(t * 1.4 + k) * 0.06]} scale={[0.3, 0.13, 0.05]}><sphereGeometry args={[1, 18, 12]} /><Mat c={k % 2 ? "#66bb6a" : "#43a047"} /></mesh>
      ))}
      <group position={[0, 2.3, 0]} rotation={[sway, 0, sway * 0.5]}>
        <group position={[0, -2.3, 0]}>
          <mesh position={[-0.2, 1.0, 0]} rotation={[0, 0, 0.1]} scale={[1.12, 0.72, 0.74]}><sphereGeometry args={[0.72, 32, 22]} /><Mat c={fur} r={0.95} /></mesh>
          <mesh position={[-0.15, 1.16, 0.08]} scale={[0.95, 0.58, 0.68]}><sphereGeometry args={[0.72, 28, 18]} /><Mat c="#c9b08d" r={0.95} /></mesh>
          {/* limbs reach up to the branch; three curved claws hook over it */}
          {[[0.38, 0.26], [0.2, -0.26], [-0.62, 0.26], [-0.8, -0.26]].map(([x, z], k) => (
            <group key={k}>
              <mesh position={[x, 1.68, z]} rotation={[z > 0 ? -0.16 : 0.16, 0, 0]}><capsuleGeometry args={[0.14, 0.8, 6, 14]} /><Mat c={fur} r={0.95} /></mesh>
              {[-0.1, 0, 0.1].map((c) => (
                <mesh key={c} position={[x + c, 2.28, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.18, 0.028, 8, 20, Math.PI * 1.1]} /><Mat c="#f3e8cf" r={0.3} /></mesh>
              ))}
            </group>
          ))}
          {/* head looks at the camera */}
          <group position={[0.78, 1.02, 0.38]} rotation={[0, 0.3, Math.sin(t * 0.7) * 0.1]}>
            <mesh><sphereGeometry args={[0.46, 32, 24]} /><Mat c={fur} r={0.95} /></mesh>
            <mesh position={[0, -0.02, 0.14]} scale={[0.86, 0.78, 0.8]}><sphereGeometry args={[0.46, 28, 20]} /><Mat c="#f1dfbf" r={0.8} /></mesh>
            {[1, -1].map((s) => (
              <group key={s}>
                <mesh position={[s * 0.21, 0.04, 0.4]} rotation={[0, s * 0.5, s * -0.5]} scale={[0.17, 0.1, 0.06]}><sphereGeometry args={[1, 18, 12]} /><Mat c="#5b4332" r={0.8} /></mesh>
                <group position={[s * 0.165, 0.06, 0.45]} rotation={[0, s * 0.3, 0]}><Eye s={0.72} blink={blink} /></group>
              </group>
            ))}
            <mesh position={[0, -0.07, 0.52]} scale={[1.3, 0.85, 0.7]}><sphereGeometry args={[0.065, 14, 10]} /><Mat c="#2b211b" r={0.3} /></mesh>
            <mesh position={[0, -0.12, 0.49]} rotation={[0.15, 0, Math.PI]}><torusGeometry args={[0.13, 0.018, 8, 20, Math.PI]} /><Mat c="#5b4332" /></mesh>
          </group>
        </group>
      </group>
    </group>
  );
};

/** pangolin: overlapping leaf-shaped scales from forehead to tail tip, long snout, big front claws, tiny steps */
export const Pangolin: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at = [0, 0, 0] }) => {
  // spine from the neck (x 0.75) to the tail tip: [x, y, radius]
  const spine = useMemo(() => Array.from({ length: 19 }).map((_, k) => {
    const u = k / 18;
    const x = 0.72 - u * 2.15;
    const r = u < 0.5 ? 0.26 + Math.sin((u / 0.5) * Math.PI * 0.75) * 0.27 : 0.45 * (1 - (u - 0.5) / 0.5) ** 0.8 + 0.07;
    const y = 0.72 - Math.max(0, u - 0.45) * 0.85;
    return [x, y, r] as [number, number, number];
  }), []);
  const nod = Math.sin(t * 2) * 0.08;
  return (
    <group position={at}>
      {spine.map(([x, y, r], k) => <mesh key={k} position={[x, y, 0]} scale={[Math.max(r, 0.14), r, r]}><sphereGeometry args={[0.97, 22, 16]} /><Mat c="#d9b48a" r={0.8} /></mesh>)}
      {spine.map(([x, y, r], k) => {
        const n = Math.max(4, Math.round(r * 17));
        return Array.from({ length: n }).map((_, j) => {
          const a = ((j + (k % 2 ? 0.5 : 0)) / n - 0.5) * Math.PI * (k > 10 ? 1.9 : 1.45);
          return (
            <group key={`${k}-${j}`} position={[x, y, 0]} rotation={[a, 0, 0]}>
              <mesh position={[-0.06, r + 0.01, 0]} rotation={[0, 0, 0.32]} scale={[0.17, 0.028, Math.min(0.14, r * 0.5)]}><sphereGeometry args={[1, 12, 8]} /><Mat c={["#8a5a33", "#a06c3f", "#b57f4c"][(k + j) % 3]} r={0.5} /></mesh>
            </group>
          );
        });
      })}
      <group position={[0.88, 0.74, 0]} rotation={[0, 0, nod - 0.15]}>
        <mesh scale={[1.15, 0.95, 0.95]}><sphereGeometry args={[0.27, 26, 18]} /><Mat c="#e3c19a" r={0.7} /></mesh>
        <mesh position={[0.34, -0.05, 0]} rotation={[0, 0, -Math.PI / 2 - 0.1]}><cylinderGeometry args={[0.07, 0.19, 0.42, 20]} /><Mat c="#e3c19a" r={0.7} /></mesh>
        <mesh position={[0.56, -0.07, 0]}><sphereGeometry args={[0.075, 14, 10]} /><Mat c="#4a3428" r={0.3} /></mesh>
        {[-0.12, 0, 0.12].flatMap((x, k) => [-0.7, 0, 0.7].map((a) => (
          <group key={`${k}${a}`} rotation={[a, 0, 0]}><mesh position={[x - 0.04, 0.26, 0]} rotation={[0, 0, 0.15 - x]} scale={[0.12, 0.025, 0.1]}><sphereGeometry args={[1, 12, 8]} /><Mat c={k % 2 ? "#a06c3f" : "#8a5a33"} r={0.5} /></mesh></group>
        )))}
        {[1, -1].map((s) => <group key={s} position={[0.14, 0.05, s * 0.225]} rotation={[0, s > 0 ? 0.35 : Math.PI - 0.35, 0]}><Eye s={0.72} blink={t % 3 < 0.12 ? 0.15 : 1} /></group>)}
        {[1, -1].map((s) => <mesh key={s} position={[-0.1, 0.02, s * 0.26]} scale={[0.6, 1, 0.4]}><sphereGeometry args={[0.08, 12, 8]} /><Mat c="#d19f74" /></mesh>)}
      </group>
      {[[0.45, 0.27, 1], [0.45, -0.27, 1], [-0.3, 0.3, 0], [-0.3, -0.3, 0]].map(([x, z, front], k) => (
        <group key={k} position={[x, 0.42, z]} rotation={[0, 0, Math.sin(t * 4 + k * 1.6) * 0.18]}>
          <mesh position={[0, -0.14, 0]}><capsuleGeometry args={[0.11, 0.24, 6, 12]} /><Mat c="#c99b6d" r={0.8} /></mesh>
          {[-0.06, 0, 0.06].map((c) => <mesh key={c} position={[0.13, -0.33, c]} rotation={[0, 0, -Math.PI / 2 - 0.35]}><coneGeometry args={[0.03, front ? 0.22 : 0.13, 10]} /><Mat c="#f3e8cf" r={0.3} /></mesh>)}
        </group>
      ))}
    </group>
  );
};

/** hummingbird: hovers at a flower, shiny green back, ruby throat, needle bill, wings that sweep in a blur */
export const Hummingbird: React.FC<{ t: number; at?: [number, number, number] }> = ({ t, at = [0, 0, 0] }) => {
  const beat = Math.sin(t * 47) * 0.75; // off the frame rate, so the beat never looks frozen
  const wing = useFin(1.05, 0.36, "round");
  return (
    <group position={at}>
      <group position={[-0.25 + Math.sin(t * 1.3) * 0.08, 1.35 + Math.sin(t * 2.4) * 0.08, 0]} rotation={[0, 0, 0.6]}>
        <mesh scale={[1.25, 0.72, 0.72]}><sphereGeometry args={[0.45, 32, 22]} /><Mat c="#1faa6b" r={0.25} /></mesh>
        <mesh position={[0.06, -0.1, 0]} scale={[1.08, 0.58, 0.64]}><sphereGeometry args={[0.45, 28, 18]} /><Mat c="#f1f5ee" r={0.6} /></mesh>
        {/* fanned tail feathers, rolled toward the camera so the fan shows from the side */}
        <group position={[-0.44, 0.0, 0]} rotation={[0.75, 0, 0]}>
          {[-0.34, 0, 0.34].map((a, k) => <mesh key={k} position={[-0.26 * Math.cos(a), 0.02 * k, 0.26 * Math.sin(a)]} rotation={[0, a, 0]} scale={[0.34, 0.03, 0.1]}><sphereGeometry args={[1, 18, 10]} /><Mat c={k === 1 ? "#0e7a4d" : "#14604a"} r={0.3} /></mesh>)}
        </group>
        <group position={[0.58, 0.16, 0]} rotation={[0, 0, -0.6]}>
          <mesh><sphereGeometry args={[0.3, 28, 20]} /><Mat c="#1faa6b" r={0.25} /></mesh>
          <mesh position={[0.05, -0.12, 0]} scale={[0.9, 0.75, 0.92]}><sphereGeometry args={[0.28, 24, 16]} /><Mat c="#e0245e" r={0.2} e="#8a0030" ei={0.3} /></mesh>
          <mesh position={[0.6, -0.02, 0]} rotation={[0, 0, -Math.PI / 2]}><coneGeometry args={[0.04, 0.75, 12]} /><Mat c="#2b2b33" r={0.3} /></mesh>
          {[1, -1].map((s) => <group key={s} position={[0.13, 0.07, s * 0.235]} rotation={[0, s > 0 ? 0.35 : Math.PI - 0.35, 0]}><Eye s={0.85} blink={t % 2.9 < 0.12 ? 0.15 : 1} /></group>)}
        </group>
        {[1, -1].map((s) => (
          <group key={s} position={[0.1, 0.2, s * 0.22]} rotation={[0, 0, -0.6]}>
            {/* the solid wing plus two see-through ghosts = motion blur */}
            {[0, 0.35, -0.35].map((g, k) => (
              <group key={k} rotation={[s * -(0.45 + beat + g), 0, 0]}>
                <mesh geometry={wing} rotation={[Math.PI / 2, 0, s * Math.PI / 2 + s * 0.35]}>
                  <meshStandardMaterial color="#7fe0b8" roughness={0.3} transparent opacity={k ? 0.22 : 0.85} side={THREE.DoubleSide} depthWrite={!k} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
      {/* the flower it drinks from */}
      <group position={[1.3, 1.45, 0]}>
        <mesh position={[0.1, -1.0, 0]} rotation={[0, 0, 0.06]}><cylinderGeometry args={[0.035, 0.045, 1.9, 10]} /><Mat c="#43a047" /></mesh>
        <mesh position={[-0.12, -1.1, 0]} rotation={[0, 0, -0.5]} scale={[0.28, 0.09, 0.05]}><sphereGeometry args={[1, 16, 10]} /><Mat c="#66bb6a" /></mesh>
        <group rotation={[0, 0, Math.PI / 2]}>
          {Array.from({ length: 6 }).map((_, k) => <group key={k} rotation={[0, (k / 6) * Math.PI * 2, 0]}><mesh position={[0.2, 0.06, 0]} rotation={[0, 0, 0.5]} scale={[0.2, 0.05, 0.13]}><sphereGeometry args={[1, 16, 10]} /><Mat c={k % 2 ? "#ff7043" : "#ff5722"} /></mesh></group>)}
          <mesh position={[0, 0.06, 0]}><sphereGeometry args={[0.1, 14, 10]} /><Mat c="#ffd23f" /></mesh>
          <mesh position={[0, -0.12, 0]}><coneGeometry args={[0.12, 0.3, 14]} /><Mat c="#43a047" /></mesh>
        </group>
      </group>
    </group>
  );
};

/** every animal a story can show, by name (the writers' list in ROUTINE_GLITCHPLAY_KIDS.md) */
export const HEWAN = ["ikan", "paus", "penyu", "kepiting", "gurita", "penguin", "axolotl", "narwhal", "rubahArktik",
  "kungkang", "trenggiling", "kolibri",
  "olm", "udangMantis", "gajah", "jerapah", "singa", "koala", "panda", "bunglon", "flamingo", "kudaLaut"] as const;
export const Hewan: React.FC<{ nama: string; t: number }> = ({ nama, t }) => {
  if (nama === "ikan") return <group>{[0, 1, 2].map((i) => <SeaFish key={i} i={i} t={t} at={[-1.6 + i * 1.6, 0.8 + (i % 2) * 0.5, 0]} />)}</group>;
  if (nama === "paus") return <group scale={0.55}><Whale t={t} at={[0, 1.4, 0]} /></group>;
  if (nama === "penyu") return <Turtle t={t} at={[0, 0.9, 0]} />;
  if (nama === "kepiting") return <group scale={1.6}><Crab t={t} talk={false} /></group>;
  if (nama === "gurita") return <Octopus t={t} />;
  if (nama === "penguin") return <Penguin t={t} />;
  if (nama === "axolotl") return <Axolotl t={t} />;
  if (nama === "narwhal") return <group scale={0.6}><Narwhal t={t} at={[0, 1.2, 0]} /></group>;
  if (nama === "rubahArktik") return <ArcticFox t={t} />;
  if (nama === "kungkang") return <group scale={0.86}><Sloth t={t} /></group>;
  if (nama === "trenggiling") return <group scale={0.82}><Pangolin t={t} at={[-0.05, 0.3, 0]} /></group>;
  if (nama === "kolibri") return <group scale={0.84}><Hummingbird t={t} at={[-0.25, 0.1, 0]} /></group>;
  if (nama === "olm") return <group scale={0.84}><Olm t={t} at={[0, 0.5, 0]} /></group>;
  if (nama === "udangMantis") return <group scale={0.84}><MantisShrimp t={t} at={[0.12, 0.5, 0]} /></group>;
  if (nama === "gajah") return <group scale={0.84}><Elephant t={t} at={[0, 0.15, 0]} /></group>;
  if (nama === "jerapah") return <group scale={0.95}><Giraffe t={t} at={[0, 0, 0]} /></group>;
  if (nama === "singa") return <group scale={0.9}><Lion t={t} at={[0, 0.15, 0]} /></group>;
  if (nama === "koala") return <group scale={0.95}><Koala t={t} at={[0, 0, 0]} /></group>;
  if (nama === "panda") return <group scale={0.95}><Panda t={t} at={[0, 0, 0]} /></group>;
  if (nama === "bunglon") return <group scale={0.9}><Chameleon t={t} at={[0, 0.1, 0]} /></group>;
  if (nama === "flamingo") return <group scale={0.95}><Flamingo t={t} at={[0, 0, 0]} /></group>;
  if (nama === "kudaLaut") return <group scale={1}><Seahorse t={t} at={[0, 0, 0]} /></group>;
  return null;
};

// ---------------------------------------------------------------- close-up test sheet (Remotion still "AnimalTest")
const TestCam: React.FC<{ pos: [number, number, number] }> = ({ pos }) => {
  const { camera } = useThree();
  camera.position.set(...pos);
  camera.lookAt(0, 0, 0);
  return null;
};
export const AnimalTest: React.FC<{ who: string }> = ({ who }) => (
  <AbsoluteFill style={{ background: "linear-gradient(180deg, #4fc3f7, #0277bd)" }}>
    <ThreeCanvas width={800} height={800} camera={{ fov: 40 }} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 8, 6]} intensity={2} />
      {who === "whale" && <><TestCam pos={[3, 3, 13]} /><Whale t={0.6} at={[0, 0, 0]} /></>}
      {who === "turtle" && <><TestCam pos={[2.5, 2.2, 3.2]} /><Turtle t={0.6} at={[0, 0, 0]} /></>}
      {who === "fish" && <><TestCam pos={[0, 0.4, 4.2]} />{[0, 1, 2].map((i) => <SeaFish key={i} i={i} t={0.3 + i} at={[-1.7 + i * 1.7, 0, 0]} />)}</>}
      {who === "crab" && <><TestCam pos={[0, 1.4, 2.6]} /><group position={[0, -0.4, 0]}><Crab t={0.5} talk /></group></>}
      {HEWAN.includes(who as (typeof HEWAN)[number]) && <><TestCam pos={[0, 1.6, 5.2]} /><group position={[0, -0.9, 0]} rotation={[0, -0.5, 0]}><Hewan nama={who} t={0.7} /></group></>}
    </ThreeCanvas>
  </AbsoluteFill>
);
