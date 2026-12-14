// Many stills from ONE bundle (much faster than one `npx remotion still` per frame):
//   node stills.mjs <compositionId> <props.json> <outDir> <sec> [<sec> …]
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";

const [comp, propsFile, outDir, ...secs] = process.argv.slice(2);
const inputProps = JSON.parse(fs.readFileSync(propsFile, "utf8"));
fs.mkdirSync(outDir, { recursive: true });
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const chromiumOptions = process.platform === "darwin" ? { gl: "angle" } : {};
const composition = await selectComposition({ serveUrl, id: comp, inputProps, chromiumOptions });
for (const s of secs) {
  const frame = Math.min(composition.durationInFrames - 1, Math.round(Number(s) * composition.fps));
  const output = path.join(outDir, `t${Number(s).toFixed(1).padStart(7, "0")}.jpg`);
  const t0 = Date.now();
  await renderStill({ serveUrl, composition, inputProps, frame, output, imageFormat: "jpeg", jpegQuality: 82, chromiumOptions });
  console.log(`still ${s}s → ${output} (${Date.now() - t0} ms)`);
}
