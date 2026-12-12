import { Audio } from "@remotion/media";
import { loadFont as loadOswald } from "@remotion/google-fonts/Oswald";
import { loadFont as loadElite } from "@remotion/google-fonts/SpecialElite";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { z } from "zod";
import { EndCard, Ghost, type Horor3DProps } from "./Horor3D";
import { Avatar, useHororAssets, type PoseApi } from "./HororAssets";
import { clamp, ease } from "./OceanStory";

// Glitchplay Mistis — "Berkas Kasus" (user, 10 Des 2026): a mystical case told as an investigation file, 9:16, 2–3 min.
// Illustrated 2.5D: the places are small isometric dioramas (orthographic camera, matte toon shading, warm practical
// lights, real shadows, fog, slow drift and push-ins); the evidence lives on one big 3D corkboard (paper cards with a
// little curl and soft shadows, pins, tape, red string as real geometry) that the camera glides across, so the board
// fills up from panel to panel. Typewriter cards, rubber stamps, captions and the brand mark are 2D on top.
// Own design language: Mistis red (#e0262b), Special Elite (typewriter) + Oswald (titles), a cream paper, a small
// "GLITCHPLAY MISTIS · BERKAS KASUS" tab. Driven by tools/berkas_kasus.py (Whisper word timings).
const { fontFamily: ELITE } = loadElite("normal", { weights: ["400"], subsets: ["latin"] });
const { fontFamily: OSWALD } = loadOswald("normal", { weights: ["500", "700"], subsets: ["latin"] });
const { fontFamily: INTER } = loadInter("normal", { weights: ["700", "900"], subsets: ["latin"] });

const RED = "#e0262b";
const PAPER = "#ece3cf";
const INK = "#1d1a16";
const PI = Math.PI;
const NEVER = 1e6;
type V3 = [number, number, number];

const word = z.object({ w: z.string(), s: z.number(), e: z.number() });
const item = z.object({ n: z.number().optional(), ikon: z.string(), label: z.string(), kata: z.string().optional(), t: z.number().optional() });
export const berkasSchema = z.object({
  audio: z.string().nullable(),
  total: z.number(),
  title: z.string(),
  seri: z.string(),
  nomor: z.number(),
  dasar: z.enum(["fiksi", "legenda"]),
  sumber: z.array(z.object({ nama: z.string(), url: z.string() })),
  panels: z.array(z.object({ id: z.string(), start: z.number(), end: z.number(), lines: z.array(z.number()), k: z.number() })),
  lines: z.array(z.object({
    text: z.string(), start: z.number(), end: z.number(), panel: z.string(), words: z.array(word),
    kartu: z.object({ teks: z.string(), t: z.number(), sub: z.string() }).optional(),
    stempel: z.object({ teks: z.string(), t: z.number() }).optional(),
    nums: z.array(z.object({ n: z.number(), t: z.number() })).optional(),
    bisik: z.boolean().optional(),
    saksi: z.object({ nama: z.string(), umur: z.string(), peran: z.string() }).optional(),
    catatan: z.array(z.string()).optional(),
    bukti: z.array(item).optional(),
    teori: z.object({ label: z.string(), ikon: z.string(), catatan: z.string(), sorot: z.boolean().optional() }).optional(),
    langkah: z.array(item).optional(),
    label: z.string().optional(),
    // legend cases: an old-manuscript LEGENDA card, a research note and a map for the reconstruction board
    legenda: z.object({ judul: z.string(), catatan: z.array(z.string()) }).optional(),
    riset: z.object({ judul: z.string(), isi: z.string() }).optional(),
    peta: z.object({ judul: z.string(), titik: z.string() }).optional(),
    pelaku: z.boolean().optional(),
    // scene library parameters (Berkas Kasus otomatis): waktu, kabut, lampu, sekilas, penanda, sosok, label
    param: z.record(z.string(), z.any()).optional(),
  })),
  beats: z.object({ cards: z.array(z.number()), stamps: z.array(z.number()), nums: z.array(z.any()), glitches: z.array(z.object({ t: z.number(), d: z.number() })),
    pins: z.array(z.number()), cut: z.number(), endStart: z.number(), fileCard: z.number() }),
  ending: z.object({ big: z.string(), sub: z.string(), channel: z.string().optional(), handle: z.string().optional(), tagline: z.string().optional(), cta: z.enum(["follow", "subscribe"]).optional() }),
  at: z.number().optional(),
  cover: z.boolean().optional(),
});
export type BerkasProps = z.infer<typeof berkasSchema>;
type Line = BerkasProps["lines"][number];

const c01 = (x: number) => Math.max(0, Math.min(1, x));
const after = (t: number, at: number, dur = 0.8) => (at >= NEVER ? 0 : interpolate(t, [at, at + dur], [0, 1], ease));
const pop = (t: number, at: number) => (t < at ? 0 : interpolate(t, [at, at + 0.18, at + 0.3], [0, 1.08, 1], clamp));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mixV = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
// first time a word matching re is spoken in these lines (after `from`)
const wordAt = (P: BerkasProps, idx: number[], re: RegExp, from = 0) => {
  for (const i of idx) for (const w of P.lines[i].words) if (w.s >= from && re.test(w.w.toLowerCase().replace(/[^a-z0-9]/g, ""))) return w.s;
  return NEVER;
};

// fonts must be in before any canvas texture draws text
const useFontsReady = () => {
  const [ok, setOk] = useState(false);
  const [h] = useState(() => delayRender("berkas fonts"));
  useEffect(() => {
    Promise.all([`40px "${ELITE}"`, `700 40px "${OSWALD}"`].map((f) => document.fonts.load(f))).then(() => { setOk(true); continueRender(h); });
  }, [h]);
  return ok;
};

// ---------------------------------------------------------------- materials (matte toon)
let GRAD: THREE.DataTexture | null = null;
const grad = () => {
  if (!GRAD) {
    GRAD = new THREE.DataTexture(new Uint8Array([70, 140, 205, 255]), 4, 1, THREE.RedFormat);
    GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter;
    GRAD.needsUpdate = true;
  }
  return GRAD;
};
const T: React.FC<{ c: string; e?: string; ei?: number; o?: number; map?: THREE.Texture; side?: THREE.Side }> = ({ c, e, ei = 0, o, map, side }) => (
  <meshToonMaterial color={c} gradientMap={grad()} emissive={e ?? "#000"} emissiveIntensity={ei} transparent={o !== undefined} opacity={o ?? 1} map={map} side={side} />
);
const Bx: React.FC<{ p: V3; s: V3; c: string; rot?: V3; e?: string; ei?: number; cast?: boolean; o?: number }> = ({ p, s, c, rot, e, ei, cast = true, o }) => (
  <mesh position={p} rotation={rot} castShadow={cast} receiveShadow><boxGeometry args={s} /><T c={c} e={e} ei={ei} o={o} /></mesh>
);
const Cyl: React.FC<{ p: V3; r: number; h: number; c: string; rot?: V3; r2?: number; seg?: number; e?: string; ei?: number }> = ({ p, r, h, c, rot, r2, seg = 16, e, ei }) => (
  <mesh position={p} rotation={rot} castShadow receiveShadow><cylinderGeometry args={[r2 ?? r, r, h, seg]} /><T c={c} e={e} ei={ei} /></mesh>
);
// a square pyramid roof (4-sided cone turned 45°): half-width w, height h, base at y
const Roof: React.FC<{ p: V3; w: number; h: number; c: string; sx?: number }> = ({ p, w, h, c, sx = 1 }) => (
  <mesh position={[p[0], p[1] + h / 2, p[2]]} rotation={[0, PI / 4, 0]} scale={[sx, 1, 1]} castShadow receiveShadow><coneGeometry args={[w * Math.SQRT2, h, 4, 1]} /><T c={c} /></mesh>
);
const Glow: React.FC<{ p: V3; s: V3; c: string; o?: number; rot?: V3 }> = ({ p, s, c, o = 1, rot }) => (
  <mesh position={p} rotation={rot}><boxGeometry args={s} /><meshBasicMaterial color={c} transparent={o < 1} opacity={o} toneMapped={false} /></mesh>
);

const useCanvasTex = (key: string, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 512, h = 512) =>
  useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    draw(cv.getContext("2d") as CanvasRenderingContext2D, w, h);
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 8;
    return tx;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, w, h]);

// a rendered portrait (public/_render/kasus-<who>.png, made by tools/berkas_kasus.py from the BerkasPortrait still)
const imgCache = new Map<string, THREE.Texture>();
const PHOTOS = ["_render/kasus-rusdi.png", "_render/kasus-pelaku.png"];
// loaded once, outside the 3D canvas, before the scene renders (the board cards read them from the cache)
const usePhotos = () => {
  const [ok, setOk] = useState(PHOTOS.every((p) => imgCache.has(p)));
  const [h] = useState(() => (ok ? null : delayRender("berkas photos")));
  useEffect(() => {
    if (ok) return;
    const loader = new THREE.TextureLoader();
    Promise.all(PHOTOS.map((p) => loader.loadAsync(staticFile(p)).then((t) => { t.colorSpace = THREE.SRGBColorSpace; imgCache.set(p, t); }).catch(() => undefined)))
      .then(() => { setOk(true); if (h !== null) continueRender(h); });
  }, [ok, h]);
  return ok;
};

// ---------------------------------------------------------------- the diorama camera (orthographic, isometric, slow drift)
const IsoCam: React.FC<{ target: V3; zoom: number; az?: number; el?: number; t: number }> = ({ target, zoom, az = PI / 4, el = 0.62, t }) => {
  const { camera, size } = useThree();
  const a = az + Math.sin(t * 0.11) * 0.035;
  const d = 40;
  camera.position.set(target[0] + Math.sin(a) * Math.cos(el) * d, target[1] + Math.sin(el) * d, target[2] + Math.cos(a) * Math.cos(el) * d);
  camera.lookAt(target[0], target[1], target[2]);
  const cam = camera as THREE.OrthographicCamera;
  const z = zoom * (size.width / 1080);
  if (cam.zoom !== z) {
    cam.zoom = z;
    cam.updateProjectionMatrix();
  }
  return null;
};

// ---------------------------------------------------------------- set pieces
const Tree: React.FC<{ p: V3; s?: number; c?: string }> = ({ p, s = 1, c = "#1b2a22" }) => (
  <group position={p} scale={s}>
    <Cyl p={[0, 0.7, 0]} r={0.12} r2={0.08} h={1.4} c="#2c2219" />
    {[[0, 1.7, 0, 0.75], [0.35, 1.45, 0.2, 0.55], [-0.3, 1.5, -0.2, 0.55], [0.05, 2.15, 0.05, 0.5]].map(([x, y, zz, r], i) => (
      <mesh key={i} position={[x, y, zz]} castShadow receiveShadow><icosahedronGeometry args={[r, 0]} /><T c={c} /></mesh>
    ))}
  </group>
);
const Palm: React.FC<{ p: V3; s?: number }> = ({ p, s = 1 }) => (
  <group position={p} scale={s}>
    {Array.from({ length: 6 }).map((_, i) => <Cyl key={i} p={[i * 0.04, 0.3 + i * 0.55, 0]} r={0.09} r2={0.08} h={0.58} c="#3a2e22" rot={[0, 0, -0.06]} />)}
    {Array.from({ length: 7 }).map((_, i) => (
      <group key={i} position={[0.26, 3.4, 0]} rotation={[0, (i / 7) * PI * 2, 0]}>
        <mesh position={[0.6, -0.15, 0]} rotation={[0, 0, -0.45]} castShadow><boxGeometry args={[1.3, 0.03, 0.28]} /><T c="#1e2c1f" /></mesh>
      </group>
    ))}
  </group>
);
const Lamp: React.FC<{ p: V3; i?: number; c?: string }> = ({ p, i = 1, c = "#ffb15e" }) => (
  <group position={p}>
    <Cyl p={[0, 1.4, 0]} r={0.05} h={2.8} c="#1c1c1e" />
    <Bx p={[0.25, 2.8, 0]} s={[0.55, 0.05, 0.05]} c="#1c1c1e" />
    <Glow p={[0.48, 2.7, 0]} s={[0.12, 0.08, 0.12]} c={i > 0.1 ? "#ffd9a0" : "#333"} />
    <pointLight position={[0.48, 2.55, 0]} color={c} intensity={9 * i} distance={7} decay={1.6} />
  </group>
);
const Fence: React.FC<{ from: V3; to: V3; h?: number; c?: string }> = ({ from, to, h = 0.7, c = "#4a3a2a" }) => {
  const n = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.35));
  const ang = Math.atan2(to[0] - from[0], to[2] - from[2]);
  const len = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const mid = mixV(from, to, 0.5);
  return (
    <group>
      {Array.from({ length: n + 1 }).map((_, i) => <Bx key={i} p={[...mixV(from, to, i / n).slice(0, 1), h / 2, mixV(from, to, i / n)[2]] as V3} s={[0.07, h, 0.07]} c={c} />)}
      <Bx p={[mid[0], h * 0.75, mid[2]]} s={[0.04, 0.05, len]} rot={[0, ang, 0]} c={c} />
      <Bx p={[mid[0], h * 0.35, mid[2]]} s={[0.04, 0.05, len]} rot={[0, ang, 0]} c={c} />
    </group>
  );
};
// an island chunk of ground: grass top, earth sides (the diorama "slab")
const Slab: React.FC<{ w: number; d: number; h?: number; top?: string; side?: string; y?: number }> = ({ w, d, h = 1.2, top = "#26302a", side = "#2a2018", y = 0 }) => (
  <group>
    <Bx p={[0, y - h / 2 - 0.05, 0]} s={[w, h, d]} c={side} />
    <Bx p={[0, y - 0.03, 0]} s={[w + 0.02, 0.08, d + 0.02]} c={top} />
  </group>
);

// sound rings: the gamelan playing on its own (pale rings spreading over the floor)
const Rings: React.FC<{ p: V3; t: number; on: number; c?: string }> = ({ p, t, on, c = "#f3dfb0" }) => (
  <group position={p}>
    {[0, 1, 2].map((i) => {
      const k = ((t * 0.45 + i / 3) % 1);
      return (
        <mesh key={i} rotation={[-PI / 2, 0, 0]} scale={0.4 + k * 3.2}>
          <ringGeometry args={[0.95, 1.0, 64]} /><meshBasicMaterial color={c} transparent opacity={on * (1 - k) * 0.75} toneMapped={false} depthWrite={false} />
        </mesh>
      );
    })}
  </group>
);

// gamelan: gong on its carved stand, two saron, bonang, kendang. ghost = pale see-through outline version
const Gamelan: React.FC<{ ghost?: number; gone?: number }> = ({ ghost, gone = 0 }) => {
  const m = (c: string) => (ghost !== undefined ? <meshBasicMaterial color="#cfe0ff" transparent opacity={ghost * 0.55} toneMapped={false} depthWrite={false} /> : <T c={c} />);
  const bronze = "#b08740", wood = "#6a2a1d", gold = "#a5833f";
  const B2: React.FC<{ p: V3; s: V3; c: string }> = ({ p, s, c }) => <mesh position={p} castShadow={ghost === undefined} receiveShadow><boxGeometry args={s} />{m(c)}</mesh>;
  return (
    <group position={[0, -gone * 6, 0]} visible={gone < 0.99}>
      {/* gong stand */}
      {[-0.95, 0.95].map((x) => <B2 key={x} p={[x, 0.75, -1.5]} s={[0.14, 1.5, 0.14]} c={wood} />)}
      <B2 p={[0, 1.55, -1.5]} s={[2.3, 0.18, 0.16]} c={wood} />
      <B2 p={[0, 1.7, -1.5]} s={[1.5, 0.1, 0.12]} c={gold} />
      <mesh position={[0, 0.95, -1.5]} rotation={[PI / 2, 0, 0]} castShadow={ghost === undefined}><cylinderGeometry args={[0.55, 0.55, 0.09, 32]} />{m(bronze)}</mesh>
      <mesh position={[0, 0.95, -1.43]}><sphereGeometry args={[0.13, 16, 12]} />{m("#c99a4a")}</mesh>
      {/* saron x2 */}
      {[-1.25, 1.25].map((x) => (
        <group key={x} position={[x, 0, 0.2]}>
          <B2 p={[0, 0.22, 0]} s={[1.2, 0.36, 0.5]} c={wood} />
          {Array.from({ length: 7 }).map((_, i) => <B2 key={i} p={[-0.48 + i * 0.16, 0.43, 0]} s={[0.12, 0.04, 0.42]} c={bronze} />)}
        </group>
      ))}
      {/* bonang */}
      <group position={[0, 0, 1.25]}>
        <B2 p={[0, 0.25, 0]} s={[1.9, 0.12, 0.7]} c={wood} />
        {[-0.18, 0.18].map((zz) => Array.from({ length: 5 }).map((_, i) => (
          <mesh key={`${zz}${i}`} position={[-0.72 + i * 0.36, 0.38, zz]}><sphereGeometry args={[0.11, 12, 8, 0, PI * 2, 0, PI / 2]} />{m(bronze)}</mesh>
        )))}
      </group>
      <mesh position={[1.95, 0.25, 1.1]} rotation={[0, 0, PI / 2]} castShadow={ghost === undefined}><cylinderGeometry args={[0.18, 0.22, 0.75, 16]} />{m("#7a5232")}</mesh>
    </group>
  );
};

// the joglo pendopo on its stone platform, inside a low fence with a padlocked gate
type PendopoMode = "malam" | "pagi" | "kosong" | "potong";
const Pendopo: React.FC<{ t: number; mode: PendopoMode; lamp?: number; ring?: number; ghost?: number; fallen?: number; gone?: number; children?: React.ReactNode }> = ({ t, mode, lamp = 0, ring = 0, ghost, fallen = 0, gone = 0, children }) => {
  const wood = "#5a3e2a", stone = mode === "pagi" ? "#8a857a" : "#5d5a54", roof = "#3b302c";
  const ph = mode === "potong" ? 1.1 : 0.7;
  return (
    <group>
      {/* platform: in the cutaway its front is open and shows the hollow underneath */}
      {mode === "potong" ? (
        <>
          <Bx p={[0, ph / 2, -3.3]} s={[7, ph, 0.4]} c={stone} />
          <Bx p={[-3.3, ph / 2, 0]} s={[0.4, ph, 7]} c={stone} />
          <Bx p={[3.3, ph / 2, 0]} s={[0.4, ph, 7]} c={stone} />
          <Bx p={[0, 0.02, 0]} s={[6.4, 0.04, 6.4]} c="#1d1a17" />
          <Bx p={[0, ph - 0.03, -0.5]} s={[6.6, 0.06, 5.6]} c="#5b4330" />
        </>
      ) : <Bx p={[0, ph / 2, 0]} s={[7, ph, 7]} c={stone} />}
      <Bx p={[0, ph + 0.02, 0]} s={[6.6, 0.05, 6.6]} c="#5b4330" cast={false} o={mode === "potong" ? 0 : undefined} />
      {[0, 1].map((i) => <Bx key={i} p={[0, (ph / 3) * (i + 0.5), 3.75 + (1 - i) * 0.35]} s={[2.0, ph / 3 * (i + 1), 0.4]} c={stone} />)}
      {/* pillars: 12 outer, 4 tall inner (soko guru) */}
      {[-3, -1, 1, 3].flatMap((x) => [-3, 3].map((zz) => <Bx key={`a${x}${zz}`} p={[x, ph + 1.3, zz]} s={[0.2, 2.6, 0.2]} c={wood} />))}
      {[-1, 1].flatMap((zz) => [-3, 3].map((x) => <Bx key={`b${x}${zz}`} p={[x, ph + 1.3, zz]} s={[0.2, 2.6, 0.2]} c={wood} />))}
      {[-1, 1].flatMap((x) => [-1, 1].map((zz) => <Bx key={`c${x}${zz}`} p={[x, ph + 1.8, zz]} s={[0.24, 3.6, 0.24]} c={wood} />))}
      {/* roof: wide lower tier, steep upper tier (joglo), carved ridge */}
      <Bx p={[0, ph + 2.62, 0]} s={[6.7, 0.1, 6.7]} c="#3a2a1e" />
      <Roof p={[0, ph + 2.65, 0]} w={4.3} h={1.15} c={roof} />
      <Roof p={[0, ph + 3.1, 0]} w={2.0} h={2.1} c={roof} sx={1.25} />
      <Bx p={[0, ph + 5.25, 0]} s={[1.2, 0.08, 0.08]} c="#2a201a" />
      {/* the gamelan, a little oil lamp, the fallen guard */}
      <group position={[0, ph + 0.05, 0]}>
        {mode !== "kosong" ? <Gamelan gone={gone} /> : null}
        {ghost ? <Gamelan ghost={ghost} /> : null}
        {lamp > 0 ? (
          <group position={[2.4, 0, -2.4]}>
            <Cyl p={[0, 0.12, 0]} r={0.08} r2={0.05} h={0.24} c="#6b4b22" />
            <Glow p={[0, 0.3, 0]} s={[0.05, 0.1, 0.05]} c="#ffcf7a" o={lamp} />
            <pointLight position={[0, 0.5, 0]} color="#ff9e45" intensity={16 * lamp * (0.9 + 0.1 * Math.sin(t * 11))} distance={9} decay={1.5} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.002} />
          </group>
        ) : null}
        {fallen > 0 ? (
          <group position={[1.0, 0, 2.35]} rotation={[0, -0.35, 0]}>
            <RusdiFallen p={[0, 0, 0]} yaw={0} />
            <Bx p={[1.0, 0.04, 0.35]} s={[0.3, 0.08, 0.13]} c="#2a2a2a" />
            <mesh rotation={[-PI / 2, 0, 0]} position={[-0.7, 0.03, 0]}><ringGeometry args={[1.05, 1.12, 64]} /><meshBasicMaterial color={RED} transparent opacity={fallen * (0.65 + 0.35 * Math.sin(t * 5))} toneMapped={false} /></mesh>
          </group>
        ) : null}
        <Rings p={[0, 0.12, 0]} t={t} on={ring} />
        {children}
      </group>
    </group>
  );
};

// the whole pendopo diorama: slab, fence + padlocked gate, path, trees, street lamp, moon/sun light
const PendopoDiorama: React.FC<{ t: number; mode: PendopoMode; lamp?: number; ring?: number; ghost?: number; fallen?: number; lock?: number; gone?: number; street?: number; children?: React.ReactNode }> = ({ t, mode, lamp, ring, ghost, fallen, lock = 0, gone, street = 1, children }) => {
  const day = mode === "pagi";
  return (
    <>
      <hemisphereLight args={[day ? "#cfd8e4" : "#6a80c4", day ? "#4a4438" : "#1c1a24", day ? 1.5 : 1.6]} />
      <directionalLight position={[8, 6, 10]} color={day ? "#ffffff" : "#6f83c4"} intensity={day ? 0.4 : 0.9} />
      <directionalLight position={day ? [-10, 16, 8] : [-9, 14, 5]} color={day ? "#fff1dc" : "#a9bcff"} intensity={day ? 2.4 : 2.6} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} shadow-bias={-0.0006} shadow-radius={3} />
      <Slab w={16} d={16} top={day ? "#4f5a45" : "#1f2822"} side={day ? "#4a3a2a" : "#241b14"} />
      {/* stone path from the gate to the edge */}
      {Array.from({ length: 6 }).map((_, i) => <Bx key={i} p={[(random(`sp${i}`) - 0.5) * 0.3, 0.03, 4.9 + i * 0.55]} s={[0.9, 0.05, 0.42]} c={day ? "#9a948a" : "#3b3934"} cast={false} />)}
      <Pendopo t={t} mode={mode} lamp={lamp} ring={ring} ghost={ghost} fallen={fallen} gone={gone}>{children}</Pendopo>
      {/* low fence round the platform, a gate with a padlock in front */}
      <Fence from={[-4.6, 0, -4.6]} to={[4.6, 0, -4.6]} />
      <Fence from={[-4.6, 0, -4.6]} to={[-4.6, 0, 4.6]} />
      <Fence from={[4.6, 0, -4.6]} to={[4.6, 0, 4.6]} />
      <Fence from={[-4.6, 0, 4.6]} to={[-0.9, 0, 4.6]} />
      <Fence from={[0.9, 0, 4.6]} to={[4.6, 0, 4.6]} />
      {[-0.45, 0.45].map((x) => <Bx key={x} p={[x, 0.45, 4.6]} s={[0.86, 0.9, 0.06]} c="#5a4430" />)}
      <group position={[0, 0.55, 4.66]}>
        <Bx p={[0, 0, 0]} s={[0.16, 0.18, 0.06]} c="#8a7a50" />
        <mesh position={[0, 0.12, 0]}><torusGeometry args={[0.06, 0.015, 8, 16, PI]} /><T c="#9a9a9a" /></mesh>
        {lock > 0 ? <mesh position={[0, 0, 0.05]}><ringGeometry args={[0.3, 0.34, 48]} /><meshBasicMaterial color={RED} transparent opacity={lock} toneMapped={false} /></mesh> : null}
      </group>
      <Tree p={[-6.2, 0, -5.8]} s={1.5} />
      <Tree p={[6.0, 0, -6.2]} s={1.25} />
      <Tree p={[-6.3, 0, 5.6]} s={1.1} />
      <Palm p={[6.3, 0, -2.0]} s={1.1} />
      <Lamp p={[2.0, 0, 6.6]} i={day ? 0 : street} />
      {day ? null : <Stars />}
    </>
  );
};
const Stars: React.FC = () => (
  <>{Array.from({ length: 60 }).map((_, i) => <Glow key={i} p={[-30 + random(`sx${i}`) * 60, 18 + random(`sy${i}`) * 14, -30 + random(`sz${i}`) * 10]} s={[0.06, 0.06, 0.06]} c="#c9d4ff" o={0.4 + random(`so${i}`) * 0.5} />)}</>
);

// ---------------------------------------------------------------- people (Rocketbox avatars + real mocap, matte so they sit
// in the illustrated light; nobody is ever framed close in the dioramas)
const MATTE = { rough: 1 };
// Pak Rusdi, 61: a little stooped, hands loose at his sides, head bowed slightly forward
const stoop = (api: PoseApi) => {
  api.twist("Bip01_Spine1", 0, 0, -0.12);
  api.twist("Bip01_Neck", 0, 0, -0.18);
};
const Rusdi: React.FC<{ t: number; p: V3; yaw: number; clip?: "m_idle_neutral_01" | "m_idle_look_around_01" | "m_idle_nervous_03" }> = ({ t, p, yaw, clip = "m_idle_look_around_01" }) => (
  <Avatar role="rusdi" clip={clip} time={t * 0.8} position={p} rotation={[0, yaw, 0]} pose={stoop} look={MATTE} />
);
// fallen unconscious on his side between the instruments: body along x (head at −x), face −z, knees and arms loose
const FALLEN = (() => {
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)));
  return [e.x, e.y, e.z] as V3;
})();
const fallenPose = (api: PoseApi) => {
  api.aim("Bip01_Spine2", "Bip01_Neck", [-1, -0.05, -0.08]);
  api.aim("Bip01_Neck", "Bip01_Head", [-1, -0.15, -0.2]);
  for (const s of ["L", "R"]) {
    api.aim(`Bip01_${s}_Thigh`, `Bip01_${s}_Calf`, [0.8, s === "R" ? 0.05 : -0.02, -0.55]);
    api.aim(`Bip01_${s}_Calf`, `Bip01_${s}_Foot`, [0.85, 0, 0.45]);
  }
  api.aim("Bip01_L_UpperArm", "Bip01_L_Forearm", [-0.2, -0.15, -1]);
  api.aim("Bip01_L_Forearm", "Bip01_L_Hand", [-0.9, -0.1, -0.3]);
  api.aim("Bip01_R_UpperArm", "Bip01_R_Forearm", [0.25, -0.2, -0.95]);
  api.aim("Bip01_R_Forearm", "Bip01_R_Hand", [0.4, -0.3, -0.85]);
};
const RusdiFallen: React.FC<{ p: V3; yaw: number }> = ({ p, yaw }) => (
  <group position={p} rotation={[0, yaw, 0]}>
    <Avatar role="rusdi" clip="m_idle_neutral_01" time={1} loop={false} position={[0, 0.2, 0]} rotation={FALLEN} pose={fallenPose} look={MATTE} />
  </group>
);

// a village house: plaster walls, a pyramid tile roof, lit windows (warm light spills on the ground)
const House: React.FC<{ p: V3; rot?: number; lit?: number; s?: number; wall?: string }> = ({ p, rot = 0, lit = 1, s = 1, wall = "#5d554b" }) => (
  <group position={p} rotation={[0, rot, 0]} scale={s}>
    <Bx p={[0, 0.65, 0]} s={[1.8, 1.3, 1.4]} c={wall} />
    <Roof p={[0, 1.3, 0]} w={1.15} h={0.95} c="#3d2722" sx={1.28} />
    <Bx p={[0, 0.45, 0.71]} s={[0.36, 0.8, 0.02]} c="#2a1d14" />
    {[-0.55, 0.55].map((x) => <Glow key={x} p={[x, 0.75, 0.71]} s={[0.3, 0.3, 0.02]} c={lit > 0.05 ? "#ffc773" : "#1b1d22"} o={0.35 + 0.65 * lit} />)}
    {lit > 0.05 ? <pointLight position={[0, 0.8, 1.2]} color="#ff9e4a" intensity={2.2 * lit} distance={3.4} decay={1.6} /> : null}
  </group>
);

// ---------------------------------------------------------------- diorama scenes
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SceneArgs = { t: number; lt: number; d: number; P: BerkasProps; idx: number[]; k: number; par?: Record<string, any> };

const HookPendopo: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const second = P.lines[idx[1] ?? idx[0]]?.start ?? NEVER;
  const fall = after(t, second + 0.4, 1.0);
  const push = interpolate(lt, [0, d], [0, 1], ease);
  return (
    <>
      <IsoCam t={t} target={mixV([0, 1.9, 0.6], [0.4, 1.3, 0.7], fall)} zoom={lerp(92, 122, push)} el={0.36} />
      <PendopoDiorama t={t} mode="malam" lamp={0.8} ring={1 - fall * 0.7} fallen={fall} />
      {fall < 0.5 ? <Rusdi t={t} p={[0.25, 0, 5.4]} yaw={PI + 0.2} /> : null}
    </>
  );
};
const PagiDitemukan: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const lockAt = wordAt(P, idx, /gembok|tergembok/);
  const lock = after(t, lockAt, 0.5);
  const push = interpolate(lt, [0, d], [0, 1], ease);
  return (
    <>
      <IsoCam t={t} target={mixV([0.3, 1.4, 1.2], [0, 0.7, 3.6], lock)} zoom={lerp(100, 132, push)} el={0.42} />
      <PendopoDiorama t={t} mode="pagi" fallen={1} lock={lock} />
      <Avatar role="bayu" clip="m_idle_nervous_03" time={t} position={[-1.3, 0, 5.5]} rotation={[0, PI - 0.25, 0]} look={MATTE} />
      <Avatar role="sari" clip="f_idle_look_around_01" time={t + 2} position={[1.35, 0, 5.6]} rotation={[0, PI + 0.35, 0]} look={MATTE} />
    </>
  );
};
const PendopoKosong: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const whisper = P.lines.find((l, i) => idx.includes(i) && l.bisik)?.start ?? NEVER;
  const g = after(t, whisper - 0.2, 1.2);
  const flick = g > 0 ? (random(`gk${Math.floor(t * 14)}`) > 0.35 ? 1 : 0.2) : 0;
  const push = interpolate(lt, [0, d], [0, 1], ease);
  return (
    <>
      <IsoCam t={t} target={[0, 1.6, 0.4]} zoom={lerp(92, 135, push)} az={PI / 4 + 0.08} el={0.34} />
      <PendopoDiorama t={t} mode="kosong" ring={0.6 + 0.4 * g} ghost={g * flick} street={0.7} />
    </>
  );
};

const DesaMalam: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const hear = wordAt(P, idx, /mendengar|suara/);
  const wake = after(t, hear, 1.2);
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const houses: [V3, number, number][] = [[[-4.5, 0, 3.5], 0.2, 1], [[-1.8, 0, 4.4], -0.1, 0], [[2.2, 0, 3.8], 0.3, 1], [[-4.2, 0.7, 0.2], 0.1, 0],
    [[-0.6, 0.7, 0.8], -0.2, 1], [[3.6, 0.7, 0.4], 0.15, 0], [[-2.5, 1.4, -3.0], 0.05, 0], [[1.4, 1.4, -2.6], -0.25, 1]];
  return (
    <>
      <IsoCam t={t} target={mixV([0, 1.2, 0.5], [1.5, 2.0, -3.5], wake * 0.6)} zoom={lerp(72, 88, push)} />
      <hemisphereLight args={["#5d72b0", "#16141c", 1.2]} />
      <directionalLight position={[8, 6, 10]} color="#6f83c4" intensity={0.8} />
      <directionalLight position={[-9, 14, 4]} color="#a9bcff" intensity={2.4} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={14} shadow-camera-bottom={-14} shadow-bias={-0.0006} />
      {/* terraces climbing the slope, mountains behind */}
      <Slab w={14} d={16} top="#1e2a22" />
      <Bx p={[0, 0.35, -2.0]} s={[14, 0.7, 12]} c="#212d24" />
      <Bx p={[0, 1.05, -5.0]} s={[14, 0.7, 6]} c="#24301f" />
      <Bx p={[0, 1.75, -7.0]} s={[14, 0.7, 2]} c="#263324" />
      {[[-8, -16, 9], [2, -18, 12], [11, -15, 8]].map(([x, zz, h], i) => (
        <mesh key={i} position={[x, h / 2 - 1, zz]}><coneGeometry args={[h * 0.9, h, 5]} /><T c={["#151b2b", "#121828", "#171e2f"][i]} /></mesh>
      ))}
      {/* a winding path up to the pendopo */}
      {Array.from({ length: 14 }).map((_, i) => <Bx key={i} p={[Math.sin(i * 0.6) * 1.2 + 0.5, 0.03 + (i > 4 ? 0.7 : 0) + (i > 9 ? 0.7 : 0), 6 - i * 0.95]} s={[1.0, 0.05, 0.9]} c="#3a352d" cast={false} />)}
      {houses.map(([p, r, lit], i) => <House key={i} p={p} rot={r} lit={Math.max(lit, i % 3 === 1 ? wake : 0)} s={0.95} />)}
      {wake > 0.05 ? <Avatar role="bayu" clip="m_idle_look_around_01" time={t} position={[2.4, 0, 4.75]} rotation={[0, PI + 0.5, 0]} look={MATTE} /> : null}
      {wake > 0.05 ? <Avatar role="sari" clip="f_idle_nervous_03" time={t + 1} position={[-0.3, 0.7, 1.7]} rotation={[0, PI + 0.3, 0]} look={MATTE} /> : null}
      <Palm p={[4.8, 0, 5.4]} s={0.9} />
      <Palm p={[-6, 0.7, -1.8]} s={0.9} />
      <Tree p={[5.8, 0.7, -2.6]} s={1.0} />
      <Tree p={[-5.8, 0, 6.0]} s={0.9} />
      <Lamp p={[1.6, 0, 5.6]} i={0.8} />
      {/* the old pendopo at the end of the village, far up the slope */}
      <group position={[3.6, 2.1, -6.8]} scale={0.32}>
        <Pendopo t={t} mode="malam" lamp={0.3} ring={wake} />
      </group>
      <pointLight position={[3.6, 3.2, -6.8]} color="#ffd08a" intensity={2 * wake} distance={5} decay={1.4} />
      <Stars />
    </>
  );
};

// the reconstruction: the pendopo cut open (speaker + recorder under the stage, a cable to the shed), the shed with an
// old generator leaking smoke into the pendopo, numbered red evidence markers on each spoken step; then the real
// bronze lifted out to a pick-up by the road, a "TIRUAN" tag on the copies
const Marker: React.FC<{ p: V3; n: number; on: number }> = ({ p, n, on }) => {
  const tex = useCanvasTex(`mk${n}`, (g, W, H) => {
    g.fillStyle = RED; g.fillRect(0, 0, W, H);
    g.fillStyle = "#fff"; g.font = `700 ${H * 0.72}px "${OSWALD}"`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), W / 2, H * 0.55);
  }, 128, 128);
  if (on <= 0) return null;
  return (
    <group position={p} scale={on}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.22, s * 0.09]} rotation={[s * 0.38, 0, 0]} castShadow><planeGeometry args={[0.36, 0.46]} /><meshToonMaterial map={tex} gradientMap={grad()} side={THREE.DoubleSide} /></mesh>
      ))}
      <pointLight position={[0, 0.6, 0.4]} color="#ff4a3a" intensity={0.9} distance={1.6} decay={1.5} />
    </group>
  );
};
const Rekonstruksi: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const steps = idx.flatMap((i) => P.lines[i].langkah ?? []);
  const at = (n: number) => steps.find((s) => s.n === n)?.t ?? NEVER;
  const smoke = after(t, at(4), 2.0);
  const lift = after(t, at(6) - 0.2, 2.6);
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const focus: V3 = t >= at(5) ? [1.5, 1.2, 4.5] : t >= at(3) ? [3.2, 1.0, -3.6] : [-0.6, 0.6, 2.4];
  const camT = useMemo(() => ({ from: [0, 1.4, 0.5] as V3 }), []);
  const k = interpolate(lt, [0, 1.5], [0, 1], ease);
  const cable = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.9, 0.15, 2.4), new THREE.Vector3(1.5, 0.05, 1.0), new THREE.Vector3(4.2, 0.05, -1.5), new THREE.Vector3(5.2, 0.15, -3.2)]), 40, 0.035, 6), []);
  const smokePath = (u: number): V3 => [lerp(5.4, 0.6, u), 1.3 + Math.sin(u * PI) * 0.8, lerp(-3.4, -0.2, u)];
  const posOf: Record<string, V3> = { speaker: [-1.4, 0.05, 2.6], rekaman: [-0.4, 0.05, 2.9], genset: [4.2, 0.05, -2.2], asap: [2.4, 0.05, -1.2], tiruan: [-1.6, 1.2, 1.6], truk: [3.6, 0.05, 6.2] };
  return (
    <>
      <IsoCam t={t} target={mixV(camT.from, focus, k)} zoom={lerp(84, 104, push)} az={PI / 4 - 0.12} el={0.45} />
      <PendopoDiorama t={t} mode="potong" lamp={0.5} gone={lift}>
        {/* the copies left behind get a red tag */}
        {t >= at(5) ? <Glow p={[-1.25, 0.7, 0.2]} s={[0.42, 0.18, 0.02]} c={RED} /> : null}
      </PendopoDiorama>
      {/* under the stage: speaker + tape recorder */}
      <group position={[-1.4, 0.05, 2.4]}>
        <Bx p={[0, 0.35, 0]} s={[0.6, 0.7, 0.5]} c="#16161a" />
        {[0.15, -0.12].map((y, i) => <mesh key={i} position={[0, 0.35 + y, 0.26]}><circleGeometry args={[i ? 0.17 : 0.1, 24]} /><T c="#2c2c33" /></mesh>)}
      </group>
      <group position={[-0.4, 0.05, 2.8]}>
        <Bx p={[0, 0.12, 0]} s={[0.7, 0.24, 0.42]} c="#3b3a36" />
        {[-0.16, 0.16].map((x) => <mesh key={x} position={[x, 0.25, 0]} rotation={[-PI / 2, 0, 0]}><circleGeometry args={[0.1, 20]} /><T c="#cfc9b8" /></mesh>)}
      </group>
      <mesh geometry={cable} castShadow><T c="#111" /></mesh>
      {/* the shed (open front) with the generator and a jerrycan */}
      <group position={[5.0, 0, -3.0]}>
        <Bx p={[0, 0.9, -1.0]} s={[2.6, 1.8, 0.12]} c="#4a4238" />
        <Bx p={[-1.25, 0.9, 0]} s={[0.12, 1.8, 2.1]} c="#4a4238" />
        <Bx p={[0, 1.85, 0]} s={[2.8, 0.1, 2.3]} c="#3a2620" rot={[0.12, 0, 0]} />
        <Bx p={[0, 0.3, -0.2]} s={[1.0, 0.6, 0.62]} c="#7a6a3a" />
        <Bx p={[0, 0.66, -0.2]} s={[0.7, 0.14, 0.4]} c="#3c3a34" />
        <Cyl p={[0.4, 0.9, -0.3]} r={0.05} h={0.5} c="#2a2a2a" />
        <Bx p={[-0.8, 0.25, 0.4]} s={[0.36, 0.5, 0.22]} c="#a5291f" />
      </group>
      {Array.from({ length: 16 }).map((_, i) => {
        const u = ((t * 0.12 + i / 16) % 1);
        const p = smokePath(u);
        return smoke > 0 ? <mesh key={i} position={p} scale={0.25 + u * 0.6}><sphereGeometry args={[1, 10, 8]} /><meshBasicMaterial color="#9aa0a8" transparent opacity={smoke * 0.18 * Math.sin(u * PI)} depthWrite={false} /></mesh> : null;
      })}
      {/* the pick-up by the road; the gamelan goes up into it */}
      <group position={[3.2, 0, 7.0]} rotation={[0, -0.3, 0]}>
        <Bx p={[0, 0.45, 0]} s={[2.6, 0.45, 1.2]} c="#2c3238" />
        <Bx p={[-0.75, 0.9, 0]} s={[1.0, 0.5, 1.1]} c="#2c3238" />
        <Glow p={[-1.28, 0.9, 0]} s={[0.02, 0.32, 0.9]} c="#1a2a3a" />
        {[-0.85, 0.85].map((x) => [-0.6, 0.6].map((zz) => <Cyl key={`${x}${zz}`} p={[x, 0.22, zz]} r={0.22} h={0.16} c="#111" rot={[PI / 2, 0, 0]} />))}
        {lift > 0.3 ? <Bx p={[0.5, 0.8, 0]} s={[1.2, 0.25, 0.9]} c="#b08740" /> : null}
      </group>
      {t >= at(6) - 0.5 ? <Avatar role="pelaku" clip="m_idle_nervous_03" time={t} position={[1.7, 0, 6.6]} rotation={[0, 0.9, 0]} look={{ rough: 1, tint: "#8a8f9c" }} /> : null}
      {steps.map((s) => <Marker key={s.n} p={posOf[s.ikon] ?? [0, 0, 0]} n={s.n ?? 0} on={pop(t, s.t ?? NEVER)} />)}
    </>
  );
};

// ---------------------------------------------------------------- river dioramas (Berkas Kasus #02: the Kapuas, 1771)
// dark water with slow moonlight glints, dense jungle banks, drifting mist; wooden Malay boats with lanterns
const Water: React.FC<{ t: number; w: number; d: number; p?: V3; rot?: number }> = ({ t, w, d, p = [0, 0, 0], rot = 0 }) => (
  <group position={p} rotation={[0, rot, 0]}>
    <mesh rotation={[-PI / 2, 0, 0]} receiveShadow><planeGeometry args={[w, d]} /><meshStandardMaterial color="#0d1a2a" roughness={0.25} metalness={0.2} /></mesh>
    {Array.from({ length: 26 }).map((_, i) => {
      const x = (random(`wx${i}`) - 0.5) * w * 0.9, z = (((random(`wz${i}`) * d + t * 0.25) % d) - d / 2);
      return <mesh key={i} rotation={[-PI / 2, 0, 0]} position={[x, 0.01, z]}><planeGeometry args={[0.5 + random(`wl${i}`) * 1.2, 0.03]} /><meshBasicMaterial color="#9fb6e8" transparent opacity={0.18 + 0.12 * Math.sin(t * 2 + i)} toneMapped={false} /></mesh>;
    })}
  </group>
);
// a bank of jungle along x from x0 to x1 at depth z: mixed blob trees, palms, low bushes, a mud edge
const Jungle: React.FC<{ x0: number; x1: number; z: number; depth?: number; seed: string; dense?: number }> = ({ x0, x1, z, depth = 3, seed, dense = 1 }) => {
  const n = Math.round(Math.abs(x1 - x0) * 1.6 * dense);
  return (
    <group>
      <Bx p={[(x0 + x1) / 2, -0.1, z]} s={[Math.abs(x1 - x0), 0.5, depth]} c="#17211a" />
      <Bx p={[(x0 + x1) / 2, 0.02, z + (depth / 2 - 0.15) * Math.sign(-z || 1)]} s={[Math.abs(x1 - x0), 0.06, 0.4]} c="#2a241c" cast={false} />
      {Array.from({ length: n }).map((_, i) => {
        const x = lerp(x0, x1, random(`${seed}x${i}`)), zz = z + (random(`${seed}z${i}`) - 0.5) * depth * 0.8;
        const k = random(`${seed}k${i}`);
        return k < 0.28 ? <Palm key={i} p={[x, 0, zz]} s={0.7 + random(`${seed}s${i}`) * 0.5} /> : <Tree key={i} p={[x, 0, zz]} s={0.9 + random(`${seed}s${i}`) * 1.0} c={k > 0.7 ? "#16241b" : "#1c2d21"} />;
      })}
    </group>
  );
};
// soft mist: big radial-gradient sprites low over the water, drifting slowly
const Mist: React.FC<{ t: number; y?: number; w?: number; n?: number; o?: number }> = ({ t, y = 0.5, w = 20, n = 8, o = 0.1 }) => {
  const tex = useCanvasTex("mist", (g, W, H) => {
    const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }, 128, 128);
  return (
    <>{Array.from({ length: n }).map((_, i) => (
      <mesh key={i} rotation={[-PI / 2, 0, 0]} position={[((random(`mx${i}`) - 0.5) * w + t * 0.15 * (i % 2 ? 1 : -1)) % (w / 2), y + i * 0.05, (random(`mz${i}`) - 0.5) * w * 0.6]}>
        <planeGeometry args={[6 + random(`mr${i}`) * 5, 4 + random(`mr${i}`) * 3]} /><meshBasicMaterial map={tex} color="#c4cfe2" transparent opacity={o * 0.55} depthWrite={false} toneMapped={false} />
      </mesh>
    ))}</>
  );
};
const Moon: React.FC = () => (
  <group position={[-14, 16, -22]}>
    <mesh><circleGeometry args={[1.6, 40]} /><meshBasicMaterial color="#e9edf6" toneMapped={false} /></mesh>
    <mesh position={[0, 0, -0.1]}><circleGeometry args={[3.2, 40]} /><meshBasicMaterial color="#9fb3e6" transparent opacity={0.12} toneMapped={false} /></mesh>
  </group>
);
// a wooden Malay boat (perahu / lancang): a long hull, a palm-thatch cabin, a lantern on a pole; it rocks a little
const Boat: React.FC<{ p: V3; rot?: number; t: number; s?: number; lantern?: number; cabin?: boolean; children?: React.ReactNode }> = ({ p, rot = 0, t, s = 1, lantern = 1, cabin = true, children }) => {
  const hull = "#4a3222";
  return (
    <group position={p} rotation={[Math.sin(t * 1.1 + p[0]) * 0.02, rot, Math.sin(t * 0.9 + p[2]) * 0.03]} scale={s}>
      <Bx p={[0, 0.12, 0]} s={[0.9, 0.28, 3.6]} c={hull} />
      <mesh position={[0, 0.12, 1.95]} rotation={[PI / 2, 0, PI / 4]} castShadow><coneGeometry args={[0.64, 0.6, 4]} /><T c={hull} /></mesh>
      <mesh position={[0, 0.12, -1.95]} rotation={[-PI / 2, 0, PI / 4]} castShadow><coneGeometry args={[0.64, 0.6, 4]} /><T c={hull} /></mesh>
      <Bx p={[0, 0.27, 0]} s={[0.8, 0.03, 3.4]} c="#6a4a30" />
      {cabin ? (
        <group position={[0, 0.28, -0.5]}>
          {[-0.36, 0.36].map((x) => [-0.6, 0.6].map((zz) => <Bx key={`${x}${zz}`} p={[x, 0.3, zz]} s={[0.05, 0.6, 0.05]} c="#3a2a1c" />))}
          <mesh position={[0, 0.72, 0]} rotation={[0, 0, 0]} castShadow><cylinderGeometry args={[0.5, 0.5, 1.4, 12, 1, true, -PI / 2, PI]} /><T c="#6b5a3a" side={THREE.DoubleSide} /></mesh>
        </group>
      ) : null}
      <group position={[0.3, 0.28, 1.25]}>
        <Bx p={[0, 0.55, 0]} s={[0.04, 1.1, 0.04]} c="#2a1d14" />
        <Glow p={[0, 1.05, 0.08]} s={[0.12, 0.16, 0.12]} c="#ffcf7a" o={0.3 + 0.7 * lantern} />
        <pointLight position={[0, 1.0, 0.2]} color="#ff9e45" intensity={5 * lantern} distance={5} decay={1.6} />
      </group>
      {children}
    </group>
  );
};
// the river night: background, moon light, fog
const RiverNight: React.FC<{ children?: React.ReactNode; bright?: number }> = ({ children, bright = 1 }) => (
  <>
    <hemisphereLight args={["#6a80c4", "#141822", 1.4 * bright]} />
    <directionalLight position={[8, 6, 10]} color="#6f83c4" intensity={0.7} />
    <directionalLight position={[-12, 16, -8]} color="#b8c6ff" intensity={2.4 * bright} castShadow shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={16} shadow-camera-bottom={-16} shadow-bias={-0.0006} />
    <Moon />
    <Stars />
    {children}
  </>
);

const HookSungai: React.FC<SceneArgs> = ({ t, lt, d }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  return (
    <>
      <IsoCam t={t} target={[0, 0.8, 0]} zoom={lerp(58, 74, push)} az={PI / 4 + 0.25} el={0.5} />
      <RiverNight>
        <Water t={t} w={30} d={9} />
        <Jungle x0={-15} x1={15} z={-6.5} depth={4} seed="ja" />
        <Jungle x0={-15} x1={15} z={6.5} depth={4} seed="jb" dense={0.8} />
        <Mist t={t} y={0.3} w={26} n={10} o={0.12} />
      </RiverNight>
    </>
  );
};
// the 1771 convoy going upriver; the leader only as a black silhouette from behind on the lead boat
const SungaiMalam: React.FC<SceneArgs> = ({ t, lt, d }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const go = lt * 0.35;
  return (
    <>
      <IsoCam t={t} target={[0.6, 0.6, -2.2 - go]} zoom={lerp(80, 98, push)} az={PI / 4 + 0.35} el={0.48} />
      <RiverNight>
        <Water t={t} w={14} d={40} p={[0, 0, -6]} />
        <Jungle x0={-6.5} x1={-11} z={-6} depth={40} seed="jc" dense={0.12} />
        <Jungle x0={6.5} x1={11} z={-6} depth={40} seed="jd" dense={0.12} />
        <Boat p={[0.4, 0, -4.2 - go]} t={t}>
          <Avatar role="narator" clip="m_idle_neutral_01" time={t * 0.5} position={[0, 0.28, 0.6]} rotation={[0, PI, 0]} look={{ silhouette: true }} />
        </Boat>
        <Boat p={[-1.6, 0, 0.6 - go]} t={t + 1} lantern={0.8} />
        <Boat p={[1.9, 0, 3.8 - go]} t={t + 2} lantern={0.7} />
        <Boat p={[-0.6, 0, 7.4 - go]} t={t + 3} lantern={0.6} cabin={false} />
        <Mist t={t} y={0.4} w={22} n={8} o={0.1} />
      </RiverNight>
    </>
  );
};
// the jungle edge: between the trees a pale woman in white is glimpsed for a moment, then the trees are empty
const HutanMalam: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const at = wordAt(P, idx, /putih|perempuan/);
  const seen = t >= at && t < at + 1.4 && random(`hm${Math.floor(t * 12)}`) > 0.15;
  return (
    <>
      <IsoCam t={t} target={[0, 1.4, -2.2]} zoom={lerp(96, 122, push)} az={PI / 4 + 0.15} el={0.32} />
      <RiverNight bright={0.8}>
        <Water t={t} w={20} d={6} p={[0, 0, 3]} />
        <Jungle x0={-10} x1={10} z={-3} depth={6} seed="je" dense={1.3} />
        {seen ? <Ghost t={t} position={[0.6, 0, -0.5]} yaw={0.7} /> : null}
        <Mist t={t} y={0.25} w={16} n={12} o={0.16} />
      </RiverNight>
    </>
  );
};
// the cannon on the lead boat: flash, smoke, the ball's arc into the trees; the landing spot gets marker 1
const Meriam: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const fire = wordAt(P, idx, /meriam/) + 0.3;
  const land = wordAt(P, idx, /jatuh/);
  const k = c01((t - fire) / 1.6);
  const flash = t >= fire && t < fire + 0.18 ? 1 - (t - fire) / 0.18 : 0;
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const ball: V3 = [lerp(1.2, -2.5, k), 1.2 + Math.sin(k * PI) * 3.2 - k * 0.4, lerp(1.6, -5.0, k)];
  return (
    <>
      <IsoCam t={t} target={mixV([0.8, 0.8, 0.6], [-2.0, 0.5, -4.6], after(t, Math.min(land, fire + 2.2), 1.6))} zoom={lerp(84, 100, push)} az={PI / 4 + 0.3} el={0.45} />
      <RiverNight>
        <Water t={t} w={18} d={10} p={[0, 0, 1.5]} />
        <Jungle x0={-10} x1={10} z={-5.5} depth={5} seed="jf" dense={0.9} />
        <Boat p={[1.4, 0, 2.6]} rot={0.6} t={t}>
          {/* a bronze cannon on a wooden carriage at the bow, pointing to the forest */}
          <group position={[0, 0.32, 1.3]} rotation={[0.25, PI, 0]}>
            <Bx p={[0, 0.08, 0]} s={[0.36, 0.16, 0.6]} c="#4a3324" />
            <mesh position={[0, 0.22, 0.25]} rotation={[PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.07, 0.11, 0.9, 16]} /><meshStandardMaterial color="#9a7a3a" metalness={0.7} roughness={0.4} /></mesh>
            {flash > 0 ? <pointLight position={[0, 0.25, 0.8]} color="#ffb060" intensity={40 * flash} distance={8} decay={1.4} /> : null}
            {flash > 0 ? <mesh position={[0, 0.22, 0.78]} scale={0.25 + flash * 0.3}><sphereGeometry args={[1, 12, 10]} /><meshBasicMaterial color="#ffd28a" toneMapped={false} /></mesh> : null}
          </group>
          {Array.from({ length: 8 }).map((_, i) => {
            const u = c01((t - fire - i * 0.05) / 2.5);
            return u > 0 && u < 1 ? <mesh key={i} position={[-0.3 - u * 0.8 + i * 0.05, 0.7 + u * 1.2, 1.9 + u * 0.6]} scale={0.15 + u * 0.5}><sphereGeometry args={[1, 10, 8]} /><meshBasicMaterial color="#c9ccd2" transparent opacity={0.45 * (1 - u)} depthWrite={false} /></mesh> : null;
          })}
        </Boat>
        {k > 0 && k < 1 ? <mesh position={ball}><sphereGeometry args={[0.08, 10, 8]} /><meshBasicMaterial color="#222" /></mesh> : null}
        {k >= 1 && t < fire + 2.6 ? <mesh position={[-2.5, 0.6, -5]} scale={0.6 + (t - fire - 1.6)}><sphereGeometry args={[1, 10, 8]} /><meshBasicMaterial color="#9a9aa0" transparent opacity={0.3} depthWrite={false} /></mesh> : null}
        <Marker p={[-2.5, 0.0, -4.4]} n={1} on={pop(t, land)} />
        <Mist t={t} y={0.3} w={18} n={8} o={0.1} />
      </RiverNight>
    </>
  );
};
// a map-like model: three rivers meet (Kapuas Kecil, Kapuas, Landak), a small stilt settlement at the point, marker 2
const TigaSungai: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const at = wordAt(P, idx, /pertemuan|tiga/);
  const arm = (rot: number, len: number, w: number) => (
    <group rotation={[0, rot, 0]}><mesh rotation={[-PI / 2, 0, 0]} position={[0, 0.05, -len / 2]} receiveShadow><planeGeometry args={[w, len]} /><meshStandardMaterial color="#163a58" roughness={0.7} /></mesh></group>
  );
  return (
    <>
      <IsoCam t={t} target={[0, 0.4, 0.5]} zoom={lerp(56, 72, push)} el={0.7} />
      <RiverNight>
        <Slab w={20} d={20} top="#1c2a20" />
        {arm(PI * 0.0, 11, 2.6)}{arm(PI * 0.72, 11, 2.0)}{arm(-PI * 0.68, 11, 2.2)}
        <mesh rotation={[-PI / 2, 0, 0]} position={[0, 0.052, 0]} receiveShadow><circleGeometry args={[1.8, 32]} /><meshStandardMaterial color="#163a58" roughness={0.7} /></mesh>
        {[[-3.5, -4], [4, -3.5], [-5, 4], [5, 4.5], [0, 6], [-6.5, -1], [6.5, 0.5]].map(([x, zz], i) => <Tree key={i} p={[x, 0, zz]} s={1.3} />)}
        {[[2.3, 1.6, 0.4], [3.2, 2.6, -0.2], [1.6, 2.9, 0.2], [2.8, 0.6, 0.7]].map(([x, zz, r], i) => (
          <group key={i}>
            {[-0.5, 0.5].map((a) => [-0.4, 0.4].map((b) => <Cyl key={`${a}${b}`} p={[x + a * 0.8, 0.2, zz + b * 0.8]} r={0.04} h={0.4} c="#3a2a1c" />))}
            <House p={[x, 0.35, zz]} rot={r} lit={0.9} s={0.6} wall="#6a5a44" />
          </group>
        ))}
        <Marker p={[0.9, 0.05, 0.3]} n={2} on={pop(t, at)} />
        <Mist t={t} y={0.3} w={18} n={6} o={0.08} />
      </RiverNight>
    </>
  );
};
// the Istana Kadriyah (yellow wooden palace on stilts) and a simple wooden mosque by the river, buildings only;
// on the whisper a faint white figure far on the bank for a split second
const IstanaMalam: React.FC<SceneArgs> = ({ t, lt, d, P, idx }) => {
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const whisper = P.lines.find((l, i) => idx.includes(i) && l.bisik);
  const seen = whisper ? t >= whisper.end - 0.9 && t < whisper.end - 0.55 : false;
  const yellow = "#c9a43a", trim = "#2f5a3a", roof = "#2d2a2a";
  return (
    <>
      <IsoCam t={t} target={[0.6, 1.8, -1.6]} zoom={lerp(58, 74, push)} az={PI / 4 + 0.05} el={0.4} />
      <RiverNight bright={0.9}>
        <Water t={t} w={30} d={8} p={[0, -0.05, 4.5]} />
        <Slab w={30} d={12} top="#1f2b22" />
        {/* the palace on stilts */}
        <group position={[-2.4, 0, -2.2]}>
          {Array.from({ length: 6 }).map((_, i) => [-1.5, 1.5].map((zz) => <Cyl key={`${i}${zz}`} p={[-3 + i * 1.2, 0.5, zz]} r={0.09} h={1.0} c="#3a2a1c" />))}
          <Bx p={[0, 1.05, 0]} s={[7.2, 0.12, 3.6]} c="#5a3e28" />
          <Bx p={[0, 2.0, 0]} s={[6.6, 1.8, 3.0]} c={yellow} />
          {Array.from({ length: 7 }).map((_, i) => <Glow key={i} p={[-2.7 + i * 0.9, 2.0, 1.51]} s={[0.42, 0.7, 0.02]} c="#ffcf7a" o={0.85} />)}
          <Bx p={[0, 1.15, 1.95]} s={[7.0, 0.08, 0.6]} c={trim} />
          <Roof p={[0, 2.9, 0]} w={1.9} h={1.2} c={roof} sx={1.95} />
          <Roof p={[0, 3.55, 0]} w={0.95} h={1.0} c={roof} sx={2.3} />
          <Bx p={[0, 3.0, 1.62]} s={[6.9, 0.1, 0.1]} c={yellow} />
          <pointLight position={[0, 2.2, 3]} color="#ffb766" intensity={8} distance={9} decay={1.5} />
        </group>
        {/* the mosque: a square wooden hall with a three-tier roof */}
        <group position={[5.2, 0, -2.6]}>
          <Bx p={[0, 0.25, 0]} s={[3.8, 0.5, 3.8]} c="#5d5a54" />
          <Bx p={[0, 1.4, 0]} s={[3.4, 1.8, 3.4]} c="#e6e0d0" />
          {[-1, 0, 1].map((i) => <Glow key={i} p={[i * 1.0, 1.4, 1.71]} s={[0.4, 0.8, 0.02]} c="#ffd99a" o={0.75} />)}
          <Roof p={[0, 2.3, 0]} w={2.4} h={0.9} c="#2f3a32" />
          <Roof p={[0, 3.1, 0]} w={1.5} h={0.8} c="#2f3a32" />
          <Roof p={[0, 3.8, 0]} w={0.8} h={0.9} c="#2f3a32" />
          <pointLight position={[0, 1.6, 2.6]} color="#ffd08a" intensity={4} distance={6} decay={1.5} />
        </group>
        <Lamp p={[1.6, 0, 2.2]} i={0.8} />
        <Palm p={[-7.6, 0, 1.5]} s={1.0} />
        <Palm p={[9.2, 0, 0.5]} s={0.9} />
        <Jungle x0={-15} x1={15} z={10.5} depth={3} seed="jg" dense={0.6} />
        {seen ? <Ghost t={t} position={[-9.5, 0, 3.2]} yaw={0.7} /> : null}
        <Mist t={t} y={0.3} w={24} n={8} o={0.1} />
      </RiverNight>
    </>
  );
};

// ---------------------------------------------------------------- the scene library (Berkas Kasus otomatis)
// Every scene: an isometric diorama with real shadows and practical lights. Shared parameters on the panel's lines
// ("param"): waktu malam|senja|pagi, kabut 0..1, lampu 0..1 (practical lights), sekilas "<word>" (the ghost glimpsed at
// the scene's spot on that word), penanda [{n, kata}] (red numbered markers at the scene's marker spots), sosok
// "siluet"|"warga"|"saksi" (a figure at the scene's figure spot), label (a small place tag on screen).
type Waktu = "malam" | "senja" | "pagi";
const SKY: Record<Waktu, { hemi: [string, string, number]; key: [string, number]; bg: string; expo: number }> = {
  malam: { hemi: ["#6a80c4", "#141822", 1.4], key: ["#b8c6ff", 2.4], bg: "radial-gradient(circle at 50% 38%, #1d2540 0%, #0c0f1a 55%, #050608 100%)", expo: 1.7 },
  senja: { hemi: ["#d9a0a8", "#2a1c22", 1.3], key: ["#ffb27a", 2.6], bg: "radial-gradient(circle at 50% 30%, #c86a5a 0%, #4a2a40 50%, #120a12 100%)", expo: 1.35 },
  pagi: { hemi: ["#cfd8e4", "#4a4438", 1.5], key: ["#fff1dc", 2.4], bg: "radial-gradient(circle at 50% 40%, #a9b4bf, #5d6873 80%)", expo: 1.1 },
};
export const sceneBg = (id: string, par: Record<string, unknown>) =>
  SKY[(par.waktu as Waktu) ?? (id === "pagi_ditemukan" ? "pagi" : "malam")]?.bg ?? SKY.malam.bg;
export const sceneExpo = (id: string, par: Record<string, unknown>) =>
  SKY[(par.waktu as Waktu) ?? (id === "pagi_ditemukan" ? "pagi" : "malam")]?.expo ?? 1.7;
const Stage: React.FC<{ t: number; lt: number; d: number; par: Record<string, unknown>; target: V3; zoom: [number, number]; az?: number; el?: number; children: React.ReactNode }> = ({ t, lt, d, par, target, zoom, az, el, children }) => {
  const w = SKY[(par.waktu as Waktu) ?? "malam"] ?? SKY.malam;
  const push = interpolate(lt, [0, d], [0, 1], ease);
  const kabut = Number(par.kabut ?? 0.4);
  return (
    <>
      <IsoCam t={t} target={target} zoom={lerp(zoom[0], zoom[1], push)} az={az} el={el} />
      <hemisphereLight args={[w.hemi[0], w.hemi[1], w.hemi[2]]} />
      <directionalLight position={[8, 6, 10]} color={w.hemi[0]} intensity={0.6} />
      <directionalLight position={(par.waktu === "senja" ? [-14, 6, -6] : [-11, 16, -6]) as V3} color={w.key[0]} intensity={w.key[1]} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-16} shadow-camera-right={16} shadow-camera-top={16} shadow-camera-bottom={-16} shadow-bias={-0.0006} />
      {(par.waktu ?? "malam") === "malam" ? <><Moon /><Stars /></> : null}
      {children}
      {kabut > 0 ? <Mist t={t} y={0.3} w={22} n={Math.round(4 + kabut * 8)} o={0.08 + kabut * 0.12} /> : null}
    </>
  );
};
const lamp = (par: Record<string, unknown>) => Number(par.lampu ?? ((par.waktu ?? "malam") === "malam" ? 1 : 0.2));
const Grave: React.FC<{ p: V3; rot?: number }> = ({ p, rot = 0 }) => (
  <group position={p} rotation={[0, rot, 0]}>
    <Bx p={[0, 0.12, 0]} s={[0.7, 0.24, 1.6]} c="#3a3a34" />
    <Bx p={[0, 0.26, 0]} s={[0.6, 0.06, 1.5]} c="#4b4538" />
    {[-0.62, 0.62].map((z) => <Bx key={z} p={[0, 0.5, z]} s={[0.28, 0.6, 0.1]} c="#cfc8b8" />)}
  </group>
);
const Kamboja: React.FC<{ p: V3; s?: number }> = ({ p, s = 1 }) => (
  <group position={p} scale={s}>
    <Cyl p={[0, 0.8, 0]} r={0.12} r2={0.08} h={1.6} c="#5a4a3a" />
    {[[0.4, 1.7, 0], [-0.35, 1.8, 0.2], [0, 2.0, -0.3]].map(([x, y, z], i) => (
      <group key={i} position={[x, y, z]}>
        <mesh castShadow><icosahedronGeometry args={[0.45, 0]} /><T c="#22352a" /></mesh>
        {Array.from({ length: 5 }).map((_, j) => <Glow key={j} p={[Math.sin(j * 2.1) * 0.35, 0.25 + (j % 2) * 0.1, Math.cos(j * 2.1) * 0.35]} s={[0.07, 0.05, 0.07]} c="#efe8d8" o={0.85} />)}
      </group>
    ))}
  </group>
);
const Makam: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 0.8, 0.3]} zoom={[86, 106]} el={0.5}>
    <Slab w={16} d={16} top="#1f2a20" />
    {Array.from({ length: 12 }).map((_, i) => <Grave key={i} p={[-3.6 + (i % 4) * 2.4, 0, -3.2 + Math.floor(i / 4) * 2.8]} rot={(random(`gr${i}`) - 0.5) * 0.2} />)}
    <Kamboja p={[-5.2, 0, 3.6]} s={1.2} /><Kamboja p={[5.0, 0, -4.4]} s={1.1} /><Kamboja p={[4.6, 0, 3.8]} s={0.9} />
    <Fence from={[-6.8, 0, -6.8]} to={[6.8, 0, -6.8]} c="#3d3a30" /><Fence from={[-6.8, 0, -6.8]} to={[-6.8, 0, 6.8]} c="#3d3a30" />
    <Lamp p={[2.2, 0, 5.6]} i={lamp(par)} />
    <Tree p={[-6.4, 0, -5.6]} s={1.4} />
  </Stage>
);
const SumurTua: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 0.9, 0]} zoom={[120, 150]} el={0.48}>
    <Slab w={14} d={14} top="#25301f" />
    <group>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow><cylinderGeometry args={[0.9, 0.95, 0.9, 20, 1, true]} /><T c="#6a665c" side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 0.9, 0]} rotation={[-PI / 2, 0, 0]}><ringGeometry args={[0.78, 0.95, 24]} /><T c="#7a766a" /></mesh>
      <mesh position={[0, 0.5, 0]} rotation={[-PI / 2, 0, 0]}><circleGeometry args={[0.8, 24]} /><meshBasicMaterial color="#020203" /></mesh>
      {[-0.95, 0.95].map((x) => <Bx key={x} p={[x, 1.3, 0]} s={[0.12, 1.6, 0.12]} c="#4a3626" />)}
      <Bx p={[0, 2.05, 0]} s={[2.1, 0.12, 0.12]} c="#4a3626" />
      <Bx p={[0, 2.35, 0]} s={[2.4, 0.06, 1.3]} c="#3a2a22" rot={[0, 0, 0]} />
      <Cyl p={[0.2, 1.55, 0]} r={0.015} h={0.9} c="#8a7a5a" />
      <Cyl p={[0.2, 1.05, 0]} r={0.16} r2={0.12} h={0.26} c="#5a4a3a" />
    </group>
    {[[-3.5, -2.5], [3.2, -3.0], [-4.0, 3.0]].map(([x, z], i) => <Palm key={i} p={[x, 0, z]} s={0.9} />)}
    <House p={[3.6, 0, 2.8]} rot={-0.6} lit={lamp(par)} s={1.1} />
    <Lamp p={[-1.8, 0, 3.2]} i={lamp(par) * 0.7} />
  </Stage>
);
const RumahAdat: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 1.6, 0]} zoom={[86, 108]} el={0.45}>
    <Slab w={16} d={16} top="#222c20" />
    <group>
      {Array.from({ length: 5 }).map((_, i) => [-1.4, 1.4].map((z) => <Cyl key={`${i}${z}`} p={[-2.4 + i * 1.2, 0.6, z]} r={0.1} h={1.2} c="#3a2a1c" />))}
      <Bx p={[0, 1.25, 0]} s={[5.6, 0.12, 3.4]} c="#5a3e28" />
      <Bx p={[0, 2.05, -0.2]} s={[5.2, 1.5, 2.6]} c="#6d4e34" />
      {[-1.8, -0.6, 0.6, 1.8].map((x) => <Glow key={x} p={[x, 2.1, 1.11]} s={[0.5, 0.6, 0.02]} c={lamp(par) > 0.1 ? "#ffc773" : "#1b1d22"} o={0.4 + 0.6 * lamp(par)} />)}
      <Roof p={[0, 2.8, -0.2]} w={1.7} h={1.6} c="#2e2520" sx={2.0} />
      {[-1, 1].map((sx) => <Bx key={sx} p={[sx * 0.5, 0.65, 2.0]} s={[0.9, 0.08, 0.3]} c="#4a3324" rot={[-0.6, 0, 0]} />)}
      <pointLight position={[0, 2.1, 2.3]} color="#ff9e4a" intensity={4 * lamp(par)} distance={6} decay={1.5} />
    </group>
    <Tree p={[-5.5, 0, -4]} s={1.5} /><Palm p={[5.2, 0, -3.4]} s={1.1} /><Tree p={[5.6, 0, 4.2]} s={1.1} />
    <Lamp p={[-2.2, 0, 4.6]} i={lamp(par) * 0.8} />
  </Stage>
);
const Jembatan: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 0.9, 0]} zoom={[78, 98]} el={0.48}>
    <Water t={t} w={6} d={30} />
    <Jungle x0={-3.2} x1={-12} z={0} depth={30} seed="jb1" dense={0.15} />
    <Jungle x0={3.2} x1={12} z={0} depth={30} seed="jb2" dense={0.15} />
    <group position={[0, 0, 0]}>
      {Array.from({ length: 22 }).map((_, i) => <Bx key={i} p={[-4.2 + i * 0.4, 0.9, 0]} s={[0.36, 0.06, 1.4]} c={i % 3 ? "#5a4430" : "#4a3626"} />)}
      {[-0.72, 0.72].map((z) => <Bx key={z} p={[0, 1.4, z]} s={[8.8, 0.06, 0.06]} c="#3a2a1c" />)}
      {Array.from({ length: 6 }).map((_, i) => [-0.72, 0.72].map((z) => <Bx key={`${i}${z}`} p={[-4 + i * 1.6, 1.1, z]} s={[0.08, 0.6, 0.08]} c="#3a2a1c" />))}
      {[-2.2, 2.2].map((x) => <Cyl key={x} p={[x, 0.3, 0]} r={0.15} h={1.3} c="#2e2218" />)}
    </group>
    <Lamp p={[3.8, 0, -1.2]} i={lamp(par)} />
  </Stage>
);
// a village road at night under a huge banyan: a thick trunk, buttress roots, aerial roots, a dark canopy
const Banyan: React.FC<{ p: V3; t: number }> = ({ p, t }) => (
  <group position={p}>
    <Cyl p={[0, 2.2, 0]} r={1.0} r2={0.7} h={4.4} c="#3a3128" seg={12} />
    {[0, 1.3, 2.5, 3.8, 5.0].map((a, i) => <mesh key={i} position={[Math.sin(a) * 0.9, 0.35, Math.cos(a) * 0.9]} rotation={[Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6]} castShadow><cylinderGeometry args={[0.12, 0.32, 1.2, 8]} /><T c="#3a3128" /></mesh>)}
    {[[0, 6.2, 0, 3.4], [-2.6, 5.6, 0.8, 2.6], [2.4, 5.7, -0.6, 2.7], [0.6, 5.8, 2.2, 2.4], [-0.8, 5.9, -2.3, 2.5], [1.5, 6.9, 0.7, 2.1]].map(([x, y, z, r], i) => (
      <mesh key={i} position={[x, y, z]} scale={[1, 0.62, 1]} castShadow><icosahedronGeometry args={[r, 1]} /><T c="#16231a" /></mesh>
    ))}
    {Array.from({ length: 40 }).map((_, i) => {
      const x = (random(`bx${i}`) - 0.5) * 5.5, z = (random(`bz${i}`) - 0.5) * 4.5, l = 1.8 + random(`bl${i}`) * 3;
      return <mesh key={i} position={[x, 5.2 - l / 2, z]} rotation={[0, 0, Math.sin(t * 0.3 + i) * 0.02]}><cylinderGeometry args={[0.01, 0.025, l, 5]} /><T c="#2a241d" /></mesh>;
    })}
  </group>
);
const JalanBeringin: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 1.6, 0]} zoom={[70, 88]} el={0.42}>
    <Slab w={18} d={18} top="#1d281e" />
    <Bx p={[2.2, 0.02, 0]} s={[2.4, 0.06, 18]} c="#3a342a" cast={false} />
    <Banyan p={[-2.4, 0, -1.0]} t={t} />
    {Array.from({ length: 30 }).map((_, i) => <Bx key={i} p={[4.0, 0.7, -8 + i * 0.55]} s={[0.05, 1.4, 0.05]} c="#3f3a26" />)}
    <Lamp p={[3.6, 0, 3.4]} i={lamp(par) * 0.7} />
    <House p={[6.8, 0, -4.5]} rot={-PI / 2} lit={lamp(par)} />
  </Stage>
);
// a long old school building (classrooms with windows), a flagpole, a yard
const SekolahTua: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 1.2, 0]} zoom={[70, 88]} el={0.45}>
    <Slab w={18} d={16} top="#2a2c24" />
    <group position={[0, 0, -2.5]}>
      <Bx p={[0, 0.2, 0]} s={[12.4, 0.4, 3.6]} c="#5d5a54" />
      <Bx p={[0, 1.5, -0.4]} s={[12, 2.2, 2.6]} c="#d8cfa9" />
      <Bx p={[0, 0.85, -0.4]} s={[12.04, 0.9, 2.64]} c="#3e6a55" />
      {Array.from({ length: 6 }).map((_, i) => (
        <group key={i} position={[-5 + i * 2, 0, 0.92]}>
          <Bx p={[-0.45, 1.05, 0]} s={[0.6, 1.5, 0.05]} c="#5a3e28" />
          <Glow p={[0.4, 1.6, 0]} s={[0.8, 0.7, 0.02]} c={i === 3 && lamp(par) > 0.1 ? "#d9e6ff" : "#141a26"} o={0.9} />
        </group>
      ))}
      <Bx p={[0, 2.7, 0.4]} s={[12.6, 0.12, 3.6]} c="#3a2a22" />
      <Roof p={[0, 2.7, -0.4]} w={1.6} h={1.7} c="#5a2a22" sx={3.9} />
      {Array.from({ length: 7 }).map((_, i) => <Bx key={i} p={[-6 + i * 2, 1.4, 1.9]} s={[0.15, 2.6, 0.15]} c="#e6e0d0" />)}
      {lamp(par) > 0.1 ? <pointLight position={[1.4, 1.6, 2.0]} color="#cfe0ff" intensity={4 * lamp(par)} distance={6} decay={1.5} /> : null}
    </group>
    <Cyl p={[-4, 2.2, 3.5]} r={0.04} h={4.4} c="#bbb" />
    <Bx p={[-3.55, 4.1, 3.5]} s={[0.8, 0.5, 0.02]} c="#b4232a" /><Bx p={[-3.55, 3.85, 3.5]} s={[0.8, 0.0, 0.02]} c="#eee" />
    <Tree p={[6.2, 0, 3.5]} s={1.4} /><Tree p={[-7, 0, 4.2]} s={1.2} />
    <Lamp p={[2.5, 0, 4.4]} i={lamp(par) * 0.8} />
  </Stage>
);
// an old colonial hospital ward: long white building with a red roof and an arcade, a lamp-lit entrance
const RumahSakit: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 1.3, 0]} zoom={[70, 88]} el={0.45}>
    <Slab w={18} d={16} top="#263026" />
    <group position={[0, 0, -2.2]}>
      <Bx p={[0, 0.15, 0]} s={[12.6, 0.3, 4.4]} c="#6a665e" />
      <Bx p={[0, 1.6, -0.6]} s={[12, 2.6, 3]} c="#e4e2da" />
      {Array.from({ length: 9 }).map((_, i) => <Bx key={i} p={[-5.6 + i * 1.4, 1.3, 1.55]} s={[0.22, 2.3, 0.22]} c="#eeece4" />)}
      <Bx p={[0, 2.55, 1.55]} s={[12.2, 0.3, 0.3]} c="#eeece4" />
      {Array.from({ length: 8 }).map((_, i) => <Glow key={i} p={[-4.9 + i * 1.4, 1.6, 0.92]} s={[0.55, 1.0, 0.02]} c={(i === 2 || i === 6) && lamp(par) > 0.1 ? "#e8f0d8" : "#18201c"} o={0.9} />)}
      <Roof p={[0, 2.9, -0.2]} w={1.9} h={1.9} c="#7a2a22" sx={3.4} />
      <Glow p={[0, 1.9, 1.75]} s={[1.2, 0.3, 0.04]} c="#c4161c" o={0.35 + 0.4 * lamp(par)} />
      <pointLight position={[0, 1.8, 2.8]} color="#e8f0d8" intensity={5 * lamp(par)} distance={7} decay={1.5} />
    </group>
    <Tree p={[-7.2, 0, 3.2]} s={1.3} /><Palm p={[7, 0, 3.4]} s={1.0} />
    <Lamp p={[3.2, 0, 4.4]} i={lamp(par) * 0.8} />
  </Stage>
);
// a beach at night: the sea with breaking foam lines, wet sand, beached fishing boats, palms
const PantaiMalam: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 0.6, 0]} zoom={[70, 86]} el={0.45}>
    <Water t={t} w={40} d={14} p={[0, -0.05, -6]} />
    {Array.from({ length: 4 }).map((_, i) => {
      const k = ((t * 0.12 + i / 4) % 1);
      return <mesh key={i} rotation={[-PI / 2, 0, 0]} position={[0, 0.02, -1 - k * 5]}><planeGeometry args={[30, 0.08 + 0.1 * (1 - k)]} /><meshBasicMaterial color="#e9f0ff" transparent opacity={0.35 * (1 - k)} toneMapped={false} /></mesh>;
    })}
    <Bx p={[0, -0.1, 5]} s={[40, 0.3, 12]} c="#7a6a50" />
    <Bx p={[0, -0.04, 0.4]} s={[40, 0.1, 1.6]} c="#4e4434" cast={false} />
    <Boat p={[-2.4, 0.08, 3.2]} rot={1.2} t={0} lantern={lamp(par) * 0.6} cabin={false} />
    <Boat p={[1.8, 0.08, 4.2]} rot={1.5} t={0} lantern={0} cabin={false} />
    {[[-7, 6], [-4.5, 8], [5, 6.5], [7.5, 8.2]].map(([x, z], i) => <Palm key={i} p={[x, 0, z]} s={1.2} />)}
  </Stage>
);
// a mountain slope with a forest path climbing into the mist
const GunungHutan: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={{ kabut: 0.8, ...par }} target={[0, 2.4, -2.5]} zoom={[50, 62]} el={0.5}>
    <Slab w={18} d={18} top="#1d2a1f" />
    {[0, 1, 2, 3].map((i) => <Bx key={i} p={[0, 0.35 + i * 0.7, -2 - i * 2.4]} s={[18, 0.7 + i * 1.4, 3]} c={["#1f2c21", "#213024", "#233325", "#253627"][i]} />)}
    <mesh position={[3, 6, -14]}><coneGeometry args={[9, 12, 6]} /><T c="#151b2b" /></mesh>
    {Array.from({ length: 14 }).map((_, i) => <Bx key={i} p={[Math.sin(i * 0.7) * 1.3, 0.05 + Math.floor(i / 3.5) * 0.7, 6 - i * 0.95]} s={[0.9, 0.06, 0.9]} c="#3a352d" cast={false} />)}
    {Array.from({ length: 22 }).map((_, i) => {
      const x = (random(`gh${i}`) - 0.5) * 16, z = 6 - random(`gz${i}`) * 14, y = Math.max(0, Math.min(2.4, (2 - z) * 0.3));
      return Math.abs(x - Math.sin(i) * 1.3) < 1.4 ? null : <Tree key={i} p={[x, y, z]} s={1.0 + random(`gs${i}`) * 0.6} />;
    })}
  </Stage>
);
// a night market: stalls with striped awnings, strings of bulbs, a few people
const PasarMalam: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => {
  const cols = ["#b4232a", "#2f5d8a", "#c9a43a", "#2a8a5a"];
  return (
    <Stage t={t} lt={lt} d={d} par={par} target={[0, 1.2, 0]} zoom={[78, 96]} el={0.45}>
      <Slab w={16} d={16} top="#2c2a26" />
      {Array.from({ length: 6 }).map((_, i) => {
        const x = -4.5 + (i % 3) * 4.5, z = i < 3 ? -2.4 : 2.4;
        return (
          <group key={i} position={[x, 0, z]} rotation={[0, i < 3 ? 0 : PI, 0]}>
            <Bx p={[0, 0.45, 0]} s={[2.4, 0.9, 1.0]} c="#5a4430" />
            {[-1.1, 1.1].map((xx) => <Bx key={xx} p={[xx, 1.1, -0.4]} s={[0.06, 2.2, 0.06]} c="#2a2a2a" />)}
            <Bx p={[0, 2.15, 0.1]} s={[2.6, 0.05, 1.6]} c={cols[i % 4]} rot={[0.25, 0, 0]} />
            <Glow p={[0, 1.8, 0.3]} s={[0.12, 0.12, 0.12]} c="#ffd28a" />
            <pointLight position={[0, 1.6, 0.6]} color="#ffb766" intensity={4 * lamp(par)} distance={4.5} decay={1.6} />
          </group>
        );
      })}
      {Array.from({ length: 24 }).map((_, i) => <Glow key={i} p={[-6 + i * 0.52, 2.7 + Math.sin(i * 0.52) * 0.25, 0]} s={[0.08, 0.08, 0.08]} c={["#ffd28a", "#ff8a7a", "#9fd0ff"][i % 3]} o={lamp(par) > 0.1 ? 1 : 0.3} />)}
      <Avatar role="bayu" clip="m_idle_look_around_01" time={t} position={[-1.2, 0, 0.6]} rotation={[0, 0.6, 0]} look={MATTE} />
      <Avatar role="sari" clip="f_idle_look_around_01" time={t + 2} position={[1.6, 0, -0.4]} rotation={[0, -2.4, 0]} look={MATTE} />
    </Stage>
  );
};
// an old railway halt: rails and sleepers, a small station with a clock, a lamp post, an old carriage
const StasiunTua: React.FC<SceneArgs> = ({ t, lt, d, par = {} }) => (
  <Stage t={t} lt={lt} d={d} par={par} target={[0, 1.1, 0]} zoom={[70, 88]} el={0.45}>
    <Slab w={18} d={16} top="#262a24" />
    <Bx p={[0, 0.05, 2.6]} s={[18, 0.1, 2.4]} c="#3a3630" />
    {Array.from({ length: 30 }).map((_, i) => <Bx key={i} p={[-8.7 + i * 0.6, 0.13, 2.6]} s={[0.18, 0.06, 2.0]} c="#3a2a1c" />)}
    {[2.0, 3.2].map((z) => <Bx key={z} p={[0, 0.2, z]} s={[18, 0.06, 0.07]} c="#8a8a8a" />)}
    <Bx p={[0, 0.3, -0.2]} s={[10, 0.6, 2.6]} c="#6a665e" />
    <group position={[0, 0.6, -1.4]}>
      <Bx p={[0, 1.1, 0]} s={[5, 2.2, 2.2]} c="#cfc6a8" />
      {[-1.6, 0, 1.6].map((x) => <Glow key={x} p={[x, 1.1, 1.11]} s={[0.7, 1.0, 0.02]} c={x === 0 && lamp(par) > 0.1 ? "#ffd28a" : "#1b1d22"} o={0.9} />)}
      <Roof p={[0, 2.2, 0.4]} w={1.6} h={0.9} c="#3a2a22" sx={2.4} />
      <Clock3 p={[0, 2.0, 1.12]} />
    </group>
    <group position={[-5.6, 0.2, 2.6]}>
      <Bx p={[0, 0.9, 0]} s={[4.2, 1.6, 1.6]} c="#4a3a2a" />
      <Bx p={[0, 1.75, 0]} s={[4.3, 0.12, 1.7]} c="#2a2220" />
      {[-1.4, -0.5, 0.4, 1.3].map((x) => <Glow key={x} p={[x, 1.1, 0.81]} s={[0.5, 0.4, 0.02]} c="#0f1218" o={0.9} />)}
    </group>
    <Lamp p={[3.6, 0.6, 0.6]} i={lamp(par)} />
  </Stage>
);
const Clock3: React.FC<{ p: V3 }> = ({ p }) => (
  <group position={p}>
    <mesh><circleGeometry args={[0.28, 24]} /><meshBasicMaterial color="#ece4cc" toneMapped={false} /></mesh>
    <Bx p={[0, 0.07, 0.01]} s={[0.03, 0.16, 0.01]} c="#111" /><Bx p={[0.06, 0, 0.01]} s={[0.13, 0.03, 0.01]} c="#111" rot={[0, 0, 0.3]} />
  </group>
);

// generic extras on any diorama: the ghost glimpse, numbered markers, a figure (from the panel's param)
const SPOTS: Record<string, { ghost: [number, number, number, number]; markers: V3[]; figure: [number, number, number, number] }> = {
  makam: { ghost: [1.2, 0, -0.4, 0.7], markers: [[-1.2, 0, 1.2], [2.4, 0, -1.8], [-3.6, 0, -3.2]], figure: [2.6, 0, 4.4, PI + 0.6] },
  sumur_tua: { ghost: [0, 0.1, -1.6, 0.5], markers: [[1.2, 0, 0.6], [-1.6, 0, 1.0], [2.8, 0, 2.0]], figure: [-1.4, 0, 2.6, PI + 0.4] },
  rumah_adat: { ghost: [-2.6, 1.3, 1.2, 0.6], markers: [[1.0, 0, 3.0], [-2.0, 0, 3.4], [3.2, 0, 1.4]], figure: [0.6, 0, 4.2, PI] },
  jembatan: { ghost: [0.6, 0.93, 0, 1.4], markers: [[-2.4, 0.95, 0.4], [2.4, 0.95, -0.4], [4.4, 0, 1.2]], figure: [-3.6, 0.93, 0.1, PI / 2] },
  jalan_beringin: { ghost: [-1.2, 0, 1.4, 0.7], markers: [[2.2, 0.05, 1.6], [0, 0, 2.6], [2.2, 0.05, -2.4]], figure: [2.2, 0.05, 4.6, PI] },
  sekolah_tua: { ghost: [1.4, 0.4, -0.9, 0.2], markers: [[0, 0, 2.6], [-3, 0, 2.2], [3, 0, 2.4]], figure: [0.8, 0, 4.2, PI] },
  rumah_sakit: { ghost: [2.2, 0.3, -0.7, 0.3], markers: [[0, 0, 2.4], [-3.4, 0, 2.2], [3.4, 0, 2.0]], figure: [0.4, 0, 4.0, PI] },
  pantai_malam: { ghost: [0.4, 0, 1.0, 0.6], markers: [[-2.4, 0.1, 4.6], [1.8, 0.1, 2.4], [3.8, 0.1, 5.2]], figure: [-0.6, 0.05, 5.6, PI] },
  gunung_hutan: { ghost: [0.6, 1.4, -4.4, 0.4], markers: [[0.4, 0.05, 3.0], [-0.8, 0.7, -1.0], [1.0, 1.4, -5.0]], figure: [0.6, 0.05, 4.8, PI] },
  pasar_malam: { ghost: [5.2, 0, 4.6, 1.0], markers: [[0, 0, 0.2], [-4.5, 0, 0.8], [4.5, 0, -0.8]], figure: [0.2, 0, 3.6, PI] },
  stasiun_tua: { ghost: [6.4, 0.2, 2.6, -0.4], markers: [[0, 0.6, 0.6], [-3, 0.2, 3.6], [3, 0.2, 3.6]], figure: [-1.6, 0.6, 0.6, PI / 2] },
  hook_pendopo: { ghost: [-3.4, 0, 3.4, 0.8], markers: [[0.5, 0.75, 1.5], [-1.5, 0.75, 1.0], [0, 0, 5.2]], figure: [0.25, 0, 5.4, PI + 0.2] },
  desa_malam: { ghost: [3.0, 1.4, -4.6, 0.6], markers: [[0.5, 0.05, 4.8], [-0.6, 0.75, 1.0], [2.2, 0.05, 3.8]], figure: [2.4, 0, 4.75, PI + 0.5] },
  hook_sungai: { ghost: [-3, 0, -4.6, 0.6], markers: [[0, 0.05, 0], [3, 0.05, 2], [-3, 0.05, -2]], figure: [2, 0, 4.6, PI] },
  hutan_malam: { ghost: [0.6, 0, -0.5, 0.7], markers: [[-1.5, 0.05, 1.0], [1.5, 0.05, 1.4], [0, 0.05, 2.6]], figure: [-2, 0, 1.5, PI] },
  istana_malam: { ghost: [-9.5, 0, 3.2, 0.7], markers: [[0, 0.05, 1.5], [5.2, 0.05, -0.4], [-2.4, 0.05, 0.4]], figure: [1.2, 0, 2.4, PI] },
};
const SceneExtras: React.FC<{ id: string; t: number; P: BerkasProps; idx: number[]; par: Record<string, unknown> }> = ({ id, t, P, idx, par }) => {
  const sp = SPOTS[id];
  if (!sp) return null;
  const sek = par.sekilas ? wordAt(P, idx, new RegExp(`^${String(par.sekilas).toLowerCase().replace(/[^a-z0-9]/g, "")}`)) : NEVER;
  const seen = t >= sek && t < sek + Number(par.sekilas_detik ?? 0.8) && random(`sx${Math.floor(t * 12)}`) > 0.12;
  const marks = (par.penanda as { n: number; kata?: string }[] | undefined) ?? [];
  const fig = par.sosok as string | undefined;
  return (
    <>
      {seen ? <Ghost t={t} position={[sp.ghost[0], sp.ghost[1], sp.ghost[2]]} yaw={sp.ghost[3]} /> : null}
      {marks.map((m, i) => <Marker key={i} p={sp.markers[i % sp.markers.length]} n={m.n} on={pop(t, m.kata ? wordAt(P, idx, new RegExp(`^${m.kata.toLowerCase().replace(/[^a-z0-9]/g, "")}`)) : (P.lines[idx[0]]?.start ?? 0) + 0.6)} />)}
      {fig ? (
        <Avatar role={fig === "saksi" ? "rusdi" : fig === "warga" ? "bayu" : "narator"} clip={fig === "warga" ? "m_idle_look_around_01" : "m_idle_neutral_01"} time={t * 0.8}
          position={[sp.figure[0], sp.figure[1], sp.figure[2]]} rotation={[0, sp.figure[3], 0]} pose={fig === "saksi" ? stoop : undefined}
          look={fig === "siluet" ? { silhouette: true } : MATTE} />
      ) : null}
    </>
  );
};
// a small typewritten place tag under the brand tab
const PlaceTag: React.FC<{ text: string; lt: number }> = ({ text, lt }) => (
  <div style={{ position: "absolute", left: 56, top: 238, padding: "8px 16px", background: PAPER, color: INK, fontFamily: ELITE, fontSize: 30, letterSpacing: 2,
    transform: `rotate(-1.5deg) translateX(${(1 - c01(lt / 0.4)) * -40}px)`, opacity: c01(lt / 0.4), boxShadow: "0 10px 24px rgba(0,0,0,.6)", borderLeft: `6px solid ${RED}` }}>📍 {text}</div>
);

// ---------------------------------------------------------------- the corkboard (perspective, the camera glides)
type CardSpec = { key: string; p: V3; w: number; h: number; rot: number; t: number; draw: (g: CanvasRenderingContext2D, W: number, H: number) => void; tape?: boolean; pin?: string; stamp?: { teks: string; t: number };
  photo?: { src: string; cy: number; s: number } };
const paper = (g: CanvasRenderingContext2D, W: number, H: number, tint = PAPER, seed = "p") => {
  g.fillStyle = tint; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${random(`${seed}c${i}`) > 0.5 ? "120,95,60" : "255,250,235"},${0.03 + random(`${seed}a${i}`) * 0.05})`; g.fillRect(random(`${seed}x${i}`) * W, random(`${seed}y${i}`) * H, 1 + random(`${seed}w${i}`) * 3, 1 + random(`${seed}h${i}`) * 3); }
  const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(90,60,25,0.22)");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
};
const type = (g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, c = INK, align: CanvasTextAlign = "left", font = ELITE, weight = "") => {
  g.fillStyle = c; g.font = `${weight} ${size}px "${font}"`; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(s, x, y);
};
const wrap = (g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, size: number, lh: number, c = INK, align: CanvasTextAlign = "center") => {
  g.font = `${size}px "${ELITE}"`;
  const words = s.split(" ");
  let line = "", yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) { type(g, line, x, yy, size, c, align); line = w; yy += lh; } else line = test;
  }
  if (line) type(g, line, x, yy, size, c, align);
};
// small ink drawings for evidence / theory cards
const icon = (g: CanvasRenderingContext2D, kind: string, cx: number, cy: number, s: number) => {
  g.save(); g.translate(cx, cy); g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = s * 0.05; g.lineCap = "round"; g.lineJoin = "round";
  const foot = (x: number, y: number, a: number) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, s * 0.08, s * 0.15, 0, 0, PI * 2); g.fill(); g.beginPath(); g.ellipse(0, s * 0.22, s * 0.06, s * 0.07, 0, 0, PI * 2); g.fill(); g.restore(); };
  if (kind === "jejak") {
    for (let i = 0; i < 4; i++) foot(-s * 0.32 + i * s * 0.2, s * 0.25 - i * s * 0.13 + (i % 2) * s * 0.08, 0.9);
    g.strokeStyle = RED; g.beginPath(); g.moveTo(-s * 0.1, -s * 0.3); g.lineTo(s * 0.4, -s * 0.3); g.lineTo(s * 0.3, -s * 0.4); g.moveTo(s * 0.4, -s * 0.3); g.lineTo(s * 0.3, -s * 0.2); g.stroke();
  } else if (kind === "kabel") {
    g.beginPath(); for (let i = 0; i < 4; i++) g.ellipse(-s * 0.05, 0, s * (0.15 + i * 0.07), s * (0.09 + i * 0.045), 0.2, 0, PI * 2); g.stroke();
    g.beginPath(); g.moveTo(s * 0.25, s * 0.05); g.bezierCurveTo(s * 0.4, s * 0.2, s * 0.2, s * 0.35, s * 0.45, s * 0.4); g.stroke();
  } else if (kind === "jeriken") {
    g.beginPath(); g.roundRect(-s * 0.22, -s * 0.15, s * 0.4, s * 0.5, s * 0.04); g.stroke();
    g.beginPath(); g.roundRect(-s * 0.12, -s * 0.28, s * 0.18, s * 0.1, s * 0.03); g.stroke();
    g.strokeStyle = RED; for (let i = 0; i < 3; i++) { g.beginPath(); const x = s * 0.28 + i * s * 0.08; g.moveTo(x, s * 0.1); g.bezierCurveTo(x + s * 0.05, 0, x - s * 0.05, -s * 0.1, x, -s * 0.22); g.stroke(); }
  } else if (kind === "lab") {
    g.strokeRect(-s * 0.32, -s * 0.38, s * 0.64, s * 0.76);
    for (let i = 0; i < 4; i++) g.fillRect(-s * 0.24, -s * 0.26 + i * s * 0.09, s * (0.3 + random(`lb${i}`) * 0.18), s * 0.025);
    const bars = [0.12, 0.16, 0.13, 0.36];
    bars.forEach((b, i) => { g.fillStyle = i === 3 ? RED : INK; g.fillRect(-s * 0.22 + i * s * 0.12, s * 0.3 - s * b, s * 0.08, s * b); });
  } else if (kind === "hantu") {
    g.beginPath(); g.moveTo(-s * 0.25, s * 0.35); g.lineTo(-s * 0.25, -s * 0.05); g.arc(0, -s * 0.05, s * 0.25, PI, 0); g.lineTo(s * 0.25, s * 0.35);
    for (let i = 0; i < 4; i++) g.lineTo(s * 0.25 - (i + 0.5) * s * 0.125, s * (i % 2 ? 0.35 : 0.25)); g.closePath(); g.stroke();
    g.beginPath(); g.arc(-s * 0.09, -s * 0.05, s * 0.04, 0, PI * 2); g.arc(s * 0.09, -s * 0.05, s * 0.04, 0, PI * 2); g.fill();
  } else if (kind === "gembok") {
    g.beginPath(); g.roundRect(-s * 0.24, -s * 0.02, s * 0.48, s * 0.38, s * 0.05); g.stroke();
    g.beginPath(); g.arc(0, -s * 0.02, s * 0.15, PI, 0); g.stroke();
    g.beginPath(); g.arc(0, s * 0.14, s * 0.04, 0, PI * 2); g.fill();
  } else if (kind === "mata") {
    g.beginPath(); g.moveTo(-s * 0.38, 0); g.quadraticCurveTo(0, -s * 0.3, s * 0.38, 0); g.quadraticCurveTo(0, s * 0.3, -s * 0.38, 0); g.stroke();
    g.beginPath(); g.arc(0, 0, s * 0.11, 0, PI * 2); g.fill();
    g.strokeStyle = RED; g.beginPath(); g.arc(0, 0, s * 0.46, 0, PI * 2); g.stroke();
  } else if (kind === "kunci") {
    g.beginPath(); g.arc(-s * 0.18, 0, s * 0.12, 0, PI * 2); g.stroke();
    g.beginPath(); g.moveTo(-s * 0.06, 0); g.lineTo(s * 0.34, 0); g.moveTo(s * 0.22, 0); g.lineTo(s * 0.22, s * 0.1); g.moveTo(s * 0.3, 0); g.lineTo(s * 0.3, s * 0.08); g.stroke();
  } else if (kind === "pohon") {
    g.beginPath(); g.moveTo(0, s * 0.42); g.lineTo(0, -s * 0.05); g.stroke();
    for (const [x, y, r] of [[0, -0.2, 0.22], [-0.18, -0.05, 0.16], [0.18, -0.05, 0.16], [0, -0.38, 0.14]]) { g.beginPath(); g.arc(x * s, y * s, r * s, 0, PI * 2); g.stroke(); }
    g.strokeStyle = RED; g.beginPath(); g.moveTo(s * 0.38, s * 0.4); g.lineTo(s * 0.38, -s * 0.45); g.moveTo(s * 0.3, -s * 0.35); g.lineTo(s * 0.38, -s * 0.45); g.lineTo(s * 0.46, -s * 0.35); g.stroke();
  } else if (kind === "perahu") {
    g.beginPath(); g.moveTo(-s * 0.42, s * 0.05); g.quadraticCurveTo(0, s * 0.3, s * 0.42, s * 0.05); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(0, s * 0.05); g.lineTo(0, -s * 0.4); g.lineTo(s * 0.28, -s * 0.05); g.closePath(); g.stroke();
    g.beginPath(); for (let i = 0; i < 3; i++) { g.moveTo(-s * 0.4 + i * s * 0.3, s * 0.33); g.quadraticCurveTo(-s * 0.32 + i * s * 0.3, s * 0.27, -s * 0.25 + i * s * 0.3, s * 0.33); } g.stroke();
  } else if (kind === "kalender") {
    g.strokeRect(-s * 0.32, -s * 0.3, s * 0.64, s * 0.62); g.fillRect(-s * 0.32, -s * 0.3, s * 0.64, s * 0.12);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) g.strokeRect(-s * 0.26 + c * s * 0.13, -s * 0.12 + r * s * 0.13, s * 0.1, s * 0.1);
    g.strokeStyle = RED; g.beginPath(); g.arc(-s * 0.21 + 2 * s * 0.13, -s * 0.07 + s * 0.13, s * 0.08, 0, PI * 2); g.stroke();
  } else if (kind === "kaset") {
    g.beginPath(); g.roundRect(-s * 0.4, -s * 0.24, s * 0.8, s * 0.5, s * 0.04); g.stroke();
    for (const x of [-0.16, 0.16]) { g.beginPath(); g.arc(x * s, 0, s * 0.09, 0, PI * 2); g.stroke(); }
    g.strokeRect(-s * 0.3, s * 0.12, s * 0.6, s * 0.1);
  } else if (kind === "foto") {
    g.strokeRect(-s * 0.34, -s * 0.36, s * 0.68, s * 0.72); g.fillStyle = "#333"; g.fillRect(-s * 0.28, -s * 0.3, s * 0.56, s * 0.48);
    g.fillStyle = "#777"; g.beginPath(); g.moveTo(-s * 0.28, s * 0.18); g.lineTo(-s * 0.05, -s * 0.08); g.lineTo(s * 0.1, s * 0.06); g.lineTo(s * 0.28, -s * 0.12); g.lineTo(s * 0.28, s * 0.18); g.fill();
  } else if (kind === "buku") {
    g.beginPath(); g.moveTo(0, -s * 0.25); g.quadraticCurveTo(-s * 0.2, -s * 0.33, -s * 0.42, -s * 0.25); g.lineTo(-s * 0.42, s * 0.3); g.quadraticCurveTo(-s * 0.2, s * 0.22, 0, s * 0.3);
    g.quadraticCurveTo(s * 0.2, s * 0.22, s * 0.42, s * 0.3); g.lineTo(s * 0.42, -s * 0.25); g.quadraticCurveTo(s * 0.2, -s * 0.33, 0, -s * 0.25); g.lineTo(0, s * 0.3); g.stroke();
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-s * 0.34, -s * 0.12 + i * s * 0.09); g.lineTo(-s * 0.08, -s * 0.1 + i * s * 0.09); g.moveTo(s * 0.08, -s * 0.1 + i * s * 0.09); g.lineTo(s * 0.34, -s * 0.12 + i * s * 0.09); g.stroke(); }
  } else if (kind === "peta") {
    g.beginPath(); g.moveTo(-s * 0.4, -s * 0.3); g.lineTo(-s * 0.13, -s * 0.38); g.lineTo(s * 0.13, -s * 0.3); g.lineTo(s * 0.4, -s * 0.38); g.lineTo(s * 0.4, s * 0.3); g.lineTo(s * 0.13, s * 0.38); g.lineTo(-s * 0.13, s * 0.3); g.lineTo(-s * 0.4, s * 0.38); g.closePath(); g.stroke();
    g.strokeStyle = RED; g.setLineDash([s * 0.04, s * 0.03]); g.beginPath(); g.moveTo(-s * 0.3, s * 0.2); g.quadraticCurveTo(0, -s * 0.2, s * 0.22, s * 0.05); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.moveTo(s * 0.17, 0); g.lineTo(s * 0.27, s * 0.1); g.moveTo(s * 0.27, 0); g.lineTo(s * 0.17, s * 0.1); g.stroke();
  } else if (kind === "lilin") {
    g.strokeRect(-s * 0.08, -s * 0.05, s * 0.16, s * 0.4); g.beginPath(); g.moveTo(0, -s * 0.05); g.lineTo(0, -s * 0.12); g.stroke();
    g.fillStyle = RED; g.beginPath(); g.ellipse(0, -s * 0.2, s * 0.05, s * 0.09, 0, 0, PI * 2); g.fill();
  } else if (kind === "sumur") {
    g.beginPath(); g.ellipse(0, -s * 0.05, s * 0.3, s * 0.1, 0, 0, PI * 2); g.stroke(); g.beginPath(); g.moveTo(-s * 0.3, -s * 0.05); g.lineTo(-s * 0.3, s * 0.3); g.ellipse(0, s * 0.3, s * 0.3, s * 0.1, 0, PI, 0, true); g.lineTo(s * 0.3, -s * 0.05); g.stroke();
    g.beginPath(); g.moveTo(-s * 0.36, -s * 0.05); g.lineTo(-s * 0.36, -s * 0.42); g.lineTo(s * 0.36, -s * 0.42); g.lineTo(s * 0.36, -s * 0.05); g.moveTo(0, -s * 0.42); g.lineTo(0, -s * 0.15); g.stroke();
  } else if (kind === "nisan") {
    g.beginPath(); g.moveTo(-s * 0.18, s * 0.35); g.lineTo(-s * 0.18, -s * 0.15); g.quadraticCurveTo(0, -s * 0.42, s * 0.18, -s * 0.15); g.lineTo(s * 0.18, s * 0.35); g.stroke();
    g.beginPath(); g.moveTo(-s * 0.4, s * 0.35); g.lineTo(s * 0.4, s * 0.35); g.stroke();
  } else if (kind === "kereta") {
    g.strokeRect(-s * 0.4, -s * 0.2, s * 0.8, s * 0.38); for (const x of [-0.25, 0, 0.25]) g.strokeRect(x * s - s * 0.08, -s * 0.12, s * 0.16, s * 0.12);
    for (const x of [-0.26, 0.26]) { g.beginPath(); g.arc(x * s, s * 0.24, s * 0.07, 0, PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(-s * 0.46, s * 0.32); g.lineTo(s * 0.46, s * 0.32); g.stroke();
  } else if (kind === "ombak") {
    for (let r = 0; r < 3; r++) { g.beginPath(); for (let x = -0.4; x <= 0.4; x += 0.1) { const y = -0.15 + r * 0.17 + Math.sin(x * 15) * 0.04; if (x === -0.4) g.moveTo(x * s, y * s); else g.lineTo(x * s, y * s); } g.stroke(); }
  } else if (kind === "bunga") {
    for (let k = 0; k < 5; k++) { const a = (k / 5) * PI * 2; g.beginPath(); g.ellipse(Math.cos(a) * s * 0.12, Math.sin(a) * s * 0.12 - s * 0.05, s * 0.09, s * 0.05, a, 0, PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(0, s * 0.05); g.lineTo(0, s * 0.4); g.stroke();
  } else if (kind === "surat") {
    g.strokeRect(-s * 0.38, -s * 0.24, s * 0.76, s * 0.5); g.beginPath(); g.moveTo(-s * 0.38, -s * 0.24); g.lineTo(0, s * 0.06); g.lineTo(s * 0.38, -s * 0.24); g.stroke();
    g.fillStyle = RED; g.beginPath(); g.arc(0, s * 0.06, s * 0.06, 0, PI * 2); g.fill();
  } else if (kind === "jam") {
    g.beginPath(); g.arc(0, 0, s * 0.34, 0, PI * 2); g.stroke(); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s * 0.22); g.moveTo(0, 0); g.lineTo(s * 0.15, s * 0.08); g.stroke();
    g.strokeStyle = RED; g.beginPath(); g.arc(0, 0, s * 0.42, -PI / 2, -PI / 2 + 1.2); g.stroke();
  } else if (kind === "siluet") {
    const gr = g.createLinearGradient(0, -s * 0.5, 0, s * 0.5); gr.addColorStop(0, "#3a3e46"); gr.addColorStop(1, "#15171b");
    g.fillStyle = gr; g.fillRect(-s * 0.5, -s * 0.5, s, s);
    g.fillStyle = "#07080a"; g.beginPath(); g.arc(0, -s * 0.08, s * 0.2, 0, PI * 2); g.fill();
    g.beginPath(); g.ellipse(0, s * 0.5, s * 0.38, s * 0.3, 0, PI, 0); g.fill();
    g.fillStyle = "#101114"; g.fillRect(-s * 0.21, -s * 0.31, s * 0.42, s * 0.09);
  }
  g.restore();
};
const stampTex = (g: CanvasRenderingContext2D, W: number, H: number, s: string) => {
  g.clearRect(0, 0, W, H);
  g.strokeStyle = RED; g.fillStyle = RED; g.lineWidth = H * 0.07;
  g.strokeRect(H * 0.08, H * 0.1, W - H * 0.16, H * 0.8);
  g.font = `700 ${H * 0.52}px "${OSWALD}"`; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(s, W / 2, H * 0.53, W * 0.86);
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 260; i++) { g.globalAlpha = 0.3 + random(`st${s}${i}`) * 0.7; g.fillRect(random(`sx${s}${i}`) * W, random(`sy${s}${i}`) * H, 2 + random(`sw${s}${i}`) * 6, 1 + random(`sh${s}${i}`) * 3); }
  g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
};

const Card: React.FC<{ c: CardSpec; t: number }> = ({ c, t }) => {
  const W = 512, H = Math.round(512 * (c.h / c.w));
  const tex = useCanvasTex(c.key, c.draw, W, H);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(c.w, c.h, 10, 10);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / c.w, y = pos.getY(i) / c.h; pos.setZ(i, 0.05 * (x * x + 0.4 * y * y) + 0.012 * Math.sin(x * 7 + y * 3)); }
    g.computeVertexNormals();
    return g;
  }, [c.w, c.h]);
  const ptex = c.photo ? imgCache.get(c.photo.src) : undefined;
  const stex = useCanvasTex(`stamp${c.stamp?.teks}`, (g, w, h) => stampTex(g, w, h, c.stamp?.teks ?? ""), 512, 180);
  if (t < c.t) return null;
  const a = interpolate(t, [c.t, c.t + 0.35], [0, 1], ease);
  const sp = c.stamp ? (t < c.stamp.t ? 0 : interpolate(t, [c.stamp.t, c.stamp.t + 0.12], [1.6, 1], clamp)) : 0;
  return (
    <group position={[c.p[0], c.p[1], c.p[2] + (1 - a) * 0.8]} rotation={[0, 0, c.rot]}>
      <mesh geometry={geo} castShadow receiveShadow><meshLambertMaterial map={tex} side={THREE.DoubleSide} transparent={a < 1} opacity={a} /></mesh>
      {c.photo && ptex ? <mesh position={[0, c.photo.cy, 0.062]}><planeGeometry args={[c.photo.s, c.photo.s]} /><meshLambertMaterial map={ptex} transparent={a < 1} opacity={a} polygonOffset polygonOffsetFactor={-2} /></mesh> : null}
      {c.pin ? (
        <group position={[0, c.h / 2 - 0.18, 0.06]}>
          <mesh position={[0, 0, 0.09]} castShadow><sphereGeometry args={[0.085, 16, 12]} /><meshStandardMaterial color={c.pin} roughness={0.35} metalness={0.1} /></mesh>
          <mesh position={[0, 0, 0.03]} rotation={[PI / 2, 0, 0]}><cylinderGeometry args={[0.012, 0.012, 0.12, 6]} /><meshStandardMaterial color="#bbb" metalness={0.8} roughness={0.3} /></mesh>
        </group>
      ) : null}
      {c.tape ? [-1, 1].map((s) => (
        <mesh key={s} position={[s * c.w * 0.42, c.h / 2 - 0.05, 0.075]} rotation={[0, 0, s * 0.6]}><planeGeometry args={[0.55, 0.18]} /><meshLambertMaterial color="#e6d9a8" transparent opacity={0.72} /></mesh>
      )) : null}
      {sp > 0 ? <mesh position={[0, -c.h * 0.08, 0.09]} rotation={[0, 0, -0.18]} scale={sp}><planeGeometry args={[c.w * 0.95, c.w * 0.95 * (180 / 512)]} /><meshBasicMaterial map={stex} transparent opacity={0.92} depthWrite={false} /></mesh> : null}
    </group>
  );
};

const Thread: React.FC<{ a: V3; b: V3; t: number; at: number }> = ({ a, b, t, at }) => {
  const geo = useMemo(() => {
    const m = mixV(a, b, 0.5);
    const sag = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.06;
    return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(m[0], m[1] - sag, m[2] + 0.04), new THREE.Vector3(...b)), 24, 0.018, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.join(), b.join()]);
  const k = interpolate(t, [at, at + 0.6], [0, 1], clamp);
  if (k <= 0) return null;
  geo.setDrawRange(0, Math.floor(geo.index ? geo.index.count * k : 0));
  return <mesh geometry={geo} castShadow><meshStandardMaterial color="#c4161c" roughness={0.6} /></mesh>;
};

// everything on the board, laid out once from the props; each item appears at its own time
const boardLayout = (P: BerkasProps) => {
  const cards: CardSpec[] = [];
  const threads: { a: V3; b: V3; at: number }[] = [];
  const cardT = (i: number) => P.lines[i].kartu?.t ?? P.lines[i].start;
  const sub = `${P.seri.toUpperCase()} #${String(P.nomor).padStart(2, "0")}`;
  // title (top)
  const tl = P.lines.findIndex((l) => l.panel === "judul_berkas");
  if (tl >= 0) cards.push({ key: "judul", p: [0, 10.4, 0.05], w: 6.0, h: 3.2, rot: -0.02, t: cardT(tl) + 3.0, tape: true, draw: (g, W, H) => {
    paper(g, W, H, "#d9c08a", "jd"); g.fillStyle = "#c7ab72"; g.fillRect(0, 0, W, H * 0.16);
    type(g, sub, W * 0.06, H * 0.12, H * 0.08, "#3a2a14");
    type(g, P.title.toUpperCase(), W / 2, H * 0.55, H * 0.16, INK, "center", OSWALD, "700");
    type(g, "RAHASIA · JANGAN DIBUKA", W / 2, H * 0.78, H * 0.07, RED, "center");
  } });
  // saksi (upper)
  P.lines.forEach((l, i) => {
    if (l.saksi) {
      const s = l.saksi;
      cards.push({ key: "saksi", p: [-1.5, 5.9, 0.06], w: 3.0, h: 3.7, rot: 0.04, t: l.start + 0.2, pin: RED, photo: { src: "_render/kasus-rusdi.png", cy: 0.37, s: 2.52 }, draw: (g, W, H) => {
        g.fillStyle = "#f4f1ea"; g.fillRect(0, 0, W, H);
        g.save(); g.translate(W / 2, H * 0.4); icon(g, "siluet", 0, 0, W * 0.84); g.restore();
        type(g, s.nama, W / 2, H * 0.86, H * 0.075, INK, "center", OSWALD, "700");
        type(g, `${s.umur} · ${s.peran}`, W / 2, H * 0.94, H * 0.04, "#444", "center");
      } });
    }
    if (l.legenda) {
      const lg = l.legenda;
      cards.push({ key: "legenda", p: [-1.3, 5.9, 0.06], w: 3.6, h: 3.9, rot: 0.03, t: cardT(i) + 0.9, tape: true, draw: (g, W, H) => {
        paper(g, W, H, "#d8c08e", "lg");
        g.strokeStyle = "#6a3a1a"; g.lineWidth = 6; g.strokeRect(W * 0.05, H * 0.04, W * 0.9, H * 0.92);
        g.lineWidth = 2; g.strokeRect(W * 0.08, H * 0.065, W * 0.84, H * 0.87);
        type(g, "LEGENDA", W / 2, H * 0.14, H * 0.07, RED, "center", OSWALD, "700");
        type(g, lg.judul, W / 2, H * 0.26, H * 0.085, INK, "center", OSWALD, "700");
        // flowing manuscript-like strokes (no real script), then the readable notes
        g.strokeStyle = "rgba(60,30,10,.7)"; g.lineWidth = 3;
        for (let r = 0; r < 5; r++) { g.beginPath(); let x = W * 0.14; const y = H * (0.34 + r * 0.05); g.moveTo(x, y);
          while (x < W * 0.86) { const dx = 10 + random(`ms${r}${x}`) * 26; g.quadraticCurveTo(x + dx / 2, y - 8 - random(`mt${r}${x}`) * 10, x + dx, y); x += dx + (random(`mg${r}${x}`) > 0.8 ? 14 : 0); }
          g.stroke(); }
        lg.catatan.forEach((c, k) => wrap(g, `· ${c}`, W / 2, H * (0.66 + k * 0.08), W * 0.8, H * 0.05, H * 0.06, "#3a2412"));
      } });
    }
    (l.catatan ?? []).forEach((c, j) => {
      const n = cards.filter((x) => x.key.startsWith("cat")).length;
      const p: V3 = [[2.2, 7.3, 0.07], [2.4, 4.9, 0.07], [-4.0, 7.6, 0.07], [-4.2, 4.3, 0.07]][n % 4] as V3;
      cards.push({ key: `cat${n}`, p, w: 2.3, h: 1.4, rot: [0.06, -0.05, -0.08, 0.05][n % 4], t: l.start + 0.6 + j * 1.2, pin: n % 2 ? "#e8c23a" : RED, draw: (g, W, H) => {
        paper(g, W, H, n % 2 ? "#efe29a" : PAPER, `ct${n}`); wrap(g, c, W / 2, H * 0.42, W * 0.86, H * 0.17, H * 0.2);
      } });
      threads.push({ a: [-1.5, 7.55, 0.2], b: [p[0], p[1] + 0.52, 0.2], at: l.start + 0.9 + j * 1.2 });
    });
    // bukti (middle): a 2 x 2 grid of evidence cards
    (l.bukti ?? []).forEach((b) => {
      const n = (b.n ?? 1) - 1;
      const p: V3 = [n % 2 ? 1.75 : -1.75, (n < 2 ? 1.5 : -1.6), 0.06];
      cards.push({ key: `bukti${b.n}`, p, w: 3.1, h: 2.7, rot: [-0.04, 0.05, 0.03, -0.06][n % 4], t: b.t ?? l.start, pin: RED, draw: (g, W, H) => {
        paper(g, W, H, PAPER, `bk${n}`);
        g.fillStyle = RED; g.beginPath(); g.arc(W * 0.1, H * 0.12, H * 0.07, 0, PI * 2); g.fill();
        type(g, String(b.n), W * 0.1, H * 0.15, H * 0.09, "#fff", "center", OSWALD, "700");
        icon(g, b.ikon, W / 2, H * 0.45, H * 0.55);
        type(g, b.label, W / 2, H * 0.9, H * 0.065, INK, "center");
      } });
    });
    // teori (lower): three cards, stamped GUGUR one by one, the third circled and tied to the evidence
    if (l.teori) {
      const n = P.lines.slice(0, i + 1).filter((x) => x.teori).length - 1;
      const count = P.lines.filter((x) => x.teori).length;
      const p: V3 = (count >= 4 ? [[-2.0, -5.9, 0.06], [2.0, -6.2, 0.06], [-2.0, -9.1, 0.06], [2.0, -9.4, 0.06]][n] : [[-2.0, -6.0, 0.06], [2.0, -6.4, 0.06], [0, -9.4, 0.06]][n]) as V3;
      const sorot = l.teori.sorot ?? (count === 3 && n === 2);
      const stampLine = P.lines.slice(i + 1).find((x) => x.panel === "teori" && (x.stempel || x.teori));
      const st = stampLine?.stempel ? { teks: stampLine.stempel.teks, t: stampLine.stempel.t } : undefined;
      const th = l.teori;
      cards.push({ key: `teori${n}`, p, w: 3.4, h: 2.6, rot: [0.05, -0.04, 0.02, -0.03][n], t: cardT(i) + 0.9, tape: sorot, pin: sorot ? undefined : "#e8c23a", stamp: st, draw: (g, W, H) => {
        paper(g, W, H, PAPER, `te${n}`);
        type(g, `TEORI ${n + 1}`, W * 0.07, H * 0.17, H * 0.1, RED, "left", OSWALD, "700");
        icon(g, th.ikon, W * 0.78, H * 0.36, H * 0.42);
        wrap(g, th.label, W * 0.36, H * 0.42, W * 0.62, H * 0.095, H * 0.12, INK, "center");
        wrap(g, `— ${th.catatan}`, W / 2, H * 0.82, W * 0.86, H * 0.065, H * 0.08, "#4a4036", "center");
      } });
      if (sorot && P.lines.some((x) => x.bukti)) [[-1.75, 1.5], [1.75, 1.5], [-1.75, -1.6], [1.75, -1.6]].forEach(([x, y], j) => threads.push({ a: [0, -8.3, 0.2], b: [x, y + 1.15, 0.2], at: cardT(i) + 1.8 + j * 0.35 }));
    }
    if (l.riset) {
      const rs = l.riset;
      cards.push({ key: "riset", p: [-1.6, 0.6, 0.06], w: 3.4, h: 3.6, rot: -0.04, t: cardT(i) + 0.9, pin: RED, draw: (g, W, H) => {
        paper(g, W, H, "#f2eee2", "rs");
        g.strokeStyle = "rgba(70,110,170,.35)"; g.lineWidth = 2; for (let y = H * 0.2; y < H; y += H * 0.06) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
        type(g, "CATATAN PENELITIAN", W * 0.08, H * 0.12, H * 0.06, RED, "left", OSWALD, "700");
        type(g, rs.judul, W * 0.08, H * 0.2, H * 0.05, INK, "left");
        wrap(g, rs.isi, W / 2, H * 0.32, W * 0.84, H * 0.05, H * 0.065, "#2a2a3a");
      } });
    }
    if (l.peta) {
      const pt = l.peta;
      cards.push({ key: "peta", p: [1.9, -0.9, 0.06], w: 3.6, h: 3.0, rot: 0.05, t: cardT(i) + 2.2, tape: true, draw: (g, W, H) => {
        paper(g, W, H, "#e6dbbf", "pt");
        g.strokeStyle = "#3f6fa0"; g.lineCap = "round";
        const riv = (pts: number[][], w: number) => { g.lineWidth = w; g.beginPath(); g.moveTo(pts[0][0] * W, pts[0][1] * H); pts.slice(1).forEach(([x, y]) => g.lineTo(x * W, y * H)); g.stroke(); };
        riv([[0.05, 0.35], [0.3, 0.45], [0.5, 0.55]], 14); riv([[0.5, 0.55], [0.75, 0.5], [0.95, 0.42]], 16); riv([[0.5, 0.55], [0.58, 0.8], [0.62, 0.98]], 10);
        g.fillStyle = RED; g.beginPath(); g.arc(W * 0.52, H * 0.5, H * 0.035, 0, PI * 2); g.fill();
        g.strokeStyle = RED; g.lineWidth = 4; g.beginPath(); g.arc(W * 0.52, H * 0.53, H * 0.12, 0, PI * 2); g.stroke();
        type(g, pt.titik, W * 0.56, H * 0.36, H * 0.07, RED, "left", OSWALD, "700");
        type(g, pt.judul, W / 2, H * 0.94, H * 0.055, INK, "center");
      } });
      threads.push({ a: [-1.6, 2.2, 0.2], b: [1.9, 0.4, 0.2], at: cardT(i) + 2.8 });
    }
    if (l.panel === "kesimpulan") {
      cards.push({ key: "kesimpulan", p: [0, -13.6, 0.07], w: 5.4, h: 3.4, rot: -0.01, t: l.start, tape: true, stamp: l.stempel, draw: (g, W, H) => {
        paper(g, W, H, PAPER, "ks");
        type(g, "KESIMPULAN", W / 2, H * 0.2, H * 0.13, INK, "center", OSWALD, "700");
        g.fillStyle = INK; g.fillRect(W * 0.1, H * 0.25, W * 0.8, 3);
        wrap(g, l.label ?? "", W / 2, H * 0.45, W * 0.8, H * 0.1, H * 0.12);
      } });
      if (l.pelaku) cards.push({ key: "pelaku", p: [-2.6, -11.2, 0.1], w: 2.0, h: 2.5, rot: 0.08, t: l.start + 0.5, pin: RED, photo: { src: "_render/kasus-pelaku.png", cy: 0.2, s: 1.68 }, draw: (g, W, H) => {
        g.fillStyle = "#f4f1ea"; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, H * 0.42); icon(g, "siluet", 0, 0, W * 0.84); g.restore();
        type(g, "PELAKU", W / 2, H * 0.92, H * 0.08, RED, "center", OSWALD, "700");
      } });
    }
  });
  return { cards, threads };
};

// where the camera looks on the board in each panel (it glides between them)
const BOARD_FOCUS: Record<string, [V3, number]> = { judul_berkas: [[0, 9.4, 0], 19], papan_saksi: [[-0.3, 5.6, 0], 20], papan_bukti: [[0, -0.1, 0], 20], teori: [[0, -7.9, 0], 21], kesimpulan: [[-0.6, -13.0, 0], 19] };
const BoardCam: React.FC<{ P: BerkasProps; t: number; panelId: string; pStart: number; d: number; idx: number[] }> = ({ P, t, panelId, pStart, d, idx }) => {
  const { camera } = useThree();
  const [f, dist] = BOARD_FOCUS[panelId] ?? (panelId === "rekonstruksi" ? [[0, 0, 0], 20] as [V3, number] : [[0, 0, 0], 18] as [V3, number]);
  // inside a panel: follow what was pinned last (the newest card) a little
  let focus: V3 = f;
  if (panelId === "papan_bukti") {
    const ns = idx.flatMap((i) => P.lines[i].nums ?? []).filter((x) => x.t <= t);
    const n = ns.length ? ns[ns.length - 1].n - 1 : -1;
    if (n >= 0) focus = mixV(f, [n % 2 ? 1.75 : -1.75, n < 2 ? 1.5 : -1.6, 0], 0.55);
  }
  if (panelId === "teori") {
    const ts = idx.filter((i) => P.lines[i].teori && (P.lines[i].kartu?.t ?? 0) <= t).length - 1;
    const four = P.lines.filter((x) => x.teori).length >= 4;
    const spots: V3[] = four ? [[-2.0, -5.9, 0], [2.0, -6.2, 0], [-2.0, -9.1, 0], [2.0, -9.4, 0]] : [[-2.0, -6.0, 0], [2.0, -6.4, 0], [0, -9.0, 0]];
    if (ts >= 0) focus = mixV(f, spots[Math.min(ts, spots.length - 1)], 0.6);
  }
  const prevPanel = P.panels.filter((p) => p.end <= pStart + 0.01 && BOARD_FOCUS[p.id]).pop();
  const from = prevPanel && pStart - prevPanel.end < 3 ? BOARD_FOCUS[prevPanel.id][0] : mixV(f, [f[0], f[1] + 2, 0], 1);
  const glide = interpolate(t - pStart, [0, 1.4], [0, 1], ease);
  const look = mixV(from, focus, glide);
  const push = interpolate(t - pStart, [0, d], [0, 1], ease);
  const dd = dist * (1.08 - 0.1 * push);
  const sx = Math.sin(t * 0.21) * 0.35, sy = Math.sin(t * 0.17 + 1) * 0.2;
  camera.position.set(look[0] + 2.2 + sx, look[1] - 1.2 + sy, dd);
  camera.lookAt(look[0] + sx * 0.3, look[1], 0);
  return null;
};
const Board: React.FC<{ P: BerkasProps; t: number; panelId: string; pStart: number; d: number; idx: number[] }> = ({ P, t, panelId, pStart, d, idx }) => {
  const { cards, threads } = useMemo(() => boardLayout(P), [P]);
  const cork = useCanvasTex("cork", (g, W, H) => {
    g.fillStyle = "#7a5a3c"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26000; i++) { const v = random(`ck${i}`); g.fillStyle = v > 0.6 ? "rgba(160,120,80,.5)" : v > 0.3 ? "rgba(70,48,30,.5)" : "rgba(110,80,52,.6)"; g.fillRect(random(`cx${i}`) * W, random(`cy${i}`) * H, 1 + random(`cw${i}`) * 4, 1 + random(`chh${i}`) * 3); }
  }, 1024, 1024);
  useMemo(() => { cork.wrapS = cork.wrapT = THREE.RepeatWrapping; cork.repeat.set(2, 4); }, [cork]);
  return (
    <>
      <color attach="background" args={["#0c0b0a"]} />
      <BoardCam P={P} t={t} panelId={panelId} pStart={pStart} d={d} idx={idx} />
      <ambientLight intensity={0.35} color="#f0dcc0" />
      <spotLight position={[-6, 10, 14]} angle={0.75} penumbra={0.9} intensity={420} distance={60} decay={1.7} color="#ffe2b8" target-position={[0, 0, 0]}
        castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-radius={6} />
      <pointLight position={[6, -8, 8]} intensity={30} distance={30} color="#9fb3ff" />
      <mesh receiveShadow><planeGeometry args={[13, 32]} /><meshLambertMaterial map={cork} /></mesh>
      {[[0, 16.2, 13.6, 0.5], [0, -16.2, 13.6, 0.5]].map(([x, y, w, h], i) => <mesh key={i} position={[x, y, 0.1]} castShadow><boxGeometry args={[w, h, 0.3]} /><meshLambertMaterial color="#3a2416" /></mesh>)}
      {[-6.6, 6.6].map((x) => <mesh key={x} position={[x, 0, 0.1]} castShadow><boxGeometry args={[0.5, 32.9, 0.3]} /><meshLambertMaterial color="#3a2416" /></mesh>)}
      {cards.map((c) => <Card key={c.key} c={c} t={t} />)}
      {threads.map((th, i) => <Thread key={i} a={th.a} b={th.b} t={t} at={th.at} />)}
      <Magnifier P={P} t={t} />
    </>
  );
};
// a brass magnifier that hovers over the evidence card being talked about (1, then the lab result)
const Magnifier: React.FC<{ P: BerkasProps; t: number }> = ({ P, t }) => {
  const nums = P.lines.flatMap((l) => (l.panel === "papan_bukti" ? l.nums ?? [] : []));
  const cur = nums.filter((x) => x.t <= t).pop();
  if (!cur || (cur.n !== 1 && cur.n !== 4)) return null;
  const end = P.panels.find((p) => p.id === "papan_bukti" && p.start <= cur.t && cur.t < p.end)?.end ?? NEVER;
  if (t > end) return null;
  const a = interpolate(t, [cur.t + 0.4, cur.t + 1.2], [0, 1], ease);
  const n = cur.n - 1;
  const p: V3 = [(n % 2 ? 1.75 : -1.75) + 0.35, (n < 2 ? 1.5 : -1.6) - 0.2, 0.9 + (1 - a) * 2];
  return (
    <group position={p} rotation={[0.15, -0.2, -0.5]}>
      <mesh castShadow><torusGeometry args={[0.75, 0.07, 12, 48]} /><meshStandardMaterial color="#b08a3c" metalness={0.8} roughness={0.3} /></mesh>
      <mesh><circleGeometry args={[0.72, 48]} /><meshPhysicalMaterial color="#dfefff" transparent opacity={0.16} roughness={0} /></mesh>
      <mesh position={[0, -1.25, 0]} castShadow><cylinderGeometry args={[0.08, 0.1, 1.1, 12]} /><meshStandardMaterial color="#2a1a10" roughness={0.6} /></mesh>
    </group>
  );
};

// ---------------------------------------------------------------- 2D overlays
const BrandTab: React.FC<{ P: BerkasProps }> = ({ P }) => (
  <div style={{ position: "absolute", left: 56, top: 150, display: "flex", alignItems: "center", gap: 14, padding: "10px 18px 10px 12px", background: "rgba(10,9,8,.55)", borderLeft: `6px solid ${RED}` }}>
    <div style={{ width: 44, height: 44, borderRadius: 999, background: RED, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: OSWALD, fontWeight: 700, fontSize: 28 }}>M</div>
    <div style={{ fontFamily: ELITE, color: "#e9dfca", fontSize: 30, letterSpacing: 3, lineHeight: 1.15 }}>GLITCHPLAY MISTIS<br /><span style={{ color: "#b9aa92", fontSize: 23 }}>{P.seri.toUpperCase()} #{String(P.nomor).padStart(2, "0")}</span></div>
  </div>
);
// the typewritten card: a strip of paper slides in, the text types on, a thin red rule + small spaced caption
const TypeCard: React.FC<{ k: NonNullable<Line["kartu"]>; t: number; big: boolean; sub: string }> = ({ k, t, big, sub }) => {
  const lt = t - k.t;
  if (lt < 0 || lt > 3.4) return null;
  const n = Math.floor(c01((lt - 0.15) / (0.055 * k.teks.length)) * k.teks.length);
  const o = interpolate(lt, [0, 0.15, 2.9, 3.4], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: o }}>
      <div style={{ position: "absolute", top: big ? 640 : 540, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", transform: `translateY(${(1 - c01(lt / 0.25)) * 30}px) rotate(-1.2deg)` }}>
        <div style={{ background: PAPER, padding: big ? "34px 54px 28px" : "22px 40px 18px", boxShadow: "0 18px 40px rgba(0,0,0,.65)", minWidth: big ? 760 : 520, textAlign: "center",
          backgroundImage: "repeating-linear-gradient(0deg, rgba(120,90,50,.05) 0 2px, transparent 2px 5px)" }}>
          <div style={{ fontFamily: big ? OSWALD : ELITE, fontWeight: big ? 700 : 400, fontSize: big ? 112 : 64, color: INK, letterSpacing: big ? 4 : 2, lineHeight: 1 }}>
            {k.teks.slice(0, n)}<span style={{ opacity: Math.floor(lt * 3) % 2 ? 0 : 1, color: RED }}>{n < k.teks.length ? "▌" : ""}</span>
          </div>
          <div style={{ height: 4, background: RED, margin: big ? "20px auto 14px" : "12px auto 10px", width: `${c01((lt - 0.6) / 0.5) * 100}%` }} />
          <div style={{ fontFamily: ELITE, fontSize: big ? 30 : 24, letterSpacing: 9, color: "#5a4c3a", opacity: c01((lt - 0.8) / 0.4) }}>{sub}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
// the stamp lands on the card in 3D; on screen only a short red flash (the thump is in the mix)
const StampHit: React.FC<{ s: NonNullable<Line["stempel"]>; t: number }> = ({ s, t }) => {
  const lt = t - s.t;
  const o = lt < 0 ? 0 : interpolate(lt, [0, 0.05, 0.45], [0, 0.4, 0], clamp);
  return <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, rgba(224,38,43,0) 30%, rgba(224,38,43,.9) 100%)", opacity: o }} />;
};
const chunks = (ws: { w: string; s: number; e: number }[], max = 4) => {
  const out: (typeof ws)[] = [];
  let cur: typeof ws = [];
  for (const w of ws) { cur.push(w); if (cur.length >= max || (/[.,?!…]$/.test(w.w) && cur.length >= 2)) { out.push(cur); cur = []; } }
  if (cur.length) out.push(cur);
  return out;
};
// captions: centred low, one short phrase at a time, the spoken word in Mistis red
const Captions: React.FC<{ P: BerkasProps; t: number }> = ({ P, t }) => {
  const li = P.lines.findIndex((l, i) => t >= l.start - 0.05 && t < Math.min(l.end + 0.4, P.lines[i + 1]?.start ?? NEVER));
  if (li < 0) return null;
  const cs = chunks(P.lines[li].words);
  let ci = 0;
  cs.forEach((c, i) => { if (t >= c[0].s - 0.05) ci = i; });
  const c = cs[ci];
  const whisper = !!P.lines[li].bisik;
  return (
    <div style={{ position: "absolute", left: 80, right: 80, bottom: 470, textAlign: "center", fontFamily: INTER, fontWeight: 900, fontSize: 62, lineHeight: 1.15 }}>
      {c.map((w, i) => {
        const on = t >= w.s - 0.02 && t < Math.max(w.e, (c[i + 1]?.s ?? w.e) - 0.02);
        return <span key={i} style={{ color: on ? RED : whisper ? "#d8d0c4" : "#fff", WebkitTextStroke: "10px #000", paintOrder: "stroke", textShadow: "0 6px 20px rgba(0,0,0,.9)", opacity: t >= w.s ? 1 : 0.5 }}>{w.w}{i < c.length - 1 ? " " : ""}</span>;
      })}
    </div>
  );
};
// the closing index card: fiction → "Berkas ditutup · Cerita fiksi"; legend → SUMBER (the real sources)
const FileCard: React.FC<{ P: BerkasProps; t: number }> = ({ P, t }) => {
  const lt = t - P.beats.fileCard;
  const o = interpolate(lt, [0, 0.3], [0, 1], clamp);
  const legenda = P.dasar === "legenda";
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 45%, #1b1512, #070605 75%)", alignItems: "center", justifyContent: "center", opacity: o }}>
      <div style={{ width: 860, background: PAPER, padding: "60px 64px", boxShadow: "0 30px 60px rgba(0,0,0,.7)", transform: `rotate(-1.5deg) translateY(${(1 - o) * 40}px)`,
        backgroundImage: "repeating-linear-gradient(0deg, transparent 0 58px, rgba(70,110,170,.25) 58px 60px)", borderTop: `10px solid ${RED}` }}>
        <div style={{ fontFamily: ELITE, fontSize: 30, letterSpacing: 8, color: "#6a5a44" }}>{P.seri.toUpperCase()} #{String(P.nomor).padStart(2, "0")}</div>
        <div style={{ fontFamily: OSWALD, fontWeight: 700, fontSize: 92, color: INK, letterSpacing: 3, marginTop: 16 }}>{legenda ? "SUMBER" : "BERKAS DITUTUP"}</div>
        {legenda ? (
          <div style={{ marginTop: 20 }}>{P.sumber.slice(0, 6).map((s, i) => <div key={i} style={{ fontFamily: ELITE, fontSize: 28, color: INK, lineHeight: 1.5 }}>• {s.nama}<br /><span style={{ fontSize: 20, color: "#6a5a44" }}>{s.url.replace(/^https?:\/\//, "").slice(0, 60)}</span></div>)}
            <div style={{ fontFamily: ELITE, fontSize: 24, color: RED, marginTop: 18 }}>Legenda rakyat, diceritakan ulang · bukan fakta yang terbukti</div></div>
        ) : (
          <div style={{ fontFamily: ELITE, fontSize: 40, color: "#4a3f33", marginTop: 26 }}>{P.title}<br /><span style={{ color: RED }}>· Cerita fiksi ·</span></div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- composition
const DIORAMA: Record<string, React.FC<SceneArgs>> = { hook_pendopo: HookPendopo, desa_malam: DesaMalam, pagi_ditemukan: PagiDitemukan, rekonstruksi: Rekonstruksi, pendopo_kosong: PendopoKosong,
  hook_sungai: HookSungai, sungai_malam: SungaiMalam, hutan_malam: HutanMalam, meriam: Meriam, tiga_sungai: TigaSungai, istana_malam: IstanaMalam,
  // the library (ROUTINE_MISTIS.md "Berkas Kasus otomatis"); old ids above keep #01 / #02 unchanged
  pendopo: HookPendopo, pendopo_pagi: PagiDitemukan, pendopo_kosong_: PendopoKosong, desa: DesaMalam, sungai: HookSungai, perahu: SungaiMalam, hutan: HutanMalam,
  pertemuan_sungai: TigaSungai, bangunan_tepi_sungai: IstanaMalam, rekonstruksi_potong: Rekonstruksi,
  makam: Makam, sumur_tua: SumurTua, rumah_adat: RumahAdat, jembatan: Jembatan, jalan_beringin: JalanBeringin, sekolah_tua: SekolahTua, rumah_sakit: RumahSakit,
  pantai_malam: PantaiMalam, gunung_hutan: GunungHutan, pasar_malam: PasarMalam, stasiun_tua: StasiunTua };

export const BerkasKasus: React.FC<BerkasProps> = (P) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fonts = useFontsReady();
  const ready = useHororAssets();
  const photos = usePhotos();
  const t = P.at ?? frame / fps;
  const B = P.beats;
  const sc = P.panels.find((p) => p.start <= t && t < p.end) ?? (t < B.cut ? P.panels[P.panels.length - 1] : undefined);
  const black = t >= B.cut && t < B.endStart;
  const outro = t >= B.endStart && t < B.fileCard;
  const idx = sc?.lines ?? [];
  const lt = sc ? t - sc.start : 0;
  const d = sc ? Math.max(0.5, sc.end - sc.start) : 1;
  const Dio = sc ? DIORAMA[sc.id] : undefined;
  const isBoard = sc && (BOARD_FOCUS[sc.id] || ((sc.id === "rekonstruksi" || sc.id === "rekonstruksi_papan" || sc.id === "peta") && !idx.some((i) => P.lines[i].langkah)));
  const par = Object.assign({}, ...idx.map((i) => P.lines[i].param ?? {})) as Record<string, unknown>;
  const g = B.glitches.find((x) => t >= x.t && t < x.t + x.d);
  const gs = Math.floor(t * 30);
  const fade = interpolate(lt, [0, 0.35], [0, 1], clamp);
  const k = sc ? P.lines.find((l, i) => idx.includes(i) && l.kartu && t >= l.kartu.t && t < l.kartu.t + 3.4)?.kartu : undefined;
  const st = P.lines.find((l) => l.stempel && t >= l.stempel.t && t < l.stempel.t + 2.2)?.stempel;
  const sub = `${P.seri.toUpperCase()} #${String(P.nomor).padStart(2, "0")} · ${P.title.toUpperCase()}`;
  const endP = { beats: { endStart: B.endStart }, ending: P.ending, mode: "short" } as unknown as Horor3DProps;
  return (
    <AbsoluteFill style={{ background: "#070605" }}>
      {fonts && ready && photos && sc && !black && !outro && t < B.cut ? (
        <AbsoluteFill style={{ opacity: P.at !== undefined ? 1 : fade, filter: g ? "url(#bkrgb)" : undefined, transform: g ? `translateX(${(random(`gx${gs}`) - 0.5) * 30}px)` : undefined }}>
          {isBoard ? (
            <ThreeCanvas key="board" width={width} height={height} shadows camera={{ fov: 30, near: 0.1, far: 120, position: [0, 0, 20] }} gl={{ antialias: true }}>
              <Board P={P} t={t} panelId={sc.id} pStart={sc.start} d={d} idx={idx} />
            </ThreeCanvas>
          ) : Dio ? (
            <AbsoluteFill style={{ background: sceneBg(sc.id, par) }}>
            <ThreeCanvas key="dio" orthographic width={width} height={height} shadows camera={{ zoom: 60, near: 0.1, far: 200, position: [20, 20, 20] }} gl={{ antialias: true }}
              onCreated={({ gl }) => { gl.toneMappingExposure = sceneExpo(sc.id, par); }}>
              <Dio t={t} lt={lt} d={d} P={P} idx={idx} k={sc.k} par={par} />
              <SceneExtras id={sc.id} t={t} P={P} idx={idx} par={par} />
            </ThreeCanvas>
            </AbsoluteFill>
          ) : null}
        </AbsoluteFill>
      ) : null}
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="bkrgb">
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
          <feOffset in="r" dx={12} dy={0} result="r2" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="gb" />
          <feOffset in="gb" dx={-8} dy={0} result="gb2" />
          <feBlend in="r2" in2="gb2" mode="screen" />
        </filter>
        <filter id="grunge"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n" /><feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2.2 1.6" result="m" /><feComposite in="SourceGraphic" in2="m" operator="in" /></filter>
        <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" seed={frame % 7} /><feColorMatrix type="saturate" values="0" /></filter>
      </svg>
      {/* paper grain + vignette over everything (the illustrated look) */}
      <AbsoluteFill style={{ filter: "url(#paper)", opacity: 0.07, mixBlendMode: "overlay" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 48%, rgba(0,0,0,.78) 100%)" }} />
      {g ? Array.from({ length: 4 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: 0, right: 0, top: `${random(`gy${gs}${i}`) * 100}%`, height: 6 + random(`gh${gs}${i}`) * 30, background: i % 2 ? "rgba(224,38,43,.25)" : "rgba(120,200,255,.15)", mixBlendMode: "screen" }} />
      )) : null}
      {!P.cover && sc && t < B.cut ? <BrandTab P={P} /> : null}
      {!P.cover && sc && t < B.cut && par.label ? <PlaceTag text={String(par.label)} lt={lt} /> : null}
      {!P.cover && k ? <TypeCard k={k} t={t} big={sc?.id === "judul_berkas"} sub={k.sub || sub} /> : null}
      {!P.cover && st ? <StampHit s={st} t={t} /> : null}
      {!P.cover && t < B.cut ? <Captions P={P} t={t} /> : null}
      {!P.cover && outro ? <EndCard P={endP} t={t} tall={height > width} /> : null}
      {!P.cover && t >= B.fileCard ? <FileCard P={P} t={t} /> : null}
      {P.cover ? <CoverText P={P} /> : null}
      {P.audio && P.at === undefined ? <Audio src={staticFile(P.audio)} /> : null}
    </AbsoluteFill>
  );
};

// cover for the app (and a thumbnail): a frame of the board + the case title
const CoverText: React.FC<{ P: BerkasProps }> = ({ P }) => (
  <AbsoluteFill>
    <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.75) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0) 62%, rgba(0,0,0,.8) 100%)" }} />
    <BrandTab P={P} />
    <div style={{ position: "absolute", left: 60, right: 60, top: 300, textAlign: "center" }}>
      <div style={{ fontFamily: OSWALD, fontWeight: 700, fontSize: 150, lineHeight: 0.98, color: "#fff", letterSpacing: 2, textShadow: "0 8px 0 #000" }}>{P.title.toUpperCase()}</div>
      <div style={{ display: "inline-block", marginTop: 30, padding: "10px 26px", border: `8px solid ${RED}`, color: RED, fontFamily: OSWALD, fontWeight: 700, fontSize: 64, letterSpacing: 6, transform: "rotate(-6deg)", background: "rgba(0,0,0,.35)" }}>
        {P.seri.toUpperCase()} #{String(P.nomor).padStart(2, "0")}
      </div>
    </div>
  </AbsoluteFill>
);
export const BerkasCover: React.FC<BerkasProps> = (P) => {
  const at = P.at ?? (P.panels.find((p) => p.id === "hook_pendopo") ? (P.panels[0].start + P.panels[0].end) / 2 : 1);
  return <BerkasKasus {...P} at={at} cover />;
};

// the photo on the witness card (who="rusdi": side light, face half in shadow) and the culprit's card (who="pelaku":
// a black silhouette in front of a height chart), rendered as stills for the board
export const portraitSchema = z.object({ who: z.enum(["rusdi", "pelaku"]) });
const PortraitCam: React.FC = () => {
  const { camera } = useThree();
  camera.position.set(0.45, 1.66, 1.45);
  camera.lookAt(0.0, 1.55, 0);
  return null;
};
export const BerkasPortrait: React.FC<z.infer<typeof portraitSchema>> = ({ who }) => {
  const ready = useHororAssets();
  const { width, height } = useVideoConfig();
  const sil = who === "pelaku";
  return (
    <AbsoluteFill style={{ background: sil ? "#9a9890" : "radial-gradient(circle at 70% 35%, #3a3630, #0e0d0c 70%)" }}>
      {sil ? Array.from({ length: 9 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: 0, right: 0, top: `${8 + i * 11}%`, height: 3, background: "rgba(30,30,30,.45)" }}>
          <span style={{ position: "absolute", left: 10, top: -26, fontFamily: ELITE, fontSize: 22, color: "#2a2a2a" }}>{190 - i * 10}</span>
        </div>
      )) : null}
      {ready ? (
        <ThreeCanvas width={width} height={height} camera={{ fov: 30, near: 0.05, far: 20 }} gl={{ antialias: true, alpha: true }}>
          <PortraitCam />
          <ambientLight intensity={sil ? 0.2 : 0.12} color="#9fb0d0" />
          {/* an oil lamp low to one side: half the face in shadow, a cold rim from behind */}
          <directionalLight position={[-1.6, 1.5, -0.6]} color="#ffb26a" intensity={sil ? 0 : 2.8} />
          <directionalLight position={[1.0, 2.2, -1.6]} color="#8fa6ee" intensity={sil ? 0 : 2.2} />
          <Avatar role={sil ? "pelaku" : "rusdi"} clip="m_idle_neutral_01" time={1.2} loop={false} position={[0, 0, 0]} rotation={[0, sil ? 0 : -0.95, 0]}
            pose={sil ? undefined : stoop} look={sil ? { silhouette: true } : { rough: 0.95 }} />
        </ThreeCanvas>
      ) : null}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)" }} />
    </AbsoluteFill>
  );
};
