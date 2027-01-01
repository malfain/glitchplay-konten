import * as THREE from "three";
import { Eye, Mat } from "./AnimalParts";

// Second set of Glitchplay Kids animals (user, 1 Jan 2027: 10 more for "Guess the Animal"). Same toy style as
// Animals3D.tsx. Side-view bodies look toward +x; heads are built looking at +z and then turned toward the camera.
type V = [number, number, number];
type P = { t: number; at?: V };

/** ellipsoid: position, radii, color */
const B: React.FC<{ p?: V; s: V | number; c: string; rot?: V; r?: number }> = ({ p = [0, 0, 0], s, c, rot = [0, 0, 0], r = 0.7 }) => (
  <mesh position={p} rotation={rot} scale={s}><sphereGeometry args={[1, 28, 20]} /><Mat c={c} r={r} /></mesh>
);
/** capsule: radius, straight length */
const C: React.FC<{ p?: V; w: number; l: number; c: string; rot?: V; r?: number }> = ({ p = [0, 0, 0], w, l, c, rot = [0, 0, 0], r = 0.7 }) => (
  <mesh position={p} rotation={rot}><capsuleGeometry args={[w, l, 6, 16]} /><Mat c={c} r={r} /></mesh>
);
const Cone: React.FC<{ p?: V; w: number; h: number; c: string; rot?: V; r?: number }> = ({ p = [0, 0, 0], w, h, c, rot = [0, 0, 0], r = 0.5 }) => (
  <mesh position={p} rotation={rot}><coneGeometry args={[w, h, 18]} /><Mat c={c} r={r} /></mesh>
);
const Smile: React.FC<{ p: V; w: number; c: string; k?: number }> = ({ p, w, c, k = 0.016 }) => (
  <mesh position={p} rotation={[0, 0, Math.PI]}><torusGeometry args={[w, k, 8, 20, Math.PI]} /><Mat c={c} /></mesh>
);
/** tapered tube along a smooth curve, for trunks, necks and tails; rad(u) for u = 0..1 */
const Worm: React.FC<{ pts: V[]; rad: (u: number) => number; c: string | ((u: number, k: number) => string); n?: number; r?: number }> = ({ pts, rad, c, n = 30, r = 0.7 }) => {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return (
    <>
      {curve.getSpacedPoints(n).map((p, k) => (
        <mesh key={k} position={[p.x, p.y, p.z]} scale={rad(k / n)}><sphereGeometry args={[1, 16, 12]} /><Mat c={typeof c === "string" ? c : c(k / n, k)} r={r} /></mesh>
      ))}
    </>
  );
};
/** flat patches lying on an ellipsoid (giraffe coat, chameleon dots) */
const Spots: React.FC<{ p: V; s: V; n: number; size: number; c: string; skip?: number }> = ({ p, s, n, size, c, skip = -0.75 }) => {
  const list = Array.from({ length: n }).map((_, k) => {
    const y = 1 - ((k + 0.5) / n) * 2;
    const a = k * 2.39996;
    const q = Math.sqrt(1 - y * y);
    const d = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
    const normal = new THREE.Vector3(d.x / s[0], d.y / s[1], d.z / s[2]).normalize();
    return { y, pos: [p[0] + d.x * s[0], p[1] + d.y * s[1], p[2] + d.z * s[2]] as V, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal), k: 0.8 + ((k * 7) % 5) * 0.1 };
  }).filter((o) => o.y > skip);
  return <>{list.map((o, k) => <mesh key={k} position={o.pos} quaternion={o.q} scale={[size * o.k, size * 0.85, 0.02]}><sphereGeometry args={[1, 7, 8]} /><Mat c={c} r={0.8} /></mesh>)}</>;
};
/** two eyes on a head that looks at +z */
const Eyes: React.FC<{ x: number; y: number; z: number; s?: number; t: number; turn?: number }> = ({ x, y, z, s = 1, t, turn = 0.3 }) => (
  <>{[1, -1].map((d) => <group key={d} position={[d * x, y, z]} rotation={[0, d * turn, 0]}><Eye s={s} blink={t % 3.1 < 0.13 ? 0.15 : 1} /></group>)}</>
);
const LEGS: V[] = [[0.5, 0, 0.27], [0.5, 0, -0.27], [-0.5, 0, 0.27], [-0.5, 0, -0.27]];
const step = (t: number, k: number) => Math.sin(t * 3 + [0, Math.PI, Math.PI, 0][k]) * 0.14;

/** olm: long pale cave salamander, red feathery gills, tiny legs, eyes hidden under the skin */
export const Olm: React.FC<P> = ({ t, at }) => {
  const skin = "#ffbfb0";
  const pts = Array.from({ length: 9 }).map((_, k) => [0.75 - k * 0.27, 0.62 + Math.sin(t * 2.2 - k * 0.85) * 0.1, Math.sin(t * 2.2 - k * 0.8) * 0.13] as V);
  return (
    <group position={at}>
      {[[-1.15, -0.9, 0.9, 0.3], [-0.5, -1.2, 0.5, 0.22], [1.2, -1.0, 1.2, 0.34]].map(([x, z, h, w], k) => <Cone key={k} p={[x, h / 2 - 0.1, z]} w={w} h={h} c={k % 2 ? "#6d6480" : "#574f6b"} r={0.95} />)}
      <B p={[0, 0, -0.1]} s={[1.55, 0.14, 0.9]} c="#4b4460" r={0.95} />
      <Worm pts={pts} n={40} rad={(u) => 0.19 * (u > 0.72 ? 1 - (u - 0.72) * 2.6 : 1)} c={skin} r={0.35} />
      <group position={[pts[8][0] + 0.2, pts[8][1], pts[8][2]]}><B s={[0.34, 0.15, 0.03]} c="#fbded6" r={0.35} /></group>
      <group position={pts[0]} rotation={[0, -0.15, 0.06]}>
        <B p={[0.2, 0.03, 0]} s={[0.34, 0.19, 0.24]} c={skin} r={0.35} />
        <B p={[0.47, 0.0, 0]} s={[0.22, 0.11, 0.17]} c="#fbded6" r={0.35} />
        {[1, -1].map((d) => <B key={d} p={[0.33, 0.12, d * 0.155]} s={0.025} c="#b98d86" />)}
        {[1, -1].map((d) => <mesh key={d} position={[0.5, -0.02, d * 0.135]} rotation={[0, d > 0 ? 0.35 : -0.35, Math.PI]} scale={[1, 0.5, 1]}><torusGeometry args={[0.11, 0.014, 8, 16, Math.PI]} /><Mat c="#c0665f" /></mesh>)}
        {[1, -1].flatMap((d) => [0, 1, 2].map((k) => (
          <group key={`${d}${k}`} position={[0.02 - k * 0.05, 0.1, d * 0.18]} rotation={[d * (0.35 + k * 0.4), 0, 0.5 + Math.sin(t * 3 + k) * 0.1]}>
            {[0, 1, 2, 3].map((j) => <B key={j} p={[0, 0.05 + j * 0.065, 0]} s={0.05 - j * 0.007} c={j % 2 ? "#ff5a5f" : "#e53950"} />)}
          </group>
        )))}
      </group>
      {[1, 6].flatMap((i) => [1, -1].map((d) => (
        <group key={`${i}${d}`} position={[pts[i][0], pts[i][1] - 0.1, pts[i][2] + d * 0.15]} rotation={[d * -0.5, 0, Math.sin(t * 3 + i + d) * 0.3]}>
          <C p={[0, -0.13, 0]} w={0.04} l={0.2} c={skin} />
          {[-0.05, 0, 0.05].map((x) => <C key={x} p={[x + 0.03, -0.27, 0]} w={0.015} l={0.06} c="#fbded6" rot={[0, 0, x * 6]} />)}
        </group>
      )))}
    </group>
  );
};

/** peacock mantis shrimp: rainbow armor plates, stalk eyes that look around, folded orange clubs, spotted tail fan */
export const MantisShrimp: React.FC<P> = ({ t, at }) => {
  const plates = ["#00a88f", "#12b886", "#2fbf71", "#66c94f", "#a3d13b", "#e0c22e", "#f59f2c"];
  const jab = Math.max(0, Math.sin(t * 2.1) - 0.85) * 4; // a quick friendly tap now and then
  return (
    <group position={at}>
      {plates.map((c, k) => <group key={k} position={[0.45 - k * 0.24, 0.66 - Math.max(0, k - 3) * 0.045, 0]} rotation={[0, 0, Math.sin(t * 2 - k * 0.5) * 0.05]}><B s={[0.2, 0.29 - k * 0.012, 0.31 - k * 0.012]} c={c} r={0.3} /><B p={[-0.1, 0.01, 0]} s={[0.05, 0.3 - k * 0.012, 0.32 - k * 0.012]} c="#e8553d" r={0.3} /></group>)}
      <B p={[0.72, 0.76, 0]} s={[0.34, 0.27, 0.26]} c="#0b8f8a" r={0.3} />
      <group position={[-1.18, 0.5, 0]} rotation={[0, 0, 0.1 + Math.sin(t * 2) * 0.08]}>
        {[-0.8, -0.4, 0, 0.4, 0.8].map((a, k) => (
          <group key={k} rotation={[0.55, a, 0]}><B p={[-0.26, 0, 0]} s={[0.28, 0.035, 0.12]} c={["#ff6b4a", "#2f7fe0", "#12b886", "#2f7fe0", "#ff6b4a"][k]} r={0.3} /><B p={[-0.42, 0.025, 0]} s={[0.06, 0.025, 0.06]} c="#fff3c4" /></group>
        ))}
      </group>
      {[1, -1].map((d) => (
        <group key={d}>
          <group position={[0.92, 0.92, d * 0.13]} rotation={[d * 0.25, 0, -0.25 + Math.sin(t * 2.6 + d) * 0.2]}>
            <C p={[0, 0.12, 0]} w={0.035} l={0.18} c="#2f7fe0" />
            <group position={[0.01, 0.3, 0]}>
              <B s={[0.12, 0.15, 0.12]} c="#c7b3ff" r={0.2} />
              {[1, -1].map((e) => <B key={e} p={[0.03, 0, e * 0.085]} s={[0.05, 0.085, 0.045]} c="#141824" r={0.2} />)}
              {[1, -1].map((e) => <B key={e} p={[0.05, 0.04, e * 0.125]} s={0.018} c="#ffffff" />)}
            </group>
          </group>
          {/* paddles beside the face and long feelers */}
          <B p={[1.06, 0.72, d * 0.24]} s={[0.17, 0.09, 0.02]} rot={[0, d * -0.5, 0.2]} c="#ff8a3d" r={0.35} />
          <C p={[1.2, 0.95, d * 0.12]} w={0.012} l={0.5} c="#e8553d" rot={[d * 0.3, 0, -0.9 + Math.sin(t * 3 + d) * 0.12]} />
          {/* the folded club */}
          <group position={[0.8, 0.54, d * 0.24]} rotation={[0, 0, -0.35 + jab * 0.5]}>
            <C p={[0.16, -0.06, 0]} w={0.06} l={0.24} c="#2fbf71" rot={[0, 0, Math.PI / 2 - 0.2]} />
            <group position={[0.34, -0.1, 0]} rotation={[0, 0, jab * 0.8]}><C p={[-0.1, -0.1, 0]} w={0.045} l={0.18} c="#ff8a3d" rot={[0, 0, Math.PI / 2 + 0.3]} /><B p={[0.03, -0.05, 0]} s={[0.12, 0.11, 0.1]} c="#ff5a36" r={0.25} /></group>
          </group>
          {[0, 1, 2, 3, 4].map((k) => <C key={k} p={[0.4 - k * 0.24, 0.32, d * 0.24]} w={0.03} l={0.22} c={k % 2 ? "#ff8a3d" : "#e8553d"} rot={[d * -0.3, 0, Math.sin(t * 6 + k * 1.1 + d) * 0.35]} />)}
        </group>
      ))}
      <B p={[-0.1, 0.06, 0]} s={[1.5, 0.1, 0.7]} c="#f3dfa4" r={0.95} />
    </group>
  );
};

/** elephant: big flapping ears, swinging trunk, short tusks, round toenails */
export const Elephant: React.FC<P> = ({ t, at }) => {
  const g = "#8f9db0";
  const sw = Math.sin(t * 1.6);
  return (
    <group position={at}>
      <B p={[-0.25, 1.2, 0]} s={[0.92, 0.72, 0.66]} c={g} r={0.85} />
      {LEGS.map(([x, , z], k) => (
        <group key={k} position={[x * 0.95 - 0.25, 0.85, z * 1.25]} rotation={[0, 0, step(t, k) * 0.7]}>
          <C p={[0, -0.38, 0]} w={0.21} l={0.5} c="#8492a6" r={0.85} />
          {[-0.5, 0, 0.5].map((a) => <B key={a} p={[Math.cos(a) * 0.19, -0.76, Math.sin(a) * 0.19]} s={[0.045, 0.06, 0.06]} c="#f0e6d6" />)}
        </group>
      ))}
      <Worm pts={[[-1.12, 1.35, 0], [-1.28, 1.1, sw * 0.08], [-1.3, 0.8, sw * 0.16]]} n={14} rad={(u) => 0.045 - u * 0.015} c={g} />
      <B p={[-1.3, 0.74, sw * 0.17]} s={[0.05, 0.1, 0.05]} c="#4c5666" />
      <group position={[0.6, 1.6, 0.12]} rotation={[0, 0.85, sw * 0.04]}>
        <B s={[0.48, 0.52, 0.46]} c={g} r={0.85} />
        {[1, -1].map((d) => (
          <group key={d} position={[d * 0.36, 0.1, -0.1]} rotation={[0, d * (0.25 + Math.sin(t * 2.4) * 0.28), 0]}>
            <B p={[d * 0.34, -0.06, 0]} s={[0.44, 0.54, 0.06]} c={g} r={0.85} /><B p={[d * 0.35, -0.07, 0.035]} s={[0.34, 0.43, 0.05]} c="#e8a9b5" r={0.85} />
          </group>
        ))}
        <Eyes x={0.23} y={0.1} z={0.39} s={0.95} t={t} />
        <Worm pts={[[0, -0.05, 0.4], [0, -0.35, 0.58], [sw * 0.06, -0.72, 0.6], [sw * 0.14, -0.98, 0.7], [sw * 0.2, -0.98, 0.9]]} n={30} rad={(u) => 0.17 - u * 0.09} c={(_, k) => (k % 4 === 0 ? "#7d8b9f" : g)} r={0.85} />
        {[1, -1].map((d) => <group key={d} position={[d * 0.24, -0.28, 0.36]} rotation={[1.25, 0, d * -0.15]}><Cone p={[0, 0.16, 0]} w={0.055} h={0.36} c="#fff8e6" r={0.3} /></group>)}
      </group>
    </group>
  );
};

/** giraffe: patchwork coat, very long neck, two knobby horns, slow chewing head */
export const Giraffe: React.FC<P> = ({ t, at }) => {
  const y = "#f7c873";
  const sway = Math.sin(t * 1.2) * 0.05;
  const top: V = [0.85 + sway, 2.55, 0.04];
  return (
    <group position={at}>
      <B p={[-0.25, 1.15, 0]} s={[0.66, 0.38, 0.34]} rot={[0, 0, 0.12]} c={y} />
      <group position={[-0.25, 1.15, 0]} rotation={[0, 0, 0.12]}><Spots p={[0, 0, 0]} s={[0.66, 0.38, 0.34]} n={44} size={0.105} c="#b06a2c" skip={-0.6} /></group>
      {LEGS.map(([x, , z], k) => (
        <group key={k} position={[x * 0.85 - 0.25, 1.0, z * 0.7]} rotation={[0, 0, step(t, k) * 0.7]}>
          <C p={[0, -0.42, 0]} w={0.075} l={0.75} c={y} /><B p={[0, -0.28, 0.02]} s={[0.085, 0.1, 0.08]} c="#b06a2c" /><B p={[0.02, -0.9, 0]} s={[0.1, 0.07, 0.09]} c="#5d4032" />
        </group>
      ))}
      <Worm pts={[[0.15, 1.25, 0], [0.42, 1.65, 0], [0.66 + sway * 0.5, 2.15, 0.02], top]} n={34} rad={(u) => 0.2 - u * 0.09} c={y} />
      {[0.14, 0.3, 0.46, 0.62, 0.78].flatMap((u, k) => [1, -1].map((d) => <B key={`${u}${d}`} p={[0.18 + u * 0.66 + (k % 2 ? 0.05 : -0.03), 1.24 + u * 1.3, d * (0.175 - u * 0.08)]} s={[0.1 - u * 0.03, 0.12 - u * 0.04, 0.05]} c="#b06a2c" />))}
      <Worm pts={[[0.0, 1.5, 0], [0.28, 1.78, 0], [0.52 + sway * 0.5, 2.22, 0.02], [0.72 + sway, 2.62, 0.04]]} n={26} rad={() => 0.045} c="#8a4f24" />
      <Worm pts={[[-0.88, 1.15, 0], [-1.02, 0.95, 0], [-1.05, 0.7, Math.sin(t * 2.5) * 0.12]]} n={12} rad={() => 0.025} c={y} />
      <B p={[-1.05, 0.64, Math.sin(t * 2.5) * 0.12]} s={[0.045, 0.1, 0.045]} c="#5d4032" />
      <group position={top} rotation={[0, 0.9, 0]}>
        <B p={[0, 0.06, 0.02]} s={[0.2, 0.2, 0.22]} c={y} />
        <B p={[0, -0.05, 0.25]} s={[0.135, 0.12, 0.2]} c="#fbe0ad" />
        {[1, -1].map((d) => (
          <group key={d}>
            <C p={[d * 0.085, 0.31, -0.02]} w={0.027} l={0.14} c={y} rot={[0, 0, d * -0.12]} /><B p={[d * 0.095, 0.41, -0.02]} s={0.048} c="#5d4032" />
            <B p={[d * 0.27, 0.14, -0.04]} s={[0.13, 0.06, 0.035]} rot={[0, 0, d * 0.25 + Math.sin(t * 4) * 0.06]} c={y} />
            <B p={[d * 0.05, 0.025, 0.385]} s={[0.02, 0.014, 0.014]} c="#8a5a33" />
          </group>
        ))}
        <Eyes x={0.14} y={0.1} z={0.165} s={0.68} t={t} turn={0.5} />
        <Smile p={[0, -0.08, 0.425]} w={0.05} c="#8a5a33" k={0.01} />
      </group>
    </group>
  );
};

/** lion: two-layer shaggy mane, tufted tail, friendly face */
export const Lion: React.FC<P> = ({ t, at }) => {
  const f = "#f2b04c";
  const sw = Math.sin(t * 2.2);
  return (
    <group position={at}>
      <B p={[-0.3, 0.9, 0]} s={[0.82, 0.43, 0.4]} c={f} />
      <B p={[-0.3, 0.76, 0]} s={[0.7, 0.33, 0.36]} c="#fbdc9f" />
      {LEGS.map(([x, , z], k) => (
        <group key={k} position={[x * 1.05 - 0.28, 0.7, z * 0.9]} rotation={[0, 0, step(t, k)]}>
          <C p={[0, -0.3, 0]} w={0.13} l={0.4} c={f} /><B p={[0.06, -0.58, 0]} s={[0.18, 0.1, 0.14]} c="#fbdc9f" />
        </group>
      ))}
      <Worm pts={[[-1.05, 1.0, 0], [-1.3, 1.0, sw * 0.1], [-1.42, 1.3, sw * 0.2], [-1.32, 1.58, sw * 0.28]]} n={24} rad={() => 0.045} c={f} />
      <B p={[-1.3, 1.64, sw * 0.29]} s={[0.1, 0.15, 0.1]} c="#a3541c" r={0.9} />
      <group position={[0.58, 1.35, 0.12]} rotation={[0, 0.75, Math.sin(t * 1.3) * 0.06]}>
        {[[0.5, 16, -0.16, "#a3541c", 0.24], [0.4, 13, 0.02, "#c76d24", 0.2]].map(([R, n, z, c, s], ring) => Array.from({ length: n as number }).map((_, k) => {
          const a = (k / (n as number)) * Math.PI * 2 + ring * 0.2;
          return <B key={`${ring}${k}`} p={[Math.cos(a) * (R as number), Math.sin(a) * (R as number), z as number]} s={[(s as number) * (1.15 + Math.sin(t * 3 + k) * 0.05), (s as number) * 0.62, (s as number) * 0.7]} rot={[0, 0, a]} c={c as string} r={0.95} />;
        }))}
        <B p={[0, 0, -0.1]} s={[0.5, 0.5, 0.34]} c="#a3541c" r={0.95} />
        <B p={[0, 0, 0.1]} s={[0.42, 0.4, 0.34]} c={f} />
        {[1, -1].map((d) => (
          <group key={d}>
            <B p={[d * 0.33, 0.37, 0.12]} s={[0.13, 0.13, 0.07]} c={f} /><B p={[d * 0.33, 0.37, 0.165]} s={[0.08, 0.08, 0.05]} c="#fbdc9f" />
            <B p={[d * 0.1, -0.15, 0.4]} s={[0.15, 0.115, 0.12]} c="#fff1d6" />
            {[0.02, -0.05].map((y) => <C key={y} p={[d * 0.29, -0.14 + y, 0.45]} w={0.006} l={0.2} c="#7a5230" rot={[0, 0, Math.PI / 2 + d * y * 4]} />)}
          </group>
        ))}
        <B p={[0, -0.25, 0.36]} s={[0.1, 0.07, 0.09]} c="#fff1d6" />
        <B p={[0, -0.05, 0.5]} s={[0.085, 0.055, 0.05]} c="#6b3524" r={0.3} />
        <Eyes x={0.17} y={0.09} z={0.4} s={0.95} t={t} />
      </group>
    </group>
  );
};

/** koala: hugs a tree trunk, fluffy round ears, big dark nose */
export const Koala: React.FC<P> = ({ t, at }) => {
  const g = "#9aa3b2";
  return (
    <group position={at} rotation={[0, 0.35, 0]}>
      <mesh position={[0.42, 1.2, -0.25]} rotation={[0, 0, 0.05]}><cylinderGeometry args={[0.2, 0.26, 3.1, 18]} /><Mat c="#b89a7c" r={0.95} /></mesh>
      <C p={[0.02, 0.32, -0.15]} w={0.12} l={1.2} c="#a88a6c" rot={[0, 0, Math.PI / 2 + 0.12]} r={0.95} />
      {[[0.9, 2.35, 0.5], [0.05, 2.6, -0.5], [0.95, 2.0, -0.5], [-0.05, 2.25, 0.6]].map(([x, y, a], k) => <B key={k} p={[x, y, -0.2]} s={[0.3, 0.075, 0.04]} rot={[0, 0, a + Math.sin(t * 1.5 + k) * 0.06]} c={k % 2 ? "#7cb36a" : "#5a9e5c"} />)}
      <group rotation={[0, 0, Math.sin(t * 1.1) * 0.025]}>
        <B p={[0, 0.88, 0]} s={[0.5, 0.58, 0.42]} c={g} r={0.95} />
        <B p={[-0.03, 0.9, 0.16]} s={[0.35, 0.44, 0.3]} c="#f3f4f7" r={0.95} />
        {/* arms and legs reach for the trunk */}
        <C p={[0.34, 1.12, 0.2]} w={0.13} l={0.38} c={g} rot={[0, 0.5, -1.2]} r={0.95} />
        <C p={[-0.4, 0.95, 0.2]} w={0.13} l={0.34} c={g} rot={[-0.5, 0, 0.35]} r={0.95} />
        {[1, -1].map((d) => <group key={d}><B p={[d * 0.3, 0.48, 0.24]} s={[0.2, 0.18, 0.3]} c={g} r={0.95} /><B p={[d * 0.3, 0.46, 0.5]} s={[0.13, 0.12, 0.08]} c="#5f6877" /></group>)}
        {[-0.06, 0, 0.06].map((c) => <Cone key={c} p={[0.53, 1.2 + c, 0.1]} w={0.022} h={0.13} c="#3d4350" rot={[0, 0, -Math.PI / 2]} />)}
        <group position={[-0.02, 1.62, 0.14]} rotation={[0, 0, Math.sin(t * 0.9) * 0.09]}>
          <B s={[0.5, 0.43, 0.4]} c={g} r={0.95} />
          {[1, -1].map((d) => (
            <group key={d} position={[d * 0.5, 0.24, -0.04]} rotation={[0, 0, Math.sin(t * 2.5 + d) * 0.05]}>
              <B s={[0.26, 0.26, 0.13]} c={g} r={0.95} /><B p={[0, -0.01, 0.07]} s={[0.17, 0.17, 0.09]} c="#f6d5dc" r={0.95} />
              {[-0.7, -0.2, 0.3].map((a) => <B key={a} p={[Math.cos(a) * d * 0.2, Math.sin(a) * 0.2, 0.08]} s={[0.08, 0.05, 0.05]} c="#eef0f4" r={0.95} />)}
            </group>
          ))}
          <B p={[0, -0.05, 0.4]} s={[0.115, 0.16, 0.09]} c="#2a2f3a" r={0.3} />
          <Eyes x={0.22} y={0.06} z={0.33} s={0.82} t={t} />
          <Smile p={[0, -0.2, 0.345]} w={0.08} c="#4a3238" />
          {[1, -1].map((d) => <B key={d} p={[d * 0.3, -0.12, 0.28]} s={[0.07, 0.045, 0.03]} rot={[0, d * 0.7, 0]} c="#f2b8c2" />)}
        </group>
      </group>
    </group>
  );
};

/** giant panda: sits and munches a bamboo stick */
export const Panda: React.FC<P> = ({ t, at }) => {
  const k = "#22252e";
  const w = "#fbfbf8";
  const munch = Math.sin(t * 7) * 0.02;
  return (
    <group position={at} rotation={[0, 0.35, 0]}>
      {[[-1.15, 2.6, -0.9], [1.1, 2.9, -1.0], [0.75, 2.3, -1.2]].map(([x, h, z], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, 0, Math.sin(t * 0.9 + i) * 0.025]}>
          {Array.from({ length: 6 }).map((_, j) => <mesh key={j} position={[0, (j + 0.5) * (h / 6), 0]}><cylinderGeometry args={[0.065, 0.075, h / 6 - 0.03, 14]} /><Mat c={j % 2 ? "#7cc653" : "#69b544"} /></mesh>)}
          {[0.6, 0.8, 0.97].map((u, j) => <B key={j} p={[j % 2 ? 0.2 : -0.2, h * u, 0.05]} s={[0.22, 0.055, 0.03]} rot={[0, 0, j % 2 ? -0.5 : 0.5]} c="#4e9f3d" />)}
        </group>
      ))}
      <B p={[0, 0.75, 0]} s={[0.66, 0.68, 0.56]} c={w} r={0.9} />
      <B p={[0, 1.13, 0]} s={[0.58, 0.3, 0.48]} c={k} r={0.9} />
      {[1, -1].map((d) => (
        <group key={d}>
          <B p={[d * 0.44, 0.27, 0.42]} s={[0.25, 0.23, 0.36]} rot={[0, d * 0.35, 0]} c={k} r={0.9} />
          <B p={[d * 0.53, 0.29, 0.76]} s={[0.15, 0.16, 0.05]} rot={[0, d * 0.35, 0]} c="#8b8f9c" />
        </group>
      ))}
      <C p={[-0.5, 0.86, 0.3]} w={0.15} l={0.4} c={k} rot={[-0.7, 0, 0.3]} r={0.9} />
      <C p={[0.42, 1.0, 0.44]} w={0.15} l={0.36} c={k} rot={[-1.0, 0, -0.55 + munch]} r={0.9} />
      <group position={[0, 1.62, 0.08]} rotation={[munch, 0, Math.sin(t * 1.2) * 0.05]}>
        <B s={[0.56, 0.48, 0.46]} c={w} r={0.9} />
        {[1, -1].map((d) => (
          <group key={d}>
            <B p={[d * 0.41, 0.4, -0.04]} s={[0.17, 0.17, 0.1]} c={k} r={0.9} />
            <B p={[d * 0.21, 0.03, 0.385]} s={[0.125, 0.155, 0.06]} rot={[0, d * 0.45, d * -0.55]} c={k} r={0.9} />
          </group>
        ))}
        <Eyes x={0.195} y={0.05} z={0.42} s={0.78} t={t} turn={0.35} />
        <B p={[0, -0.15, 0.4]} s={[0.19, 0.14, 0.12]} c={w} r={0.9} />
        <B p={[0, -0.09, 0.515]} s={[0.07, 0.045, 0.035]} c={k} r={0.3} />
        <Smile p={[0, -0.16, 0.505]} w={0.06} c={k} k={0.013} />
      </group>
      {/* the snack */}
      <group position={[0.3, 1.27, 0.68]} rotation={[0, 0.2, 0.75 + munch * 2]}>
        <mesh><cylinderGeometry args={[0.045, 0.045, 0.85, 12]} /><Mat c="#7cc653" /></mesh>
        {[-0.2, 0.1].map((y) => <mesh key={y} position={[0, y, 0]}><cylinderGeometry args={[0.053, 0.053, 0.03, 12]} /><Mat c="#4e9f3d" /></mesh>)}
        <B p={[0.14, -0.38, 0]} s={[0.17, 0.05, 0.025]} rot={[0, 0, -0.5]} c="#4e9f3d" />
      </group>
    </group>
  );
};

/** chameleon: skin slowly changes color, curled tail, cone eyes that look around on their own, a quick tongue */
export const Chameleon: React.FC<P> = ({ t, at }) => {
  const hue = (0.34 + Math.sin(t * 0.7) * 0.17 + 1) % 1;
  const col = (h: number, l: number) => `#${new THREE.Color().setHSL((hue + h + 1) % 1, 0.62, l).getHexString()}`;
  const skin = col(0, 0.45);
  const tongue = Math.max(0, Math.sin(t * 1.9 - 0.6) - 0.8) * 5;
  const tail = Array.from({ length: 22 }).map((_, k) => {
    const a = Math.PI / 2 + (k / 21) * Math.PI * 3.3;
    const R = 0.4 * (1 - k / 27);
    return [-0.98 + Math.cos(a) * R, 0.82 + Math.sin(a) * R, 0] as V;
  });
  return (
    <group position={at}>
      <mesh position={[0, 0.5, 0]} rotation={[0, 0, Math.PI / 2 + 0.06]}><cylinderGeometry args={[0.1, 0.13, 3.1, 16]} /><Mat c="#8a6244" r={0.95} /></mesh>
      {[[1.3, 0.72, 0.6], [-1.35, 0.3, 0.5], [1.05, 0.28, -0.7]].map(([x, y, a], k) => <B key={k} p={[x, y, 0.05]} s={[0.24, 0.1, 0.04]} rot={[0, 0, a + Math.sin(t * 1.6 + k) * 0.06]} c="#5fb35a" />)}
      <B p={[-0.12, 1.12, 0]} s={[0.66, 0.4, 0.24]} rot={[0, 0, 0.1]} c={skin} r={0.45} />
      <B p={[-0.1, 0.98, 0]} s={[0.54, 0.25, 0.22]} rot={[0, 0, 0.1]} c={col(0.05, 0.68)} r={0.45} />
      <Spots p={[-0.12, 1.15, 0]} s={[0.64, 0.38, 0.235]} n={40} size={0.06} c={col(-0.14, 0.55)} skip={-0.35} />
      {Array.from({ length: 9 }).map((_, k) => { const a = 0.55 + (k / 8) * 2.1; return <Cone key={k} p={[-0.12 + Math.cos(a) * 0.66, 1.15 + Math.sin(a) * 0.4, 0]} w={0.05} h={0.13} c={col(-0.1, 0.5)} rot={[0, 0, a - Math.PI / 2]} />; })}
      <Worm pts={[[-0.6, 1.12, 0], [-0.8, 1.2, 0], ...tail.slice(1)]} n={60} rad={(u) => 0.13 - u * 0.09} c={(_, k) => (k % 8 < 2 ? col(-0.14, 0.55) : skin)} r={0.45} />
      {[[0.28, 1], [0.34, -1], [-0.45, 1], [-0.38, -1]].map(([x, d], k) => (
        <group key={k}>
          <C p={[x + 0.05, 0.84, d * 0.2]} w={0.06} l={0.2} c={col(0, 0.4)} rot={[d * -0.3, 0, 0.5]} /><C p={[x + 0.05, 0.68, d * 0.17]} w={0.05} l={0.16} c={col(0, 0.4)} rot={[d * 0.5, 0, -0.4]} />
          {[-0.05, 0.05].map((c) => <C key={c} p={[x + 0.02 + c, 0.53, d * 0.12]} w={0.035} l={0.14} c={col(0.05, 0.6)} rot={[d * 0.3, 0, c * 4]} />)}
        </group>
      ))}
      <group position={[0.62, 1.32, 0]} rotation={[0, 0, Math.sin(t * 1.4) * 0.05]}>
        <B s={[0.33, 0.25, 0.22]} c={skin} r={0.45} />
        <B p={[0.22, -0.05, 0]} s={[0.24, 0.15, 0.17]} c={skin} r={0.45} />
        <Cone p={[-0.16, 0.24, 0]} w={0.19} h={0.4} c={col(-0.05, 0.5)} rot={[0, 0, 0.55]} />
        {[1, -1].map((d) => (
          <group key={d} position={[0.1, 0.07, d * 0.17]} rotation={[Math.sin(t * 2.3 + d) * 0.3 * d, (d > 0 ? 0 : Math.PI) + Math.sin(t * 1.7 + d * 2) * 0.45, 0]}>
            <B s={[0.145, 0.145, 0.1]} c={col(-0.14, 0.6)} r={0.45} /><group position={[0, 0, 0.065]}><Eye s={0.8} /></group>
          </group>
        ))}
        {[1, -1].map((d) => <C key={d} p={[0.24, -0.1, d * 0.145]} w={0.012} l={0.26} c={col(0, 0.22)} rot={[0, d * 0.25, Math.PI / 2 - 0.12]} />)}
        {tongue > 0.02 ? <group position={[0.42, -0.07, 0]}><C p={[tongue * 0.22, 0, 0]} w={0.028} l={tongue * 0.44} c="#ff6f91" rot={[0, 0, Math.PI / 2]} /><B p={[tongue * 0.45, 0, 0]} s={0.06} c="#ff4f7b" r={0.3} /></group> : null}
      </group>
    </group>
  );
};

/** flamingo: stands on one leg in shallow water, S-shaped neck, bent bill with a dark tip */
export const Flamingo: React.FC<P> = ({ t, at }) => {
  const p = "#ff8fae";
  const b = Math.sin(t * 1.3) * 0.04;
  const head: V = [0.72 + b, 2.3, 0];
  return (
    <group position={at}>
      {[0.95, 0.62].map((r, k) => <mesh key={k} position={[0, 0.02 + k * 0.012, 0]}><cylinderGeometry args={[r, r, 0.02, 48]} /><Mat c={k ? "#b3ecff" : "#6fd0f2"} r={0.2} /></mesh>)}
      <mesh position={[0.02, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]} scale={1 + (t % 1.6) * 0.6}><torusGeometry args={[0.2, 0.01, 6, 36]} /><Mat c="#ffffff" /></mesh>
      <C p={[0.0, 0.55, 0.06]} w={0.035} l={1.0} c="#f0607f" /><B p={[0.0, 0.58, 0.06]} s={0.06} c="#e04868" />
      <C p={[0.14, 0.9, -0.08]} w={0.035} l={0.36} c="#f0607f" rot={[0, 0, 0.9]} /><B p={[0.3, 0.79, -0.08]} s={0.055} c="#e04868" />
      <C p={[0.1, 0.7, -0.08]} w={0.03} l={0.38} c="#f0607f" rot={[0, 0, -1.15]} /><B p={[-0.12, 0.6, -0.08]} s={[0.1, 0.03, 0.08]} c="#e04868" />
      <B p={[-0.12, 1.3, 0]} s={[0.56, 0.34, 0.32]} rot={[0, 0, 0.16]} c={p} />
      {[1, -1].map((d) => <group key={d} position={[-0.16, 1.34, d * 0.24]} rotation={[d * (0.1 + Math.abs(Math.sin(t * 2)) * 0.12), 0, 0.12]}>
        <B s={[0.44, 0.22, 0.11]} c="#ff6f97" />{[0, 1, 2].map((k) => <B key={k} p={[-0.3 - k * 0.07, -0.06 + k * 0.06, 0]} s={[0.22, 0.055, 0.07]} c={k === 0 ? "#3a2c34" : "#ff5a86"} rot={[0, 0, 0.1]} />)}
      </group>)}
      {[-0.1, 0.05, 0.2].map((a) => <B key={a} p={[-0.68, 1.2 + a * 0.5, a * 0.3]} s={[0.2, 0.06, 0.08]} rot={[0, 0, 0.35 + a]} c="#ff7fa3" />)}
      <Worm pts={[[0.3, 1.38, 0], [0.6, 1.45, 0], [0.68, 1.72, 0], [0.42, 1.95, 0], [0.42 + b, 2.22, 0], [0.58 + b, 2.38, 0], head]} n={46} rad={(u) => 0.13 - Math.min(u, 0.5) * 0.1} c={p} />
      <group position={head} rotation={[0, -0.1, -0.1]}>
        <B s={[0.19, 0.155, 0.15]} c={p} />
        <B p={[0.2, -0.05, 0]} s={[0.14, 0.085, 0.08]} rot={[0, 0, -0.35]} c="#ffe3ea" r={0.4} />
        <B p={[0.31, -0.15, 0]} s={[0.12, 0.065, 0.06]} rot={[0, 0, -1.15]} c="#2a2530" r={0.35} />
        {[1, -1].map((d) => <group key={d} position={[0.06, 0.04, d * 0.12]} rotation={[0, d > 0 ? 0.3 : Math.PI - 0.3, 0]}><Eye s={0.62} blink={t % 2.7 < 0.12 ? 0.15 : 1} /></group>)}
      </group>
    </group>
  );
};

/** seahorse: bony rings, tube snout, little crown, fluttering back fin, tail curled around sea grass */
export const Seahorse: React.FC<P> = ({ t, at }) => {
  const o = "#ffb02e";
  const spiral = Array.from({ length: 16 }).map((_, k) => {
    const a = Math.PI + (k / 15) * Math.PI * 3;
    const R = 0.27 * (1 - k / 20);
    return [0.24 + Math.cos(a) * R, 0.45 + Math.sin(a) * R, 0] as V;
  });
  return (
    <group position={at}>
      {[[0.95, 1.5, -0.5], [-0.95, 1.2, -0.6], [1.25, 1.0, -0.3], [-1.2, 0.8, -0.3]].map(([x, h, z], i) => (
        <Worm key={i} pts={[[x, -0.3, z], [x + Math.sin(t * 1.4 + i) * 0.06, h * 0.5, z], [x + Math.sin(t * 1.4 + i + 0.8) * 0.16, h, z]]} n={26} rad={(u) => 0.07 - u * 0.045} c={i % 2 ? "#2fa77a" : "#46c48e"} />
      ))}
      <group position={[0, Math.sin(t * 1.7) * 0.07, 0]} rotation={[0, 0, Math.sin(t * 1.1) * 0.04]}>
        <Worm pts={[[0.12, 2.02, 0], [-0.1, 1.78, 0], [-0.06, 1.4, 0], [0.02, 1.1, 0], [-0.04, 0.75, 0], ...spiral]} n={74}
          rad={(u) => (u < 0.12 ? 0.17 : u < 0.36 ? 0.17 + Math.sin(((u - 0.12) / 0.24) * Math.PI) * 0.13 : 0.17 - (u - 0.36) * 0.2)} c={(_, k) => (k % 4 === 0 ? "#e8871a" : o)} r={0.45} />
        <B p={[0.1, 1.36, 0]} s={[0.22, 0.32, 0.2]} c="#ffe08a" r={0.5} />
        {[-0.18, -0.06, 0.06, 0.18].map((y) => <mesh key={y} position={[0.1, 1.36 + y, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.225 * Math.sqrt(1 - (y / 0.32) ** 2), 0.205 * Math.sqrt(1 - (y / 0.32) ** 2), 1]}><torusGeometry args={[1, 0.045, 8, 32]} /><Mat c="#f7bd4d" /></mesh>)}
        {/* back fin */}
        {Array.from({ length: 7 }).map((_, k) => <B key={k} p={[-0.36, 1.52 - k * 0.07, Math.sin(t * 16 + k * 0.9) * 0.035]} s={[0.17 - Math.abs(k - 3) * 0.02, 0.045, 0.02]} rot={[0, 0, -0.35 + k * 0.12]} c="#ff7f50" r={0.4} />)}
        <group position={[0.2, 2.1, 0]} rotation={[0, -0.05, -0.12]}>
          <B s={[0.26, 0.235, 0.2]} c={o} r={0.45} />
          <C p={[0.36, -0.07, 0]} w={0.07} l={0.3} c={o} rot={[0, 0, Math.PI / 2 - 0.1]} r={0.45} /><B p={[0.56, -0.09, 0]} s={[0.06, 0.095, 0.09]} c="#e8871a" r={0.45} />
          {[-0.5, -0.15, 0.2, 0.55].map((a, k) => <Cone key={k} p={[-0.06 - a * 0.2, 0.27, 0]} w={0.045} h={0.2} c="#ff7f50" rot={[0, 0, a]} />)}
          {[1, -1].map((d) => <group key={d}><group position={[0.08, 0.05, d * 0.165]} rotation={[0, d > 0 ? 0.3 : Math.PI - 0.3, 0]}><Eye s={0.9} blink={t % 3.3 < 0.13 ? 0.15 : 1} /></group><B p={[-0.14, -0.1, d * 0.17]} s={[0.1, 0.07, 0.02]} rot={[0, Math.sin(t * 15) * 0.5, 0.4]} c="#ff7f50" /><B p={[0.16, -0.09, d * 0.15]} s={[0.045, 0.03, 0.02]} c="#ff8f9c" /></group>)}
        </group>
      </group>
    </group>
  );
};
