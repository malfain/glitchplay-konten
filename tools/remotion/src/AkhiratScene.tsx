import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";

// Season 2 of the Glitchplay sirah channel, "Perjalanan Menuju Akhirat" (user, 4 Des 2026): quiet, made-in-code
// scenes of the Day of Judgement in Glitchplay's own paper-cut look (layered hills with soft shadows, night-blue and
// desert-gold palette, film grain). People are faceless robed silhouettes with a thin gold rim; nothing depicts Allah,
// the Prophets or the angels. No AI pictures, so no image quota.
export type AkhiratKind =
  | "makam" | "quran" | "kitab" | "manusia" | "wadah" | "jam" | "sujud" | "tasbih"
  | "ajal" | "jenazah" | "sangkakala" | "kubur" | "mahsyar" | "matahari" | "keringat" | "naungan"
  | "catatan" | "mizan" | "telaga" | "shirath" | "cahaya" | "renungan";
export const AKHIRAT_KINDS: AkhiratKind[] = ["makam", "quran", "kitab", "manusia", "wadah", "jam", "sujud", "tasbih", "ajal", "jenazah", "sangkakala", "kubur", "mahsyar", "matahari", "keringat", "naungan", "catatan", "mizan", "telaga", "shirath", "cahaya", "renungan"];

const W = 1080;
const H = 1920;
const GOLD = "#e9b949";
const INDIGO = "#121733";

const SKY: Record<AkhiratKind, [string, string, string]> = {
  makam: ["#070b18", "#141c36", "#2c3358"],
  quran: ["#06142a", "#123a4a", "#2f6a5e"],
  kitab: ["#120c08", "#2c1c10", "#5a3a1c"],
  manusia: ["#1a1430", "#5a3a5a", "#d08a5a"],
  wadah: ["#050b16", "#0d1e33", "#1d3a52"],
  jam: ["#0e0a16", "#2a1a2c", "#6a3a2a"],
  sujud: ["#07101e", "#14283a", "#2a4a4a"],
  tasbih: ["#0a0e1c", "#1a2340", "#33305a"],
  ajal: ["#04050c", "#0b0f22", "#171b36"],
  jenazah: ["#1a1030", "#6a3550", "#e08a5a"],
  sangkakala: ["#04060f", "#121a3d", "#2b2f5c"],
  kubur: ["#0d1430", "#3b3c6b", "#c98a6a"],
  mahsyar: ["#2a0f1f", "#8a2f2a", "#e8894a"],
  matahari: ["#5a1c12", "#d0562a", "#ffb35c"],
  keringat: ["#3a1410", "#a8442a", "#f0a050"],
  naungan: ["#3a1712", "#a5472c", "#f4a75a"],
  catatan: ["#0b1024", "#1f2a55", "#4a4f86"],
  mizan: ["#0a0e22", "#1b2348", "#3d3a6a"],
  telaga: ["#04121f", "#0c3448", "#1f6f7a"],
  shirath: ["#08060f", "#2a0d14", "#6a1f1a"],
  cahaya: ["#0a1a2a", "#1d4a52", "#3fa08a"],
  renungan: ["#05070f", "#0d1328", "#1a2142"],
};

/** a faceless robed figure: round head, flowing cloak, gold rim on the lit side */
export const Sosok: React.FC<{ x: number; y: number; s?: number; c?: string; sway?: number; glow?: boolean }> = ({ x, y, s = 1, c = INDIGO, sway = 0, glow }) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${sway})`}>
    {glow ? <ellipse cx={0} cy={-70} rx={60} ry={110} fill="#9ff3d6" opacity={0.18} /> : null}
    <path d="M -34 0 C -40 -60 -30 -110 -18 -128 C -10 -140 10 -140 18 -128 C 30 -110 40 -60 34 0 C 18 6 -18 6 -34 0 Z" fill={c} />
    <circle cx={0} cy={-150} r={17} fill={c} />
    <path d="M 18 -128 C 30 -110 40 -60 34 0" fill="none" stroke={GOLD} strokeWidth={2.4} opacity={0.85} />
    <path d="M 12 -162 A 17 17 0 0 1 16 -140" fill="none" stroke={GOLD} strokeWidth={2.2} opacity={0.85} />
  </g>
);

/** paper-cut layer: a gently rolling band with a soft drop shadow */
const Layer: React.FC<{ y: number; c: string; amp: number; seed: number; shift?: number }> = ({ y, c, amp, seed, shift = 0 }) => {
  const pts = Array.from({ length: 49 }).map((_, i) => {
    const x = -200 + i * 30 + shift;
    return `L ${x} ${(y + Math.sin(i * 0.32 + seed) * amp + Math.sin(i * 0.11 + seed * 2) * amp * 0.6).toFixed(1)}`;
  });
  return <path d={`M -200 ${H} ${pts.join(" ")} L ${W + 300} ${H} Z`} fill={c} filter="url(#ak-shadow)" />;
};

const Grain: React.FC<{ seed: number }> = ({ seed }) => (
  <>
    <filter id="ak-grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed} /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.07 0" /></filter>
    <rect width={W} height={H} filter="url(#ak-grain)" />
  </>
);

const Crowd: React.FC<{ y: number; rows: number; t: number; seed: string; c?: string; s0?: number }> = ({ y, rows, t, seed, c = INDIGO, s0 = 0.28 }) => (
  <>
    {Array.from({ length: rows }).flatMap((_, r) => {
      const s = s0 + r * 0.09;
      const n = Math.round(14 - r * 2.2);
      return Array.from({ length: n }).map((__, i) => (
        <Sosok key={`${r}-${i}`} x={(i + 0.5) * (W / n) + (random(`${seed}${r}${i}`) - 0.5) * 50} y={y + r * 70} s={s} c={c}
          sway={Math.sin(t * 1.3 + i + r) * 1.5} />
      ));
    })}
  </>
);

export const AkhiratScene: React.FC<{ kind: AkhiratKind; index: number; dur: number }> = ({ kind, index, dur }) => {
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
          <filter id="ak-shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="-10" stdDeviation="14" floodColor="#000" floodOpacity="0.35" /></filter>
          <radialGradient id="ak-sun"><stop offset="0%" stopColor="#fff6d6" /><stop offset="45%" stopColor="#ffd27a" /><stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" /></radialGradient>
          <radialGradient id="ak-glow"><stop offset="0%" stopColor="#bff7e3" stopOpacity="0.9" /><stop offset="100%" stopColor="#3fa08a" stopOpacity="0" /></radialGradient>
        </defs>

        {kind === "makam" && (
          <>
            {/* a quiet graveyard at night: low mounds with simple headstones, a frangipani tree, mist drifting */}
            <circle cx={800} cy={420} r={90} fill="#f4ecd0" opacity={0.9} />
            <circle cx={830} cy={400} r={80} fill="#141c36" />
            {Array.from({ length: 50 }).map((_, i) => <circle key={i} cx={random(`gx${i}`) * W} cy={random(`gy${i}`) * 900} r={1.3 + random(`gr${i}`) * 2} fill="#fff8e1" opacity={0.6} />)}
            <Layer y={1150} c="#1a2140" amp={30} seed={22} />
            <g transform="translate(170 1180)">
              <path d="M 0 0 C -10 -120 -40 -220 -20 -330 M -20 -330 C -80 -360 -140 -340 -160 -300 M -20 -330 C 30 -380 100 -370 120 -320 M -20 -330 C -30 -400 20 -440 60 -420" stroke="#0c1124" strokeWidth={18} fill="none" strokeLinecap="round" />
              {[[-160, -300], [120, -320], [60, -420], [-90, -360], [20, -380]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={34} fill="#0c1124" />)}
              {[[-150, -320], [110, -340], [70, -440]].map(([x, y], i) => <circle key={`f${i}`} cx={x} cy={y} r={7} fill="#f4ecd0" opacity={0.8} />)}
            </g>
            {Array.from({ length: 3 }).flatMap((_, r) => Array.from({ length: 5 - r }).map((__, i) => {
              const s2 = 0.6 + r * 0.25;
              const x = 140 + i * (800 / (4 - r)) + r * 60 + (random(`mk${r}${i}`) - 0.5) * 40;
              const y = 1260 + r * 170;
              return (
                <g key={`${r}-${i}`} transform={`translate(${x} ${y}) scale(${s2})`}>
                  <ellipse cx={0} cy={10} rx={110} ry={26} fill="#0e1430" />
                  <rect x={-60} y={-8} width={120} height={22} rx={10} fill="#181f3e" />
                  <path d="M -16 0 L -16 -90 Q 0 -110 16 -90 L 16 0 Z" fill="#c9c2ac" />
                  <path d="M 16 -90 L 16 0" stroke={GOLD} strokeWidth={2} opacity={0.6} />
                  <path d="M -16 0 L -16 -60 Q 0 -74 16 -60 L 16 0" fill="none" stroke="#8a826c" strokeWidth={2} transform="translate(140 0)" opacity={0} />
                </g>
              );
            }))}
            {[0, 1].map((k) => <ellipse key={k} cx={((t * 25 + k * 500) % 1500) - 200} cy={1480 + k * 160} rx={420} ry={50} fill="#c9d2f0" opacity={0.08} />)}
          </>
        )}

        {kind === "quran" && (
          <>
            {/* an open mushaf on a wooden stand under a soft light: shown while an ayat is read */}
            <circle cx={540} cy={900} r={520} fill="url(#ak-glow)" opacity={0.55 + Math.sin(t * 1.5) * 0.08} />
            {Array.from({ length: 30 }).map((_, i) => (
              <circle key={i} cx={240 + random(`qx${i}`) * 600} cy={1100 - ((t * (18 + random(`qv${i}`) * 20) + random(`qo${i}`) * 600) % 600)} r={2 + random(`qr${i}`) * 3} fill="#e9fff7" opacity={0.6} />
            ))}
            <path d="M 300 1420 L 540 1210 L 780 1420 M 330 1420 L 540 1260 L 750 1420" stroke="#6a4424" strokeWidth={26} strokeLinecap="round" fill="none" />
            <g transform="translate(540 1150)">
              <path d="M 0 0 C -90 -40 -220 -30 -300 10 L -300 190 C -220 150 -90 140 0 180 Z" fill="#f4ead0" />
              <path d="M 0 0 C 90 -40 220 -30 300 10 L 300 190 C 220 150 90 140 0 180 Z" fill="#efe2c2" />
              <path d="M -300 10 L -300 190 C -220 150 -90 140 0 180 C 90 140 220 150 300 190 L 300 10" fill="none" stroke={GOLD} strokeWidth={8} />
              {[0, 1, 2, 3, 4, 5].map((l) => (
                <g key={l}>
                  <path d={`M -260 ${36 + l * 24} C -180 ${14 + l * 24} -90 ${18 + l * 24} -30 ${36 + l * 24}`} stroke="#5a4a3a" strokeWidth={4} fill="none" opacity={0.55} />
                  <path d={`M 30 ${36 + l * 24} C 90 ${18 + l * 24} 180 ${14 + l * 24} 260 ${36 + l * 24}`} stroke="#5a4a3a" strokeWidth={4} fill="none" opacity={0.55} />
                </g>
              ))}
              <rect x={-300} y={190} width={600} height={14} rx={7} fill="#0d5a4a" />
            </g>
            <Layer y={1520} c="#0a2028" amp={10} seed={19} />
          </>
        )}

        {kind === "kitab" && (
          <>
            {/* a stack of hadith books by an oil lamp: shown while a hadith and its number are cited */}
            <circle cx={720} cy={1080} r={330} fill="url(#ak-sun)" opacity={0.55 + Math.sin(t * 6) * 0.04} />
            <rect x={0} y={1420} width={W} height={500} fill="#1a110a" />
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <rect x={200 + (i % 2) * 20} y={1340 - i * 70} width={440 - i * 20} height={66} rx={8} fill={["#5a1e1e", "#1e3a5a", "#2a4a2a", "#5a3a1e"][i]} />
                <rect x={200 + (i % 2) * 20} y={1340 - i * 70} width={440 - i * 20} height={66} rx={8} fill="none" stroke={GOLD} strokeWidth={3} />
                <rect x={260 + (i % 2) * 20} y={1365 - i * 70} width={180} height={8} rx={4} fill={GOLD} opacity={0.85} />
              </g>
            ))}
            <path d="M 650 1410 Q 720 1350 790 1410 Z" fill="#8a6a3a" />
            <ellipse cx={720} cy={1300 + Math.sin(t * 9) * 2} rx={12} ry={30} fill="#ffd27a" />
            <ellipse cx={720} cy={1310} rx={6} ry={14} fill="#fff6d6" />
          </>
        )}

        {kind === "manusia" && (
          <>
            {/* everyone: an old man with a stick, a mother and child, a young man, a rich man; all walk the same way */}
            <circle cx={820} cy={1150} r={300} fill="url(#ak-sun)" opacity={0.7} />
            <Layer y={1260} c="#3a2440" amp={30} seed={20} />
            {(() => {
              const x0 = 120 + Math.min(t, 12) * 18;
              const b = Math.sin(t * 4);
              return (
                <g>
                  <g><Sosok x={x0} y={1520} s={1.05} c="#160c1a" sway={-4 + b} /><line x1={x0 + 40} y1={1520} x2={x0 + 30} y2={1380} stroke="#160c1a" strokeWidth={8} strokeLinecap="round" /></g>
                  <Sosok x={x0 + 210} y={1520} s={1.15} c="#160c1a" sway={b} />
                  <Sosok x={x0 + 290} y={1520} s={0.6} c="#160c1a" sway={-b} />
                  <Sosok x={x0 + 450} y={1520} s={1.3} c="#160c1a" sway={b * 1.4} />
                  <g><Sosok x={x0 + 660} y={1520} s={1.25} c="#160c1a" sway={-b} /><path d={`M ${x0 + 610} 1360 L ${x0 + 710} 1360`} stroke={GOLD} strokeWidth={6} opacity={0.8} /></g>
                </g>
              );
            })()}
            <Layer y={1560} c="#1c0f20" amp={12} seed={21} />
          </>
        )}

        {kind === "wadah" && (
          <>
            {/* a bowl of water in a quiet dim room, drops falling and rings spreading */}
            <circle cx={540} cy={1180} r={420} fill="url(#ak-sun)" opacity={0.28} />
            <rect x={0} y={1380} width={W} height={540} fill="#08101c" />
            <ellipse cx={540} cy={1330} rx={260} ry={60} fill="#3a2a1c" />
            <path d="M 280 1330 Q 300 1470 540 1480 Q 780 1470 800 1330 Z" fill="#6a4a2c" />
            <path d="M 280 1330 Q 300 1470 540 1480 Q 780 1470 800 1330" fill="none" stroke={GOLD} strokeWidth={4} />
            <ellipse cx={540} cy={1330} rx={240} ry={50} fill="#4fa6c8" opacity={0.85} />
            {[0, 1, 2].map((k) => {
              const r = ((t * 70 + k * 70) % 210);
              return <ellipse key={k} cx={540} cy={1330} rx={r * 1.1} ry={r * 0.23} fill="none" stroke="#dff6ff" strokeWidth={3} opacity={Math.max(0, 0.8 - r / 210)} />;
            })}
            {[0, 1].map((k) => {
              const y = 900 + ((t * 260 + k * 215) % 430);
              return <ellipse key={k} cx={540} cy={y} rx={9} ry={14} fill="#bfeaff" opacity={0.9} />;
            })}
          </>
        )}

        {kind === "jam" && (
          <>
            {/* an hourglass: time running out, it cannot be stopped */}
            <circle cx={540} cy={1000} r={460} fill="url(#ak-sun)" opacity={0.3} />
            {(() => {
              const k = Math.min(1, t / 14);
              return (
                <g transform="translate(540 1000)">
                  <rect x={-230} y={-430} width={460} height={40} rx={12} fill="#6a4424" />
                  <rect x={-230} y={390} width={460} height={40} rx={12} fill="#6a4424" />
                  <path d="M -180 -390 L 180 -390 C 180 -200 30 -60 20 0 C 30 60 180 200 180 390 L -180 390 C -180 200 -30 60 -20 0 C -30 -60 -180 -200 -180 -390 Z" fill="#cfe8ff" opacity={0.18} stroke="#f6d98c" strokeWidth={5} />
                  <path d={`M ${-150 + k * 120} ${-300 + k * 280} L ${150 - k * 120} ${-300 + k * 280} L 0 -10 Z`} fill={GOLD} />
                  <rect x={-3} y={-10} width={6} height={380} fill={GOLD} opacity={0.9} />
                  <path d={`M -170 385 Q 0 ${380 - 120 - k * 140} 170 385 Z`} fill={GOLD} />
                  {[-200, 200].map((x) => <rect key={x} x={x - 10} y={-400} width={20} height={800} rx={8} fill="#6a4424" />)}
                </g>
              );
            })()}
          </>
        )}

        {kind === "sujud" && (
          <>
            {/* a figure bowing in prayer on a mat by a window: salat, dhikr, getting ready */}
            <path d="M 600 400 L 600 1020 L 940 1020 L 940 400 A 170 170 0 0 0 600 400 Z" fill="#1d3a5a" />
            {Array.from({ length: 20 }).map((_, i) => <circle key={i} cx={620 + random(`sj${i}`) * 300} cy={300 + random(`sk${i}`) * 700} r={1.5 + random(`sl${i}`) * 2} fill="#fff8e1" opacity={0.7} />)}
            <circle cx={500} cy={1320} r={420} fill="url(#ak-glow)" opacity={0.5 + Math.sin(t * 1.2) * 0.08} />
            <rect x={0} y={1420} width={W} height={500} fill="#08121c" />
            <path d="M 200 1440 L 880 1440 L 840 1400 L 240 1400 Z" fill="#7a2a2a" />
            <path d="M 200 1440 L 880 1440 L 840 1400 L 240 1400 Z" fill="none" stroke={GOLD} strokeWidth={3} />
            <g transform={`translate(560 1400) scale(1.25) translate(0 ${Math.sin(t * 0.8) * 1.5})`}>
              <path d="M -150 0 C -150 -90 -120 -120 -60 -125 C 10 -128 70 -80 110 -20 L 120 0 Z" fill="#0b1420" />
              <circle cx={140} cy={-18} r={22} fill="#0b1420" />
              <path d="M -60 -125 C 10 -128 70 -80 110 -20" fill="none" stroke={GOLD} strokeWidth={2.4} opacity={0.85} />
            </g>
          </>
        )}

        {kind === "tasbih" && (
          <>
            {/* prayer beads slipping one by one: dhikr */}
            <circle cx={540} cy={960} r={480} fill="url(#ak-glow)" opacity={0.35} />
            {(() => {
              const n = 33;
              const off = (t * 0.9) % 1;
              return Array.from({ length: n }).map((_, i) => {
                const a = ((i + off) / n) * Math.PI * 2;
                const x = 540 + Math.cos(a) * 300;
                const y = 980 + Math.sin(a) * 420;
                return <circle key={i} cx={x} cy={y} r={24} fill={i === 0 ? GOLD : "#6a4a8a"} stroke="#f6d98c" strokeWidth={3} />;
              });
            })()}
            <path d="M 540 1400 L 540 1560" stroke={GOLD} strokeWidth={6} />
            <circle cx={540} cy={1580} r={26} fill={GOLD} />
          </>
        )}

        {kind === "ajal" && (
          <>
            {/* a quiet room: arched window with a night sky, a candle on a low shelf whose flame becomes a rising light */}
            <rect x={0} y={1380} width={W} height={540} fill="#080a16" />
            <path d="M 360 1100 L 360 520 A 180 180 0 0 1 720 520 L 720 1100 Z" fill="#1c2550" />
            {Array.from({ length: 24 }).map((_, i) => <circle key={i} cx={380 + random(`ws${i}`) * 320} cy={420 + random(`wy${i}`) * 660} r={1.5 + random(`wr${i}`) * 2} fill="#fff8e1" opacity={0.7} />)}
            <path d="M 360 1100 L 360 520 A 180 180 0 0 1 720 520 L 720 1100 Z" fill="none" stroke="#2c3360" strokeWidth={18} />
            <rect x={340} y={1100} width={400} height={24} fill="#141830" />
            <rect x={300} y={1380} width={480} height={30} rx={6} fill="#151a33" />
            <rect x={515} y={1250} width={50} height={130} rx={6} fill="#e8dcc0" opacity={0.85} />
            {(() => {
              const fade = interpolate(t, [0.5, 3], [1, 0.15], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              const rise = interpolate(t, [0.8, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              return (
                <>
                  <circle cx={540} cy={1225} r={160} fill="url(#ak-sun)" opacity={0.5 * fade} />
                  <ellipse cx={540} cy={1225 + Math.sin(t * 8) * 2} rx={11} ry={24} fill="#ffd27a" opacity={fade} />
                  <circle cx={540 + Math.sin(t * 1.5) * 20 * rise} cy={1210 - rise * 520} r={18 + rise * 10} fill="url(#ak-glow)" opacity={rise > 0 ? 0.95 : 0} />
                  <circle cx={540 + Math.sin(t * 1.5) * 20 * rise} cy={1210 - rise * 520} r={7} fill="#e9fff7" opacity={rise > 0 ? 0.9 : 0} />
                </>
              );
            })()}
          </>
        )}

        {kind === "jenazah" && (
          <>
            <circle cx={760} cy={1120} r={260} fill="url(#ak-sun)" opacity={0.75} />
            <Layer y={1180} c="#3a2040" amp={40} seed={16} />
            {Array.from({ length: 7 }).map((_, i) => <rect key={i} x={760 + i * 42} y={1205 - (i % 3) * 12} width={10} height={34 + (i % 2) * 10} rx={4} fill="#2a1630" />)}
            <Layer y={1330} c="#24142c" amp={24} seed={17} />
            {(() => {
              const x0 = 380 + Math.min(t, 14) * 28;
              const step = Math.sin(t * 5);
              return (
                <g>
                  {[-150, -90, -30, 40, 100, 160].map((dx, i) => (
                    <Sosok key={i} x={x0 + dx} y={1500 + (i % 2) * 6} s={0.85} c="#120a16" sway={step * (i % 2 ? 1.2 : -1.2)} />
                  ))}
                  <rect x={x0 - 100} y={1296 + step * 2} width={230} height={48} rx={22} fill="#1c3a2c" />
                  <rect x={x0 - 100} y={1296 + step * 2} width={230} height={48} rx={22} fill="none" stroke={GOLD} strokeWidth={3} />
                  <rect x={x0 - 130} y={1340 + step * 2} width={290} height={9} rx={4} fill="#120a16" />
                  {[-260, -330].map((dx, i) => <Sosok key={`f${i}`} x={x0 + dx} y={1505} s={0.78} c="#170d1a" sway={step} />)}
                </g>
              );
            })()}
            <Layer y={1640} c="#140a18" amp={16} seed={18} />
          </>
        )}

        {kind === "sangkakala" && (
          <>
            {Array.from({ length: 120 }).map((_, i) => {
              const fall = (t * (20 + random(`sf${i}`) * 60)) % H;
              return <circle key={i} cx={random(`sx${i}`) * W} cy={(random(`sy${i}`) * H * 0.6 + (i % 5 === 0 ? fall : 0)) % H} r={1.4 + random(`sr${i}`) * 2.4} fill="#fff8e1" opacity={0.7} />;
            })}
            {[0, 1, 2, 3].map((k) => {
              const r = ((t * 240 + k * 300) % 1200);
              return <circle key={k} cx={540} cy={300} r={r} fill="none" stroke={GOLD} strokeWidth={6} opacity={Math.max(0, 0.6 - r / 1200)} />;
            })}
            <Layer y={1250} c="#1c1f3d" amp={70} seed={1} />
            {Array.from({ length: 40 }).map((_, i) => (
              <circle key={i} cx={100 + random(`dx${i}`) * 880} cy={1250 - ((t * (30 + random(`dv${i}`) * 50)) % 500)} r={3 + random(`dr${i}`) * 6} fill="#3a3f6a" opacity={0.8} />
            ))}
            <Layer y={1480} c="#0d1026" amp={40} seed={2} />
          </>
        )}

        {kind === "kubur" && (
          <>
            <circle cx={540} cy={1050} r={260} fill="url(#ak-sun)" opacity={0.6} />
            <Layer y={1180} c="#2a2a4e" amp={50} seed={3} />
            {Array.from({ length: 9 }).map((_, i) => {
              const x = 80 + i * 115;
              const rise = interpolate(t, [0.3 + i * 0.25, 2.2 + i * 0.25], [180, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              return (
                <g key={i}>
                  <clipPath id={`kb${i}`}><rect x={x - 60} y={1000} width={120} height={1390 - 1000} /></clipPath>
                  <g clipPath={`url(#kb${i})`}><Sosok x={x} y={1390 + rise} s={0.62} /></g>
                  <ellipse cx={x} cy={1395} rx={52} ry={14} fill="#16162e" />
                </g>
              );
            })}
            <Layer y={1400} c="#14142b" amp={20} seed={4} />
          </>
        )}

        {kind === "mahsyar" && (
          <>
            <circle cx={540} cy={760} r={330} fill="url(#ak-sun)" />
            <Layer y={1120} c="#5a2020" amp={30} seed={5} />
            <Crowd y={1150} rows={5} t={t} seed="mh" c="#1a0f1c" />
            <Layer y={1560} c="#2a0f16" amp={22} seed={6} />
          </>
        )}

        {kind === "matahari" && (
          <>
            {[0, 1, 2].map((k) => <circle key={k} cx={540} cy={430} r={430 + k * 90 + Math.sin(t * 3 + k) * 12} fill="none" stroke="#ffe3a0" strokeWidth={4} opacity={0.25 - k * 0.06} />)}
            <circle cx={540} cy={430} r={420} fill="url(#ak-sun)" />
            <circle cx={540} cy={430} r={250} fill="#fff6d6" />
            <Layer y={1260} c="#6a2414" amp={36} seed={7} />
            <Crowd y={1300} rows={4} t={t} seed="mt" c="#22100c" s0={0.36} />
          </>
        )}

        {kind === "keringat" && (
          <>
            <circle cx={540} cy={360} r={300} fill="url(#ak-sun)" />
            <Layer y={1300} c="#5a1e12" amp={14} seed={8} />
            {[0, 1, 2, 3].map((i) => {
              const x = 190 + i * 235;
              const level = [40, 140, 250, 340][i] * interpolate(t, [0.5, 2.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
              return (
                <g key={i}>
                  <Sosok x={x} y={1500} s={1.6} c="#1c0d0a" />
                  <rect x={x - 80} y={1500 - level} width={160} height={level + 20} fill="#5fb8d8" opacity={0.55} rx={10} />
                  <rect x={x - 80} y={1500 - level} width={160} height={6} fill="#bff0ff" opacity={0.8} rx={3} />
                </g>
              );
            })}
          </>
        )}

        {kind === "naungan" && (
          <>
            <circle cx={540} cy={330} r={280} fill="url(#ak-sun)" />
            <Layer y={1330} c="#5a2414" amp={20} seed={9} />
            <ellipse cx={540} cy={1330} rx={430} ry={520} fill="url(#ak-glow)" opacity={0.85 + Math.sin(t * 2) * 0.08} />
            {Array.from({ length: 7 }).map((_, i) => <Sosok key={i} x={250 + i * 97} y={1480} s={0.95} c="#0f2a2a" glow />)}
            <path d={`M 110 1490 Q 540 ${760 + Math.sin(t) * 10} 970 1490`} fill="none" stroke="#bff7e3" strokeWidth={8} opacity={0.7} />
          </>
        )}

        {kind === "catatan" && (
          <>
            {Array.from({ length: 80 }).map((_, i) => <circle key={i} cx={random(`cx${i}`) * W} cy={random(`cy${i}`) * H * 0.6} r={1.5 + random(`cr${i}`) * 2} fill="#fff8e1" opacity={0.6} />)}
            {Array.from({ length: 10 }).map((_, i) => {
              const y = ((t * 120 + i * 180) % 1300) - 100;
              const x = 120 + random(`ck${i}`) * 840;
              return (
                <g key={i} transform={`translate(${x} ${y}) rotate(${Math.sin(t * 2 + i) * 15})`} opacity={0.9}>
                  <rect x={-38} y={-26} width={76} height={52} rx={6} fill="#f4e3b0" />
                  <rect x={-38} y={-26} width={76} height={52} rx={6} fill="none" stroke={GOLD} strokeWidth={3} />
                  {[0, 1, 2].map((l) => <rect key={l} x={-26} y={-12 + l * 12} width={52} height={3} fill="#a07a3a" />)}
                </g>
              );
            })}
            <Layer y={1300} c="#1a1f42" amp={40} seed={10} />
            <Crowd y={1330} rows={3} t={t} seed="ct" c="#0c0f24" s0={0.4} />
          </>
        )}

        {kind === "mizan" && (
          <>
            {Array.from({ length: 90 }).map((_, i) => <circle key={i} cx={random(`mx${i}`) * W} cy={random(`my${i}`) * H * 0.55} r={1.4 + random(`mr${i}`) * 2} fill="#fff8e1" opacity={0.6} />)}
            {(() => {
              const tilt = Math.sin(t * 0.9) * 9;
              return (
                <g transform="translate(540 980)">
                  <rect x={-14} y={-20} width={28} height={520} fill={GOLD} />
                  <path d="M -120 500 L 120 500 L 80 460 L -80 460 Z" fill={GOLD} />
                  <g transform={`rotate(${tilt})`}>
                    <rect x={-380} y={-34} width={760} height={18} rx={9} fill={GOLD} />
                    {[-1, 1].map((sd) => (
                      <g key={sd} transform={`translate(${sd * 360} -25) rotate(${-tilt})`}>
                        <line x1={-90} y1={0} x2={0} y2={-0} stroke={GOLD} strokeWidth={0} />
                        <path d="M -90 230 L 0 0 L 90 230" fill="none" stroke="#f6d98c" strokeWidth={4} />
                        <path d="M -120 230 Q 0 300 120 230 Z" fill={GOLD} />
                        {sd > 0 ? <circle cx={0} cy={210} r={38} fill="#bff7e3" opacity={0.9} /> : <rect x={-30} y={182} width={60} height={46} rx={8} fill="#3a3f6a" />}
                      </g>
                    ))}
                  </g>
                </g>
              );
            })()}
            <Layer y={1560} c="#121733" amp={30} seed={11} />
          </>
        )}

        {kind === "telaga" && (
          <>
            {Array.from({ length: 100 }).map((_, i) => <circle key={i} cx={random(`tx${i}`) * W} cy={random(`ty${i}`) * H * 0.5} r={1.4 + random(`tr${i}`) * 2.2} fill="#e8fffb" opacity={0.6 + 0.4 * Math.sin(t * 2 + i)} />)}
            <Layer y={1050} c="#0c2a33" amp={30} seed={12} />
            <ellipse cx={540} cy={1360} rx={470} ry={190} fill="#7fe0e6" opacity={0.85} />
            {[0, 1, 2].map((k) => {
              const r = ((t * 60 + k * 80) % 240);
              return <ellipse key={k} cx={540} cy={1360} rx={r * 1.9} ry={r * 0.75} fill="none" stroke="#e8fffb" strokeWidth={3} opacity={Math.max(0, 0.7 - r / 240)} />;
            })}
            <ellipse cx={540} cy={1360} rx={470} ry={190} fill="none" stroke={GOLD} strokeWidth={6} />
            <Layer y={1620} c="#061820" amp={14} seed={13} />
          </>
        )}

        {kind === "shirath" && (
          <>
            <rect x={0} y={1250} width={W} height={670} fill="url(#ak-sun)" opacity={0.6} />
            {Array.from({ length: 34 }).map((_, i) => (
              <circle key={i} cx={random(`ex${i}`) * W} cy={1900 - ((t * (40 + random(`ev${i}`) * 60) + random(`eo${i}`) * 600) % 700)} r={3 + random(`er${i}`) * 5} fill="#ffb35c" opacity={0.7} />
            ))}
            <rect x={-60} y={1100} width={240} height={900} fill="#14080c" />
            <rect x={900} y={1100} width={240} height={900} fill="#14080c" />
            <path d="M 170 1102 Q 540 1040 910 1102" fill="none" stroke={GOLD} strokeWidth={4} />
            <path d="M 170 1102 Q 540 1040 910 1102" fill="none" stroke="#fff1c0" strokeWidth={1.5} opacity={0.9} />
            {[0, 1, 2].map((i) => {
              const speed = [0.22, 0.1, 0.05][i];
              const u = (t * speed + [0.15, 0.35, 0.6][i]) % 1;
              const x = 170 + u * 740;
              const y = 1102 - 62 * 4 * u * (1 - u) * 1;
              return <Sosok key={i} x={x} y={y} s={0.62} c={i === 0 ? "#0f2a2a" : "#1c0d10"} glow={i === 0} sway={i === 2 ? Math.sin(t * 4) * 6 : 0} />;
            })}
          </>
        )}

        {kind === "cahaya" && (
          <>
            {Array.from({ length: 14 }).map((_, i) => {
              const ang = -90 + (i - 6.5) * 9 + Math.sin(t * 0.5) * 2;
              return <rect key={i} x={530} y={-200} width={22} height={2200} fill="#bff7e3" opacity={0.12} transform={`rotate(${ang + 90} 540 -100)`} />;
            })}
            <circle cx={540} cy={-100} r={520} fill="url(#ak-glow)" />
            <Layer y={1300} c="#12333a" amp={40} seed={14} />
            <Crowd y={1340} rows={3} t={t} seed="ch" c="#0b2024" s0={0.42} />
          </>
        )}

        {kind === "renungan" && (
          <>
            {Array.from({ length: 60 }).map((_, i) => (
              <circle key={i} cx={random(`rx${i}`) * W} cy={H - ((t * (10 + random(`rv${i}`) * 25) + random(`ro${i}`) * H) % H)} r={1.5 + random(`rr${i}`) * 3} fill={GOLD} opacity={0.35} />
            ))}
            <Layer y={1420} c="#0d1226" amp={26} seed={15} />
            <circle cx={540} cy={1180} r={320} fill="url(#ak-sun)" opacity={0.35} />
            <Sosok x={540} y={1440} s={1.4} c="#05060d" sway={Math.sin(t) * 1} />
          </>
        )}

        <Grain seed={index + 3} />
      </svg>
    </AbsoluteFill>
  );
};
