import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useMemo } from "react";
import { AbsoluteFill, random } from "remotion";
import * as THREE from "three";

// Detailed toy-style sea animals for the Glitchplay Kids cartoons (user, 3 Des 2026: "perbaiki gambar hewannya biar
// bagus"): proper fins and tails that move, eyes with whites and pupils, two-tone bodies, patterns.
const Mat: React.FC<{ c: string; r?: number; e?: string; ei?: number }> = ({ c, r = 0.45, e, ei = 0 }) => (
  <meshStandardMaterial color={c} roughness={r} emissive={e || "#000"} emissiveIntensity={ei} />
);

/** cartoon eye: white, pupil looking forward, a tiny highlight */
const Eye: React.FC<{ s?: number; blink?: number }> = ({ s = 1, blink = 1 }) => (
  <group scale={[s, s * blink, s]}>
    <mesh><sphereGeometry args={[0.1, 16, 12]} /><Mat c="#ffffff" r={0.25} /></mesh>
    <mesh position={[0.02, 0, 0.065]}><sphereGeometry args={[0.055, 14, 10]} /><Mat c="#141824" r={0.2} /></mesh>
    <mesh position={[0.04, 0.03, 0.105]}><sphereGeometry args={[0.018, 8, 6]} /><Mat c="#ffffff" e="#ffffff" ei={0.6} /></mesh>
  </group>
);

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
    </ThreeCanvas>
  </AbsoluteFill>
);
