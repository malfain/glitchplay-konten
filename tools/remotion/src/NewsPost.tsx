import { AbsoluteFill, Img, staticFile } from "remotion";
import { z } from "zod";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { F } from "./theme";
import { LogoBadge } from "./BrandLogo";

const { fontFamily: ANTON } = loadAnton("normal", { weights: ["400"], subsets: ["latin"] });
const NEWS_RED = "#e53935";

// Instagram feed news post (1080x1350 still): full-bleed real picture from the source (Steam, trailer, the streamer's own
// YouTube video), round inset with a red ring, red tag, big condensed headline with *highlighted* words, brand footer.
export const newsPostSchema = z.object({
  title: z.string(),
  main: z.string(),
  inset: z.string().optional(),
  tag: z.string().optional(),
  credit: z.string().optional(),
  brand: z.string().optional(),
});
export type NewsPostProps = z.infer<typeof newsPostSchema>;

// "*kata*" → white on red; the red sits only behind the letters so stacked lines never touch (Anton's line box is tall)
const renderTitle = (title: string) =>
  title.split(/(\*[^*]+\*)/g).filter(Boolean).map((part, i) =>
    part.startsWith("*") ? (
      <span key={i} style={{ background: `linear-gradient(transparent 21%, ${NEWS_RED} 21%, ${NEWS_RED} 85%, transparent 85%)`,
        padding: "0 12px", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>{part.slice(1, -1)}</span>
    ) : (
      <span key={i}>{part}</span>
    ));

export const NewsPost: React.FC<NewsPostProps> = ({ title, main, inset, tag, credit, brand }) => {
  const long = title.replace(/\*/g, "").length > 60;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Img src={staticFile(main)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 30%, rgba(0,0,0,.6) 52%, rgba(0,0,0,.93) 72%, #000 100%)" }} />
      <div style={{ position: "absolute", top: 34, right: 34, opacity: 0.95 }}>
        <LogoBadge variant="clips" size={96} />
      </div>
      {inset ? (
        <div style={{ position: "absolute", right: 60, top: 250, width: 300, height: 300, borderRadius: "50%", overflow: "hidden",
          border: `10px solid ${NEWS_RED}`, boxShadow: "0 10px 40px rgba(0,0,0,.5)" }}>
          <Img src={staticFile(inset)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
      ) : null}
      <div style={{ position: "absolute", left: 44, right: 44, bottom: 120, textAlign: "center" }}>
        <div style={{ display: "inline-block", background: NEWS_RED, color: "#fff", font: `800 24px ${F.sans}`, letterSpacing: 2,
          padding: "6px 16px", borderRadius: 4, marginBottom: 16 }}>{(tag || "TODAY HIGHLIGHT").toUpperCase()}</div>
        <div style={{ fontFamily: ANTON, fontSize: long ? 88 : 100, lineHeight: 1.24, color: "#fff", textTransform: "uppercase",
          textShadow: "0 4px 0 rgba(0,0,0,.6)" }}>{renderTitle(title)}</div>
      </div>
      <div style={{ position: "absolute", left: 44, right: 44, bottom: 44, display: "flex", justifyContent: "space-between", alignItems: "center",
        font: `700 22px ${F.sans}`, color: "rgba(255,255,255,.85)", letterSpacing: 1 }}>
        <span>{(brand || "GLITCHPLAYCLIPS · GAMER INDONESIA").toUpperCase()}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          <i style={{ width: 16, height: 16, borderRadius: "50%", background: NEWS_RED, display: "inline-block" }} />Follow for More!
        </span>
      </div>
      {credit ? (
        <div style={{ position: "absolute", left: 44, top: 44, font: `600 20px ${F.sans}`, color: "rgba(255,255,255,.75)",
          background: "rgba(0,0,0,.45)", padding: "4px 10px", borderRadius: 6 }}>{credit}</div>
      ) : null}
    </AbsoluteFill>
  );
};
