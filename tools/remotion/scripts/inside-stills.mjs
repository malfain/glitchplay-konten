// Many stills of one composition from ONE bundle + ONE browser (tools/inside.py --cek, tools/inside_check frame review):
//   node scripts/inside-stills.mjs <props.json> <outDir> <sec> [<sec> …]      (env COMP, default Inside3D; SCALE, default 1)
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";

const [propsFile, outDir, ...secs] = process.argv.slice(2);
const comp = process.env.COMP || "Inside3D";
const scale = Number(process.env.SCALE || 1);
const inputProps = JSON.parse(fs.readFileSync(propsFile, "utf8"));
fs.mkdirSync(outDir, { recursive: true });
const serveUrl = process.env.BUNDLE || (await bundle({ entryPoint: path.resolve("src/index.ts") }));
const chromiumOptions = process.platform === "darwin" ? { gl: "angle" } : {};
const composition = await selectComposition({ serveUrl, id: comp, inputProps, chromiumOptions, timeoutInMilliseconds: 300000 });
for (const s of secs) {
  const frame = Math.min(composition.durationInFrames - 1, Math.round(Number(s) * composition.fps));
  const output = path.join(outDir, `t${Number(s).toFixed(1).padStart(5, "0")}.jpg`);
  const t0 = Date.now();
  await renderStill({ serveUrl, composition, inputProps, frame, output, imageFormat: "jpeg", jpegQuality: 85, scale, chromiumOptions, timeoutInMilliseconds: 300000 });
  console.log(`still ${s}s → ${output} (${Date.now() - t0} ms)`);
}
