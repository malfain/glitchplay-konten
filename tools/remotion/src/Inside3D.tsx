// Glitchplay Inside: generic, data-driven 3D anatomy Shorts ("WHEN YOU … what happens inside your body"), English,
// no narration. tools/inside.py normalises data/inside/<date>-<slot>.json into `ep` (absolute beat times, heart-rate
// keys, monitor keys); the 3D world (room, patient, organ systems, micro stations, effects, props) is built from the
// shared library in ./inside, the overlays (hook, pixel labels with leader lines, vitals monitor, end card) are crisp
// HTML on top. Style A = cinematic (no pixel quantise); the same six techniques as the choking episode: instancing,
// procedural PBR, planar reflections, emissive bloom, volumetric light, colour grading.
import { loadFont as loadPixelify } from "@remotion/google-fonts/PixelifySans";
import { loadFont as loadSilkscreen } from "@remotion/google-fonts/Silkscreen";
import { Audio } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import React, { useMemo, useRef } from "react";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";
import type * as THREE from "three";
import { z } from "zod";
import { LabelLayer, eo, seg, type Label, type P } from "./AnatomiPixel";
import { FOV, H, W, makeComposer, makeMaterials, makeTextures, setupRenderer } from "./inside/kit";
import { buildInside, heartBeats, type Episode } from "./inside/scene";

const { fontFamily: SILK } = loadSilkscreen("normal", { weights: ["400", "700"], subsets: ["latin"] });
const { fontFamily: PIXF } = loadPixelify("normal", { weights: ["400", "600"], subsets: ["latin"] });

export const inside3DSchema = z.object({ audio: z.string().nullable(), ep: z.any() });
export type Inside3DProps = { audio: string | null; ep: Episode };
const FPS = 30;

// sample episode for Remotion Studio (the real ones come from tools/inside.py)
export const INSIDE_SAMPLE: Episode = {
  total: 14, title: "WHEN YOU GET GOOSEBUMPS",
  beats: [
    { t0: 0, t1: 4, cam: { target: "wide" }, labels: [] },
    { t0: 4, t1: 9, cam: { target: "skin" }, effects: [{ id: "goosebumps", t0: 4.5, t1: 9 }], labels: [{ lines: ["TINY MUSCLES", "PULL HAIRS UP"], anchor: "skin.follicle", t0: 5, t1: 8.8, slot: "top" }] },
    { t0: 9, t1: 14, cam: { target: "chest" }, labels: [] },
  ],
  hr: [[0, 72]], end: { t0: 9.5, title: "GOOSEBUMPS ARE NORMAL", lines: ["Tiny muscles pull each hair up.", "Usually from cold or strong emotions."], note: "For education only. Not medical advice." },
};

const hookLines = (title: string) => {
  const rest = title.replace(/^WHEN YOU\s*/i, "").trim().toUpperCase() + "...";
  const words = rest.split(/\s+/), lines: string[] = [];
  for (const w of words) { const l = lines[lines.length - 1]; if (l && (l + " " + w).length <= 11) lines[lines.length - 1] = l + " " + w; else lines.push(w); }
  return lines;
};
const Hook: React.FC<{ t: number; title: string; end: number }> = ({ t, title, end }) => {
  const vis = seg(t, 0.15, 0.45) * (1 - seg(t, end - 0.4, end));
  if (vis <= 0) return null;
  const step = Math.round(eo(vis) * 4) / 4;
  const lines = hookLines(title);
  const longest = Math.max(8, ...lines.map((l) => l.length));
  const fs = Math.min(112, Math.floor((112 * 11.5) / longest));
  const sh = "8px 8px 0 #071a1a, -4px 0 0 #071a1a, 4px 0 0 #071a1a, 0 -4px 0 #071a1a";
  return (
    <div style={{ position: "absolute", top: 200, width: W, textAlign: "center", fontFamily: SILK, fontWeight: 700, transform: `scale(${0.8 + 0.2 * step})`, opacity: step }}>
      <div style={{ fontSize: 112, color: "#ffffff", textShadow: sh, lineHeight: "124px" }}>WHEN YOU</div>
      {lines.map((l, i) => <div key={i} style={{ fontSize: fs, color: "#ff3d3d", textShadow: sh, lineHeight: `${fs + 12}px` }}>{l}</div>)}
    </div>
  );
};

const EndCard: React.FC<{ t: number; end: Episode["end"] }> = ({ t, end }) => {
  const T0 = end.t0;
  const v = seg(t, T0, T0 + 0.6);
  if (v <= 0) return null;
  const line = (k: number) => ({ opacity: seg(t, T0 + 0.4 + k * 0.45, T0 + 0.7 + k * 0.45), transform: `translateY(${(1 - eo(seg(t, T0 + 0.4 + k * 0.45, T0 + 0.8 + k * 0.45))) * 30}px)` });
  const colors = ["#ffffff", "#47e6d0", "#ffd43c", "#ffffff"];
  return (
    <AbsoluteFill style={{ background: `rgba(6,22,22,${0.88 * v})`, justifyContent: "center", alignItems: "center", padding: 80, boxSizing: "border-box" }}>
      <div style={{ border: "6px solid #ffffff", boxShadow: "12px 12px 0 rgba(0,0,0,0.5)", background: "#0d2627", padding: "56px 52px", width: 900, boxSizing: "border-box", opacity: v }}>
        <div style={{ ...line(0), fontFamily: SILK, fontWeight: 700, fontSize: end.title.length > 22 ? 60 : 72, lineHeight: end.title.length > 22 ? "70px" : "82px", color: "#ff3d3d" }}>{end.title}</div>
        {end.lines.map((l, i) => <div key={i} style={{ ...line(i + 1), fontFamily: PIXF, fontWeight: i === end.lines.length - 1 && end.lines.length > 2 ? 600 : 400, fontSize: 48, lineHeight: "60px", color: colors[i % colors.length], marginTop: i ? 18 : 36 }}>{l}</div>)}
        <div style={{ ...line(end.lines.length + 1), fontFamily: PIXF, fontSize: 36, lineHeight: "46px", color: "#b4c3c4", marginTop: 40, fontVariantLigatures: "none" }}>{end.note || "For education only. Not medical advice."}</div>
      </div>
    </AbsoluteFill>
  );
};

// vitals monitor (top-left, after the hook): ECG from the heart beats + the keys the beat shows
const keyAt = (keys: [number, number | string][] | undefined, t: number): number | string | null => {
  if (!keys || !keys.length) return null;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; return typeof a[1] === "number" && typeof b[1] === "number" ? a[1] + (b[1] - a[1]) * (t - a[0]) / Math.max(1e-6, b[0] - a[0]) : (t - a[0] < (b[0] - a[0]) / 2 ? a[1] : b[1]); }
  return keys[keys.length - 1][1];
};
const Monitor: React.FC<{ t: number; ep: Episode; beats: number[]; hookEnd: number }> = ({ t, ep, beats, hookEnd }) => {
  const mon = ep.mon;
  if (!mon) return null;
  const win = mon.show.find(([a, b]) => t >= a - 0.4 && t <= b + 0.4);
  if (!win) return null;
  const vis = Math.min(seg(t, Math.max(win[0], hookEnd), Math.max(win[0], hookEnd) + 0.4), 1 - seg(t, win[1], win[1] + 0.4));
  if (vis <= 0) return null;
  const hr = Number(keyAt(mon.keys.hr ?? ep.hr, t) ?? 72);
  const ecg = (x: number) => { let v = 0; for (const b of beats) { const d = x - b; if (d < -0.3 || d > 0.5) continue; v += 0.12 * Math.exp(-(((d + 0.16) / 0.03) ** 2)) - 0.15 * Math.exp(-(((d + 0.02) / 0.008) ** 2)) + Math.exp(-((d / 0.011) ** 2)) - 0.3 * Math.exp(-(((d - 0.025) / 0.01) ** 2)) + 0.25 * Math.exp(-(((d - 0.25) / 0.05) ** 2)); } return v; };
  const pts: string[] = [];
  for (let x = 0; x <= 280; x += 3) pts.push(`${x},${58 - ecg(t - 2.4 + (x / 280) * 2.4) * 44}`);
  const fields = win[2].filter((k) => k !== "hr");
  const val = (k: string) => {
    const v = keyAt(mon.keys[k], t);
    if (v === null) return null;
    if (k === "spo2") { const n = Math.round(Number(v)); return { label: "SPO2", text: `${n}%`, warn: n < 92 }; }
    if (k === "temp") { const c = Number(v); return { label: "TEMP", text: `${c.toFixed(1)}°C`, sub: `${(c * 1.8 + 32).toFixed(1)}°F`, warn: c >= 38 || c < 35.5 }; }
    if (k === "glucose") { const g = Math.round(Number(v)); return { label: "SUGAR", text: `${g}`, sub: "mg/dL", warn: g > 180 || g < 70 }; }
    if (k === "bp") return { label: "BP", text: String(v), warn: false };
    return null;
  };
  const hrWarn = hr > 120 || hr < 50;
  const beatOn = beats.some((b) => t >= b && t - b < 0.15);
  return (
    <div style={{ position: "absolute", left: 40, top: 96, transform: `translateX(${(1 - eo(vis)) * -620}px)`, opacity: vis, background: "rgba(4,18,18,0.86)", border: "4px solid #ffffff", boxShadow: "8px 8px 0 rgba(0,0,0,0.45)", padding: "14px 18px", display: "flex", gap: 20, alignItems: "center", fontFamily: SILK, color: "#ffffff" }}>
      <svg width={280} height={86} style={{ display: "block" }}>
        {[0, 1, 2, 3].map((i) => <line key={i} x1={0} x2={280} y1={10 + i * 22} y2={10 + i * 22} stroke="#0e2a26" strokeWidth={2} />)}
        <polyline points={pts.join(" ")} fill="none" stroke={hrWarn ? "#ffd43c" : "#3be27c"} strokeWidth={4} strokeLinejoin="round" />
      </svg>
      <div style={{ lineHeight: 1 }}>
        <div style={{ fontSize: 22, color: "#86aab6" }}>HR <span style={{ color: beatOn ? "#ff3d3d" : "#7b2a2a" }}>&#9632;</span></div>
        <div style={{ fontSize: 56, fontWeight: 700, color: hrWarn ? "#ffd43c" : "#3be27c" }}>{Math.round(hr)}</div>
      </div>
      {fields.map((k) => { const f = val(k); return f ? (
        <div key={k} style={{ lineHeight: 1 }}>
          <div style={{ fontSize: 22, color: "#86aab6" }}>{f.label}</div>
          <div style={{ fontSize: 44, fontWeight: 700, color: f.warn ? "#ff3d3d" : "#ffffff", marginTop: 4 }}>{f.text}</div>
          {"sub" in f && f.sub ? <div style={{ fontSize: 18, color: "#86aab6", marginTop: 4 }}>{f.sub}</div> : null}
        </div>) : null; })}
    </div>
  );
};

const SLOT_Y: Record<string, number> = { top: 420, upper: 660, lower: 1170, bottom: 1390 };
const CHAR_W = 44 * 0.76; // a little wider than LabelLayer's own estimate so long words never touch the border

const Stage: React.FC<{ t: number; world: ReturnType<typeof buildInside> }> = ({ t, world }) => {
  const { gl, scene, camera, size } = useThree();
  const tRef = useRef(t);
  tRef.current = t;
  useMemo(() => { setupRenderer(gl, scene); scene.add(world.root); }, [gl, scene, world]);
  const composer = useMemo(() => makeComposer(gl, scene, camera, size.width, size.height, false), [gl, scene, camera, size.width, size.height]);
  useFrame(() => {
    const tt = tRef.current;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = FOV; cam.aspect = W / H; cam.near = 0.1; cam.far = 400; cam.updateProjectionMatrix();
    const r = world.update(tt, scene, gl, cam);
    composer.grade.uniforms.uTime.value = tt;
    (composer.grade.uniforms.uTint.value as THREE.Vector3).set(r.tint.warm, r.tint.cold, r.tint.red);
    composer.c.render();
  }, 1);
  return null;
};

export const Inside3D: React.FC<Inside3DProps> = ({ audio, ep }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const key = JSON.stringify(ep);
  const world = useMemo(() => buildInside(makeTexturesOnce(), makeMaterialsOnce(), false, ep), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const beats = useMemo(() => heartBeats(ep.hr, ep.total + 1).beats, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const hookEnd = Math.min(4.2, ep.beats[0] ? ep.beats[0].t1 : 4);
  const labels: Label[] = useMemo(() => ep.beats.flatMap((b) => (b.labels ?? []).map((l, i) => {
    const a = world.anchors[l.anchor];
    const at = (tt: number): P => (a ? world.cam.project(a.pos, tt) : [W / 2, H / 2]);
    const bw = Math.max(...l.lines.map((s) => s.length)) * CHAR_W + 36;
    const mid = (l.t0 + l.t1) / 2;
    const ax = at(mid)[0];
    const slot = l.slot ?? (i % 2 ? "bottom" : "top");
    const x = ax >= W / 2 ? Math.max(40, W - bw - 50) : 50;
    return { t0: l.t0, t1: l.t1, lines: l.lines, at, box: [x, SLOT_Y[slot] ?? 420] as P, count: l.count };
  })), [key, world]); // eslint-disable-line react-hooks/exhaustive-deps
  // a short dip to black on every cut between spaces (body ↔ station)
  let dip = 0;
  for (let i = 1; i < ep.beats.length; i++) {
    const sa = world.anchors[ep.beats[i - 1].cam.target]?.space, sb = world.anchors[ep.beats[i].cam.target]?.space;
    if (sa !== sb) { const d = t - ep.beats[i].t0; if (d > -0.22 && d < 0.3) dip = Math.max(dip, d < 0 ? 1 + d / 0.22 : 1 - d / 0.3); }
  }
  return (
    <AbsoluteFill style={{ backgroundColor: "#071415" }}>
      <ThreeCanvas width={W} height={H} dpr={1} gl={{ antialias: true, preserveDrawingBuffer: true }} camera={{ fov: FOV, near: 0.1, far: 400 }}>
        <Stage t={t} world={world} />
      </ThreeCanvas>
      <AbsoluteFill style={{ background: "#020606", opacity: Math.max(0, Math.min(1, dip)) * 0.92 }} />
      <LabelLayer t={t} proj={(p) => p} labels={labels} cw={CHAR_W} />
      <Monitor t={t} ep={ep} beats={beats} hookEnd={hookEnd} />
      <Hook t={t} title={ep.title} end={hookEnd} />
      <EndCard t={t} end={ep.end} />
      <div style={{ position: "absolute", right: 36, bottom: 44, fontFamily: SILK, fontSize: 30, color: "rgba(255,255,255,0.55)", textShadow: "3px 3px 0 rgba(0,0,0,0.5)" }}>@glitchplayinside</div>
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};

// textures/materials are built once per browser tab (procedural maps take a moment)
let TX: ReturnType<typeof makeTextures> | null = null, MT: ReturnType<typeof makeMaterials> | null = null;
const makeTexturesOnce = () => (TX ??= makeTextures());
const makeMaterialsOnce = () => (MT ??= makeMaterials(makeTexturesOnce()));
