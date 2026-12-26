import { loadFont as loadBaloo } from "@remotion/google-fonts/Baloo2";
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";

// Drama 2D flat "suara hati" (tools/drama_flat2d.py): vector puppets in SVG, blurred flat rooms, full-sentence subtitles
// with coloured key words, the System's lines in a light-blue "only Bayu hears it" bubble, a title card at second 0 and a
// "BERSAMBUNG..." card at the end. Same story and cached voice as "Ding! Sistem Menantu Super".

const { fontFamily: BALOO } = loadBaloo("normal", { weights: ["600", "700", "800"], subsets: ["latin"] });

const W = 1080;
const H = 1920;
const INK = "#3A2418";

export const dramaFlat2DSchema = z.object({
  audio: z.string().nullable(),
  total: z.number(),
  handle: z.string(),
  amp: z.array(z.number()),
  shots: z.array(z.object({
    id: z.string(), start: z.number(), end: z.number(), face: z.string().optional(), fx: z.string().optional(), text: z.array(z.string()).optional(),
    onoma: z.string().optional(), desc: z.string().optional(), close: z.boolean().optional(),
  })),
  lines: z.array(z.object({ who: z.string(), start: z.number(), end: z.number() })),
  subs: z.array(z.object({ who: z.string(), start: z.number(), end: z.number(), words: z.array(z.tuple([z.string(), z.string()])) })),
  hook: z.object({ start: z.number(), end: z.number(), part: z.string(), title: z.array(z.string()), sub: z.string(), key: z.string() }),
  ending: z.object({ start: z.number(), part: z.string(), big: z.string(), teaser: z.string(), button: z.string() }),
});
export type DramaFlat2DProps = z.infer<typeof dramaFlat2DSchema>;
type Shot = DramaFlat2DProps["shots"][number];

// ---------------------------------------------------------------- puppets
type Who = "bayu" | "mertua" | "hendra" | "pelayan";
type Face = "netral" | "senang" | "kaget" | "sinis" | "nangis" | "panik" | "grin" | "pusing";
type PuppetState = { t: number; face: Face; mouth: number; armL?: number; armR?: number; elbowL?: number; elbowR?: number; tilt?: number; still?: boolean };
const LOOK: Record<Who, { skin: string; hair: string; top: string; shade: string; low: string; seed: number }> = {
  bayu: { skin: "#F2C9A0", hair: "#22181A", top: "#8FB0D2", shade: "#7393B8", low: "#5A4636", seed: 0.4 },
  mertua: { skin: "#F4CFAE", hair: "#1E1418", top: "#5B2A86", shade: "#47206C", low: "#5B2A86", seed: 1.6 },
  hendra: { skin: "#F6D2B0", hair: "#22181A", top: "#FF8A1E", shade: "#E5730E", low: "#FF8A1E", seed: 2.5 },
  pelayan: { skin: "#EEC9A6", hair: "#22181A", top: "#8C919E", shade: "#767B88", low: "#8C919E", seed: 3.1 },
};
const GOLD = "#E8B838";

// limb = outlined thick stroke (dark under-stroke + colour stroke) with round joins: no broken joints
const Limb: React.FC<{ d: string; w: number; c: string }> = ({ d, w, c }) => (
  <>
    <path d={d} stroke={INK} strokeWidth={w + 12} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);
const arm = (a: number, e: number) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const ex = Math.sin(r(a)) * 120;
  const ey = Math.cos(r(a)) * 120;
  const hx = ex + Math.sin(r(a + e)) * 115;
  const hy = ey + Math.cos(r(a + e)) * 115;
  return { d: `M0 0 L${ex.toFixed(1)} ${ey.toFixed(1)} L${hx.toFixed(1)} ${hy.toFixed(1)}`, hx, hy, ang: a + e };
};

const Eye: React.FC<{ x: number; face: Face; blink: boolean; skin: string }> = ({ x, face, blink, skin }) => {
  if (blink || face === "pusing")
    return face === "pusing" ? (
      <g transform={`translate(${x} -855)`}>
        <path d="M-18 -10 L18 10 M-18 10 L18 -10" stroke={INK} strokeWidth={7} strokeLinecap="round" />
      </g>
    ) : (
      <path d={`M${x - 24} -852 Q${x} -842 ${x + 24} -852`} stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round" />
    );
  const big = face === "kaget" || face === "panik";
  const rx = big ? 30 : 25;
  const ry = big ? 36 : 29;
  const ir = big ? 11 : 17;
  return (
    <g>
      <ellipse cx={x} cy={-855} rx={rx} ry={ry} fill="#FFFFFF" stroke={INK} strokeWidth={5} />
      <circle cx={x + (face === "sinis" ? 6 : 0)} cy={-852} r={ir} fill="#7A4521" />
      <circle cx={x + (face === "sinis" ? 6 : 0)} cy={-852} r={ir * 0.5} fill="#2A160C" />
      <circle cx={x + 6} cy={-861} r={big ? 4 : 6} fill="#FFFFFF" />
      {face === "nangis" ? <circle cx={x - 7} cy={-846} r={3.5} fill="#FFFFFF" /> : null}
      {face === "sinis" ? (
        <>
          <path d={`M${x - rx - 3} -856 L${x + rx + 3} -856 L${x + rx + 3} -${855 + ry + 4} L${x - rx - 3} -${855 + ry + 4} Z`} fill={skin} />
          <path d={`M${x - rx} -856 L${x + rx} -856`} stroke={INK} strokeWidth={6} strokeLinecap="round" />
        </>
      ) : null}
    </g>
  );
};

const Face2D: React.FC<{ who: Who; face: Face; mouth: number; t: number }> = ({ who, face, mouth, t }) => {
  const L = LOOK[who];
  const blink = ((t + L.seed * 1.7) % 3.1) < 0.1;
  const browY = face === "kaget" || face === "panik" ? -918 : face === "sinis" ? -895 : -905;
  const browA = face === "nangis" || face === "panik" ? 14 : face === "sinis" ? -6 : face === "senang" || face === "grin" ? -4 : face === "kaget" ? -10 : 4;
  const open = Math.max(0, Math.min(1, mouth));
  return (
    <g>
      {[-1, 1].map((s) => (
        <ellipse key={`b${s}`} cx={s * 70} cy={-808} rx={20} ry={11} fill="#F08C8C" opacity={face === "nangis" ? 0.7 : 0.45} />
      ))}
      <Eye x={-45} face={face} blink={blink} skin={L.skin} />
      <Eye x={45} face={face} blink={blink} skin={L.skin} />
      {[-1, 1].map((s) => (
        <rect key={s} x={s * 45 - 27} y={browY - 6} width={54} height={13} rx={6} fill={L.hair}
          transform={`rotate(${s * browA} ${s * 45} ${browY}) ${face === "sinis" && s > 0 ? "translate(0 -10)" : ""}`} />
      ))}
      <path d="M-4 -838 Q6 -820 -6 -814" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
      {/* mouth */}
      {open > 0.06 ? (
        <g>
          <ellipse cx={0} cy={-784} rx={21} ry={5 + open * 20} fill="#7A2230" stroke={INK} strokeWidth={5} />
          <ellipse cx={0} cy={-784 + (5 + open * 20) * 0.45} rx={11} ry={(5 + open * 20) * 0.35} fill="#E06A78" />
        </g>
      ) : face === "grin" ? (
        <g>
          <path d="M-46 -800 Q0 -752 46 -800 Z" fill="#FFFFFF" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
          {[-24, -8, 8, 24].map((x) => <path key={x} d={`M${x} -800 L${x} -${790 - Math.abs(x) * 0.25}`} stroke="#C9C9C9" strokeWidth={3} />)}
        </g>
      ) : face === "senang" ? (
        <path d="M-30 -794 Q0 -766 30 -794 Z" fill="#7A2230" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      ) : face === "kaget" || face === "panik" ? (
        <ellipse cx={0} cy={-786} rx={12} ry={15} fill="#7A2230" stroke={INK} strokeWidth={5} />
      ) : face === "nangis" ? (
        <path d="M-20 -780 Q-10 -792 0 -782 Q10 -792 20 -780" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
      ) : face === "sinis" ? (
        <path d="M-20 -786 L22 -790" stroke="#B04452" strokeWidth={8} strokeLinecap="round" />
      ) : (
        <path d="M-18 -788 Q0 -780 18 -788" stroke="#B04452" strokeWidth={8} fill="none" strokeLinecap="round" />
      )}
      {face === "nangis"
        ? [-1, 1].map((s) => (
          <path key={`t${s}`} d={`M${s * 45} -826 q${s * 4} ${40 + Math.sin(t * 6) * 6} ${s * 2} ${86}`} stroke="#5BC8FF" strokeWidth={13} fill="none" strokeLinecap="round" opacity={0.9} />
        ))
        : null}
    </g>
  );
};

const HairBack: React.FC<{ who: Who }> = ({ who }) => {
  const c = LOOK[who].hair;
  if (who === "bayu")
    return <path d="M-128 -840 L-140 -905 L-118 -925 L-132 -975 L-90 -965 L-82 -1012 L-40 -985 L-10 -1030 L18 -990 L58 -1022 L72 -975 L118 -985 L108 -940 L142 -918 L126 -860 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />;
  if (who === "mertua")
    return (
      <>
        <ellipse cx={0} cy={-1055} rx={66} ry={105} fill={c} stroke={INK} strokeWidth={6} />
        <ellipse cx={0} cy={-905} rx={124} ry={92} fill={c} stroke={INK} strokeWidth={6} />
      </>
    );
  return <ellipse cx={0} cy={-900} rx={122} ry={86} fill={c} stroke={INK} strokeWidth={6} />;
};
const HairFront: React.FC<{ who: Who; t: number }> = ({ who, t }) => {
  const c = LOOK[who].hair;
  if (who === "bayu")
    return (
      <>
        <path d="M-112 -900 L-86 -940 L-62 -905 L-36 -948 L-8 -906 L22 -950 L44 -906 L74 -944 L92 -902 L114 -920 L112 -880 L-112 -880 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <rect x={-120} y={-918} width={240} height={30} rx={10} fill="#3E7BD6" stroke={INK} strokeWidth={5} />
        <path d={`M116 -905 q30 ${12 + Math.sin(t * 5) * 6} 50 30 M116 -900 q26 ${30 + Math.sin(t * 5 + 1) * 6} 30 50`} stroke="#3E7BD6" strokeWidth={14} fill="none" strokeLinecap="round" />
        <circle cx={0} cy={-1012} r={20} fill={c} stroke={INK} strokeWidth={5} />
        <path d="M-6 -1028 L4 -1062 L12 -1026 Z" fill={c} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
      </>
    );
  if (who === "mertua")
    return (
      <>
        <path d="M-118 -880 Q-110 -980 0 -990 Q110 -980 118 -880 Q60 -940 0 -925 Q-60 -940 -118 -880 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        {[-1, 1].map((s) => (
          <g key={s}>
            <path d={`M${-s * 70} -1000 L${s * 95} -1110`} stroke={GOLD} strokeWidth={10} strokeLinecap="round" />
            <circle cx={s * 98} cy={-1114} r={14} fill={GOLD} stroke={INK} strokeWidth={4} />
            <circle cx={s * 98} cy={-1114} r={6} fill="#C0283A" />
          </g>
        ))}
        <circle cx={58} cy={-962} r={16} fill="#E85A8A" stroke={INK} strokeWidth={4} />
      </>
    );
  if (who === "hendra")
    return (
      <>
        <path d="M-116 -880 Q-108 -960 0 -968 Q108 -960 116 -880 Q40 -930 -116 -880 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
        <rect x={-82} y={-1135} width={164} height={175} rx={26} fill="#3FA37A" stroke={INK} strokeWidth={6} />
        <rect x={-74} y={-1110} width={28} height={140} rx={12} fill="#5BC497" opacity={0.6} />
        <rect x={-92} y={-985} width={184} height={30} rx={10} fill={GOLD} stroke={INK} strokeWidth={5} />
        <circle cx={0} cy={-1040} r={20} fill="#9FF0C8" stroke={INK} strokeWidth={5} />
        <circle cx={0} cy={-1150} r={13} fill={GOLD} stroke={INK} strokeWidth={4} />
      </>
    );
  return (
    <>
      <path d="M-116 -880 Q-108 -960 0 -966 Q108 -960 116 -880 Q40 -925 -116 -880 Z" fill={c} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      <path d="M-100 -950 Q0 -1010 100 -950 L92 -925 L-92 -925 Z" fill="#2A2A32" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    </>
  );
};

const Broom: React.FC<{ fresh?: boolean }> = ({ fresh }) => (
  <g>
    <path d="M0 -330 L0 150" stroke={INK} strokeWidth={20} strokeLinecap="round" />
    <path d="M0 -330 L0 150" stroke="#A8743E" strokeWidth={10} strokeLinecap="round" />
    <path d="M-12 140 L12 140 L62 300 L-62 300 Z" fill={fresh ? "#F2D372" : "#D2AA58"} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    {[-36, -12, 12, 36].map((x) => <path key={x} d={`M${x * 0.3} 160 L${x} 296`} stroke="#A88438" strokeWidth={3} />)}
    <rect x={-18} y={150} width={36} height={16} rx={5} fill="#7A3B22" stroke={INK} strokeWidth={4} />
    {fresh ? (
      <g transform="translate(0 132)">
        <path d="M0 0 C-40 -36 -64 6 -2 6 M0 0 C40 -36 64 6 2 6" stroke="#E83A6A" strokeWidth={13} fill="none" strokeLinecap="round" />
        <path d="M-2 4 L-22 46 M2 4 L22 46" stroke="#E83A6A" strokeWidth={11} strokeLinecap="round" />
      </g>
    ) : null}
  </g>
);
const Fan: React.FC<{ open?: number }> = ({ open = 1 }) => (
  <g transform={`scale(${open} 1)`}>
    <path d="M0 0 L-95 -110 A145 145 0 0 1 95 -110 Z" fill="#F4E6C8" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    {[-60, -30, 0, 30, 60].map((a) => (
      <path key={a} d={`M0 0 L${Math.sin((a * Math.PI) / 180) * 140} ${-Math.cos((a * Math.PI) / 180) * 140}`} stroke="#7B4AA8" strokeWidth={4} />
    ))}
    <path d="M-60 -125 A145 145 0 0 1 60 -125" stroke="#B98CFF" strokeWidth={14} fill="none" opacity={0.6} />
  </g>
);

const Puppet: React.FC<{ who: Who; s: PuppetState; prop?: "broom" | "broomNew" | "fan" | "fanSlam" | "bowl"; fanK?: number }> = ({ who, s, prop, fanK = 0 }) => {
  const L = LOOK[who];
  const t = s.t;
  const br = s.still ? 0 : Math.sin(t * 2.2 + L.seed) * 0.012;
  const talk = s.mouth > 0.06 ? Math.sin(t * 6 + L.seed) * 6 : 0;
  const aL = arm(s.armL ?? -12, s.elbowL ?? 10);
  const aR = arm((s.armR ?? 12) + talk, s.elbowR ?? -10);
  const robe = who !== "bayu";
  const tilt = (s.tilt ?? 0) + (s.still ? 0 : Math.sin(t * 1.3 + L.seed) * 1.6);
  return (
    <g>
      <ellipse cx={0} cy={6} rx={170} ry={22} fill="#000" opacity={0.14} />
      {/* legs / robe */}
      {robe ? (
        <>
          <path d="M-60 -24 L-60 6 L-12 6 L-12 -24 Z M12 -24 L12 6 L60 6 L60 -24 Z" fill="#2A1E1A" stroke={INK} strokeWidth={5} />
        </>
      ) : (
        <>
          <Limb d="M-40 -440 L-46 -20" w={50} c={L.low} />
          <Limb d="M40 -440 L46 -20" w={50} c={L.low} />
          {[-1, 1].map((k) => <ellipse key={k} cx={k * 52} cy={-10} rx={40} ry={18} fill="#2A1E1A" stroke={INK} strokeWidth={5} />)}
        </>
      )}
      <g transform={`translate(0 ${-br * 500}) scale(1 ${1 + br})`}>
        {/* torso */}
        {robe ? (
          <>
            <path d="M-100 -690 Q-110 -700 -92 -712 L92 -712 Q110 -700 100 -690 L152 -40 Q0 -12 -152 -40 Z" fill={L.top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
            <path d="M30 -712 L92 -712 Q110 -700 100 -690 L152 -40 Q100 -30 60 -26 Z" fill={L.shade} opacity={0.75} />
            <path d="M-128 -330 Q0 -312 128 -330 L132 -290 Q0 -272 -132 -290 Z" fill={who === "pelayan" ? "#4A4E58" : GOLD} stroke={INK} strokeWidth={5} />
          </>
        ) : (
          <>
            <path d="M-102 -690 Q-110 -704 -90 -712 L90 -712 Q110 -704 102 -690 L92 -430 Q0 -418 -92 -430 Z" fill={L.top} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
            <path d="M28 -712 L90 -712 Q110 -704 102 -690 L92 -430 Q70 -426 48 -424 Z" fill={L.shade} opacity={0.7} />
            <path d="M-96 -470 Q0 -456 96 -470 L94 -440 Q0 -428 -94 -440 Z" fill="#6A5440" stroke={INK} strokeWidth={5} />
            {[[-52, -620, 0.1], [40, -540, -0.12]].map(([x, y, r], i) => (
              <g key={i} transform={`translate(${x} ${y}) rotate(${(r as number) * 57})`}>
                <rect x={-24} y={-20} width={48} height={40} rx={6} fill={i ? "#5F7FA6" : "#B7CCE4"} stroke={INK} strokeWidth={4} />
                <rect x={-17} y={-13} width={34} height={26} rx={3} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="5 4" />
              </g>
            ))}
          </>
        )}
        {/* collar */}
        <path d="M-40 -712 L0 -640 L40 -712" stroke={who === "mertua" || who === "hendra" ? GOLD : "#F4EDE2"} strokeWidth={who === "mertua" || who === "hendra" ? 18 : 12} fill="none" strokeLinejoin="round" />
        {who === "mertua"
          ? [[-60, -560], [55, -470], [-40, -300], [70, -200], [-90, -150], [20, -110]].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={Math.sin((a * Math.PI) / 180) * 9} cy={-Math.cos((a * Math.PI) / 180) * 9} r={6} fill={GOLD} />)}
              <circle r={4} fill="#C0283A" />
            </g>
          ))
          : null}
        {who === "hendra"
          ? [[-48, -560], [48, -560], [0, -470], [-70, -180], [70, -180]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={16} fill={GOLD} stroke={INK} strokeWidth={4} />
          ))
          : null}
        {/* arms */}
        <g transform="translate(-98 -690)">
          <Limb d={aL.d} w={40} c={L.top} />
          <circle cx={aL.hx} cy={aL.hy} r={24} fill={L.skin} stroke={INK} strokeWidth={5} />
        </g>
        <g transform="translate(98 -690)">
          <Limb d={aR.d} w={40} c={L.top} />
          <circle cx={aR.hx} cy={aR.hy} r={24} fill={L.skin} stroke={INK} strokeWidth={5} />
          {prop === "broom" || prop === "broomNew" ? (
            <g transform={`translate(${aR.hx} ${aR.hy}) rotate(${-aR.ang * 0.4 + 8})`}><Broom fresh={prop === "broomNew"} /></g>
          ) : null}
          {prop === "fan" || prop === "fanSlam" ? (
            <g transform={`translate(${aR.hx} ${aR.hy}) rotate(${-aR.ang + 180 + fanK})`}><Fan /></g>
          ) : null}
        </g>
        {/* neck + head */}
        <rect x={-22} y={-742} width={44} height={42} fill={L.skin} stroke={INK} strokeWidth={5} />
        <g transform={`rotate(${tilt} 0 -740)`}>
          <HairBack who={who} />
          {[-1, 1].map((k) => <ellipse key={k} cx={k * 112} cy={-842} rx={16} ry={24} fill={L.skin} stroke={INK} strokeWidth={5} />)}
          <path d="M-112 -880 Q-114 -990 0 -990 Q114 -990 112 -880 Q112 -780 70 -748 Q0 -712 -70 -748 Q-112 -780 -112 -880 Z" fill={L.skin} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
          <Face2D who={who} face={s.face} mouth={s.mouth} t={t} />
          <HairFront who={who} t={t} />
        </g>
      </g>
    </g>
  );
};

// ---------------------------------------------------------------- flat rooms (1080x1920 SVG)
const Hall: React.FC = () => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#E9D9B6" />
    <rect y={1150} width={W} height={770} fill="#C8A46A" />
    {Array.from({ length: 12 }).map((_, i) => <path key={i} d={`M0 ${1180 + i * 64} L${W} ${1180 + i * 64}`} stroke="#B48E56" strokeWidth={5} />)}
    <rect y={1120} width={W} height={40} fill="#2A1A14" />
    <rect y={180} width={W} height={50} fill="#2A1A14" />
    {[60, 980].map((x) => <rect key={x} x={x - 40} y={200} width={80} height={940} fill="#C8A46A" stroke={INK} strokeWidth={6} />)}
    {/* moon gate with garden light */}
    <circle cx={700} cy={760} r={300} fill="#FFF3D2" stroke="#2A1A14" strokeWidth={34} />
    <path d="M440 900 Q700 820 960 900 L960 1060 L440 1060 Z" fill="#9FC48A" />
    <circle cx={620} cy={830} r={70} fill="#7FB070" />
    {/* red banners */}
    {[220, 360].map((x) => (
      <g key={x}>
        <rect x={x - 55} y={300} width={110} height={360} rx={8} fill="#8E2F2A" stroke={INK} strokeWidth={6} />
        <circle cx={x} cy={420} r={36} fill={GOLD} stroke={INK} strokeWidth={5} />
        <rect x={x - 70} y={286} width={140} height={18} rx={8} fill="#2A1A14" />
      </g>
    ))}
    {/* table with tea set */}
    <rect x={120} y={1000} width={420} height={40} rx={10} fill="#2A1A14" />
    <rect x={130} y={1040} width={400} height={130} fill="#8E2F2A" stroke={INK} strokeWidth={6} />
    <ellipse cx={420} cy={980} rx={46} ry={34} fill="#F4F0E6" stroke={INK} strokeWidth={5} />
    {[250, 310].map((x) => <rect key={x} x={x} y={968} width={34} height={32} rx={8} fill="#F4F0E6" stroke={INK} strokeWidth={4} />)}
  </svg>
);
const Kitchen: React.FC = () => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#2E3352" />
    <rect y={1180} width={W} height={740} fill="#3A4066" />
    {Array.from({ length: 10 }).map((_, i) => <path key={i} d={`M0 ${1210 + i * 72} L${W} ${1210 + i * 72}`} stroke="#2E3352" strokeWidth={5} />)}
    {Array.from({ length: 7 }).map((_, i) => <path key={`w${i}`} d={`M${i * 170} 0 L${i * 170} 1180`} stroke="#353B5E" strokeWidth={4} />)}
    {/* stove with fire */}
    <rect x={40} y={860} width={380} height={330} rx={30} fill="#5B6390" stroke={INK} strokeWidth={6} />
    <path d="M150 1060 Q230 960 310 1060 Z" fill="#F0A64A" stroke={INK} strokeWidth={5} />
    <path d="M190 1060 Q230 1000 270 1060 Z" fill="#FFE08A" />
    <ellipse cx={230} cy={850} rx={120} ry={60} fill="#22263E" stroke={INK} strokeWidth={6} />
    {/* window with moon */}
    <rect x={620} y={300} width={320} height={300} rx={16} fill="#1C2038" stroke={INK} strokeWidth={8} />
    <circle cx={850} cy={390} r={50} fill="#F5F0C8" />
    <path d="M780 300 L780 600 M620 450 L940 450" stroke={INK} strokeWidth={8} />
    {/* shelf */}
    <rect x={560} y={760} width={440} height={20} fill="#4A3A40" />
    {[600, 690, 780, 880].map((x, i) => <rect key={x} x={x} y={680} width={60} height={80} rx={14} fill={["#8E6A5A", "#C8B898", "#6A5A80", "#8E6A5A"][i]} stroke={INK} strokeWidth={5} />)}
    {/* low table */}
    <rect x={260} y={1240} width={560} height={36} rx={10} fill="#5A4636" stroke={INK} strokeWidth={6} />
  </svg>
);
const Court: React.FC = () => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <defs>
      <linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#F7B98E" />
        <stop offset="1" stopColor="#FBE2C6" />
      </linearGradient>
    </defs>
    <rect width={W} height={H} fill="url(#dawn)" />
    <circle cx={780} cy={520} r={110} fill="#FFF0C0" opacity={0.95} />
    <path d="M-40 700 L540 470 L1120 700 Z" fill="#2E2A3A" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
    <rect x={40} y={700} width={1000} height={420} fill="#D9886A" stroke={INK} strokeWidth={6} />
    {[130, 330, 540, 750, 950].map((x) => <rect key={x} x={x - 22} y={700} width={44} height={420} fill="#A8452E" stroke={INK} strokeWidth={5} />)}
    <rect x={430} y={860} width={220} height={260} rx={10} fill="#5A2A22" stroke={INK} strokeWidth={6} />
    <rect y={1110} width={W} height={810} fill="#8A96B8" />
    {Array.from({ length: 9 }).map((_, i) => <path key={i} d={`M0 ${1150 + i * 90} L${W} ${1150 + i * 90}`} stroke="#6E7FA8" strokeWidth={5} />)}
    {Array.from({ length: 9 }).map((_, i) => <path key={`v${i}`} d={`M${i * 140 - 40} 1110 L${i * 160 - 180} 1920`} stroke="#6E7FA8" strokeWidth={5} />)}
  </svg>
);
const ROOM: Record<string, React.FC> = { hall: Hall, kitchen: Kitchen, court: Court };

// ---------------------------------------------------------------- comic fx
const ShockBg: React.FC<{ t: number }> = ({ t }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
    <rect width={W} height={H} fill="#F7F9FF" />
    {Array.from({ length: 48 }).map((_, i) => {
      const a = (i / 48) * Math.PI * 2 + Math.sin(t * 20 + i) * 0.01;
      const r0 = 360 + ((i * 53) % 90);
      return (
        <path key={i} d={`M${540 + Math.cos(a) * r0} ${760 + Math.sin(a) * r0} L${540 + Math.cos(a) * 1400} ${760 + Math.sin(a) * 1400}`}
          stroke="#9AA6C8" strokeWidth={8 + (i % 3) * 6} strokeLinecap="round" opacity={0.65} />
      );
    })}
  </svg>
);
const Sweat: React.FC<{ x: number; y: number; s?: number }> = ({ x, y, s = 1 }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M0 -50 C26 -10 34 10 34 24 C34 44 18 56 0 56 C-18 56 -34 44 -34 24 C-34 10 -26 -10 0 -50 Z" fill="#7CC8FF" stroke="#2F6EA8" strokeWidth={6} />
);
const Dizzy: React.FC<{ t: number; x: number; y: number }> = ({ t, x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <ellipse rx={130} ry={34} fill="none" stroke="#6A5AA8" strokeWidth={5} strokeDasharray="14 12" />
    {[0, 1, 2].map((i) => {
      const a = t * 4 + (i * Math.PI * 2) / 3;
      return <path key={i} transform={`translate(${Math.cos(a) * 130} ${Math.sin(a) * 34})`} d="M0 -22 L6 -6 L22 -6 L9 4 L14 20 L0 10 L-14 20 L-9 4 L-22 -6 L-6 -6 Z" fill="#FFD34D" stroke="#C0283A" strokeWidth={3} />;
    })}
  </g>
);
const Onoma: React.FC<{ text: string; k: number; x: number; y: number; r?: number }> = ({ text, k, x, y, r = -8 }) => {
  if (k < 0) return null;
  const s = interpolate(k, [0, 0.07, 0.16], [0.2, 1.25, 1], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: x - 400, width: 800, top: y - 110, textAlign: "center", fontFamily: BALOO, fontWeight: 800, fontSize: 190, lineHeight: 1,
      color: "#FFE135", WebkitTextStroke: "22px #D7263D", paintOrder: "stroke", textShadow: "0 12px 0 #7A1020", rotate: `${r}deg`, scale: String(s) }}>{text}</div>
  );
};
const Sparkle: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M0 -40 L9 -9 L40 0 L9 9 L0 40 L-9 9 L-40 0 L-9 -9 Z" fill="#FFFFFF" stroke="#FFD34D" strokeWidth={4} />
);

// the System panel (flat glowing cyan)
const Panel2D: React.FC<{ text: string[]; mouth: number; t: number; pop: number }> = ({ text, mouth, t, pop }) => {
  const s = pop < 0 ? 0 : interpolate(pop, [0, 0.1, 0.2], [0.2, 1.12, 1], { extrapolateRight: "clamp" });
  const blink = (t % 2.7) < 0.1;
  return (
    <div style={{ position: "absolute", left: 140, width: 800, top: 300, height: 520, scale: String(s), transform: `translateY(${Math.sin(t * 2.4) * 8}px)` }}>
      <div style={{ position: "absolute", inset: -60, borderRadius: 120, background: "radial-gradient(closest-side, rgba(80,230,255,.55), rgba(80,230,255,0))" }} />
      <div style={{ position: "absolute", inset: 0, borderRadius: 44, background: "rgba(14,70,110,.88)", border: "10px solid #BFF8FF", boxShadow: "0 0 50px #36E2FF, inset 0 0 40px rgba(54,226,255,.5)" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 60, display: "flex", justifyContent: "center", gap: 150 }}>
        {[0, 1].map((i) => <div key={i} style={{ width: 62, height: blink ? 14 : 62, marginTop: blink ? 24 : 0, borderRadius: 40, background: "#CFFBFF", boxShadow: "0 0 24px #36E2FF" }} />)}
      </div>
      <div style={{ position: "absolute", left: 330, width: 140, top: 160 - mouth * 14, height: 16 + mouth * 30, borderRadius: 10, background: "#CFFBFF", boxShadow: "0 0 18px #36E2FF" }} />
      <div style={{ position: "absolute", left: 30, right: 30, top: 230, bottom: 30, display: "flex", flexDirection: "column", justifyContent: "center", textAlign: "center",
        fontFamily: BALOO, fontWeight: 800, color: "#FFFFFF", textShadow: "0 0 22px #36E2FF", lineHeight: 1.05,
        fontSize: Math.min(text.length > 2 ? 70 : text.length > 1 ? 84 : 110, 1250 / Math.max(1, ...text.map((l) => l.length))) }}>
        {text.map((l, i) => <div key={i} style={{ whiteSpace: "nowrap" }}>{l}</div>)}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- inserts
const ChestInsert: React.FC<{ t: number; open: number; xray?: boolean }> = ({ t, open, xray }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
    <g transform="translate(540 1050)">
      <ellipse cx={0} cy={250} rx={380} ry={40} fill="#000" opacity={0.15} />
      <rect x={-330} y={-60} width={660} height={310} rx={26} fill="#E8B838" stroke={INK} strokeWidth={8} />
      {[-180, 180].map((x) => <rect key={x} x={x - 26} y={-60} width={52} height={310} fill="#9A6A1A" stroke={INK} strokeWidth={6} />)}
      {xray || open > 0 ? (
        <>
          <rect x={-300} y={-40} width={600} height={150} rx={16} fill={xray ? "rgba(60,220,255,.45)" : "#5A3A12"} stroke={xray ? "#BFF8FF" : INK} strokeWidth={6} />
          {[-200, -70, 60, 190].map((x, i) => (
            <g key={i} transform={`translate(${x + (open > 0 ? Math.sin(i * 2) * open * 40 : 0)} ${40 - (open > 0 ? open * (120 + i * 30) - open * open * 60 : 0)}) rotate(${open * 200 * (i % 2 ? 1 : -1)})`}>
              <path d="M-60 -10 Q-50 -55 0 -52 Q55 -50 60 0 Q50 45 0 46 Q-55 44 -60 -10 Z" fill="#8C8C8C" stroke={INK} strokeWidth={6} />
              <path d="M-40 -36 Q0 -50 40 -30 L30 10 Q0 0 -45 6 Z" fill="#E8B838" />
            </g>
          ))}
        </>
      ) : null}
      <g transform={`translate(0 ${-60 - open * 260}) rotate(${-open * 25})`}>
        <rect x={-345} y={-110} width={690} height={120} rx={40} fill="#F0C440" stroke={INK} strokeWidth={8} />
      </g>
      {open === 0 && !xray ? <Sparkle x={200 + Math.sin(t * 3) * 20} y={-120} s={0.8 + Math.abs(Math.sin(t * 4)) * 0.6} /> : null}
    </g>
  </svg>
);
const BowlInsert: React.FC<{ t: number; drop: number }> = ({ t, drop }) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
    <rect x={0} y={1000} width={W} height={920} fill="#5A4636" />
    <g transform="translate(540 1050)">
      <ellipse cx={0} cy={-10} rx={330} ry={90} fill="#F7F7F2" stroke={INK} strokeWidth={8} />
      <path d="M-330 -10 Q-300 240 0 250 Q300 240 330 -10 Z" fill="#E8EEF2" stroke={INK} strokeWidth={8} />
      <path d="M-200 100 Q0 140 200 100" stroke="#6A8AB0" strokeWidth={10} fill="none" />
      <ellipse cx={0} cy={-26} rx={290} ry={70} fill="#FFFFFF" stroke="#DDD" strokeWidth={4} />
      <g transform={`translate(${-40} ${-80 - (1 - drop) * 500}) rotate(-20)`}>
        <path d="M-140 -20 Q-150 -100 -40 -90 Q40 -80 40 -10 Q30 50 -60 50 Q-140 50 -140 -20 Z" fill="#C9782E" stroke={INK} strokeWidth={7} />
        <path d="M-110 -40 Q-70 -70 -20 -60" stroke="#E8A050" strokeWidth={12} fill="none" strokeLinecap="round" />
        <rect x={30} y={-26} width={130} height={30} rx={14} fill="#F4EADA" stroke={INK} strokeWidth={6} />
        <circle cx={168} cy={-24} r={22} fill="#F4EADA" stroke={INK} strokeWidth={6} />
        <circle cx={168} cy={4} r={22} fill="#F4EADA" stroke={INK} strokeWidth={6} />
      </g>
      {drop >= 1 ? <Sparkle x={150} y={-200} s={0.6 + Math.abs(Math.sin(t * 5)) * 0.6} /> : null}
    </g>
  </svg>
);
const BroomInsert: React.FC<{ k: number }> = ({ k }) => {
  const s = k < 0 ? 0 : interpolate(k, [0, 0.1, 0.2], [0.3, 1.15, 1], { extrapolateRight: "clamp" });
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
      <g transform={`translate(540 900) rotate(-18) scale(${1.7 * s})`}><Broom fresh /></g>
      {[[260, 520], [820, 640], [300, 1250], [860, 1180], [540, 380]].map(([x, y], i) => <Sparkle key={i} x={x} y={y} s={s * (0.6 + (i % 3) * 0.3)} />)}
    </svg>
  );
};

// ---------------------------------------------------------------- shots
type Ctx = { t: number; lt: number; d: number; mouth: (who: string) => number; shot: Shot };
// medium close-up of one puppet over a strongly blurred room
const MCU: React.FC<{ c: Ctx; room: string; who: Who; face?: Face; prop?: "broom" | "broomNew" | "fan" | "fanSlam"; pose?: Partial<PuppetState>; x?: number; s?: number; night?: boolean; fanK?: number; headY?: number; children?: React.ReactNode }> = ({
  c, room, who, face, prop, pose, x = 540, s = 1.45, night, fanK, headY = 560, children,
}) => {
  if (c.shot.close && headY === 560) {
    s = 1.95;
    headY = 520;
    x = x + 60;
  }
  const Room = ROOM[room];
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(16px)", scale: "1.08" }}><Room /></AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <g transform={`translate(${x} ${headY + 850 * s}) scale(${s})`}>
          <Puppet who={who} s={{ t: c.t, face: (face ?? (c.shot.face as Face) ?? "netral"), mouth: c.mouth(who), ...pose }} prop={prop} fanK={fanK} />
        </g>
      </svg>
      {night ? <AbsoluteFill style={{ background: "rgba(40,52,130,.32)", mixBlendMode: "multiply" }} /> : null}
      {children}
    </AbsoluteFill>
  );
};
const Shock: React.FC<{ c: Ctx; who: Who; face?: Face }> = ({ c, who, face = "kaget" }) => {
  const z = interpolate(c.lt, [0, 0.12], [1.9, 2.3], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill>
      <ShockBg t={c.t} />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <g transform={`translate(540 ${760 + 850 * z}) scale(${z})`}>
          <Puppet who={who} s={{ t: c.t, face, mouth: c.mouth(who), armL: -30, armR: 30 }} prop={who === "bayu" ? "broom" : undefined} />
        </g>
        <Sweat x={790} y={560} s={1.4} />
      </svg>
    </AbsoluteFill>
  );
};
const Wide: React.FC<{ c: Ctx; room: string; cast: { who: Who; x: number; face?: Face; prop?: "broom" | "broomNew" | "fan"; pose?: Partial<PuppetState>; y?: number }[]; s?: number; night?: boolean; children?: React.ReactNode }> = ({
  c, room, cast, s = 0.62, night, children,
}) => {
  const Room = ROOM[room];
  return (
    <AbsoluteFill>
      <Room />
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        {cast.map((m, i) => (
          <g key={i} transform={`translate(${m.x} ${m.y ?? 1560}) scale(${s})`}>
            <Puppet who={m.who} s={{ t: c.t + i, face: m.face ?? "netral", mouth: c.mouth(m.who), ...m.pose }} prop={m.prop} />
          </g>
        ))}
      </svg>
      {night ? <AbsoluteFill style={{ background: "rgba(40,52,130,.32)", mixBlendMode: "multiply" }} /> : null}
      {children}
    </AbsoluteFill>
  );
};
const PanelShot: React.FC<{ c: Ctx; room: string; night?: boolean; pop?: boolean }> = ({ c, room, night, pop }) => {
  const Room = ROOM[room];
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(18px)", scale: "1.08" }}><Room /></AbsoluteFill>
      {night ? <AbsoluteFill style={{ background: "rgba(40,52,130,.32)", mixBlendMode: "multiply" }} /> : null}
      <Panel2D text={c.shot.text ?? []} mouth={c.mouth("sistem")} t={c.t} pop={pop ? c.lt - 0.02 : 1} />
      {pop
        ? [[160, 260], [930, 330], [240, 860], [880, 820], [540, 210], [90, 560], [990, 600]].map(([x, y], i) => {
          const k = c.lt - 0.05 - (i % 3) * 0.06;
          return k > 0 && k < 0.8 ? (
            <svg key={i} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}><Sparkle x={x} y={y} s={Math.sin((k / 0.8) * Math.PI) * 1.3} /></svg>
          ) : null;
        })
        : null}
    </AbsoluteFill>
  );
};

const SHOTS: Record<string, (c: Ctx) => React.ReactNode> = {
  slam: (c) => {
    const hit = c.lt > 0.3;
    return (
      <MCU c={c} room="hall" who="mertua" face="sinis" prop="fan" headY={720} pose={{ armR: hit ? 50 : 150, elbowR: hit ? -40 : 20 }} fanK={hit ? 0 : -30}>
        <Onoma text="BRAK!" k={c.lt - 0.3} x={560} y={1500} r={-7} />
      </MCU>
    );
  },
  bayu_panel: (c) => (
    <AbsoluteFill>
      <MCU c={c} room="hall" who="bayu" face="kaget" prop="broom" headY={740} x={420} pose={{ armL: -40, armR: 30 }} />
      <AbsoluteFill style={{ scale: "0.46", translate: "250px 160px" }}>
        <Panel2D text={c.shot.text ?? ["DING!"]} mouth={c.mouth("sistem")} t={c.t} pop={c.lt - 0.05} />
      </AbsoluteFill>
      {[[200, 300], [880, 260], [160, 700], [930, 720], [540, 160], [360, 520], [720, 520]].map(([x, y], i) => {
        const k = c.lt - 0.1 - (i % 4) * 0.07;
        return k > 0 && k < 0.7 ? <svg key={i} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}><Sparkle x={x} y={y} s={Math.sin((k / 0.7) * Math.PI) * 1.4} /></svg> : null;
      })}
    </AbsoluteFill>
  ),
  bayu_shock: (c) => <Shock c={c} who="bayu" face={(c.shot.face as Face) ?? "kaget"} />,
  bayu: (c) => <MCU c={c} room="hall" who="bayu" prop={c.shot.fx === "broomNew" ? "broomNew" : "broom"} pose={{ armL: -14, elbowL: 20 }} >
    {c.shot.fx === "sweat" ? <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}><Sweat x={760} y={420} s={1.3} /></svg> : null}
  </MCU>,
  panel_hall: (c) => <PanelShot c={c} room="hall" pop={c.shot.fx === "pop"} />,
  hendra_enter: (c) => {
    const k = Math.min(1, c.lt / 1.2);
    return (
      <Wide c={c} room="hall" cast={[
        { who: "mertua", x: 260, face: "senang", prop: "fan", y: 1500 },
        { who: "pelayan", x: 640 + (1 - k) * 200, y: 1470, pose: { armL: -80, armR: 80, elbowL: -20, elbowR: 20 } },
        { who: "hendra", x: 840 + (1 - k) * 200, face: "grin", y: 1600, pose: { armR: 150, elbowR: 30 } },
      ]}>
        <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
          <g transform={`translate(${640 + (1 - k) * 200} 1180) scale(0.55)`}>
            <rect x={-200} y={-120} width={400} height={180} rx={20} fill="#E8B838" stroke={INK} strokeWidth={10} />
            <rect x={-210} y={-160} width={420} height={70} rx={30} fill="#F0C440" stroke={INK} strokeWidth={10} />
          </g>
          <Sparkle x={870 + (1 - k) * 200} y={1180} s={0.6 + Math.abs(Math.sin(c.t * 5)) * 0.7} />
        </svg>
      </Wide>
    );
  },
  hendra: (c) => (
    <MCU c={c} room="hall" who="hendra" face={(c.shot.face as Face) ?? "grin"} pose={{ armR: 150, elbowR: 30 }}>
      <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
        {(c.shot.face ?? "grin") === "grin" ? <Sparkle x={600} y={640} s={Math.max(0, Math.sin((c.t % 1.2) * 5)) * 1.3} /> : null}
        {c.shot.face === "panik" ? (
          <>
            <Sweat x={350} y={420} s={1.2} />
            <Sweat x={760} y={380} s={1.0} />
          </>
        ) : null}
        {c.shot.fx === "scan" ? (
          <rect x={0} y={300 + ((c.lt * 0.9) % 1) * 1200} width={W} height={18} fill="#5BE8FF" opacity={0.8} />
        ) : null}
      </svg>
      {c.shot.fx === "scan" ? (
        <div style={{ position: "absolute", left: 60, top: 120, padding: "10px 30px", borderRadius: 30, background: "rgba(14,70,110,.9)", border: "6px solid #BFF8FF",
          fontFamily: BALOO, fontWeight: 800, fontSize: 54, color: "#FFFFFF", boxShadow: "0 0 30px #36E2FF" }}>PEMINDAIAN...</div>
      ) : null}
    </MCU>
  ),
  chest_xray: (c) => (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(18px)", scale: "1.08" }}><Hall /></AbsoluteFill>
      <ChestInsert t={c.t} open={0} xray />
      <div style={{ position: "absolute", left: 140, right: 140, top: 330, textAlign: "center", padding: "18px 20px", borderRadius: 30, background: "rgba(14,70,110,.9)",
        border: "8px solid #BFF8FF", fontFamily: BALOO, fontWeight: 800, fontSize: 76, lineHeight: 1.05, color: "#FFFFFF", boxShadow: "0 0 40px #36E2FF" }}>ISI ASLI:<br /><span style={{ color: "#FF7A9A" }}>BATU DICAT!</span></div>
    </AbsoluteFill>
  ),
  countdown: (c) => {
    const n = Math.max(1, 10 - Math.floor(c.lt / 0.2));
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{ filter: "blur(18px)", scale: "1.08" }}><Hall /></AbsoluteFill>
        <Panel2D text={["MISI KILAT!", String(n)]} mouth={c.mouth("sistem")} t={c.t} pop={1} />
      </AbsoluteFill>
    );
  },
  kick: (c) => {
    const k = c.lt - 0.4;
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{ filter: "blur(10px)", scale: "1.06" }}><Hall /></AbsoluteFill>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <g transform={`translate(${k < 0 ? 120 + c.lt * 250 : 220} 1700) scale(0.9) rotate(${k > 0 && k < 0.3 ? -8 : 0})`}>
            <Puppet who="bayu" s={{ t: c.t, face: k > 0 ? "senang" : "sinis", mouth: 0, armL: -60, armR: 70 }} prop="broom" />
          </g>
        </svg>
        <AbsoluteFill style={{ translate: "200px 260px", scale: "0.7" }}><ChestInsert t={c.t} open={k > 0 ? Math.min(1.4, k * 2.2) : 0} /></AbsoluteFill>
        <Onoma text="KRAK!" k={k} x={640} y={560} r={8} />
      </AbsoluteFill>
    );
  },
  mertua_shock: (c) => <Shock c={c} who="mertua" face="kaget" />,
  flee: (c) => {
    const k = Math.min(1, c.lt / 0.5);
    return (
      <AbsoluteFill>
        <Hall />
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          {k < 1 ? (
            <g transform={`translate(${500 + k * 260} ${1500 - k * 420}) scale(${0.6 - k * 0.35}) rotate(${-14})`}>
              <Puppet who="hendra" s={{ t: c.t, face: "panik", mouth: 0, armL: -120, armR: 120 }} />
            </g>
          ) : null}
          {Array.from({ length: 7 }).map((_, i) => (
            <circle key={i} cx={460 + i * 40 + k * 120} cy={1520 - i * 50 * k} r={(40 + i * 8) * Math.max(0, 1 - c.lt * 0.8)} fill="#E8D2A8" opacity={0.8} stroke={INK} strokeWidth={4} />
          ))}
        </svg>
        <Onoma text="WUSH!" k={c.lt - 0.05} x={540} y={520} r={-10} />
      </AbsoluteFill>
    );
  },
  broom_insert: (c) => (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(18px)", scale: "1.08" }}><Hall /></AbsoluteFill>
      <BroomInsert k={c.lt - 0.1} />
    </AbsoluteFill>
  ),
  kitchen_wide: (c) => {
    const mx = c.lt < 0.9 ? 1000 - c.lt * 400 : c.lt < 1.4 ? 640 : 640 + (c.lt - 1.4) * 700;
    return (
      <Wide c={c} room="kitchen" night s={0.6} cast={[
        { who: "bayu", x: 400, y: 1520, face: "netral", pose: { armL: -70, armR: 70, elbowL: -40, elbowR: 40 } },
        { who: "mertua", x: mx, y: 1560, face: "sinis", pose: { armL: c.lt > 0.8 && c.lt < 1.4 ? -100 : -12 } },
      ]}>
        <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
          <ellipse cx={460} cy={1232} rx={60} ry={18} fill="#F2F2F2" stroke={INK} strokeWidth={5} />
        </svg>
      </Wide>
    );
  },
  bowl: (c) => (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(18px)", scale: "1.08" }}><Kitchen /></AbsoluteFill>
      <BowlInsert t={c.t} drop={Math.min(1, c.lt / 0.25)} />
      <AbsoluteFill style={{ background: "rgba(40,52,130,.25)", mixBlendMode: "multiply" }} />
    </AbsoluteFill>
  ),
  mertua_night: (c) => <MCU c={c} room="kitchen" who="mertua" face="sinis" night pose={{ tilt: -5 }} />,
  panel_kitchen: (c) => <PanelShot c={c} room="kitchen" night pop={c.shot.fx === "pop"} />,
  bayu_night: (c) => <MCU c={c} room="kitchen" who="bayu" face={(c.shot.face as Face) ?? "nangis"} night pose={{ armL: -60, armR: 60, elbowL: -50, elbowR: 50 }} />,
  court_wide: (c) => {
    const x = 540 + Math.sin(c.lt * 7) * 260;
    return (
      <Wide c={c} room="court" s={0.7} cast={[{ who: "bayu", x, y: 1640, face: "senang", prop: "broomNew", pose: { armR: 20 + Math.sin(c.t * 18) * 25, armL: -30 } }]}>
        <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
          {Array.from({ length: 14 }).map((_, i) => {
            const a = c.t * 5 + i;
            return <circle key={i} cx={x + Math.cos(a) * (120 + (i % 4) * 40)} cy={1560 + Math.sin(a) * 60 - (i % 5) * 40} r={26 + (i % 3) * 10} fill="#EAD9B8" opacity={0.75} stroke={INK} strokeWidth={3} />;
          })}
          {[0, 1, 2, 3].map((i) => <Sparkle key={i} x={x - 200 + i * 130} y={1100 + (i % 2) * 120} s={Math.abs(Math.sin(c.t * 6 + i)) * 0.9} />)}
        </svg>
        {c.shot.fx === "pop" && c.lt > 1.2 ? (
          <AbsoluteFill style={{ scale: "0.55", translate: "0 -380px" }}><Panel2D text={["DING!"]} mouth={0} t={c.t} pop={c.lt - 1.2} /></AbsoluteFill>
        ) : null}
      </Wide>
    );
  },
  panel_court: (c) => <PanelShot c={c} room="court" pop={c.shot.fx === "pop"} />,
  bayu_court: (c) => <MCU c={c} room="court" who="bayu" prop="broomNew" pose={{ armL: -14, elbowL: 20 }} />,
  fall: (c) => {
    const k = Math.min(1, Math.max(0, (c.lt - 0.3) / 0.35));
    const ang = 90 * k * k;
    return (
      <AbsoluteFill>
        <AbsoluteFill style={{ filter: "blur(8px)", scale: "1.05" }}><Court /></AbsoluteFill>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <g transform={`translate(260 1560) rotate(${ang}) scale(0.72)`}>
            <Puppet who="bayu" s={{ t: c.t, face: k > 0.1 ? "pusing" : "sinis", mouth: 0, armL: -6, armR: 6, still: k > 0 }} prop="broomNew" />
          </g>
          {k >= 1 ? <Dizzy t={c.t} x={900} y={1460} /> : null}
        </svg>
        <Onoma text="BUK!" k={c.lt - 0.65} x={600} y={1180} r={-6} />
      </AbsoluteFill>
    );
  },
  ending: (c) => (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(10px)", scale: "1.05" }}><Court /></AbsoluteFill>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0, filter: "blur(4px)" }}>
        <g transform="translate(260 1560) rotate(90) scale(0.72)">
          <Puppet who="bayu" s={{ t: c.t, face: "pusing", mouth: 0, armL: -6, armR: 6, still: true }} prop="broomNew" />
        </g>
      </svg>
    </AbsoluteFill>
  ),
};

// ---------------------------------------------------------------- text
const PILL: Record<string, string> = { bayu: "#2F80ED", sistem: "#2F9FD8" };
const Subtitle: React.FC<{ s: DramaFlat2DProps["subs"][number] }> = ({ s }) => {
  const bubble = s.who === "sistem";
  const words = s.words.map(([w, c], i) => (
    <span key={i} style={{ color: c || (bubble ? "#123A66" : "#FFFFFF") }}>{w}{i < s.words.length - 1 ? " " : ""}</span>
  ));
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: 1050, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: BALOO }}>
      <div style={{ zIndex: 2, marginBottom: -18, padding: "4px 26px", borderRadius: 30, background: PILL[s.who] ?? "#E0457B", color: "#FFFFFF", fontWeight: 800, fontSize: 34,
        border: "4px solid #FFFFFF", letterSpacing: 1 }}>{bubble ? "SISTEM (hanya Bayu yang dengar)" : s.who.toUpperCase()}</div>
      {bubble ? (
        <div style={{ position: "relative", maxWidth: 930, padding: "28px 40px 20px", borderRadius: 40, background: "#DDEEFF", border: "7px solid #3D8BE0",
          fontWeight: 800, fontSize: 70, lineHeight: 1.12, textAlign: "center", boxShadow: "0 10px 0 rgba(20,40,80,.25)" }}>
          {words}
          {[[-34, -30, 16], [-62, -58, 10]].map(([x, y, r], i) => (
            <div key={i} style={{ position: "absolute", left: x, top: y, width: r * 2, height: r * 2, borderRadius: 99, background: "#DDEEFF", border: "5px solid #3D8BE0" }} />
          ))}
        </div>
      ) : (
        <div style={{ maxWidth: 960, paddingTop: 24, fontWeight: 800, fontSize: 76, lineHeight: 1.12, textAlign: "center", WebkitTextStroke: "16px #2A1A12", paintOrder: "stroke",
          textShadow: "0 8px 0 #2A1A12" }}>{words}</div>
      )}
    </div>
  );
};
const TitleCard: React.FC<{ hook: DramaFlat2DProps["hook"]; t: number }> = ({ hook, t }) => {
  const k = t - hook.start;
  const s = interpolate(k, [0, 0.12, 0.22], [0.6, 1.06, 1], { extrapolateRight: "clamp" });
  const [pre, post] = hook.sub.split(hook.key);
  return (
    <div style={{ position: "absolute", left: 100, right: 100, top: 110, scale: String(s), fontFamily: BALOO, textAlign: "center" }}>
      <div style={{ position: "relative", background: "#1E2440", borderRadius: 34, border: "5px solid #FFD34D", padding: "52px 24px 28px", boxShadow: "0 14px 30px rgba(0,0,0,.45)" }}>
        <div style={{ position: "absolute", left: "50%", top: -30, transform: "translateX(-50%)", background: "#FFD34D", color: "#1E2440", fontWeight: 800, fontSize: 40, padding: "4px 30px",
          borderRadius: 30, border: "4px solid #1E2440" }}>{hook.part}</div>
        {hook.title.map((l, i) => <div key={i} style={{ color: "#FFD34D", fontWeight: 800, fontSize: 92, lineHeight: 1.0, whiteSpace: "nowrap" }}>{l}</div>)}
        <div style={{ display: "inline-block", marginTop: 20, background: "#D7263D", color: "#FFFFFF", fontWeight: 700, fontSize: 44, whiteSpace: "nowrap", lineHeight: 1.15, padding: "12px 30px", borderRadius: 18 }}>
          {pre}<span style={{ color: "#FFD34D", fontWeight: 800 }}>{hook.key}</span>{post}
        </div>
      </div>
    </div>
  );
};
const EndCard: React.FC<{ e: DramaFlat2DProps["ending"]; t: number }> = ({ e, t }) => {
  const k = t - e.start;
  const pop = (d: number) => String(interpolate(k - d, [0, 0.12, 0.22], [0, 1.1, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const [pre, post] = e.button.split("LANJUT");
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily: BALOO, textAlign: "center", background: "rgba(20,24,50,.35)" }}>
      <div style={{ scale: pop(0), background: "#FFD34D", color: "#1E2440", fontWeight: 800, fontSize: 46, padding: "4px 34px", borderRadius: 30 }}>{e.part}</div>
      <div style={{ scale: pop(0.15), marginTop: 18, color: "#FFD34D", fontWeight: 800, fontSize: 128, lineHeight: 1, WebkitTextStroke: "16px #1E2440", paintOrder: "stroke",
        textShadow: "0 10px 0 #1E2440" }}>{e.big}</div>
      <div style={{ scale: pop(0.5), marginTop: 26, color: "#FFFFFF", fontWeight: 700, fontSize: 56, WebkitTextStroke: "10px #1E2440", paintOrder: "stroke" }}>{e.teaser}</div>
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
export const DramaFlat2D: React.FC<DramaFlat2DProps> = ({ audio, shots, lines, subs, amp, hook, ending, handle }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const shot = shots.find((s) => t >= s.start && t < s.end) ?? shots[shots.length - 1];
  const a = amp[Math.min(amp.length - 1, frame)] ?? 0;
  const mouth = (who: string) => (lines.some((l) => l.who === who && t >= l.start && t <= l.end) ? Math.min(1, a * 1.25) : 0);
  const c: Ctx = { t, lt: t - shot.start, d: shot.end - shot.start, mouth, shot };
  const sub = subs.find((s) => t >= s.start && t < s.end);
  const inHook = t < hook.end;
  const inEnd = t >= ending.start;
  return (
    <AbsoluteFill style={{ background: "#1E2440" }}>
      {SHOTS[shot.id]?.(c) ?? null}
      {sub && !inEnd ? <Subtitle s={sub} /> : null}
      {inHook ? <TitleCard hook={hook} t={t} /> : null}
      {inEnd ? <EndCard e={ending} t={t} /> : null}
      {!inHook && !inEnd ? (
        <div style={{ position: "absolute", top: 70, right: 50, fontFamily: BALOO, fontWeight: 700, fontSize: 32, color: "rgba(255,255,255,.8)", textShadow: "0 2px 6px rgba(0,0,0,.6)" }}>{handle}</div>
      ) : null}
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};
