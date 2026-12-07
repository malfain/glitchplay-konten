import { CalculateMetadataFunction, Composition, Still } from "remotion";
import { NewsPost, newsPostSchema } from "./NewsPost";
import { ProductSlide, productSchema } from "./ProductCard";
import { GlitchReel } from "./GlitchReel";
import { PhotoReel, photoReelSchema, type PhotoReelProps } from "./PhotoReel";
import { reelSchema, type ReelProps } from "./schema";
import { AnimalTest } from "./Animals3D";
import { Mesin3D, mesin3DSchema } from "./Mesin3D";
import { DemoReel, demoReelSchema, demoTotal } from "./DemoReel";
import { Cerita3D, cerita3DSchema, ChannelBanner, ChannelBannerMix, type Cerita3DProps } from "./Cerita3D";
import { ChannelIcon, channelIconSchema, OceanStory, oceanStorySchema, type OceanStoryProps } from "./OceanStory";

// Duration follows the voiceover: tools/render_video.py measures each sentence and passes `total` in the props.
const calculateMetadata: CalculateMetadataFunction<ReelProps> = ({ props }) => ({
  durationInFrames: Math.max(30, Math.ceil(props.total * 30)),
});

const photoMetadata: CalculateMetadataFunction<PhotoReelProps> = ({ props }) => ({
  durationInFrames: Math.max(30, Math.ceil(props.total * 30)),
});

const storyMetadata: CalculateMetadataFunction<OceanStoryProps> = ({ props }) => ({
  durationInFrames: Math.max(30, Math.ceil(props.total * 30)),
});

const ceritaMetadata: CalculateMetadataFunction<Cerita3DProps> = ({ props }) => ({
  durationInFrames: Math.max(30, Math.ceil(props.total * 30)),
});

export const RemotionRoot: React.FC = () => {
  return (
    <>
    <Composition
      id="GlitchReel"
      component={GlitchReel}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      schema={reelSchema}
      calculateMetadata={calculateMetadata}
      defaultProps={{
        kategori: "Esports",
        handle: "@glitchplayclips",
        sumber: "Esports.id, Dot Esports",
        avatar: "profile.jpg",
        audio: null,
        total: 10.2,
        beats: [
          { type: "hook", start: 0, end: 2.6, speak: 2.2, kicker: "15 Desember, Indonesia jadi pusat esports dunia.", head: "15 desember, catat", pill: "berita game · 20 Nov 2026", sticker: "update!" },
          { type: "number", start: 2.6, end: 5.0, speak: 2.0, kicker: "Diikuti 101 negara.", head: "diikuti", tag: "fakta", value: 101, decimals: 0, prefix: "", suffix: "negara", sticker: "gokil!" },
          { type: "chips", start: 5.0, end: 7.8, speak: 2.4, kicker: "Ada Mobile Legends, PUBG Mobile, CS2, Dota 2, dan eFootball.", head: "game yang dilombakan", chips: ["Mobile Legends", "PUBG Mobile", "CS2", "Dota 2", "eFootball"] },
          { type: "cta", start: 7.8, end: 10.2, speak: 2.0, kicker: "Follow biar nggak ketinggalan jadwal tim Indonesia.", head: "follow", tag: "biar nggak ketinggalan", sticker: "follow!" },
        ],
      }}
    />
    <Composition
      id="PhotoReel"
      component={PhotoReel}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
      schema={photoReelSchema}
      calculateMetadata={photoMetadata}
      defaultProps={{
        handle: "GlitchPlayClips",
        audio: null,
        avatar: "profile.jpg",
        total: 5,
        label: "Gambar dibuat dengan AI",
        scenes: [{ src: "profile.jpg", start: 0, end: 5 }],
        words: [
          { text: "Tahukah", start: 0.2, end: 0.7, chunk: 0 },
          { text: "kamu?", start: 0.7, end: 1.2, chunk: 0 },
          { text: "Gurita", start: 1.4, end: 1.9, chunk: 1 },
          { text: "punya", start: 1.9, end: 2.3, chunk: 1 },
          { text: "tiga", start: 2.5, end: 2.9, chunk: 2 },
          { text: "jantung!", start: 2.9, end: 3.6, chunk: 2 },
        ],
      }}
    />
    <Composition
      id="OceanStory"
      component={OceanStory}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      schema={oceanStorySchema}
      calculateMetadata={storyMetadata}
      defaultProps={{
        audio: null, total: 10, title: "Can We Drink the Whole Ocean?",
        lines: [{ scene: "beach", who: "glitchy", text: "Today's mission... drink the WHOLE ocean! Slurp!", start: 1, end: 4 }],
        scenes: [{ id: "beach", start: 0, end: 5 }, { id: "salt", start: 5, end: 10 }],
      }}
    />
    <Composition
      id="Cerita3D"
      component={Cerita3D}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      schema={cerita3DSchema}
      calculateMetadata={ceritaMetadata}
      defaultProps={{
        audio: null, total: 10, title: "Guess the Animal!", series: "Guess the Animal",
        lines: [{ scene: "tebak", who: "glitchy", text: "What's in the box?", start: 1, end: 3 }],
        scenes: [{ id: "tebak", start: 0, end: 5 }, { id: "hewan", start: 5, end: 8, hewan: "penguin" }, { id: "akhir", start: 8, end: 10 }],
        ending: { big: "Who should we meet next?", pill: "See you next time! 👋", sub: "Subscribe for more fun facts ⭐" },
      }}
    />
    <Composition
      id="Cerita3DWide"
      component={Cerita3D}
      durationInFrames={300}
      fps={30}
      width={1920}
      height={1080}
      schema={cerita3DSchema}
      calculateMetadata={ceritaMetadata}
      defaultProps={{
        audio: null, total: 10, title: "Guess the Animal!", series: "Guess the Animal",
        lines: [{ scene: "tebak", who: "glitchy", text: "What's in the box?", start: 1, end: 3 }],
        scenes: [{ id: "tebak", start: 0, end: 5 }, { id: "hewan", start: 5, end: 8, hewan: "penguin" }, { id: "akhir", start: 8, end: 10 }],
        ending: { big: "Who should we meet next?", pill: "See you next time! 👋", sub: "Subscribe for more fun facts ⭐" },
      }}
    />
    <Composition
      id="Mesin3D"
      component={Mesin3D}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      schema={mesin3DSchema}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(30, Math.ceil(props.total * 30)) })}
      defaultProps={{
        audio: null, total: 12, title: "KENAPA MOTOR BISA JALAN?", series: "CARA KERJA", words: [],
        beats: [{ start: 0, end: 3, kind: "putar", focus: "umum", labels: ["piston", "silinder"] }, { start: 3, end: 4, kind: "judul", focus: "atas", labels: [] },
          { start: 4, end: 8, kind: "hisap", focus: "atas", labels: ["katupmasuk", "campuran"] }, { start: 8, end: 12, kind: "kompresi", focus: "umum", labels: [] }],
      }}
    />
    <Composition
      id="DemoReel"
      component={DemoReel}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      schema={demoReelSchema}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.ceil(demoTotal(props.shots, props.outroDur) * 30) })}
      defaultProps={{ music: null, shots: [], outro: { big: "GlitchPlay HQ", pill: "Komen AI", sub: "" } }}
    />
    <Still id="ChannelBannerMix" component={ChannelBannerMix} width={2560} height={1440} />
    <Still id="ChannelBanner" component={ChannelBanner} width={2560} height={1440} />
    <Still id="AnimalTest" component={AnimalTest} width={800} height={800} defaultProps={{ who: "whale" }} />
    <Still id="ChannelIcon" component={ChannelIcon} width={800} height={800} schema={channelIconSchema} defaultProps={{ variant: "kuning" as const }} />
    <Still
      id="NewsPost"
      component={NewsPost}
      width={1080}
      height={1350}
      schema={newsPostSchema}
      defaultProps={{ title: "CONTOH *JUDUL BERITA* GAME HARI INI", main: "profile.jpg", inset: "profile.jpg", tag: "GAME NEWS" }}
    />
    <Still
      id="ProductSlide"
      component={ProductSlide}
      width={1080}
      height={1350}
      schema={productSchema}
      defaultProps={{ foto: "profile.jpg", nama: "Contoh produk gaming" }}
    />
    </>
  );
};