// Shared bits of the Glitchplay Kids animals (Animals3D.tsx and Animals3DMore.tsx)
export const Mat: React.FC<{ c: string; r?: number; e?: string; ei?: number }> = ({ c, r = 0.45, e, ei = 0 }) => (
  <meshStandardMaterial color={c} roughness={r} emissive={e || "#000"} emissiveIntensity={ei} />
);

/** cartoon eye: white, pupil looking forward, a tiny highlight */
export const Eye: React.FC<{ s?: number; blink?: number }> = ({ s = 1, blink = 1 }) => (
  <group scale={[s, s * blink, s]}>
    <mesh><sphereGeometry args={[0.1, 16, 12]} /><Mat c="#ffffff" r={0.25} /></mesh>
    <mesh position={[0.02, 0, 0.065]}><sphereGeometry args={[0.055, 14, 10]} /><Mat c="#141824" r={0.2} /></mesh>
    <mesh position={[0.04, 0.03, 0.105]}><sphereGeometry args={[0.018, 8, 6]} /><Mat c="#ffffff" e="#ffffff" ei={0.6} /></mesh>
  </group>
);
