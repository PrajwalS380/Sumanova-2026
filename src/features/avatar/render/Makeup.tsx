import { useMemo } from 'react';
import * as THREE from 'three';
import { surfaceShape, surfaceZ, type HeadShape } from '../sculpt';
import type { LashP } from '../look/face';
import type { Makeup } from '../look/makeup';
import type { FaceLayout } from './faceLayout';

/**
 * Makeup pieces that are geometry (sumanova-us-115): the bindi and face gems sit ON the skin
 * (placed with surfaceZ / surfaceShape, so they follow every face shape and slider).
 */

/** the liner a makeup liner style draws, replacing the lash variant's built-in liner / wing */
export function linerLash(lashes: LashP | null, liner: Makeup['liner']): LashP | null {
  if (!liner || liner.style === 'none') return lashes;
  const t = 0.6 + 0.8 * liner.thick;
  const base: LashP = lashes ?? { len: 0, density: 0, liner: 0.2, wing: 0, wingUp: 0, bottom: 0 };
  const spec: Record<string, Partial<LashP>> = {
    tight: { liner: 0.15 * t, wing: 0 },
    classic: { liner: 0.9 * t, wing: 0 },
    wing: { liner: 0.8 * t, wing: 0.55, wingUp: 0.45 },
    cat: { liner: 1.1 * t, wing: 0.9, wingUp: 0.7 },
    double: { liner: 0.8 * t, wing: 0.55, wingUp: 0.45 },
    graphic: { liner: 0.7 * t, wing: 0.45, wingUp: 0.5 },
    smudged: { liner: 0.9 * t, wing: 0.15, wingUp: 0.2 },
  };
  return { ...base, ...spec[liner.style] };
}

/** bindi: dot, drop, long, crescent, stone (with a gem), tilak — between the brows */
export function Bindi({ h, lay, b }: { h: HeadShape; lay: FaceLayout; b: NonNullable<Makeup['bindi']> }) {
  const y = lay.ey + lay.er + 0.042 + 0.025 * b.y;
  const r = 0.006 + 0.008 * b.size;
  const geo = useMemo(() => {
    const sh = new THREE.Shape();
    switch (b.shape) {
      case 'drop': sh.absarc(0, 0, r, Math.PI * 1.15, Math.PI * 1.85 + Math.PI * 2, false); sh.lineTo(0, r * 2.2); sh.closePath(); break;
      case 'long': sh.absellipse(0, r * 0.6, r * 0.45, r * 2.2, 0, Math.PI * 2, false, 0); break;
      case 'tilak': sh.moveTo(-r * 0.35, -r); sh.lineTo(r * 0.35, -r); sh.lineTo(r * 0.2, r * 3.6); sh.lineTo(-r * 0.2, r * 3.6); sh.closePath(); break;
      case 'crescent': {
        sh.absarc(0, 0, r * 1.2, Math.PI * 0.05, Math.PI * 0.95, true);
        sh.absarc(0, r * 0.45, r * 1.0, Math.PI * 0.92, Math.PI * 0.08, false);
        break;
      }
      default: sh.absarc(0, 0, r, 0, Math.PI * 2, false);
    }
    return surfaceShape(h, sh, 0, y, 0.0012);
  }, [h, y, r, b.shape]);
  const gem = b.shape === 'stone';
  return (
    <group>
      <mesh geometry={geo}>
        <meshPhysicalMaterial color={b.color} roughness={0.35} clearcoat={0.6} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-80} />
      </mesh>
      {gem && (
        <mesh position={[0, y, surfaceZ(h, 0, y) + r * 0.35]} scale={[1, 1, 0.55]}>
          <octahedronGeometry args={[r * 0.7, 1]} />
          <meshPhysicalMaterial color="#fff6e8" roughness={0.05} metalness={0.2} clearcoat={1} emissive="#ffffff" emissiveIntensity={0.15} />
        </mesh>
      )}
    </group>
  );
}

/** face gems: tiny faceted stones on the skin (tap-placed, ≤ 12) */
export function FaceGems({ h, gems }: { h: HeadShape; gems: NonNullable<Makeup['gems']> }) {
  return (
    <group>
      {gems.map((g, i) => {
        const r = 0.004 + 0.006 * g.size;
        const z = g.at[2] > 0.05 ? surfaceZ(h, g.at[0], g.at[1]) : g.at[2];
        return (
          <mesh key={i} position={[g.at[0], g.at[1], z + r * 0.3]} scale={[1, 1, 0.55]}>
            <octahedronGeometry args={[r, 0]} />
            <meshPhysicalMaterial color={g.color} roughness={0.05} metalness={0.25} clearcoat={1} emissive={g.color} emissiveIntensity={0.12} />
          </mesh>
        );
      })}
    </group>
  );
}
