/**
 * Rotation helpers for grab: a hand "basis" (orientation of the palm) and turning its change into a quaternion.
 *
 * Role:   So a held object turns with the hand, not just slides with it.
 * Porting: Replace with THREE.Matrix4.makeBasis + Quaternion.setFromRotationMatrix if you already use three.js.
 */
import type { HandFrame, Vec3 } from '../core/types';
import { cross, normalize, sub } from '../core/vec';

export interface Quat { x: number; y: number; z: number; w: number }
/** Columns of a rotation matrix. */
export type Basis = [Vec3, Vec3, Vec3];

export const IDENTITY_QUAT: Quat = { x: 0, y: 0, z: 0, w: 1 };

/** Palm orientation from wrist + index/pinky metacarpals. Always a proper (right-handed) rotation. */
export function handBasis(h: HandFrame): Basis | null {
  const w = h.joints.wrist;
  const i = h.joints['index-finger-metacarpal'];
  const p = h.joints['pinky-finger-metacarpal'];
  if (!w || !i || !p) return null;
  const a = normalize(sub(i, w));
  const n = normalize(cross(a, sub(p, w)));
  return [a, n, cross(n, a)];
}

/** Apply basis B to vector v (B · v). */
export const applyBasis = (B: Basis, v: Vec3): Vec3 => ({
  x: B[0].x * v.x + B[1].x * v.y + B[2].x * v.z,
  y: B[0].y * v.x + B[1].y * v.y + B[2].y * v.z,
  z: B[0].z * v.x + B[1].z * v.y + B[2].z * v.z,
});

/** Apply the transpose (inverse) of B to v (Bᵀ · v). */
export const applyBasisT = (B: Basis, v: Vec3): Vec3 => ({
  x: B[0].x * v.x + B[0].y * v.y + B[0].z * v.z,
  y: B[1].x * v.x + B[1].y * v.y + B[1].z * v.z,
  z: B[2].x * v.x + B[2].y * v.y + B[2].z * v.z,
});

/** Rotation from basis `from` to basis `to` (to · fromᵀ) as a quaternion. */
export function deltaQuat(from: Basis, to: Basis): Quat {
  // m = to · fromᵀ ; m[r][c] = Σ_k to[k][r] · from[k][c]
  const e = (r: 'x' | 'y' | 'z', c: 'x' | 'y' | 'z') => to[0][r] * from[0][c] + to[1][r] * from[1][c] + to[2][r] * from[2][c];
  const m00 = e('x', 'x'), m01 = e('x', 'y'), m02 = e('x', 'z');
  const m10 = e('y', 'x'), m11 = e('y', 'y'), m12 = e('y', 'z');
  const m20 = e('z', 'x'), m21 = e('z', 'y'), m22 = e('z', 'z');
  const tr = m00 + m11 + m22;
  let q: Quat;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    q = { w: 0.25 / s, x: (m21 - m12) * s, y: (m02 - m20) * s, z: (m10 - m01) * s };
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    q = { w: (m21 - m12) / s, x: 0.25 * s, y: (m01 + m10) / s, z: (m02 + m20) / s };
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    q = { w: (m02 - m20) / s, x: (m01 + m10) / s, y: 0.25 * s, z: (m12 + m21) / s };
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    q = { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: 0.25 * s };
  }
  return q;
}

export const quatMul = (a: Quat, b: Quat): Quat => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});
