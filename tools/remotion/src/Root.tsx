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
import { Horor3D, horor3DSchema, HororThumb, type Horor3DProps } from "./Horor3D";
import { ParaNabiScene, type ParaNabiKind } from "./ParaNabiScene";
import { BerkasCover, BerkasKasus, BerkasPortrait, berkasSchema, portraitSchema, type BerkasProps } from "./BerkasKasus";
import { DokumenterThumb, DokumenterWide, dokSchema, type DokProps } from "./DokumenterWide";
import { DramaFlat2D, dramaFlat2DSchema, type DramaFlat2DProps } from "./DramaFlat2D";
import { DramaDracin, dramaDracinSchema, type DramaDracinProps } from "./DramaDracin";
import { AnatomiPixel, anatomiSchema, ANATOMI_FRAMES } from "./AnatomiPixel";
import { AnatomiPixel3D, anatomi3DSchema } from "./AnatomiPixel3D";
import { INSIDE_SAMPLE, Inside3D, inside3DSchema, type Inside3DProps } from "./Inside3D";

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

const flatMetadata: CalculateMetadataFunction<DramaFlat2DProps> = ({ props }) => ({
  durationInFrames: Math.max(30, Math.ceil(props.total * 30)),
});

const dracinMetadata: CalculateMetadataFunction<DramaDracinProps> = ({ props }) => ({
  durationInFrames: Math.max(30, Math.ceil(props.total * 30)),
});

const hororMetadata: CalculateMetadataFunction<Horor3DProps> = ({ props }) => ({
  durationInFrames: Math.max(30, Math.ceil(props.total * 30)),
});

// Glitchplay Horor (tools/horor_3d.py): one story, two sizes from the same props and audio
const hororDefault: Horor3DProps = {
  audio: null, grain: null, total: 8, title: "Nina Bobo dari Kamar 7",
  parts: [{ nama: "Pindahan", start: 2 }],
  scenes: [{ id: "kos_luar", start: 0, end: 4, lines: [0], k: 0, part: 0 }, { id: "kamar", start: 4, end: 6, lines: [], k: 0, part: 0 }],
  lines: [{ text: "Tiga bulan lalu, aku pindah.", start: 2, end: 3.6, words: [{ w: "Tiga", s: 2, e: 2.3 }, { w: "bulan", s: 2.3, e: 2.6 }, { w: "lalu,", s: 2.6, e: 2.9 }, { w: "aku", s: 2.9, e: 3.1 }, { w: "pindah.", s: 3.1, e: 3.6 }] }],
  beats: { flicks: [], knocks: [], bangs: [], glitches: [], swings: [], walk: null, glimpses: [], run: null, pound: [], padam: 0, kunci: 0, matiin: 0, whisper: 5, cut: 6, endStart: 6 },
  ending: { big: "Kamu berani tidur *malam ini?*", sub: "Glitchplay Mistis", channel: "Glitchplay Mistis", handle: "", tagline: "Cerita baru setiap minggu" },
};

const dokDefault: DokProps = {
  audio: null, total: 12, title: "Sejarah Islam Masuk ke Indonesia", seri: "Glitchplay Dokumenter",
  chapters: [{ no: 1, judul: "Tanpa Perang?", t: 0, d: 0 }],
  scenes: [{ id: "nisan", p: { gaya: "leran", sinar: true }, start: 0, end: 6, k: 0, lines: [0], bab: 1 }, { id: "peta_samudra", p: { rute: ["arab", "cina"] }, start: 6, end: 10, k: 1, lines: [], bab: 1 }],
  lines: [{ text: "Tidak ada pasukan besar.", start: 0.7, end: 2.4, bab: 1, caps: [{ s: 0.7, e: 2.4, w: [{ w: "Tidak", s: 0.7, e: 1.0 }, { w: "ada", s: 1.0, e: 1.3 }, { w: "pasukan", s: 1.3, e: 1.9 }, { w: "besar.", s: 1.9, e: 2.4 }] }] }],
  beats: { cut: 10, endStart: 10, fileCard: 11 },
  ending: { big: "Subscribe *Glitchplay*", sub: "", channel: "Glitchplay" },
  thumb: { teks: "TANPA *PERANG?*", label: "1.000 tahun lalu", sub: "Bagaimana Islam Sampai ke Nusantara", adegan: "nisan", p: { gaya: "leran" } },
};

const berkasDefault: BerkasProps = {
  audio: null, total: 8, title: "Gamelan Malam Jumat", seri: "Berkas Kasus", nomor: 1, dasar: "fiksi", sumber: [],
  panels: [{ id: "hook_pendopo", start: 0, end: 4, lines: [0], k: 0 }, { id: "papan_bukti", start: 4, end: 6, lines: [1], k: 0 }],
  lines: [{ text: "Gamelan berbunyi sendiri.", start: 0.4, end: 2, panel: "hook_pendopo", words: [{ w: "Gamelan", s: 0.4, e: 1 }, { w: "berbunyi", s: 1, e: 1.5 }, { w: "sendiri.", s: 1.5, e: 2 }] },
    { text: "Satu.", start: 4.2, end: 4.6, panel: "papan_bukti", words: [{ w: "Satu.", s: 4.2, e: 4.6 }], nums: [{ n: 1, t: 4.2 }], bukti: [{ n: 1, ikon: "jejak", label: "JEJAK KAKI", t: 4.2 }] }],
  beats: { cards: [], stamps: [], nums: [], glitches: [], pins: [], cut: 6, endStart: 6.5, fileCard: 7 },
  ending: { big: "Menurutmu... *siapa?*", sub: "Glitchplay Mistis", channel: "Glitchplay Mistis" },
};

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
      id="DramaDracin"
      component={DramaDracin}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
      schema={dramaDracinSchema}
      calculateMetadata={dracinMetadata}
      defaultProps={{
        audio: null, total: 5, handle: "@glitchplay", amp: [], lines: [], subs: [], dings: [],
        shots: [{ id: "throw", start: 0, end: 2.5 }, { id: "raka", start: 2.5, end: 5, face: "sedih" }],
        hook: { start: 0, end: 2, part: "PART 1", title: ["DICERAIKAN DI DEPAN", "KELUARGA ISTRI"], sub: "padahal 1 jam lagi jadi TRILIUNER", key: "TRILIUNER" },
        ending: { start: 4, part: "PART 2", big: "BERSAMBUNG...", teaser: "Siapa musuh ayah Raka?", button: "Komen LANJUT buat part 2" },
      }}
    />
    <Composition
      id="DramaFlat2D"
      component={DramaFlat2D}
      durationInFrames={150}
      fps={30}
      width={1080}
      height={1920}
      schema={dramaFlat2DSchema}
      calculateMetadata={flatMetadata}
      defaultProps={{
        audio: null, total: 5, handle: "@glitchplay", amp: [], lines: [], subs: [],
        shots: [{ id: "slam", start: 0, end: 2.5 }, { id: "bayu", start: 2.5, end: 5, face: "senang" }],
        hook: { start: 0, end: 2, part: "PART 1", title: ["MENANTU DIHINA", "PUNYA SISTEM"], sub: "padahal hadiahnya selalu ZONK", key: "ZONK" },
        ending: { start: 4, part: "PART 2", big: "BERSAMBUNG...", teaser: "Misi berikutnya: istana kaisar...", button: "Komen LANJUT buat part 2" },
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
    <Composition id="Horor3DWide" component={Horor3D} durationInFrames={240} fps={30} width={1920} height={1080}
      schema={horor3DSchema} calculateMetadata={hororMetadata} defaultProps={hororDefault} />
    <Composition id="Horor3D" component={Horor3D} durationInFrames={240} fps={30} width={1080} height={1920}
      schema={horor3DSchema} calculateMetadata={hororMetadata} defaultProps={hororDefault} />
    {/* hook thumbnail for the long story (YouTube 1280x720) and the Short's cover (1080x1920): tools/horor_3d.py --thumb */}
    <Still id="HororThumb" component={HororThumb} width={1280} height={720} schema={horor3DSchema} defaultProps={hororDefault} />
    <Still id="HororCover" component={HororThumb} width={1080} height={1920} schema={horor3DSchema} defaultProps={hororDefault} />
    {/* Glitchplay Mistis "Berkas Kasus" (tools/berkas_kasus.py): 9:16 investigation file + its cover */}
    <Composition id="BerkasKasus" component={BerkasKasus} durationInFrames={240} fps={30} width={1080} height={1920} schema={berkasSchema}
      calculateMetadata={({ props }: { props: BerkasProps }) => ({ durationInFrames: Math.max(30, Math.ceil(props.total * 30)) })} defaultProps={berkasDefault} />
    <Still id="BerkasPortrait" component={BerkasPortrait} width={600} height={600} schema={portraitSchema} defaultProps={{ who: "rusdi" as const }} />
    <Still id="BerkasCover" component={BerkasCover} width={1080} height={1920} schema={berkasSchema} defaultProps={berkasDefault} />
    {/* Season 3 "Kisah Para Nabi" scene preview: npx remotion still ParaNabiTest out.png --props='{"kind":"bahtera"}' --frame=90 */}
    <Composition id="AnatomiPixel" component={AnatomiPixel} durationInFrames={ANATOMI_FRAMES} fps={30} width={1080} height={1920}
      schema={anatomiSchema} defaultProps={{ audio: null }} />
    <Composition id="AnatomiPixel3D" component={AnatomiPixel3D} durationInFrames={ANATOMI_FRAMES} fps={30} width={1080} height={1920}
      schema={anatomi3DSchema} defaultProps={{ audio: null, pixel: false }} />
    {/* Glitchplay Inside (tools/inside.py): generic data-driven 3D anatomy Shorts, props.ep = normalised data/inside episode */}
    <Composition id="Inside3D" component={Inside3D} durationInFrames={420} fps={30} width={1080} height={1920}
      schema={inside3DSchema} defaultProps={{ audio: null, ep: INSIDE_SAMPLE } as Inside3DProps}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(30, Math.ceil((props as Inside3DProps).ep.total * 30)) })} />
    <Composition id="AnatomiPixel3DPixel" component={AnatomiPixel3D} durationInFrames={ANATOMI_FRAMES} fps={30} width={1080} height={1920}
      schema={anatomi3DSchema} defaultProps={{ audio: null, pixel: true }} />
    <Composition id="ParaNabiTest" component={ParaNabiScene} durationInFrames={240} fps={30} width={1080} height={1920}
      defaultProps={{ kind: "bahtera" as ParaNabiKind, index: 0, dur: 8 }} />
    {/* Glitchplay Dokumenter (tools/dokumenter.py): long 16:9 documentary + its 1280x720 thumbnail */}
    <Composition id="DokumenterWide" component={DokumenterWide} durationInFrames={300} fps={30} width={1920} height={1080} schema={dokSchema}
      calculateMetadata={({ props }: { props: DokProps }) => ({ durationInFrames: Math.max(30, Math.ceil(props.total * 30)) })} defaultProps={dokDefault} />
    <Still id="DokumenterThumb" component={DokumenterThumb} width={1280} height={720} schema={dokSchema} defaultProps={dokDefault} />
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