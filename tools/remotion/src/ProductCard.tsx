import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { loadFont as loadChakra } from "@remotion/google-fonts/ChakraPetch";
import { F } from "./theme";
import { LogoBadge } from "./BrandLogo";

// Shopee Affiliate card in the Glitchplay look: the product from the user's catalog on a white plate (cyan frame, pink
// offset), its name, and a "link in bio" call to action with an honest affiliate note. Used as the 2nd slide of the
// feed carousel (still, 1080x1350) and as a short end card of each reel (1080x1920, animated in).
const { fontFamily: CHAKRA } = loadChakra("normal", { weights: ["600", "700"], subsets: ["latin"] });
const CYAN = "#2ad4f0";
const PINK = "#ff3a6e";
const TEAL = "#0e1b21";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const productSchema = z.object({ foto: z.string(), nama: z.string() });
export type ProductProps = z.infer<typeof productSchema>;

const shortName = (n: string) => {
  const w = n.replace(/\s+/g, " ").trim().split(" ");
  return w.length > 9 ? w.slice(0, 9).join(" ") + "…" : w.join(" ");
};

export const ProductCard: React.FC<ProductProps & { animate?: boolean }> = ({ foto, nama, animate }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = animate ? frame / fps : 10;
  const pop = interpolate(t, [0, 0.45], [0.7, 1], { ...clamp, easing: Easing.out(Easing.back(1.6)) });
  const fade = interpolate(t, [0, 0.25], [0, 1], clamp);
  const tall = height > 1500; // reel end card
  const box = tall ? 700 : 600;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 80% at 50% 30%, #17313b 0%, ${TEAL} 70%)`, opacity: fade }}>
      <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(0deg, rgba(255,255,255,.03) 0 2px, transparent 2px 6px)" }} />
      <div style={{ position: "absolute", top: tall ? 150 : 44, right: 44 }}>
        <LogoBadge variant="clips" size={tall ? 96 : 88} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: tall ? 330 : 70, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ background: CYAN, color: TEAL, font: `700 ${tall ? 32 : 28}px ${CHAKRA}`, letterSpacing: 3, padding: "8px 28px 8px 24px",
          transform: "skewX(-14deg)", boxShadow: `6px 6px 0 ${PINK}` }}>
          <span style={{ display: "inline-block", transform: "skewX(14deg)" }}>🛒 REKOMENDASI GLITCHPLAY</span>
        </div>
        <div style={{ position: "relative", width: box, height: box, marginTop: tall ? 60 : 44, scale: String(pop), rotate: "-2deg" }}>
          <div style={{ position: "absolute", inset: 0, translate: "18px 18px", background: PINK, borderRadius: 40 }} />
          <div style={{ position: "absolute", inset: 0, background: "#fff", borderRadius: 40, overflow: "hidden", border: `8px solid ${CYAN}`,
            boxShadow: "0 24px 60px rgba(0,0,0,.45)" }}>
            <Img src={staticFile(foto)} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          </div>
        </div>
        <div style={{ marginTop: tall ? 64 : 44, padding: "0 70px", textAlign: "center", fontFamily: CHAKRA, fontWeight: 700,
          fontSize: tall ? 58 : 50, lineHeight: 1.12, color: "#fff", textTransform: "uppercase" }}>{shortName(nama)}</div>
        <div style={{ marginTop: tall ? 40 : 28, background: PINK, color: "#fff", font: `700 ${tall ? 44 : 38}px ${CHAKRA}`, padding: "12px 40px",
          borderRadius: 999, boxShadow: `0 0 0 4px ${CYAN}` }}>CEK LINK DI BIO ▸</div>
      </div>
      <div style={{ position: "absolute", left: 56, right: 56, bottom: tall ? 150 : 44, display: "flex", justifyContent: "space-between", alignItems: "center",
        font: `600 ${tall ? 24 : 21}px ${F.sans}`, color: "rgba(255,255,255,.7)" }}>
        <span style={{ font: `700 ${tall ? 26 : 22}px ${CHAKRA}`, color: "#fff" }}>@glitchplayclips</span>
        <span>Link affiliate · Shopee</span>
      </div>
    </AbsoluteFill>
  );
};

// still for the 2nd carousel slide
export const ProductSlide: React.FC<ProductProps> = (p) => <ProductCard {...p} />;
