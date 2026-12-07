import { Audio, Video } from "@remotion/media";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";

// Promo reel of the GlitchPlay HQ app (user, 7 Des 2026): screen recordings of the app (recorded in headless Chrome at
// phone size, the 3D office frame by frame) with a slow push-in, one bold line per shot, whoosh between shots, and
// self-made background music. No voice, so no TTS quota.
const { fontFamily: INTER } = loadInter("normal", { weights: ["700", "900"], subsets: ["latin"] });
const YEL = "#ffd23f";
const INK = "#0b1220";

export const demoReelSchema = z.object({
  music: z.string().nullable(),
  shots: z.array(z.object({
    src: z.string(), dur: z.number(), from: z.number().optional(), text: z.string(), sub: z.string().optional(),
    zoom: z.array(z.number()).optional(), // [scale start, scale end]
    origin: z.string().optional(), // CSS transform-origin of the push-in
  })),
  outro: z.object({ big: z.string(), pill: z.string(), sub: z.string() }),
  voice: z.string().nullable().optional(), // narration (then the music is ducked)
  outroDur: z.number().optional(),
});
type Props = z.infer<typeof demoReelSchema>;
export const OUTRO = 4;

/** "Aku punya *24 karyawan AI*": words between * are yellow */
const Line: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split("*").map((part, i) => (
      <span key={i} style={{ color: i % 2 ? YEL : "#fff" }}>{part}</span>
    ))}
  </>
);

const Shot: React.FC<Props["shots"][number] & { first: boolean }> = ({ src, dur, from = 0, text, sub, zoom = [1.0, 1.08], origin = "50% 50%", first }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const k = Math.min(1, t / dur);
  const scale = zoom[0] + (zoom[1] - zoom[0]) * Easing.inOut(Easing.quad)(k);
  const enter = first ? 1 : interpolate(t, [0, 0.35], [0, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const textIn = interpolate(t, [0.1, 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(1.8)) });
  return (
    <AbsoluteFill style={{ background: INK, translate: `0 ${(1 - enter) * 160}px`, opacity: enter }}>
      <AbsoluteFill style={{ scale: String(scale), transformOrigin: origin }}>
        <Video src={staticFile(src)} trimBefore={Math.round(from * fps)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      {/* darken the top so the headline always reads */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(11,18,32,.92) 0%, rgba(11,18,32,.75) 22%, rgba(11,18,32,0) 42%)" }} />
      <div style={{ position: "absolute", left: 60, right: 60, top: 150, textAlign: "center", fontFamily: INTER, opacity: textIn,
        scale: String(0.85 + textIn * 0.15) }}>
        <div style={{ fontSize: text.length > 34 ? 74 : 88, fontWeight: 900, lineHeight: 1.05, letterSpacing: -1,
          WebkitTextStroke: `12px ${INK}`, paintOrder: "stroke" }}>
          <Line text={text} />
        </div>
        {sub ? <div style={{ marginTop: 18, display: "inline-block", fontSize: 40, fontWeight: 700, color: INK, background: YEL, padding: "8px 26px", borderRadius: 14 }}>{sub}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

const Outro: React.FC<Props["outro"]> = ({ big, pill, sub }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pop = interpolate(t, [0, 0.5], [0.6, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) });
  return (
    <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #24364f 0%, #0b1220 70%)", alignItems: "center", justifyContent: "center", fontFamily: INTER, textAlign: "center", padding: 80 }}>
      <Img src={staticFile("profile.jpg")} style={{ width: 240, height: 240, borderRadius: 60, scale: String(pop), boxShadow: "0 20px 60px rgba(0,0,0,.5)" }} />
      <div style={{ marginTop: 50, fontSize: 92, fontWeight: 900, color: "#fff", lineHeight: 1.05, scale: String(pop) }}><Line text={big} /></div>
      <div style={{ marginTop: 40, fontSize: 50, fontWeight: 900, background: YEL, color: INK, padding: "16px 40px", borderRadius: 999, opacity: interpolate(t, [0.4, 0.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>{pill}</div>
      <div style={{ marginTop: 34, fontSize: 40, color: "rgba(255,255,255,.8)", fontWeight: 700 }}>{sub}</div>
    </AbsoluteFill>
  );
};

export const demoTotal = (shots: Props["shots"], outroDur = OUTRO) => shots.reduce((s, x) => s + x.dur, 0) + outroDur;

export const DemoReel: React.FC<Props> = ({ music, shots, outro, voice, outroDur = OUTRO }) => {
  const { fps } = useVideoConfig();
  let at = 0;
  return (
    <AbsoluteFill style={{ background: INK }}>
      {shots.map((s, i) => {
        const from = Math.round(at * fps);
        at += s.dur;
        return (
          <Sequence key={i} name={`shot ${i + 1}`} from={from} durationInFrames={Math.round(s.dur * fps)}>
            <Shot {...s} first={i === 0} />
            {i > 0 ? <Audio src={staticFile("sfx/whoosh.wav")} volume={0.35} /> : null}
          </Sequence>
        );
      })}
      <Sequence name="outro" from={Math.round(at * fps)}>
        <Outro {...outro} />
        <Audio src={staticFile("sfx/ding.wav")} volume={0.5} />
      </Sequence>
      {music ? <Audio src={staticFile(music)} volume={(f) => (voice ? 0.16 : 0.55) * Math.min(1, (demoTotal(shots, outroDur) * fps - f) / 45)} /> : null}
      {voice ? <Audio src={staticFile(voice)} /> : null}
    </AbsoluteFill>
  );
};
