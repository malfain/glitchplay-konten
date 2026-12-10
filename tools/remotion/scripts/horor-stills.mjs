// Glitchplay Horor: many still frames from one bundle and one browser (fast review loop for Horor3D).
//   npx remotion bundle --out-dir=<dir> && BUNDLE=<dir> node scripts/horor-stills.mjs <props.json> <outdir> name=sec [name=sec ...]
// Options via env: COMP (default Horor3DWide), SCALE (default 0.5).
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import fs from "fs";
import path from "path";

const [propsFile, outDir, ...shots] = process.argv.slice(2);
const inputProps = JSON.parse(fs.readFileSync(propsFile, "utf8"));
const serveUrl = path.resolve(process.env.BUNDLE || ".horor-bundle");
const id = process.env.COMP || "Horor3DWide";
fs.mkdirSync(outDir, { recursive: true });
const browser = await openBrowser("chrome", { chromiumOptions: { gl: "angle" } });
const composition = await selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser, chromiumOptions: { gl: "angle" } });
for (const s of shots) {
  const [name, sec] = s.split("=");
  const frame = Math.min(composition.durationInFrames - 1, Math.round(parseFloat(sec) * 30));
  const t0 = Date.now();
  await renderStill({ composition, serveUrl, inputProps, frame, output: path.join(outDir, `${name}.jpg`), imageFormat: "jpeg", jpegQuality: 85,
    scale: parseFloat(process.env.SCALE || "0.5"), puppeteerInstance: browser, chromiumOptions: { gl: "angle" }, timeoutInMilliseconds: 240000,
    licenseKey: "free-license", onBrowserLog: (l) => { if (l.type === "error") console.log("  [browser]", l.text.slice(0, 200)); } });
  console.log(`${name} @${sec}s (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}
await browser.close({ silent: true });
