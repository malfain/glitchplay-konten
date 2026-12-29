// Frame state handed to every system / station / effect of the generic Inside3D scene each frame.
import type * as THREE from "three";

export type ActiveFx = { id: string; at: string; k: number; u: number; dur: number; p: Record<string, unknown>; seed: number };
export type FS = {
  t: number;
  hr: number; // heart rate (bpm)
  beat: number; // 0..1 pulse right after each heartbeat
  breath: number; // 0 = empty .. 1 = full lungs
  inhale: boolean; // lungs filling right now
  flow: number; // integrated blood-flow phase (heart rate × rbc_speed)
  space: string; // "body" or a station id
  fx: (id: string) => number; // strongest active intensity of an effect (with fades)
  list: (id: string) => ActiveFx[];
  focus: (id: string) => number;
  anchor: (name: string) => THREE.Vector3 | null; // world position of an anchor
};
export type Anchor = { space: string; pos: THREE.Vector3; dist: number; yaw: number; pitch: number };
export type Env = {
  bg: string; fog: string; density: number; exposure: number;
  hemi: [string, string, number]; rim: [string, number, [number, number, number]]; fill: [string, number, [number, number, number]];
  amb: [string, number]; spot: [string, number, [number, number, number], [number, number, number]]; // colour, intensity, position, aim (station-local)
};
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const smooth = (a: number, b: number, v: number) => { const x = clamp01((v - a) / (b - a)); return x * x * (3 - 2 * x); };
export const prand = (i: number, s = 0) => { const h = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return h - Math.floor(h); };
