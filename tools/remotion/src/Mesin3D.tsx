import { Audio } from "@remotion/media";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { AbsoluteFill, Easing, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { z } from "zod";

// "Cara kerja" explainers (user, 6 Des 2026): a cut-away 3D machine built in code, every motion timed to the narration.
// First machine: a single-cylinder four-stroke motorbike engine. tools/mesin_3d.py voices the script (Gemini TTS),
// measures when every sentence and word is spoken and fills these props; each sentence carries a "beat":
//   putar   the crank keeps turning (ends on top dead centre, so the next stroke starts there)
//   judul   hold still while a step is announced
//   hisap / kompresi / usaha / buang   one stroke (half a crank turn) spread over the sentence
//   cepat   spin fast (revving)
// and a camera focus (umum, atas, bawah) plus the parts to label.
const { fontFamily: INTER } = loadInter("normal", { weights: ["600", "800", "900"], subsets: ["latin"] });
const W = 1080;
const H = 1920;
const PI = Math.PI;

export const mesin3DSchema = z.object({
  audio: z.string().nullable(),
  total: z.number(),
  title: z.string(),
  series: z.string(),
  words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number(), chunk: z.number() })),
  beats: z.array(z.object({ start: z.number(), end: z.number(), kind: z.string(), focus: z.string(), labels: z.array(z.string()), step: z.number().optional() })),
  // "kamu yang bikin" scripts build the machine up: part → second it pops in (parts not listed are there from the start)
  appear: z.record(z.string(), z.number()).optional(),
});
type Props = z.infer<typeof mesin3DSchema>;

// ---------------------------------------------------------------- engine geometry
const R = 0.55; // crank radius
const L = 1.9; // connecting rod
const pinY = (th: number) => R * Math.cos(th) + Math.sqrt(L * L - (R * Math.sin(th)) ** 2);
const BORE = 0.62;
const HEAD = 3.15; // underside of the cylinder head
const STEP: Record<string, number> = { hisap: 0, kompresi: 1, usaha: 2, buang: 3 };
const STEP_NAME = ["HISAP", "KOMPRESI", "USAHA", "BUANG"];
const STEP_COLOR = ["#4fb3ff", "#ffb347", "#ff5a3c", "#9aa3ad"];

/** crank angle over time: continuous across beats, strokes land exactly on half turns */
const crankAngle = (beats: Props["beats"], t: number) => {
  let th = 0;
  for (const b of beats) {
    const d = Math.max(0.01, b.end - b.start);
    const k = Math.min(1, Math.max(0, (t - b.start) / d));
    let end = th;
    if (b.kind in STEP) {
      const base = Math.floor(th / (4 * PI)) * 4 * PI + STEP[b.kind] * PI;
      const s = th > base + 0.01 ? base + 4 * PI : base;
      end = s + PI;
      if (t < b.end) return s + PI * Easing.inOut(Easing.cubic)(k);
    } else if (b.kind === "putar" || b.kind === "cepat") {
      // keep turning, and stop exactly where the next announced stroke starts (no jump)
      const revs = (b.kind === "cepat" ? 4.5 : 0.7) * d; // turns per second
      const next = beats.slice(beats.indexOf(b) + 1).find((n) => n.kind in STEP);
      const phi = next ? STEP[next.kind] * PI : 0;
      const n = Math.max(0, Math.round((th + revs * 2 * PI - phi) / (4 * PI)));
      end = phi + n * 4 * PI;
      while (end < th + PI) end += 4 * PI;
      const s = th;
      if (t < b.end) return s + (end - s) * (b.kind === "cepat" ? Easing.in(Easing.quad)(k) * 0.4 + k * 0.6 : k);
    } else if (t < b.end) return th;
    th = end;
    if (t < b.end) return th;
  }
  return th;
};

/** pops a part in, scaling around its own centre */
const Pop: React.FC<{ s: number; p: [number, number, number]; children: React.ReactNode }> = ({ s, p, children }) =>
  s <= 0.001 ? null : (
    <group position={p} scale={s}>
      <group position={[-p[0], -p[1], -p[2]]}>{children}</group>
    </group>
  );

const metal = (c: string, m = 0.55, r = 0.35) => <meshStandardMaterial color={c} metalness={m} roughness={r} />;

type Vis = (part: string) => number;
const Engine: React.FC<{ th: number; t: number; sparkK: number; v: Vis }> = ({ th, t, sparkK, v }) => {
  const ph = (((th - 1e-3) % (4 * PI)) + 4 * PI) % (4 * PI);
  const py = pinY(th);
  const pinX = R * Math.sin(th);
  const pinYc = R * Math.cos(th);
  const rodAng = Math.atan2(pinX, py - pinYc);
  const intake = ph < PI ? Math.sin(ph) : 0;
  const exhaust = ph > 3 * PI ? Math.sin(ph - 3 * PI) : 0;
  const top = py + 0.35;
  const gasH = Math.max(0.02, HEAD - top);
  // gas colour per stroke
  const step = Math.floor(ph / PI);
  const k = (ph % PI) / PI;
  const gas = step === 0 ? { c: "#4fb3ff", o: 0.15 + k * 0.4, e: 0.2 }
    : step === 1 ? { c: new THREE.Color("#4fb3ff").lerp(new THREE.Color("#ffb347"), k).getStyle(), o: 0.55 + k * 0.2, e: 0.3 + k * 0.4 }
      : step === 2 ? { c: new THREE.Color("#fff2a0").lerp(new THREE.Color("#ff5a3c"), Math.min(1, k * 1.6)).getStyle(), o: 0.85 - k * 0.35, e: 2.2 * (1 - k) + 0.3 }
        : { c: "#8a929c", o: 0.45 * (1 - k) + 0.1, e: 0.05 };
  return (
    <group>
      {/* crankcase (back half) and cylinder: opaque back, glass front = cut-away */}
      <mesh position={[0, 0, -0.55]}><boxGeometry args={[2.6, 2.2, 0.1]} />{metal("#4a5260", 0.3, 0.6)}</mesh>
      <mesh position={[0, 2.1, 0]}><cylinderGeometry args={[BORE + 0.12, BORE + 0.12, 2.1, 40, 1, true, PI / 2, PI]} /><meshStandardMaterial color="#6a7484" metalness={0.4} roughness={0.5} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 2.1, 0]}><cylinderGeometry args={[BORE + 0.12, BORE + 0.12, 2.1, 40, 1, true, -PI / 2, PI]} /><meshStandardMaterial color="#cfe8ff" transparent opacity={0.12} metalness={0.1} roughness={0.05} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      {/* cooling fins on the back */}
      {Array.from({ length: 7 }).map((_, i) => <mesh key={i} position={[0, 1.3 + i * 0.27, -0.35]}><boxGeometry args={[2.0, 0.05, 0.5]} />{metal("#59626f", 0.4, 0.5)}</mesh>)}
      {/* cylinder head */}
      <mesh position={[0, HEAD + 0.38, -0.3]}><boxGeometry args={[2.0, 0.76, 0.7]} />{metal("#6a7484", 0.4, 0.5)}</mesh>
      {/* intake port (left, blue) and exhaust port (right, red) */}
      <Pop s={v("katupmasuk")} p={[-0.75, HEAD + 0.45, 0]}><mesh position={[-0.75, HEAD + 0.45, 0]} rotation={[0, 0, 1.0]}><cylinderGeometry args={[0.13, 0.13, 1.0, 16, 1, true]} /><meshStandardMaterial color="#2f6fd6" transparent opacity={0.5} side={THREE.DoubleSide} /></mesh></Pop>
      <Pop s={v("katupbuang")} p={[0.75, HEAD + 0.45, 0]}><mesh position={[0.75, HEAD + 0.45, 0]} rotation={[0, 0, -1.0]}><cylinderGeometry args={[0.13, 0.13, 1.0, 16, 1, true]} /><meshStandardMaterial color="#d23a3a" transparent opacity={0.5} side={THREE.DoubleSide} /></mesh></Pop>
      {/* valves: stem, spring, head; lift with the cam */}
      {[[-0.3, intake, "#5fb0ff", "katupmasuk"], [0.3, exhaust, "#ff7a6a", "katupbuang"]].map(([x, lift, c, part]) => (
        <Pop key={x as number} s={v(part as string)} p={[x as number, HEAD + 0.4, 0]}><group position={[x as number, -(lift as number) * 0.16, 0]}>
          <mesh position={[0, HEAD - 0.02, 0]}><cylinderGeometry args={[0.17, 0.12, 0.05, 20]} />{metal(c as string, 0.5, 0.3)}</mesh>
          <mesh position={[0, HEAD + 0.45, 0]}><cylinderGeometry args={[0.025, 0.025, 0.9, 8]} />{metal("#c8ced6", 0.7, 0.25)}</mesh>
          {Array.from({ length: 6 }).map((_, i) => <mesh key={i} position={[0, HEAD + 0.55 + i * (0.07 - (lift as number) * 0.015), 0]} rotation={[PI / 2, 0, 0]}><torusGeometry args={[0.08, 0.012, 6, 16]} />{metal("#d8b84a", 0.6, 0.3)}</mesh>)}
        </group></Pop>
      ))}
      {/* camshaft lobes on top, turning at half crank speed */}
      {[-0.3, 0.3].map((x, i) => (
        <group key={x} position={[x, HEAD + 1.15, 0]} rotation={[0, 0, th / 2 + (i ? -PI / 2 : 0)]} scale={v(i ? "katupbuang" : "katupmasuk")}>
          <mesh rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.13, 0.13, 0.16, 20]} />{metal("#9aa3ad")}</mesh>
          <mesh position={[0, -0.12, 0]} rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.06, 0.06, 0.16, 12]} />{metal("#9aa3ad")}</mesh>
        </group>
      ))}
      <Pop s={Math.max(v("katupmasuk"), v("katupbuang"))} p={[0, HEAD + 1.15, 0]}><mesh position={[0, HEAD + 1.15, 0]} rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.04, 0.04, 1.4, 8]} />{metal("#7a828c")}</mesh></Pop>
      {/* spark plug */}
      <Pop s={v("busi")} p={[0, HEAD + 0.4, 0.12]}><group position={[0, HEAD + 0.05, 0.12]}>
        <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.06, 0.06, 0.55, 12]} /><meshStandardMaterial color="#f4f1ea" roughness={0.3} /></mesh>
        <mesh position={[0, 0.2, 0]}><cylinderGeometry args={[0.09, 0.09, 0.14, 6]} />{metal("#c0c6cc", 0.8, 0.2)}</mesh>
        <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.02, 0.02, 0.12, 6]} />{metal("#c0c6cc", 0.8, 0.2)}</mesh>
        {sparkK > 0 ? (
          <>
            <mesh position={[0, -0.06, 0]}><sphereGeometry args={[0.05 + sparkK * 0.12, 12, 10]} /><meshBasicMaterial color="#e8f6ff" /></mesh>
            <pointLight position={[0, -0.1, 0.2]} color="#bfe6ff" intensity={30 * sparkK} distance={4} />
          </>
        ) : null}
      </group></Pop>
      {/* the gas in the combustion chamber */}
      <mesh position={[0, top + gasH / 2, 0]}><cylinderGeometry args={[BORE - 0.01, BORE - 0.01, gasH, 32]} /><meshStandardMaterial color={gas.c} emissive={gas.c} emissiveIntensity={gas.e} transparent opacity={gas.o} depthWrite={false} /></mesh>
      {step === 2 && k < 0.5 ? <pointLight position={[0, top + 0.3, 0.6]} color="#ff9a3c" intensity={40 * (1 - k * 2)} distance={6} /> : null}
      {/* intake mixture and exhaust smoke particles */}
      {Array.from({ length: 18 }).map((_, i) => {
        const u = (t * 1.2 + random(`p${i}`)) % 1;
        if (intake > 0.05 && v("katupmasuk") > 0.5) {
          const x = -1.2 + u * 0.95;
          const y = HEAD + 0.85 - u * 0.75 - (u > 0.85 ? (u - 0.85) * 3 : 0);
          return <mesh key={i} position={[x, y, (random(`pz${i}`) - 0.5) * 0.15]}><sphereGeometry args={[0.035, 8, 6]} /><meshStandardMaterial color="#7cc8ff" emissive="#4fb3ff" emissiveIntensity={0.8} /></mesh>;
        }
        if (exhaust > 0.05 && v("katupbuang") > 0.5) {
          const x = 0.25 + u * 1.0;
          const y = HEAD + 0.1 + u * 0.8;
          return <mesh key={i} position={[x, y, (random(`pz${i}`) - 0.5) * 0.15]}><sphereGeometry args={[0.04 + u * 0.03, 8, 6]} /><meshStandardMaterial color="#a8b0b8" transparent opacity={0.8 - u * 0.5} /></mesh>;
        }
        return null;
      })}
      {/* piston with rings, wrist pin */}
      <group position={[0, py, 0]} scale={v("piston")}>
        <mesh><cylinderGeometry args={[BORE - 0.03, BORE - 0.03, 0.7, 36]} />{metal("#c4ccd4", 0.75, 0.25)}</mesh>
        {[0.25, 0.17, 0.09].map((ry) => <mesh key={ry} position={[0, ry, 0]}><cylinderGeometry args={[BORE - 0.02, BORE - 0.02, 0.025, 36]} />{metal("#5a626c", 0.6, 0.4)}</mesh>)}
        <mesh rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.08, 0.08, 1.0, 12]} />{metal("#8a929c")}</mesh>
      </group>
      {/* connecting rod */}
      <group position={[(pinX + 0) / 2, (pinYc + py) / 2, 0.18]} rotation={[0, 0, -rodAng]} scale={v("stang")}>
        <mesh><boxGeometry args={[0.16, L, 0.1]} />{metal("#8f98a3", 0.7, 0.3)}</mesh>
        <mesh position={[0, -L / 2, 0]} rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.17, 0.17, 0.12, 20]} />{metal("#8f98a3", 0.7, 0.3)}</mesh>
        <mesh position={[0, L / 2, 0]} rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.11, 0.11, 0.12, 20]} />{metal("#8f98a3", 0.7, 0.3)}</mesh>
      </group>
      {/* crankshaft: main journal, two webs with counterweights, crank pin */}
      <group rotation={[0, 0, -th]} scale={v("engkol")}>
        <mesh rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.12, 0.12, 1.6, 16]} />{metal("#a0a8b2")}</mesh>
        {[0.32, 0.04].map((zz) => (
          <group key={zz} position={[0, 0, zz]}>
            <mesh rotation={[PI / 2, 0, 0]} position={[0, -0.05, 0]}><cylinderGeometry args={[0.72, 0.72, 0.1, 32, 1, false, PI / 2, PI]} />{metal("#7d8692", 0.6, 0.35)}</mesh>
            <mesh position={[0, R / 2, 0]}><boxGeometry args={[0.36, R + 0.2, 0.1]} />{metal("#7d8692", 0.6, 0.35)}</mesh>
          </group>
        ))}
        <mesh position={[0, R, 0.18]} rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.1, 0.1, 0.36, 16]} />{metal("#c4ccd4", 0.8, 0.2)}</mesh>
        {/* drive sprocket in front: "lalu roda motor" */}
        <group position={[0, 0, 0.75]}>
          <mesh rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.32, 0.32, 0.06, 24]} />{metal("#d8b84a", 0.7, 0.3)}</mesh>
          {Array.from({ length: 14 }).map((_, i) => {
            const a = (i / 14) * PI * 2;
            return <mesh key={i} position={[Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0]} rotation={[0, 0, a]}><boxGeometry args={[0.09, 0.06, 0.06]} />{metal("#d8b84a", 0.7, 0.3)}</mesh>;
          })}
        </group>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------- camera
type View = { pos: [number, number, number]; look: [number, number, number] };
const VIEWS: Record<string, View> = {
  umum: { pos: [3.6, 3.0, 10.2], look: [0, 2.15, 0] },
  atas: { pos: [2.2, 4.3, 5.8], look: [0, 3.1, 0] },
  bawah: { pos: [2.4, 1.4, 5.6], look: [0, 0.75, 0] },
};
const FOV = 40;
const viewAt = (beats: Props["beats"], t: number): View => {
  const i = Math.max(0, beats.findIndex((b) => t >= b.start && t < b.end));
  const cur = VIEWS[beats[i]?.focus] || VIEWS.umum;
  const prev = i > 0 ? VIEWS[beats[i - 1].focus] || VIEWS.umum : cur;
  const k = Easing.inOut(Easing.cubic)(Math.min(1, Math.max(0, (t - (beats[i]?.start ?? 0)) / 0.9)));
  const mix = (a: number[], b: number[]) => a.map((v, j) => v + (b[j] - v) * k) as [number, number, number];
  const orbit = Math.sin(t * 0.25) * 0.5;
  const p = mix(prev.pos, cur.pos);
  return { pos: [p[0] + orbit, p[1], p[2]], look: mix(prev.look, cur.look) };
};
const Cam: React.FC<{ v: View }> = ({ v }) => {
  const { camera } = useThree();
  camera.position.set(...v.pos);
  camera.lookAt(...v.look);
  return null;
};

// label anchors on the engine (3D) and the text shown
const PARTS: Record<string, { p: [number, number, number] | ((th: number) => [number, number, number]); text: string; side: 1 | -1 }> = {
  silinder: { p: [-0.72, 1.6, 0.2], text: "Silinder", side: -1 },
  piston: { p: (th) => [0.45, pinY(th), 0.35], text: "Piston", side: 1 },
  engkol: { p: (th) => [0.3, -0.2, 0.4], text: "Poros engkol", side: 1 },
  stang: { p: (th) => [R * Math.sin(th) * 0.5 + 0.1, pinY(th) * 0.55, 0.25], text: "Setang piston", side: 1 },
  katupmasuk: { p: [-0.3, HEAD + 0.2, 0.15], text: "Katup masuk", side: -1 },
  katupbuang: { p: [0.3, HEAD + 0.2, 0.15], text: "Katup buang", side: 1 },
  busi: { p: [0, HEAD + 0.55, 0.15], text: "Busi", side: 1 },
  campuran: { p: [-1.05, HEAD + 0.75, 0], text: "Udara + bensin", side: -1 },
  knalpot: { p: [1.1, HEAD + 0.85, 0], text: "Ke knalpot", side: 1 },
  gir: { p: (th) => [0.35, -0.3, 0.8], text: "Ke roda", side: 1 },
};
const project = (v: View, p: [number, number, number]) => {
  const cam = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 100);
  cam.position.set(...v.pos);
  cam.lookAt(...v.look);
  cam.updateMatrixWorld();
  const q = new THREE.Vector3(...p).project(cam);
  return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H];
};

export const Mesin3D: React.FC<Props> = ({ audio, total, title, series, words, beats, appear }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const th = crankAngle(beats, t);
  const vis: Vis = (part) => {
    const a = appear?.[part];
    if (a === undefined) return 1;
    return interpolate(t, [a, a + 0.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2.2)) });
  };
  const view = viewAt(beats, t);
  const beat = beats.find((b) => t >= b.start && t < b.end) || beats[beats.length - 1];
  // spark: a short flash when the power stroke begins (not while it is being announced)
  const ph = (((th - 1e-3) % (4 * PI)) + 4 * PI) % (4 * PI);
  const sinceTdc = ph - 2 * PI;
  const sparkK = ph >= 2 * PI - 0.01 && sinceTdc < 0.4 ? 1 - Math.max(0, sinceTdc) / 0.4 : 0;
  const shownStep = beat.step !== undefined ? beat.step : beat.kind in STEP ? STEP[beat.kind] : beat.kind === "judul" ? STEP[beats[beats.indexOf(beat) + 1]?.kind] ?? -1 : -1;
  const chunk = words.find((w) => t >= w.start && t < w.end + 0.25)?.chunk;
  const chunkWords = chunk === undefined ? [] : words.filter((w) => w.chunk === chunk);
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 38%, #24364f 0%, #101a2a 60%, #070c16 100%)", fontFamily: INTER }}>
      <ThreeCanvas width={W} height={H} camera={{ fov: FOV, near: 0.1, far: 100 }} gl={{ antialias: true, alpha: true }}>
        <Cam v={view} />
        <hemisphereLight args={["#cfe4ff", "#1a2230", 1.1]} />
        <directionalLight position={[4, 6, 5]} intensity={2.2} />
        <directionalLight position={[-5, 3, -2]} intensity={0.8} color="#7fb4ff" />
        <gridHelper args={[14, 28, "#2f4a6a", "#1c2c42"]} position={[0, -1.25, 0]} />
        <Engine th={th} t={t} sparkK={sparkK} v={vis} />
      </ThreeCanvas>

      {/* part labels */}
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        {beat.labels.map((key, i) => {
          const part = PARTS[key];
          if (!part) return null;
          const p3 = typeof part.p === "function" ? part.p(th) : part.p;
          const [x, y] = project(view, p3);
          const tx = part.side > 0 ? Math.min(W - 360, x + 150) : Math.max(360, x - 150);
          const ty = y - 60 - (i % 2) * 30;
          const op = interpolate(t - beat.start, [0.15 + i * 0.15, 0.45 + i * 0.15], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <g key={key} opacity={op}>
              <circle cx={x} cy={y} r={9} fill="#ffd23f" stroke="#0b1220" strokeWidth={3} />
              <polyline points={`${x},${y} ${tx},${ty} ${tx + part.side * 10},${ty}`} fill="none" stroke="#ffd23f" strokeWidth={4} />
              <text x={tx + part.side * 18} y={ty + 12} textAnchor={part.side > 0 ? "start" : "end"} fontFamily={INTER} fontWeight={800} fontSize={40}
                fill="#fff" stroke="#0b1220" strokeWidth={9} paintOrder="stroke">{part.text}</text>
            </g>
          );
        })}
      </svg>

      {/* series + step tracker */}
      <div style={{ position: "absolute", top: 140, left: 0, right: 0, textAlign: "center" }}>
        <div style={{ display: "inline-block", fontSize: 30, fontWeight: 800, color: "#0b1220", background: "#ffd23f", padding: "6px 22px", borderRadius: 10, letterSpacing: 1 }}>{series}</div>
        {shownStep >= 0 ? (
          <div style={{ marginTop: 22, display: "flex", justifyContent: "center", gap: 12 }}>
            {STEP_NAME.map((n, i) => (
              <div key={n} style={{ width: 210, padding: "10px 0", borderRadius: 14, fontSize: 28, fontWeight: 900, letterSpacing: 1,
                background: i === shownStep ? STEP_COLOR[i] : "rgba(255,255,255,.08)", color: i === shownStep ? "#0b1220" : "rgba(255,255,255,.45)",
                border: `3px solid ${i <= shownStep ? STEP_COLOR[i] : "rgba(255,255,255,.12)"}`, scale: i === shownStep ? "1.06" : "1" }}>
                {i + 1}. {n}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* hook title */}
      {title && t < 3 ? (
        <div style={{ position: "absolute", left: 60, right: 60, top: 330, textAlign: "center", color: "#fff", fontWeight: 900, fontSize: 92, lineHeight: 1.02,
          WebkitTextStroke: "14px #0b1220", paintOrder: "stroke", opacity: interpolate(t, [2.5, 3], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          scale: String(interpolate(t, [0, 0.4], [0.7, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) })) }}>{title}</div>
      ) : null}

      {/* word-by-word captions */}
      <div style={{ position: "absolute", left: 50, right: 50, top: 1600, textAlign: "center",
        fontSize: chunkWords.map((w) => w.text).join(" ").length > 20 ? 58 : 72, fontWeight: 900, lineHeight: 1.1, color: "#fff",
        WebkitTextStroke: "13px #0b1220", paintOrder: "stroke", textTransform: "uppercase" }}>
        {chunkWords.map((w, i) => (
          <span key={i} style={{ color: t >= w.start ? "#ffd23f" : "#fff", marginRight: 22 }}>{w.text.replace(/[.,!?]+$/, "")}</span>
        ))}
      </div>

      {/* end card */}
      {t > total - 2.2 ? (
        <div style={{ position: "absolute", left: 80, right: 80, top: 620, textAlign: "center", color: "#fff", opacity: interpolate(t, [total - 2.2, total - 1.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
          <div style={{ fontSize: 64, fontWeight: 900, WebkitTextStroke: "12px #0b1220", paintOrder: "stroke" }}>Mau cara kerja apa lagi?</div>
          <div style={{ marginTop: 28, display: "inline-block", fontSize: 44, fontWeight: 800, background: "#ffd23f", color: "#0b1220", padding: "12px 34px", borderRadius: 999 }}>Tulis di komentar 👇</div>
        </div>
      ) : null}
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};
