/* eslint-disable @typescript-eslint/no-explicit-any */
import { AbsoluteFill, Audio, Easing, Img, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadLora } from "@remotion/google-fonts/Lora";
import { loadFont as loadAmiri } from "@remotion/google-fonts/Amiri";
import { z } from "zod";
import { F } from "./theme";
import { LogoBadge } from "./BrandLogo";
import { NUSANTARA, SAMUDRA } from "./dokumenterMap";

// Glitchplay Dokumenter (tools/dokumenter.py): a long 16:9 documentary (±30 min) in the channel's calm paper-cut vector
// style. Every picture is made in code: animated maps of the Indian Ocean and Nusantara, a timeline, ships, ports,
// markets, mosques and towers as architecture, gravestones as evidence close-ups, documents for the written sources.
// ADAB: no prophet, angel or Allah is ever drawn; no wali or ulama is drawn as a figure, silhouette or face (they are
// places, objects, light and text). People are only tiny faceless silhouettes in dark colours (never white robes).
// Legends are labelled on screen (props.lines[].tag). Captions sit in the lower third, word-synced from Whisper.

const { fontFamily: LORA } = loadLora("normal", { weights: ["500", "700"], subsets: ["latin"] });
const { fontFamily: AMIRI } = loadAmiri("normal", { weights: ["400"], subsets: ["arabic", "latin"] });
const SANS = `${F.sans}, ${AMIRI}`;

const W = 1920;
const H = 1080;
const GOLD = "#e9b949";
const CREAM = "#f3e7cc";
const NAVY = "#0b1626";
const INK = "#171019";
export const DOK_CLICK_AT = 3.4;
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = { ...clamp, easing: Easing.bezier(0.33, 0, 0.2, 1) } as const;

// ---------------------------------------------------------------- props
const word = z.object({ w: z.string(), s: z.number(), e: z.number() });
export const dokSchema = z.object({
  audio: z.string().nullable(),
  total: z.number(),
  title: z.string(),
  seri: z.string(),
  chapters: z.array(z.object({ no: z.number(), judul: z.string(), t: z.number(), d: z.number(), judul_film: z.boolean().optional() })),
  scenes: z.array(z.object({ id: z.string(), p: z.any(), start: z.number(), end: z.number(), k: z.number(), lines: z.array(z.number()), bab: z.number() })),
  lines: z.array(z.object({
    text: z.string(), start: z.number(), end: z.number(), bab: z.number(),
    caps: z.array(z.object({ s: z.number(), e: z.number(), w: z.array(word) })),
    tahun: z.string().optional(), tahun_sub: z.string().optional(), angka: z.any().optional(), sumber_layar: z.string().optional(), tag: z.string().optional(),
  })),
  beats: z.object({ cut: z.number(), endStart: z.number(), fileCard: z.number() }),
  ending: z.object({ big: z.string(), sub: z.string().optional(), channel: z.string().optional() }),
  thumb: z.any().optional(),
});
export type DokProps = z.infer<typeof dokSchema>;
type S = { t: number; lt: number; d: number; p: any; k: number };

// ---------------------------------------------------------------- palette by time of day
type Sky = { top: string; mid: string; low: string; sea: [string, string]; ink: string; far: string; sun: string | null; sunY: number; stars: boolean };
const SKY: Record<string, Sky> = {
  pagi: { top: "#7fb6d2", mid: "#e9d6b4", low: "#f5c88f", sea: ["#3f7f93", "#1f4d5e"], ink: "#24303a", far: "#6f8f9a", sun: "#fff1c9", sunY: 330, stars: false },
  siang: { top: "#4f9cc8", mid: "#a6d0e2", low: "#efe5c9", sea: ["#2f86a0", "#195a70"], ink: "#22313a", far: "#7aa4b0", sun: "#fffbe8", sunY: 170, stars: false },
  senja: { top: "#232a55", mid: "#c26f58", low: "#f3bf78", sea: ["#6a4a5e", "#2a2440"], ink: "#1a1222", far: "#5a3a52", sun: "#ffd58a", sunY: 560, stars: false },
  fajar: { top: "#1b2550", mid: "#86668a", low: "#f0b08a", sea: ["#4a4a6a", "#202848"], ink: "#151a2e", far: "#4c4766", sun: "#ffcf9a", sunY: 600, stars: true },
  malam: { top: "#050a18", mid: "#0f1b38", low: "#1c2a4d", sea: ["#13244a", "#0a1430"], ink: "#05070f", far: "#18264a", sun: null, sunY: 0, stars: true },
};
const sky = (w?: string) => SKY[w || "senja"] || SKY.senja;

// ---------------------------------------------------------------- small drawing kit
const Grad: React.FC<{ id: string; a: string; b: string; c?: string; x2?: number; y2?: number }> = ({ id, a, b, c, x2 = 0, y2 = 1 }) => (
  <linearGradient id={id} x1="0" y1="0" x2={x2} y2={y2}>
    <stop offset="0" stopColor={a} />
    {c ? <stop offset="0.55" stopColor={b} /> : null}
    <stop offset="1" stopColor={c || b} />
  </linearGradient>
);

const Backdrop: React.FC<{ s: Sky; id: string; t: number; horizon?: number }> = ({ s, id, t, horizon = 700 }) => (
  <>
    <defs>
      <Grad id={`${id}-sky`} a={s.top} b={s.mid} c={s.low} />
      <radialGradient id={`${id}-sun`}><stop offset="0" stopColor={s.sun || "#fff"} stopOpacity="1" /><stop offset="0.25" stopColor={s.sun || "#fff"} stopOpacity="0.55" /><stop offset="1" stopColor={s.sun || "#fff"} stopOpacity="0" /></radialGradient>
    </defs>
    <rect width={W} height={H} fill={`url(#${id}-sky)`} />
    {s.stars ? <Stars n={90} seed={id} t={t} h={horizon - 120} /> : null}
    {s.sun ? <circle cx={1380} cy={s.sunY} r={260} fill={`url(#${id}-sun)`} /> : <Moon x={1500} y={190} />}
    {s.sun ? <circle cx={1380} cy={s.sunY} r={52} fill={s.sun} opacity={0.95} /> : null}
  </>
);

const Stars: React.FC<{ n: number; seed: string; t: number; h?: number }> = ({ n, seed, t, h = 600 }) => (
  <>
    {Array.from({ length: n }).map((_, i) => (
      <circle key={i} cx={random(`${seed}x${i}`) * W} cy={random(`${seed}y${i}`) * h} r={0.9 + random(`${seed}r${i}`) * 1.8}
        fill="#fff6dc" opacity={0.35 + 0.45 * Math.abs(Math.sin(t * (0.4 + random(`${seed}t${i}`)) + i))} />
    ))}
  </>
);

const Moon: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g>
    <circle cx={x} cy={y} r={160} fill="#fff4cf" opacity={0.06} />
    <circle cx={x} cy={y} r={46} fill="#fbf1d0" />
    <circle cx={x + 18} cy={y - 10} r={42} fill="#0f1b38" opacity={0.92} />
  </g>
);

/** paper-cut hills: a rolling band with a darker lip for depth (no filters: cheap at 1080p) */
const Hills: React.FC<{ y: number; c: string; amp: number; seed: number; shift?: number }> = ({ y, c, amp, seed, shift = 0 }) => {
  const pts = Array.from({ length: 41 }).map((_, i) => {
    const x = -100 + i * 52 + shift;
    return `L ${x} ${(y + Math.sin(i * 0.35 + seed) * amp + Math.sin(i * 0.13 + seed * 2) * amp * 0.7).toFixed(1)}`;
  });
  return (
    <g>
      <path d={`M -100 ${H + 10} ${pts.join(" ")} L ${W + 200} ${H + 10} Z`} fill="#000" opacity={0.18} transform="translate(0 -8)" />
      <path d={`M -100 ${H + 10} ${pts.join(" ")} L ${W + 200} ${H + 10} Z`} fill={c} />
    </g>
  );
};

const Sea: React.FC<{ y: number; s: Sky; t: number; sun?: boolean }> = ({ y, s, t, sun = true }) => (
  <g>
    <rect x={0} y={y} width={W} height={H - y} fill={s.sea[1]} />
    <rect x={0} y={y} width={W} height={60} fill={s.sea[0]} opacity={0.9} />
    {s.sun && sun ? <rect x={1340} y={y} width={80} height={H - y} fill={s.sun} opacity={0.12} /> : null}
    {Array.from({ length: 22 }).map((_, i) => {
      const yy = y + 14 + i * i * 0.9 + i * 6;
      const sp = 14 + i * 3;
      const off = ((t * sp + i * 137) % 260) - 130;
      return <path key={i} d={`M ${-200 + off} ${yy} ${Array.from({ length: 12 }).map((__, j) => `q 60 ${-4 - i * 0.2} 120 0 t 120 0`).join(" ")}`}
        stroke={s.sun ? "#fff7e0" : "#9fb4e0"} strokeOpacity={0.08 + i * 0.006} strokeWidth={1.5 + i * 0.15} fill="none" />;
    })}
    {s.sun && sun ? Array.from({ length: 8 }).map((_, i) => (
      <rect key={`g${i}`} x={1350 + Math.sin(t * 1.3 + i) * 30 - i * 4} y={y + 20 + i * 38} width={60 + i * 10} height={3} fill={s.sun!} opacity={0.35 - i * 0.03} />
    )) : null}
  </g>
);

const Palm: React.FC<{ x: number; y: number; s?: number; c: string; t: number }> = ({ x, y, s = 1, c, t }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -8 0 C -14 -110 0 -230 22 -330 L 34 -328 C 16 -230 6 -110 10 0 Z" fill={c} />
    <g transform={`translate(28 -332) rotate(${Math.sin(t * 0.9 + x) * 4})`}>
      {[-150, -120, -80, -40, -10, 20].map((a) => <path key={a} d="M 0 0 C 50 -34 110 -26 160 24 C 110 -2 50 -8 0 8 Z" fill={c} transform={`rotate(${a})`} />)}
    </g>
  </g>
);

const Tree: React.FC<{ x: number; y: number; s?: number; c: string }> = ({ x, y, s = 1, c }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={-8} y={-120} width={16} height={120} fill={c} />
    <circle cx={0} cy={-150} r={70} fill={c} />
    <circle cx={-50} cy={-120} r={48} fill={c} />
    <circle cx={52} cy={-125} r={50} fill={c} />
  </g>
);

const Kamboja: React.FC<{ x: number; y: number; s?: number; c: string; flower?: string }> = ({ x, y, s = 1, c, flower = "#f6e3c0" }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -10 0 C -14 -60 -40 -100 -90 -140 M -6 -40 C 10 -90 40 -120 80 -150 M -8 -70 C -6 -120 0 -160 10 -200" stroke={c} strokeWidth={16} fill="none" strokeLinecap="round" />
    {[[-90, -150], [80, -160], [10, -210], [-40, -110], [40, -120]].map(([fx, fy], i) => (
      <g key={i}>
        {[-40, -10, 20, 50].map((a) => <ellipse key={a} cx={fx} cy={fy} rx={44} ry={13} fill={c} transform={`rotate(${a} ${fx} ${fy})`} />)}
        {i % 2 === 0 ? <g transform={`translate(${fx + 14} ${fy - 18})`} opacity={0.75}>{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx={0} cy={-7} rx={4} ry={7} fill={flower} transform={`rotate(${a})`} />)}</g> : null}
      </g>
    ))}
  </g>
);

const Birds: React.FC<{ t: number; n?: number; y?: number; c?: string }> = ({ t, n = 6, y = 260, c = "#1b1b26" }) => (
  <>
    {Array.from({ length: n }).map((_, i) => {
      const x = ((t * (40 + i * 6) + i * 220) % (W + 300)) - 150;
      const f = Math.sin(t * 6 + i) * 8;
      return <path key={i} d={`M ${x - 16} ${y + i * 18 + f * 0.3} q 8 ${-8 - f} 16 0 q 8 ${-8 - f} 16 0`} stroke={c} strokeWidth={3} fill="none" />;
    })}
  </>
);

/** a tiny faceless person, dark clothes; kind: plain | sack (carries a sack) | pole (pikulan with two baskets) */
const Orang: React.FC<{ x: number; y: number; s?: number; c: string; kind?: "plain" | "sack" | "pole"; t: number; walk?: number }> = ({ x, y, s = 1, c, kind = "plain", t, walk = 0 }) => {
  const bob = walk ? Math.abs(Math.sin(t * 5 + x)) * 3 : 0;
  return (
    <g transform={`translate(${x + walk * t} ${y - bob}) scale(${s})`}>
      <path d="M -13 0 L -9 -48 C -8 -58 8 -58 9 -48 L 13 0 Z" fill={c} />
      <circle cx={0} cy={-66} r={10} fill={c} />
      <path d="M -11 -72 C -8 -82 8 -82 11 -72 Z" fill={c} />
      {kind === "sack" ? <ellipse cx={14} cy={-58} rx={16} ry={12} fill={c} /> : null}
      {kind === "pole" ? <g><path d="M -40 -56 L 40 -56" stroke={c} strokeWidth={3} /><path d="M -46 -56 l -6 26 h 20 z M 46 -56 l 6 26 h -20 z" fill={c} /></g> : null}
    </g>
  );
};

const Crowd: React.FC<{ y: number; n: number; seed: string; c: string; t: number; s?: number; x0?: number; x1?: number }> = ({ y, n, seed, c, t, s = 1, x0 = 80, x1 = 1840 }) => (
  <>
    {Array.from({ length: n }).map((_, i) => {
      const kind = (["plain", "sack", "pole", "plain"] as const)[Math.floor(random(`${seed}k${i}`) * 4)];
      const dir = random(`${seed}d${i}`) > 0.5 ? 1 : -1;
      const sp = 6 + random(`${seed}v${i}`) * 10;
      const span = x1 - x0;
      const x = x0 + ((random(`${seed}x${i}`) * span + dir * sp * t) % span + span) % span;
      return <Orang key={i} x={x} y={y + random(`${seed}y${i}`) * 26} s={s * (0.85 + random(`${seed}s${i}`) * 0.3)} c={c} kind={kind} t={t} walk={0.0001} />;
    })}
  </>
);

/** ships: dhow (lateen sails, Arab/Persian/Indian), jong (Nusantara, slanted rectangular sails), junk (battened, Chinese) */
const Ship: React.FC<{ x: number; y: number; s?: number; kind: "dhow" | "jong" | "junk"; c: string; sail: string; t: number; lamp?: boolean }> = ({ x, y, s = 1, kind, c, sail, t, lamp }) => {
  const rock = Math.sin(t * 1.2 + x * 0.01) * 2.2;
  const bob = Math.sin(t * 1.5 + x * 0.02) * 6;
  return (
    <g transform={`translate(${x} ${y + bob}) scale(${s}) rotate(${rock})`}>
      {kind === "dhow" ? (
        <>
          <path d="M -230 -20 C -150 40 150 40 250 -40 L 200 -40 C 120 -10 -120 -10 -200 -30 Z" fill={c} />
          <path d="M -200 -30 L 220 -40 L 205 -20 L -185 -14 Z" fill={c} opacity={0.8} />
          <path d="M -10 -30 L 0 -330" stroke={c} strokeWidth={8} />
          <path d="M -120 -60 Q 30 -380 150 -330 L 0 -60 Z" fill={sail} />
          <path d="M 120 -40 L 126 -230" stroke={c} strokeWidth={6} />
          <path d="M 60 -60 Q 160 -260 230 -220 L 124 -60 Z" fill={sail} opacity={0.92} />
        </>
      ) : kind === "jong" ? (
        <>
          <path d="M -300 -30 C -200 50 200 50 310 -40 L 270 -60 C 160 -20 -160 -20 -270 -50 Z" fill={c} />
          <rect x={-180} y={-90} width={160} height={50} fill={c} opacity={0.85} />
          {[-120, 40, 170].map((mx, i) => (
            <g key={i}>
              <path d={`M ${mx} -40 L ${mx + 6} ${-320 + i * 40}`} stroke={c} strokeWidth={7} />
              <path d={`M ${mx - 70} ${-90} L ${mx + 70} ${-70} L ${mx + 50} ${-300 + i * 40} L ${mx - 60} ${-280 + i * 40} Z`} fill={sail} opacity={0.95 - i * 0.05} />
            </g>
          ))}
        </>
      ) : (
        <>
          <path d="M -280 -60 C -200 40 200 40 290 -70 L 250 -70 C 150 -30 -150 -30 -250 -70 Z" fill={c} />
          <path d="M -280 -60 L -300 -120 L -230 -80 Z M 290 -70 L 320 -140 L 250 -80 Z" fill={c} />
          {[-90, 70].map((mx, i) => (
            <g key={i}>
              <path d={`M ${mx} -50 L ${mx} ${-360 + i * 50}`} stroke={c} strokeWidth={8} />
              <path d={`M ${mx - 90} -80 L ${mx + 70} -80 L ${mx + 60} ${-340 + i * 50} L ${mx - 70} ${-330 + i * 50} Z`} fill={sail} />
              {Array.from({ length: 6 }).map((_, j) => <path key={j} d={`M ${mx - 88 + j} ${-110 - j * 40 + i * 6} L ${mx + 68 - j} ${-110 - j * 40 + i * 6}`} stroke={c} strokeWidth={3} opacity={0.6} />)}
            </g>
          ))}
        </>
      )}
      {lamp ? <circle cx={120} cy={-60} r={30} fill="#ffcf7a" opacity={0.25 + 0.08 * Math.sin(t * 3)} /> : null}
      {lamp ? <circle cx={120} cy={-60} r={7} fill="#ffe2a0" /> : null}
    </g>
  );
};

/** grain from a static texture (cheaper than an SVG filter on every frame) */
const Grain: React.FC = () => {
  const f = useCurrentFrame();
  return <Img src={staticFile("_render/horor-grain.png")} style={{ position: "absolute", inset: -40, width: W + 80, height: H + 80, opacity: 0.05, mixBlendMode: "overlay",
    transform: `translate(${(random(`gx${f}`) - 0.5) * 40}px, ${(random(`gy${f}`) - 0.5) * 40}px)` }} />;
};

/** abstract script lines (never real letters: no invented inscription is ever shown as real) */
const Script: React.FC<{ x: number; y: number; w: number; rows: number; c: string; gap?: number; seed: string; sw?: number; o?: number }> = ({ x, y, w, rows, c, gap = 34, seed, sw = 4, o = 0.85 }) => (
  <g opacity={o}>
    {Array.from({ length: rows }).map((_, r) => {
      let d = `M ${x + w} ${y + r * gap}`;
      let xx = x + w;
      let k = 0;
      while (xx > x + 10) {
        const step = 14 + random(`${seed}${r}${k}`) * 26;
        const up = random(`${seed}u${r}${k}`) > 0.6 ? -(10 + random(`${seed}h${r}${k}`) * 14) : 0;
        d += ` q ${-step / 2} ${up - 6} ${-step} 0`;
        if (up) d += ` m 0 0 l 0 ${up} m 0 ${-up}`;
        xx -= step;
        k++;
      }
      return <path key={r} d={d} stroke={c} strokeWidth={sw} fill="none" strokeLinecap="round" />;
    })}
  </g>
);

const Label: React.FC<{ x: number; y: number; text: string; lt: number; at?: number; size?: number; anchor?: "start" | "middle" | "end" }> = ({ x, y, text, lt, at = 0.6, size = 30, anchor = "start" }) => {
  const o = interpolate(lt, [at, at + 0.5], [0, 1], clamp);
  const w = text.length * size * 0.56 + 40;
  const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
  return (
    <g opacity={o} transform={`translate(0 ${(1 - o) * 12})`}>
      <rect x={x0} y={y - size - 6} width={w} height={size + 24} rx={(size + 24) / 2} fill="#0b1626" opacity={0.78} />
      <rect x={x0} y={y - size - 6} width={w} height={size + 24} rx={(size + 24) / 2} fill="none" stroke={GOLD} strokeOpacity={0.55} strokeWidth={2} />
      <text x={x0 + w / 2} y={y + 3} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={size} fill={CREAM}>{text}</text>
    </g>
  );
};

const LightBeam: React.FC<{ x: number; y: number; t: number; o?: number }> = ({ x, y, t, o = 1 }) => (
  <g opacity={o}>
    <defs>
      <linearGradient id="beam" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stopColor="#fff2c4" stopOpacity="0.55" /><stop offset="1" stopColor="#fff2c4" stopOpacity="0" /></linearGradient>
    </defs>
    <path d={`M ${x - 140} -40 L ${x + 60} -40 L ${x + 330} ${y} L ${x - 60} ${y} Z`} fill="url(#beam)" opacity={0.75 + 0.1 * Math.sin(t * 0.7)} />
    {Array.from({ length: 26 }).map((_, i) => {
      const px = x - 60 + random(`m${i}`) * 300 + Math.sin(t * 0.3 + i) * 20;
      const py = ((random(`n${i}`) * y + t * (8 + i % 5)) % y);
      return <circle key={i} cx={px + py * 0.35} cy={py} r={1.5 + random(`r${i}`) * 2} fill="#fff4d0" opacity={0.25 + 0.3 * Math.abs(Math.sin(t + i))} />;
    })}
  </g>
);

// ---------------------------------------------------------------- maps
type Proj = { lon: number; lat: number; k: number; s: number; W: number; H: number };
const ll = (P: Proj, lon: number, lat: number): [number, number] => [P.W / 2 + (lon - P.lon) * P.k * P.s, P.H / 2 - (lat - P.lat) * P.s];

const PLACES: Record<string, [number, number, string]> = {
  barus: [98.4, 2.0, "Barus"], perlak: [97.9, 4.8, "Perlak"], pasai: [97.15, 5.15, "Samudera Pasai"], aceh: [95.35, 5.55, "Aceh"],
  malaka: [102.25, 2.2, "Malaka"], tuban: [112.05, -6.9, "Tuban"], gresik: [112.65, -7.16, "Gresik"], giri: [112.6, -7.2, "Giri"],
  surabaya: [112.75, -7.27, "Surabaya (Ampel)"], lamongan: [112.4, -6.87, "Lamongan (Drajat)"], demak: [110.64, -6.89, "Demak"], kudus: [110.84, -6.8, "Kudus"],
  muria: [110.95, -6.6, "Muria"], cirebon: [108.55, -6.73, "Cirebon"], banten: [106.15, -6.03, "Banten"], trowulan: [112.38, -7.56, "Trowulan (Troloyo)"],
  mataram: [110.4, -7.83, "Mataram"], ternate: [127.37, 0.79, "Ternate"], tidore: [127.42, 0.68, "Tidore"], gowa: [119.43, -5.2, "Gowa-Tallo"],
  minangkabau: [100.6, -0.47, "Minangkabau"], luwu: [120.2, -3.0, "Luwu"], tiro: [120.3, -5.45, "Tiro (Bulukumba)"], palembang: [104.75, -2.98, "Palembang"],
};
const FOKUS: Record<string, [number, number, number]> = {
  semua: [117, -1.25, 1], sumatra: [100.5, 1.2, 2.0], selat: [100.6, 2.8, 2.7], jawa: [110.3, -7.0, 2.4], timur: [123.2, -2.4, 1.9],
};

const Pin: React.FC<{ x: number; y: number; label: string; lt: number; at: number; z: number; wali?: boolean; dx?: number }> = ({ x, y, label, lt, at, z, wali, dx = 0 }) => {
  const o = interpolate(lt, [at, at + 0.4], [0, 1], clamp);
  const pulse = ((lt - at) % 2.2) / 2.2;
  const r = 9 / z;
  const fs = 30 / z;
  return (
    <g opacity={o}>
      <circle cx={x} cy={y} r={r * (1.5 + pulse * 3.5)} fill="none" stroke={GOLD} strokeWidth={2.5 / z} opacity={(1 - pulse) * 0.8} />
      {wali ? <path d={`M ${x} ${y - r * 2.2} l ${r * 1.3} ${r * 1.3} l ${-r * 1.3} ${r * 1.3} l ${-r * 1.3} ${-r * 1.3} Z`} fill={GOLD} stroke={NAVY} strokeWidth={2 / z} />
        : <circle cx={x} cy={y} r={r} fill={GOLD} stroke={NAVY} strokeWidth={3 / z} />}
      <g transform={`translate(${x + 16 / z + dx / z} ${y - 10 / z})`}>
        <rect x={-6 / z} y={-fs * 0.95} width={(label.length * fs * 0.56 + 16 / z)} height={fs * 1.35} rx={6 / z} fill={NAVY} opacity={0.72} />
        <text x={2 / z} y={0} fontFamily={SANS} fontWeight={700} fontSize={fs} fill={CREAM}>{label}</text>
      </g>
    </g>
  );
};

const Route: React.FC<{ pts: [number, number][]; lt: number; at: number; c: string; z?: number; dur?: number; ship?: boolean; dim?: number }> = ({ pts, lt, at, c, z = 1, dur = 2.2, ship, dim = 1 }) => {
  const d = pts.map((p, i) => `${i ? "L" : "M"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const draw = interpolate(lt, [at, at + dur], [0, 1], ease);
  // ship position along the route (loops after drawing)
  const loop = lt > at + dur ? ((lt - at - dur) / Math.max(6, len / 90)) % 1 : draw;
  let rem = loop * len;
  let sx = pts[0][0], sy = pts[0][1], ang = 0;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (rem <= seg) {
      const f = seg ? rem / seg : 0;
      sx = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f;
      sy = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
      ang = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
      break;
    }
    rem -= seg;
  }
  return (
    <g opacity={dim}>
      <path d={d} fill="none" stroke={c} strokeWidth={12 / z} strokeOpacity={0.22} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
      <path d={d} fill="none" stroke={c} strokeWidth={4 / z} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - draw)} />
      {draw >= 1 ? <path d={d} fill="none" stroke="#fff6dc" strokeWidth={2 / z} strokeOpacity={0.5} strokeDasharray={`${10 / z} ${26 / z}`} strokeDashoffset={-lt * 40 / z} /> : null}
      {ship && draw > 0.02 ? (
        <g transform={`translate(${sx} ${sy}) rotate(${(ang * 180) / Math.PI}) scale(${1 / z})`}>
          <path d="M -16 -6 L 14 -6 L 20 0 L 14 6 L -16 6 Z" fill={CREAM} stroke={NAVY} strokeWidth={2} />
          <path d="M -4 -6 L 4 -26 L 8 -6 Z" fill={c} transform="rotate(90)" />
        </g>
      ) : null}
    </g>
  );
};

const LAND = "#c9b48a";
const LAND_DARK = "#8a7650";
const MapBase: React.FC<{ d: string; id: string; z: number; glow?: number }> = ({ d, id, z, glow = 0 }) => (
  <>
    <defs>
      <radialGradient id={`${id}-sea`} cx="0.5" cy="0.45" r="0.8"><stop offset="0" stopColor="#1d4660" /><stop offset="1" stopColor="#0a1a2c" /></radialGradient>
      <pattern id={`${id}-grid`} width="120" height="120" patternUnits="userSpaceOnUse"><path d="M 120 0 L 0 0 0 120" fill="none" stroke="#e9d7a8" strokeOpacity="0.06" strokeWidth="2" /></pattern>
    </defs>
    <rect x={-W} y={-H} width={W * 3} height={H * 3} fill={`url(#${id}-sea)`} />
    <rect x={-W} y={-H} width={W * 3} height={H * 3} fill={`url(#${id}-grid)`} />
    <path d={d} fill="#000" opacity={0.25} transform={`translate(${6 / z} ${8 / z})`} />
    <path d={d} fill={LAND} stroke={LAND_DARK} strokeWidth={2.2 / z} />
    {glow > 0 ? <path d={d} fill={GOLD} opacity={0.22 * glow} stroke={GOLD} strokeWidth={5 / z} strokeOpacity={0.8 * glow} /> : null}
  </>
);

const ROUTES: Record<string, { c: string; label: string; at: [number, number]; pts: [number, number][] }> = {
  arab: { c: "#e9b949", label: "Arab", at: [41, 22], pts: [[39.2, 21.5], [42.5, 15.5], [45, 12.6], [52, 13], [62, 13.5], [72, 12], [75.6, 11.2], [79, 6.8], [81.5, 5.6], [90, 5.8], [95.5, 5.6], [97.2, 5.3], [100.3, 3.6], [102.2, 2.2]] },
  persia: { c: "#e07a5f", label: "Persia", at: [53, 30], pts: [[52.6, 27.6], [56.4, 26.6], [58.5, 24.5], [61, 22.5], [66.5, 21], [72.6, 16.5], [75.6, 11.2], [79, 6.8], [81.5, 5.6], [90, 5.8], [95.5, 5.6], [97.2, 5.3], [100.3, 3.6], [102.2, 2.2]] },
  gujarat: { c: "#81b29a", label: "Gujarat", at: [71, 24.5], pts: [[72.6, 22.3], [70.5, 20], [72.6, 16.5], [75.6, 11.2], [79, 6.8], [81.5, 5.6], [90, 5.8], [95.5, 5.6], [97.2, 5.3], [100.3, 3.6], [102.2, 2.2], [105, 0], [107, -4.5], [112.6, -6.9]] },
  cina: { c: "#c77dff", label: "Cina", at: [114, 27.5], pts: [[118.6, 24.9], [116, 22.6], [113.3, 21.7], [111, 17], [109.5, 12], [106.5, 8], [104.6, 3.5], [102.2, 2.2], [105, 0], [107, -4.5], [112.6, -6.9]] },
  battuta: { c: "#f2cc8f", label: "Ibnu Battuta", at: [70, 6], pts: [[75.6, 11.2], [73.5, 4.2], [79.8, 6.9], [81.5, 5.6], [90, 5.8], [95.5, 5.6], [97.2, 5.3], [100.3, 3.6], [102.2, 2.2], [104.6, 3.5], [106.5, 8], [109.5, 12], [111, 17], [113.3, 21.7], [116, 22.6], [118.6, 24.9]] },
};

const PLACES_S: Record<string, [number, number, string]> = {
  kashan: [51.45, 33.98, "Kashan (Persia)"], samarkand: [66.97, 39.65, "Samarkand"], maghrib: [27, 31.5, "← Maghrib (Afrika Utara)"],
  champa: [108.3, 13.8, "Champa"], kilwa: [39.5, -8.9, "Kilwa (Afrika Timur)"], pasai: [97.15, 5.15, "Samudera Pasai"], cambay: [72.6, 22.3, "Cambay (Gujarat)"], gresik: [112.65, -7.16, "Gresik"], mekkah: [39.83, 21.42, "Mekkah"],
};
const PetaSamudra: React.FC<S> = ({ lt, d, p, k }) => {
  const P = SAMUDRA.proj as Proj;
  const routes: string[] = p.rute || [];
  const sorot: string | undefined = p.sorot;
  const z = interpolate(lt, [0, d], [1.0, 1.08], clamp);
  const cam = sorot && ROUTES[sorot] ? ll(P, ...ROUTES[sorot].at) : [W / 2, H / 2];
  const fx = interpolate(lt, [0, 2], [W / 2, (W / 2) * 0.7 + cam[0] * 0.3], ease);
  const fy = interpolate(lt, [0, 2], [H / 2, (H / 2) * 0.7 + cam[1] * 0.3], ease);
  const stag = p.cepat ? 0.25 : 0.9;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <g transform={`translate(${W / 2} ${H / 2}) scale(${z}) translate(${-fx} ${-fy})`}>
        <MapBase d={SAMUDRA.d} id={`ps${k}`} z={z} />
        {[["Samudra Hindia", 78, -4], ["Laut Arab", 63, 15], ["Teluk Benggala", 88.5, 14.5], ["Laut Cina Selatan", 113, 12]].map(([n, lo, la]) => {
          const [x, y] = ll(P, lo as number, la as number);
          return <text key={n as string} x={x} y={y} textAnchor="middle" fontFamily={LORA} fontStyle="italic" fontSize={30} fill="#cfe3ea" opacity={0.45}>{n}</text>;
        })}
        {routes.map((r, i) => {
          const R = ROUTES[r];
          if (!R) return null;
          const dim = sorot && sorot !== r ? 0.35 : 1;
          return <Route key={r} pts={R.pts.map(([lo, la]) => ll(P, lo, la))} lt={lt} at={0.3 + i * stag} c={R.c} z={z} dur={p.cepat ? 1.1 : 2.4} ship={p.kapal || !p.cepat} dim={dim} />;
        })}
        {routes.map((r, i) => {
          const R = ROUTES[r];
          if (!R) return null;
          const [x, y] = ll(P, ...R.at);
          const on = interpolate(lt, [0.4 + i * stag, 0.9 + i * stag], [0, 1], clamp);
          const big = sorot === r ? 1.35 : 1;
          return (
            <g key={`l${r}`} opacity={on * (sorot && sorot !== r ? 0.5 : 1)} transform={`translate(${x} ${y}) scale(${big})`}>
              <rect x={-90} y={-30} width={180} height={50} rx={25} fill={NAVY} opacity={0.82} />
              <rect x={-90} y={-30} width={180} height={50} rx={25} fill="none" stroke={R.c} strokeWidth={3} />
              <text x={0} y={6} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={26} fill={CREAM}>{R.label}</text>
            </g>
          );
        })}
        {(() => {
          const [nx, ny] = ll(P, 110, -4);
          const on = interpolate(lt, [0.2, 0.8], [0, 1], clamp);
          return <g opacity={on}><circle cx={nx} cy={ny} r={150} fill={GOLD} opacity={0.08} /><text x={nx} y={ny + 120} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={40} fill={GOLD}>Nusantara</text></g>;
        })()}
        {(p.titik || []).map((id: string, i: number) => {
          const pl = PLACES_S[id];
          if (!pl) return null;
          const [x, y] = ll(P, pl[0], pl[1]);
          return <Pin key={id} x={x} y={y} label={pl[2]} lt={lt} at={0.5 + i * 0.6} z={z} />;
        })}
        {p.laut ? <text x={W / 2} y={H - 120} textAnchor="middle" fontFamily={LORA} fontStyle="italic" fontSize={38} fill={CREAM} opacity={interpolate(lt, [0.5, 1.5], [0, 0.8], clamp)}>Jalur laut sutra · jalur rempah</text> : null}
      </g>
    </svg>
  );
};

const PetaNusantara: React.FC<S> = ({ lt, d, p, k }) => {
  const P = NUSANTARA.proj as Proj;
  const titik: string[] = p.titik || [];
  const [clo, cla, zf] = FOKUS[p.fokus || "semua"] || FOKUS.semua;
  const [tx, ty] = ll(P, clo, cla);
  const z = interpolate(lt, [0, 2.2], [zf * 0.82, zf], ease) * interpolate(lt, [2.2, Math.max(2.3, d)], [1, 1.05], clamp);
  const fx = interpolate(lt, [0, 2.2], [W / 2 * 0.4 + tx * 0.6, tx], ease);
  const fy = interpolate(lt, [0, 2.2], [H / 2 * 0.4 + ty * 0.6, ty], ease);
  const stag = Math.min(0.7, Math.max(0.25, (d - 2) / Math.max(1, titik.length)));
  const glow = p.nyala ? interpolate(lt, [0.3, 1.6], [0, 1], clamp) * (0.75 + 0.25 * Math.sin(lt * 1.5)) : 0;
  const rutes: [string, string][] = p.rute || [];
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <g transform={`translate(${W / 2} ${H / 2}) scale(${z}) translate(${-fx} ${-fy})`}>
        <MapBase d={NUSANTARA.d} id={`pn${k}`} z={z} glow={glow} />
        {[["Samudra Hindia", 100, -9.5], ["Laut Jawa", 111, -5], ["Selat Malaka", 99.6, 3.9], ["Laut Banda", 127, -5.5], ["Laut Cina Selatan", 111, 6.5]].map(([n, lo, la]) => {
          const [x, y] = ll(P, lo as number, la as number);
          return <text key={n as string} x={x} y={y} textAnchor="middle" fontFamily={LORA} fontStyle="italic" fontSize={26 / Math.sqrt(z)} fill="#cfe3ea" opacity={0.4}>{n}</text>;
        })}
        {rutes.map(([a, b], i) => {
          if (!PLACES[a] || !PLACES[b]) return null;
          const A = ll(P, PLACES[a][0], PLACES[a][1]);
          const B = ll(P, PLACES[b][0], PLACES[b][1]);
          const mid: [number, number] = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - Math.hypot(B[0] - A[0], B[1] - A[1]) * 0.12];
          const pts: [number, number][] = Array.from({ length: 13 }).map((_, j) => {
            const u = j / 12;
            return [(1 - u) * (1 - u) * A[0] + 2 * (1 - u) * u * mid[0] + u * u * B[0], (1 - u) * (1 - u) * A[1] + 2 * (1 - u) * u * mid[1] + u * u * B[1]];
          });
          return <Route key={i} pts={pts} lt={lt} at={0.8 + i * 0.7} c={GOLD} z={z} dur={1.8} ship />;
        })}
        {titik.map((id, i) => {
          const pl = PLACES[id];
          if (!pl) return null;
          const [x, y] = ll(P, pl[0], pl[1]);
          const dx = id === "giri" ? -220 : id === "tidore" ? 0 : 0;
          const dy = id === "tidore" ? 34 / z : id === "giri" ? -26 / z : 0;
          return <Pin key={id} x={x} y={y + dy} label={pl[2]} lt={lt} at={0.6 + i * stag} z={z} wali={p.wali} dx={dx} />;
        })}
      </g>
    </svg>
  );
};

// ---------------------------------------------------------------- timeline
const EVENTS: { y: number; t: string; s: string; jawa?: boolean }[] = [
  { y: 674, t: "674", s: "Catatan Cina: permukiman Arab" },
  { y: 1082, t: "±1082", s: "Nisan Leran, Gresik", jawa: true },
  { y: 1292, t: "1292", s: "Marco Polo di Perlak" },
  { y: 1297, t: "1297", s: "Nisan Malik as-Saleh" },
  { y: 1345, t: "1345", s: "Ibnu Battuta di Pasai" },
  { y: 1376, t: "1376", s: "Nisan Troloyo", jawa: true },
  { y: 1419, t: "1419", s: "Maulana Malik Ibrahim", jawa: true },
  { y: 1479, t: "±1479", s: "Masjid Agung Demak", jawa: true },
  { y: 1511, t: "1511", s: "Malaka direbut Portugis" },
  { y: 1526, t: "±1526", s: "Islam di Banten", jawa: true },
  { y: 1605, t: "1605", s: "Gowa-Tallo memeluk Islam" },
  { y: 1633, t: "1633", s: "Kalender Jawa Sultan Agung", jawa: true },
];
const GarisWaktu: React.FC<S> = ({ lt, d, p, t }) => {
  const upto: number = p.sampai || 0;
  const all = upto === 0 || upto === 99;
  const EV: typeof EVENTS = p.peristiwa || EVENTS;
  const ev = EV.filter((e) => all || e.y <= upto);
  const x0 = 170, x1 = 1750, yb = 560;
  const step = EV.length > 1 ? (x1 - x0) / (EV.length - 1) : 0;
  const draw = interpolate(lt, [0.2, 1.6], [0, 1], ease);
  const stag = Math.min(1.1, Math.max(0.18, (d - 2.5) / Math.max(1, ev.length)));
  const pan = interpolate(lt, [0, d], [0, -30], clamp);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, #1b2c44 0%, ${NAVY} 70%)` }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <path d={NUSANTARA.d} fill={LAND} opacity={0.05} />
        <Stars n={40} seed="gw" t={t} h={H} />
        <g transform={`translate(${pan} 0)`}>
          <text x={W / 2} y={170} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={56} fill={CREAM} opacity={draw}>{p.judul || (p.jawa ? "Islam di Jawa" : "Garis Waktu Bukti")}</text>
          <line x1={x0 - 40} y1={yb} x2={x0 - 40 + (x1 - x0 + 80) * draw} y2={yb} stroke={GOLD} strokeWidth={5} strokeLinecap="round" />
          {EV.map((e, i) => {
            const shown = ev.includes(e);
            const at = 1.0 + ev.indexOf(e) * stag;
            const o = shown ? interpolate(lt, [at, at + 0.4], [0, 1], clamp) : 0.12 * draw;
            const hi = p.jawa ? (e.jawa ? 1 : 0.35) : 1;
            const x = EV.length > 1 ? x0 + i * step : W / 2;
            const up = EV.length > 4 ? i % 2 === 0 : true;
            return (
              <g key={e.y} opacity={o * hi}>
                <circle cx={x} cy={yb} r={14} fill={NAVY} stroke={GOLD} strokeWidth={5} />
                <circle cx={x} cy={yb} r={6} fill={GOLD} />
                <line x1={x} y1={yb + (up ? -20 : 20)} x2={x} y2={yb + (up ? -90 : 90)} stroke={GOLD} strokeWidth={2} opacity={0.6} />
                <text x={x} y={yb + (up ? -110 : 140)} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={40} fill={GOLD}>{e.t}</text>
                {e.s.split(": ").map((ln, j) => (
                  <text key={j} x={x} y={yb + (up ? -165 - (e.s.split(": ").length - 1 - j) * 30 : 180 + j * 30)} textAnchor="middle" fontFamily={SANS} fontWeight={600} fontSize={24} fill={CREAM}>{ln}</text>
                ))}
              </g>
            );
          })}
        </g>
      </svg>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- cards: theories, lists, title
const TEORI: Record<string, { n: string; ikon: string; c: string; tokoh: string; inti: string; waktu?: string; bukti: string[]; kritik: string[] }> = {
  gujarat: { n: "Gujarat", ikon: "⛵", c: "#81b29a", tokoh: "Pijnappel · Moquette · Snouck Hurgronje", waktu: "±abad ke-13", inti: "Islam dibawa pedagang Muslim dari India", bukti: ["Nisan Pasai & Gresik mirip nisan Cambay", "Jalur dagang India–Nusantara"], kritik: ["Nisan Malik as-Saleh beda gaya (Fatimi)", "Gujarat masih kerajaan Hindu (Marrison)", "Mazhab Syafi'i vs Hanafi"] },
  mekkah: { n: "Mekkah", ikon: "🧭", c: "#e9b949", tokoh: "Buya Hamka · Seminar Medan 1963", waktu: "abad ke-7 M / abad 1 H", inti: "Islam datang langsung dari tanah Arab", bukti: ["Catatan Cina 674 M: permukiman Arab", "Rute Arab–Cina lewat Selat Malaka"], kritik: ["Ada pedagang ≠ penduduk sudah Islam", "Kerajaan Islam baru jelas abad ke-13"] },
  persia: { n: "Persia", ikon: "📜", c: "#e07a5f", tokoh: "Hoesein Djajadiningrat · Umar Amir Husen", inti: "Jejak budaya dan bahasa dari Persia", bukti: ["Tradisi 10 Muharram (Tabot)", "Kosakata Persia dalam bahasa Melayu", "Pengaruh tasawuf Persia"], kritik: ["Budaya bisa terbawa belakangan", "Belum tentu yang pertama datang"] },
  cina: { n: "Cina", ikon: "🏮", c: "#c77dff", tokoh: "Slamet Muljana (1968) · Sumanto Al Qurtuby", inti: "Peran Tionghoa Muslim di pesisir Jawa", bukti: ["Catatan Ma Huan: Tionghoa Muslim di pesisir Jawa", "Armada Cheng Ho"], kritik: ["Naskah klenteng Semarang & Cirebon masih diperdebatkan"] },
};
const Paper: React.FC<{ x: number; y: number; w: number; h: number; c?: string; r?: number }> = ({ x, y, w, h, c = "#efe2c4", r = 18 }) => (
  <g>
    <rect x={x + 8} y={y + 12} width={w} height={h} rx={r} fill="#000" opacity={0.3} />
    <rect x={x} y={y} width={w} height={h} rx={r} fill={c} />
    <rect x={x + 12} y={y + 12} width={w - 24} height={h - 24} rx={r - 6} fill="none" stroke="#b08d4a" strokeOpacity={0.45} strokeWidth={2} />
  </g>
);
const Bullets: React.FC<{ x: number; y: number; items: string[]; lt: number; at: number; c: string; mark: string; size?: number }> = ({ x, y, items, lt, at, c, mark, size = 32 }) => (
  <>
    {items.map((it, i) => {
      const o = interpolate(lt, [at + i * 0.6, at + i * 0.6 + 0.4], [0, 1], clamp);
      return (
        <g key={i} opacity={o} transform={`translate(${(1 - o) * 20} 0)`}>
          <text x={x} y={y + i * (size * 1.6)} fontFamily={SANS} fontWeight={800} fontSize={size} fill={c}>{mark}</text>
          <text x={x + size * 1.2} y={y + i * (size * 1.6)} fontFamily={SANS} fontWeight={600} fontSize={size} fill={INK}>{it}</text>
        </g>
      );
    })}
  </>
);
const Teori: React.FC<S> = ({ lt, d, p, t }) => {
  const aktif: string = p.aktif || "semua";
  const mode: string = p.mode || "tokoh";
  const keys = Object.keys(TEORI);
  const enter = interpolate(lt, [0, 0.7], [0, 1], ease);
  const bgStyle = { background: `radial-gradient(circle at 50% 35%, #22344f 0%, ${NAVY} 75%)` };
  if (aktif === "semua") {
    return (
      <AbsoluteFill style={bgStyle}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <path d={SAMUDRA.d} fill={LAND} opacity={0.05} />
          <text x={W / 2 - 160} y={200} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={58} fill={CREAM} opacity={enter}>Empat Teori Kedatangan Islam</text>
          {keys.map((kk, i) => {
            const T = TEORI[kk];
            const o = interpolate(lt, [0.3 + i * 0.35, 0.8 + i * 0.35], [0, 1], clamp);
            const x = 150 + i * 420, y = 280;
            const bob = Math.sin(t * 0.8 + i) * 4;
            return (
              <g key={kk} opacity={o} transform={`translate(0 ${(1 - o) * 40 + bob})`}>
                <Paper x={x} y={y} w={360} h={520} />
                <rect x={x} y={y} width={360} height={14} rx={7} fill={T.c} />
                <text x={x + 180} y={y + 140} textAnchor="middle" fontSize={84}>{T.ikon}</text>
                <text x={x + 180} y={y + 250} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={52} fill={INK}>{T.n}</text>
                <text x={x + 180} y={y + 300} textAnchor="middle" fontFamily={SANS} fontWeight={600} fontSize={22} fill="#6b5a3a">Teori</text>
                {mode === "seimbang" ? <text x={x + 180} y={y + 430} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={90} fill={T.c} opacity={0.55 + 0.25 * Math.sin(t * 2 + i)}>?</text>
                  : T.tokoh.split(" · ").slice(0, 2).map((s, j) => <text key={j} x={x + 180} y={y + 390 + j * 36} textAnchor="middle" fontFamily={SANS} fontWeight={600} fontSize={22} fill="#4a3c28">{s}</text>)}
              </g>
            );
          })}
        </svg>
      </AbsoluteFill>
    );
  }
  const T = TEORI[aktif];
  const others = keys.filter((x) => x !== aktif);
  const kritik = mode === "kritik";
  return (
    <AbsoluteFill style={bgStyle}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <path d={SAMUDRA.d} fill={LAND} opacity={0.05} />
        {others.map((kk, i) => (
          <g key={kk} opacity={0.45 * enter}>
            <Paper x={1500} y={170 + i * 250} w={300} h={200} c="#d9ccae" />
            <text x={1650} y={290 + i * 250} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={40} fill={INK}>{TEORI[kk].n}</text>
          </g>
        ))}
        <g opacity={enter} transform={`translate(${(1 - enter) * -60} 0)`}>
          <Paper x={130} y={130} w={1260} h={800} />
          <rect x={130} y={130} width={1260} height={16} rx={8} fill={T.c} />
          <text x={200} y={280} fontSize={90}>{T.ikon}</text>
          <text x={330} y={265} fontFamily={LORA} fontWeight={700} fontSize={78} fill={INK}>Teori {T.n}</text>
          {T.waktu ? <text x={335} y={315} fontFamily={SANS} fontWeight={700} fontSize={30} fill="#7a5a20">{T.waktu}</text> : null}
          <text x={200} y={400} fontFamily={SANS} fontWeight={800} fontSize={24} fill="#7a6a4a" letterSpacing={3}>TOKOH</text>
          <text x={200} y={445} fontFamily={SANS} fontWeight={700} fontSize={34} fill={INK}>{T.tokoh}</text>
          {mode === "tokoh" ? (
            <g opacity={interpolate(lt, [0.6, 1.1], [0, 1], clamp)}>
              <text x={200} y={545} fontFamily={SANS} fontWeight={800} fontSize={24} fill="#7a6a4a" letterSpacing={3}>INTI TEORI</text>
              <text x={200} y={610} fontFamily={LORA} fontWeight={700} fontSize={48} fill={INK}>{T.inti}</text>
              <Star8 x={1250} y={800} r={60} c={T.c} o={0.5} rot={t * 8} />
            </g>
          ) : (
            <>
              <text x={200} y={545} fontFamily={SANS} fontWeight={800} fontSize={24} fill={kritik ? "#a4471f" : "#2f6b4f"} letterSpacing={3}>{kritik ? "KRITIK" : "BUKTI"}</text>
              <Bullets x={200} y={605} items={kritik ? T.kritik : T.bukti} lt={lt} at={0.6} c={kritik ? "#a4471f" : "#2f6b4f"} mark={kritik ? "✕" : "✓"} />
            </>
          )}
        </g>
        {kritik ? (
          <g transform={`translate(1180 260) rotate(-12) scale(${interpolate(lt, [0.3, 0.55, 0.7], [1.6, 0.95, 1], clamp)})`} opacity={interpolate(lt, [0.3, 0.5], [0, 0.9], clamp)}>
            <rect x={-150} y={-55} width={300} height={110} rx={14} fill="none" stroke="#a4471f" strokeWidth={8} />
            <text x={0} y={22} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={58} fill="#a4471f" letterSpacing={6}>KRITIK</text>
          </g>
        ) : null}
        {void d}
      </svg>
    </AbsoluteFill>
  );
};

const Daftar: React.FC<S> = ({ lt, p }) => {
  const items: string[] = p.item || [];
  const enter = interpolate(lt, [0, 0.6], [0, 1], ease);
  const stag = 0.55;
  const long = items.some((x) => x.length > 22);
  const cols = !long && items.length > 3 ? 2 : 1;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 40% 30%, #2a3a52 0%, ${NAVY} 75%)` }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <path d={NUSANTARA.d} fill={LAND} opacity={0.05} />
        <g opacity={enter} transform={`translate(0 ${(1 - enter) * 30})`}>
          <Paper x={260} y={110} w={1400} h={860} />
          <text x={W / 2} y={250} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={70} fill={INK}>{p.judul}</text>
          {p.sub ? <text x={W / 2} y={305} textAnchor="middle" fontFamily={SANS} fontWeight={600} fontSize={30} fill="#7a6a4a">{p.sub}</text> : null}
          <line x1={W / 2 - 160} y1={340} x2={W / 2 + 160} y2={340} stroke="#b08d4a" strokeWidth={3} />
          {items.map((it, i) => {
            const col = cols === 2 ? i % 2 : 0;
            const row = cols === 2 ? Math.floor(i / 2) : i;
            const x = cols === 2 ? 420 + col * 600 : 400;
            const y = 450 + row * (cols === 2 ? 130 : 120);
            const o = interpolate(lt, [0.6 + i * stag, 1.0 + i * stag], [0, 1], clamp);
            return (
              <g key={i} opacity={o} transform={`translate(${(1 - o) * 30} 0)`}>
                <circle cx={x} cy={y - 14} r={34} fill={GOLD} />
                <text x={x} y={y} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={38} fill={INK}>{i + 1}</text>
                <text x={x + 60} y={y} fontFamily={SANS} fontWeight={700} fontSize={long ? 36 : 44} fill={INK}>{it}</text>
              </g>
            );
          })}
        </g>
      </svg>
    </AbsoluteFill>
  );
};

const Star8: React.FC<{ x: number; y: number; r: number; c: string; o?: number; rot?: number; sw?: number }> = ({ x, y, r, c, o = 1, rot = 0, sw = 4 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={o}>
    <rect x={-r * 0.7} y={-r * 0.7} width={r * 1.4} height={r * 1.4} fill="none" stroke={c} strokeWidth={sw} />
    <rect x={-r * 0.7} y={-r * 0.7} width={r * 1.4} height={r * 1.4} fill="none" stroke={c} strokeWidth={sw} transform="rotate(45)" />
    <circle r={r * 0.32} fill="none" stroke={c} strokeWidth={sw * 0.8} />
  </g>
);

const RichText: React.FC<{ text: string; hi: string; base: string }> = ({ text, hi, base }) => (
  <>{text.split(/\*(.+?)\*/).map((x, i) => <span key={i} style={{ color: i % 2 ? hi : base }}>{x}</span>)}</>
);

const Judul: React.FC<S> = ({ lt, p, t }) => {
  const o = interpolate(lt, [0.1, 0.9], [0, 1], ease);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, #1f3050 0%, ${NAVY} 65%, #050a14 100%)`, alignItems: "center", justifyContent: "center" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute" }}>
        <path d={SAMUDRA.d} fill={LAND} opacity={0.06} />
        {Object.values(ROUTES).slice(0, 4).map((R, i) => (
          <path key={i} d={R.pts.map(([lo, la], j) => { const [x, y] = ll(SAMUDRA.proj as Proj, lo, la); return `${j ? "L" : "M"} ${x} ${y}`; }).join(" ")} stroke={R.c} strokeWidth={3} strokeOpacity={0.25} fill="none" strokeDasharray="12 10" strokeDashoffset={-t * 25} />
        ))}
        <Star8 x={W / 2} y={260} r={60} c={GOLD} o={o} rot={t * 6} />
      </svg>
      <div style={{ fontFamily: LORA, fontWeight: 700, fontSize: 104, lineHeight: 1.12, textAlign: "center", maxWidth: 1500, opacity: o, transform: `translateY(${(1 - o) * 30}px)`, textShadow: "0 6px 30px rgba(0,0,0,.6)" }}>
        <RichText text={p.teks || ""} hi={GOLD} base={CREAM} />
      </div>
      {p.sub ? <div style={{ marginTop: 34, fontFamily: SANS, fontWeight: 700, fontSize: 40, color: "#cdbf9f", letterSpacing: 2, opacity: interpolate(lt, [0.8, 1.4], [0, 1], clamp) }}>{p.sub}</div> : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- documents
const Kitab: React.FC<S> = ({ lt, p, t }) => {
  const g: string = p.gaya || "sumber";
  const enter = interpolate(lt, [0, 0.8], [0, 1], ease);
  const ink = "#3a2a1a";
  const lamp = 0.85 + 0.08 * Math.sin(t * 3.1) + 0.04 * Math.sin(t * 7.3);
  const page = (x: number, y: number, w: number, h: number, seed: string, rows = 9) => (
    <g>
      <Script x={x + 50} y={y + 70} w={w - 100} rows={rows} c={ink} gap={(h - 120) / rows} seed={seed} sw={3.2} o={0.7} />
    </g>
  );
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 30% 20%, #4a3220 0%, #1d130c 60%, #0c0805 100%)" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <radialGradient id="lampg"><stop offset="0" stopColor="#ffd78a" stopOpacity="0.55" /><stop offset="1" stopColor="#ffd78a" stopOpacity="0" /></radialGradient>
        </defs>
        <rect x={0} y={700} width={W} height={400} fill="#2b1b10" />
        <rect x={0} y={700} width={W} height={10} fill="#3d2818" />
        <circle cx={330} cy={360} r={520} fill="url(#lampg)" opacity={lamp} />
        {/* oil lamp (pelita) */}
        <g transform="translate(330 700)">
          <ellipse cx={0} cy={-20} rx={70} ry={26} fill="#7a4a1e" />
          <path d="M -60 -20 Q 0 -70 60 -20 Z" fill="#8f5a26" />
          <path d={`M 50 -38 Q ${62 + Math.sin(t * 9) * 3} ${-80 - Math.sin(t * 7) * 6} 58 -110 Q 52 -80 44 -40 Z`} fill="#ffcc66" />
          <circle cx={56} cy={-70} r={40} fill="#ffcc66" opacity={0.2 * lamp} />
        </g>
        <g opacity={enter} transform={`translate(${W * 0.06} ${(1 - enter) * 40 - 60}) scale(0.88)`}>
          {g === "babad" ? (
            // lontar palm-leaf manuscript: long narrow leaves tied with a cord
            <g transform="translate(560 330) rotate(-4)">
              {[0, 1, 2].map((i) => (
                <g key={i} transform={`translate(${i * 18} ${i * 96})`}>
                  <rect x={0} y={0} width={1080} height={80} rx={14} fill={["#d8b77a", "#cfae70", "#dcbd84"][i]} />
                  <circle cx={360} cy={40} r={8} fill="#5a3a1a" /><circle cx={720} cy={40} r={8} fill="#5a3a1a" />
                  <Script x={40} y={30} w={1000} rows={2} c={ink} gap={26} seed={`lo${i}`} sw={2.6} o={0.65} />
                </g>
              ))}
            </g>
          ) : g === "prasasti" ? (
            <g transform="translate(640 160)">
              <path d="M 0 560 L 20 40 Q 320 -20 620 40 L 640 560 Z" fill="#7f7a70" />
              <path d="M 0 560 L 20 40 Q 320 -20 620 40 L 640 560 Z" fill="none" stroke="#5c574e" strokeWidth={6} />
              <Script x={70} y={120} w={500} rows={11} c="#3d3a35" gap={36} seed="tamil" sw={4} o={0.8} />
            </g>
          ) : g === "cina" ? (
            // a Chinese-style scroll: vertical columns of brush strokes
            <g transform="translate(560 150)">
              <rect x={0} y={0} width={900} height={560} fill="#efe1c0" />
              <rect x={-20} y={-14} width={940} height={22} rx={10} fill="#6a3a1e" /><rect x={-20} y={550} width={940} height={22} rx={10} fill="#6a3a1e" />
              {Array.from({ length: 14 }).map((_, c) => (
                <g key={c}>{Array.from({ length: 11 }).map((__, r) => (
                  <path key={r} d={`M ${840 - c * 58} ${50 + r * 45} l ${8 + random(`c${c}${r}`) * 14} ${4} m -10 6 l ${random(`d${c}${r}`) * 10} 16`} stroke={ink} strokeWidth={4} strokeLinecap="round" opacity={0.65} />
                ))}</g>
              ))}
              <rect x={60} y={420} width={56} height={56} fill="#b8322a" opacity={0.85} />
            </g>
          ) : g === "seminar" ? (
            <g transform="translate(600 120) rotate(2)">
              <rect x={14} y={14} width={760} height={600} fill="#000" opacity={0.3} />
              <rect x={0} y={0} width={760} height={600} fill="#f1ead8" />
              {Array.from({ length: 13 }).map((_, i) => <rect key={i} x={70} y={140 + i * 32} width={(i % 4 === 3 ? 380 : 620) - random(`sm${i}`) * 60} height={8} rx={4} fill="#4a4030" opacity={0.5} />)}
              <rect x={70} y={60} width={420} height={18} rx={6} fill="#2a2418" opacity={0.75} />
            </g>
          ) : (
            // an open book (polo / battuta / hikayat / syair / sumber)
            <g transform="translate(470 170)">
              <path d="M 0 40 Q 250 0 490 40 L 490 560 Q 250 520 0 560 Z" fill="#e9dbb8" />
              <path d="M 490 40 Q 730 0 980 40 L 980 560 Q 730 520 490 560 Z" fill="#efe2c2" />
              <path d="M 490 40 L 490 560" stroke="#b9a070" strokeWidth={4} />
              <path d="M -14 50 L -14 580 Q 250 540 490 580 Q 730 540 994 580 L 994 50" fill="none" stroke="#6a4424" strokeWidth={14} />
              {g === "polo" || g === "battuta" ? (
                <g>
                  {page(0, 40, 490, 520, `${g}a`, 8)}
                  <clipPath id="pagemap"><rect x={510} y={60} width={450} height={480} /></clipPath>
                  <g clipPath="url(#pagemap)"><g transform="translate(470 110) scale(0.27)">
                    <path d={SAMUDRA.d} fill="#c7a878" opacity={0.85} />
                    <path d={(g === "polo" ? ROUTES.cina.pts.slice().reverse().concat(ROUTES.arab.pts.slice().reverse().slice(1)) : ROUTES.battuta.pts).map(([lo, la], j) => { const [x, y] = ll(SAMUDRA.proj as Proj, lo, la); return `${j ? "L" : "M"} ${x} ${y}`; }).join(" ")}
                      stroke="#8a2a1a" strokeWidth={14} fill="none" strokeDasharray="40 26" strokeDashoffset={-t * 60} />
                  </g></g>
                </g>
              ) : g === "hikayat" || g === "syair" ? (
                <g>
                  <rect x={40} y={80} width={410} height={440} fill="none" stroke="#9a6a2a" strokeWidth={4} rx={10} />
                  <rect x={530} y={80} width={410} height={440} fill="none" stroke="#9a6a2a" strokeWidth={4} rx={10} />
                  <Star8 x={245} y={130} r={22} c="#9a6a2a" sw={3} />
                  <Star8 x={735} y={130} r={22} c="#9a6a2a" sw={3} />
                  <Script x={70} y={200} w={350} rows={8} c={ink} gap={38} seed={`${g}l`} sw={3} o={0.7} />
                  <Script x={560} y={200} w={350} rows={8} c={ink} gap={38} seed={`${g}r`} sw={3} o={0.7} />
                </g>
              ) : (
                <g>{page(0, 40, 490, 520, "sa", 9)}{page(490, 40, 490, 520, "sb", 9)}</g>
              )}
            </g>
          )}
        </g>
        {/* a stack of books for the source list */}
        {g === "sumber" ? [0, 1, 2, 3].map((i) => <rect key={i} x={1500 - i * 6} y={640 - i * 46} width={300} height={44} rx={6} fill={["#6a2e2a", "#2e4a5a", "#5a5a2a", "#3a2a4a"][i]} opacity={enter} />) : null}
        <g opacity={interpolate(lt, [0.5, 1.1], [0, 1], clamp)}>
          <rect x={W / 2 - 560} y={712} width={1120} height={p.sub ? 128 : 84} rx={16} fill="#120b06" opacity={0.78} />
          <text x={W / 2} y={768} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={44} fill={CREAM}>{p.judul}</text>
          {p.sub ? <text x={W / 2} y={816} textAnchor="middle" fontFamily={SANS} fontWeight={600} fontSize={28} fill="#d9c08a">{p.sub}</text> : null}
        </g>
      </svg>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- gravestones (evidence close-ups)
const NisanStone: React.FC<{ gaya: string; x: number; y: number; s?: number }> = ({ gaya, x, y, s = 1 }) => {
  const stone = gaya === "gresik" ? "#d9d3c4" : gaya === "troloyo" ? "#7d776c" : gaya === "pasai" ? "#8a857a" : gaya === "barus" ? "#6f6a60" : "#9a9384";
  const edge = "#3f3a33";
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={8} rx={260} ry={34} fill="#000" opacity={0.35} />
      {gaya === "leran" ? (
        <g>
          <path d="M -170 0 L -165 -470 L 165 -470 L 170 0 Z" fill={stone} />
          <path d="M -170 0 L -165 -470 L 165 -470 L 170 0 Z" fill="none" stroke={edge} strokeWidth={5} />
          <path d="M -120 -470 L -60 -455 L -10 -470 L 60 -452 L 120 -470" stroke="#6e685d" strokeWidth={4} fill="none" opacity={0.6} />
          <rect x={-130} y={-430} width={260} height={390} fill="none" stroke="#5a554c" strokeWidth={4} opacity={0.6} />
          {Array.from({ length: 8 }).map((_, i) => (
            <g key={i}>{Array.from({ length: 6 }).map((__, j) => (
              <rect key={j} x={-112 + j * 38 + (i % 2) * 6} y={-405 + i * 46} width={14 + random(`lk${i}${j}`) * 14} height={random(`lh${i}${j}`) > 0.6 ? 30 : 9} fill="#4d483f" opacity={0.6} />
            ))}</g>
          ))}
          <path d="M 140 -300 l -30 40 l 10 30 M -150 -120 l 40 -20" stroke="#4d483f" strokeWidth={3} opacity={0.5} />
        </g>
      ) : gaya === "pasai" ? (
        <g>
          <path d="M -150 0 L -150 -300 C -210 -320 -200 -390 -150 -400 C -120 -470 -40 -520 0 -600 C 40 -520 120 -470 150 -400 C 200 -390 210 -320 150 -300 L 150 0 Z" fill={stone} stroke={edge} strokeWidth={5} />
          <path d="M -110 -60 L -110 -300 C -90 -380 -30 -440 0 -500 C 30 -440 90 -380 110 -300 L 110 -60 Z" fill="none" stroke="#5a554c" strokeWidth={4} />
          {Array.from({ length: 6 }).map((_, i) => <path key={i} d={`M ${-80 + i * 32} -80 q 16 -30 0 -60 q -16 -30 0 -60`} stroke="#5a554c" strokeWidth={3} fill="none" opacity={0.6} />)}
          <Script x={-90} y={-300} w={180} rows={3} c="#4a453d" gap={36} seed="ps" sw={4} o={0.7} />
        </g>
      ) : gaya === "gresik" ? (
        <g>
          <path d="M -150 0 L -150 -420 Q -150 -520 0 -560 Q 150 -520 150 -420 L 150 0 Z" fill={stone} stroke="#8d877a" strokeWidth={5} />
          <path d="M -105 -40 L -105 -400 Q -100 -470 0 -500 Q 100 -470 105 -400 L 105 -40 Z" fill="none" stroke="#a49d8e" strokeWidth={4} />
          <path d="M -60 -300 Q -60 -360 0 -390 Q 60 -360 60 -300 L 60 -230 L -60 -230 Z" fill="#c8c1b1" stroke="#9a9384" strokeWidth={3} />
          <path d="M 0 -380 L 0 -300 M -20 -320 L 20 -320" stroke="#9a9384" strokeWidth={4} opacity={0.6} />
          <Script x={-85} y={-180} w={170} rows={4} c="#7a7366" gap={32} seed="gr" sw={3.4} o={0.75} />
        </g>
      ) : gaya === "troloyo" ? (
        <g>
          <path d="M -140 0 L -140 -360 Q -140 -420 -90 -420 Q -60 -480 0 -480 Q 60 -480 90 -420 Q 140 -420 140 -360 L 140 0 Z" fill={stone} stroke={edge} strokeWidth={5} />
          <circle cx={0} cy={-330} r={60} fill="none" stroke="#4a453d" strokeWidth={4} />
          {Array.from({ length: 8 }).map((_, i) => <path key={i} d={`M 0 -330 L ${Math.cos((i * Math.PI) / 4) * 80} ${-330 + Math.sin((i * Math.PI) / 4) * 80}`} stroke="#4a453d" strokeWidth={3} opacity={0.7} />)}
          <Script x={-100} y={-220} w={200} rows={4} c="#3f3a33" gap={40} seed="tr" sw={4} o={0.7} />
        </g>
      ) : (
        <g>
          <path d="M -60 0 L -70 -520 Q 0 -560 70 -520 L 60 0 Z" fill={stone} stroke={edge} strokeWidth={5} />
          <Script x={-45} y={-450} w={90} rows={8} c="#3f3a33" gap={50} seed="br" sw={4} o={0.7} />
        </g>
      )}
    </g>
  );
};

const Nisan: React.FC<S> = ({ lt, d, p, t }) => {
  const gaya: string = p.gaya || "leran";
  const s = sky(gaya === "gresik" ? "senja" : gaya === "pasai" ? "fajar" : "malam");
  const near = p.dekat ? 1.35 : 1;
  const push = p.dorong ? interpolate(lt, [0, d], [1, 1.18], clamp) : 1;
  const labels: Record<string, string> = { leran: "Leran, Gresik", pasai: "Samudera Pasai", gresik: "Gresik", troloyo: "Troloyo, Trowulan", barus: "Barus" };
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`ni${gaya}`} t={t} horizon={760} />
        <g transform={`translate(${W / 2} ${H}) scale(${near * push}) translate(${-W / 2} ${-H})`}>
          <Hills y={760} c={s.far} amp={18} seed={3} />
          {gaya === "leran" ? (
            // a small roofed shelter (cungkup) behind, as at the Leran site
            <g transform="translate(1380 780)" opacity={0.85}>
              <rect x={-170} y={-230} width={340} height={230} fill={s.ink} opacity={0.75} />
              <path d="M -230 -230 L 0 -380 L 230 -230 Z" fill={s.ink} />
              <rect x={-60} y={-150} width={120} height={150} fill="#000" opacity={0.5} />
            </g>
          ) : null}
          <Kamboja x={360} y={880} s={1.5} c={s.ink} />
          <Tree x={1650} y={860} s={1.2} c={s.ink} />
          <Hills y={880} c={s.ink} amp={10} seed={7} />
          {[[560, 900, 0.4], [1240, 910, 0.45], [720, 930, 0.35]].map(([x, y, sc], i) => <NisanStone key={i} gaya={gaya === "leran" ? "barus" : gaya} x={x} y={y} s={sc} />)}
          <NisanStone gaya={gaya} x={W / 2} y={1010} s={gaya === "barus" ? 1.0 : 1.05} />
        </g>
        {p.sinar ? <LightBeam x={W / 2 - 120} y={1000} t={t} /> : null}
        {p.sinar ? <ellipse cx={W / 2} cy={760} rx={300} ry={360} fill="#ffe2a0" opacity={0.07} /> : null}
        {p.thumb ? null : <Label x={70} y={H - 290} text={labels[gaya] || ""} lt={lt} at={0.8} size={28} />}
        {p.nama ? (
          <g opacity={interpolate(lt, [0.8, 1.4], [0, 1], clamp)}>
            <rect x={W - 760} y={150} width={690} height={120} rx={18} fill="#0b1626" opacity={0.8} />
            <text x={W - 415} y={200} textAnchor="middle" fontFamily={SANS} fontWeight={600} fontSize={26} fill="#cdbf9f">nama di nisan</text>
            <text x={W - 415} y={245} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={38} fill={CREAM}>Fatimah binti Maimun bin Hibatullah</text>
          </g>
        ) : null}
      </svg>
    </AbsoluteFill>
  );
};

const Bukit: React.FC<S> = ({ lt, p, t }) => {
  const s = sky(p.waktu || "pagi");
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id="bk" t={t} />
        <Sea y={720} s={s} t={t} />
        <path d="M 420 1080 C 700 900 820 480 1000 440 Q 1080 420 1160 440 C 1340 480 1460 900 1740 1080 Z" fill={s.far} />
        <path d="M 640 1080 C 860 900 920 520 1030 470 Q 1080 455 1130 470 C 1240 520 1300 900 1520 1080 Z" fill={s.ink} opacity={0.5} />
        {/* the long stair up the hill (Papan Tinggi) */}
        {Array.from({ length: 40 }).map((_, i) => {
          const u = i / 39;
          const y = 1060 - u * 600;
          const w = 90 - u * 50;
          return <rect key={i} x={1080 - w / 2 + Math.sin(u * 9) * 40 * (1 - u)} y={y} width={w} height={8} fill="#d9c69a" opacity={0.75} />;
        })}
        {[[1040, 430], [1080, 420], [1120, 430]].map(([x, y], i) => <NisanStone key={i} gaya="barus" x={x} y={y} s={0.12} />)}
        <Palm x={260} y={1000} s={1.1} c={s.ink} t={t} />
        <Palm x={1760} y={1040} s={1.3} c={s.ink} t={t} />
        <Hills y={1000} c={s.ink} amp={14} seed={4} />
        <Birds t={t} n={5} y={260} />
        <Label x={70} y={H - 290} text="Barus · Makam Papan Tinggi" lt={lt} at={0.8} size={28} />
      </svg>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- sea, ports, markets, spices
const Kapal: React.FC<S> = ({ lt, d, p, t }) => {
  const s = sky(p.waktu || "senja");
  const kind = p.jenis === "jong" ? (p.armada ? "junk" : "jong") : "dhow";
  const sail = s.sun ? "#efe0bf" : "#8d93b4";
  const x = interpolate(lt, [0, d], [820, 1080], clamp);
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`kp${p.waktu}`} t={t} horizon={640} />
        <Sea y={640} s={s} t={t} />
        {p.armada ? [[300, 640, 0.35], [1550, 650, 0.3], [560, 660, 0.45], [1700, 680, 0.42]].map(([xx, yy, sc], i) => (
          <Ship key={i} x={xx + Math.sin(t * 0.1 + i) * 20} y={yy} s={sc} kind={kind} c={s.ink} sail={sail} t={t + i} />
        )) : <Ship x={1600 - (lt * 6) % 300} y={655} s={0.28} kind={kind === "dhow" ? "jong" : "dhow"} c={s.ink} sail={sail} t={t + 3} />}
        <Ship x={x} y={830} s={1.15} kind={kind} c={s.ink} sail={sail} t={t} lamp={p.waktu === "malam" || p.waktu === "fajar"} />
        {p.jangkar ? (
          <g>
            <path d={`M ${x + 200} 800 Q ${x + 260} 900 ${x + 240} 1040`} stroke={s.ink} strokeWidth={5} fill="none" />
            <rect x={x + 205} y={1000} width={70} height={60} rx={8} fill="#6f6a60" stroke={s.ink} strokeWidth={4} />
          </g>
        ) : null}
        <Birds t={t} n={p.waktu === "malam" ? 0 : 4} y={300} c={s.ink} />
      </svg>
    </AbsoluteFill>
  );
};

const Warehouse: React.FC<{ x: number; y: number; w: number; h: number; c: string; roof: string; lit?: boolean }> = ({ x, y, w, h, c, roof, lit }) => (
  <g>
    <rect x={x} y={y - h} width={w} height={h} fill={c} />
    <path d={`M ${x - 30} ${y - h} L ${x + w / 2} ${y - h - h * 0.65} L ${x + w + 30} ${y - h} Z`} fill={roof} />
    <path d={`M ${x - 30} ${y - h} L ${x + w + 30} ${y - h}`} stroke="#000" strokeOpacity={0.25} strokeWidth={6} />
    <rect x={x + w * 0.38} y={y - h * 0.62} width={w * 0.24} height={h * 0.62} fill={lit ? "#ffcf7a" : "#000"} opacity={lit ? 0.85 : 0.35} />
  </g>
);

const Pelabuhan: React.FC<S> = ({ lt, p, t, k }) => {
  const s = sky(p.waktu || "siang");
  const night = p.waktu === "malam";
  const lit = night || p.waktu === "senja" || p.lampu;
  const roof = night ? "#1a1420" : "#7a3a26";
  const wall = night ? "#241a24" : "#a8875e";
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`pl${p.waktu}`} t={t} horizon={600} />
        <Sea y={600} s={s} t={t} />
        <Hills y={560} c={s.far} amp={22} seed={k} />
        {[[260, 700, 0.55, "dhow"], [700, 690, 0.5, "jong"], [1320, 705, 0.6, "dhow"], [1680, 690, 0.45, "junk"]].map(([x, y, sc, kd], i) => (
          <Ship key={i} x={x as number} y={y as number} s={sc as number} kind={kd as "dhow"} c={s.ink} sail={night ? "#6a6f90" : "#e8dcc0"} t={t + i * 2} lamp={lit as boolean} />
        ))}
        {/* the wooden pier and the warehouses */}
        <rect x={0} y={800} width={W} height={280} fill={night ? "#141019" : "#6b4a2e"} />
        <rect x={0} y={800} width={W} height={14} fill={night ? "#221a24" : "#8a6440"} />
        {Array.from({ length: 24 }).map((_, i) => <rect key={i} x={i * 82} y={800} width={6} height={280} fill="#000" opacity={0.15} />)}
        <Warehouse x={1240} y={800} w={300} h={170} c={wall} roof={roof} lit={lit as boolean} />
        <Warehouse x={1580} y={800} w={260} h={150} c={wall} roof={roof} lit={lit as boolean} />
        <Warehouse x={60} y={800} w={280} h={160} c={wall} roof={roof} lit={lit as boolean} />
        {[[420, 790], [470, 790], [445, 760], [980, 795], [1030, 795]].map(([x, y], i) => <rect key={i} x={x} y={y - 40} width={46} height={40} fill={night ? "#2a2028" : "#8a5a32"} stroke="#000" strokeOpacity={0.3} />)}
        {[[520, 795], [1100, 795]].map(([x, y], i) => <ellipse key={`s${i}`} cx={x} cy={y - 18} rx={30} ry={20} fill={night ? "#2a2028" : "#b8955e"} />)}
        <Crowd y={860} n={p.ramai ? 26 : 16} seed={`pl${k}`} c={night ? "#0a070c" : s.ink} t={t} s={1.15} />
        {lit ? [300, 700, 1100, 1500].map((x, i) => (
          <g key={i}><rect x={x} y={640} width={6} height={160} fill={s.ink} /><circle cx={x + 3} cy={640} r={34} fill="#ffcf7a" opacity={0.22 + 0.05 * Math.sin(t * 3 + i)} /><circle cx={x + 3} cy={640} r={9} fill="#ffe0a0" /></g>
        )) : null}
        {p.asap ? Array.from({ length: 6 }).map((_, i) => <circle key={i} cx={1500 + i * 40 + Math.sin(t + i) * 30} cy={480 - ((t * 20 + i * 60) % 300)} r={60 + i * 10} fill="#3a3040" opacity={0.18} />) : null}
        <Birds t={t} n={night ? 0 : 7} y={240} c={s.ink} />
        {p.nama ? <Label x={70} y={H - 290} text={p.nama} lt={lt} at={0.8} size={30} /> : null}
      </svg>
    </AbsoluteFill>
  );
};

const Pasar: React.FC<S> = ({ p, t, k }) => {
  const s = sky(p.waktu || "siang");
  const night = p.waktu === "malam";
  const piles = ["#7a3a1e", "#a85a22", "#c8932e", "#6a4a2a", "#e0c070", "#8a2a1e"];
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`ps${p.waktu}`} t={t} horizon={620} />
        <Hills y={600} c={s.far} amp={20} seed={k + 2} />
        <Palm x={150} y={700} s={0.9} c={s.ink} t={t} />
        <Palm x={1800} y={690} s={1.0} c={s.ink} t={t} />
        <rect x={0} y={690} width={W} height={390} fill={night ? "#120e16" : "#b89a6a"} />
        {Array.from({ length: 5 }).map((_, i) => {
          const x = 120 + i * 360;
          const aw = ["#8a2e22", "#2e5a6a", "#7a6a2a", "#5a2e5a", "#2e6a4a"][i];
          return (
            <g key={i}>
              <rect x={x} y={560} width={8} height={200} fill={s.ink} /><rect x={x + 292} y={560} width={8} height={200} fill={s.ink} />
              <path d={`M ${x - 20} 560 L ${x + 320} 560 L ${x + 300} 610 L ${x} 610 Z`} fill={aw} />
              {Array.from({ length: 7 }).map((__, j) => <path key={j} d={`M ${x + j * 46} 610 q 23 18 46 0`} fill={aw} />)}
              <rect x={x - 10} y={720} width={320} height={46} fill={night ? "#2a1e1a" : "#6a4426"} />
              {[0, 1, 2, 3].map((j) => (
                <g key={j}>
                  <ellipse cx={x + 40 + j * 75} cy={722} rx={34} ry={12} fill="#4a2e16" />
                  <path d={`M ${x + 8 + j * 75} 722 Q ${x + 40 + j * 75} ${680 - random(`h${i}${j}`) * 20} ${x + 72 + j * 75} 722 Z`} fill={piles[(i + j) % piles.length]} />
                </g>
              ))}
            </g>
          );
        })}
        <Crowd y={900} n={22} seed={`pa${k}`} c={night ? "#060408" : s.ink} t={t} s={1.5} />
      </svg>
    </AbsoluteFill>
  );
};

const Rempah: React.FC<S> = ({ lt, p, t }) => {
  const f: string = p.fokus || "cengkih";
  const label: Record<string, string> = { cengkih: "Cengkih · Maluku", pala: "Pala & fuli · Maluku", kapur: "Kapur barus · pantai barat Sumatra" };
  const rot = Math.sin(t * 0.2) * 2;
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #5a3a22 0%, #24160c 70%)" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <g transform={`translate(${W / 2} 560) rotate(${rot})`}>
          {/* a woven tray */}
          <ellipse cx={0} cy={30} rx={620} ry={250} fill="#000" opacity={0.35} />
          <ellipse cx={0} cy={0} rx={600} ry={240} fill="#a8824a" />
          {Array.from({ length: 16 }).map((_, i) => <ellipse key={i} cx={0} cy={0} rx={600 - i * 36} ry={240 - i * 14.4} fill="none" stroke="#7a5a2e" strokeWidth={5} opacity={0.6} />)}
          {f === "cengkih" ? Array.from({ length: 70 }).map((_, i) => {
            const a = random(`ca${i}`) * Math.PI * 2, r = Math.sqrt(random(`cr${i}`));
            const x = Math.cos(a) * r * 470, y = Math.sin(a) * r * 180;
            const ang = random(`cg${i}`) * 360;
            return <g key={i} transform={`translate(${x} ${y}) rotate(${ang})`}><rect x={-4} y={-28} width={8} height={40} rx={4} fill="#5a2e18" /><circle cx={0} cy={-32} r={10} fill="#7a3a1e" /><circle cx={-6} cy={-36} r={5} fill="#8a4a24" /></g>;
          }) : f === "pala" ? Array.from({ length: 16 }).map((_, i) => {
            const a = (i / 16) * Math.PI * 2 + random(`pa${i}`), r = 0.25 + random(`pr${i}`) * 0.65;
            const x = Math.cos(a) * r * 450, y = Math.sin(a) * r * 170;
            return (
              <g key={i} transform={`translate(${x} ${y})`}>
                <ellipse cx={0} cy={0} rx={44} ry={38} fill="#5a3418" />
                {i % 3 === 0 ? <path d="M -30 -10 Q -10 -40 10 -10 Q 30 -40 34 0 Q 10 30 -30 10 Z" fill="#c8321e" opacity={0.95} /> : null}
                {i % 4 === 1 ? <g><path d="M -60 0 A 60 50 0 0 1 60 0 Z" fill="#e8d27a" /><circle cx={0} cy={-6} r={30} fill="#5a3418" /><path d="M -26 -10 Q 0 -40 26 -10" stroke="#c8321e" strokeWidth={8} fill="none" /></g> : null}
              </g>
            );
          }) : (
            <g>
              {Array.from({ length: 40 }).map((_, i) => {
                const a = random(`ka${i}`) * Math.PI * 2, r = Math.sqrt(random(`kr${i}`));
                const x = Math.cos(a) * r * 420, y = Math.sin(a) * r * 160;
                return <path key={i} d={`M ${x} ${y} l 18 -26 l 22 10 l 6 26 l -22 14 Z`} fill="#efe9dc" stroke="#c9c0ab" strokeWidth={2} opacity={0.95} />;
              })}
            </g>
          )}
        </g>
        {f === "kapur" ? <g><rect x={1620} y={0} width={110} height={1080} fill="#4a3826" /><path d="M 1650 200 q 20 40 0 80 q -20 40 0 80" stroke="#2e2218" strokeWidth={6} fill="none" /></g> : null}
        <Label x={W / 2} y={H - 290} text={label[f] || ""} lt={lt} at={0.5} size={34} anchor="middle" />
      </svg>
    </AbsoluteFill>
  );
};

const Artefak: React.FC<S> = ({ lt, p, t }) => {
  const items = [
    { x: 380, k: "mangkuk", c: "#8fb8a8", l: "Keramik Cina" },
    { x: 760, k: "botol", c: "#5aa0b0", l: "Kaca Persia" },
    { x: 1140, k: "guci", c: "#b07a4a", l: "Tembikar" },
    { x: 1520, k: "manik", c: "#c84a3a", l: "Manik-manik" },
  ];
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 30%, #2e3a48 0%, #0d1218 70%)" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <rect x={0} y={700} width={W} height={380} fill="#151a20" />
        <rect x={200} y={660} width={1520} height={60} fill="#2a3038" />
        {items.map((it, i) => {
          const o = interpolate(lt, [0.3 + i * 0.4, 0.8 + i * 0.4], [0, 1], clamp);
          const glow = p.kaca && it.k === "botol" ? 1 : 0.6;
          return (
            <g key={i} opacity={o}>
              <path d={`M ${it.x - 120} 0 L ${it.x + 120} 0 L ${it.x + 200} 680 L ${it.x - 200} 680 Z`} fill="#fff6dc" opacity={0.05 * glow + 0.02 * Math.sin(t + i)} />
              <ellipse cx={it.x} cy={668} rx={130} ry={18} fill="#000" opacity={0.4} />
              {it.k === "mangkuk" ? <g><path d={`M ${it.x - 120} 560 Q ${it.x} 700 ${it.x + 120} 560 Z`} fill={it.c} /><path d={`M ${it.x - 120} 560 L ${it.x + 120} 560`} stroke="#d8eae0" strokeWidth={6} /><path d={`M ${it.x - 70} 600 q 70 30 140 0`} stroke="#3a6a5a" strokeWidth={4} fill="none" /></g>
                : it.k === "botol" ? <g><path d={`M ${it.x - 18} 440 L ${it.x + 18} 440 L ${it.x + 22} 520 Q ${it.x + 90} 560 ${it.x + 70} 660 L ${it.x - 70} 660 Q ${it.x - 90} 560 ${it.x - 22} 520 Z`} fill={it.c} opacity={0.75} /><path d={`M ${it.x - 40} 560 q 10 50 0 90`} stroke="#e8fbff" strokeWidth={6} opacity={0.6} fill="none" /></g>
                : it.k === "guci" ? <g><path d={`M ${it.x - 40} 470 L ${it.x + 40} 470 L ${it.x + 50} 500 Q ${it.x + 130} 560 ${it.x + 80} 660 L ${it.x - 80} 660 Q ${it.x - 130} 560 ${it.x - 50} 500 Z`} fill={it.c} /><path d={`M ${it.x - 100} 560 L ${it.x + 100} 560`} stroke="#7a4a2a" strokeWidth={8} /><path d={`M ${it.x + 30} 660 l 40 -70 l 10 70 Z`} fill="#151a20" /></g>
                : <g>{Array.from({ length: 14 }).map((_, j) => <circle key={j} cx={it.x - 90 + (j % 7) * 30} cy={640 - Math.floor(j / 7) * 30 - Math.sin(j) * 8} r={13} fill={["#c84a3a", "#e0b040", "#3a7ab0", "#2e8a5a"][j % 4]} />)}</g>}
              <text x={it.x} y={780} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={30} fill={CREAM}>{it.l}</text>
            </g>
          );
        })}
        <Label x={W / 2 - 300} y={200} text="Temuan di situs Lobu Tua, Barus (ilustrasi)" lt={lt} at={1.6} size={28} anchor="middle" />
      </svg>
    </AbsoluteFill>
  );
};

const StiltHouse: React.FC<{ x: number; y: number; s?: number; c: string; roof: string; lit?: boolean }> = ({ x, y, s = 1, c, roof, lit }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {[-90, -30, 30, 90].map((px) => <rect key={px} x={px - 5} y={-80} width={10} height={80} fill={c} />)}
    <rect x={-120} y={-200} width={240} height={120} fill={c} />
    <path d="M -160 -200 L 0 -330 L 160 -200 Z" fill={roof} />
    <rect x={-30} y={-170} width={60} height={70} fill={lit ? "#ffcf7a" : "#000"} opacity={lit ? 0.85 : 0.3} />
  </g>
);

const Pantai: React.FC<S> = ({ p, t }) => {
  const s = sky(p.waktu || "siang");
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`pt${p.waktu}`} t={t} horizon={620} />
        <Sea y={620} s={s} t={t} />
        {p.ramai ? [[500, 650, 0.3], [900, 640, 0.25], [1600, 660, 0.35]].map(([x, y, sc], i) => <Ship key={i} x={x} y={y} s={sc} kind={i === 1 ? "junk" : "dhow"} c={s.ink} sail="#e8dcc0" t={t + i} />) : null}
        <path d={`M 0 860 Q 600 760 1100 820 Q 1500 860 1920 780 L 1920 1080 L 0 1080 Z`} fill={s.sun ? "#d8c08a" : "#2a2430"} />
        <path d={`M 0 860 Q 600 760 1100 820 Q 1500 860 1920 780`} stroke="#fff" strokeOpacity={0.25 + 0.1 * Math.sin(t)} strokeWidth={8} fill="none" />
        <StiltHouse x={300} y={900} s={0.9} c={s.ink} roof={s.ink} lit={!s.sun || p.waktu === "senja"} />
        <StiltHouse x={560} y={890} s={0.7} c={s.ink} roof={s.ink} lit={!s.sun || p.waktu === "senja"} />
        <Palm x={120} y={960} s={1.2} c={s.ink} t={t} />
        <Palm x={1700} y={940} s={1.4} c={s.ink} t={t} />
        <Palm x={1500} y={900} s={0.9} c={s.ink} t={t} />
        <path d="M 900 930 q 120 40 240 0 l -20 30 q -100 20 -200 0 Z" fill={s.ink} />
        <Crowd y={980} n={6} seed="pt" c={s.ink} t={t} s={1.1} x0={800} x1={1400} />
        <Birds t={t} n={s.sun ? 5 : 0} y={280} c={s.ink} />
      </svg>
    </AbsoluteFill>
  );
};

const PulauCengkih: React.FC<S> = ({ lt, p, t }) => {
  const s = sky(p.waktu || "pagi");
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`pc${p.waktu}`} t={t} horizon={680} />
        <path d="M 1300 690 L 1460 520 Q 1500 480 1540 520 L 1720 690 Z" fill={s.far} opacity={0.8} />
        <path d="M 260 700 L 760 260 Q 820 220 880 260 L 1380 700 Z" fill={s.far} />
        <path d="M 760 262 Q 820 230 880 262 L 850 290 Q 820 270 790 290 Z" fill={s.ink} opacity={0.6} />
        {[0, 1, 2].map((i) => <circle key={i} cx={820 + Math.sin(t * 0.3 + i) * 20} cy={200 - ((t * 10 + i * 40) % 140)} r={30 + i * 12} fill="#d8d0c8" opacity={0.15} />)}
        <path d="M 380 700 Q 600 540 820 600 Q 1040 560 1260 700 Z" fill={s.ink} opacity={0.55} />
        {Array.from({ length: 18 }).map((_, i) => {
          const x = 420 + i * 46, y = 640 + Math.sin(i) * 20;
          return <g key={i}><rect x={x - 3} y={y} width={6} height={40} fill={s.ink} /><path d={`M ${x} ${y - 70} L ${x + 22} ${y + 5} L ${x - 22} ${y + 5} Z`} fill="#2e4a2e" /></g>;
        })}
        <Sea y={700} s={s} t={t} />
        <Ship x={1150 + lt * 4} y={820} s={0.6} kind="jong" c={s.ink} sail="#e8dcc0" t={t} />
        <Birds t={t} n={4} y={300} c={s.ink} />
        <Label x={70} y={H - 290} text="Ternate · Maluku Utara" lt={lt} at={0.8} size={28} />
      </svg>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- architecture
const TieredRoof: React.FC<{ x: number; y: number; w: number; tiers: number; c: string; edge?: string; mustaka?: boolean }> = ({ x, y, w, tiers, c, edge = "#000", mustaka = true }) => (
  <g>
    {Array.from({ length: tiers }).map((_, i) => {
      const ww = w * (1 - i * 0.3);
      const yy = y - i * w * 0.2;
      return (
        <g key={i}>
          <path d={`M ${x - ww / 2 - 30} ${yy} L ${x - ww / 2 + ww * 0.18} ${yy - w * 0.16} L ${x + ww / 2 - ww * 0.18} ${yy - w * 0.16} L ${x + ww / 2 + 30} ${yy} Z`} fill={c} />
          <path d={`M ${x - ww / 2 - 30} ${yy} L ${x + ww / 2 + 30} ${yy}`} stroke={edge} strokeOpacity={0.35} strokeWidth={6} />
          {i < tiers - 1 ? <rect x={x - ww * 0.32} y={yy - w * 0.2} width={ww * 0.64} height={w * 0.05} fill={c} opacity={0.75} /> : null}
        </g>
      );
    })}
    {mustaka ? <path d={`M ${x} ${y - (tiers - 1) * w * 0.2 - w * 0.16 - 50} l 14 50 h -28 Z`} fill={c} /> : null}
  </g>
);

const Masjid: React.FC<S> = ({ lt, d, p, t }) => {
  const gaya: string = p.gaya || "demak";
  const s = sky(p.waktu || "senja");
  const night = p.waktu === "malam";
  const near = p.dekat ? 1.3 : 1;
  const z = near * interpolate(lt, [0, d], [1, 1.06], clamp);
  const wall = night ? "#2a2230" : gaya === "aceh" ? "#d8cfbc" : "#cdbb98";
  const roof = night ? "#120c14" : "#3a2a22";
  if (p.tatal) {
    // inside: four soko guru pillars, one made of bound wood chips (the legend, labelled by the tag)
    return (
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 30%, #5a3a1e 0%, #1a0f08 75%)" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <rect x={0} y={820} width={W} height={260} fill="#2a1a0e" />
          {[420, 780, 1140, 1500].map((x, i) => (
            <g key={i}>
              <rect x={x - 40} y={60} width={80} height={770} fill={i === 2 ? "#8a6236" : "#6a4422"} />
              {i === 2 ? Array.from({ length: 40 }).map((_, j) => <rect key={j} x={x - 40 + (j % 4) * 20} y={70 + Math.floor(j / 4) * 76} width={18} height={70} fill={["#9a7040", "#7a5228", "#a87e48"][j % 3]} />) : null}
              {i === 2 ? [200, 420, 640].map((yy) => <rect key={yy} x={x - 46} y={yy} width={92} height={14} fill="#3a2414" />) : null}
            </g>
          ))}
          <rect x={0} y={40} width={W} height={40} fill="#3a2414" />
          {[0, 1, 2].map((i) => <g key={i}><path d={`M ${600 + i * 360} 80 l 0 120`} stroke="#3a2414" strokeWidth={3} /><circle cx={600 + i * 360} cy={220} r={50} fill="#ffcf7a" opacity={0.18 + 0.05 * Math.sin(t * 2 + i)} /><circle cx={600 + i * 360} cy={220} r={14} fill="#ffe0a0" /></g>)}
          <Label x={W / 2} y={H - 290} text="Soko guru (ilustrasi)" lt={lt} at={0.6} size={30} anchor="middle" />
        </svg>
      </AbsoluteFill>
    );
  }
  const tiers = gaya === "aceh" ? 4 : gaya === "kuno" ? 2 : 3;
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`mj${p.waktu}`} t={t} horizon={700} />
        <Hills y={700} c={s.far} amp={16} seed={9} />
        <g transform={`translate(${W / 2} 900) scale(${z}) translate(${-W / 2} -900)`}>
          <Tree x={300} y={880} s={1.3} c={s.ink} />
          <Tree x={1620} y={880} s={1.4} c={s.ink} />
          <Palm x={170} y={900} s={1.1} c={s.ink} t={t} />
          {/* serambi (front hall) and the main hall with the tiered roof */}
          <rect x={560} y={760} width={800} height={150} fill={wall} />
          {Array.from({ length: 9 }).map((_, i) => <rect key={i} x={580 + i * 92} y={770} width={12} height={140} fill={roof} opacity={0.55} />)}
          <path d="M 520 760 L 600 700 L 1320 700 L 1400 760 Z" fill={roof} />
          <rect x={700} y={500} width={520} height={210} fill={wall} />
          {[0, 1, 2].map((i) => <rect key={i} x={790 + i * 150} y={560} width={60} height={110} rx={30} fill={night ? "#ffcf7a" : "#3a2a22"} opacity={night ? 0.8 : 0.6} />)}
          <TieredRoof x={960} y={510} w={620} tiers={tiers} c={roof} />
          <rect x={0} y={900} width={W} height={180} fill={s.ink} />
          {night || p.waktu === "senja" ? [620, 860, 1060, 1300].map((x, i) => <g key={i}><circle cx={x} cy={880} r={40} fill="#ffcf7a" opacity={0.18 + 0.05 * Math.sin(t * 3 + i)} /><circle cx={x} cy={880} r={9} fill="#ffe0a0" /></g>) : null}
        </g>
        <Birds t={t} n={night ? 0 : 5} y={250} c={s.ink} />
        <Label x={70} y={H - 290} text={gaya === "demak" ? "Masjid Agung Demak (ilustrasi)" : gaya === "aceh" ? "Masjid beratap tumpang, Aceh (ilustrasi)" : "Masjid tua beratap tumpang (ilustrasi)"} lt={lt} at={0.8} size={26} />
      </svg>
    </AbsoluteFill>
  );
};

const Menara: React.FC<S> = ({ lt, p, t }) => {
  const s = sky(p.waktu || "senja");
  const brick = p.waktu === "malam" ? "#4a2420" : "#a4482e";
  const dark = p.waktu === "malam" ? "#2a1210" : "#6e2c1a";
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`mn${p.waktu}`} t={t} horizon={760} />
        <Hills y={780} c={s.far} amp={12} seed={12} />
        <g transform="translate(960 960)">
          <path d="M -230 0 L -210 -120 L 210 -120 L 230 0 Z" fill={dark} />
          <path d="M -170 -120 L -150 -560 L 150 -560 L 170 -120 Z" fill={brick} />
          {Array.from({ length: 14 }).map((_, i) => <path key={i} d={`M ${-165 + i * 1.4} ${-150 - i * 30} L ${165 - i * 1.4} ${-150 - i * 30}`} stroke={dark} strokeWidth={4} opacity={0.6} />)}
          {[-300, -420].map((y) => <g key={y}>{[-90, -30, 30, 90].map((x) => <rect key={x} x={x - 18} y={y} width={36} height={60} fill={dark} />)}</g>)}
          <rect x={-60} y={-280} width={120} height={160} fill={dark} />
          <path d="M -190 -560 L 190 -560 L 170 -600 L -170 -600 Z" fill={dark} />
          {/* the roof pavilion on top */}
          {[-110, 110].map((x) => <rect key={x} x={x - 8} y={-700} width={16} height={100} fill={dark} />)}
          <path d="M -200 -700 L 0 -820 L 200 -700 Z" fill="#3a2418" />
          <path d="M -130 -760 L 0 -860 L 130 -760 Z" fill="#3a2418" />
          {p.waktu === "malam" ? <circle cx={0} cy={-650} r={60} fill="#ffcf7a" opacity={0.2 + 0.05 * Math.sin(t * 2)} /> : null}
        </g>
        <rect x={0} y={960} width={W} height={120} fill={s.ink} />
        <Tree x={300} y={970} s={1.2} c={s.ink} />
        <Tree x={1640} y={970} s={1.3} c={s.ink} />
        <Label x={70} y={H - 290} text="Menara Kudus (ilustrasi)" lt={lt} at={0.8} size={28} />
      </svg>
    </AbsoluteFill>
  );
};

const Gapura: React.FC<S> = ({ lt, p, t }) => {
  const s = sky(p.waktu || "senja");
  const brick = p.waktu === "malam" ? "#3a1e1a" : "#9a4a30";
  const dark = p.waktu === "malam" ? "#1e0e0c" : "#5e2a1a";
  const fade = p.redup ? interpolate(lt, [0, 4], [1, 0.55], clamp) : 1;
  const half = (side: number) => (
    <g transform={`scale(${side} 1)`}>
      <path d="M 40 0 L 40 -520 L 70 -560 L 110 -600 L 150 -560 L 200 -540 L 240 -470 L 260 -400 L 260 0 Z" fill={brick} />
      {Array.from({ length: 16 }).map((_, i) => <path key={i} d={`M 40 ${-30 - i * 32} L 260 ${-30 - i * 32}`} stroke={dark} strokeWidth={3} opacity={0.5} />)}
      <path d="M 40 -520 L 40 0" stroke={dark} strokeWidth={8} />
    </g>
  );
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`gp${p.waktu}`} t={t} horizon={780} />
        <Hills y={780} c={s.far} amp={10} seed={14} />
        <g transform="translate(960 960)">{half(1)}{half(-1)}</g>
        <path d="M 900 960 L 1020 960 L 1200 1080 L 720 1080 Z" fill="#000" opacity={0.15} />
        <rect x={0} y={960} width={W} height={120} fill={s.ink} />
        <Tree x={280} y={970} s={1.4} c={s.ink} />
        <Tree x={1650} y={970} s={1.2} c={s.ink} />
        {[[1400, 990], [1480, 1000], [470, 995]].map(([x, y], i) => <NisanStone key={i} gaya="troloyo" x={x} y={y} s={0.16} />)}
        <Label x={70} y={H - 290} text="Trowulan · bekas pusat Majapahit" lt={lt} at={0.8} size={28} />
      </svg>
    </AbsoluteFill>
  );
};

const Istana: React.FC<S> = ({ lt, p, t }) => {
  const gaya: string = p.gaya || "melayu";
  const s = sky(p.lampu ? "malam" : gaya === "bugis" ? "pagi" : gaya === "maluku" ? "siang" : "senja");
  const wood = p.lampu ? "#2a1e22" : "#6a4426";
  const roof = p.lampu ? "#140c10" : "#3a2418";
  const lit = !!p.lampu;
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`is${gaya}${lit}`} t={t} horizon={720} />
        {gaya === "maluku" ? <path d="M 200 760 L 640 330 Q 700 290 760 330 L 1200 760 Z" fill={s.far} /> : <Hills y={740} c={s.far} amp={18} seed={20} />}
        {gaya === "melayu" ? (
          <g transform="translate(960 900)">
            {Array.from({ length: 9 }).map((_, i) => <rect key={i} x={-420 + i * 105} y={-140} width={14} height={140} fill={wood} />)}
            <rect x={-460} y={-330} width={920} height={200} fill={wood} />
            {Array.from({ length: 8 }).map((_, i) => <rect key={i} x={-420 + i * 110} y={-290} width={50} height={110} fill={lit ? "#ffcf7a" : "#000"} opacity={lit ? 0.75 : 0.3} />)}
            <path d="M -520 -330 L -300 -560 L 300 -560 L 520 -330 Z" fill={roof} />
            <path d="M -320 -560 L -160 -720 L 160 -720 L 320 -560 Z" fill={roof} />
            <path d="M -180 -720 L 0 -840 L 180 -720 Z" fill={roof} />
            <path d="M -140 -160 L -60 -10 L 60 -10 L 140 -160" fill="none" stroke={wood} strokeWidth={10} />
          </g>
        ) : gaya === "bugis" ? (
          <g transform="translate(960 900)">
            {Array.from({ length: 7 }).map((_, i) => <rect key={i} x={-360 + i * 120} y={-200} width={16} height={200} fill={wood} />)}
            <rect x={-400} y={-400} width={800} height={210} fill={wood} />
            <path d="M -460 -400 L 0 -780 L 460 -400 Z" fill={roof} />
            <path d="M -40 -780 L -90 -860 M 40 -780 L 90 -860" stroke={roof} strokeWidth={18} strokeLinecap="round" />
            {[-200, 0, 200].map((x) => <rect key={x} x={x - 30} y={-350} width={60} height={110} fill={lit ? "#ffcf7a" : "#000"} opacity={lit ? 0.75 : 0.3} />)}
            <path d="M 300 -200 L 480 0" stroke={wood} strokeWidth={14} />
          </g>
        ) : gaya === "maluku" ? (
          <g transform="translate(1250 900)">
            <rect x={-380} y={-260} width={760} height={260} fill={p.lampu ? "#2a2228" : "#e3d6b8"} />
            {Array.from({ length: 6 }).map((_, i) => <rect key={i} x={-330 + i * 120} y={-210} width={60} height={120} rx={30} fill={lit ? "#ffcf7a" : "#3a2a22"} opacity={lit ? 0.8 : 0.5} />)}
            <path d="M -440 -260 L 0 -470 L 440 -260 Z" fill={roof} />
            <rect x={-500} y={0} width={1000} height={20} fill={wood} />
          </g>
        ) : (
          <g transform="translate(960 900)">
            {/* Javanese pendopo (joglo) behind a split gate */}
            <rect x={-480} y={-60} width={960} height={60} fill="#5a4030" />
            {[-380, -200, 200, 380].map((x) => <rect key={x} x={x - 10} y={-300} width={20} height={240} fill={wood} />)}
            <path d="M -560 -300 L -260 -420 L 260 -420 L 560 -300 Z" fill={roof} />
            <path d="M -260 -420 L -120 -560 L 120 -560 L 260 -420 Z" fill={roof} />
            {lit ? [-280, 0, 280].map((x) => <g key={x}><circle cx={x} cy={-250} r={44} fill="#ffcf7a" opacity={0.22} /><circle cx={x} cy={-250} r={10} fill="#ffe0a0" /></g>) : null}
          </g>
        )}
        <rect x={0} y={900} width={W} height={180} fill={s.ink} />
        <Palm x={180} y={930} s={1.2} c={s.ink} t={t} />
        <Tree x={1720} y={920} s={1.2} c={s.ink} />
        {p.nama ? <Label x={70} y={H - 290} text={p.nama} lt={lt} at={0.8} size={30} /> : null}
      </svg>
    </AbsoluteFill>
  );
};

const Pesantren: React.FC<S> = ({ lt, p, t }) => {
  const s = sky(p.waktu || "malam");
  const night = p.waktu === "malam" || p.waktu === "senja";
  const wood = night ? "#2a1e1a" : "#7a5434";
  const roof = night ? "#140c0c" : "#4a2e1e";
  const base = p.bukit ? 760 : 880;
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`pe${p.waktu}`} t={t} horizon={700} />
        {p.bukit ? <path d={`M -100 ${H} L 300 ${base} Q 960 ${base - 120} 1620 ${base} L 2020 ${H} Z`} fill={s.far} /> : <Hills y={720} c={s.far} amp={14} seed={22} />}
        {/* langgar (prayer hall) with a tiered roof, dormitories, a gate */}
        <g transform={`translate(560 ${base + 20})`}>
          <rect x={-180} y={-180} width={360} height={180} fill={wood} />
          {[-110, 0, 110].map((x) => <rect key={x} x={x - 28} y={-140} width={56} height={100} fill={night ? "#ffcf7a" : "#2a1e14"} opacity={night ? 0.78 : 0.5} />)}
          <TieredRoof x={0} y={-180} w={420} tiers={2} c={roof} />
        </g>
        {[0, 1].map((i) => (
          <g key={i} transform={`translate(${1050 + i * 430} ${base + 40})`}>
            <rect x={-190} y={-150} width={380} height={150} fill={wood} />
            {Array.from({ length: 5 }).map((_, j) => <rect key={j} x={-160 + j * 70} y={-110} width={40} height={60} fill={night ? "#ffcf7a" : "#2a1e14"} opacity={night ? 0.55 + 0.2 * random(`w${i}${j}`) : 0.45} />)}
            <path d="M -230 -150 L 0 -280 L 230 -150 Z" fill={roof} />
          </g>
        ))}
        {p.ampel ? <g transform={`translate(240 ${base + 40})`}><rect x={-80} y={-200} width={30} height={200} fill={wood} /><rect x={50} y={-200} width={30} height={200} fill={wood} /><path d="M -110 -200 L 0 -270 L 110 -200 Z" fill={roof} /></g> : null}
        <rect x={0} y={base + 40} width={W} height={H - base} fill={s.ink} />
        {/* sandals in a row and a rehal with an open book in the foreground */}
        {Array.from({ length: 8 }).map((_, i) => <ellipse key={i} cx={420 + i * 34} cy={base + 70} rx={13} ry={6} fill={night ? "#3a2a22" : "#5a3a22"} />)}
        <g transform={`translate(1500 ${base + 150})`}>
          <path d="M -90 0 L 0 -60 L 90 0 M -90 -60 L 0 0 L 90 -60" stroke={night ? "#5a4030" : "#8a6440"} strokeWidth={12} fill="none" />
          <path d="M -100 -70 Q -50 -90 0 -70 Q 50 -90 100 -70 L 100 -30 Q 50 -50 0 -30 Q -50 -50 -100 -30 Z" fill="#efe2c2" />
        </g>
        {night ? [380, 760, 1260, 1700].map((x, i) => <g key={i}><path d={`M ${x} ${base - 260} l 0 40`} stroke={s.ink} strokeWidth={3} /><circle cx={x} cy={base - 200} r={46} fill="#ffcf7a" opacity={0.2 + 0.06 * Math.sin(t * 2.4 + i)} /><circle cx={x} cy={base - 200} r={11} fill="#ffe2a2" /></g>) : null}
        <Palm x={140} y={base + 60} s={1.0} c={s.ink} t={t} />
        <Label x={70} y={H - 290} text={p.ampel ? "Ampel Denta, Surabaya (ilustrasi)" : p.bukit ? "Giri, Gresik (ilustrasi)" : "Pesantren (ilustrasi)"} lt={lt} at={0.8} size={26} />
      </svg>
    </AbsoluteFill>
  );
};

const Gong: React.FC<{ x: number; y: number; r: number; c: string }> = ({ x, y, r, c }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={c} />
    <circle cx={x} cy={y} r={r * 0.72} fill="none" stroke="#000" strokeOpacity={0.25} strokeWidth={r * 0.08} />
    <circle cx={x} cy={y} r={r * 0.22} fill={c} stroke="#000" strokeOpacity={0.3} strokeWidth={r * 0.05} />
    <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.25} fill="#fff6c0" opacity={0.15} />
  </g>
);
const GamelanSet: React.FC<{ x: number; y: number; s?: number; t: number }> = ({ x, y, s = 1, t }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {/* gong stand */}
    <rect x={-480} y={-420} width={20} height={420} fill="#5a2e1a" /><rect x={-200} y={-420} width={20} height={420} fill="#5a2e1a" />
    <rect x={-500} y={-440} width={340} height={30} rx={8} fill="#7a3a1e" />
    <path d="M -330 -410 L -330 -370" stroke="#3a1a0e" strokeWidth={4} />
    <g transform={`rotate(${Math.sin(t * 0.8) * 1.2} -330 -370)`}><Gong x={-330} y={-230} r={130} c="#b98a3a" /></g>
    {/* bonang: rows of small kettles */}
    <rect x={-80} y={-150} width={560} height={110} rx={10} fill="#7a3a1e" />
    {Array.from({ length: 2 }).flatMap((_, r) => Array.from({ length: 7 }).map((__, i) => <Gong key={`${r}${i}`} x={-40 + i * 76} y={-150 + r * 50} r={26} c="#c9993f" />))}
    {/* saron */}
    <rect x={-120} y={-20} width={420} height={60} rx={8} fill="#6a321a" />
    {Array.from({ length: 7 }).map((_, i) => <rect key={i} x={-100 + i * 56} y={-34} width={44} height={22} rx={4} fill="#d4a64a" />)}
  </g>
);

const Gamelan: React.FC<S> = ({ lt, p, t }) => {
  if (p.sekaten) {
    const s = sky("malam");
    return (
      <AbsoluteFill>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <Backdrop s={s} id="gsk" t={t} horizon={700} />
          <g opacity={0.95}>
            <rect x={760} y={500} width={400} height={200} fill="#1a1420" />
            <TieredRoof x={960} y={510} w={480} tiers={3} c="#0c080e" />
          </g>
          <rect x={0} y={700} width={W} height={380} fill="#151018" />
          {[300, 1620].map((x, i) => (
            <g key={i}>
              <path d={`M ${x - 240} 700 L ${x} 560 L ${x + 240} 700 Z`} fill="#0e0a10" />
              <rect x={x - 220} y={700} width={440} height={20} fill="#2a1e1a" />
              <GamelanSet x={x + 80} y={960} s={0.55} t={t} />
              <circle cx={x} cy={640} r={70} fill="#ffcf7a" opacity={0.12 + 0.04 * Math.sin(t * 2 + i)} />
            </g>
          ))}
          {[620, 860, 1060, 1300].map((x, i) => <g key={i}><circle cx={x} cy={680} r={30} fill="#ffcf7a" opacity={0.2 + 0.05 * Math.sin(t * 3 + i)} /><circle cx={x} cy={680} r={8} fill="#ffe0a0" /></g>)}
          <Label x={70} y={H - 290} text="Sekaten: dua perangkat gamelan di halaman masjid (ilustrasi)" lt={lt} at={0.8} size={26} />
        </svg>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 30%, #5a3418 0%, #1a0e08 70%)" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <rect x={0} y={760} width={W} height={320} fill="#2a180c" />
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={200 + i * 380} y={0} width={30} height={780} fill="#3a2010" />)}
        <circle cx={960} cy={160} r={380} fill="#ffcf7a" opacity={0.08 + 0.02 * Math.sin(t * 2)} />
        <GamelanSet x={1060} y={900} s={1.1} t={t} />
        <Label x={70} y={H - 290} text="Gamelan" lt={lt} at={0.8} size={28} />
      </svg>
    </AbsoluteFill>
  );
};

const Wayang: React.FC<S> = ({ lt, t }) => {
  const flick = 0.9 + 0.06 * Math.sin(t * 9) + 0.04 * Math.sin(t * 23);
  const sway = Math.sin(t * 0.6) * 3;
  return (
    <AbsoluteFill style={{ background: "#0a0605" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <radialGradient id="kelir" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stopColor="#f6dca0" /><stop offset="0.7" stopColor="#c8904a" /><stop offset="1" stopColor="#5a3418" /></radialGradient>
        </defs>
        {/* the screen (kelir), lit from behind by the oil lamp (blencong) */}
        <rect x={210} y={110} width={1500} height={700} fill="url(#kelir)" opacity={flick} />
        <rect x={190} y={90} width={1540} height={30} fill="#3a1a0c" />
        <rect x={190} y={800} width={1540} height={30} fill="#3a1a0c" />
        {/* the gunungan (kayon): the tree-of-life shadow, no characters */}
        <g transform={`translate(960 790) rotate(${sway})`} opacity={0.92}>
          <path d="M 0 -620 C 120 -520 230 -360 250 -200 C 260 -100 230 -40 200 0 L -200 0 C -230 -40 -260 -100 -250 -200 C -230 -360 -120 -520 0 -620 Z" fill="#1a0c06" />
          {Array.from({ length: 9 }).map((_, i) => <path key={i} d={`M 0 ${-80 - i * 55} C ${60 + i * 6} ${-110 - i * 55} ${110 - i * 6} ${-150 - i * 55} ${150 - i * 12} ${-140 - i * 55} M 0 ${-80 - i * 55} C ${-60 - i * 6} ${-110 - i * 55} ${-110 + i * 6} ${-150 - i * 55} ${-150 + i * 12} ${-140 - i * 55}`} stroke="#d89a50" strokeWidth={4} fill="none" opacity={0.4} />)}
          <rect x={-8} y={0} width={16} height={260} fill="#1a0c06" />
          <rect x={-90} y={-120} width={180} height={110} fill="none" stroke="#d89a50" strokeWidth={4} opacity={0.4} />
        </g>
        {/* banana trunk at the bottom where the puppets are stuck, and the lamp */}
        <rect x={210} y={830} width={1500} height={70} rx={30} fill="#2a3a1e" />
        <g transform="translate(960 40)">
          <path d="M -40 0 L 40 0 L 20 50 L -20 50 Z" fill="#6a4a1e" />
          <circle cx={0} cy={70} r={60} fill="#ffcf7a" opacity={0.3 * flick} />
          <path d={`M 0 50 Q ${8 + Math.sin(t * 11) * 4} 80 0 100 Q -8 80 0 50 Z`} fill="#ffd27a" />
        </g>
        <GamelanSet x={1500} y={1080} s={0.45} t={t} />
        <Label x={70} y={H - 290} text="Wayang kulit: gunungan di balik kelir" lt={lt} at={0.8} size={26} />
      </svg>
    </AbsoluteFill>
  );
};

const Koin: React.FC<S> = ({ lt, t }) => (
  <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #3a1420 0%, #12060a 75%)" }}>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      {[[760, 520, 170], [1130, 470, 140], [980, 700, 120], [600, 740, 100], [1330, 700, 110]].map(([x, y, r], i) => {
        const sh = (Math.sin(t * 0.8 + i) + 1) / 2;
        return (
          <g key={i} opacity={interpolate(lt, [0.2 + i * 0.25, 0.6 + i * 0.25], [0, 1], clamp)}>
            <ellipse cx={x + 10} cy={y + 16} rx={r} ry={r * 0.96} fill="#000" opacity={0.4} />
            <circle cx={x} cy={y} r={r} fill="#c99a32" />
            <circle cx={x} cy={y} r={r * 0.86} fill="#e0b448" />
            <circle cx={x} cy={y} r={r * 0.86} fill="none" stroke="#9a7020" strokeWidth={r * 0.04} strokeDasharray={`${r * 0.08} ${r * 0.06}`} />
            <Script x={x - r * 0.55} y={y - r * 0.28} w={r * 1.1} rows={3} c="#8a6218" gap={r * 0.28} seed={`k${i}`} sw={r * 0.035} o={0.8} />
            <path d={`M ${x - r * 0.7} ${y - r * 0.5} A ${r * 0.86} ${r * 0.86} 0 0 1 ${x + r * 0.2} ${y - r * 0.82}`} stroke="#fff6c0" strokeWidth={r * 0.06} opacity={0.2 + sh * 0.35} fill="none" strokeLinecap="round" />
          </g>
        );
      })}
      <Label x={W / 2} y={H - 290} text="Dirham emas Samudera Pasai · ±1 cm (ilustrasi)" lt={lt} at={1.2} size={28} anchor="middle" />
    </svg>
  </AbsoluteFill>
);

const Kalender: React.FC<S> = ({ lt, p, t }) => {
  const merge = interpolate(lt, [0.5, 3.5], [0, 1], ease);
  const rot = p.putar ? t * 4 : t * 1.5;
  const ring = (r: number, label: string, c: string, dir: number, n: number) => (
    <g transform={`rotate(${rot * dir})`}>
      <circle r={r} fill="none" stroke={c} strokeWidth={6} />
      {Array.from({ length: n }).map((_, i) => <g key={i} transform={`rotate(${(i * 360) / n})`}><rect x={-3} y={-r - 16} width={6} height={32} fill={c} /></g>)}
      <text y={-r - 34} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={30} fill={c} transform={`rotate(${-rot * dir})`}>{label}</text>
    </g>
  );
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, #2a2240 0%, ${NAVY} 75%)` }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Stars n={60} seed="kal" t={t} h={H} />
        <g transform={`translate(${960 - (1 - merge) * 330} 540)`}>
          <circle r={70} fill="#ffcf6a" opacity={0.9} />
          {ring(200, "Kalender Saka (matahari)", "#f2a65a", 1, 12)}
        </g>
        <g transform={`translate(${960 + (1 - merge) * 330} 540)`}>
          <path d="M -30 -60 A 64 64 0 1 0 30 50 A 52 52 0 1 1 -30 -60 Z" fill="#e8e0c8" />
          {ring(290, "Kalender Hijriah (bulan)", "#9ec5e8", -1, 12)}
        </g>
        <g opacity={interpolate(lt, [3.2, 4.0], [0, 1], clamp)}>
          <rect x={W / 2 - 330} y={890} width={660} height={90} rx={45} fill={NAVY} opacity={0.85} />
          <rect x={W / 2 - 330} y={890} width={660} height={90} rx={45} fill="none" stroke={GOLD} strokeWidth={3} />
          <text x={W / 2} y={950} textAnchor="middle" fontFamily={LORA} fontWeight={700} fontSize={46} fill={GOLD}>Kalender Jawa · 1633</text>
        </g>
      </svg>
    </AbsoluteFill>
  );
};

const Penutup: React.FC<S> = ({ p, t }) => {
  const s = sky(p.terang ? "pagi" : "fajar");
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`pnt${p.terang}`} t={t} horizon={650} />
        <Sea y={650} s={s} t={t} />
        <path d="M 0 700 Q 300 620 620 690 L 620 1080 L 0 1080 Z" fill={s.ink} opacity={0.85} />
        <path d="M 1300 700 Q 1600 610 1920 680 L 1920 1080 L 1300 1080 Z" fill={s.ink} opacity={0.85} />
        <g transform="translate(330 700)"><rect x={-90} y={-70} width={180} height={70} fill={s.ink} /><TieredRoof x={0} y={-70} w={220} tiers={3} c={s.ink} /></g>
        <g transform="translate(1640 690) scale(0.8)"><rect x={-90} y={-70} width={180} height={70} fill={s.ink} /><TieredRoof x={0} y={-70} w={220} tiers={2} c={s.ink} /></g>
        <Palm x={520} y={720} s={0.8} c={s.ink} t={t} />
        <Palm x={1400} y={720} s={0.9} c={s.ink} t={t} />
        <Ship x={960 + Math.sin(t * 0.05) * 80} y={800} s={0.55} kind="jong" c={s.ink} sail="#efe0bf" t={t} />
        <Birds t={t} n={7} y={260} c={s.ink} />
      </svg>
    </AbsoluteFill>
  );
};

const Sawah: React.FC<S> = ({ lt, p, t }) => {
  const s = sky(p.waktu || "pagi");
  return (
    <AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Backdrop s={s} id={`sw${p.waktu}`} t={t} horizon={600} />
        <path d="M 900 600 L 1150 380 Q 1200 350 1250 380 L 1500 600 Z" fill={s.far} opacity={0.7} />
        <Hills y={600} c={s.far} amp={14} seed={31} />
        {/* terraced paddies with water channels that catch the sky */}
        {Array.from({ length: 7 }).map((_, i) => {
          const y = 620 + i * 66 + i * i * 4;
          return (
            <g key={i}>
              <path d={`M -50 ${y} Q 600 ${y - 24 + i * 3} 1100 ${y + 6} T 1970 ${y - 10} L 1970 ${y + 70 + i * 8} L -50 ${y + 70 + i * 8} Z`} fill={i % 2 ? "#5f8a3e" : "#6f9a46"} />
              <path d={`M -50 ${y + 4} Q 600 ${y - 20 + i * 3} 1100 ${y + 10} T 1970 ${y - 6}`} stroke="#9fd0e0" strokeWidth={6 + i} opacity={0.55} fill="none" />
              {Array.from({ length: 26 }).map((__, j) => <path key={j} d={`M ${j * 78 + (i % 2) * 30} ${y + 40 + i * 4} l 4 -18 m 4 18 l 6 -14`} stroke="#3e6a2a" strokeWidth={3} opacity={0.6} />)}
            </g>
          );
        })}
        {/* a small wooden sluice in the channel */}
        <g transform="translate(1320 820)"><rect x={-60} y={-40} width={120} height={14} fill="#5a3a22" /><rect x={-50} y={-40} width={14} height={60} fill="#5a3a22" /><rect x={36} y={-40} width={14} height={60} fill="#5a3a22" /></g>
        <Palm x={180} y={700} s={0.9} c={s.ink} t={t} />
        <Birds t={t} n={4} y={260} c={s.ink} />
        <Label x={70} y={H - 290} text="Sawah & pengairan (ilustrasi)" lt={lt} at={0.8} size={26} />
      </svg>
    </AbsoluteFill>
  );
};

const SCENES: Record<string, React.FC<S>> = {
  sawah: Sawah,
  nisan: Nisan, peta_samudra: PetaSamudra, peta_nusantara: PetaNusantara, garis_waktu: GarisWaktu, judul: Judul, kitab: Kitab, kapal: Kapal,
  pelabuhan: Pelabuhan, pasar: Pasar, rempah: Rempah, artefak: Artefak, pantai: Pantai, pulau_cengkih: PulauCengkih, teori: Teori, daftar: Daftar,
  bukit: Bukit, gapura: Gapura, koin: Koin, istana: Istana, masjid: Masjid, menara: Menara, pesantren: Pesantren, wayang: Wayang, gamelan: Gamelan,
  kalender: Kalender, penutup: Penutup,
};
const NO_CAM = new Set(["peta_samudra", "peta_nusantara", "garis_waktu", "teori", "daftar", "judul", "kalender"]);

/** slow camera on every illustrated scene: push in and drift, direction alternates by scene */
const SceneView: React.FC<{ sc: DokProps["scenes"][number]; t: number }> = ({ sc, t }) => {
  const C = SCENES[sc.id] || Penutup;
  const d = Math.max(0.5, sc.end - sc.start);
  const lt = t - sc.start;
  const u = Math.min(1, Math.max(0, lt / Math.max(8, d)));
  const dir = sc.k % 4;
  const cam = NO_CAM.has(sc.id) ? "none"
    : `scale(${1.04 + 0.07 * u}) translate(${(dir === 0 ? -1 : dir === 1 ? 1 : dir === 2 ? -0.5 : 0.5) * 30 * u}px, ${(dir >= 2 ? -1 : 0.4) * 14 * u}px)`;
  return (
    <AbsoluteFill style={{ transform: cam, transformOrigin: "50% 55%" }}>
      <C t={t} lt={lt} d={d} p={sc.p || {}} k={sc.k} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- overlays
const Caption: React.FC<{ P: DokProps; t: number }> = ({ P, t }) => {
  let cap: DokProps["lines"][number]["caps"][number] | null = null;
  for (const l of P.lines) {
    if (t < l.start - 0.4 || t > l.end + 0.6) continue;
    for (const c of l.caps) if (t >= c.s - 0.15 && t <= c.e + 0.35) cap = c;
    if (!cap && l.caps.length) {
      const nxt = l.caps.find((c) => c.s > t);
      const prv = [...l.caps].reverse().find((c) => c.e < t);
      if (prv && nxt && nxt.s - prv.e < 0.9) cap = prv;
    }
  }
  if (!cap) return null;
  const o = interpolate(t, [cap.s - 0.15, cap.s], [0, 1], clamp) * interpolate(t, [cap.e + 0.2, cap.e + 0.35], [1, 0], clamp);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 70, display: "flex", justifyContent: "center", opacity: o }}>
      <div style={{ maxWidth: 1560, padding: "14px 34px 18px", borderRadius: 20, background: "rgba(8,12,22,0.62)", fontFamily: SANS, fontWeight: 700, fontSize: 48, lineHeight: 1.25,
        color: CREAM, textAlign: "center", textShadow: "0 2px 8px rgba(0,0,0,.7)" }}>
        {cap.w.map((w, i) => {
          const on = t >= w.s - 0.03 && t <= w.e + 0.05;
          const done = t > w.e;
          return <span key={i} style={{ color: on ? GOLD : done ? CREAM : "rgba(243,231,204,0.72)" }}>{w.w}{i < cap!.w.length - 1 ? " " : ""}</span>;
        })}
      </div>
    </div>
  );
};

const lineAt = (P: DokProps, t: number) => P.lines.find((l) => t >= l.start - 0.4 && t <= l.end + 0.6);

const YearCard: React.FC<{ P: DokProps; t: number }> = ({ P, t }) => {
  const l = P.lines.find((x) => (x.tahun || x.angka) && t >= x.start - 0.4 && t <= Math.max(x.end, x.start + 4) + 0.5);
  if (!l) return null;
  const a0 = l.start - 0.4, a1 = Math.max(l.end, l.start + 4) + 0.5;
  const o = interpolate(t, [a0, a0 + 0.5, a1 - 0.5, a1], [0, 1, 1, 0], clamp);
  const big = l.angka ? l.angka.besar : l.tahun;
  const sub = l.angka ? l.angka.kecil : l.tahun_sub;
  return (
    <div style={{ position: "absolute", left: 80, top: 150, opacity: o, transform: `translateX(${(1 - o) * -40}px)` }}>
      <div style={{ display: "flex", alignItems: "stretch", gap: 22 }}>
        <div style={{ width: 8, borderRadius: 4, background: GOLD }} />
        <div>
          <div style={{ fontFamily: LORA, fontWeight: 700, fontSize: 104, lineHeight: 1, color: GOLD, textShadow: "0 4px 24px rgba(0,0,0,.7)" }}>{big}</div>
          {sub ? <div style={{ marginTop: 10, fontFamily: SANS, fontWeight: 700, fontSize: 32, color: CREAM, textShadow: "0 2px 10px rgba(0,0,0,.8)", maxWidth: 820 }}>{sub}</div> : null}
        </div>
      </div>
    </div>
  );
};

const SourceTag: React.FC<{ P: DokProps; t: number }> = ({ P, t }) => {
  const l = lineAt(P, t);
  if (!l?.sumber_layar) return null;
  const o = interpolate(t, [l.start + 0.2, l.start + 0.6, l.end + 0.4, l.end + 0.8], [0, 1, 1, 0], clamp);
  return (
    <div style={{ position: "absolute", right: 60, top: 128, maxWidth: 760, opacity: o, padding: "10px 18px", borderRadius: 12, background: "rgba(8,12,22,0.66)",
      fontFamily: SANS, fontWeight: 600, fontSize: 23, lineHeight: 1.3, color: "#d9cba8", textAlign: "right" }}>
      <span style={{ color: GOLD, fontWeight: 800, letterSpacing: 1 }}>SUMBER </span>{l.sumber_layar}
    </div>
  );
};

const LegendTag: React.FC<{ P: DokProps; t: number }> = ({ P, t }) => {
  const l = lineAt(P, t);
  if (!l?.tag) return null;
  const o = interpolate(t, [l.start - 0.3, l.start + 0.1, l.end + 0.3, l.end + 0.6], [0, 1, 1, 0], clamp);
  return (
    <div style={{ position: "absolute", top: 48, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: o }}>
      <div style={{ padding: "10px 26px", borderRadius: 999, border: `3px solid ${GOLD}`, background: "rgba(40,24,6,0.78)", fontFamily: SANS, fontWeight: 800, fontSize: 30,
        letterSpacing: 3, color: GOLD }}>✦ {l.tag}</div>
    </div>
  );
};

const ChapterPill: React.FC<{ P: DokProps; t: number }> = ({ P, t }) => {
  const ch = [...P.chapters].reverse().find((c) => t >= c.t);
  if (!ch) return null;
  const o = ch.no === 1 ? interpolate(t, [2, 3], [0, 0.9], clamp) : interpolate(t, [ch.t + ch.d, ch.t + ch.d + 0.6], [0, 0.9], clamp);
  return (
    <div style={{ position: "absolute", left: 60, top: 52, opacity: o, display: "flex", alignItems: "center", gap: 12, padding: "8px 18px 8px 10px", borderRadius: 999,
      background: "rgba(8,12,22,0.55)", fontFamily: SANS, fontWeight: 700, fontSize: 24, color: CREAM }}>
      <span style={{ padding: "4px 12px", borderRadius: 999, background: GOLD, color: INK, fontWeight: 800 }}>{ch.no === 1 ? "PEMBUKA" : `BAB ${ch.no}`}</span>{ch.judul}
    </div>
  );
};

const ChapterCard: React.FC<{ P: DokProps; t: number }> = ({ P, t }) => {
  const ch = P.chapters.find((c) => c.d > 0 && t >= c.t && t < c.t + c.d);
  if (!ch) return null;
  const lt = t - ch.t;
  const o = interpolate(lt, [0, 0.45, ch.d - 0.5, ch.d], [0, 1, 1, 0], clamp);
  const film = ch.judul_film && lt < 3.1;
  const tx = film ? interpolate(lt, [0.2, 0.9, 2.5, 3.1], [0, 1, 1, 0], clamp) : interpolate(lt, [film ? 3.1 : 0.3, (film ? 3.1 : 0.3) + 0.7], [0, 1], ease);
  const bo = ch.judul_film ? interpolate(lt, [3.1, 3.7], [0, 1], ease) : tx;
  return (
    <AbsoluteFill style={{ opacity: o, background: `radial-gradient(circle at 50% 45%, #1d2d48 0%, ${NAVY} 60%, #04080f 100%)`, alignItems: "center", justifyContent: "center" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute" }}>
        <path d={NUSANTARA.d} fill={LAND} opacity={0.07} />
        <Star8 x={W / 2} y={300} r={56} c={GOLD} o={0.9} rot={lt * 10} />
        <line x1={W / 2 - 300 * bo} y1={720} x2={W / 2 + 300 * bo} y2={720} stroke={GOLD} strokeWidth={3} />
      </svg>
      {film ? (
        <div style={{ textAlign: "center", opacity: tx, transform: `translateY(${(1 - tx) * 20}px)` }}>
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 34, letterSpacing: 8, color: "#cdbf9f" }}>{P.seri.toUpperCase()}</div>
          <div style={{ marginTop: 18, fontFamily: LORA, fontWeight: 700, fontSize: 112, lineHeight: 1.08, color: CREAM, maxWidth: 1600 }}>{P.title}</div>
        </div>
      ) : (
        <div style={{ textAlign: "center", opacity: bo, transform: `translateY(${(1 - bo) * 24}px)` }}>
          <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 40, letterSpacing: 10, color: GOLD }}>BAB {ch.no}</div>
          <div style={{ marginTop: 16, fontFamily: LORA, fontWeight: 700, fontSize: 104, lineHeight: 1.1, color: CREAM, maxWidth: 1600 }}>{ch.judul}</div>
        </div>
      )}
    </AbsoluteFill>
  );
};

const Bell: React.FC<{ size: number; ring: number }> = ({ size, ring }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ transform: `rotate(${Math.sin(ring * 30) * 18 * Math.max(0, 1 - ring)}deg)`, transformOrigin: "50% 10%" }}>
    <path d="M12 2a1.5 1.5 0 0 0-1.5 1.5v.6A6.5 6.5 0 0 0 5.5 10.5V15l-2 2.5v1h17v-1l-2-2.5v-4.5a6.5 6.5 0 0 0-5-6.4v-.6A1.5 1.5 0 0 0 12 2zm-2.2 17.5a2.3 2.3 0 0 0 4.4 0z" fill="currentColor" />
  </svg>
);

const Outro: React.FC<{ P: DokProps; t: number }> = ({ P, t }) => {
  const lt = t - P.beats.endStart;
  if (lt < 0) return null;
  const fade = interpolate(lt, [0, 0.6], [0, 1], clamp);
  if (t >= P.beats.fileCard) {
    const l2 = t - P.beats.fileCard;
    const o = interpolate(l2, [0, 0.5], [0, 1], clamp);
    return (
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, #1d2d48 0%, ${NAVY} 60%, #04080f 100%)`, alignItems: "center", justifyContent: "center", opacity: o }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute" }}><Star8 x={W / 2} y={300} r={50} c={GOLD} rot={l2 * 8} /></svg>
        <div style={{ fontFamily: LORA, fontWeight: 700, fontSize: 76, color: CREAM, textAlign: "center" }}>Sumber lengkap ada di deskripsi</div>
        <div style={{ marginTop: 24, fontFamily: SANS, fontWeight: 600, fontSize: 34, color: "#cdbf9f", textAlign: "center", maxWidth: 1400 }}>
          Kemendikbud · Kemenag · NU Online · BRIN · jurnal kampus Islam · detik · tirto · Kompas · Wikipedia
        </div>
        <div style={{ marginTop: 40, fontFamily: SANS, fontWeight: 700, fontSize: 30, color: GOLD }}>Terima kasih sudah menonton</div>
      </AbsoluteFill>
    );
  }
  const pop = interpolate(lt, [1.9, 2.15, 2.35], [0, 1.08, 1], clamp);
  const press = lt >= DOK_CLICK_AT && lt < DOK_CLICK_AT + 0.14 ? 0.9 : 1;
  const clicked = lt >= DOK_CLICK_AT;
  const cur = interpolate(lt, [2.4, DOK_CLICK_AT - 0.05], [0, 1], ease);
  const curOn = interpolate(lt, [2.3, 2.5, DOK_CLICK_AT + 0.9, DOK_CLICK_AT + 1.2], [0, 1, 1, 0], clamp);
  const btnW = 620, btnH = 130;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, #1d2d48 0%, ${NAVY} 60%, #04080f 100%)`, alignItems: "center", justifyContent: "center", opacity: fade }}>
      <div style={{ display: "flex", alignItems: "center", gap: 28, opacity: interpolate(lt, [0.3, 1.0], [0, 1], clamp) }}>
        <LogoBadge variant="sirah" size={150} />
        <div style={{ fontFamily: LORA, fontWeight: 700, fontSize: 96, color: CREAM }}><RichText text={P.ending.big} hi={GOLD} base={CREAM} /></div>
      </div>
      <div style={{ position: "relative", marginTop: 56, transform: `scale(${pop * press})` }}>
        <div style={{ width: btnW, height: btnH, borderRadius: 999, background: clicked ? "#3a3a3a" : "#ff0000", display: "flex", alignItems: "center", justifyContent: "center", gap: 18,
          fontFamily: SANS, fontWeight: 800, fontSize: 56, color: "#fff", letterSpacing: 2, boxShadow: clicked ? "none" : "0 12px 40px rgba(255,30,60,.4)" }}>
          {clicked ? "SUBSCRIBED" : "SUBSCRIBE"}<span style={{ display: "flex" }}><Bell size={56} ring={clicked ? lt - DOK_CLICK_AT : 0} /></span>
        </div>
        <svg width={76} height={76} viewBox="0 0 24 24" style={{ position: "absolute", opacity: curOn, left: btnW * (0.62 + (1 - cur) * 0.55), top: btnH * (0.45 + (1 - cur) * 1.6),
          filter: "drop-shadow(0 4px 8px rgba(0,0,0,.8))" }}>
          <path d="M4 2l15 11.5-6.6.9 4 7.4-2.8 1.5-4-7.5L4 20z" fill="#fff" stroke="#000" strokeWidth="1.3" />
        </svg>
      </div>
      {P.ending.sub ? <div style={{ marginTop: 44, fontFamily: SANS, fontWeight: 700, fontSize: 40, color: "#d8cfc6", opacity: interpolate(lt, [2.6, 3.1], [0, 1], clamp) }}>{P.ending.sub}</div> : null}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- composition
const XF = 0.7; // crossfade between scenes
export const DokumenterWide: React.FC<DokProps> = (P) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const i = P.scenes.findIndex((s) => t >= s.start && t < s.end);
  const cur = i >= 0 ? P.scenes[i] : t < (P.scenes[0]?.start ?? 0) ? P.scenes[0] : null;
  const prev = i > 0 && t - P.scenes[i].start < XF && Math.abs(P.scenes[i - 1].end - P.scenes[i].start) < 0.05 ? P.scenes[i - 1] : null;
  const inCard = P.chapters.some((c) => c.d > 0 && t >= c.t && t < c.t + c.d);
  const inOutro = t >= P.beats.endStart;
  const curO = prev ? interpolate(t - P.scenes[i].start, [0, XF], [0, 1], clamp) : 1;
  const tailO = interpolate(t, [P.beats.cut - 0.8, P.beats.cut], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ background: NAVY, overflow: "hidden" }}>
      {P.audio ? <Audio src={staticFile(P.audio)} /> : null}
      {!inOutro ? (
        <AbsoluteFill style={{ opacity: tailO }}>
          {prev ? <SceneView sc={prev} t={t} /> : null}
          {cur ? <AbsoluteFill style={{ opacity: curO }}><SceneView sc={cur} t={t} /></AbsoluteFill> : null}
          <Grain />
          <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.45) 100%)" }} />
        </AbsoluteFill>
      ) : null}
      <ChapterCard P={P} t={t} />
      {!inCard && !inOutro ? (
        <>
          <ChapterPill P={P} t={t} />
          <div style={{ position: "absolute", right: 56, top: 44, opacity: 0.85 }}><LogoBadge variant="sirah" size={68} /></div>
          <YearCard P={P} t={t} />
          <SourceTag P={P} t={t} />
          <LegendTag P={P} t={t} />
          <Caption P={P} t={t} />
        </>
      ) : null}
      <Outro P={P} t={t} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- thumbnail (1280x720): lit gravestone, faint routes, hook text
export const DokumenterThumb: React.FC<DokProps> = (P) => {
  const th = P.thumb || {};
  const S0: S = { t: 6, lt: 6, d: 12, p: { ...(th.p || { gaya: "leran" }), sinar: true, thumb: true }, k: 0 };
  const Scene = SCENES[th.adegan || "nisan"] || Nisan;
  const parts = String(th.teks || "TANPA *PERANG?*").split(/\*(.+?)\*/);
  return (
    <AbsoluteFill style={{ background: NAVY, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transform: "translate(170px, 0) scale(0.6667)", transformOrigin: "0 0" }}>
        <Scene {...S0} />
      </div>
      {/* a faint map of the sea routes in the night sky, behind the stone */}
      <svg width={1280} height={720} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0, opacity: 0.5 }}>
        <g transform="translate(860 -40) scale(0.55)">
          <path d={SAMUDRA.d} fill="none" stroke="#c9b48a" strokeWidth={3} opacity={0.5} />
          {Object.values(ROUTES).slice(0, 4).map((R, i) => (
            <path key={i} d={R.pts.map(([lo, la], j) => { const [x, y] = ll(SAMUDRA.proj as Proj, lo, la); return `${j ? "L" : "M"} ${x} ${y}`; }).join(" ")} stroke={R.c} strokeWidth={9} fill="none" strokeDasharray="22 14" />
          ))}
        </g>
      </svg>
      <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(5,9,18,0.94) 0%, rgba(5,9,18,0.82) 38%, rgba(5,9,18,0.1) 70%)" }} />
      <div style={{ position: "absolute", left: 56, top: 70, width: 700 }}>
        <div style={{ display: "inline-block", padding: "8px 20px", borderRadius: 999, background: GOLD, color: INK, fontFamily: SANS, fontWeight: 800, fontSize: 34 }}>{th.label || ""}</div>
        <div style={{ marginTop: 22, fontFamily: SANS, fontWeight: 800, fontSize: 132, lineHeight: 0.98, color: "#fff", letterSpacing: -2, textShadow: "0 6px 24px rgba(0,0,0,.8)" }}>
          {parts.map((x: string, i: number) => <span key={i} style={{ color: i % 2 ? GOLD : "#fff", display: "block" }}>{x.trim()}</span>)}
        </div>
        <div style={{ marginTop: 26, fontFamily: LORA, fontWeight: 700, fontSize: 46, lineHeight: 1.15, color: CREAM, textShadow: "0 4px 16px rgba(0,0,0,.8)" }}>{th.sub || P.title}</div>
      </div>
      <div style={{ position: "absolute", right: 28, top: 24 }}><LogoBadge variant="sirah" size={86} /></div>
    </AbsoluteFill>
  );
};
