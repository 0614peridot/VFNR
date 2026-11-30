/** Move a synthetic hand so a given joint (or the pinch midpoint) lands on a world point. */
import type { HandFrame, JointName, Vec3 } from '../src/core/types';

export function translateHand(h: HandFrame, d: Vec3): HandFrame {
  const joints: HandFrame['joints'] = {};
  for (const [k, p] of Object.entries(h.joints)) joints[k as JointName] = { x: p!.x + d.x, y: p!.y + d.y, z: p!.z + d.z };
  return { ...h, joints };
}

export function placeJointAt(h: HandFrame, joint: JointName, target: Vec3): HandFrame {
  const p = h.joints[joint]!;
  return translateHand(h, { x: target.x - p.x, y: target.y - p.y, z: target.z - p.z });
}

export function placePinchAt(h: HandFrame, target: Vec3): HandFrame {
  const a = h.joints['thumb-tip']!;
  const b = h.joints['index-finger-tip']!;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
  return translateHand(h, { x: target.x - mid.x, y: target.y - mid.y, z: target.z - mid.z });
}

/** Rotate a hand around the vertical axis through `pivot` (positive = counter-clockwise seen from above). */
export function rotateHandY(h: HandFrame, angle: number, pivot: Vec3): HandFrame {
  const c = Math.cos(angle), s = Math.sin(angle);
  const joints: HandFrame['joints'] = {};
  for (const [k, p] of Object.entries(h.joints)) {
    const x = p!.x - pivot.x, z = p!.z - pivot.z;
    joints[k as JointName] = { x: pivot.x + x * c + z * s, y: p!.y, z: pivot.z - x * s + z * c };
  }
  return { ...h, joints };
}
