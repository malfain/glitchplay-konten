// Anatomi Pixel: a side-view pixel-art anatomy cutaway with no narration (choking + back blows + abdominal thrusts).
// The scene is drawn procedurally at a low internal resolution (WW x WH), quantised to a limited palette with ordered
// dithering, then scaled up with nearest-neighbour by a slow camera. Labels and the monitor are crisp overlays.
import { loadFont as loadSilkscreen } from "@remotion/google-fonts/Silkscreen";
import { loadFont as loadPixelify } from "@remotion/google-fonts/PixelifySans";
import { Audio } from "@remotion/media";
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { AbsoluteFill, Easing, staticFile, useCurrentFrame } from "remotion";
import { z } from "zod";

const { fontFamily: SILK } = loadSilkscreen("normal", { weights: ["400", "700"], subsets: ["latin"] });
const { fontFamily: PIXF } = loadPixelify("normal", { weights: ["400", "600"], subsets: ["latin"] });

export const anatomiSchema = z.object({ audio: z.string().nullable() });
export type AnatomiProps = z.infer<typeof anatomiSchema>;

const FPS = 30;
export const ANATOMI_SECONDS = 43;
export const ANATOMI_FRAMES = ANATOMI_SECONDS * FPS;
const W = 1080;
const H = 1920;
const WW = 360;
const WH = 600;

export type P = [number, number];

// ---------- palette (everything in the world canvas is snapped to these) ----------
export const C = {
  bg0: "#081a1b", bg1: "#0d2627", bg2: "#123334", bg3: "#19423f", bg4: "#225653", bg5: "#2f716b", bg6: "#4e958b",
  fl0: "#6f9690", fl1: "#a9c6bd", fl2: "#dfece6",
  mt0: "#3f4d50", mt1: "#71838a", mt2: "#b4c3c4",
  out: "#1a080c", dk: "#330d13", m1: "#52131c", m2: "#781c27", m3: "#9d2832", m4: "#c43e44", m5: "#e06a66", m6: "#f29f95", m7: "#fbd3c6",
  sk0: "#5a2c20", sk1: "#8a4a33", sk2: "#b9724f", sk3: "#da9b75", sk4: "#f0c19c",
  ft0: "#cfa54f", ft1: "#ecd389",
  bn0: "#957d5c", bn1: "#c9b289", bn2: "#eee0c0",
  air: "#0b0305", disc: "#86aab6",
  teal: "#47e6d0", tealD: "#1c9a8d", white: "#ffffff",
  hr0: "#20150e", hr1: "#3d281b",
  fd0: "#4a2a15", fd1: "#7a4824", fd2: "#ab703e", fd3: "#dba566",
  sc0: "#0e504c", sc1: "#19746c", sc2: "#2c9c8d",
  red: "#ff3d3d", yel: "#ffd43c", grn: "#3be27c",
};
const PAL: number[][] = Object.values(C).map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
let LUT: Uint8Array | null = null;
const lut = () => {
  if (LUT) return LUT;
  const L = new Uint8Array(32768);
  for (let r = 0; r < 32; r++) for (let g = 0; g < 32; g++) for (let b = 0; b < 32; b++) {
    const R = r * 8 + 4, G = g * 8 + 4, B = b * 8 + 4;
    let best = 0, bd = 1e9;
    for (let i = 0; i < PAL.length; i++) {
      const dr = R - PAL[i][0], dg = G - PAL[i][1], db = B - PAL[i][2];
      const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
      if (d < bd) { bd = d; best = i; }
    }
    L[(r << 10) | (g << 5) | b] = best;
  }
  LUT = L;
  return L;
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const quantize = (ctx: CanvasRenderingContext2D) => {
  const img = ctx.getImageData(0, 0, WW, WH);
  const d = img.data, L = lut();
  for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
    const i = (y * WW + x) * 4;
    const o = (BAYER[((y & 3) << 2) | (x & 3)] / 16 - 0.47) * 22;
    const r = Math.max(0, Math.min(255, d[i] + o)) >> 3, g = Math.max(0, Math.min(255, d[i + 1] + o)) >> 3, b = Math.max(0, Math.min(255, d[i + 2] + o)) >> 3;
    const c = PAL[L[(r << 10) | (g << 5) | b]];
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
};

// ---------- timing ----------
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const io = Easing.inOut(Easing.cubic);
export const eo = Easing.out(Easing.cubic);
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
export const lp = (a: P, b: P, u: number): P => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];

export const BLOWS = [19.6, 20.6, 21.6, 22.6, 23.6];
export const THRUSTS = [27.0, 28.1, 29.2, 30.3, 31.4];
export const LODGE = 8.4;
export const EXPEL = 31.4;
export const BREATH = 32.6;
export const END = 37.0;

// heart rate (bpm) keys: the audio mix (monitor beeps) uses the same table and integration
const BPM: P[] = [[0, 78], [10, 80], [13, 104], [17.5, 128], [31.4, 132], [33.5, 108], [37, 84], [43, 80]];
export const bpmAt = (t: number) => {
  for (let i = 1; i < BPM.length; i++) if (t <= BPM[i][0]) return BPM[i - 1][1] + (BPM[i][1] - BPM[i - 1][1]) * (t - BPM[i - 1][0]) / (BPM[i][0] - BPM[i - 1][0]);
  return BPM[BPM.length - 1][1];
};
export const BEATS: number[] = (() => {
  const out: number[] = [];
  let ph = 0.7;
  for (let i = 0; i < ANATOMI_SECONDS * 600; i++) {
    const t = i / 600;
    ph += bpmAt(t) / 60 / 600;
    if (ph >= 1) { ph -= 1; out.push(t); }
  }
  return out;
})();
export const spo2At = (t: number) => {
  if (t < 10.5) return 98;
  if (t < 14.5) return lerp(98, 85, io(seg(t, 10.5, 14.5)));
  if (t < 18) return lerp(85, 75, io(seg(t, 14.5, 18)));
  if (t < 32.8) return 75 + Math.round(Math.sin(t * 1.7));
  return lerp(75, 98, io(seg(t, 32.8, 36)));
};

// impulse right after an event (0..1)
const pulse = (t: number, times: number[], w = 0.13) => {
  let m = 0;
  for (const b of times) { const x = (t - b) / w; if (x > -0.6 && x < 4) m = Math.max(m, x < 0 ? Math.exp(-x * x * 8) : Math.exp(-x * x * 0.5)); }
  return m;
};
export const thrustP = (t: number) => pulse(t, THRUSTS.map((x) => x - 0.05), 0.14);
export const blowP = (t: number) => pulse(t, BLOWS, 0.09);

export const leanAt = (t: number) => (16 * io(seg(t, 18.2, 19.1)) * (1 - io(seg(t, 24.2, 25.0))) + 2.2 * blowP(t)) * Math.PI / 180;
export const PIVOT: P = [176, 440];
export const xf = (p: P, a: number): P => {
  const x = p[0] - PIVOT[0], y = p[1] - PIVOT[1];
  return [PIVOT[0] + x * Math.cos(a) - y * Math.sin(a), PIVOT[1] + x * Math.sin(a) + y * Math.cos(a)];
};

// breathing: 0 = empty, 1 = full
export const breathAt = (t: number) => {
  const cyc = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 3.4);
  if (t < LODGE) return cyc;
  if (t < BREATH) {
    const fade = lerp(cyc, 0.12, io(seg(t, LODGE, LODGE + 1.2)));
    return fade + 0.05 * Math.max(0, Math.sin(t * 9)) * (t > 11 && t < 18 ? 1 : 0); // small, failed attempts
  }
  const deep = io(seg(t, BREATH, BREATH + 1.3));
  const after = 0.5 - 0.5 * Math.cos((2 * Math.PI * (t - BREATH - 1.3)) / 3.4 + Math.PI);
  return t < BREATH + 1.3 ? lerp(0.12, 1.15, deep) : lerp(1.15, after, io(seg(t, BREATH + 1.3, BREATH + 2.6)));
};
export const diaOffset = (t: number) => (breathAt(t) - 0.5) * 9 - 13 * thrustP(t);

// food path
export const baksoAt = (t: number): { p: P; vis: number; spin: number } => {
  const spin = t * 2.2;
  if (t < 0.3) return { p: [262, 92], vis: 0, spin };
  if (t < 1.8) { const u = io(seg(t, 0.3, 1.8)); const p = lp([262, 92], [204, 110], u); p[1] -= 14 * Math.sin(Math.PI * u); return { p, vis: seg(t, 0.3, 0.5), spin: spin * 3 }; }
  if (t < 2.4) return { p: lp([204, 110], [188, 109], eo(seg(t, 1.8, 2.4))), vis: 1, spin };
  if (t < 4.6) return { p: [188 + Math.sin(t * 9) * 0.8, 109 + Math.abs(Math.sin(t * 6)) * 0.8], vis: 1, spin };
  if (t < 6.4) return { p: lp([188, 109], [163, 121], io(seg(t, 4.6, 6.4))), vis: 1, spin };
  if (t < 7.3) return { p: lp([163, 121], [162, 139], io(seg(t, 6.4, 7.3))), vis: 1, spin };
  if (t < LODGE) {
    const u = io(seg(t, 7.3, LODGE));
    return { p: u < 0.5 ? lp([162, 139], [169, 153], u * 2) : lp([169, 153], [175, 167], u * 2 - 1), vis: 1, spin };
  }
  if (t < EXPEL) {
    const up = THRUSTS.filter((x) => t > x).length * 0.7;
    return { p: [175 + Math.sin(t * 40) * 0.4 * blowP(t), 167 - 1.6 * blowP(t) - 2.5 * thrustP(t) - up], vis: 1, spin };
  }
  if (t < 31.75) { const u = io(seg(t, EXPEL, 31.75)); return { p: u < 0.5 ? lp([175, 164], [166, 148], u * 2) : lp([166, 148], [163, 128], u * 2 - 1), vis: 1, spin: spin * 4 }; }
  if (t < 32.05) { const u = seg(t, 31.75, 32.05); return { p: u < 0.5 ? lp([163, 128], [176, 112], u * 2) : lp([176, 112], [206, 110], u * 2 - 1), vis: 1, spin: spin * 4 }; }
  const u = seg(t, 32.05, 33.1);
  return { p: [206 + 120 * u, 110 - 70 * u + 110 * u * u], vis: 1 - seg(t, 32.9, 33.1), spin: spin * 6 };
};

export const epiglottisAt = (t: number) => io(seg(t, 8.1, 8.8)) * (1 - io(seg(t, 9.6, 10.4)));
export const handsAt = (t: number) => io(seg(t, 13.2, 14.1)) * (1 - io(seg(t, 17.6, 18.3)));

// ---------- camera ----------
const CAM: [number, number, number, number][] = [
  [0, 196, 108, 9.0], [3.8, 192, 112, 8.6], [5.2, 180, 126, 7.6], [7.6, 172, 148, 7.2], [10.4, 175, 163, 6.6],
  [12.2, 182, 212, 4.4], [17.6, 182, 214, 4.4], [19.2, 196, 214, 4.0], [24.4, 196, 214, 4.0], [25.8, 196, 282, 4.0],
  [31.0, 196, 274, 4.0], [31.7, 202, 196, 3.9], [34.0, 192, 206, 4.3], [37.0, 186, 236, 3.7], [43, 186, 240, 3.6],
];
export type Cam = { cx: number; cy: number; s: number };
export const camAt = (t: number): Cam => {
  let i = 1;
  while (i < CAM.length - 1 && t > CAM[i][0]) i++;
  const a = CAM[i - 1], b = CAM[i];
  const u = io(seg(t, a[0], b[0]));
  const s = lerp(a[3], b[3], u);
  let cx = lerp(a[1], b[1], u), cy = lerp(a[2], b[2], u);
  const hx = W / 2 / s, hy = H / 2 / s;
  cx = Math.max(hx, Math.min(WW - hx, cx));
  cy = Math.max(hy, Math.min(WH - hy, cy));
  const sh = 1.6 * blowP(t) + 1.4 * thrustP(t);
  cx += Math.sin(t * 93) * sh * 0.6;
  cy += Math.cos(t * 71) * sh * 0.6;
  return { cx, cy, s };
};
const toScreen = (p: P, c: Cam): P => [(p[0] - c.cx) * c.s + W / 2, (p[1] - c.cy) * c.s + H / 2];

// ---------- drawing helpers ----------
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const path = (ctx: CanvasRenderingContext2D, pts: P[], closed = true) => {
  ctx.beginPath();
  const n = pts.length;
  if (closed) {
    const m0 = mid(pts[n - 1], pts[0]);
    ctx.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) { const m = mid(pts[i], pts[(i + 1) % n]); ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
    ctx.closePath();
  } else {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n - 1; i++) { const m = mid(pts[i], pts[i + 1]); ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
    ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
  }
};
const grad = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: string[]) => {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
};
const tube = (ctx: CanvasRenderingContext2D, pts: P[], layers: [number, string][]) => {
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const [w, c] of layers) { ctx.lineWidth = w; ctx.strokeStyle = c; path(ctx, pts, false); ctx.stroke(); }
};
const organ = (ctx: CanvasRenderingContext2D, pts: P[], fill: CanvasGradient | string, hl?: string) => {
  path(ctx, pts); ctx.fillStyle = fill; ctx.fill();
  if (hl) {
    ctx.save(); path(ctx, pts); ctx.clip();
    ctx.translate(-1.5, -1.5); ctx.lineWidth = 1.5; ctx.strokeStyle = hl; path(ctx, pts); ctx.stroke();
    ctx.restore();
  }
  ctx.lineWidth = 1; ctx.strokeStyle = C.out; path(ctx, pts); ctx.stroke();
};
export const rnd = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

// ---------- the patient (facing right) ----------
export const BODY: P[] = [
  [160, 36], [180, 39], [195, 47], [203, 60], [206, 73], [205, 82], [209, 88], [215, 95], [215, 99], [210, 101], [208, 104], [211, 108],
  [207, 112], [211, 116], [206, 121], [206, 128], [203, 135], [196, 139], [186, 141], [182, 146], [184, 153], [188, 161], [187, 170], [190, 180],
  [197, 187], [212, 194], [223, 205], [228, 222], [229, 242], [226, 259], [228, 278], [232, 298], [234, 318], [233, 334], [230, 352], [226, 375],
  [222, 400], [223, 430], [225, 470], [226, 640], [128, 640], [127, 470], [121, 430], [119, 405], [124, 380], [133, 352], [131, 322], [123, 292],
  [118, 262], [118, 232], [121, 206], [128, 186], [134, 166], [132, 150], [124, 136], [116, 118], [113, 96], [117, 72], [128, 52], [143, 40],
];
export const CUT: P[] = [[0, -10], [WW, -10], [WW, 90], [216, 90], [196, 92], [176, 94], [150, 96], [112, 98], [0, 98]];
export const spineX = (y: number) => {
  const k: P[] = [[96, 151], [140, 148], [185, 145], [230, 140], [290, 143], [350, 154], [420, 152], [640, 150]];
  for (let i = 1; i < k.length; i++) if (y <= k[i][0]) return lerp(k[i - 1][1], k[i][1], (y - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
  return 146;
};

const drawBackground = (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = grad(ctx, 0, 0, 0, WH, [C.bg3, C.bg2, C.bg2, C.bg1]);
  ctx.fillRect(0, 0, WW, WH);
  const g = ctx.createRadialGradient(150, 120, 10, 150, 120, 260);
  g.addColorStop(0, "rgba(78,149,139,0.55)"); g.addColorStop(1, "rgba(78,149,139,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, WW, WH);
  // wall panels
  ctx.fillStyle = C.bg1;
  for (const x of [70, 250]) ctx.fillRect(x, 0, 1, 330);
  // wall rail
  ctx.fillStyle = C.bg4; ctx.fillRect(0, 326, WW, 12);
  ctx.fillStyle = C.bg6; ctx.fillRect(0, 326, WW, 2);
  ctx.fillStyle = C.bg0; ctx.fillRect(0, 338, WW, 2);
  // gas / outlet panel
  ctx.fillStyle = C.mt0; ctx.fillRect(14, 286, 92, 14);
  ctx.fillStyle = C.mt1; ctx.fillRect(14, 286, 92, 2);
  [[22, C.grn], [32, C.yel], [42, C.mt2]].forEach(([x, c]) => { ctx.fillStyle = c as string; ctx.fillRect(x as number, 291, 4, 4); });
  ctx.fillStyle = C.bg0; for (const x of [62, 74, 86]) ctx.fillRect(x, 290, 8, 6);
  // IV pole
  ctx.fillStyle = C.mt1; ctx.fillRect(48, 24, 2, 520);
  ctx.fillStyle = C.mt2; ctx.fillRect(40, 24, 18, 2);
  ctx.fillStyle = "rgba(223,236,230,0.8)"; ctx.fillRect(42, 30, 12, 26);
  ctx.strokeStyle = C.mt2; ctx.lineWidth = 1; ctx.strokeRect(42.5, 30.5, 11, 25);
  ctx.fillStyle = C.fl1; ctx.fillRect(47, 56, 2, 8);
  ctx.strokeStyle = C.mt2; ctx.beginPath(); ctx.moveTo(48, 64); ctx.quadraticCurveTo(30, 260, 60, 600); ctx.stroke();
  // curtain
  for (let x = 286; x < WW; x += 8) {
    ctx.fillStyle = grad(ctx, x, 0, x + 8, 0, [C.bg3, C.bg5, C.bg4, C.bg2]);
    ctx.fillRect(x, 10, 8, 500 + ((x * 7) % 11));
  }
  ctx.fillStyle = C.mt1; ctx.fillRect(280, 6, WW - 280, 3);
  // floor
  ctx.fillStyle = grad(ctx, 0, 520, 0, WH, [C.fl0, C.fl1, C.fl0]);
  ctx.fillRect(0, 520, WW, WH - 520);
  ctx.fillStyle = C.bg0; ctx.fillRect(0, 518, WW, 3);
  // patient's soft shadow on the wall
  ctx.save(); ctx.translate(10, 6); ctx.globalAlpha = 0.35; path(ctx, BODY); ctx.fillStyle = C.bg0; ctx.fill(); ctx.restore();
};

const drawBodyLayers = (ctx: CanvasRenderingContext2D) => {
  ctx.save();
  path(ctx, BODY); ctx.clip();
  ctx.fillStyle = grad(ctx, 120, 0, 230, 0, [C.dk, C.m1, C.dk]);
  ctx.fillRect(0, 0, WW, WH);
  const layers: [number, string, number[]][] = [
    [20, C.m2, []], [18, C.m3, [2, 1]], [16, C.m2, []], [14, C.m4, [1, 3]], [12, C.m2, []], [10, C.ft0, []], [8, C.ft1, [2, 2]], [6, C.ft0, []], [4, C.sk2, []], [2, C.sk3, []],
  ];
  ctx.lineJoin = "round";
  for (const [w, c, d] of layers) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.setLineDash(d); path(ctx, BODY); ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.restore();
};

const drawSpine = (ctx: CanvasRenderingContext2D) => {
  // spinal cord
  const cord: P[] = [];
  for (let y = 96; y < 640; y += 8) cord.push([spineX(y) - 9, y]);
  tube(ctx, cord, [[3, C.out], [2, C.ft1]]);
  for (let y = 100; y < 640; y += 10) {
    const cx = spineX(y + 4);
    const big = y > 190 ? 1 : 0;
    ctx.fillStyle = C.out; ctx.fillRect(Math.round(cx - 6 - big), y - 1, 12 + big * 2, 10);
    ctx.fillStyle = grad(ctx, cx - 6, y, cx + 6, y + 8, [C.bn2, C.bn1, C.bn0]);
    ctx.fillRect(Math.round(cx - 5 - big), y, 10 + big * 2, 7);
    ctx.fillStyle = C.disc; ctx.fillRect(Math.round(cx - 5 - big), y + 8, 10 + big * 2, 2);
    ctx.fillStyle = C.bn1; ctx.fillRect(Math.round(cx - 15), y + 2, 4, 4);
    ctx.fillStyle = C.bn0; ctx.fillRect(Math.round(cx - 15), y + 5, 4, 1);
  }
};

export const lungPts = (t: number): P[] => {
  const b = breathAt(t), dd = diaOffset(t);
  const sx = 1 + 0.035 * (b - 0.5) - 0.03 * thrustP(t);
  const base: [number, number, number][] = [
    [176, 180, 0], [190, 185, 0], [204, 193, 0], [214, 207, 0.1], [219, 225, 0.3], [218, 244, 0.6], [215, 258, 1], [204, 254, 1], [190, 250, 1],
    [175, 256, 1], [162, 268, 1], [152, 288, 0.8], [146, 272, 0.4], [146, 250, 0.2], [148, 225, 0], [153, 204, 0], [163, 189, 0],
  ];
  return base.map(([x, y, w]) => [183 + (x - 183) * sx, y + dd * w]);
};
const drawLung = (ctx: CanvasRenderingContext2D, t: number) => {
  const pts = lungPts(t);
  organ(ctx, pts, grad(ctx, 160, 185, 215, 285, [C.m7, C.m6, C.m5, C.m4]), C.white);
  ctx.save(); path(ctx, pts); ctx.clip();
  const r = rnd(7);
  for (let i = 0; i < 260; i++) { ctx.fillStyle = r() < 0.6 ? C.m5 : C.m7; ctx.fillRect(Math.round(145 + r() * 76), Math.round(180 + r() * 110), 1, 1); }
  // bronchial tree
  const tree = (x: number, y: number, a: number, len: number, d: number) => {
    if (d > 4) return;
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    ctx.lineWidth = Math.max(1, 3 - d * 0.6); ctx.strokeStyle = d < 2 ? C.m3 : C.m4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    tree(x2, y2, a - 0.45, len * 0.72, d + 1); tree(x2, y2, a + 0.5, len * 0.7, d + 1);
  };
  tree(168, 236, -0.6, 14, 0); tree(168, 236, 1.9, 13, 1); tree(168, 236, 0.9, 14, 0);
  ctx.restore();
};

const drawRibs = (ctx: CanvasRenderingContext2D) => {
  ctx.save(); ctx.globalAlpha = 0.32; ctx.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const y0 = 190 + i * 12;
    ctx.lineWidth = 3; ctx.strokeStyle = C.bn0;
    ctx.beginPath(); ctx.moveTo(132, y0); ctx.quadraticCurveTo(176, y0 - 10, 215, y0 + 20); ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = C.bn2;
    ctx.beginPath(); ctx.moveTo(132, y0 - 1); ctx.quadraticCurveTo(176, y0 - 11, 215, y0 + 19); ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < 9; i++) { // rib sections in the back wall
    const y = 192 + i * 12;
    ctx.fillStyle = C.out; ctx.beginPath(); ctx.ellipse(130, y, 3.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.bn1; ctx.beginPath(); ctx.ellipse(130, y, 2.5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  }
};

const drawGut = (ctx: CanvasRenderingContext2D, t: number) => {
  const dd = diaOffset(t);
  // liver hint under the dome (front)
  organ(ctx, [[196, 258 + dd], [214, 262 + dd], [222, 272], [220, 290], [206, 284], [194, 272]], grad(ctx, 196, 258, 222, 292, [C.m3, C.m2, C.m1]), C.m4);
  const st: P[] = [[170, 268 + dd * 0.6], [181, 262 + dd * 0.8], [196, 266 + dd * 0.6], [206, 276], [212, 290], [208, 304], [195, 309], [183, 304], [177, 292], [173, 280]];
  organ(ctx, st, grad(ctx, 175, 262, 210, 310, [C.m6, C.m5, C.m4]), C.m7);
  ctx.save(); path(ctx, st); ctx.clip(); ctx.strokeStyle = C.m4; ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(178, 272 + i * 6); ctx.quadraticCurveTo(193, 266 + i * 6, 210, 276 + i * 6); ctx.stroke(); }
  ctx.restore();
  // intestines
  const area: P[] = [[150, 306], [180, 310], [214, 306], [226, 330], [222, 372], [214, 400], [176, 404], [150, 396], [146, 350]];
  ctx.save(); path(ctx, area); ctx.clip();
  ctx.fillStyle = C.m2; ctx.fillRect(140, 300, 100, 110);
  const r = rnd(11);
  ctx.lineCap = "round";
  for (let i = 0; i < 34; i++) {
    const cx = 160 + r() * 56, cy = 324 + r() * 70, rr = 4 + r() * 3, a0 = r() * 6.3;
    for (const [w, c] of [[8, C.out], [6, C.m5], [3, C.m6], [1, C.m7]] as [number, string][]) {
      ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a0 + Math.PI * 1.3); ctx.stroke();
    }
  }
  tube(ctx, [[156, 398], [151, 352], [158, 316], [190, 311], [220, 318], [225, 352], [219, 398]], [[13, C.out], [11, C.m3], [7, C.m4], [2, C.m5]]);
  ctx.fillStyle = C.out;
  for (let y = 326; y < 396; y += 9) { ctx.fillRect(147, y, 9, 1); ctx.fillRect(219, y, 9, 1); }
  for (let x = 166; x < 214; x += 9) ctx.fillRect(x, 306, 1, 10);
  ctx.restore();
  ctx.lineWidth = 1; ctx.strokeStyle = C.out; path(ctx, area); ctx.stroke();
  // pelvis + femur
  organ(ctx, [[134, 410], [160, 404], [170, 420], [158, 446], [136, 440]], grad(ctx, 134, 404, 170, 446, [C.bn2, C.bn1, C.bn0]), C.bn2);
  ctx.fillStyle = C.out; ctx.fillRect(166, 450, 18, 200);
  ctx.fillStyle = grad(ctx, 167, 0, 183, 0, [C.bn2, C.bn1, C.bn0]); ctx.fillRect(167, 451, 16, 200);
  ctx.fillStyle = C.m3; ctx.fillRect(172, 462, 6, 190);
  ctx.fillStyle = C.out; ctx.beginPath(); ctx.ellipse(175, 448, 11, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.bn1; ctx.beginPath(); ctx.ellipse(175, 448, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.bn2; ctx.fillRect(170, 443, 4, 3);
};

const drawDiaphragm = (ctx: CanvasRenderingContext2D, t: number) => {
  const dd = diaOffset(t);
  const k: [number, number, number][] = [[224, 262, 0], [208, 254, 0.7], [190, 251, 1], [172, 257, 1], [158, 272, 0.7], [147, 292, 0.3], [138, 304, 0]];
  const top: P[] = k.map(([x, y, w]): P => [x, y + dd * w]);
  const bot: P[] = k.map(([x, y, w]): P => [x, y + dd * w + 2 + 4 * Math.min(1, w * 1.4)]).reverse();
  const sheet = [...top, ...bot];
  ctx.beginPath(); sheet.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
  ctx.fillStyle = grad(ctx, 0, 246, 0, 262, [C.m4, C.m3, C.m2]); ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = C.out; ctx.stroke();
  ctx.save(); ctx.clip(); ctx.strokeStyle = C.m5; ctx.lineWidth = 1;
  for (let x = 140; x < 226; x += 4) { ctx.beginPath(); ctx.moveTo(x, 240); ctx.lineTo(x + 3, 320); ctx.stroke(); }
  ctx.restore();
};

const drawHeartVessels = (ctx: CanvasRenderingContext2D, t: number) => {
  // descending aorta + arch
  const ao: P[] = [[195, 226], [192, 210], [184, 203], [176, 204]];
  tube(ctx, ao, [[8, C.out], [6, C.m3], [3, C.m4], [1, C.m6]]);
  // heart
  const beat = BEATS.reduce((m, b) => (t >= b && t - b < 0.25 ? 1 - (t - b) / 0.25 : m), 0);
  const k = 1 + 0.06 * beat;
  ctx.save(); ctx.translate(201, 238); ctx.rotate(0.5); ctx.scale(k, k);
  ctx.fillStyle = C.out; ctx.beginPath(); ctx.ellipse(0, 0, 18, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = grad(ctx, -14, -12, 14, 14, [C.m5, C.m4, C.m3, C.m2]); ctx.beginPath(); ctx.ellipse(0, 0, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = grad(ctx, -18, -14, -4, 0, [C.m4, C.m3]); ctx.beginPath(); ctx.ellipse(-11, -8, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = C.out; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(-11, -8, 8, 6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = C.ft1; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-4, -10); ctx.quadraticCurveTo(2, 0, -2, 12); ctx.stroke();
  ctx.strokeStyle = C.m7; ctx.beginPath(); ctx.arc(-2, -3, 9, Math.PI * 1.05, Math.PI * 1.45); ctx.stroke();
  ctx.restore();
  // sternum
  ctx.fillStyle = C.out; ctx.fillRect(210, 199, 6, 62);
  ctx.fillStyle = grad(ctx, 211, 0, 215, 0, [C.bn2, C.bn1]); ctx.fillRect(211, 200, 4, 60);
  ctx.fillStyle = C.bn0; for (let y = 210; y < 258; y += 12) ctx.fillRect(211, y, 4, 1);
};

const drawAirway = (ctx: CanvasRenderingContext2D, t: number) => {
  const lodged = t >= LODGE - 0.15 && t < EXPEL + 0.15;
  const bulge = lodged ? 1.5 : 0;
  // esophagus (behind the trachea)
  const eso: P[] = [[160, 150], [159, 175], [158, 205], [159, 240], [163, 262], [172, 272]];
  tube(ctx, eso, [[11, C.out], [9, C.m3], [6, C.m4], [1, C.m1]]);
  // nasal cavity, oral cavity, pharynx (dark air spaces)
  tube(ctx, [[212, 100], [196, 99], [178, 100], [164, 103]], [[8, C.out], [6, C.air]]);
  path(ctx, [[207, 106], [190, 104], [176, 106], [168, 114], [167, 124], [174, 119], [188, 116], [204, 117]]); ctx.fillStyle = C.air; ctx.fill();
  tube(ctx, [[163, 102], [160, 116], [160, 134], [162, 148], [164, 156]], [[13, C.out], [11, C.air]]);
  // conchae (nasal shelves)
  ctx.fillStyle = C.m5; for (const [x, y] of [[198, 97], [186, 97], [192, 101]]) ctx.fillRect(x, y, 6, 1);
  // hard + soft palate
  tube(ctx, [[206, 104], [194, 103], [180, 104]], [[4, C.out], [2, C.bn1]]);
  tube(ctx, [[180, 104], [174, 107], [170, 113], [169, 116]], [[4, C.out], [3, C.m5]]);
  // teeth
  ctx.fillStyle = C.out; ctx.fillRect(204, 104, 5, 8); ctx.fillRect(203, 115, 5, 7);
  ctx.fillStyle = C.bn2; ctx.fillRect(205, 105, 3, 6); ctx.fillRect(204, 116, 3, 5);
  // mandible section
  ctx.fillStyle = C.out; ctx.beginPath(); ctx.ellipse(199, 129, 5, 7, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.bn1; ctx.beginPath(); ctx.ellipse(199, 129, 4, 6, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.bn2; ctx.fillRect(197, 125, 2, 3);
  // tongue
  const tongue: P[] = [[206, 117], [197, 114], [185, 114], [176, 118], [171, 126], [170, 136], [172, 144], [178, 147], [186, 140], [193, 132], [201, 126], [206, 122]];
  organ(ctx, tongue, grad(ctx, 175, 112, 200, 146, [C.m6, C.m5, C.m4, C.m3]), C.m7);
  ctx.strokeStyle = C.m4; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(200, 120); ctx.quadraticCurveTo(184, 120, 176, 134); ctx.stroke();
  // larynx + trachea
  const lar: P[] = [[169, 151], [172, 160], [175, 168], [177, 180], [177, 218], [172, 230], [166, 240]];
  tube(ctx, lar, [[14 + bulge, C.out], [12 + bulge, C.m5], [10 + bulge, C.m6]]);
  for (let y = 176; y <= 216; y += 4) { ctx.fillStyle = C.bn1; ctx.fillRect(171, y, 12, 2); ctx.fillStyle = C.bn2; ctx.fillRect(171, y, 12, 1); }
  tube(ctx, lar, [[6, C.dk]]);
  // thyroid cartilage (Adam's apple) + vocal folds
  organ(ctx, [[179, 152], [186, 156], [187, 166], [182, 171], [178, 164]], grad(ctx, 179, 152, 187, 171, [C.bn2, C.bn1, C.bn0]));
  ctx.fillStyle = C.m5; ctx.fillRect(171, 163, 3, 1); ctx.fillRect(176, 163, 2, 1);
  // epiglottis (open: tip up, closed: folded back over the inlet)
  const e = epiglottisAt(t);
  const tip = lp([166, 132], [160, 156], e), ctrl = lp([174, 140], [170, 146], e);
  ctx.lineCap = "round";
  for (const [w, c] of [[7, C.out], [5, C.ft1], [2, C.bn2]] as [number, string][]) {
    ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(176, 151); ctx.quadraticCurveTo(ctrl[0], ctrl[1], tip[0], tip[1]); ctx.stroke();
  }
};

export const AIR: P[] = [[214, 100], [194, 99], [170, 102], [161, 114], [160, 134], [164, 147], [170, 156], [174, 166], [177, 180], [177, 216], [172, 229], [165, 241]];
export const AIR_LEN = (() => { let s = 0; for (let i = 1; i < AIR.length; i++) s += Math.hypot(AIR[i][0] - AIR[i - 1][0], AIR[i][1] - AIR[i - 1][1]); return s; })();
export const airAt = (d: number): { p: P; a: number } => {
  for (let i = 1; i < AIR.length; i++) {
    const l = Math.hypot(AIR[i][0] - AIR[i - 1][0], AIR[i][1] - AIR[i - 1][1]);
    if (d <= l) return { p: lp(AIR[i - 1], AIR[i], d / l), a: Math.atan2(AIR[i][1] - AIR[i - 1][1], AIR[i][0] - AIR[i - 1][0]) };
    d -= l;
  }
  return { p: AIR[AIR.length - 1], a: Math.PI * 0.7 };
};
export const BLOCK_D = (() => { let s = 0; for (let i = 1; i <= 6; i++) s += Math.hypot(AIR[i][0] - AIR[i - 1][0], AIR[i][1] - AIR[i - 1][1]); return s + 4; })();
const chevron = (ctx: CanvasRenderingContext2D, p: P, a: number, color: string, size = 2.6) => {
  ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(a);
  ctx.lineWidth = 1.6; ctx.strokeStyle = color; ctx.lineCap = "square";
  ctx.beginPath(); ctx.moveTo(-size, -size); ctx.lineTo(0, 0); ctx.lineTo(-size, size); ctx.stroke();
  ctx.restore();
};
const drawAirflow = (ctx: CanvasRenderingContext2D, t: number) => {
  const flowOn = t < LODGE ? 1 : t > 32.4 ? seg(t, 32.4, 33.0) : 0;
  if (flowOn > 0) {
    const speed = t > 32.4 ? 46 : 30;
    ctx.globalAlpha = flowOn;
    for (let i = 0; i < 12; i++) {
      const d = (t * speed + i * (AIR_LEN / 12)) % AIR_LEN;
      const { p, a } = airAt(d);
      chevron(ctx, p, a, C.teal);
    }
    ctx.globalAlpha = 1;
  }
  if (t >= LODGE && t < EXPEL) {
    // arrows piled up and stopped above the blockage, blinking red
    const blink = Math.floor(t * 4) % 2 === 0 ? C.red : C.yel;
    const settle = seg(t, LODGE, LODGE + 0.6);
    for (let i = 1; i <= 4; i++) {
      const { p, a } = airAt(BLOCK_D - 8 - i * 7 * settle - (1 - settle) * 20);
      chevron(ctx, p, a, i === 1 ? blink : C.tealD);
    }
  }
  // pressure arrows pushing up from the lungs during thrusts
  const tp = thrustP(t);
  if (t > 26.5 && t < EXPEL + 0.5 && tp > 0.05) {
    ctx.globalAlpha = Math.min(1, tp * 1.6);
    for (let i = 0; i < 4; i++) {
      const d = BLOCK_D + 10 + i * 9 + (1 - tp) * 6;
      const { p, a } = airAt(d);
      chevron(ctx, p, a + Math.PI, C.white, 3);
    }
    for (const [x, y] of [[190, 232], [160, 250], [200, 214], [170, 270]] as P[]) {
      const dx = 177 - x, dy = 205 - y; const a = Math.atan2(dy, dx);
      chevron(ctx, [x + dx * 0.2 * tp, y + dy * 0.2 * tp], a, C.white, 3);
    }
    ctx.globalAlpha = 1;
  }
};

const drawBakso = (ctx: CanvasRenderingContext2D, t: number) => {
  const { p, vis, spin } = baksoAt(t);
  if (vis <= 0) return;
  ctx.save(); ctx.globalAlpha = vis; ctx.translate(p[0], p[1]);
  ctx.fillStyle = C.out; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = grad(ctx, -4, -4, 4, 5, [C.fd3, C.fd2, C.fd1, C.fd0]); ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(spin);
  ctx.fillStyle = C.fd0; ctx.fillRect(1, -2, 1, 1); ctx.fillRect(-3, 1, 1, 1); ctx.fillRect(2, 2, 1, 1);
  ctx.rotate(-spin);
  ctx.fillStyle = C.bn2; ctx.fillRect(-3, -3, 2, 1);
  ctx.restore();
};

const drawHeadExterior = (ctx: CanvasRenderingContext2D, t: number) => {
  ctx.save();
  path(ctx, BODY); ctx.clip();
  ctx.beginPath(); CUT.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.clip();
  const g = ctx.createRadialGradient(186, 58, 4, 168, 70, 60);
  g.addColorStop(0, C.sk4); g.addColorStop(0.45, C.sk3); g.addColorStop(1, C.sk1);
  ctx.fillStyle = g; ctx.fillRect(100, 30, 120, 70);
  // hair
  organ(ctx, [[114, 92], [116, 70], [126, 50], [142, 38], [162, 33], [182, 37], [197, 46], [201, 55], [188, 50], [170, 47], [154, 50], [143, 60], [137, 76], [132, 96]], grad(ctx, 120, 34, 190, 90, [C.hr1, C.hr0]), C.hr1);
  // ear
  ctx.fillStyle = C.out; ctx.beginPath(); ctx.ellipse(148, 84, 6, 9, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.sk2; ctx.beginPath(); ctx.ellipse(148, 84, 5, 8, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = C.sk1; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(149, 84, 3, -1.8, 1.4); ctx.stroke();
  // eye + brow: worried while choking, calm after
  const worry = seg(t, LODGE, LODGE + 0.5) * (1 - seg(t, 32.2, 33.0));
  ctx.fillStyle = C.hr0;
  ctx.save(); ctx.translate(194, 71 - worry); ctx.rotate(-0.25 * worry); ctx.fillRect(-6, 0, 12, 2); ctx.restore();
  if (worry > 0.5) {
    ctx.fillStyle = C.out; ctx.fillRect(189, 76, 10, 6);
    ctx.fillStyle = C.white; ctx.fillRect(190, 77, 8, 4);
    ctx.fillStyle = C.out; ctx.fillRect(194, 77, 3, 3);
  } else {
    const closed = t > 33 && t < 35.5;
    ctx.fillStyle = C.out; ctx.fillRect(189, closed ? 79 : 77, 10, closed ? 2 : 4);
    if (!closed) { ctx.fillStyle = C.white; ctx.fillRect(190, 78, 7, 2); ctx.fillStyle = C.out; ctx.fillRect(194, 78, 2, 2); }
    ctx.fillStyle = C.sk2; ctx.fillRect(189, 82, 9, 1);
  }
  ctx.restore();
  // raw cut edge
  ctx.save(); path(ctx, BODY); ctx.clip();
  const edge: P[] = CUT.slice(3, 8);
  tube(ctx, edge, [[3, C.m6], [1, C.m4]]);
  ctx.restore();
  // lips + nostril
  ctx.fillStyle = C.m5; ctx.fillRect(208, 107, 3, 3); ctx.fillRect(208, 114, 3, 3);
  ctx.fillStyle = C.out; ctx.fillRect(209, 101, 3, 1);
};

const skinArm = (ctx: CanvasRenderingContext2D, pts: P[], w: number) => tube(ctx, pts, [[w + 2, C.out], [w, C.sk2], [w - 4, C.sk3]]);
const drawPatientHands = (ctx: CanvasRenderingContext2D, t: number) => {
  const h = handsAt(t);
  if (h <= 0) return;
  ctx.save(); ctx.globalAlpha = Math.min(1, h * 1.5);
  const hand = lp([216, 300], [192, 167], h), elbow = lp([212, 332], [218, 256], h);
  const [hx, hy] = hand;
  tube(ctx, [[162, 204], elbow, [hx + 3, hy + 12]], [[15, C.out], [13, C.sk1], [9, C.sk2], [4, C.sk3]]);
  // far hand peeking out on the other side of the neck (in shadow)
  organ(ctx, [[hx - 2, hy + 4], [hx + 10, hy + 2], [hx + 13, hy + 10], [hx + 4, hy + 15], [hx - 3, hy + 11]], C.sk1);
  // near hand: palm on the throat, fingers wrapped around the front of the neck, thumb up under the jaw
  const palm: P[] = [[hx - 7, hy - 8], [hx + 5, hy - 11], [hx + 12, hy - 7], [hx + 12, hy + 5], [hx + 4, hy + 10], [hx - 6, hy + 7]];
  organ(ctx, palm, grad(ctx, hx - 7, hy - 11, hx + 12, hy + 10, [C.sk4, C.sk3, C.sk2]), C.sk4);
  ctx.fillStyle = C.sk1; for (let i = 0; i < 3; i++) ctx.fillRect(hx + 1, hy - 5 + i * 4, 11, 1);
  organ(ctx, [[hx - 6, hy - 7], [hx - 4, hy - 15], [hx, hy - 16], [hx + 1, hy - 9]], C.sk3);
  ctx.restore();
};

// rescuer: scrub sleeves, forearms and hands only
const sleeve = (ctx: CanvasRenderingContext2D, a: P, b: P) => {
  tube(ctx, [a, b], [[18, C.out], [16, C.sc0], [11, C.sc1], [4, C.sc2]]);
  ctx.fillStyle = C.sc2; ctx.save(); ctx.translate(b[0], b[1]); ctx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
  ctx.fillStyle = C.out; ctx.fillRect(-3, -9, 4, 18); ctx.fillStyle = C.sc2; ctx.fillRect(-2, -8, 2, 16); ctx.restore();
};
export const backHand = (t: number): { p: P; vis: number } => {
  const target = xf([127, 228], leanAt(t));
  let off = 34;
  if (t < 19.0) off = lerp(160, 34, eo(seg(t, 18.0, 19.0)));
  else if (t > 24.0) off = lerp(34, 170, io(seg(t, 24.0, 24.9)));
  else {
    const nb = BLOWS.find((b) => t <= b + 0.45) ?? BLOWS[4];
    const k = t - nb; // -1..0.45
    off = k <= 0 ? lerp(34, 0, Math.pow(seg(k, -0.45, 0), 2.2)) : lerp(0, 34, eo(seg(k, 0, 0.45)));
  }
  return { p: [target[0] - 6 - off, target[1] + 2], vis: seg(t, 18.0, 18.5) * (1 - seg(t, 24.6, 25.0)) };
};
export const fistAt = (t: number): { p: P; vis: number } => {
  const base: P = [238, 300];
  const tp = thrustP(t);
  const inX = lerp(-70, 0, eo(seg(t, 25.2, 26.3))) + lerp(0, -80, io(seg(t, 32.2, 33.0)));
  return { p: [base[0] + inX - 7 * tp, base[1] - 6 * tp], vis: seg(t, 25.2, 25.7) * (1 - seg(t, 32.5, 33.0)) };
};
const drawRescuer = (ctx: CanvasRenderingContext2D, t: number) => {
  const bh = backHand(t);
  if (bh.vis > 0) {
    ctx.save(); ctx.globalAlpha = bh.vis;
    const p = bh.p;
    sleeve(ctx, [p[0] - 120, p[1] + 110], [p[0] - 38, p[1] + 34]);
    skinArm(ctx, [[p[0] - 40, p[1] + 36], [p[0] - 8, p[1] + 6]], 11);
    // open hand, heel of the hand forward, fingers up
    ctx.fillStyle = C.out; ctx.fillRect(p[0] - 10, p[1] - 20, 15, 28);
    ctx.fillStyle = C.sk3; ctx.fillRect(p[0] - 9, p[1] - 19, 13, 26);
    ctx.fillStyle = C.sk4; ctx.fillRect(p[0] - 9, p[1] - 19, 3, 26);
    ctx.fillStyle = C.sk2; ctx.fillRect(p[0] + 1, p[1] - 2, 3, 9);
    ctx.fillStyle = C.sk1; for (let i = 0; i < 3; i++) ctx.fillRect(p[0] - 6 + i * 3, p[1] - 19, 1, 10);
    ctx.fillStyle = C.out; ctx.fillRect(p[0] - 13, p[1] - 6, 4, 7); ctx.fillStyle = C.sk3; ctx.fillRect(p[0] - 12, p[1] - 5, 2, 5);
    ctx.restore();
    const hit = blowP(t);
    if (hit > 0.25) burst(ctx, [p[0] + 4, p[1] - 4], hit, C.yel);
  }
  const f = fistAt(t);
  if (f.vis > 0) {
    ctx.save(); ctx.globalAlpha = f.vis;
    const p = f.p;
    sleeve(ctx, [p[0] - 150, p[1] + 80], [p[0] - 56, p[1] + 22]);
    skinArm(ctx, [[p[0] - 58, p[1] + 24], [p[0] - 8, p[1] + 2]], 11);
    // fist with the other hand cupped over it
    ctx.fillStyle = C.out; ctx.fillRect(p[0] - 10, p[1] - 9, 18, 17);
    ctx.fillStyle = C.sk3; ctx.fillRect(p[0] - 9, p[1] - 8, 16, 15);
    ctx.fillStyle = C.sk1; for (let i = 0; i < 3; i++) ctx.fillRect(p[0] + 2, p[1] - 6 + i * 4, 5, 1);
    ctx.fillStyle = C.sk4; ctx.fillRect(p[0] - 9, p[1] - 8, 16, 2);
    ctx.fillStyle = C.out; ctx.fillRect(p[0] - 3, p[1] + 4, 13, 9);
    ctx.fillStyle = C.sk2; ctx.fillRect(p[0] - 2, p[1] + 5, 11, 7);
    ctx.restore();
    const hit = thrustP(t);
    if (hit > 0.3 && t > 26.5) burst(ctx, [p[0] - 10, p[1] - 8], hit, C.white);
  }
};
const burst = (ctx: CanvasRenderingContext2D, p: P, k: number, color: string) => {
  ctx.save(); ctx.globalAlpha = Math.min(1, k); ctx.strokeStyle = color; ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, r0 = 5 + (1 - k) * 4, r1 = r0 + 4;
    ctx.beginPath(); ctx.moveTo(p[0] + Math.cos(a) * r0, p[1] + Math.sin(a) * r0); ctx.lineTo(p[0] + Math.cos(a) * r1, p[1] + Math.sin(a) * r1); ctx.stroke();
  }
  ctx.restore();
};

const drawWorld = (ctx: CanvasRenderingContext2D, t: number) => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  drawBackground(ctx);
  const a = leanAt(t);
  if (a > 0.001) {
    // lean from the hips: legs stay put, the upper body rotates (its clip runs a little past the pivot to hide the seam)
    ctx.save(); ctx.beginPath(); ctx.rect(0, PIVOT[1], WW, WH); ctx.clip(); drawPatient(ctx, t); ctx.restore();
    ctx.save(); ctx.translate(PIVOT[0], PIVOT[1]); ctx.rotate(a); ctx.translate(-PIVOT[0], -PIVOT[1]);
    ctx.beginPath(); ctx.rect(-80, -80, WW + 160, PIVOT[1] + 80 + 22); ctx.clip(); drawPatient(ctx, t); ctx.restore();
  } else drawPatient(ctx, t);
  drawRescuer(ctx, t);
};

const drawPatient = (ctx: CanvasRenderingContext2D, t: number) => {
  drawBodyLayers(ctx);
  ctx.save(); path(ctx, BODY); ctx.clip();
  drawSpine(ctx);
  drawLung(ctx, t);
  drawRibs(ctx);
  drawGut(ctx, t);
  drawHeartVessels(ctx, t);
  drawAirway(ctx, t);
  drawDiaphragm(ctx, t);
  drawAirflow(ctx, t);
  ctx.restore();
  drawHeadExterior(ctx, t);
  // navel
  ctx.fillStyle = C.out; ctx.fillRect(230, 326, 4, 3); ctx.fillStyle = C.sk1; ctx.fillRect(229, 329, 4, 1);
  ctx.lineWidth = 1; ctx.strokeStyle = C.out; path(ctx, BODY); ctx.stroke();
  drawBakso(ctx, t);
  drawPatientHands(ctx, t);
};

// ---------- overlays ----------
export type Label = { t0: number; t1: number; lines: string[]; at: (t: number) => P; box: P; count?: number[] };
const pt = (p: P) => (t: number) => xf(p, leanAt(t));
export const LABELS: Label[] = [
  { t0: 1.0, t1: 4.3, lines: ["FOOD", "SWALLOWED"], at: (t) => baksoAt(t).p, box: [640, 1290] },
  { t0: 6.4, t1: 9.9, lines: ["EPIGLOTTIS", "TOO SLOW"], at: (t) => { const e = epiglottisAt(t); return lp([167, 135], [162, 154], e); }, box: [70, 520] },
  { t0: 8.9, t1: 11.8, lines: ["AIRWAY", "BLOCKED"], at: (t) => baksoAt(t).p, box: [640, 1330] },
  { t0: 11.9, t1: 14.2, lines: ["LUNGS", "CAN'T FILL"], at: pt([199, 202]), box: [690, 1120] },
  { t0: 14.4, t1: 18.0, lines: ["UNIVERSAL", "CHOKING SIGN"], at: pt([194, 162]), box: [70, 190] },
  { t0: 19.0, t1: 24.8, lines: ["5 BACK", "BLOWS"], at: (t) => xf([124, 226], leanAt(t)), box: [70, 520], count: BLOWS },
  { t0: 25.8, t1: 28.4, lines: ["FIST ABOVE", "NAVEL"], at: (t) => { const f = fistAt(t).p; return [f[0] - 2, f[1] - 2]; }, box: [620, 1240] },
  { t0: 28.6, t1: 31.6, lines: ["THRUST IN", "AND UP"], at: (t) => { const f = fistAt(t).p; return [f[0] - 2, f[1] - 2]; }, box: [620, 1240], count: THRUSTS },
  { t0: 29.3, t1: 31.5, lines: ["AIR PRESSURE", "RISES"], at: pt([177, 198]), box: [70, 330] },
  { t0: 32.7, t1: 35.4, lines: ["AIRWAY", "CLEAR"], at: pt([177, 192]), box: [620, 420] },
  { t0: 34.6, t1: 37.0, lines: ["BREATHING", "RESTORED"], at: pt([206, 214]), box: [600, 1220] },
];
const FS = 44;
const CHAR_W = FS * 0.72;
export const LabelLayer: React.FC<{ t: number; proj: (p: P) => P; labels?: Label[]; cw?: number }> = ({ t, proj, labels = LABELS, cw = CHAR_W }) => (
  <AbsoluteFill>
    {labels.filter((l) => t >= l.t0 && t < l.t1).map((l, i) => {
      const inP = seg(t, l.t0, l.t0 + 0.35), out = 1 - seg(t, l.t1 - 0.25, l.t1);
      const txt = seg(t, l.t0 + 0.15, l.t0 + 0.65);
      const bw = Math.max(...l.lines.map((s) => s.length)) * cw + 36;
      const bh = l.lines.length * (FS + 10) + 26 + (l.count ? 44 : 0);
      const a = proj(l.at(t));
      const [bx, by] = l.box;
      const fromLeft = a[0] < bx + bw / 2;
      const s: P = [fromLeft ? bx : bx + bw, a[1] < by ? by : a[1] > by + bh ? by + bh : by + bh / 2];
      if (a[0] > bx && a[0] < bx + bw) s[0] = Math.max(bx + 20, Math.min(bx + bw - 20, a[0]));
      const e = lp(s, a, eo(inP));
      const total = l.lines.join("").length;
      let shown = Math.floor(total * txt);
      const done = l.count ? l.count.filter((c) => t >= c).length : 0;
      return (
        <AbsoluteFill key={i} style={{ opacity: out }}>
          <svg width={W} height={H} style={{ position: "absolute" }}>
            <line x1={s[0]} y1={s[1]} x2={e[0]} y2={e[1]} stroke="#071a1a" strokeWidth={8} />
            <line x1={s[0]} y1={s[1]} x2={e[0]} y2={e[1]} stroke="#ffffff" strokeWidth={4} />
            {inP > 0.95 ? <rect x={a[0] - 8} y={a[1] - 8} width={16} height={16} fill="#ffffff" stroke="#071a1a" strokeWidth={4} /> : null}
          </svg>
          <div style={{ position: "absolute", left: bx, top: by, width: bw, height: bh, background: "rgba(6,24,24,0.82)", border: "4px solid #ffffff", boxShadow: "8px 8px 0 rgba(0,0,0,0.45)", boxSizing: "border-box", padding: "10px 14px", transform: `scaleY(${eo(inP)})`, transformOrigin: "top" }}>
            {l.lines.map((line, j) => {
              const vis = line.slice(0, Math.max(0, shown));
              shown -= line.length;
              return <div key={j} style={{ fontFamily: SILK, fontSize: FS, lineHeight: `${FS + 10}px`, color: "#ffffff", whiteSpace: "nowrap", letterSpacing: 1 }}>{vis}</div>;
            })}
            {l.count ? (
              <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                {l.count.map((c, j) => <div key={j} style={{ width: 28, height: 28, background: j < done ? "#47e6d0" : "transparent", border: "4px solid #47e6d0", boxSizing: "border-box" }} />)}
              </div>
            ) : null}
          </div>
        </AbsoluteFill>
      );
    })}
  </AbsoluteFill>
);

export const ecgVal = (x: number) => {
  let v = 0;
  for (const b of BEATS) {
    const d = x - b;
    if (d < -0.3 || d > 0.5) continue;
    v += 0.12 * Math.exp(-(((d + 0.16) / 0.03) ** 2)) - 0.15 * Math.exp(-(((d + 0.02) / 0.008) ** 2)) + 1 * Math.exp(-((d / 0.011) ** 2)) - 0.3 * Math.exp(-(((d - 0.025) / 0.01) ** 2)) + 0.25 * Math.exp(-(((d - 0.25) / 0.05) ** 2));
  }
  return v;
};
const Monitor: React.FC<{ t: number }> = ({ t }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const spo2 = Math.round(spo2At(t));
  const ok = spo2 >= 95;
  const col = ok ? "#3be27c" : "#ff3d3d";
  useLayoutEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#061010"; ctx.fillRect(0, 0, 96, 40);
    ctx.fillStyle = "#0e2a26"; for (let x = 0; x < 96; x += 8) ctx.fillRect(x, 0, 1, 40); for (let y = 0; y < 40; y += 8) ctx.fillRect(0, y, 96, 1);
    ctx.fillStyle = col;
    let prev = -1;
    for (let x = 0; x < 96; x++) {
      const y = Math.round(28 - ecgVal(t - 2.4 + (x / 96) * 2.4) * 20);
      if (prev >= 0) { const a = Math.min(prev, y), b = Math.max(prev, y); ctx.fillRect(x, a, 1, b - a + 1); } else ctx.fillRect(x, y, 1, 1);
      prev = y;
    }
    ctx.fillStyle = "#ffffff"; ctx.fillRect(95, prev - 1, 1, 3);
  }, [t, col]);
  const vis = seg(t, 10.2, 10.8) * (1 - seg(t, END + 0.2, END + 0.6));
  if (vis <= 0) return null;
  const beatOn = BEATS.some((b) => t >= b && t - b < 0.15);
  const alarm = !ok && Math.floor(t * 3) % 2 === 0;
  return (
    <div style={{ position: "absolute", left: 40, top: 1480, width: 500, transform: `translateX(${(1 - eo(vis)) * -560}px)`, background: "#b4c3c4", border: "6px solid #1a2224", boxShadow: "10px 10px 0 rgba(0,0,0,0.45)", padding: 14, boxSizing: "border-box" }}>
      <div style={{ display: "flex", gap: 12, background: "#061010", border: "4px solid #3f4d50", padding: 10 }}>
        <canvas ref={ref} width={96} height={40} style={{ width: 288, height: 120, imageRendering: "pixelated" }} />
        <div style={{ fontFamily: SILK, color: col, lineHeight: 1 }}>
          <div style={{ fontSize: 22, color: "#86aab6" }}>SPO2</div>
          <div style={{ fontSize: 64, fontWeight: 700 }}>{spo2}<span style={{ fontSize: 30 }}>%</span></div>
          <div style={{ fontSize: 24, color: beatOn ? "#ff3d3d" : "#7b2a2a", marginTop: 6 }}>&#9632; <span style={{ color: "#c9d1cf" }}>{Math.round(bpmAt(t))}</span></div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 10, alignItems: "center" }}>
        {[0, 1, 2].map((i) => <div key={i} style={{ width: 34, height: 12, background: "#3f4d50" }} />)}
        <div style={{ flex: 1 }} />
        <div style={{ fontFamily: SILK, fontSize: 20, color: alarm ? "#ff3d3d" : "#3f4d50" }}>{ok ? "" : "LOW O2"}</div>
        <div style={{ width: 26, height: 16, background: ok ? "#3be27c" : alarm ? "#ff3d3d" : "#5a1a1a" }} />
      </div>
    </div>
  );
};

export const Hook: React.FC<{ t: number }> = ({ t }) => {
  const vis = seg(t, 0.15, 0.45) * (1 - seg(t, 4.0, 4.4));
  if (vis <= 0) return null;
  const step = Math.round(eo(vis) * 4) / 4;
  return (
    <div style={{ position: "absolute", top: 210, width: W, textAlign: "center", fontFamily: SILK, fontWeight: 700, transform: `scale(${0.8 + 0.2 * step})`, opacity: step }}>
      <div style={{ fontSize: 112, color: "#ffffff", textShadow: "8px 8px 0 #071a1a, -4px 0 0 #071a1a, 4px 0 0 #071a1a, 0 -4px 0 #071a1a", lineHeight: "124px" }}>WHEN YOU</div>
      <div style={{ fontSize: 112, color: "#ff3d3d", textShadow: "8px 8px 0 #071a1a, -4px 0 0 #071a1a, 4px 0 0 #071a1a, 0 -4px 0 #071a1a", lineHeight: "124px" }}>CHOKE...</div>
    </div>
  );
};

export const EndCard: React.FC<{ t: number }> = ({ t }) => {
  const v = seg(t, END, END + 0.6);
  if (v <= 0) return null;
  const line = (k: number) => ({ opacity: seg(t, END + 0.4 + k * 0.45, END + 0.7 + k * 0.45), transform: `translateY(${(1 - eo(seg(t, END + 0.4 + k * 0.45, END + 0.8 + k * 0.45))) * 30}px)` });
  return (
    <AbsoluteFill style={{ background: `rgba(6,22,22,${0.88 * v})`, justifyContent: "center", alignItems: "center", padding: 80, boxSizing: "border-box" }}>
      <div style={{ border: "6px solid #ffffff", boxShadow: "12px 12px 0 rgba(0,0,0,0.5)", background: "#0d2627", padding: "56px 52px", width: 900, boxSizing: "border-box", opacity: v }}>
        <div style={{ ...line(0), fontFamily: SILK, fontWeight: 700, fontSize: 72, lineHeight: "82px", color: "#ff3d3d" }}>CHOKING IS AN EMERGENCY</div>
        <div style={{ ...line(1), fontFamily: PIXF, fontSize: 50, lineHeight: "62px", color: "#ffffff", marginTop: 36 }}>Can't cough or speak?</div>
        <div style={{ ...line(2), fontFamily: PIXF, fontSize: 50, lineHeight: "62px", color: "#47e6d0", marginTop: 14 }}>Give <span style={{ fontFamily: SILK }}>5</span> back blows + <span style={{ fontFamily: SILK }}>5</span> abdominal thrusts. Repeat until the food comes out.</div>
        <div style={{ ...line(3), fontFamily: PIXF, fontWeight: 600, fontSize: 50, lineHeight: "62px", color: "#ffd43c", marginTop: 26 }}>Call emergency services.</div>
        <div style={{ ...line(4), fontFamily: PIXF, fontSize: 38, lineHeight: "48px", color: "#b4c3c4", marginTop: 40, fontVariantLigatures: "none" }}>Not a substitute for first-aid training.</div>
      </div>
    </AbsoluteFill>
  );
};

export const AnatomiPixel: React.FC<AnatomiProps> = ({ audio }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const ref = useRef<HTMLCanvasElement>(null);
  const world = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = WW; c.height = WH;
    return c;
  }, []);
  const cam = camAt(t);
  useLayoutEffect(() => {
    const wctx = world.getContext("2d", { willReadFrequently: true });
    const out = ref.current?.getContext("2d");
    if (!wctx || !out) return;
    drawWorld(wctx, t);
    quantize(wctx);
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.imageSmoothingEnabled = false;
    out.fillStyle = C.bg0; out.fillRect(0, 0, W, H);
    out.setTransform(cam.s, 0, 0, cam.s, Math.round(W / 2 - cam.cx * cam.s), Math.round(H / 2 - cam.cy * cam.s));
    out.drawImage(world, 0, 0);
  }, [t, world, cam.s, cam.cx, cam.cy]);
  return (
    <AbsoluteFill style={{ backgroundColor: C.bg0 }}>
      <canvas ref={ref} width={W} height={H} style={{ position: "absolute", inset: 0 }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,10,10,0.55) 100%)" }} />
      <LabelLayer t={t} proj={(p) => toScreen(p, cam)} />
      <Monitor t={t} />
      <Hook t={t} />
      <EndCard t={t} />
      <div style={{ position: "absolute", right: 36, bottom: 44, fontFamily: SILK, fontSize: 30, color: "rgba(255,255,255,0.55)", textShadow: "3px 3px 0 rgba(0,0,0,0.5)" }}>@glitchplay</div>
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};
