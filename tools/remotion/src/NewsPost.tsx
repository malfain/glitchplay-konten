import { AbsoluteFill, Img, staticFile } from "remotion";
import { z } from "zod";
import { loadFont as loadChakra } from "@remotion/google-fonts/ChakraPetch";
import { F } from "./theme";
import { LogoBadge } from "./BrandLogo";

const { fontFamily: CHAKRA } = loadChakra("normal", { weights: ["600", "700"], subsets: ["latin"] });

// Glitchplay's own look (deliberately unlike other Indonesian game-news accounts): squared tech type set left, keywords
// in cyan with a pink/cyan RGB-split shadow (the GPC logo's glitch), a slanted label, a tilted rounded-square photo with
// an offset pink plate, a cyan-to-pink accent bar, on the logo's dark teal.
const CYAN = "#2ad4f0";
const PINK = "#ff3a6e";
const TEAL = "#0e1b21";

export const newsPostSchema = z.object({
  title: z.string(),
  main: z.string(),
  inset: z.string().optional(),
  tag: z.string().optional(),
  credit: z.string().optional(),
  brand: z.string().optional(),
  hook: z.string().optional(),
});
export type NewsPostProps = z.infer<typeof newsPostSchema>;

// "*kata*" → cyan with an RGB-split glitch shadow
const renderTitle = (title: string) =>
  title.split(/(\*[^*]+\*)/g).filter(Boolean).map((part, i) =>
    part.startsWith("*") ? (
      <span key={i} style={{ color: CYAN, textShadow: `-5px 0 0 ${PINK}, 4px 3px 0 rgba(42,212,240,.35)` }}>{part.slice(1, -1)}</span>
    ) : (
      <span key={i}>{part}</span>
    ));

// Same layout as the reel cover (NewsCover in PhotoReel.tsx), which the user picked: pink hook sticker on top of the
// headline block, slanted label, headline beside the accent bar, photo top-right, picture kept clear above the text.
export const NewsPost: React.FC<NewsPostProps> = ({ title, main, inset, tag, credit, brand, hook }) => {
  const len = title.replace(/\*/g, "").length;
  const size = len > 70 ? 62 : len > 50 ? 68 : 76;
  return (
    <AbsoluteFill style={{ background: TEAL }}>
      <Img src={staticFile(main)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      {/* teal wash from the bottom-left so the type sits on the brand colour, not on black */}
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(14,27,33,0) 48%, rgba(14,27,33,.78) 64%, rgba(14,27,33,.96) 80%, ${TEAL} 100%)` }} />
      {/* thin scanlines over the photo: a quiet glitch texture */}
      <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,.035) 0 2px, transparent 2px 6px)" }} />
      <div style={{ position: "absolute", top: 40, right: 40 }}>
        <LogoBadge variant="clips" size={92} />
      </div>
      {inset ? (
        <div style={{ position: "absolute", right: 70, top: 200, width: 280, height: 280, rotate: "4deg" }}>
          <div style={{ position: "absolute", inset: 0, translate: "16px 16px", background: PINK, borderRadius: 30 }} />
          <div style={{ position: "absolute", inset: 0, borderRadius: 30, overflow: "hidden", border: `6px solid ${CYAN}`,
            boxShadow: "0 18px 40px rgba(0,0,0,.45)" }}>
            <Img src={staticFile(inset)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
        </div>
      ) : null}
      <div style={{ position: "absolute", left: 56, right: 70, bottom: 120 }}>
        {hook ? (
          <div style={{ marginBottom: 24 }}>
            <span style={{ display: "inline-block", background: PINK, color: "#fff", fontFamily: CHAKRA, fontWeight: 700, fontSize: 56, lineHeight: 1.1,
              textTransform: "uppercase", padding: "7px 26px", transform: "skewX(-10deg)", boxShadow: `7px 7px 0 ${CYAN}` }}>
              <span style={{ display: "inline-block", transform: "skewX(10deg)" }}>{hook}</span>
            </span>
          </div>
        ) : null}
        <div style={{ display: "inline-block", background: CYAN, color: TEAL, font: `700 22px ${CHAKRA}`, letterSpacing: 3,
          padding: "6px 22px 6px 18px", transform: "skewX(-14deg)", marginBottom: 18, boxShadow: `6px 6px 0 ${PINK}` }}>
          <span style={{ display: "inline-block", transform: "skewX(14deg)" }}>⚡ {(tag || "GAME NEWS").toUpperCase()}</span>
        </div>
        <div style={{ display: "flex", gap: 22 }}>
          <div style={{ width: 10, borderRadius: 5, background: `linear-gradient(180deg, ${CYAN}, ${PINK})`, flex: "none" }} />
          <div style={{ fontFamily: CHAKRA, fontWeight: 700, fontSize: size, lineHeight: 1.08, color: "#fff", textTransform: "uppercase",
            letterSpacing: -0.5, textShadow: "0 3px 0 rgba(0,0,0,.45)" }}>{renderTitle(title)}</div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 56, right: 56, bottom: 48, display: "flex", justifyContent: "space-between", alignItems: "center",
        font: `700 21px ${CHAKRA}`, letterSpacing: 1.5 }}>
        <span style={{ color: "#fff" }}>{brand || "@glitchplayclips"}</span>
        <span style={{ color: CYAN }}>FOLLOW ▸</span>
      </div>
      {credit ? (
        <div style={{ position: "absolute", left: 40, top: 46, font: `600 19px ${F.sans}`, color: "rgba(255,255,255,.8)",
          background: "rgba(14,27,33,.6)", padding: "5px 12px", borderRadius: 8 }}>{credit}</div>
      ) : null}
    </AbsoluteFill>
  );
};
