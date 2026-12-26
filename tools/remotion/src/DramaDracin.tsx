import { loadFont as loadBaloo } from "@remotion/google-fonts/Baloo2";
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";

// Serious Chinese-drama "System" story in the 2D flat "suara hati" style (tools/dracin.py): vector puppets, strongly
// blurred gold ballroom / rainy blue street, full-sentence subtitles with coloured key words, the System in the light-blue
// bubble "only Raka hears it". Dramatic, not comic: slow push-ins, white flash on the DING, rain, vignette, red villain.

const { fontFamily: BALOO } = loadBaloo("normal", { weights: ["600", "700", "800"], subsets: ["latin"] });

const W = 1080;
const H = 1920;
const INK = "#33221A";

export const dramaDracinSchema = z.object({
  audio: z.string().nullable(),
  total: z.number(),
  handle: z.string(),
  amp: z.array(z.number()),
  shots: z.array(z.object({
    id: z.string(), start: z.number(), end: z.number(), face: z.string().optional(), text: z.array(z.string()).optional(), push: z.boolean().optional(),
    close: z.boolean().optional(), low: z.boolean().optional(), room: z.string().optional(), desc: z.string().optional(),
    // generic episodes (tools/dracin.py generic path, library ids in tools/dracin_lib.py): id "gen" + this spec
    g: z.object({
      set: z.string(), framing: z.string(), efek: z.array(z.string()),
      tokoh: z.array(z.object({ id: z.string(), ekspresi: z.string().optional(), pose: z.string().optional(), basah: z.boolean().optional() })),
      insert: z.string().optional(), teks: z.array(z.string()).optional(), robek: z.boolean().optional(),
      panel: z.array(z.string()).optional(), warn: z.boolean().optional(), nocard: z.boolean().optional(), blurEnd: z.boolean().optional(),
      turun: z.boolean().optional(),
    }).optional(),
  })),
  lines: z.array(z.object({ who: z.string(), start: z.number(), end: z.number() })),
  subs: z.array(z.object({ who: z.string(), start: z.number(), end: z.number(), words: z.array(z.tuple([z.string(), z.string()])) })),
  hook: z.object({ start: z.number(), end: z.number(), part: z.string(), title: z.array(z.string()), sub: z.string(), key: z.string() }),
  ending: z.object({ start: z.number(), part: z.string(), big: z.string(), teaser: z.string(), button: z.string() }),
  dings: z.array(z.number()),
  names: z.record(z.string(), z.string()).optional(),
});
export type DramaDracinProps = z.infer<typeof dramaDracinSchema>;
type Shot = DramaDracinProps["shots"][number];

// ---------------------------------------------------------------- puppets
type Who = "raka" | "nadia" | "ratih" | "kevin" | "manajer" | "tamu1" | "tamu2" | "tamu3" | "surya"
  | "asisten_pria" | "asisten_wanita" | "preman" | "dokter" | "polisi" | "pengacara" | "ayah" | "laksmi" | "hadi";
type Face = "netral" | "dingin" | "sinis" | "smirk" | "sedih" | "kaget" | "panik" | "tawa" | "tegas" | "nangis";
type St = { t: number; face: Face; mouth: number; armL?: number; armR?: number; elbowL?: number; elbowR?: number; tilt?: number; wet?: boolean; drip?: boolean; bow?: number; tremble?: boolean; still?: boolean };
type Look = { skin: string; hair: string; top: string; shade: string; low: string; kind: "shirt" | "dress" | "kebaya" | "suit" | "darksuit" | "labcoat" | "police" | "blazer" | "tee" | "batik"; seed: number };
const LOOK: Record<Who, Look> = {
  raka: { skin: "#EDC39C", hair: "#1E1716", top: "#7F98B4", shade: "#6A829E", low: "#3A3F4E", kind: "shirt", seed: 0.4 },
  nadia: { skin: "#F4D0B2", hair: "#3A2418", top: "#C8243A", shade: "#A81C30", low: "#C8243A", kind: "dress", seed: 1.3 },
  ratih: { skin: "#EFC7A4", hair: "#1E1418", top: "#E2B347", shade: "#C99A33", low: "#6A3E28", kind: "kebaya", seed: 2.1 },
  kevin: { skin: "#F2CFAE", hair: "#22191A", top: "#F4F1EA", shade: "#DCD6CA", low: "#F4F1EA", kind: "suit", seed: 2.9 },
  manajer: { skin: "#E6BA92", hair: "#1E1716", top: "#24252E", shade: "#1A1B22", low: "#24252E", kind: "darksuit", seed: 3.6 },
  tamu1: { skin: "#E8BE98", hair: "#2A1E1A", top: "#3E6A5A", shade: "#335848", low: "#3E6A5A", kind: "dress", seed: 4.2 },
  tamu2: { skin: "#F0C8A6", hair: "#3A2A22", top: "#5A4A7A", shade: "#4A3C66", low: "#2A2A34", kind: "suit", seed: 4.9 },
  tamu3: { skin: "#DDB08A", hair: "#151515", top: "#8A5A3A", shade: "#744A30", low: "#2E2A28", kind: "suit", seed: 5.5 },
  surya: { skin: "#E6C0A0", hair: "#ECECEC", top: "#18181E", shade: "#101014", low: "#18181E", kind: "darksuit", seed: 6.1 },
  asisten_pria: { skin: "#EBC29E", hair: "#1A1414", top: "#7A7F8A", shade: "#666B76", low: "#3A3D45", kind: "suit", seed: 7.1 },
  asisten_wanita: { skin: "#F2CDAE", hair: "#2A1A14", top: "#23345A", shade: "#1C2A4A", low: "#23345A", kind: "blazer", seed: 7.7 },
  preman: { skin: "#C99A72", hair: "#0E0E0E", top: "#1A1A1C", shade: "#0E0E10", low: "#2A2A30", kind: "tee", seed: 8.3 },
  dokter: { skin: "#EEC7A2", hair: "#2A2020", top: "#F7F7F4", shade: "#DCDCD6", low: "#4A5A6A", kind: "labcoat", seed: 8.9 },
  polisi: { skin: "#D9AE86", hair: "#141010", top: "#8A6A42", shade: "#74583A", low: "#5A4630", kind: "police", seed: 9.4 },
  pengacara: { skin: "#EAC09A", hair: "#262020", top: "#1F2E4E", shade: "#18243E", low: "#1F2E4E", kind: "suit", seed: 9.9 },
  ayah: { skin: "#E2B48C", hair: "#2E2A28", top: "#7A4A26", shade: "#643C1E", low: "#3E3A36", kind: "batik", seed: 10.4 },
  laksmi: { skin: "#F0CCAA", hair: "#140E10", top: "#121216", shade: "#0A0A0E", low: "#121216", kind: "blazer", seed: 11.2 },
  hadi: { skin: "#DDB08C", hair: "#DADADA", top: "#3E5A4A", shade: "#324A3C", low: "#3A3632", kind: "batik", seed: 11.8 },
};
// hair silhouette per character (the first nine keep exactly their Eps 1–2 drawings)
type HairK = "short" | "side" | "long" | "bun" | "white";
const HAIR: Record<Who, HairK> = {
  raka: "short", manajer: "short", tamu3: "short", kevin: "side", tamu2: "side", nadia: "long", tamu1: "long", ratih: "bun", surya: "white",
  asisten_pria: "side", asisten_wanita: "long", preman: "short", dokter: "short", polisi: "short", pengacara: "side", ayah: "short",
  laksmi: "long", hadi: "white",
};
const GOLD = "#E8B838";

const Limb: React.FC<{ d: string; w: number; c: string }> = ({ d, w, c }) => (
  <>
    <path d={d} stroke={INK} strokeWidth={w + 12} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);
const arm = (a: number, e: number) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const ex = Math.sin(r(a)) * 125;
  const ey = Math.cos(r(a)) * 125;
  const hx = ex + Math.sin(r(a + e)) * 118;
  const hy = ey + Math.cos(r(a + e)) * 118;
  return { d: `M0 0 L${ex.toFixed(1)} ${ey.toFixed(1)} L${hx.toFixed(1)} ${hy.toFixed(1)}`, hx, hy, ang: a + e };
};

const Eye: React.FC<{ x: number; face: Face; blink: boolean; skin: string }> = ({ x, face, blink, skin }) => {
  if (blink) return <path d={`M${x - 24} -852 Q${x} -843 ${x + 24} -852`} stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />;
  if (face === "tawa") return <path d={`M${x - 24} -850 Q${x} -872 ${x + 24} -850`} stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round" />;
  const big = face === "kaget" || face === "panik";
  const rx = big ? 28 : 24;
  const ry = big ? 33 : 26;
  const ir = big ? 10 : 16;
  const lid = face === "dingin" || face === "sinis" || face === "smirk" || face === "tegas";
  const look = face === "sinis" || face === "smirk" ? 6 : 0;
  return (
    <g>
      <ellipse cx={x} cy={-855} rx={rx} ry={ry} fill="#FFFFFF" stroke={INK} strokeWidth={5} />
      <circle cx={x + look} cy={-852} r={ir} fill="#6E3E1E" />
      <circle cx={x + look} cy={-852} r={ir * 0.5} fill="#24120A" />
      <circle cx={x + look + 5} cy={-860} r={big ? 3.5 : 5} fill="#FFFFFF" />
      {face === "sedih" || face === "nangis" ? <ellipse cx={x} cy={-836} rx={18} ry={5} fill="#9FD8FF" opacity={0.8} /> : null}
      {lid ? (
        <>
          <path d={`M${x - rx - 3} ${face === "tegas" || face === "dingin" ? -861 : -857} L${x + rx + 3} ${face === "tegas" || face === "dingin" ? -861 : -857} L${x + rx + 3} -${855 + ry + 4} L${x - rx - 3} -${855 + ry + 4} Z`} fill={skin} />
          <path d={`M${x - rx} ${face === "tegas" || face === "dingin" ? -861 : -857} L${x + rx} ${face === "tegas" || face === "dingin" ? -861 : -857}`} stroke={INK} strokeWidth={6} strokeLinecap="round" />
        </>
      ) : null}
    </g>
  );
};
const Face2D: React.FC<{ who: Who; face: Face; mouth: number; t: number; lips: string; lashes?: boolean }> = ({ who, face, mouth, t, lips, lashes }) => {
  const L = LOOK[who];
  const blink = ((t + L.seed * 1.7) % 3.4) < 0.1;
  const cold = face === "dingin" || face === "tegas";
  const browY = face === "kaget" || face === "panik" ? -916 : cold ? -893 : -905;
  const browA = face === "sedih" || face === "panik" || face === "nangis" ? 14 : face === "sinis" || face === "smirk" ? -8 : face === "tegas" ? -7 : face === "kaget" ? -10 : face === "dingin" ? -3 : 3;
  const open = Math.max(0, Math.min(1, mouth)) * (cold ? 0.5 : 1);
  return (
    <g>
      {[-1, 1].map((s) => <ellipse key={`b${s}`} cx={s * 70} cy={-808} rx={19} ry={10} fill="#E88A8A" opacity={0.35} />)}
      <Eye x={-45} face={face} blink={blink} skin={L.skin} />
      <Eye x={45} face={face} blink={blink} skin={L.skin} />
      {lashes ? [-1, 1].map((s) => <path key={`l${s}`} d={`M${s * 45 + s * 22} -872 l${s * 14} -10 M${s * 45 + s * 12} -878 l${s * 8} -12`} stroke={INK} strokeWidth={4} strokeLinecap="round" />) : null}
      {[-1, 1].map((s) => (
        <rect key={s} x={s * 45 - 27} y={browY - 6} width={54} height={12} rx={6} fill={L.hair}
          transform={`rotate(${s * browA} ${s * 45} ${browY}) ${(face === "sinis" || face === "smirk") && s > 0 ? "translate(0 -10)" : ""}`} />
      ))}
      <path d="M-4 -838 Q6 -820 -6 -814" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
      {open > 0.06 ? (
        <g>
          <ellipse cx={0} cy={-784} rx={19} ry={4 + open * 17} fill="#6E1E2A" stroke={INK} strokeWidth={5} />
          <path d={`M-19 -${788 + open * 4} Q0 -${796 + open * 6} 19 -${788 + open * 4}`} stroke={lips} strokeWidth={6} fill="none" />
        </g>
      ) : face === "smirk" ? (
        <path d="M-22 -786 Q6 -784 26 -800" stroke={lips} strokeWidth={8} fill="none" strokeLinecap="round" />
      ) : face === "tawa" ? (
        <path d="M-34 -796 Q0 -756 34 -796 Z" fill="#6E1E2A" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      ) : face === "kaget" || face === "panik" ? (
        <ellipse cx={0} cy={-786} rx={11} ry={14} fill="#6E1E2A" stroke={INK} strokeWidth={5} />
      ) : face === "sedih" || face === "nangis" ? (
        <path d="M-18 -780 Q0 -792 18 -780" stroke={lips} strokeWidth={7} fill="none" strokeLinecap="round" />
      ) : face === "sinis" ? (
        <path d="M-20 -788 Q4 -790 24 -796" stroke={lips} strokeWidth={8} fill="none" strokeLinecap="round" />
      ) : (
        <path d="M-17 -788 L17 -788" stroke={lips} strokeWidth={8} strokeLinecap="round" />
      )}
      {face === "nangis" ? [-1, 1].map((s) => <path key={`t${s}`} d={`M${s * 45} -830 q${s * 4} ${36 + Math.sin(t * 6) * 5} ${s * 2} 80`} stroke="#7CC8FF" strokeWidth={11} fill="none" strokeLinecap="round" opacity={0.9} />) : null}
      {who === "surya" ? (
        <>
          <path d="M-46 -804 Q-20 -816 0 -806 Q20 -816 46 -804" stroke="#D8D8D8" strokeWidth={9} fill="none" strokeLinecap="round" />
          <path d="M-46 -804 Q-20 -816 0 -806 Q20 -816 46 -804" stroke={INK} strokeWidth={2} fill="none" />
          {[-1, 1].map((s) => <path key={`w${s}`} d={`M${s * 78} -830 q${s * 10} 18 ${s * 4} 36`} stroke="#B8906E" strokeWidth={4} fill="none" />)}
          <path d="M-40 -940 Q0 -948 40 -940 M-34 -926 Q0 -932 34 -926" stroke="#B8906E" strokeWidth={4} fill="none" />
        </>
      ) : null}
      {face === "panik" ? <path d="M96 -930 C112 -900 116 -890 116 -882 C116 -870 108 -864 98 -864 C88 -864 80 -870 80 -882 C80 -890 84 -900 96 -930 Z" fill="#8FD0FF" stroke="#2F6EA8" strokeWidth={4} /> : null}
    </g>
  );
};

const HairBack: React.FC<{ who: Who; wet?: boolean }> = ({ who, wet }) => {
  const c = LOOK[who].hair;
  const hk = HAIR[who];
  if (hk === "long")
    return <path d="M-120 -880 Q-150 -760 -150 -600 Q-140 -540 -90 -560 Q-60 -640 -60 -700 L60 -700 Q60 -640 90 -560 Q140 -540 150 -600 Q150 -760 120 -880 Q100 -1000 0 -1000 Q-100 -1000 -120 -880 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />;
  if (hk === "bun")
    return (
      <>
        <ellipse cx={0} cy={-990} rx={150} ry={95} fill={c} stroke={INK} strokeWidth={6} />
        <ellipse cx={0} cy={-905} rx={126} ry={88} fill={c} stroke={INK} strokeWidth={6} />
      </>
    );
  if (hk === "white") return <path d="M-120 -870 Q-130 -1000 0 -1004 Q130 -1000 120 -870 Q126 -820 100 -800 L-100 -800 Q-126 -820 -120 -870 Z" fill={c} stroke={INK} strokeWidth={6} />;
  return <ellipse cx={0} cy={-895} rx={120} ry={wet ? 80 : 86} fill={c} stroke={INK} strokeWidth={6} />;
};
const HairFront: React.FC<{ who: Who; wet?: boolean; drip?: boolean; t: number }> = ({ who, wet, drip, t }) => {
  const c = LOOK[who].hair;
  const hk = HAIR[who];
  if (hk === "short")
    return wet ? (
      <>
        <path d="M-114 -880 Q-112 -985 0 -986 Q112 -985 114 -880 L94 -900 L82 -860 L66 -906 L46 -850 L30 -905 L8 -846 L-12 -906 L-34 -852 L-50 -904 L-72 -858 L-90 -902 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        {drip
          ? [[-104, -880], [104, -884], [-120, -850]].map(([x, y], i) => (
            <path key={i} d={`M${x} ${y + ((t * 50 + i * 20) % 30)} q4 10 0 14 q-4 -4 0 -14`} fill="#BFE6FF" stroke="#4A8AC0" strokeWidth={2} />
          ))
          : null}
      </>
    ) : (
      <path d="M-114 -880 Q-112 -990 0 -992 Q112 -990 114 -880 Q110 -930 40 -935 Q-20 -925 -60 -905 Q-100 -895 -114 -880 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    );
  if (hk === "white")
    return (
      <>
        <path d="M-116 -890 Q-112 -1006 0 -1008 Q112 -1006 116 -890 Q90 -960 0 -966 Q-90 -960 -116 -890 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        {[-70, -35, 0, 35, 70].map((x) => <path key={x} d={`M${x * 0.9} -960 Q${x} -990 ${x * 1.1} -1000`} stroke="#BDBDBD" strokeWidth={4} fill="none" />)}
      </>
    );
  if (hk === "side")
    return <path d="M-114 -880 Q-112 -1000 10 -1004 Q120 -996 114 -870 Q100 -950 30 -960 Q60 -930 20 -920 Q-40 -940 -114 -880 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />;
  if (hk === "long")
    return (
      <>
        <path d="M-118 -870 Q-110 -1000 10 -1002 Q120 -995 120 -870 Q90 -960 -10 -950 Q-70 -920 -118 -870 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-118 -870 Q-140 -780 -120 -700 Q-100 -760 -104 -840 Z" fill={c} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
        {who === "nadia" ? [-1, 1].map((s) => <circle key={s} cx={s * 114} cy={-800} r={11} fill={GOLD} stroke={INK} strokeWidth={4} />) : null}
      </>
    );
  // ratih: smooth front with a gold hair ornament
  return (
    <>
      <path d="M-120 -880 Q-112 -985 0 -990 Q112 -985 120 -880 Q60 -945 0 -930 Q-60 -945 -120 -880 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      <path d="M-90 -1040 Q0 -1080 90 -1040" stroke={GOLD} strokeWidth={12} fill="none" strokeLinecap="round" />
      {[-60, -20, 20, 60].map((x) => <circle key={x} cx={x} cy={-1058 + Math.abs(x) * 0.25} r={9} fill={GOLD} stroke={INK} strokeWidth={3} />)}
    </>
  );
};

// glasses / sunglasses / police cap / father's moustache (generic cast only)
const Accessory: React.FC<{ who: Who }> = ({ who }) => {
  if (who === "asisten_pria" || who === "pengacara" || who === "dokter")
    return (
      <g fill="none" stroke={INK} strokeWidth={6}>
        {[-1, 1].map((s) => <rect key={s} x={s * 45 - 34} y={-884} width={68} height={56} rx={14} fill="rgba(220,240,255,.18)" />)}
        <path d="M-11 -862 Q0 -870 11 -862 M-79 -864 L-110 -872 M79 -864 L110 -872" />
      </g>
    );
  if (who === "preman")
    return (
      <g>
        {[-1, 1].map((s) => <path key={s} d={`M${s * 45 - 36} -878 L${s * 45 + 36} -878 L${s * 45 + 30} -842 Q${s * 45} -830 ${s * 45 - 30} -842 Z`} fill="#0A0A0E" stroke={INK} strokeWidth={5} />)}
        <path d="M-9 -872 L9 -872" stroke={INK} strokeWidth={6} />
      </g>
    );
  if (who === "polisi")
    return (
      <g>
        <path d="M-124 -930 Q-120 -1040 0 -1046 Q120 -1040 124 -930 Z" fill="#6A5236" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-140 -930 Q0 -900 150 -930 Q160 -910 140 -900 Q0 -880 -130 -902 Z" fill="#2A2018" stroke={INK} strokeWidth={5} />
        <path d="M-14 -1000 l14 -22 l14 22 l-14 14 Z" fill={GOLD} stroke={INK} strokeWidth={3} />
      </g>
    );
  if (who === "ayah")
    return (
      <g>
        <path d="M-44 -806 Q-20 -820 0 -808 Q20 -820 44 -806 Q20 -796 0 -800 Q-20 -796 -44 -806 Z" fill="#2E2A28" stroke={INK} strokeWidth={3} />
        {[-1, 1].map((s) => <path key={s} d={`M${s * 112} -900 Q${s * 116} -870 ${s * 110} -850`} stroke="#9A9490" strokeWidth={10} fill="none" strokeLinecap="round" />)}
      </g>
    );
  return null;
};

const Torso: React.FC<{ L: Look; wet?: boolean; who: Who }> = ({ L, wet, who }) => {
  const top = wet ? "#4E6582" : L.top;
  const shade = wet ? "#3E5270" : L.shade;
  if (L.kind === "dress")
    return (
      <>
        <path d="M-80 -700 L80 -700 Q96 -560 70 -460 Q150 -200 150 -30 Q0 -10 -150 -30 Q-150 -200 -70 -460 Q-96 -560 -80 -700 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M30 -700 L80 -700 Q96 -560 70 -460 Q150 -200 150 -30 Q100 -22 70 -20 Z" fill={shade} opacity={0.7} />
        <path d="M-80 -700 Q0 -650 80 -700" stroke={INK} strokeWidth={5} fill={L.skin} />
      </>
    );
  if (L.kind === "kebaya")
    return (
      <>
        <path d="M-100 -690 Q-110 -704 -88 -712 L88 -712 Q110 -704 100 -690 L120 -400 Q0 -385 -120 -400 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-120 -400 L120 -400 L140 -30 Q0 -12 -140 -30 Z" fill={L.low} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        {Array.from({ length: 6 }).map((_, i) => <path key={i} d={`M${-120 + i * 50} -390 L${-90 + i * 50} -40`} stroke="#4A2A1A" strokeWidth={10} opacity={0.6} />)}
        <path d="M-40 -712 L0 -560 L40 -712" stroke="#F6E2A8" strokeWidth={12} fill="none" strokeLinejoin="round" />
        {[-80, -40, 0, 40, 80].map((x, i) => <circle key={i} cx={x * 0.8} cy={-650 + Math.abs(x) * -0.4 + 40} r={11} fill="#FFFDF4" stroke={INK} strokeWidth={3} />)}
        {[[-60, -560], [50, -500], [-30, -460], [70, -620]].map(([x, y], i) => <circle key={`f${i}`} cx={x} cy={y} r={8} fill="#B8322E" opacity={0.7} />)}
      </>
    );
  if (L.kind === "suit" || L.kind === "darksuit")
    return (
      <>
        <path d="M-104 -690 Q-112 -704 -90 -712 L90 -712 Q112 -704 104 -690 L98 -420 Q0 -408 -98 -420 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-30 -712 L0 -600 L30 -712 Z" fill="#FFFFFF" stroke={INK} strokeWidth={4} />
        <path d="M-6 -690 L6 -690 L10 -600 L0 -585 L-10 -600 Z" fill={L.kind === "darksuit" ? "#7A1E2A" : "#C8A040"} stroke={INK} strokeWidth={3} />
        <path d="M-30 -712 L-60 -560 L-10 -620 M30 -712 L60 -560 L10 -620" stroke={INK} strokeWidth={5} fill="none" strokeLinejoin="round" />
        <path d="M30 -712 L90 -712 Q112 -704 104 -690 L98 -420 Q70 -414 50 -412 Z" fill={shade} opacity={0.6} />
        {who === "manajer" ? (
          <>
            <rect x={36} y={-610} width={52} height={22} rx={4} fill={GOLD} stroke={INK} strokeWidth={3} />
            <rect x={42} y={-603} width={40} height={4} fill={INK} opacity={0.5} />
          </>
        ) : null}
      </>
    );
  if (L.kind === "labcoat")
    return (
      <>
        <path d="M-102 -690 Q-110 -704 -90 -712 L90 -712 Q110 -704 102 -690 L92 -420 Q0 -408 -92 -420 Z" fill="#9FB8D0" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-30 -712 L0 -640 L30 -712 Z" fill="#9FB8D0" stroke={INK} strokeWidth={4} />
        <path d="M-108 -694 Q-118 -706 -90 -714 L-28 -714 L-10 -560 L-20 -300 L-120 -300 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M108 -694 Q118 -706 90 -714 L28 -714 L10 -560 L20 -300 L120 -300 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M60 -714 L110 -694 L120 -300 L70 -300 Z" fill={shade} opacity={0.6} />
        <path d="M-60 -700 Q-80 -600 -40 -560 Q-10 -540 10 -580" stroke="#4A4E58" strokeWidth={8} fill="none" strokeLinecap="round" />
        <circle cx={14} cy={-586} r={14} fill="#B8BCC6" stroke={INK} strokeWidth={4} />
        <rect x={40} y={-600} width={46} height={30} rx={4} fill="#3A86C8" stroke={INK} strokeWidth={3} />
      </>
    );
  if (L.kind === "police")
    return (
      <>
        <path d="M-102 -690 Q-110 -704 -90 -712 L90 -712 Q110 -704 102 -690 L92 -420 Q0 -408 -92 -420 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M28 -712 L90 -712 Q110 -704 102 -690 L92 -420 Q70 -416 48 -414 Z" fill={shade} opacity={0.7} />
        <path d="M-34 -712 L-14 -670 L0 -700 L14 -670 L34 -712" stroke={INK} strokeWidth={5} fill={top} strokeLinejoin="round" />
        {[-1, 1].map((k) => <rect key={k} x={k * 60 - 30} y={-640} width={60} height={56} rx={6} fill={shade} stroke={INK} strokeWidth={4} />)}
        <path d="M-60 -628 l10 -14 l10 14 l-10 10 Z" fill={GOLD} stroke={INK} strokeWidth={3} />
        {[-1, 1].map((k) => <rect key={`e${k}`} x={k * 78 - 22} y={-716} width={44} height={14} rx={4} fill="#3A2A1A" />)}
        <rect x={-94} y={-452} width={188} height={32} fill="#1E1A16" stroke={INK} strokeWidth={4} />
        <rect x={-16} y={-450} width={32} height={28} fill={GOLD} stroke={INK} strokeWidth={3} />
      </>
    );
  if (L.kind === "blazer")
    return (
      <>
        <path d="M-100 -690 Q-110 -704 -88 -712 L88 -712 Q110 -704 100 -690 L110 -420 Q0 -405 -110 -420 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-34 -712 L0 -600 L34 -712 Z" fill="#F4F1EA" stroke={INK} strokeWidth={4} />
        <path d="M-34 -712 L-62 -560 L-12 -610 M34 -712 L62 -560 L12 -610" stroke={INK} strokeWidth={5} fill="none" strokeLinejoin="round" />
        <path d="M-110 -420 L110 -420 L124 -60 Q0 -44 -124 -60 Z" fill="#2A2A34" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M34 -712 L88 -712 Q110 -704 100 -690 L110 -420 Q80 -414 56 -412 Z" fill={shade} opacity={0.6} />
      </>
    );
  if (L.kind === "tee")
    return (
      <>
        <path d="M-112 -690 Q-120 -704 -96 -712 L96 -712 Q120 -704 112 -690 L100 -420 Q0 -408 -100 -420 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <path d="M-40 -712 Q0 -680 40 -712" stroke="#3A3A40" strokeWidth={6} fill="none" />
        <path d="M-30 -600 Q0 -620 30 -600" stroke="#2E2E34" strokeWidth={5} fill="none" opacity={0.7} />
      </>
    );
  if (L.kind === "batik")
    return (
      <>
        <path d="M-102 -690 Q-110 -704 -90 -712 L90 -712 Q110 -704 102 -690 L92 -420 Q0 -408 -92 -420 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        {[[-50, -640], [30, -660], [-20, -560], [60, -540], [-70, -480], [10, -470], [70, -620]].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M-16 0 Q0 -18 16 0 Q0 18 -16 0 Z" fill="none" stroke="#E8C77A" strokeWidth={4} />
            <circle r={4} fill="#3A1E0E" />
          </g>
        ))}
        <path d="M-34 -712 L-14 -670 L0 -700 L14 -670 L34 -712" stroke={INK} strokeWidth={5} fill={top} strokeLinejoin="round" />
        <path d="M28 -712 L90 -712 Q110 -704 102 -690 L92 -420 Q70 -416 48 -414 Z" fill={shade} opacity={0.5} />
      </>
    );
  return (
    <>
      <path d="M-102 -690 Q-110 -704 -90 -712 L90 -712 Q110 -704 102 -690 L92 -420 Q0 -408 -92 -420 Z" fill={top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      <path d="M28 -712 L90 -712 Q110 -704 102 -690 L92 -420 Q70 -416 48 -414 Z" fill={shade} opacity={0.7} />
      <path d="M-34 -712 L-14 -670 L0 -700 L14 -670 L34 -712" stroke={INK} strokeWidth={5} fill={top} strokeLinejoin="round" />
      {[-640, -590, -540, -490].map((y) => <circle key={y} cx={0} cy={y} r={5} fill={INK} />)}
      {wet ? [[-50, -600], [40, -520], [-20, -470], [60, -650]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={14} ry={22} fill="#3A4E68" opacity={0.6} />) : null}
    </>
  );
};

const Puppet: React.FC<{ who: Who; s: St; prop?: "pen" | "folder" | "cake" | "phone" | "cane" }> = ({ who, s, prop }) => {
  const L = LOOK[who];
  const t = s.t;
  const br = Math.sin(t * 2.0 + L.seed) * 0.01;
  const shake = s.tremble ? Math.sin(t * 40) * 3 : 0;
  const talk = s.mouth > 0.06 ? Math.sin(t * 5 + L.seed) * 4 : 0;
  const aL = arm(s.armL ?? -10, s.elbowL ?? 10);
  const aR = arm((s.armR ?? 10) + talk + shake, s.elbowR ?? -10);
  const legs = L.kind === "shirt" || L.kind === "suit" || L.kind === "darksuit" || L.kind === "labcoat" || L.kind === "police" || L.kind === "tee" || L.kind === "batik";
  const lips = L.kind === "dress" ? "#C8243A" : who === "ratih" ? "#A8323A" : L.kind === "blazer" ? "#B8404A" : "#A8505A";
  const tilt = (s.tilt ?? 0) + (s.still ? 0 : Math.sin(t * 1.1 + L.seed) * 1.2);
  const armC = L.kind === "dress" || L.kind === "tee" ? L.skin : s.wet && L.kind === "shirt" ? "#4E6582" : L.top;
  return (
    <g>
      <ellipse cx={0} cy={6} rx={160} ry={20} fill="#000" opacity={0.18} />
      {legs ? (
        <>
          <Limb d="M-38 -430 L-44 -20" w={50} c={L.low} />
          <Limb d="M38 -430 L44 -20" w={50} c={L.low} />
          {[-1, 1].map((k) => <ellipse key={k} cx={k * 50} cy={-10} rx={40} ry={17} fill="#1E1614" stroke={INK} strokeWidth={5} />)}
        </>
      ) : (
        [-1, 1].map((k) => <ellipse key={k} cx={k * 40} cy={-8} rx={34} ry={14} fill={who === "nadia" ? "#C8243A" : "#3A2418"} stroke={INK} strokeWidth={5} />)
      )}
      <g transform={`rotate(${s.bow ?? 0} 0 -430) translate(0 ${-br * 500}) scale(1 ${1 + br})`}>
        <Torso L={L} wet={s.wet} who={who} />
        {who === "surya" ? (
          <>
            <path d="M-70 -712 Q0 -660 70 -712 L60 -680 Q0 -630 -60 -680 Z" fill="#8E9098" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
            <path d="M30 -690 L52 -470 L14 -470 L4 -680 Z" fill="#7E8088" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
          </>
        ) : null}
        <g transform="translate(-96 -690)">
          <Limb d={aL.d} w={36} c={armC} />
          <circle cx={aL.hx} cy={aL.hy} r={23} fill={L.skin} stroke={INK} strokeWidth={5} />
        </g>
        <g transform="translate(96 -690)">
          <Limb d={aR.d} w={36} c={armC} />
          <circle cx={aR.hx} cy={aR.hy} r={23} fill={L.skin} stroke={INK} strokeWidth={5} />
          {prop === "folder" ? <rect x={aR.hx - 70} y={aR.hy - 100} width={140} height={180} rx={8} fill="#E8D9B0" stroke={INK} strokeWidth={6} transform={`rotate(${-aR.ang * 0.3} ${aR.hx} ${aR.hy})`} /> : null}
          {prop === "cane" ? (
            <g transform={`translate(${aR.hx} ${aR.hy})`}>
              <path d={`M0 0 L${-aR.hx * 0.1} ${-aR.hy + 690}`} stroke={INK} strokeWidth={20} strokeLinecap="round" />
              <path d={`M0 0 L${-aR.hx * 0.1} ${-aR.hy + 690}`} stroke="#2A1A14" strokeWidth={10} strokeLinecap="round" />
              <path d="M-10 -10 Q-40 -60 0 -78 Q46 -80 52 -40 Q40 -46 30 -34 L44 -20 Q20 -16 10 -2 Z" fill={GOLD} stroke={INK} strokeWidth={5} strokeLinejoin="round" />
              <circle cx={22} cy={-52} r={5} fill="#C0283A" />
            </g>
          ) : null}
          {prop === "phone" ? <rect x={aR.hx - 26} y={aR.hy - 60} width={52} height={96} rx={10} fill="#1A1C24" stroke={INK} strokeWidth={5} /> : null}
          {prop === "cake" ? (
            <g transform={`translate(${aR.hx} ${aR.hy - 30})`}>
              <rect x={-70} y={-50} width={140} height={90} rx={8} fill="#F6EFE4" stroke={INK} strokeWidth={6} />
              <path d="M-70 -10 L70 -10" stroke="#E07A9A" strokeWidth={10} />
            </g>
          ) : null}
        </g>
        <rect x={-22} y={-742} width={44} height={42} fill={L.skin} stroke={INK} strokeWidth={5} />
        <g transform={`rotate(${tilt} 0 -740)`}>
          <HairBack who={who} wet={s.wet} />
          {[-1, 1].map((k) => <ellipse key={k} cx={k * 112} cy={-842} rx={15} ry={23} fill={L.skin} stroke={INK} strokeWidth={5} />)}
          <path d="M-112 -880 Q-114 -990 0 -990 Q114 -990 112 -880 Q112 -780 70 -748 Q0 -712 -70 -748 Q-112 -780 -112 -880 Z" fill={L.skin} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
          <Face2D who={who} face={s.face} mouth={s.mouth} t={t} lips={lips} lashes={who === "nadia" || who === "ratih" || who === "tamu1" || who === "asisten_wanita" || who === "laksmi"} />
          <HairFront who={who} wet={s.wet} drip={s.drip} t={t} />
          <Accessory who={who} />
        </g>
      </g>
    </g>
  );
};

// ---------------------------------------------------------------- sets
const Ballroom: React.FC<{ t?: number; open?: number }> = ({ t = 0, open = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <defs>
      <radialGradient id="glowB" cx="0.5" cy="0.3" r="0.8"><stop offset="0" stopColor="#FFE6A8" /><stop offset="1" stopColor="#B8863A" /></radialGradient>
    </defs>
    <rect width={W} height={H} fill="url(#glowB)" />
    {Array.from({ length: 6 }).map((_, i) => <rect key={i} x={i * 190 + 30} y={250} width={130} height={850} rx={10} fill="#D9A953" opacity={0.6} stroke="#9A6A2A" strokeWidth={4} />)}
    {/* doors */}
    <g transform="translate(540 1110)">
      <rect x={-210} y={-560} width={420} height={560} fill="#1A1420" />
      <rect x={-210 - open * 180} y={-560} width={210} height={560} fill="#7A4A22" stroke={INK} strokeWidth={6} />
      <rect x={0 + open * 180} y={-560} width={210} height={560} fill="#7A4A22" stroke={INK} strokeWidth={6} />
      <path d="M-230 -560 Q0 -660 230 -560" stroke={GOLD} strokeWidth={16} fill="none" />
    </g>
    {/* banner */}
    <g transform={`translate(540 380) rotate(${Math.sin(t * 0.8) * 0.4})`}>
      <path d="M-430 -60 L430 -60 L400 60 L-400 60 Z" fill="#A81C30" stroke={INK} strokeWidth={6} />
      <text x={0} y={18} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={54} fill={GOLD}>Selamat Ulang Tahun Bu Ratih</text>
    </g>
    {/* chandeliers */}
    {[200, 880].map((x) => (
      <g key={x} transform={`translate(${x} 170)`}>
        <path d="M0 -170 L0 -40" stroke="#8A6A2A" strokeWidth={6} />
        <ellipse cx={0} cy={0} rx={110} ry={40} fill="#FFF1C0" stroke="#B8902A" strokeWidth={6} />
        {Array.from({ length: 7 }).map((_, i) => <path key={i} d={`M${-90 + i * 30} 30 l8 40 l8 -40`} fill="#FFF8DC" stroke="#C8A040" strokeWidth={3} />)}
        <circle r={160} fill="#FFF4C8" opacity={0.25} />
      </g>
    ))}
    {/* floor + tables */}
    <rect y={1110} width={W} height={810} fill="#8A5A2E" />
    {Array.from({ length: 8 }).map((_, i) => <path key={i} d={`M0 ${1140 + i * 100} L${W} ${1140 + i * 100}`} stroke="#7A4E26" strokeWidth={5} />)}
    {[150, 930].map((x) => (
      <g key={x} transform={`translate(${x} 1220)`}>
        <ellipse cx={0} cy={0} rx={190} ry={50} fill="#FBF6EC" stroke={INK} strokeWidth={6} />
        <path d="M-190 0 L-170 170 L170 170 L190 0" fill="#FBF6EC" stroke={INK} strokeWidth={6} />
        <circle cx={-40} cy={-40} r={34} fill="#D8486A" stroke={INK} strokeWidth={4} />
        <rect x={40} y={-90} width={18} height={70} fill="#FFF8E0" stroke={INK} strokeWidth={3} />
      </g>
    ))}
  </svg>
);
const Street: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#141A30" />
    <rect x={80} y={200} width={920} height={980} fill="#232B4A" stroke="#0E1222" strokeWidth={8} />
    {Array.from({ length: 5 }).flatMap((_, r) => Array.from({ length: 4 }).map((__, c) => (
      <rect key={`${r}-${c}`} x={140 + c * 220} y={260 + r * 130} width={140} height={80} fill={(r + c) % 3 ? "#F2C46A" : "#2E3658"} opacity={0.75} />
    )))}
    <rect x={330} y={900} width={420} height={280} fill="#F7D58A" stroke="#0E1222" strokeWidth={8} />
    <rect x={300} y={860} width={480} height={60} fill="#0E1222" />
    <text x={540} y={902} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={40} fill={GOLD}>GRAND ARUNIKA</text>
    <path d="M900 1180 L900 600 Q900 560 860 560 L820 560" stroke="#0E1222" strokeWidth={16} fill="none" />
    <circle cx={810} cy={570} r={22} fill="#FFE6A0" />
    <circle cx={810} cy={570} r={90} fill="#FFE6A0" opacity={0.18} />
    <rect y={1180} width={W} height={740} fill="#1C2340" />
    {/* puddle reflections */}
    <ellipse cx={540} cy={1420} rx={300} ry={40} fill="#F7D58A" opacity={0.25 + Math.sin(t * 3) * 0.04} />
    <ellipse cx={820} cy={1620} rx={160} ry={22} fill="#FFE6A0" opacity={0.2} />
    <ellipse cx={240} cy={1700} rx={200} ry={26} fill="#3A4A80" opacity={0.6} />
  </svg>
);
const ROOM: Record<string, React.FC<{ t?: number }>> = { ball: Ballroom, street: Street };

// ---------------------------------------------------------------- effects
const Rain: React.FC<{ t: number; heavy?: number }> = ({ t, heavy = 1 }) => (
  <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
    {Array.from({ length: Math.round(110 * heavy) }).map((_, i) => {
      const x = (i * 97.3) % W;
      const sp = 1900 + (i % 7) * 160;
      const y = ((t * sp + i * 271) % (H + 200)) - 100;
      return <path key={i} d={`M${x} ${y} l-14 70`} stroke="#B8D4FF" strokeWidth={3 + (i % 3)} opacity={0.45} strokeLinecap="round" />;
    })}
  </svg>
);
const Vignette: React.FC<{ k?: number }> = ({ k = 0.55 }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 45%, rgba(8,6,14,${k}) 100%)` }} />
);
const Tint: React.FC<{ c: string }> = ({ c }) => <AbsoluteFill style={{ background: c, mixBlendMode: "multiply" }} />;

const Panel2D: React.FC<{ text: string[]; mouth: number; t: number; pop: number; warn?: boolean }> = ({ text, mouth, t, pop, warn }) => {
  const s = pop < 0 ? 0 : interpolate(pop, [0, 0.12, 0.24], [0.3, 1.06, 1], { extrapolateRight: "clamp" });
  const blink = (t % 2.9) < 0.1;
  const col = warn ? "#FF5A6A" : "#36E2FF";
  const pale = warn ? "#FFD0D6" : "#CFFBFF";
  return (
    <div style={{ position: "absolute", left: 140, width: 800, top: 290, height: 500, scale: String(s), opacity: Math.min(1, pop * 6), transform: `translateY(${Math.sin(t * 2) * 6}px)` }}>
      <div style={{ position: "absolute", inset: -70, borderRadius: 120, background: `radial-gradient(closest-side, ${warn ? "rgba(255,80,100,.45)" : "rgba(80,230,255,.5)"}, rgba(0,0,0,0))` }} />
      <div style={{ position: "absolute", inset: 0, borderRadius: 40, background: warn ? "rgba(90,14,24,.9)" : "rgba(10,50,90,.9)", border: `8px solid ${pale}`, boxShadow: `0 0 50px ${col}, inset 0 0 40px ${col}55` }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 54, display: "flex", justifyContent: "center", gap: 150 }}>
        {[0, 1].map((i) => <div key={i} style={{ width: 54, height: blink ? 12 : 54, marginTop: blink ? 21 : 0, borderRadius: 40, background: pale, boxShadow: `0 0 24px ${col}` }} />)}
      </div>
      <div style={{ position: "absolute", left: 340, width: 120, top: 146 - mouth * 12, height: 12 + mouth * 26, borderRadius: 8, background: pale, boxShadow: `0 0 18px ${col}` }} />
      <div style={{ position: "absolute", left: 30, right: 30, top: 210, bottom: 26, display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center",
        fontFamily: BALOO, fontWeight: 800, color: "#FFFFFF", textShadow: `0 0 20px ${col}`, lineHeight: 1.08,
        fontSize: Math.min(text.length > 2 ? 66 : 78, 1250 / Math.max(1, ...text.map((l) => l.length))) }}>
        {text.map((l, i) => <div key={i} style={{ whiteSpace: "nowrap" }}>{l}</div>)}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- shots
type Ctx = { t: number; lt: number; d: number; mouth: (who: string) => number; shot: Shot };
const MCU: React.FC<{ c: Ctx; room: string; who: Who; face?: Face; st?: Partial<St>; prop?: "pen" | "folder" | "cake" | "phone" | "cane"; x?: number; headY?: number; s?: number; children?: React.ReactNode; blur?: number }> = ({
  c, room, who, face, st, prop, x = 540, headY = 560, s = 1.45, children, blur = 16,
}) => {
  const Room = ROOM[c.shot.room ?? room];
  let sc = s;
  let hy = headY;
  let xx = x;
  if (c.shot.close && headY === 560) {
    sc = 1.9;
    hy = 520;
    xx += 50;
  }
  if (c.shot.low) {
    sc = 2.0;
    hy = 470;
  }
  if (c.shot.push) sc *= 1 + 0.08 * Math.min(1, c.lt / Math.max(0.5, c.d));
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: `blur(${blur}px)`, scale: c.shot.close || c.shot.low ? "1.45" : "1.08", translate: c.shot.close || c.shot.low ? "-120px 140px" : "0 0" }}><Room t={c.t} /></AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <g transform={`translate(${xx} ${hy + 850 * sc}) scale(${sc} ${c.shot.low ? sc * 1.04 : sc})`}>
          <Puppet who={who} s={{ t: c.t, face: face ?? (c.shot.face as Face) ?? "netral", mouth: c.mouth(who), ...st }} prop={prop} />
        </g>
      </svg>
      {children}
    </AbsoluteFill>
  );
};
const PanelShot: React.FC<{ c: Ctx; room: string; warn?: boolean; rain?: boolean }> = ({ c, room, warn, rain }) => {
  const Room = ROOM[c.shot.room ?? room];
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(20px)", scale: "1.08" }}><Room t={c.t} /></AbsoluteFill>
      {(c.shot.room ?? room) === "street" ? <Tint c="rgba(60,80,170,.35)" /> : null}
      {rain ? <Rain t={c.t} heavy={0.6} /> : null}
      <Panel2D text={c.shot.text ?? []} mouth={c.mouth("sistem")} t={c.t} pop={c.lt} warn={warn} />
    </AbsoluteFill>
  );
};
const Guests: React.FC<{ c: Ctx; face: Face; sharp?: boolean }> = ({ c, face, sharp }) => (
  <AbsoluteFill>
    <AbsoluteFill style={{ filter: sharp ? "none" : "blur(6px)" }}><Ballroom t={c.t} /></AbsoluteFill>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
      {([["tamu1", 200, 1330], ["tamu2", 520, 1360], ["tamu3", 860, 1330], ["kevin", 690, 1600], ["tamu1", 330, 1640]] as [Who, number, number][]).map(([w, x, y], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${y > 1500 ? 0.74 : 0.6})`}>
          <Puppet who={w} s={{ t: c.t + i, face: w === "kevin" ? "smirk" : face, mouth: face === "tawa" ? 0.3 + Math.abs(Math.sin(c.t * 9 + i)) * 0.4 : 0, tilt: face === "tawa" ? Math.sin(c.t * 8 + i) * 4 : 0 }} />
        </g>
      ))}
    </svg>
  </AbsoluteFill>
);

const SHOTS: Record<string, (c: Ctx) => React.ReactNode> = {
  throw: (c) => {
    const k = Math.min(1, c.lt / 0.35);
    return (
      <MCU c={c} room="ball" who="nadia" face="dingin" headY={760} st={{ armR: 40 + k * 120, elbowR: -20 }}>
        <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
          {c.lt > 0.3
            ? [0, 1, 2, 3].map((i) => {
              const q = Math.min(1.4, (c.lt - 0.3) * 1.6);
              return (
                <g key={i} transform={`translate(${640 + i * 60 + q * (200 + i * 80)} ${1150 - q * (120 - i * 90) + q * q * 300}) rotate(${q * 140 * (i % 2 ? 1 : -1)})`}>
                  <rect x={-90} y={-120} width={180} height={240} rx={6} fill="#FAF6EC" stroke={INK} strokeWidth={6} />
                  {[0, 1, 2, 3].map((r) => <path key={r} d={`M-60 ${-70 + r * 40} L60 ${-70 + r * 40}`} stroke="#B8B0A0" strokeWidth={6} />)}
                </g>
              );
            })
            : null}
        </svg>
        <Vignette k={0.5} />
      </MCU>
    );
  },
  nadia: (c) => <MCU c={c} room="ball" who="nadia"><Vignette k={0.45} /></MCU>,
  ratih: (c) => <MCU c={c} room="ball" who="ratih" st={{ armR: 60, elbowR: -70 }}><Vignette k={0.45} /></MCU>,
  kevin: (c) => <MCU c={c} room="ball" who="kevin" face={(c.shot.face as Face) ?? "smirk"} st={{ armL: -20, armR: 20 }}><Vignette k={0.45} /></MCU>,
  raka: (c) => <MCU c={c} room="ball" who="raka" st={{ armL: -6, armR: 6 }}><Vignette k={0.55} /></MCU>,
  cake_drop: (c) => {
    const k = Math.min(1, c.lt / 0.5);
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{ filter: "blur(14px)", scale: "1.08" }}><Ballroom t={c.t} /></AbsoluteFill>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <rect y={1250} width={W} height={670} fill="#7A4E26" />
          <g transform={`translate(${540 + k * 40} ${700 + k * k * 780}) rotate(${k * 38})`}>
            <rect x={-200} y={-120} width={400} height={240} rx={14} fill="#F6EFE4" stroke={INK} strokeWidth={8} />
            <path d="M-200 -20 L200 -20 M0 -120 L0 120" stroke="#E07A9A" strokeWidth={18} />
            <path d="M-30 -130 C-80 -190 -110 -130 -10 -120 M30 -130 C80 -190 110 -130 10 -120" stroke="#E07A9A" strokeWidth={14} fill="none" strokeLinecap="round" />
          </g>
          {k >= 1 ? [[-120, 1580], [140, 1600], [40, 1640], [-60, 1660]].map(([x, y], i) => <ellipse key={i} cx={540 + x} cy={y} rx={34 - i * 4} ry={14} fill="#F4D6E0" stroke={INK} strokeWidth={4} />) : null}
        </svg>
        <Vignette k={0.6} />
      </AbsoluteFill>
    );
  },
  guests_laugh: (c) => <><Guests c={c} face="tawa" sharp /><Vignette k={0.4} /></>,
  guests_shock: (c) => <><Guests c={c} face="kaget" sharp /><Vignette k={0.55} /></>,
  hand_sign: (c) => {
    const k = Math.min(1, Math.max(0, (c.lt - 0.4) / 1.2));
    const sh = Math.sin(c.t * 38) * 6 + Math.sin(c.t * 23) * 4;
    return (
      <AbsoluteFill style={{ background: "#2A1E1A" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <g transform="translate(540 1000) rotate(-4)">
            <rect x={-380} y={-520} width={760} height={1000} rx={10} fill="#FAF6EC" stroke={INK} strokeWidth={8} />
            <text x={0} y={-420} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={54} fill="#33221A">SURAT GUGATAN CERAI</text>
            {Array.from({ length: 7 }).map((_, i) => <path key={i} d={`M-300 ${-320 + i * 70} L300 ${-320 + i * 70}`} stroke="#C8C0B0" strokeWidth={10} />)}
            <path d="M40 300 L320 300" stroke={INK} strokeWidth={5} />
            <path d={`M60 290 q30 -60 60 -10 t60 0 t60 -20`} stroke="#1A2A6A" strokeWidth={7} fill="none" strokeDasharray="400" strokeDashoffset={400 * (1 - k)} strokeLinecap="round" />
          </g>
          <g transform={`translate(${620 + k * 160 + sh} ${1290 + sh * 0.5})`}>
            <path d="M0 0 L-40 -260" stroke={INK} strokeWidth={26} strokeLinecap="round" />
            <path d="M0 0 L-40 -260" stroke="#1E2A5A" strokeWidth={16} strokeLinecap="round" />
            <ellipse cx={30} cy={40} rx={110} ry={80} fill="#EDC39C" stroke={INK} strokeWidth={7} />
            <path d="M120 60 L420 220" stroke={INK} strokeWidth={130} strokeLinecap="round" />
            <path d="M120 60 L420 220" stroke="#7F98B4" strokeWidth={116} strokeLinecap="round" />
          </g>
        </svg>
        <Vignette k={0.7} />
      </AbsoluteFill>
    );
  },
  rain_wide: (c) => (
    <AbsoluteFill>
      <Street t={c.t} />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <g transform="translate(540 1560) scale(0.55)"><Puppet who="raka" s={{ t: c.t, face: "sedih", mouth: 0, wet: true, drip: true, armL: -4, armR: 4, tilt: 6 }} /></g>
        <g transform="translate(470 1230) scale(0.42)"><Puppet who="manajer" s={{ t: c.t, face: "dingin", mouth: 0, armR: 60, elbowR: -80 }} /></g>
      </svg>
      <Tint c="rgba(60,80,170,.3)" />
      <Rain t={c.t} />
      <Vignette k={0.65} />
    </AbsoluteFill>
  ),
  phone_buzz: (c) => {
    const bz = c.lt > 0.2 ? Math.sin(c.t * 70) * 6 : 0;
    return (
      <AbsoluteFill style={{ background: "#0E1222" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <g transform={`translate(${540 + bz} 980) rotate(${bz * 0.3})`}>
            <rect x={-220} y={-420} width={440} height={840} rx={50} fill="#14161E" stroke="#3A3E50" strokeWidth={12} />
            <rect x={-190} y={-380} width={380} height={760} rx={30} fill={c.lt > 0.35 ? "#BFF4FF" : "#1E2436"} />
            {c.lt > 0.35 ? <circle cx={0} cy={0} r={120} fill="#36E2FF" opacity={0.6} /> : null}
          </g>
          {c.lt > 0.2 ? [-1, 1].map((s) => <path key={s} d={`M${540 + s * 270} 860 q${s * 30} 120 0 240`} stroke="#7FA8FF" strokeWidth={8} fill="none" opacity={0.7} />) : null}
        </svg>
        <Rain t={c.t} heavy={0.5} />
        <Vignette k={0.6} />
      </AbsoluteFill>
    );
  },
  ding_flash: (c) => (
    <AbsoluteFill>
      <MCU c={c} room="street" who="raka" face="kaget" headY={720} st={{ wet: true, drip: true, armL: -20, armR: 20 }}>
        <Tint c="rgba(60,80,170,.35)" />
        <Rain t={c.t} heavy={0.6} />
        <AbsoluteFill style={{ scale: "0.46", translate: "0 -470px" }}><Panel2D text={["DING"]} mouth={0} t={c.t} pop={c.lt - 0.1} /></AbsoluteFill>
        <AbsoluteFill style={{ background: "#FFFFFF", opacity: interpolate(c.lt, [0, 0.08, 0.45], [1, 0.9, 0], { extrapolateRight: "clamp" }) }} />
      </MCU>
    </AbsoluteFill>
  ),
  panel_rain: (c) => <><PanelShot c={c} room="street" rain /><Vignette k={0.55} /></>,
  panel_hotel: (c) => (
    <>
      <PanelShot c={c} room="street" rain />
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
        <g transform="translate(850 380) scale(0.5)" opacity={Math.min(1, c.lt * 3)}>
          <rect x={-90} y={-120} width={180} height={140} fill="#CFFBFF" opacity={0.85} />
          {[0, 1, 2].map((r) => [0, 1, 2].map((q) => <rect key={`${r}${q}`} x={-70 + q * 50} y={-104 + r * 40} width={30} height={22} fill="#0A325A" />))}
        </g>
      </svg>
      <Vignette k={0.55} />
    </>
  ),
  raka_rain: (c) => (
    <MCU c={c} room="street" who="raka" st={{ wet: true, drip: true, armL: -6, armR: 6, still: c.shot.face === "tegas" }} prop={c.shot.face === "kaget" ? undefined : "phone"}>
      <Tint c="rgba(60,80,170,.35)" />
      <Rain t={c.t} heavy={0.7} />
      <Vignette k={0.6} />
    </MCU>
  ),
  bank_insert: (c) => {
    const s = interpolate(c.lt, [0.1, 0.25, 0.35], [0.6, 1.05, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return (
      <AbsoluteFill style={{ background: "#0E1222" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <rect x={300} y={360} width={480} height={1000} rx={56} fill="#14161E" stroke="#3A3E50" strokeWidth={12} />
          <rect x={330} y={400} width={420} height={920} rx={34} fill="#1E2A44" />
        </svg>
        <div style={{ position: "absolute", left: 130, right: 130, top: 640, scale: String(s), background: "#FFFFFF", borderRadius: 34, padding: "26px 30px", boxShadow: "0 20px 50px rgba(0,0,0,.5)",
          fontFamily: BALOO, color: "#1E2440", opacity: c.lt > 0.1 ? 1 : 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontWeight: 700, fontSize: 34, color: "#5A6070" }}>
            <div style={{ width: 54, height: 54, borderRadius: 14, background: "#1F6FD1", color: "#FFF", fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>m</div>
            m-Banking • baru saja
          </div>
          <div style={{ marginTop: 10, fontWeight: 800, fontSize: 46 }}>Dana masuk</div>
          <div style={{ fontWeight: 800, fontSize: 64, color: "#0E8A4A", lineHeight: 1.05 }}>Saldo Rp 1.000.000.000.000</div>
        </div>
        <Vignette k={0.6} />
      </AbsoluteFill>
    );
  },
  raka_eyes: (c) => (
    <AbsoluteFill>
      <MCU c={c} room="street" who="raka" face="kaget" st={{ wet: true, drip: true }} s={2.6} headY={420}>
        <Tint c="rgba(60,80,170,.35)" />
        <Rain t={c.t} heavy={0.5} />
        <Vignette k={0.7} />
      </MCU>
    </AbsoluteFill>
  ),
  door_open: (c) => {
    const k = Math.min(1, c.lt / 0.8);
    return (
      <AbsoluteFill>
        <Ballroom t={c.t} open={k} />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <g transform={`translate(540 ${1110 + 60}) scale(${0.5 + k * 0.08})`} opacity={k}>
            <Puppet who="raka" s={{ t: c.t, face: "tegas", mouth: 0, wet: true, armL: -4, armR: 4 }} />
          </g>
          {k > 0 ? <rect x={330} y={550} width={420} height={560} fill="#9FC8FF" opacity={0.18 * k} /> : null}
        </svg>
        <Vignette k={0.6} />
      </AbsoluteFill>
    );
  },
  manager_bow: (c) => (
    <MCU c={c} room="ball" who="manajer" face="netral" x={460} st={{ bow: Math.min(1, c.lt / 0.5) * 38, armL: 10, armR: -10, elbowL: -40, elbowR: 40 }}><Vignette k={0.5} /></MCU>
  ),
  panel_ball: (c) => <><PanelShot c={c} room="ball" warn={c.shot.face === "warn"} /><Vignette k={c.shot.face === "warn" ? 0.75 : 0.5} /></>,
  hk_raka: (c) => (
    <MCU c={{ ...c, shot: { ...c.shot, push: true } }} room="ball" who="raka" face="tegas" headY={740} st={{ wet: true, armL: -4, armR: 4, still: true }}>
      <Vignette k={0.65} />
    </MCU>
  ),
  hk_bow: (c) =>
    c.lt < 0.48 ? (
      <MCU c={c} room="ball" who="manajer" face="netral" x={460} headY={760} st={{ bow: 38, armL: 10, armR: -10, elbowL: -40, elbowR: 40 }}><Vignette k={0.55} /></MCU>
    ) : (
      <MCU c={c} room="ball" who="ratih" face="panik" headY={760} st={{ armR: 60, elbowR: -70 }}><Vignette k={0.55} /></MCU>
    ),
  hk_bank: (c) => SHOTS.bank_insert(c),
  hk_flash: (c) => (
    <AbsoluteFill>
      {SHOTS.bank_insert({ ...c, lt: 1 })}
      <AbsoluteFill style={{ background: "#FFFFFF", opacity: interpolate(c.lt, [0, 0.1, 0.4], [0.4, 1, 1], { extrapolateRight: "clamp" }) }} />
    </AbsoluteFill>
  ),
  hk_caption: (c) => (
    <AbsoluteFill style={{ background: "#05040A", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: BALOO, fontWeight: 800, fontSize: 124, color: "#FFD34D", textAlign: "center", lineHeight: 1.05, WebkitTextStroke: "10px #1E1408", paintOrder: "stroke",
        scale: String(interpolate(c.lt, [0, 0.12, 0.2], [0.8, 1.05, 1], { extrapolateRight: "clamp" })) }}>1 JAM<br />SEBELUMNYA...</div>
    </AbsoluteFill>
  ),
  raka_wet: (c) => <MCU c={c} room="ball" who="raka" st={{ wet: true, armL: -4, armR: 4, still: c.shot.face === "dingin" || c.shot.face === "tegas" }}><Vignette k={0.6} /></MCU>,
  raka_panel_ball: (c) => (
    <MCU c={c} room="ball" who="raka" headY={760} st={{ wet: true, armL: -4, armR: 4, still: true }}>
      <AbsoluteFill style={{ scale: "0.44", translate: "0 -470px" }}><Panel2D text={c.shot.text ?? []} mouth={c.mouth("sistem")} t={c.t} pop={1} warn /></AbsoluteFill>
      <Vignette k={0.7} />
    </MCU>
  ),
  raka_panel: (c) => (
    <MCU c={c} room="street" who="raka" headY={760} st={{ wet: true, drip: true, armL: -10, armR: 10 }}>
      <Tint c="rgba(60,80,170,.35)" />
      <Rain t={c.t} heavy={0.6} />
      <AbsoluteFill style={{ scale: "0.44", translate: "0 -470px" }}><Panel2D text={c.shot.text ?? []} mouth={c.mouth("sistem")} t={c.t} pop={1} /></AbsoluteFill>
      <Vignette k={0.6} />
    </MCU>
  ),
  nadia_cake: (c) => (
    <MCU c={c} room="ball" who="nadia" face="sedih" headY={700} st={{ armR: 150, elbowR: -100, tremble: true, tilt: -6 }} prop="cake"><Vignette k={0.6} /></MCU>
  ),
  faces_pan: (c) => {
    const i = Math.min(2, Math.floor(c.lt / 0.9));
    const who: Who = (["tamu2", "tamu1", "tamu3"] as Who[])[i];
    return (
      <MCU c={{ ...c, shot: { ...c.shot, face: "kaget" } }} room="ball" who={who} x={540 + Math.sin(c.lt * 2) * 20} s={1.8} headY={600}>
        <Vignette k={0.75} />
      </MCU>
    );
  },
  villain: (c) => (
    <AbsoluteFill style={{ background: "#0A0608" }}>
      <AbsoluteFill style={{ filter: "blur(22px) brightness(0.35)", scale: "1.08" }}><Ballroom t={c.t} /></AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <g transform={`translate(540 ${600 + 850 * 1.7}) scale(${1.7 * (1 + 0.05 * Math.min(1, c.lt / 1.5))})`}>
          <path d="M-112 -880 Q-114 -990 0 -990 Q114 -990 112 -880 Q112 -780 70 -748 Q0 -712 -70 -748 Q-112 -780 -112 -880 Z" fill="#160C10" />
          <path d="M-30 -750 L30 -750 L34 -690 Q150 -680 175 -560 L180 -250 L-180 -250 L-175 -560 Q-150 -680 -34 -690 Z" fill="#160C10" />
          <path d="M-40 -690 L0 -600 L40 -690" stroke="#2A1A20" strokeWidth={10} fill="none" />
          <path d="M-120 -900 Q0 -960 120 -900" stroke="#3A2A2A" strokeWidth={10} fill="none" />
          <path d="M-46 -800 Q0 -766 46 -800" stroke="#FF4A5A" strokeWidth={9} fill="none" strokeLinecap="round" />
          {[-1, 1].map((s) => <ellipse key={s} cx={s * 45} cy={-858} rx={14} ry={5} fill="#FF4A5A" opacity={0.85} />)}
        </g>
      </svg>
      <Tint c="rgba(200,30,40,.45)" />
      <Vignette k={0.85} />
    </AbsoluteFill>
  ),
  ending: (c) => (
    <AbsoluteFill style={{ filter: "blur(8px)" }}>{SHOTS.villain(c)}</AbsoluteFill>
  ),
};

// ================================================================ Eps 2 sets, inserts and shots (tools/dracin_ep2.py)
const BallroomDim: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <div style={{ position: "relative", width: W, height: H }}>
    <Ballroom t={t} />
    <div style={{ position: "absolute", inset: 0, background: "rgba(20,12,24,.42)" }} />
  </div>
);
const Suite: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#141A33" />
    <rect x={90} y={200} width={900} height={820} rx={10} fill="#0A0E20" stroke="#2A3150" strokeWidth={14} />
    {Array.from({ length: 9 }).map((_, i) => {
      const x = 120 + i * 98;
      const h = 220 + ((i * 137) % 320);
      return (
        <g key={i}>
          <rect x={x} y={1020 - h} width={80} height={h} fill="#1B2240" />
          {Array.from({ length: Math.floor(h / 40) }).map((__, r) => (
            <rect key={r} x={x + 12 + (r % 2) * 30} y={1030 - h + r * 40} width={14} height={10} fill={(i + r) % 3 ? "#F2C46A" : "#6A7AB0"} opacity={0.5 + 0.3 * Math.sin(t * 0.7 + i + r)} />
          ))}
        </g>
      );
    })}
    <path d="M540 200 L540 1020 M90 610 L990 610" stroke="#2A3150" strokeWidth={10} />
    <rect y={1020} width={W} height={900} fill="#1E2440" />
    <rect x={150} y={1180} width={780} height={40} rx={8} fill="#3A2C2A" stroke={INK} strokeWidth={6} />
    <rect x={190} y={1220} width={40} height={380} fill="#2E2220" />
    <rect x={850} y={1220} width={40} height={380} fill="#2E2220" />
    <path d="M780 1180 L760 1080 L820 1080 Z" fill="#F2C46A" />
    <circle cx={790} cy={1060} r={120} fill="#F2C46A" opacity={0.12} />
  </svg>
);
const House: React.FC<{ t?: number }> = () => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#1E2E26" />
    {Array.from({ length: 8 }).map((_, i) => <path key={i} d={`M${i * 150} 0 L${i * 150} 1150`} stroke="#243A30" strokeWidth={6} />)}
    <rect x={640} y={330} width={260} height={200} rx={8} fill="#3A4A3E" stroke={INK} strokeWidth={8} />
    <rect x={660} y={350} width={220} height={160} fill="#6A7A5A" opacity={0.5} />
    <path d="M200 0 L200 300" stroke="#0E1410" strokeWidth={6} />
    <path d="M140 300 L260 300 L230 360 L170 360 Z" fill="#E8C77A" />
    <circle cx={200} cy={380} r={160} fill="#E8C77A" opacity={0.12} />
    <rect y={1150} width={W} height={770} fill="#2A3A30" />
    <rect x={120} y={1240} width={840} height={36} rx={8} fill="#4A3A2E" stroke={INK} strokeWidth={6} />
    {[[300, 1222, -8], [420, 1218, 6], [560, 1224, -3]].map(([x, y, r], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}><rect x={-60} y={-16} width={120} height={22} fill="#F2EEE2" stroke={INK} strokeWidth={4} /></g>
    ))}
  </svg>
);
const Car: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#070A16" />
    {/* road through the windshield */}
    <path d="M0 760 L1080 760 L1080 1040 L0 1040 Z" fill="#0E1226" />
    <path d="M500 760 L580 760 L760 1040 L320 1040 Z" fill="#141932" />
    {Array.from({ length: 5 }).map((_, i) => {
      const k = (t * 1.6 + i / 5) % 1;
      return <rect key={i} x={536 - k * 30} y={770 + k * k * 260} width={8 + k * 40} height={8 + k * 40} fill="#E8E2C0" opacity={0.7} />;
    })}
    {Array.from({ length: 4 }).map((_, i) => {
      const k = (t * 0.9 + i / 4) % 1;
      return <circle key={`l${i}`} cx={540 + (k * k) * 620} cy={700 - k * 260} r={6 + k * 30} fill="#FFD98A" opacity={0.8 * (1 - k * 0.5)} />;
    })}
    {/* windshield frame + dashboard */}
    <path d="M0 0 L1080 0 L1080 360 Q540 300 0 360 Z" fill="#0A0C14" />
    <path d="M0 1040 Q540 980 1080 1040 L1080 1920 L0 1920 Z" fill="#14161E" stroke="#22252F" strokeWidth={8} />
    <rect x={380} y={1080} width={320} height={90} rx={24} fill="#0A2A3A" stroke="#22252F" strokeWidth={6} />
    <text x={540} y={1140} textAnchor="middle" fontFamily={BALOO} fontWeight={700} fontSize={44} fill="#6FD0FF">110 km/h</text>
  </svg>
);
const ROOM2: Record<string, React.FC<{ t?: number }>> = { ballDim: BallroomDim, suite: Suite, house: House, car: Car };
Object.assign(ROOM, ROOM2);

const Fist: React.FC<{ t: number; tremble?: number }> = ({ t, tremble = 1 }) => {
  const sh = (Math.sin(t * 41) * 7 + Math.sin(t * 27) * 5) * tremble;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
      <g transform={`translate(${560 + sh} ${1040 + sh * 0.6})`}>
        <path d="M120 120 L520 520" stroke={INK} strokeWidth={250} strokeLinecap="round" />
        <path d="M120 120 L520 520" stroke="#4E6582" strokeWidth={232} strokeLinecap="round" />
        <rect x={-190} y={-170} width={340} height={300} rx={110} fill="#EDC39C" stroke={INK} strokeWidth={10} />
        {[-120, -40, 40].map((x) => <path key={x} d={`M${x} -170 Q${x + 40} -200 ${x + 80} -170`} stroke={INK} strokeWidth={8} fill="none" />)}
        <path d="M-190 -40 Q-230 -20 -200 40 Q-160 70 -120 40" fill="#EDC39C" stroke={INK} strokeWidth={9} />
        {[-110, -30, 50].map((x) => <path key={`k${x}`} d={`M${x} -150 L${x} -70`} stroke="#C99A78" strokeWidth={6} />)}
      </g>
    </svg>
  );
};
const TornPhoto: React.FC<{ t: number; k: number; floor?: boolean; join?: number; label?: string }> = ({ t, k, floor, join = 0, label = "Ayah, 2004" }) => {
  const gap = 46 * (1 - join);
  const half = (side: number) => (
    <g transform={`translate(${side * gap} 0)`}>
      <clipPath id={`clip${side}`}>
        <path d={side < 0 ? "M-260 -340 L20 -340 L-10 -220 L30 -100 L-20 20 L25 140 L-15 260 L15 340 L-260 340 Z" : "M20 -340 L260 -340 L260 340 L15 340 L-15 260 L25 140 L-20 20 L30 -100 L-10 -220 Z"} />
      </clipPath>
      <g clipPath={`url(#clip${side})`}>
        <rect x={-260} y={-340} width={520} height={680} fill="#E9D8B4" stroke="#7A5A3A" strokeWidth={10} />
        <rect x={-220} y={-300} width={440} height={520} fill="#C8AE82" />
        <circle cx={0} cy={-120} r={90} fill="#8A6E4E" />
        <path d="M-150 220 Q-140 0 0 -20 Q140 0 150 220 Z" fill="#6E553C" />
        <path d="M-40 -150 L-20 -150 M20 -150 L40 -150 M-20 -80 Q0 -70 20 -80" stroke="#3A2A1C" strokeWidth={8} />
        <text x={0} y={290} textAnchor="middle" fontFamily={BALOO} fontWeight={700} fontSize={38} fill="#6A4A2A">{label}</text>
      </g>
    </g>
  );
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
      <g transform={`translate(540 ${floor ? 700 + k * k * 520 : 900}) rotate(${floor ? k * 24 - 6 : -3 + Math.sin(t) * 0.5}) scale(${floor ? 1 - k * 0.2 : 1.1})`}>
        {half(-1)}
        {half(1)}
      </g>
    </svg>
  );
};

const SHOTS2: Record<string, (c: Ctx) => React.ReactNode> = {
  surya_walk: (c) => {
    const k = Math.min(1, c.lt / 2.6);
    return (
      <AbsoluteFill>
        <BallroomDim t={c.t} />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          {([["tamu1", 330], ["tamu2", 450], ["tamu3", 700]] as [Who, number][]).map(([w, x], i) => (
            <g key={i} transform={`translate(${x + (540 - x) * k * 0.4} ${1130 - k * 40}) scale(${0.36 - k * 0.06})`} opacity={1 - k * 0.7}>
              <Puppet who={w} s={{ t: c.t + i, face: "netral", mouth: 0 }} />
            </g>
          ))}
          <g transform={`translate(${620 - k * 60} ${1300 + k * 380}) scale(${0.45 + k * 0.32})`}>
            <Puppet who="surya" s={{ t: c.t, face: "smirk", mouth: 0, armR: 30, elbowR: -30, still: true }} prop="cane" />
          </g>
        </svg>
        <Vignette k={0.65} />
      </AbsoluteFill>
    );
  },
  surya: (c) => (
    <MCU c={c} room="ballDim" who="surya" st={{ armR: 38, elbowR: -6, still: true }} prop="cane"><Vignette k={0.6} /></MCU>
  ),
  raka_dim: (c) => <MCU c={c} room="ballDim" who="raka" st={{ wet: true, armL: -4, armR: 4, still: true }}><Vignette k={0.6} /></MCU>,
  raka_fist: (c) => (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(18px)", scale: "1.1" }}><BallroomDim t={c.t} /></AbsoluteFill>
      <Fist t={c.t} />
      <Tint c="rgba(160,30,40,.25)" />
      <Vignette k={0.75} />
    </AbsoluteFill>
  ),
  ding_red: (c) => (
    <AbsoluteFill>
      <MCU c={c} room="ballDim" who="raka" face="tegas" headY={740} st={{ wet: true, still: true }}>
        <AbsoluteFill style={{ scale: "0.46", translate: "0 -470px" }}><Panel2D text={["MUSUH"]} mouth={0} t={c.t} pop={c.lt - 0.08} warn /></AbsoluteFill>
        <AbsoluteFill style={{ background: "#FFD6DA", opacity: interpolate(c.lt, [0, 0.08, 0.45], [1, 0.85, 0], { extrapolateRight: "clamp" }) }} />
        <Vignette k={0.7} />
      </MCU>
    </AbsoluteFill>
  ),
  photo_drop: (c) => (
    <AbsoluteFill style={{ background: "#2A1E1A" }}>
      <AbsoluteFill style={{ filter: "blur(16px)", scale: "1.1" }}><BallroomDim t={c.t} /></AbsoluteFill>
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}><rect y={1250} width={W} height={670} fill="#4A3424" opacity={0.85} /></svg>
      <TornPhoto t={c.t} k={Math.min(1, c.lt / 0.6)} floor />
      <Vignette k={0.7} />
    </AbsoluteFill>
  ),
  surya_leave: (c) => {
    const k = Math.min(1, c.lt / 1.2);
    return (
      <AbsoluteFill>
        <BallroomDim t={c.t} />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <g transform={`translate(${560 + k * 40} ${1500 - k * 330}) scale(${0.62 - k * 0.24})`}>
            <Puppet who="surya" s={{ t: c.t, face: "smirk", mouth: 0, armR: 30, elbowR: -30, still: true }} prop="cane" />
          </g>
        </svg>
        <Vignette k={0.7} />
      </AbsoluteFill>
    );
  },
  suite_wide: (c) => (
    <AbsoluteFill>
      <Suite t={c.t} />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <g transform="translate(540 1500) scale(0.5)"><Puppet who="raka" s={{ t: c.t, face: "sedih", mouth: 0, armL: -80, armR: 80, elbowL: -40, elbowR: 40, still: true }} /></g>
        <rect x={150} y={1180} width={780} height={40} rx={8} fill="#3A2C2A" stroke={INK} strokeWidth={6} />
      </svg>
      <Vignette k={0.6} />
    </AbsoluteFill>
  ),
  photo_desk: (c) => (
    <AbsoluteFill style={{ background: "#2A2020" }}>
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
        <rect width={W} height={H} fill="#3A2C2A" />
        <circle cx={760} cy={500} r={520} fill="#F2C46A" opacity={0.14} />
      </svg>
      <TornPhoto t={c.t} k={0} join={Math.min(1, c.lt / 1.2)} />
      <Vignette k={0.7} />
    </AbsoluteFill>
  ),
  panel_suite: (c) => <><PanelShot c={c} room="suite" /><Vignette k={0.55} /></>,
  raka_suite: (c) => <MCU c={c} room="suite" who="raka" st={{ armL: -6, armR: 6, still: c.shot.face !== "sedih" }}><Vignette k={0.6} /></MCU>,
  house_wide: (c) => {
    const slam = c.lt > 0.45;
    return (
      <AbsoluteFill>
        <House t={c.t} />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <g transform="translate(300 1520) scale(0.52)"><Puppet who="ratih" s={{ t: c.t, face: "panik", mouth: 0, armR: slam ? 40 : 150, elbowR: slam ? -30 : 10 }} /></g>
          <g transform="translate(560 1520) scale(0.5)"><Puppet who="nadia" s={{ t: c.t, face: "sedih", mouth: 0, armR: 150, elbowR: -100 }} prop="phone" /></g>
          <g transform={`translate(${860 + c.lt * 60} 1500) scale(0.5)`}><Puppet who="kevin" s={{ t: c.t, face: "dingin", mouth: 0 }} /></g>
          <rect x={120} y={1240} width={840} height={36} rx={8} fill="#4A3A2E" stroke={INK} strokeWidth={6} />
        </svg>
        <Vignette k={0.65} />
      </AbsoluteFill>
    );
  },
  bills_insert: (c) => {
    const k = Math.min(1, c.lt / 0.12);
    return (
      <AbsoluteFill style={{ background: "#2A3A30" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <rect y={900} width={W} height={1020} fill="#4A3A2E" />
          <g transform={`translate(540 ${1180 - (1 - k) * 300}) rotate(-5)`}>
            {[0, 1, 2].map((i) => (
              <g key={i} transform={`translate(${i * 24 - 24} ${-i * 10}) rotate(${i * 3 - 3})`}>
                <rect x={-300} y={-380} width={600} height={760} rx={10} fill="#F2EEE2" stroke={INK} strokeWidth={8} />
                {Array.from({ length: 6 }).map((_, r) => <path key={r} d={`M-220 ${-200 + r * 70} L220 ${-200 + r * 70}`} stroke="#C8C0B0" strokeWidth={10} />)}
              </g>
            ))}
            <text x={20} y={-280} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={70} fill="#33221A">TAGIHAN</text>
            <g transform="translate(60 230) rotate(-14)">
              <rect x={-200} y={-60} width={400} height={120} rx={16} fill="none" stroke="#C8243A" strokeWidth={12} />
              <text x={0} y={22} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={62} fill="#C8243A">JATUH TEMPO</text>
            </g>
          </g>
        </svg>
        <Vignette k={0.7} />
      </AbsoluteFill>
    );
  },
  kevin_leave: (c) => (
    <MCU c={c} room="house" who="kevin" face="dingin" x={540 + c.lt * 160} st={{ still: true }}><Vignette k={0.65} /></MCU>
  ),
  phone_contact: (c) => (
    <AbsoluteFill style={{ background: "#0E1410" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <rect x={290} y={300} width={500} height={1000} rx={56} fill="#14161E" stroke="#3A3E50" strokeWidth={12} />
        <rect x={320} y={340} width={440} height={920} rx={34} fill="#1E2A44" />
        <circle cx={540} cy={620} r={110} fill="#4E6582" />
        <circle cx={540} cy={590} r={40} fill="#C8D4E4" />
        <path d="M470 680 Q540 620 610 680" fill="#C8D4E4" />
        <text x={540} y={820} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={74} fill="#FFFFFF">Raka</text>
        <text x={540} y={880} textAnchor="middle" fontFamily={BALOO} fontWeight={600} fontSize={36} fill="#9FB0C8">{c.lt > 0.7 ? "Memanggil..." : "Ponsel"}</text>
        <circle cx={540} cy={1120} r={60} fill="#22B05A" />
        <path d="M515 1105 q25 50 50 30" stroke="#FFFFFF" strokeWidth={14} fill="none" strokeLinecap="round" />
        <g transform={`translate(${600 - Math.min(1, c.lt / 0.7) * 50} ${1360 - Math.min(1, c.lt / 0.7) * 200}) rotate(-25)`}>
          <rect x={-60} y={-40} width={120} height={300} rx={60} fill="#F4D0B2" stroke={INK} strokeWidth={8} />
        </g>
      </svg>
      <Vignette k={0.65} />
    </AbsoluteFill>
  ),
  nadia_house: (c) => <MCU c={c} room="house" who="nadia" st={{ armR: 150, elbowR: -110, tilt: -4 }} prop="phone"><Vignette k={0.6} /></MCU>,
  raka_phone: (c) => <MCU c={c} room="suite" who="raka" st={{ armR: 150, elbowR: -110, still: true }} prop="phone"><Vignette k={0.6} /></MCU>,
  phone_hangup: (c) => {
    const k = Math.max(0, (c.lt - 0.5) / 0.4);
    return (
      <AbsoluteFill style={{ background: "#0E1410" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <rect x={290} y={300} width={500} height={1000} rx={56} fill="#14161E" stroke="#3A3E50" strokeWidth={12} />
          <rect x={320} y={340} width={440} height={920} rx={34} fill="#1E2A44" />
          <text x={540} y={760} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={60} fill="#FFFFFF">Raka</text>
          <text x={540} y={830} textAnchor="middle" fontFamily={BALOO} fontWeight={700} fontSize={40} fill="#FF6B7A">Panggilan berakhir</text>
          {k > 0 ? (
            <g transform={`translate(600 ${400 + Math.min(1, k) * 520})`}>
              <path d="M0 -50 C26 -10 34 10 34 24 C34 44 18 56 0 56 C-18 56 -34 44 -34 24 C-34 10 -26 -10 0 -50 Z" fill="#9FD8FF" opacity={0.85} stroke="#4A8AC0" strokeWidth={4} />
            </g>
          ) : null}
          {k >= 1 ? <ellipse cx={600} cy={980} rx={70 + (c.lt - 0.9) * 60} ry={30} fill="#9FD8FF" opacity={0.5} /> : null}
        </svg>
        <Vignette k={0.7} />
      </AbsoluteFill>
    );
  },
  nadia_cry: (c) => <MCU c={c} room="house" who="nadia" face="nangis" st={{ armL: -40, armR: 40, elbowL: -90, elbowR: 90, tilt: -6 }}><Vignette k={0.65} /></MCU>,
  car_drive: (c) => (
    <AbsoluteFill>
      <Car t={c.t} />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <g transform="translate(540 1880) scale(1.25)"><Puppet who="raka" s={{ t: c.t, face: "dingin", mouth: c.mouth("raka"), armL: -22, armR: 22, elbowL: 28, elbowR: -28, still: true }} /></g>
        <circle cx={540} cy={1440} r={240} fill="none" stroke="#1A1C24" strokeWidth={46} />
        <circle cx={540} cy={1440} r={240} fill="none" stroke="#2E3240" strokeWidth={30} />
        <rect x={420} y={70} width={240} height={90} rx={18} fill="#14161E" stroke="#3A3E50" strokeWidth={6} />
        <rect x={432} y={82} width={216} height={66} rx={12} fill="#1A2238" />
      </svg>
      <Tint c="rgba(40,60,140,.25)" />
      <Vignette k={0.65} />
    </AbsoluteFill>
  ),
  headlights: (c) => {
    const k = Math.min(1, c.lt / 1.0);
    return (
      <AbsoluteFill style={{ background: "#05060C" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <radialGradient id="hl"><stop offset="0" stopColor="#FFFBEA" stopOpacity="0.95" /><stop offset="0.25" stopColor="#FFF2C8" stopOpacity="0.5" /><stop offset="1" stopColor="#FFF2C8" stopOpacity="0" /></radialGradient>
          </defs>
          <path d="M0 1100 L1080 1100 L1080 1920 L0 1920 Z" fill="#0E1226" />
          {[-1, 1].map((s) => (
            <g key={s}>
              <circle cx={540 + s * (60 + k * 90)} cy={1000} r={120 + k * 300} fill="url(#hl)" />
              <circle cx={540 + s * (60 + k * 90)} cy={1000} r={16 + k * 40} fill="#FFFFFF" />
            </g>
          ))}
          <path d={`M${540 - 140 - k * 160} ${1060} L${540 + 140 + k * 160} 1060 L${540 + 120 + k * 140} ${1000 - 40 - k * 80} L${540 - 120 - k * 140} ${1000 - 40 - k * 80} Z`} fill="#0A0A10" opacity={0.9} />
        </svg>
        <Vignette k={0.75} />
      </AbsoluteFill>
    );
  },
  car_panel: (c) => (
    <AbsoluteFill>
      {SHOTS2.car_drive({ ...c, mouth: () => 0 })}
      <AbsoluteFill style={{ scale: "0.5", translate: "0 -360px" }}><Panel2D text={c.shot.text ?? []} mouth={c.mouth("sistem")} t={c.t} pop={c.lt} warn /></AbsoluteFill>
    </AbsoluteFill>
  ),
  mirror: (c) => {
    const k = Math.min(1, c.lt / 2.0);
    return (
      <AbsoluteFill style={{ background: "#05060C" }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <rect x={60} y={600} width={960} height={420} rx={70} fill="#14161E" stroke="#3A3E50" strokeWidth={18} />
          <clipPath id="mir"><rect x={90} y={630} width={900} height={360} rx={52} /></clipPath>
          <g clipPath="url(#mir)">
            <rect x={90} y={630} width={900} height={360} fill="#0A0E1E" />
            <path d="M90 990 L990 990 L700 800 L380 800 Z" fill="#141932" />
            <g transform={`translate(540 ${870 + k * 30}) scale(${0.8 + k * 0.7})`}>
              <path d="M-200 60 L-170 -40 Q-150 -90 -90 -100 L90 -100 Q150 -90 170 -40 L200 60 Z" fill="#06070C" stroke="#2A2E3A" strokeWidth={6} />
              <rect x={-170} y={-80} width={340} height={70} rx={14} fill="#1A2030" />
              {[-1, 1].map((s) => <circle key={s} cx={s * 140} cy={20} r={28} fill="#FFF6D8" />)}
              {[-1, 1].map((s) => <circle key={`g${s}`} cx={s * 140} cy={20} r={110 + k * 80} fill="#FFF6D8" opacity={0.2} />)}
              <rect x={-60} y={30} width={120} height={36} rx={6} fill="#0A0B10" stroke="#3A3E50" strokeWidth={4} />
            </g>
          </g>
          <rect x={500} y={520} width={80} height={90} fill="#14161E" />
        </svg>
        <div style={{ position: "absolute", left: 0, right: 0, top: 1060, textAlign: "center", fontFamily: BALOO, fontWeight: 700, fontSize: 40, color: "rgba(255,255,255,.55)" }}>tanpa plat nomor</div>
        <Vignette k={0.7} />
      </AbsoluteFill>
    );
  },
  glare: (c) => (
    <AbsoluteFill style={{ background: "#05060C" }}>
      {SHOTS2.mirror({ ...c, lt: 2 })}
      <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 46%, #FFFFFF 0%, rgba(255,250,230,.9) 30%, rgba(255,250,230,0) 75%)", opacity: Math.min(1, c.lt / 0.6) }} />
    </AbsoluteFill>
  ),
  ending2: (c) => <AbsoluteFill style={{ filter: "blur(8px) brightness(0.6)" }}>{SHOTS2.mirror({ ...c, lt: 2 })}</AbsoluteFill>,
  // ---- hook (no recap): flash-forward
  hk2_surya: (c) => (
    <MCU c={{ ...c, shot: { ...c.shot, push: true } }} room="ballDim" who="surya" face="smirk" headY={740} st={{ armR: 38, elbowR: -6, still: true }} prop="cane">
      <Tint c="rgba(120,20,30,.18)" />
      <Vignette k={0.7} />
    </MCU>
  ),
  hk2_fist: (c) => (
    <AbsoluteFill>
      {SHOTS2.raka_fist(c)}
      <AbsoluteFill style={{ scale: "0.5", translate: "0 -300px" }}><Panel2D text={c.shot.text ?? ["MUSUH DITEMUKAN"]} mouth={0} t={c.t} pop={c.lt - 0.05} warn /></AbsoluteFill>
    </AbsoluteFill>
  ),
  hk2_photo: (c) => (
    <AbsoluteFill style={{ background: "#1A1210" }}>
      <TornPhoto t={c.t} k={0} join={0} />
      <Vignette k={0.75} />
    </AbsoluteFill>
  ),
  hk2_flash: (c) => (
    <AbsoluteFill>
      {SHOTS2.hk2_photo(c)}
      <AbsoluteFill style={{ background: "#FFFFFF", opacity: interpolate(c.lt, [0, 0.1, 0.35], [0.4, 1, 1], { extrapolateRight: "clamp" }) }} />
    </AbsoluteFill>
  ),
  hk2_caption: (c) => (
    <AbsoluteFill style={{ background: "#05040A", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: BALOO, fontWeight: 800, fontSize: 112, color: "#FFD34D", textAlign: "center", lineHeight: 1.05, WebkitTextStroke: "10px #1E1408", paintOrder: "stroke",
        scale: String(interpolate(c.lt, [0, 0.12, 0.2], [0.8, 1.05, 1], { extrapolateRight: "clamp" })) }}>BEBERAPA MENIT<br />SEBELUMNYA...</div>
    </AbsoluteFill>
  ),
};
Object.assign(SHOTS, SHOTS2);

// ================================================================ GENERIC library (episodes 03+: tools/dracin.py builds shots
// {id: "gen", g: {set, framing, tokoh, insert, efek, ...}} from the episode JSON; the ids are listed in tools/dracin_lib.py)
const Office: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#DCE4EC" />
    <rect x={60} y={160} width={960} height={900} fill="#9CC4E4" stroke="#6E8496" strokeWidth={14} />
    {Array.from({ length: 6 }).map((_, i) => {
      const x = 90 + i * 155;
      const h = 380 + ((i * 173) % 360);
      return (
        <g key={i}>
          <rect x={x} y={1060 - h} width={120} height={h} fill={i % 2 ? "#7FA6C8" : "#8DB2D2"} />
          {Array.from({ length: Math.floor(h / 60) }).map((__, r) => <rect key={r} x={x + 16} y={1080 - h + r * 60} width={88} height={22} fill="#B8D6EE" opacity={0.7} />)}
        </g>
      );
    })}
    <path d="M540 160 L540 1060 M60 610 L1020 610" stroke="#6E8496" strokeWidth={10} />
    <ellipse cx={300 + Math.sin(t * 0.2) * 10} cy={330} rx={120} ry={30} fill="#FFFFFF" opacity={0.5} />
    <rect y={1060} width={W} height={860} fill="#8E9AA6" />
    <rect x={120} y={1180} width={840} height={50} rx={10} fill="#4A3A2E" stroke={INK} strokeWidth={6} />
    <rect x={160} y={1230} width={760} height={360} fill="#3A2C22" />
    <rect x={640} y={1080} width={180} height={110} rx={8} fill="#22262E" stroke={INK} strokeWidth={5} />
    <rect x={652} y={1092} width={156} height={84} fill="#6FB0E0" />
    <path d="M200 1180 L240 1110 L300 1110 L320 1180 Z" fill="#E8E2D0" stroke={INK} strokeWidth={4} />
    <g transform="translate(950 1060)">
      <rect x={-30} y={-60} width={60} height={60} rx={6} fill="#B85A3A" stroke={INK} strokeWidth={4} />
      {[-30, 0, 30].map((a) => <path key={a} d={`M0 -60 Q${a} -160 ${a * 1.6} -220`} stroke="#3E8A4A" strokeWidth={16} fill="none" strokeLinecap="round" />)}
    </g>
  </svg>
);
const MeetingRoom: React.FC<{ t?: number }> = () => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#2C3340" />
    <rect x={200} y={260} width={680} height={400} rx={12} fill="#1A1E26" stroke="#4A5262" strokeWidth={10} />
    <rect x={220} y={280} width={640} height={360} fill="#2E6A9A" />
    {[0, 1, 2, 3].map((i) => <rect key={i} x={280 + i * 140} y={560 - (60 + i * 50)} width={80} height={60 + i * 50} fill="#8FD0FF" opacity={0.8} />)}
    <path d="M260 340 L520 340" stroke="#CFE8FF" strokeWidth={14} />
    {[90, 990].map((x) => <rect key={x} x={x - 40} y={200} width={80} height={900} fill="#3A4252" />)}
    <rect y={1100} width={W} height={820} fill="#3A3230" />
    <path d="M140 1260 L940 1260 L1080 1700 L0 1700 Z" fill="#5A4234" stroke={INK} strokeWidth={6} />
    {[-1, 1].map((k) => [0, 1, 2].map((i) => <rect key={`${k}${i}`} x={540 + k * (300 + i * 60) - 40} y={1180 + i * 150} width={80} height={110} rx={16} fill="#1E1E24" stroke={INK} strokeWidth={4} />))}
    {[0, 1, 2].map((i) => <rect key={`p${i}`} x={360 + i * 140} y={1320} width={90} height={60} rx={4} fill="#F2EEE2" opacity={0.85} />)}
  </svg>
);
const Lobby: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#F2E6CE" />
    {[120, 420, 660, 960].map((x) => <rect key={x} x={x - 45} y={150} width={90} height={960} fill="#E6D2AA" stroke="#B89A62" strokeWidth={5} />)}
    <rect x={270} y={300} width={540} height={150} rx={10} fill="#1E2440" />
    <text x={540} y={395} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={62} fill={GOLD}>GRAND ARUNIKA</text>
    <g transform="translate(540 120)">
      <path d="M0 -120 L0 -20" stroke="#A8864A" strokeWidth={6} />
      <ellipse cx={0} cy={10} rx={150} ry={46} fill="#FFF4CC" stroke="#C8A040" strokeWidth={6} />
      <circle r={220} fill="#FFF8DC" opacity={0.25 + Math.sin(t) * 0.02} />
    </g>
    <rect y={1110} width={W} height={810} fill="#EEE6DA" />
    {Array.from({ length: 6 }).map((_, i) => <path key={i} d={`M0 ${1150 + i * 130} L${W} ${1150 + i * 130}`} stroke="#D8CCB8" strokeWidth={4} />)}
    {Array.from({ length: 7 }).map((_, i) => <path key={`v${i}`} d={`M${i * 180} 1110 L${i * 180 - 200} 1920`} stroke="#D8CCB8" strokeWidth={4} />)}
    <rect x={240} y={1000} width={600} height={180} rx={14} fill="#5A3A22" stroke={INK} strokeWidth={6} />
    <rect x={240} y={990} width={600} height={30} rx={8} fill="#E8D8B0" stroke={INK} strokeWidth={5} />
    <circle cx={760} cy={980} r={16} fill={GOLD} stroke={INK} strokeWidth={4} />
    <g transform="translate(130 1080)">
      <rect x={-40} y={-60} width={80} height={60} rx={8} fill="#7A5A3A" stroke={INK} strokeWidth={4} />
      {[-40, -10, 20, 45].map((a) => <path key={a} d={`M0 -60 Q${a} -180 ${a * 1.8} -260`} stroke="#4A8A5A" strokeWidth={18} fill="none" strokeLinecap="round" />)}
    </g>
  </svg>
);
const HospitalCorridor: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#CFE0D8" />
    <path d="M0 0 L380 700 L700 700 L1080 0 Z" fill="#E8F0EC" />
    <path d="M0 1920 L380 1040 L700 1040 L1080 1920 Z" fill="#B8C8C0" />
    <path d="M0 0 L380 700 L380 1040 L0 1920 Z" fill="#BFD6CC" />
    <path d="M1080 0 L700 700 L700 1040 L1080 1920 Z" fill="#B4CCC2" />
    <rect x={380} y={700} width={320} height={340} fill="#9AB4AA" />
    {[0, 1, 2, 3].map((i) => {
      const k = i / 4;
      return <rect key={i} x={540 - 220 * (1 - k) + 0} y={60 + k * 560} width={440 * (1 - k)} height={36 * (1 - k * 0.7)} rx={10} fill="#FFFFFF" opacity={0.85 + Math.sin(t * 9 + i) * (i === 2 ? 0.1 : 0.02)} />;
    })}
    {[[120, 760, 1], [250, 860, 0.62], [830, 760, 1], [920, 860, 0.62]].map(([x, y, s], i) => (
      <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
        <rect x={-80} y={-260} width={160} height={420} fill="#7AA6C2" stroke="#4A6A7A" strokeWidth={8} />
        <rect x={-50} y={-220} width={100} height={70} fill="#DDEEF6" />
      </g>
    ))}
    <rect x={460} y={1300} width={160} height={40} rx={8} fill="#3A86C8" opacity={0.5} />
    <path d="M0 1500 L1080 1500" stroke="#9AB0A6" strokeWidth={6} />
    <g transform="translate(870 1180)">
      <rect x={-60} y={-20} width={120} height={160} rx={8} fill="#E8ECEA" stroke={INK} strokeWidth={4} />
      <path d="M-20 60 L20 60 M0 40 L0 80" stroke="#D83A3A" strokeWidth={12} />
    </g>
  </svg>
);
const Cafe: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#4A2E22" />
    <rect x={80} y={240} width={560} height={720} rx={14} fill="#86A6B8" stroke="#2A1A14" strokeWidth={14} />
    <rect x={100} y={700} width={520} height={240} fill="#5A6E7A" />
    {[0, 1, 2].map((i) => <rect key={i} x={140 + i * 170} y={560 - i * 60} width={120} height={140 + i * 60} fill="#6E8898" />)}
    <path d="M360 240 L360 960" stroke="#2A1A14" strokeWidth={10} />
    {[760, 900, 1020].map((x, i) => (
      <g key={x}>
        <path d={`M${x} 0 L${x} ${300 + i * 40}`} stroke="#1A100C" strokeWidth={4} />
        <path d={`M${x - 50} ${300 + i * 40} L${x + 50} ${300 + i * 40} L${x + 30} ${250 + i * 40} L${x - 30} ${250 + i * 40} Z`} fill="#C8862A" />
        <circle cx={x} cy={320 + i * 40} r={110} fill="#FFD98A" opacity={0.18 + Math.sin(t * 2 + i) * 0.02} />
      </g>
    ))}
    <rect x={680} y={760} width={400} height={360} fill="#6A4430" stroke={INK} strokeWidth={6} />
    <rect x={700} y={700} width={360} height={70} fill="#2A1A14" />
    {[0, 1, 2, 3].map((i) => <rect key={`b${i}`} x={720 + i * 80} y={640} width={40} height={60} rx={6} fill={["#8A3A2A", "#3A6A4A", "#C89A3A", "#5A3A6A"][i]} />)}
    <rect y={1120} width={W} height={800} fill="#6A4632" />
    {Array.from({ length: 8 }).map((_, i) => <path key={`f${i}`} d={`M${i * 150} 1120 L${i * 150} 1920`} stroke="#5A3A28" strokeWidth={6} />)}
    <g transform="translate(300 1240)">
      <ellipse cx={0} cy={0} rx={200} ry={44} fill="#3A2418" stroke={INK} strokeWidth={6} />
      <rect x={-12} y={0} width={24} height={300} fill="#2A1A10" />
      <rect x={-50} y={-50} width={44} height={46} rx={8} fill="#F4F1EA" stroke={INK} strokeWidth={4} />
      <rect x={30} y={-46} width={44} height={42} rx={8} fill="#F4F1EA" stroke={INK} strokeWidth={4} />
    </g>
  </svg>
);
const SimpleHouse: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#C8A878" />
    {Array.from({ length: 12 }).map((_, i) => <path key={i} d={`M${i * 95} 0 L${i * 95} 1150`} stroke="#B89464" strokeWidth={8} />)}
    <rect x={620} y={300} width={300} height={260} fill="#8AB0C0" stroke="#5A4028" strokeWidth={14} />
    <path d="M770 300 L770 560 M620 430 L920 430" stroke="#5A4028" strokeWidth={10} />
    <g transform="translate(270 420)">
      <rect x={-110} y={-130} width={220} height={260} fill="#E9D8B4" stroke="#5A4028" strokeWidth={10} />
      <circle cx={-30} cy={-30} r={40} fill="#8A6E4E" />
      <circle cx={40} cy={-10} r={28} fill="#A88A64" />
      <path d="M-90 110 Q-60 40 -30 50 Q10 30 40 60 Q70 40 90 110 Z" fill="#6E553C" />
    </g>
    <path d="M200 0 L200 220" stroke="#3A2A1A" strokeWidth={5} />
    <circle cx={200} cy={236} r={22} fill="#FFE6A0" />
    <circle cx={200} cy={236} r={130 + Math.sin(t * 3) * 4} fill="#FFE6A0" opacity={0.16} />
    <rect y={1150} width={W} height={770} fill="#9A7A52" />
    {Array.from({ length: 6 }).map((_, i) => <path key={`l${i}`} d={`M0 ${1190 + i * 120} L${W} ${1190 + i * 120}`} stroke="#8A6A44" strokeWidth={5} />)}
    <rect x={160} y={1220} width={760} height={40} rx={6} fill="#6A4A2A" stroke={INK} strokeWidth={6} />
    <rect x={200} y={1260} width={30} height={300} fill="#5A3A20" />
    <rect x={850} y={1260} width={30} height={300} fill="#5A3A20" />
    <path d="M420 1220 L440 1160 L500 1160 L520 1220 Z" fill="#E8E0CC" stroke={INK} strokeWidth={4} />
  </svg>
);
const Port: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#0C1226" />
    {Array.from({ length: 30 }).map((_, i) => <circle key={i} cx={(i * 211) % W} cy={(i * 97) % 500 + 40} r={2 + (i % 3)} fill="#E8ECFF" opacity={0.5} />)}
    <g stroke="#3A4A6A" strokeWidth={14} fill="none">
      <path d="M760 1000 L760 220 L1060 220 M760 300 L980 220 M1000 220 L1000 520" />
      <path d="M180 1000 L180 380 L0 380" />
    </g>
    <path d="M1000 520 L1000 640" stroke="#6A7A9A" strokeWidth={4} />
    <rect x={960} y={640} width={80} height={40} fill="#B8462E" />
    <circle cx={760} cy={210} r={10} fill="#FF4A4A" opacity={0.6 + Math.sin(t * 4) * 0.4} />
    <rect y={1000} width={W} height={140} fill="#101C3A" />
    {Array.from({ length: 5 }).map((_, i) => <path key={`w${i}`} d={`M0 ${1020 + i * 24} Q270 ${1012 + i * 24 + Math.sin(t * 2 + i) * 6} 540 ${1020 + i * 24} T1080 ${1020 + i * 24}`} stroke="#2A3A66" strokeWidth={4} fill="none" />)}
    {[[0, 860, "#B8462E"], [230, 860, "#2E6A9A"], [460, 860, "#C8862A"], [80, 700, "#3A7A4A"], [330, 700, "#8A2E3A"], [620, 860, "#4A4A6A"], [820, 860, "#B8462E"]].map(([x, y, c], i) => (
      <g key={`c${i}`}>
        <rect x={x as number} y={(y as number) + 300} width={220} height={160} fill={c as string} stroke="#05070E" strokeWidth={6} />
        {Array.from({ length: 7 }).map((__, k) => <path key={k} d={`M${(x as number) + 20 + k * 28} ${(y as number) + 310} L${(x as number) + 20 + k * 28} ${(y as number) + 450}`} stroke="#05070E" strokeWidth={4} opacity={0.5} />)}
      </g>
    ))}
    <rect y={1460} width={W} height={460} fill="#1A1E2A" />
    <path d="M0 1520 L1080 1520" stroke="#E8C23A" strokeWidth={10} strokeDasharray="60 40" />
    <circle cx={300} cy={1180} r={200} fill="#FFD98A" opacity={0.08} />
    <rect width={W} height={H} fill="rgba(30,50,120,.25)" />
  </svg>
);
const Courtroom: React.FC<{ t?: number }> = () => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#5A3A26" />
    {Array.from({ length: 9 }).map((_, i) => <rect key={i} x={i * 124 + 10} y={120} width={104} height={900} rx={6} fill="#6A4630" stroke="#3E2618" strokeWidth={5} />)}
    <g transform="translate(540 330)">
      <circle r={110} fill="#C8A040" stroke="#5A3A16" strokeWidth={8} />
      <path d="M0 -70 L0 70 M-70 -30 L70 -30 M-70 -30 L-90 20 L-50 20 Z M70 -30 L50 20 L90 20 Z M-40 70 L40 70" stroke="#3A2410" strokeWidth={8} fill="none" />
    </g>
    <rect x={200} y={700} width={680} height={330} fill="#3E2618" stroke={INK} strokeWidth={8} />
    <rect x={180} y={680} width={720} height={40} fill="#7A5236" stroke={INK} strokeWidth={6} />
    {[-1, 1].map((k) => <g key={k} transform={`translate(${540 + k * 400} 560)`}><rect x={-8} y={-160} width={16} height={480} fill="#2A1A10" /><path d={`M0 -160 L${k * 60} -150 L${k * 60} 0 L0 -10 Z`} fill={k < 0 ? "#B8262E" : "#F2EEE2"} /></g>)}
    <rect y={1030} width={W} height={890} fill="#4A2E1E" />
    {Array.from({ length: 6 }).map((_, i) => <path key={`f${i}`} d={`M0 ${1070 + i * 140} L${W} ${1070 + i * 140}`} stroke="#3A2214" strokeWidth={6} />)}
    <rect x={60} y={1320} width={960} height={60} fill="#6A4630" stroke={INK} strokeWidth={6} />
  </svg>
);
const PoliceStation: React.FC<{ t?: number }> = ({ t = 0 }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#3E5A72" />
    <rect y={760} width={W} height={340} fill="#33495E" />
    <rect x={120} y={220} width={420} height={380} fill="#B89A6A" stroke="#5A4630" strokeWidth={10} />
    {[[160, 260], [300, 250], [180, 400], [360, 380], [420, 270]].map(([x, y], i) => <rect key={i} x={x} y={y} width={100} height={120} fill="#F2EEE2" transform={`rotate(${(i % 3) - 1} ${x} ${y})`} />)}
    {[[210, 260], [350, 250], [230, 400], [410, 380], [470, 270]].map(([x, y], i) => <circle key={`p${i}`} cx={x} cy={y + 4} r={8} fill="#C83A3A" />)}
    <rect x={640} y={240} width={320} height={420} fill="#22303E" stroke="#1A2430" strokeWidth={10} />
    {[0, 1, 2, 3, 4].map((i) => <path key={`bar${i}`} d={`M${680 + i * 60} 250 L${680 + i * 60} 650`} stroke="#6A7A8A" strokeWidth={14} />)}
    <rect x={480} y={110} width={120} height={50} rx={10} fill="#1A2430" />
    <circle cx={510} cy={135} r={14} fill={Math.sin(t * 6) > 0 ? "#3A6AFF" : "#16203A"} />
    <circle cx={570} cy={135} r={14} fill={Math.sin(t * 6) > 0 ? "#16203A" : "#FF3A4A"} />
    <rect y={1100} width={W} height={820} fill="#5A6470" />
    <rect x={160} y={1200} width={760} height={46} rx={6} fill="#6A6A70" stroke={INK} strokeWidth={6} />
    <rect x={200} y={1246} width={30} height={320} fill="#3A3A40" />
    <rect x={850} y={1246} width={30} height={320} fill="#3A3A40" />
    <path d="M700 1200 L720 1100 L760 1100 L780 1200 Z" fill="#E8E2C0" stroke={INK} strokeWidth={4} />
    <circle cx={740} cy={1090} r={120} fill="#FFF2C0" opacity={0.12} />
  </svg>
);
// library set id → background + how it is treated (floor line for wide shots, tint, rain, sepia)
type GSetDef = { C: React.FC<{ t?: number }>; floor: number; tint?: string; rain?: boolean; sepia?: boolean };
const GSET: Record<string, GSetDef> = {
  ballroom: { C: Ballroom, floor: 1560 }, ballroom_redup: { C: BallroomDim, floor: 1560 },
  jalan_hujan: { C: Street, floor: 1560, tint: "rgba(60,80,170,.32)", rain: true }, suite_malam: { C: Suite, floor: 1500 },
  rumah_hartono: { C: House, floor: 1520 }, mobil_malam: { C: Car, floor: 1880 }, kantor: { C: Office, floor: 1560 },
  ruang_rapat: { C: MeetingRoom, floor: 1600 }, lobi_hotel: { C: Lobby, floor: 1560 }, rs_lorong: { C: HospitalCorridor, floor: 1560, tint: "rgba(120,200,170,.10)" },
  kafe: { C: Cafe, floor: 1560 }, rumah_sederhana: { C: SimpleHouse, floor: 1520, sepia: true }, pelabuhan: { C: Port, floor: 1600, tint: "rgba(20,40,110,.18)" },
  pengadilan: { C: Courtroom, floor: 1560 }, kantor_polisi: { C: PoliceStation, floor: 1560 },
};
Object.assign(ROOM, Object.fromEntries(Object.entries(GSET).map(([k, v]) => [k, v.C])));

type GTok = { id: string; ekspresi?: string; pose?: string; basah?: boolean };
type PropK = "pen" | "folder" | "cake" | "phone" | "cane";
const POSE: Record<string, { st: Partial<St>; prop?: PropK }> = {
  diam: { st: { still: true, armL: -6, armR: 6 } },
  telepon: { st: { armR: 150, elbowR: -110, still: true }, prop: "phone" },
  tunjuk: { st: { armR: 100, elbowR: -10 } },
  map: { st: { armR: 60, elbowR: -70 }, prop: "folder" },
  tongkat: { st: { armR: 38, elbowR: -6, still: true }, prop: "cane" },
  bungkuk: { st: { bow: 38, armL: 10, armR: -10, elbowL: -40, elbowR: 40 } },
  gemetar: { st: { tremble: true, armL: -10, armR: 10 } },
  tangan_terbuka: { st: { armL: -40, armR: 40, elbowL: -30, elbowR: 30 } },
  kue: { st: { armR: 150, elbowR: -100, tremble: true, tilt: -6 }, prop: "cake" },
};
const tamuOf = (id: string, i: number): Who => (id === "tamu" ? (["tamu1", "tamu2", "tamu3"] as Who[])[i % 3] : (id as Who));
const poseOf = (tk: GTok) => POSE[tk.pose ?? (tk.id === "surya" ? "tongkat" : "")] ?? { st: { armL: -6, armR: 6 } };
const wetOf = (tk: GTok, set: string) => tk.basah ?? (tk.id === "raka" && set === "jalan_hujan");

const GInsert: React.FC<{ c: Ctx; id: string; teks: string[]; robek?: boolean; set: string }> = ({ c, id, teks, robek, set }) => {
  const S = GSET[set] ?? GSET.ballroom;
  const pop = interpolate(c.lt, [0.05, 0.2, 0.3], [0.6, 1.05, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const phone = (inner: React.ReactNode, bg = "#0E1222") => (
    <AbsoluteFill style={{ background: bg }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <rect x={290} y={300} width={500} height={1000} rx={56} fill="#14161E" stroke="#3A3E50" strokeWidth={12} />
        <rect x={320} y={340} width={440} height={920} rx={34} fill="#1E2A44" />
      </svg>
      {inner}
      <Vignette k={0.65} />
    </AbsoluteFill>
  );
  const card = (k: React.ReactNode) => (
    <div style={{ position: "absolute", left: 130, right: 130, top: 640, scale: String(pop), background: "#FFFFFF", borderRadius: 34, padding: "26px 30px",
      boxShadow: "0 20px 50px rgba(0,0,0,.5)", fontFamily: BALOO, color: "#1E2440", opacity: c.lt > 0.05 ? 1 : 0 }}>{k}</div>
  );
  switch (id) {
    case "dokumen":
    case "tanda_tangan": {
      const k = id === "tanda_tangan" ? Math.min(1, Math.max(0, (c.lt - 0.4) / 1.2)) : 0;
      const sh = id === "tanda_tangan" ? Math.sin(c.t * 38) * 6 + Math.sin(c.t * 23) * 4 : 0;
      return (
        <AbsoluteFill style={{ background: "#2A1E1A" }}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            <g transform={`translate(540 ${1000 - (id === "dokumen" ? (1 - Math.min(1, c.lt / 0.3)) * 60 : 0)}) rotate(-4)`}>
              <rect x={-380} y={-520} width={760} height={1000} rx={10} fill="#FAF6EC" stroke={INK} strokeWidth={8} />
              <text x={0} y={-420} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={Math.min(58, 1300 / Math.max(10, (teks[0] ?? "").length))} fill="#33221A">{teks[0] ?? "SURAT PERJANJIAN"}</text>
              {Array.from({ length: 7 }).map((_, i) => <path key={i} d={`M-300 ${-320 + i * 70} L300 ${-320 + i * 70}`} stroke="#C8C0B0" strokeWidth={10} />)}
              {teks[1] ? (
                <g transform="translate(-120 230) rotate(-12)">
                  <rect x={-200} y={-56} width={400} height={112} rx={14} fill="none" stroke="#C8243A" strokeWidth={10} />
                  <text x={0} y={20} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={Math.min(56, 700 / teks[1].length)} fill="#C8243A">{teks[1]}</text>
                </g>
              ) : null}
              <path d="M40 300 L320 300" stroke={INK} strokeWidth={5} />
              {id === "tanda_tangan" ? <path d="M60 290 q30 -60 60 -10 t60 0 t60 -20" stroke="#1A2A6A" strokeWidth={7} fill="none" strokeDasharray="400" strokeDashoffset={400 * (1 - k)} strokeLinecap="round" /> : null}
            </g>
            {id === "tanda_tangan" ? (
              <g transform={`translate(${620 + k * 160 + sh} ${1290 + sh * 0.5})`}>
                <path d="M0 0 L-40 -260" stroke={INK} strokeWidth={26} strokeLinecap="round" />
                <path d="M0 0 L-40 -260" stroke="#1E2A5A" strokeWidth={16} strokeLinecap="round" />
                <ellipse cx={30} cy={40} rx={110} ry={80} fill="#EDC39C" stroke={INK} strokeWidth={7} />
                <path d="M120 60 L420 220" stroke={INK} strokeWidth={130} strokeLinecap="round" />
                <path d="M120 60 L420 220" stroke="#7F98B4" strokeWidth={116} strokeLinecap="round" />
              </g>
            ) : null}
          </svg>
          <Vignette k={0.7} />
        </AbsoluteFill>
      );
    }
    case "ponsel_notif":
      return phone(card(<>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontWeight: 700, fontSize: 34, color: "#5A6070" }}>
          <div style={{ width: 54, height: 54, borderRadius: 14, background: "#2F80ED", color: "#FFF", fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>!</div>
          {teks[0] ?? "Pesan"} • baru saja
        </div>
        <div style={{ marginTop: 10, fontWeight: 800, fontSize: 50, lineHeight: 1.1 }}>{teks[1] ?? ""}</div>
        {teks[2] ? <div style={{ fontWeight: 600, fontSize: 40, color: "#3A4060", lineHeight: 1.15 }}>{teks[2]}</div> : null}
      </>));
    case "uang":
      return phone(card(<>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontWeight: 700, fontSize: 34, color: "#5A6070" }}>
          <div style={{ width: 54, height: 54, borderRadius: 14, background: "#1F6FD1", color: "#FFF", fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>m</div>
          m-Banking • baru saja
        </div>
        <div style={{ marginTop: 10, fontWeight: 800, fontSize: 46 }}>{teks[0] ?? "Dana masuk"}</div>
        <div style={{ fontWeight: 800, fontSize: Math.min(64, 1500 / Math.max(10, (teks[1] ?? "").length)), color: "#0E8A4A", lineHeight: 1.05 }}>{teks[1] ?? ""}</div>
      </>));
    case "ponsel_panggilan":
      return (
        <AbsoluteFill style={{ background: "#0E1410" }}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            <rect x={290} y={300} width={500} height={1000} rx={56} fill="#14161E" stroke="#3A3E50" strokeWidth={12} />
            <rect x={320} y={340} width={440} height={920} rx={34} fill="#1E2A44" />
            <circle cx={540} cy={620} r={110} fill="#4E6582" />
            <circle cx={540} cy={590} r={40} fill="#C8D4E4" />
            <path d="M470 680 Q540 620 610 680" fill="#C8D4E4" />
            <text x={540} y={820} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={Math.min(74, 700 / Math.max(4, (teks[0] ?? "").length))} fill="#FFFFFF">{teks[0] ?? "Raka"}</text>
            <text x={540} y={880} textAnchor="middle" fontFamily={BALOO} fontWeight={600} fontSize={36} fill="#9FB0C8">{c.lt > 0.6 ? "Memanggil..." : "Ponsel"}</text>
            <circle cx={540} cy={1120} r={60} fill="#22B05A" opacity={0.7 + Math.sin(c.t * 8) * 0.3} />
            <path d="M515 1105 q25 50 50 30" stroke="#FFFFFF" strokeWidth={14} fill="none" strokeLinecap="round" />
          </svg>
          <Vignette k={0.65} />
        </AbsoluteFill>
      );
    case "ponsel_berakhir": {
      const k = Math.max(0, (c.lt - 0.5) / 0.4);
      return (
        <AbsoluteFill style={{ background: "#0E1410" }}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            <rect x={290} y={300} width={500} height={1000} rx={56} fill="#14161E" stroke="#3A3E50" strokeWidth={12} />
            <rect x={320} y={340} width={440} height={920} rx={34} fill="#1E2A44" />
            <text x={540} y={760} textAnchor="middle" fontFamily={BALOO} fontWeight={800} fontSize={60} fill="#FFFFFF">{teks[0] ?? "Raka"}</text>
            <text x={540} y={830} textAnchor="middle" fontFamily={BALOO} fontWeight={700} fontSize={40} fill="#FF6B7A">Panggilan berakhir</text>
            {k > 0 ? <path transform={`translate(600 ${400 + Math.min(1, k) * 520})`} d="M0 -50 C26 -10 34 10 34 24 C34 44 18 56 0 56 C-18 56 -34 44 -34 24 C-34 10 -26 -10 0 -50 Z" fill="#9FD8FF" opacity={0.85} stroke="#4A8AC0" strokeWidth={4} /> : null}
          </svg>
          <Vignette k={0.7} />
        </AbsoluteFill>
      );
    }
    case "ponsel_chat":
      return phone(
        <div style={{ position: "absolute", left: 330, width: 420, top: 360, fontFamily: BALOO }}>
          <div style={{ background: "#2A3A5A", color: "#FFF", fontWeight: 800, fontSize: 36, padding: "16px 22px", borderRadius: "24px 24px 0 0" }}>{teks[0] ?? ""}</div>
          {teks.slice(1).map((m, i) => (
            <div key={i} style={{ marginTop: 18, marginLeft: i % 2 ? 80 : 12, marginRight: i % 2 ? 12 : 80, background: i % 2 ? "#BFF0C8" : "#FFFFFF", color: "#1E2440",
              fontWeight: 700, fontSize: 34, lineHeight: 1.15, padding: "14px 18px", borderRadius: 22, opacity: c.lt > 0.25 + i * 0.45 ? 1 : 0 }}>{m}</div>
          ))}
        </div>,
      );
    case "foto":
      return (
        <AbsoluteFill style={{ background: robek ? "#2A1E1A" : "#2A2020" }}>
          {robek ? <AbsoluteFill style={{ filter: "blur(16px)", scale: "1.1" }}><S.C t={c.t} /></AbsoluteFill> : null}
          <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}><rect y={robek ? 1250 : 0} width={W} height={robek ? 670 : H} fill={robek ? "#4A3424" : "#3A2C2A"} opacity={0.85} /></svg>
          <TornPhoto t={c.t} k={robek ? Math.min(1, c.lt / 0.6) : 0} floor={robek} join={robek ? 0 : 1} label={teks[0] ?? "Ayah, 2004"} />
          <Vignette k={0.7} />
        </AbsoluteFill>
      );
    case "kunci":
    case "flashdisk":
    case "kartu_nama":
      return (
        <AbsoluteFill style={{ background: "#1A1410" }}>
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            <circle cx={540} cy={900} r={560} fill="#F2C46A" opacity={0.1} />
            <g transform={`translate(540 960) scale(${pop})`}>
              {id === "kunci" ? (
                <>
                  <ellipse cx={0} cy={120} rx={330} ry={240} fill="#EDC39C" stroke={INK} strokeWidth={10} />
                  <circle cx={-90} cy={20} r={80} fill={GOLD} stroke={INK} strokeWidth={10} />
                  <circle cx={-90} cy={20} r={30} fill="#EDC39C" stroke={INK} strokeWidth={8} />
                  <path d="M-10 20 L240 20 L240 70 M190 20 L190 60 M140 20 L140 70" stroke={INK} strokeWidth={34} fill="none" strokeLinecap="round" />
                  <path d="M-10 20 L240 20 L240 70 M190 20 L190 60 M140 20 L140 70" stroke={GOLD} strokeWidth={20} fill="none" strokeLinecap="round" />
                </>
              ) : id === "flashdisk" ? (
                <>
                  <rect x={-360} y={60} width={720} height={60} fill="#3A2C22" />
                  <rect x={-90} y={-220} width={180} height={300} rx={26} fill="#22262E" stroke={INK} strokeWidth={10} />
                  <rect x={-60} y={-300} width={120} height={90} fill="#B8BCC6" stroke={INK} strokeWidth={8} />
                  <circle cx={0} cy={20} r={14} fill="#FF4A5A" opacity={0.6 + Math.sin(c.t * 7) * 0.4} />
                </>
              ) : (
                <>
                  <rect x={-380} y={-200} width={760} height={420} rx={20} fill="#F7F3E8" stroke={INK} strokeWidth={10} transform="rotate(-4)" />
                  <rect x={-380} y={-200} width={40} height={420} fill={GOLD} transform="rotate(-4)" />
                </>
              )}
            </g>
          </svg>
          {teks.length ? (
            <div style={{ position: "absolute", left: 120, right: 120, top: id === "kartu_nama" ? 820 : 1260, textAlign: "center", fontFamily: BALOO, color: id === "kartu_nama" ? "#1E2440" : "#FFE6A0",
              rotate: id === "kartu_nama" ? "-4deg" : "0deg", scale: String(pop) }}>
              <div style={{ fontWeight: 800, fontSize: Math.min(72, 1300 / Math.max(8, teks[0].length)) }}>{teks[0]}</div>
              {teks[1] ? <div style={{ fontWeight: 700, fontSize: 42, opacity: 0.85 }}>{teks[1]}</div> : null}
            </div>
          ) : null}
          <Vignette k={0.7} />
        </AbsoluteFill>
      );
    case "spion":
      return <>{SHOTS2.mirror(c)}</>;
    case "lampu_mobil":
      return <>{SHOTS2.headlights(c)}</>;
    case "tagihan":
      return <>{SHOTS2.bills_insert(c)}</>;
    case "kue":
      return <>{SHOTS.cake_drop(c)}</>;
    case "tangan_kepal":
      return (
        <AbsoluteFill>
          <AbsoluteFill style={{ filter: "blur(18px)", scale: "1.1" }}><S.C t={c.t} /></AbsoluteFill>
          <Fist t={c.t} />
          <Vignette k={0.75} />
        </AbsoluteFill>
      );
    case "kartu_teks":
    default:
      return (
        <AbsoluteFill style={{ background: "#05040A", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontFamily: BALOO, fontWeight: 800, fontSize: Math.min(124, 1700 / Math.max(8, ...teks.map((l) => l.length))), color: "#FFD34D", textAlign: "center", lineHeight: 1.05,
            WebkitTextStroke: "10px #1E1408", paintOrder: "stroke", scale: String(interpolate(c.lt, [0, 0.12, 0.2], [0.8, 1.05, 1], { extrapolateRight: "clamp" })) }}>
            {teks.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </AbsoluteFill>
      );
  }
};

const GenShot: React.FC<{ c: Ctx }> = ({ c }) => {
  const g = c.shot.g!;
  const S = GSET[g.set] ?? GSET.ballroom;
  const ef = new Set(g.efek);
  const tok = g.tokoh as GTok[];
  const t0 = tok[0];
  const faceOf = (tk?: GTok) => (tk?.ekspresi ?? "netral") as Face;
  const setFx = (
    <>
      {S.tint ? <Tint c={S.tint} /> : null}
      {S.rain || ef.has("hujan") ? <Rain t={c.t} heavy={g.framing === "wide" ? 1 : 0.65} /> : null}
    </>
  );
  let body: React.ReactNode;
  if (ef.has("siluet")) {
    body = (
      <AbsoluteFill style={{ background: "#0A0608" }}>
        <AbsoluteFill style={{ filter: "blur(22px) brightness(0.35)", scale: "1.08" }}><S.C t={c.t} /></AbsoluteFill>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <g transform={`translate(540 ${600 + 850 * 1.7}) scale(${1.7 * (1 + 0.05 * Math.min(1, c.lt / 1.5))})`}>
            <path d="M-112 -880 Q-114 -990 0 -990 Q114 -990 112 -880 Q112 -780 70 -748 Q0 -712 -70 -748 Q-112 -780 -112 -880 Z" fill="#160C10" />
            <path d="M-30 -750 L30 -750 L34 -690 Q150 -680 175 -560 L180 -250 L-180 -250 L-175 -560 Q-150 -680 -34 -690 Z" fill="#160C10" />
            <path d="M-46 -800 Q0 -766 46 -800" stroke="#FF4A5A" strokeWidth={9} fill="none" strokeLinecap="round" />
            {[-1, 1].map((s) => <ellipse key={s} cx={s * 45} cy={-858} rx={14} ry={5} fill="#FF4A5A" opacity={0.85} />)}
          </g>
        </svg>
        <Tint c="rgba(200,30,40,.45)" />
      </AbsoluteFill>
    );
  } else if (g.framing === "insert" && g.insert) {
    body = <GInsert c={c} id={g.insert} teks={g.teks ?? []} robek={g.robek} set={g.set} />;
  } else if (g.framing === "panel") {
    const withRaka = tok.some((x) => x.id === "raka");
    body = withRaka ? (
      <MCU c={{ ...c, shot: { ...c.shot, push: false, close: false, low: false } }} room={g.set} who="raka" face={faceOf(tok.find((x) => x.id === "raka"))} headY={760}
        st={{ wet: wetOf(tok.find((x) => x.id === "raka")!, g.set), still: true, armL: -6, armR: 6 }}>
        {setFx}
        <AbsoluteFill style={{ scale: "0.44", translate: "0 -470px" }}><Panel2D text={g.panel ?? []} mouth={c.mouth("sistem")} t={c.t} pop={1} warn={g.warn} /></AbsoluteFill>
      </MCU>
    ) : (
      <AbsoluteFill>
        <AbsoluteFill style={{ filter: "blur(20px)", scale: "1.08" }}><S.C t={c.t} /></AbsoluteFill>
        {setFx}
        <Panel2D text={g.panel ?? []} mouth={c.mouth("sistem")} t={c.t} pop={c.lt} warn={g.warn} />
      </AbsoluteFill>
    );
  } else if (g.set === "mobil_malam" && (g.framing === "wide" || g.framing === "mcu") && t0) {
    body = (
      <AbsoluteFill>
        <Car t={c.t} />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <g transform="translate(540 1880) scale(1.25)"><Puppet who={t0.id as Who} s={{ t: c.t, face: faceOf(t0), mouth: c.mouth(t0.id), armL: -22, armR: 22, elbowL: 28, elbowR: -28, still: true }} /></g>
          <circle cx={540} cy={1440} r={240} fill="none" stroke="#1A1C24" strokeWidth={46} />
          <circle cx={540} cy={1440} r={240} fill="none" stroke="#2E3240" strokeWidth={30} />
        </svg>
        <Tint c="rgba(40,60,140,.25)" />
        {g.panel ? <AbsoluteFill style={{ scale: "0.5", translate: "0 -360px" }}><Panel2D text={g.panel} mouth={c.mouth("sistem")} t={c.t} pop={c.lt} warn={g.warn} /></AbsoluteFill> : null}
      </AbsoluteFill>
    );
  } else if (g.framing === "wide" || !t0) {
    const n = tok.length;
    const xs = [[540], [380, 700], [280, 540, 800], [220, 430, 650, 860]][Math.max(0, Math.min(4, n) - 1)] ?? [];
    const k = ef.has("push") ? 1 + 0.06 * Math.min(1, c.lt / Math.max(0.5, c.d)) : 1;
    body = (
      <AbsoluteFill style={{ scale: String(k) }}>
        <S.C t={c.t} />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          {tok.slice(0, 4).map((tk, i) => {
            const p = poseOf(tk);
            return (
              <g key={i} transform={`translate(${xs[i]} ${S.floor - (i % 2) * 20}) scale(${0.5 - (i % 2) * 0.03})`}>
                <Puppet who={tamuOf(tk.id, i)} s={{ t: c.t + i, face: faceOf(tk), mouth: c.mouth(tk.id), wet: wetOf(tk, g.set), drip: wetOf(tk, g.set), ...p.st }} prop={p.prop} />
              </g>
            );
          })}
        </svg>
        {setFx}
      </AbsoluteFill>
    );
  } else if (g.framing === "two" && tok.length > 1) {
    body = (
      <AbsoluteFill>
        <AbsoluteFill style={{ filter: "blur(12px)", scale: "1.08" }}><S.C t={c.t} /></AbsoluteFill>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          {tok.slice(0, 2).map((tk, i) => {
            const p = poseOf(tk);
            return (
              <g key={i} transform={`translate(${i ? 770 : 310} ${700 + 850 * 1.0}) scale(1.0)`}>
                <Puppet who={tamuOf(tk.id, i)} s={{ t: c.t + i, face: faceOf(tk), mouth: c.mouth(tk.id), wet: wetOf(tk, g.set), ...p.st, tilt: i ? -2 : 2 }} prop={p.prop} />
              </g>
            );
          })}
        </svg>
        {setFx}
      </AbsoluteFill>
    );
  } else {
    // mcu / cu / low / ots: the speaker (tokoh[0]) big; ots puts tokoh[1] as a dark shoulder in the foreground
    const p = poseOf(t0);
    const sh = { ...c.shot, close: g.framing === "cu", low: g.framing === "low", push: ef.has("push") };
    body = (
      <MCU c={{ ...c, shot: sh }} room={g.set} who={tamuOf(t0.id, 0)} face={faceOf(t0)} x={g.framing === "ots" ? 660 : 540} s={g.framing === "ots" ? 1.3 : 1.45}
        headY={g.turun ? 740 : 560}
        st={{ wet: wetOf(t0, g.set), drip: wetOf(t0, g.set), ...p.st }} prop={p.prop} blur={g.framing === "ots" ? 20 : 16}>
        {g.framing === "ots" && tok[1] ? (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0, filter: "brightness(0.35) blur(4px)" }}>
            <g transform={`translate(150 ${640 + 850 * 1.9}) scale(1.9) rotate(-4)`}>
              <Puppet who={tamuOf(tok[1].id, 1)} s={{ t: c.t, face: "netral", mouth: 0, still: true, wet: wetOf(tok[1], g.set) }} />
            </g>
          </svg>
        ) : null}
        {setFx}
      </MCU>
    );
  }
  const shake = ef.has("goyang") ? `${Math.sin(c.t * 47) * 10 * Math.max(0, 1 - c.lt / 0.5)}px ${Math.cos(c.t * 39) * 8 * Math.max(0, 1 - c.lt / 0.5)}px` : "0 0";
  const sepia = S.sepia || ef.has("sepia");
  return (
    <AbsoluteFill style={{ translate: shake, filter: [sepia ? "sepia(0.8) contrast(1.05) brightness(0.95)" : "", g.blurEnd ? "blur(8px) brightness(0.6)" : ""].join(" ").trim() || undefined }}>
      {body}
      {ef.has("tint_merah") ? <Tint c="rgba(160,30,40,.28)" /> : null}
      {g.framing !== "insert" || g.insert !== "kartu_teks" ? <Vignette k={ef.has("vignette") ? 0.82 : g.framing === "wide" ? 0.6 : 0.58} /> : null}
      {sepia ? <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 50%, rgba(40,20,0,.5) 100%)" }} /> : null}
      {ef.has("ding") || ef.has("ding_merah") ? (
        <>
          <AbsoluteFill style={{ scale: "0.46", translate: "0 -470px" }}><Panel2D text={g.panel ?? [ef.has("ding_merah") ? "PERINGATAN" : "DING"]} mouth={0} t={c.t} pop={c.lt - 0.08} warn={ef.has("ding_merah")} /></AbsoluteFill>
          <AbsoluteFill style={{ background: ef.has("ding_merah") ? "#FFD6DA" : "#FFFFFF", opacity: interpolate(c.lt, [0, 0.08, 0.45], [1, 0.85, 0], { extrapolateRight: "clamp" }) }} />
        </>
      ) : null}
      {ef.has("flash") ? <AbsoluteFill style={{ background: "#FFFFFF", opacity: interpolate(c.lt, [0, 0.08, 0.45], [1, 0.9, 0], { extrapolateRight: "clamp" }) }} /> : null}
      {ef.has("putih") ? <AbsoluteFill style={{ background: "#FFFFFF", opacity: interpolate(c.lt, [0, 0.1, 0.35], [0.4, 1, 1], { extrapolateRight: "clamp" }) }} /> : null}
      {ef.has("silau") ? <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 46%, #FFFFFF 0%, rgba(255,250,230,.9) 30%, rgba(255,250,230,0) 75%)", opacity: Math.min(1, Math.max(0, (c.lt - c.d + 0.8) / 0.6)) }} /> : null}
    </AbsoluteFill>
  );
};
Object.assign(SHOTS, { gen: (c: Ctx) => <GenShot c={c} /> });

// ---------------------------------------------------------------- text
const PILL: Record<string, string> = { raka: "#2F80ED", nadia: "#D7263D", ratih: "#B8862A", sistem: "#2F9FD8", surya: "#5A5A66",
  kevin: "#8A7A5A", manajer: "#3A3B48", asisten_pria: "#5E6470", asisten_wanita: "#2E4A8A", preman: "#2A2A30", dokter: "#3A9A8A",
  polisi: "#8A6A42", pengacara: "#1F3E6E", ayah: "#8A5A2E", laksmi: "#8A1E3A", hadi: "#3E5A4A" };
const NAME: Record<string, string> = { raka: "RAKA", nadia: "NADIA", ratih: "BU RATIH", surya: "PAK SURYA" };
const Subtitle: React.FC<{ s: DramaDracinProps["subs"][number]; names?: Record<string, string> }> = ({ s, names }) => {
  const bubble = s.who === "sistem";
  const words = s.words.map(([w, col], i) => <span key={i} style={{ color: col || (bubble ? "#123A66" : "#FFFFFF") }}>{w}{i < s.words.length - 1 ? " " : ""}</span>);
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: 1060, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: BALOO }}>
      <div style={{ zIndex: 2, marginBottom: -18, padding: "4px 26px", borderRadius: 30, background: PILL[s.who] ?? "#555", color: "#FFFFFF", fontWeight: 800, fontSize: 34,
        border: "4px solid #FFFFFF", letterSpacing: 1 }}>{bubble ? "SISTEM (hanya Raka yang dengar)" : names?.[s.who] ?? NAME[s.who] ?? s.who.toUpperCase()}</div>
      {bubble ? (
        <div style={{ position: "relative", maxWidth: 940, padding: "28px 40px 20px", borderRadius: 40, background: "#DDEEFF", border: "7px solid #3D8BE0",
          fontWeight: 800, fontSize: 66, lineHeight: 1.12, textAlign: "center", boxShadow: "0 0 34px rgba(54,226,255,.55)" }}>
          {words}
          {[[-34, -30, 16], [-62, -58, 10]].map(([x, y, r], i) => (
            <div key={i} style={{ position: "absolute", left: x, top: y, width: r * 2, height: r * 2, borderRadius: 99, background: "#DDEEFF", border: "5px solid #3D8BE0" }} />
          ))}
        </div>
      ) : (
        <div style={{ maxWidth: 960, paddingTop: 24, fontWeight: 800, fontSize: 72, lineHeight: 1.12, textAlign: "center", WebkitTextStroke: "16px #1E140E", paintOrder: "stroke",
          textShadow: "0 8px 0 #1E140E" }}>{words}</div>
      )}
    </div>
  );
};
const TitleCard: React.FC<{ hook: DramaDracinProps["hook"]; t: number }> = ({ hook, t }) => {
  const k = t - hook.start;
  const s = interpolate(k, [0, 0.12, 0.22], [0.6, 1.05, 1], { extrapolateRight: "clamp" });
  const [pre, post] = hook.sub.split(hook.key);
  return (
    <div style={{ position: "absolute", left: 80, right: 80, top: 110, scale: String(s), fontFamily: BALOO, textAlign: "center" }}>
      <div style={{ position: "relative", background: "#1E2440", borderRadius: 34, border: "5px solid #FFD34D", padding: "52px 20px 28px", boxShadow: "0 14px 30px rgba(0,0,0,.5)" }}>
        <div style={{ position: "absolute", left: "50%", top: -30, transform: "translateX(-50%)", background: "#FFD34D", color: "#1E2440", fontWeight: 800, fontSize: 40, padding: "4px 30px",
          borderRadius: 30, border: "4px solid #1E2440" }}>{hook.part}</div>
        {hook.title.map((l, i) => <div key={i} style={{ color: "#FFD34D", fontWeight: 800, fontSize: 84, lineHeight: 1.0, whiteSpace: "nowrap" }}>{l}</div>)}
        <div style={{ display: "inline-block", marginTop: 20, background: "#D7263D", color: "#FFFFFF", fontWeight: 700, fontSize: 44, whiteSpace: "nowrap", lineHeight: 1.15, padding: "12px 28px", borderRadius: 18 }}>
          {pre}<span style={{ color: "#FFD34D", fontWeight: 800 }}>{hook.key}</span>{post}
        </div>
      </div>
    </div>
  );
};
const EndCard: React.FC<{ e: DramaDracinProps["ending"]; t: number }> = ({ e, t }) => {
  const k = t - e.start;
  const pop = (d: number) => String(interpolate(k - d, [0, 0.12, 0.22], [0, 1.08, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const [pre, post] = e.button.split("LANJUT");
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily: BALOO, textAlign: "center", background: "rgba(10,8,20,.45)" }}>
      <div style={{ scale: pop(0), background: "#FFD34D", color: "#1E2440", fontWeight: 800, fontSize: 46, padding: "4px 34px", borderRadius: 30 }}>{e.part}</div>
      <div style={{ scale: pop(0.15), marginTop: 18, color: "#FFD34D", fontWeight: 800, fontSize: 128, lineHeight: 1, WebkitTextStroke: "16px #1E2440", paintOrder: "stroke", textShadow: "0 10px 0 #1E2440" }}>{e.big}</div>
      <div style={{ scale: pop(0.5), marginTop: 26, color: "#FFFFFF", fontWeight: 700, fontSize: 58, WebkitTextStroke: "10px #1E2440", paintOrder: "stroke" }}>{e.teaser}</div>
      <div style={{ scale: pop(0.9), marginTop: 60, display: "flex", alignItems: "center", gap: 22, background: "#FFD34D", color: "#1E2440", fontWeight: 800, fontSize: 54,
        padding: "20px 44px", borderRadius: 60, border: "6px solid #1E2440", boxShadow: "0 10px 0 #1E2440" }}>
        <svg width={64} height={58} viewBox="0 0 64 58"><path d="M6 6 H58 Q62 6 62 10 V38 Q62 42 58 42 H26 L12 54 V42 H6 Q2 42 2 38 V10 Q2 6 6 6 Z" fill="#1E2440" />
          {[18, 32, 46].map((x) => <circle key={x} cx={x} cy={24} r={4.5} fill="#FFD34D" />)}</svg>
        <span>{pre}<span style={{ color: "#D7263D" }}>LANJUT</span>{post}</span>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- composition
export const DramaDracin: React.FC<DramaDracinProps> = ({ audio, shots, lines, subs, amp, hook, ending, handle, dings, names }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const shot = shots.find((s) => t >= s.start && t < s.end) ?? shots[shots.length - 1];
  const a = amp[Math.min(amp.length - 1, frame)] ?? 0;
  const mouth = (who: string) => (lines.some((l) => l.who === who && t >= l.start && t <= l.end) ? Math.min(1, a * 1.2) : 0);
  const c: Ctx = { t, lt: t - shot.start, d: shot.end - shot.start, mouth, shot };
  const sub = subs.find((s) => t >= s.start && t < s.end);
  const inHook = t < hook.end;
  const inEnd = t >= ending.start;
  const flash = dings.reduce((m, d) => Math.max(m, t >= d && t < d + 0.35 ? 1 - (t - d) / 0.35 : 0), 0);
  return (
    <AbsoluteFill style={{ background: "#0E0A12" }}>
      {SHOTS[shot.id]?.(c) ?? null}
      {flash > 0 && shot.id !== "ding_flash" ? <AbsoluteFill style={{ background: "#E6FBFF", opacity: flash * 0.75 }} /> : null}
      {sub && !inEnd ? <Subtitle s={sub} names={names} /> : null}
      {inHook && !["hk_caption", "hk_flash", "hk2_caption", "hk2_flash"].includes(shot.id) && !shot.g?.nocard ? <TitleCard hook={hook} t={t} /> : null}
      {inEnd ? <EndCard e={ending} t={t} /> : null}
      {!inHook && !inEnd && shot.id !== "hk_caption" && shot.id !== "hk2_caption" && !shot.g?.nocard ? (
        <div style={{ position: "absolute", top: 70, right: 50, fontFamily: BALOO, fontWeight: 700, fontSize: 32, color: "rgba(255,255,255,.75)", textShadow: "0 2px 6px rgba(0,0,0,.6)" }}>{handle}</div>
      ) : null}
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};
