import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { Sosok } from "./AkhiratScene";

// Season 3 of the Glitchplay sirah channel, "Kisah Para Nabi" (user, 13 Des 2026): made-in-code scenes for the stories
// of the prophets, Adam to 'Isa a.s., in the same paper-cut look as AkhiratScene (layered hills, soft shadows, grain).
// Adab: no prophet, angel or Allah is ever drawn, not even as a silhouette. A prophet's presence is a soft golden light
// (<Nur/>) only. Other people are small faceless robed silhouettes far away (crowds), never mocking.
export type ParaNabiKind =
  | "taman" | "bahtera" | "banjir" | "badai" | "unta" | "bintang" | "api" | "fondasi" | "sumur"
  | "istana" | "nil" | "lautbelah" | "thur" | "kerajaan" | "ikan" | "mihrab" | "kurma";
export const PARANABI_KINDS: ParaNabiKind[] = ["taman", "bahtera", "banjir", "badai", "unta", "bintang", "api", "fondasi", "sumur", "istana", "nil", "lautbelah", "thur", "kerajaan", "ikan", "mihrab", "kurma"];

const W = 1080;
const H = 1920;
const GOLD = "#e9b949";

const SKY: Record<ParaNabiKind, [string, string, string]> = {
  taman: ["#0c2a2a", "#2f6a52", "#a8d08a"],
  bahtera: ["#0a0f1c", "#1c2a3a", "#3a4f5a"],
  banjir: ["#05080f", "#101a28", "#1f2e3d"],
  badai: ["#3a2412", "#8a5a2a", "#c88a4a"],
  unta: ["#2a1a30", "#8a4a4a", "#e8a06a"],
  bintang: ["#04071a", "#0e1840", "#23306a"],
  api: ["#1a0a08", "#5a1e10", "#c8642a"],
  fondasi: ["#2a2f5c", "#c8735a", "#f4c27a"],
  sumur: ["#0a0f22", "#2a2a4e", "#6a5a6a"],
  istana: ["#3a2010", "#c07a3a", "#f6cf8a"],
  nil: ["#1a2a3a", "#4a7a7a", "#e8c88a"],
  lautbelah: ["#06101e", "#123048", "#2a6a7a"],
  thur: ["#070a18", "#1a1a36", "#3a2a4a"],
  kerajaan: ["#f3a64a", "#f7c873", "#fbe3a8"],
  ikan: ["#02040c", "#06122a", "#0c2440"],
  mihrab: ["#0e0a08", "#2a1a10", "#4a3018"],
  kurma: ["#2a1830", "#a85a4a", "#f2b06a"],
};

/** paper-cut layer: a gently rolling band with a soft drop shadow */
const Layer: React.FC<{ y: number; c: string; amp: number; seed: number; shift?: number }> = ({ y, c, amp, seed, shift = 0 }) => {
  const pts = Array.from({ length: 49 }).map((_, i) => {
    const x = -200 + i * 30 + shift;
    return `L ${x} ${(y + Math.sin(i * 0.32 + seed) * amp + Math.sin(i * 0.11 + seed * 2) * amp * 0.6).toFixed(1)}`;
  });
  return <path d={`M -200 ${H} ${pts.join(" ")} L ${W + 300} ${H} Z`} fill={c} filter="url(#pn-shadow)" />;
};

/** the presence of a prophet: a breathing golden light, never a body */
const Nur: React.FC<{ x: number; y: number; r?: number; t: number }> = ({ x, y, r = 90, t }) => (
  <g>
    <circle cx={x} cy={y} r={r * 2.6} fill="url(#pn-nur)" opacity={0.55 + Math.sin(t * 2) * 0.08} />
    <circle cx={x} cy={y} r={r * (1 + Math.sin(t * 2.1) * 0.05)} fill="url(#pn-nur)" />
    <circle cx={x} cy={y} r={r * 0.35} fill="#fffdf3" opacity={0.9} />
  </g>
);

const Stars: React.FC<{ n: number; seed: string; t: number; h?: number }> = ({ n, seed, t, h = 0.55 }) => (
  <>
    {Array.from({ length: n }).map((_, i) => (
      <circle key={i} cx={random(`${seed}x${i}`) * W} cy={random(`${seed}y${i}`) * H * h} r={1.3 + random(`${seed}r${i}`) * 2.4}
        fill="#fff8e1" opacity={0.45 + 0.45 * Math.abs(Math.sin(t * (0.6 + random(`${seed}t${i}`)) + i))} />
    ))}
  </>
);

const Palm: React.FC<{ x: number; y: number; s?: number; c?: string; sway?: number }> = ({ x, y, s = 1, c = "#1a1208", sway = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M -10 0 C -14 -120 0 -260 18 -380 L 32 -380 C 16 -260 6 -120 12 0 Z" fill={c} />
    <g transform={`translate(25 -385) rotate(${sway})`}>
      {[1, -1].flatMap((side) => [-62, -34, -6, 22].map((a) => (
        <path key={`${side}${a}`} d="M 0 0 C 60 -40 130 -30 190 30 C 130 0 60 -10 0 8 Z" fill={c} transform={`scale(${side} 1) rotate(${a})`} />
      )))}
      <path d="M 0 0 C 60 -40 130 -30 190 30 C 130 0 60 -10 0 8 Z" fill={c} transform="rotate(-88)" />
    </g>
  </g>
);

const Grain: React.FC<{ seed: number }> = ({ seed }) => (
  <>
    <filter id="pn-grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed} /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.07 0" /></filter>
    <rect width={W} height={H} filter="url(#pn-grain)" />
  </>
);

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const ParaNabiScene: React.FC<{ kind: ParaNabiKind; index: number; dur: number }> = ({ kind, index, dur }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const p = Math.min(1, frame / (dur * fps));
  const [a, b, c] = SKY[kind];
  const zoom = interpolate(p, [0, 1], [1.02, 1.1]);
  const drift = interpolate(p, [0, 1], [0, index % 2 ? -40 : 40]);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${a} 0%, ${b} 55%, ${c} 100%)` }}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ scale: String(zoom), translate: `${drift}px 0` }}>
        <defs>
          <filter id="pn-shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="-10" stdDeviation="14" floodColor="#000" floodOpacity="0.35" /></filter>
          <radialGradient id="pn-nur"><stop offset="0%" stopColor="#fffdf3" /><stop offset="35%" stopColor="#ffeab0" stopOpacity="0.9" /><stop offset="100%" stopColor="#ffd27a" stopOpacity="0" /></radialGradient>
          <radialGradient id="pn-sun"><stop offset="0%" stopColor="#fff6d6" /><stop offset="45%" stopColor="#ffd27a" /><stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" /></radialGradient>
          <radialGradient id="pn-fire"><stop offset="0%" stopColor="#fff2b0" /><stop offset="40%" stopColor="#ff9a3a" /><stop offset="100%" stopColor="#c8321a" stopOpacity="0" /></radialGradient>
        </defs>

        {kind === "taman" && (
          <>
            {/* the garden (Adam a.s.): rivers, fruit trees and a soft light under the great tree, no figure */}
            {Array.from({ length: 10 }).map((_, i) => (
              <rect key={i} x={520} y={-200} width={26} height={2200} fill="#fff6c8" opacity={0.08} transform={`rotate(${(i - 4.5) * 8 + Math.sin(t * 0.4) * 2} 540 -100)`} />
            ))}
            <Layer y={1050} c="#2a5a3e" amp={40} seed={30} />
            {[[140, 1120, 1.1], [900, 1090, 1.2], [330, 1180, 0.8]].map(([x, y, s], i) => (
              <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
                <rect x={-14} y={-200} width={28} height={220} fill="#1c3a28" />
                <circle cx={0} cy={-260} r={130} fill="#24503a" />
                {[0, 1, 2, 3, 4].map((k) => <circle key={k} cx={-80 + k * 40} cy={-250 + (k % 2) * 50} r={12} fill="#f2b04a" opacity={0.9} />)}
              </g>
            ))}
            <g transform="translate(560 1200)">
              <path d="M -30 160 C -40 0 -20 -120 0 -200 L 30 -200 C 40 -120 50 0 40 160 Z" fill="#163020" />
              <ellipse cx={15} cy={-330} rx={300} ry={190} fill="#1e4630" />
              <ellipse cx={-120} cy={-280} rx={160} ry={110} fill="#245238" />
              <ellipse cx={160} cy={-290} rx={170} ry={120} fill="#245238" />
            </g>
            <Nur x={560} y={1290} r={70} t={t} />
            <Layer y={1420} c="#1e4a34" amp={20} seed={31} />
            <path d={`M -100 1640 C 300 1560 700 1740 1180 1620`} stroke="#8fe0e6" strokeWidth={46} fill="none" opacity={0.75} />
            {[0, 1, 2].map((k) => <ellipse key={k} cx={((t * 60 + k * 400) % 1400) - 150} cy={1630 + Math.sin(k) * 20} rx={50} ry={6} fill="#e8fffb" opacity={0.7} />)}
            <Layer y={1730} c="#163a28" amp={14} seed={32} />
          </>
        )}

        {kind === "bahtera" && (
          <>
            {/* the ark of Nuh a.s. riding the flood under a heavy sky, a light on its deck */}
            {Array.from({ length: 60 }).map((_, i) => (
              <rect key={i} x={(random(`br${i}`) * W + t * 40) % W} y={(random(`by${i}`) * H + t * 900) % 1300} width={2.5} height={60} fill="#a8c0d8" opacity={0.35} transform="rotate(12)" />
            ))}
            {(() => {
              const bob = Math.sin(t * 1.4) * 14;
              const tilt = Math.sin(t * 1.1) * 2.5;
              return (
                <g transform={`translate(540 ${1180 + bob}) rotate(${tilt})`}>
                  <path d="M -380 0 L 380 0 L 300 150 L -300 150 Z" fill="#3a2414" />
                  <path d="M -380 0 L 380 0 L 300 150 L -300 150 Z" fill="none" stroke={GOLD} strokeWidth={3} opacity={0.6} />
                  {[0, 1, 2, 3, 4, 5].map((k) => <line key={k} x1={-340 + k * 4} y1={30 + k * 22} x2={340 - k * 4} y2={30 + k * 22} stroke="#24160a" strokeWidth={4} />)}
                  <rect x={-220} y={-150} width={440} height={150} fill="#4a2e18" />
                  <path d="M -250 -150 L 0 -250 L 250 -150 Z" fill="#2c1a0c" />
                  {[-150, -50, 50, 150].map((x) => <rect key={x} x={x - 18} y={-110} width={36} height={40} rx={6} fill="#ffcf73" opacity={0.6} />)}
                  <Nur x={0} y={-200} r={34} t={t} />
                </g>
              );
            })()}
            {[0, 1, 2].map((k) => (
              <path key={k} d={`M -200 ${1300 + k * 160} ${Array.from({ length: 30 }).map((_, i) => `L ${-200 + i * 55} ${1300 + k * 160 + Math.sin(i * 0.7 + t * (1.6 + k * 0.4) + k) * (28 + k * 8)}`).join(" ")} L 1400 ${H} L -200 ${H} Z`}
                fill={["#1f3a52", "#16304a", "#0d2236"][k]} opacity={0.95} />
            ))}
          </>
        )}

        {kind === "banjir" && (
          <>
            {/* the flood: a storm, lightning, rain and rising water over the hills */}
            {(() => {
              const flash = (t % 3.4) < 0.12 ? 0.5 : 0;
              return <rect width={W} height={H} fill="#dfe8ff" opacity={flash} />;
            })()}
            {[0, 1, 2, 3].map((k) => <ellipse key={k} cx={((t * 30 + k * 360) % 1500) - 200} cy={260 + k * 90} rx={380} ry={90} fill="#2a3448" opacity={0.85} />)}
            {Array.from({ length: 140 }).map((_, i) => (
              <rect key={i} x={random(`rx${i}`) * W * 1.2 - 100} y={(random(`ry${i}`) * H + t * (1100 + random(`rv${i}`) * 400)) % H} width={2.4} height={70} fill="#b8cce0" opacity={0.4} transform="rotate(14)" />
            ))}
            <Layer y={1150} c="#1a2230" amp={60} seed={33} />
            {(() => {
              const lvl = interpolate(t, [0, 6], [1500, 1220], clamp);
              return (
                <>
                  <path d={`M -200 ${lvl} ${Array.from({ length: 30 }).map((_, i) => `L ${-200 + i * 55} ${lvl + Math.sin(i * 0.8 + t * 2.4) * 22}`).join(" ")} L 1400 ${H} L -200 ${H} Z`} fill="#24405a" opacity={0.92} />
                  <path d={`M -200 ${lvl + 140} ${Array.from({ length: 30 }).map((_, i) => `L ${-200 + i * 55} ${lvl + 140 + Math.sin(i * 0.6 - t * 2) * 30}`).join(" ")} L 1400 ${H} L -200 ${H} Z`} fill="#142a40" />
                </>
              );
            })()}
          </>
        )}

        {kind === "badai" && (
          <>
            {/* the wind upon 'Ad: a dark cloud over the desert, then streaks of sand, empty palm trunks bending */}
            {[0, 1, 2, 3, 4].map((k) => (
              <ellipse key={k} cx={((t * 70 + k * 300) % 1600) - 260} cy={260 + (k % 3) * 110} rx={360} ry={100 + (k % 2) * 30} fill="#2a1a10" opacity={0.7} />
            ))}
            <Layer y={1180} c="#7a4a22" amp={50} seed={34} />
            {[160, 420, 760, 950].map((x, i) => (
              <g key={i} transform={`translate(${x} 1250) rotate(${-14 + Math.sin(t * 3 + i) * 5})`}>
                <rect x={-12} y={-260} width={24} height={270} fill="#3a2010" />
              </g>
            ))}
            {Array.from({ length: 70 }).map((_, i) => {
              const y = 500 + random(`sy${i}`) * 1300;
              const x = ((random(`sx${i}`) * W + t * (700 + random(`sv${i}`) * 500)) % (W + 400)) - 200;
              return <rect key={i} x={x} y={y} width={120 + random(`sl${i}`) * 180} height={3 + random(`sh${i}`) * 4} rx={2} fill="#f0c890" opacity={0.35} />;
            })}
            <Layer y={1480} c="#5a3418" amp={30} seed={35} />
            <Layer y={1700} c="#3a200e" amp={16} seed={36} />
          </>
        )}

        {kind === "unta" && (
          <>
            {/* Tsamud: houses carved into a rock mountain at dusk and the she-camel walking alone to the well */}
            <circle cx={800} cy={900} r={220} fill="url(#pn-sun)" opacity={0.7} />
            <path d="M -50 1350 L 120 700 L 300 820 L 470 560 L 700 760 L 860 620 L 1130 1350 Z" fill="#6a3434" />
            {[[220, 1000], [420, 900], [600, 1060], [820, 960], [330, 1180], [720, 1200]].map(([x, y], i) => (
              <g key={i}>
                <path d={`M ${x - 50} ${y + 90} L ${x - 50} ${y + 10} Q ${x} ${y - 40} ${x + 50} ${y + 10} L ${x + 50} ${y + 90} Z`} fill="#2a1416" />
                <path d={`M ${x - 70} ${y + 100} L ${x + 70} ${y + 100}`} stroke="#8a4a44" strokeWidth={8} />
              </g>
            ))}
            <Layer y={1360} c="#4a2028" amp={18} seed={37} />
            {(() => {
              const x = 260 + Math.min(t, 10) * 22;
              const st = Math.sin(t * 5) * 10;
              return (
                <g transform={`translate(${x} 1520) scale(1.15)`} fill="#1c0c10">
                  <ellipse cx={0} cy={0} rx={80} ry={38} />
                  <ellipse cx={-10} cy={-30} rx={40} ry={30} />
                  <path d="M 70 -10 C 110 -40 120 -110 150 -120 L 175 -112 C 160 -90 140 -40 100 10 Z" />
                  <ellipse cx={170} cy={-118} rx={24} ry={13} />
                  {[-55, -25, 30, 60].map((lx, i) => <rect key={i} x={lx} y={20} width={11} height={92} rx={5} transform={`rotate(${(i % 2 ? st : -st) * 0.6} ${lx} 20)`} />)}
                  <path d="M 30 -30 C 50 -20 60 0 64 30" stroke={GOLD} strokeWidth={2.4} fill="none" opacity={0.8} />
                </g>
              );
            })()}
            <Layer y={1690} c="#2a1018" amp={12} seed={38} />
          </>
        )}

        {kind === "bintang" && (
          <>
            {/* Ibrahim a.s. watching the sky: a bright star, the moon, then dawn breaking over the desert */}
            <Stars n={140} seed="bt" t={t} h={0.6} />
            {(() => {
              const dawn = interpolate(t, [2, 8], [0, 1], clamp);
              return (
                <>
                  <circle cx={300} cy={360} r={14} fill="#fff8e1" />
                  <circle cx={300} cy={360} r={60} fill="#fff8e1" opacity={0.15 + Math.sin(t * 3) * 0.05} />
                  <circle cx={760} cy={560} r={84} fill="#f8eccc" opacity={1 - dawn * 0.6} />
                  <circle cx={792} cy={540} r={76} fill="#0e1840" opacity={1 - dawn * 0.6} />
                  <rect x={0} y={900} width={W} height={1020} fill="url(#pn-sun)" opacity={dawn * 0.5} />
                  <circle cx={540} cy={1250 - dawn * 120} r={160} fill="url(#pn-sun)" opacity={dawn} />
                </>
              );
            })()}
            <Layer y={1280} c="#1a1838" amp={40} seed={39} />
            <Layer y={1500} c="#100f26" amp={24} seed={40} />
          </>
        )}

        {kind === "api" && (
          <>
            {/* the great fire for Ibrahim a.s. that becomes cool: flames fade into a green garden around the light */}
            {(() => {
              const cool = interpolate(t, [1.5, 6], [0, 1], clamp);
              return (
                <>
                  <rect width={W} height={H} fill="#1d5a48" opacity={cool * 0.55} />
                  <Layer y={1420} c={cool > 0.5 ? "#1e4a34" : "#2a120a"} amp={18} seed={41} />
                  {Array.from({ length: 16 }).map((_, i) => {
                    const x = 140 + i * 54;
                    const h = (380 + random(`fh${i}`) * 420) * (1 - cool * 0.9) * (0.85 + 0.15 * Math.sin(t * 9 + i));
                    return <path key={i} d={`M ${x - 40} 1440 Q ${x - 10} ${1440 - h * 0.6} ${x} ${1440 - h} Q ${x + 10} ${1440 - h * 0.6} ${x + 40} 1440 Z`} fill={i % 2 ? "#ff8a2a" : "#ffc24a"} opacity={0.9 * (1 - cool)} />;
                  })}
                  <circle cx={540} cy={1200} r={520} fill="url(#pn-fire)" opacity={0.9 * (1 - cool)} />
                  {Array.from({ length: 14 }).map((_, i) => {
                    const x = 160 + i * 58;
                    const s = cool * (0.6 + random(`gl${i}`) * 0.5);
                    return (
                      <g key={`g${i}`} transform={`translate(${x} 1440) scale(${s})`}>
                        <path d="M 0 0 C -30 -60 -20 -120 0 -150 C 20 -120 30 -60 0 0 Z" fill="#2f7a52" />
                        <circle cx={0} cy={-160} r={16} fill={["#f2b04a", "#f4e3b0", "#e88aa0"][i % 3]} />
                      </g>
                    );
                  })}
                  <Nur x={540} y={1260} r={80} t={t} />
                  {Array.from({ length: 30 }).map((_, i) => (
                    <circle key={`e${i}`} cx={200 + random(`ex${i}`) * 680} cy={1400 - ((t * (60 + random(`ev${i}`) * 80) + random(`eo${i}`) * 800) % 900)} r={3 + random(`er${i}`) * 4}
                      fill={cool > 0.5 ? "#e9fff7" : "#ffb35c"} opacity={0.7} />
                  ))}
                  <Layer y={1640} c={cool > 0.5 ? "#163a28" : "#1a0a06"} amp={12} seed={42} />
                </>
              );
            })()}
          </>
        )}

        {kind === "fondasi" && (
          <>
            {/* Ibrahim and Ismail a.s. raising the foundations of the Ka'bah: stone courses rising in a bare valley */}
            <circle cx={540} cy={820} r={260} fill="url(#pn-sun)" opacity={0.65} />
            <path d="M -60 1300 L 140 820 L 330 1000 L 430 860 L 540 1080 L 680 880 L 820 1020 L 960 780 L 1140 1300 Z" fill="#5a3a3a" />
            <Layer y={1300} c="#7a5038" amp={14} seed={43} />
            {(() => {
              const rows = Math.min(7, Math.floor(1 + t * 1.2));
              return (
                <g transform="translate(540 1520)">
                  {Array.from({ length: rows }).map((_, r) => (
                    <g key={r}>
                      {Array.from({ length: 6 }).map((__, k) => (
                        <rect key={k} x={-300 + k * 100 + (r % 2) * 50} y={-r * 56 - 56} width={96} height={52} rx={6} fill={["#3a2a22", "#4a3628", "#33251e"][(r + k) % 3]} stroke="#1c120c" strokeWidth={3} />
                      ))}
                    </g>
                  ))}
                  <rect x={-310} y={-2} width={620} height={16} fill="#2a1a12" />
                  {(() => {
                    const lift = interpolate(t % 2.5, [0, 1.6, 2.5], [0, 1, 1]);
                    return <rect x={-50 + 120} y={-rows * 56 - 56 - (1 - lift) * 200} width={96} height={52} rx={6} fill="#4a3628" stroke={GOLD} strokeWidth={3} opacity={lift < 1 ? 1 : 0} />;
                  })()}
                </g>
              );
            })()}
            <Nur x={290} y={1260} r={46} t={t} />
            <Nur x={800} y={1260} r={40} t={t + 1} />
            <Layer y={1640} c="#5a3a26" amp={10} seed={44} />
          </>
        )}

        {kind === "sumur" && (
          <>
            {/* the well in the desert (Yusuf a.s.): a stone ring at night, a soft light deep inside */}
            <Stars n={90} seed="sm" t={t} h={0.5} />
            <circle cx={820} cy={380} r={70} fill="#f4ecd0" opacity={0.85} />
            <Layer y={1000} c="#2a2840" amp={40} seed={45} />
            <Layer y={1180} c="#3a2e3a" amp={18} seed={46} />
            <g transform="translate(540 1420)">
              <ellipse cx={0} cy={0} rx={290} ry={90} fill="#4a3a3a" />
              <ellipse cx={0} cy={0} rx={220} ry={64} fill="#05060c" />
              <ellipse cx={0} cy={10} rx={120} ry={34} fill="url(#pn-nur)" opacity={0.7 + Math.sin(t * 2) * 0.1} />
              <path d="M -290 0 L -290 170 Q 0 260 290 170 L 290 0 Q 0 90 -290 0 Z" fill="#3a2c2c" />
              {[0, 1, 2].map((r) => <path key={r} d={`M -290 ${50 + r * 50} Q 0 ${140 + r * 50} 290 ${50 + r * 50}`} stroke="#221818" strokeWidth={4} fill="none" />)}
              <rect x={-250} y={-260} width={18} height={260} fill="#2a1a10" />
              <rect x={232} y={-260} width={18} height={260} fill="#2a1a10" />
              <rect x={-260} y={-270} width={520} height={20} rx={8} fill="#3a2414" />
              <line x1={0} y1={-250} x2={0} y2={-40 + Math.sin(t * 1.5) * 6} stroke="#8a6a4a" strokeWidth={4} />
              <rect x={-24} y={-50 + Math.sin(t * 1.5) * 6} width={48} height={40} rx={6} fill="#5a3a1e" />
            </g>
            <Layer y={1700} c="#1c1628" amp={12} seed={47} />
          </>
        )}

        {kind === "istana" && (
          <>
            {/* Egypt in the time of Yusuf a.s.: a palace with columns, rows of grain stores, wheat fields and the river */}
            <circle cx={820} cy={620} r={200} fill="url(#pn-sun)" />
            <g transform="translate(540 1180)">
              <rect x={-360} y={-260} width={720} height={260} fill="#7a4a24" />
              <rect x={-400} y={-300} width={800} height={50} fill="#5a3418" />
              {Array.from({ length: 8 }).map((_, i) => <rect key={i} x={-330 + i * 90} y={-250} width={34} height={250} fill="#a8703a" />)}
              <path d="M -400 -300 L 400 -300" stroke={GOLD} strokeWidth={6} />
              <rect x={-60} y={-140} width={120} height={140} fill="#2a160a" />
            </g>
            <Layer y={1250} c="#a8782e" amp={10} seed={48} />
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i} transform={`translate(${150 + i * 195} 1420)`}>
                <path d="M -70 0 L -70 -90 Q 0 -170 70 -90 L 70 0 Z" fill="#6a4020" />
                <path d="M -70 -90 Q 0 -170 70 -90" stroke={GOLD} strokeWidth={3} fill="none" opacity={0.7} />
                <rect x={-16} y={-50} width={32} height={50} fill="#2a160a" />
              </g>
            ))}
            <Layer y={1500} c="#c89a3a" amp={8} seed={49} />
            {Array.from({ length: 40 }).map((_, i) => {
              const x = 20 + i * 27;
              const sw = Math.sin(t * 2 + i * 0.5) * 6;
              return <path key={i} d={`M ${x} 1700 Q ${x + sw} 1620 ${x + sw * 1.6} 1560`} stroke="#8a6420" strokeWidth={5} fill="none" />;
            })}
            <rect x={0} y={1720} width={W} height={200} fill="#3a7a8a" />
            {[0, 1].map((k) => <rect key={k} x={((t * 50 + k * 500) % 1300) - 200} y={1760 + k * 60} width={160} height={5} rx={2} fill="#dff6ff" opacity={0.6} />)}
          </>
        )}

        {kind === "nil" && (
          <>
            {/* the Nile: reeds, calm water at morning, a small basket drifting with a gentle light */}
            <circle cx={300} cy={760} r={200} fill="url(#pn-sun)" opacity={0.8} />
            <Layer y={1060} c="#3a5a4a" amp={20} seed={50} />
            <rect x={0} y={1180} width={W} height={740} fill="#3a7a8a" />
            {[0, 1, 2, 3, 4].map((k) => <rect key={k} x={((t * 40 + k * 280) % 1400) - 200} y={1260 + k * 110} width={200} height={5} rx={2} fill="#dff6ff" opacity={0.5} />)}
            {(() => {
              const x = 160 + Math.min(t, 12) * 40;
              const bob = Math.sin(t * 1.8) * 8;
              return (
                <g transform={`translate(${x} ${1460 + bob}) rotate(${Math.sin(t * 1.3) * 3})`}>
                  <Nur x={0} y={-30} r={44} t={t} />
                  <path d="M -110 -20 Q -100 50 0 56 Q 100 50 110 -20 Z" fill="#8a5a2a" />
                  {[0, 1, 2].map((r) => <path key={r} d={`M ${-104 + r * 6} ${-4 + r * 18} Q 0 ${32 + r * 14} ${104 - r * 6} ${-4 + r * 18}`} stroke="#5a3a18" strokeWidth={4} fill="none" />)}
                  <path d="M -110 -20 Q 0 -60 110 -20" fill="#a8743a" />
                  <ellipse cx={0} cy={60} rx={150} ry={14} fill="#1f5a6a" opacity={0.6} />
                </g>
              );
            })()}
            {Array.from({ length: 24 }).map((_, i) => {
              const x = i < 12 ? 10 + i * 18 : 860 + (i - 12) * 18;
              const sw = Math.sin(t * 1.5 + i) * 5;
              return (
                <g key={i}>
                  <path d={`M ${x} 1920 Q ${x + sw} 1600 ${x + sw * 2} ${1380 - (i % 3) * 30}`} stroke="#2a4a2a" strokeWidth={7} fill="none" />
                  <ellipse cx={x + sw * 2} cy={1370 - (i % 3) * 30} rx={7} ry={26} fill="#5a4020" />
                </g>
              );
            })}
          </>
        )}

        {kind === "lautbelah" && (
          <>
            {/* the sea parted for Musa a.s.: two walls of water, a dry path, a light leading far-off silhouettes */}
            <Stars n={60} seed="lb" t={t} h={0.35} />
            {(() => {
              const open = interpolate(t, [0, 2.5], [0, 1], clamp);
              const gap = 40 + open * 260;
              return (
                <>
                  <path d={`M 0 700 L ${540 - gap} 700 Q ${540 - gap - 30} 1300 ${540 - gap * 0.4} 1920 L 0 1920 Z`} fill="#1f5a7a" />
                  <path d={`M 1080 700 L ${540 + gap} 700 Q ${540 + gap + 30} 1300 ${540 + gap * 0.4} 1920 L 1080 1920 Z`} fill="#1f5a7a" />
                  {Array.from({ length: 10 }).map((_, i) => (
                    <g key={i}>
                      <path d={`M 0 ${760 + i * 120} L ${540 - gap - 10 + i * gap * 0.06} ${760 + i * 120 + Math.sin(t * 2 + i) * 8}`} stroke="#9fd8ec" strokeWidth={3} opacity={0.35} />
                      <path d={`M 1080 ${760 + i * 120} L ${540 + gap + 10 - i * gap * 0.06} ${760 + i * 120 + Math.sin(t * 2 - i) * 8}`} stroke="#9fd8ec" strokeWidth={3} opacity={0.35} />
                    </g>
                  ))}
                  <path d={`M ${540 - gap} 700 Q 540 690 ${540 + gap} 700 L ${540 + gap * 0.4} 1920 L ${540 - gap * 0.4} 1920 Z`} fill="#a8865a" opacity={open} />
                  <path d={`M ${540 - gap} 700 Q ${540 - gap - 30} 1300 ${540 - gap * 0.4} 1920`} stroke="#dff6ff" strokeWidth={6} fill="none" opacity={0.6} />
                  <path d={`M ${540 + gap} 700 Q ${540 + gap + 30} 1300 ${540 + gap * 0.4} 1920`} stroke="#dff6ff" strokeWidth={6} fill="none" opacity={0.6} />
                  <Nur x={540} y={860 - open * 40} r={40} t={t} />
                  {Array.from({ length: 12 }).map((_, i) => {
                    const u = ((t * 0.04 + i / 12) % 1);
                    const y = 1700 - u * 760;
                    const s = 0.55 - u * 0.4;
                    return <Sosok key={i} x={540 + ((i % 3) - 1) * gap * 0.25 * (1 - u * 0.5)} y={y} s={s} c="#0c1a24" sway={Math.sin(t * 4 + i) * 2} />;
                  })}
                </>
              );
            })()}
          </>
        )}

        {kind === "thur" && (
          <>
            {/* Mount Thur at night: the fire seen by Musa a.s. on the mountainside, a quiet sacred valley below */}
            <Stars n={110} seed="th" t={t} h={0.5} />
            <path d="M -60 1400 L 260 900 L 420 1000 L 600 620 L 800 960 L 1140 1400 Z" fill="#2c2448" />
            <path d="M 600 620 L 800 960 L 1140 1400 L 820 1400 Z" fill="#3a3058" />
            <path d="M 260 900 L 420 1000 L 600 620 L 800 960 L 1140 1400" stroke={GOLD} strokeWidth={3} fill="none" opacity={0.45} />
            <circle cx={600} cy={700} r={300} fill="url(#pn-sun)" opacity={0.35 + Math.sin(t * 1.6) * 0.06} />
            <g transform="translate(600 740)">
              <path d={`M -40 0 Q -20 ${-80 - Math.sin(t * 8) * 10} 0 -120 Q 20 ${-80 + Math.sin(t * 7) * 10} 40 0 Z`} fill="#ffc24a" />
              <path d="M -18 0 Q 0 -60 18 0 Z" fill="#fff2b0" />
              <rect x={-60} y={0} width={120} height={22} rx={8} fill="#2a1a10" />
            </g>
            <Layer y={1400} c="#14102a" amp={30} seed={51} />
            <Layer y={1620} c="#0c0a1c" amp={16} seed={52} />
          </>
        )}

        {kind === "kerajaan" && (
          <>
            {/* the kingdom of Sulaiman a.s.: a palace on the hills, birds circling, a line of ants in the foreground */}
            <circle cx={260} cy={560} r={160} fill="url(#pn-sun)" />
            <g transform="translate(680 1060)">
              <rect x={-280} y={-200} width={560} height={200} fill="#a8743a" />
              <path d="M -120 -200 Q 0 -420 120 -200 Z" fill="#c8944a" />
              <path d="M -120 -200 Q 0 -420 120 -200" stroke={GOLD} strokeWidth={5} fill="none" />
              {[-240, 240].map((x) => <g key={x}><rect x={x - 30} y={-360} width={60} height={360} fill="#c8944a" /><path d={`M ${x - 40} -360 Q ${x} -440 ${x + 40} -360 Z`} fill="#a8743a" /></g>)}
              {Array.from({ length: 5 }).map((_, i) => <path key={i} d={`M ${-200 + i * 100} -40 L ${-200 + i * 100} -120 Q ${-170 + i * 100} -160 ${-140 + i * 100} -120 L ${-140 + i * 100} -40 Z`} fill="#5a3418" />)}
            </g>
            {Array.from({ length: 9 }).map((_, i) => {
              const a2 = t * 0.6 + (i / 9) * Math.PI * 2;
              const x = 680 + Math.cos(a2) * (300 + (i % 3) * 60);
              const y = 640 + Math.sin(a2) * 120;
              const f = Math.sin(t * 10 + i) * 14;
              return <path key={i} d={`M ${x - 30} ${y + f * 0.4} Q ${x - 14} ${y - 10 - f} ${x} ${y} Q ${x + 14} ${y - 10 - f} ${x + 30} ${y + f * 0.4}`} stroke="#3a2412" strokeWidth={6} fill="none" strokeLinecap="round" />;
            })}
            <Layer y={1200} c="#d9944a" amp={30} seed={53} />
            <Layer y={1460} c="#c07a37" amp={20} seed={54} />
            {Array.from({ length: 18 }).map((_, i) => {
              const x = ((i * 70 + t * 40) % 1300) - 100;
              const y = 1700 + Math.sin(i * 0.9) * 30;
              return (
                <g key={i} transform={`translate(${x} ${y})`} fill="#24140a">
                  <ellipse cx={-14} cy={0} rx={10} ry={8} /><ellipse cx={2} cy={0} rx={7} ry={6} /><ellipse cx={16} cy={-1} rx={8} ry={7} />
                  {[-10, 0, 10].map((lx) => <line key={lx} x1={lx} y1={2} x2={lx + Math.sin(t * 14 + i + lx) * 4} y2={13} stroke="#24140a" strokeWidth={2} />)}
                </g>
              );
            })}
            <Layer y={1780} c="#a4652b" amp={8} seed={55} />
          </>
        )}

        {kind === "ikan" && (
          <>
            {/* Yunus a.s.: the dark sea at night, a great fish gliding below the waves, a small light inside it */}
            <Stars n={70} seed="ik" t={t} h={0.32} />
            <rect x={0} y={680} width={W} height={1240} fill="#061a30" />
            {[0, 1, 2].map((k) => (
              <path key={k} d={`M -200 ${680 + k * 30} ${Array.from({ length: 30 }).map((_, i) => `L ${-200 + i * 55} ${680 + k * 30 + Math.sin(i * 0.7 + t * (1.2 + k * 0.3)) * 14}`).join(" ")}`}
                stroke="#3a6a8a" strokeWidth={3} fill="none" opacity={0.6 - k * 0.15} />
            ))}
            {Array.from({ length: 30 }).map((_, i) => (
              <circle key={i} cx={random(`bx${i}`) * W} cy={1900 - ((t * (30 + random(`bv${i}`) * 40) + random(`bo${i}`) * 1200) % 1200)} r={2 + random(`bs${i}`) * 4} fill="#9fd8ec" opacity={0.35} />
            ))}
            {(() => {
              const x = 540 + Math.sin(t * 0.5) * 60;
              const y = 1260 + Math.sin(t * 0.8) * 30;
              const tail = Math.sin(t * 2.4) * 10;
              return (
                <g transform={`translate(${x} ${y})`}>
                  <path d="M -380 0 C -300 -170 200 -190 340 -20 C 360 0 360 20 340 40 C 200 180 -300 160 -380 0 Z" fill="#0e2a40" />
                  <path d={`M -360 0 L -520 ${-120 + tail} L -480 0 L -520 ${120 + tail} Z`} fill="#0e2a40" />
                  <path d="M -380 0 C -300 -170 200 -190 340 -20" stroke="#4a8aa8" strokeWidth={3} fill="none" opacity={0.7} />
                  <circle cx={240} cy={-40} r={10} fill="#4a8aa8" opacity={0.8} />
                  <circle cx={0} cy={0} r={70} fill="url(#pn-nur)" opacity={0.75 + Math.sin(t * 2) * 0.1} />
                </g>
              );
            })()}
          </>
        )}

        {kind === "mihrab" && (
          <>
            {/* a quiet prayer niche with a hanging lantern (Zakariya a.s., Maryam): warm light, nobody drawn */}
            <rect x={0} y={1440} width={W} height={480} fill="#1a120a" />
            <g transform="translate(540 1440)">
              <path d="M -300 0 L -300 -700 Q -300 -1000 0 -1060 Q 300 -1000 300 -700 L 300 0 Z" fill="#3a2614" />
              <path d="M -230 0 L -230 -660 Q -230 -900 0 -950 Q 230 -900 230 -660 L 230 0 Z" fill="#20140a" />
              <path d="M -300 0 L -300 -700 Q -300 -1000 0 -1060 Q 300 -1000 300 -700 L 300 0" stroke={GOLD} strokeWidth={6} fill="none" opacity={0.8} />
              <path d="M -230 0 L -230 -660 Q -230 -900 0 -950 Q 230 -900 230 -660 L 230 0" stroke={GOLD} strokeWidth={3} fill="none" opacity={0.5} />
              {(() => {
                const sw = Math.sin(t * 1.2) * 4;
                return (
                  <g transform={`rotate(${sw} 0 -950)`}>
                    <line x1={0} y1={-950} x2={0} y2={-620} stroke="#8a6a3a" strokeWidth={4} />
                    <circle cx={0} cy={-560} r={240} fill="url(#pn-sun)" opacity={0.45 + Math.sin(t * 5) * 0.03} />
                    <path d="M -46 -620 L 46 -620 L 60 -540 L 0 -490 L -60 -540 Z" fill="#c8943a" opacity={0.95} />
                    <ellipse cx={0} cy={-566} rx={14} ry={24} fill="#fff2b0" />
                    <path d="M -46 -620 L 46 -620 L 60 -540 L 0 -490 L -60 -540 Z" fill="none" stroke={GOLD} strokeWidth={3} />
                  </g>
                );
              })()}
              <rect x={-170} y={-30} width={340} height={30} rx={6} fill="#6a2a2a" />
              {[[-120, -60], [100, -70]].map(([x, h], i) => (
                <g key={i}><rect x={x - 26} y={-30 + h} width={52} height={-h} fill="#4a2a1a" /><circle cx={x} cy={-30 + h - 14} r={18} fill={["#b8472a", "#e8a03a"][i]} /></g>
              ))}
            </g>
            {Array.from({ length: 20 }).map((_, i) => (
              <circle key={i} cx={300 + random(`mh${i}`) * 480} cy={1400 - ((t * (12 + random(`mv${i}`) * 18) + random(`mo${i}`) * 800) % 800)} r={2 + random(`mr${i}`) * 2} fill={GOLD} opacity={0.4} />
            ))}
          </>
        )}

        {kind === "kurma" && (
          <>
            {/* the date palm of Maryam at dusk: fresh dates dropping, a little stream below, a soft light nearby */}
            <circle cx={760} cy={980} r={240} fill="url(#pn-sun)" opacity={0.75} />
            <Layer y={1200} c="#6a3a3a" amp={36} seed={56} />
            <Palm x={420} y={1520} s={1.7} c="#24120e" sway={Math.sin(t * 0.9) * 3} />
            {[0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx={430 + (k - 2.5) * 22} cy={880 + (k % 2) * 18} r={12} fill="#a8401e" />)}
            {[0, 1].map((k) => {
              const ph = (t * 0.5 + k * 0.5) % 1;
              return <circle key={`d${k}`} cx={400 + k * 70} cy={900 + ph * 640} r={11} fill="#b8472a" opacity={ph < 0.95 ? 1 : 0} />;
            })}
            <Layer y={1480} c="#4a2028" amp={16} seed={57} />
            <path d="M -100 1640 C 260 1590 600 1700 1180 1620" stroke="#8fd0e0" strokeWidth={30} fill="none" opacity={0.75} />
            {[0, 1].map((k) => <ellipse key={k} cx={((t * 50 + k * 600) % 1400) - 150} cy={1638} rx={40} ry={5} fill="#e8fffb" opacity={0.7} />)}
            <Nur x={640} y={1440} r={46} t={t} />
            <Layer y={1720} c="#2a1018" amp={10} seed={58} />
          </>
        )}

        <Grain seed={index + 5} />
      </svg>
    </AbsoluteFill>
  );
};
