/**
 * Apply a PlayerPose to WebXR, and read the head pose.
 *
 * Role:   Move / turn / teleport by offsetting the reference space (the standard WebXR way; no rig needed).
 *         After this, every pose read with the offset space — head, hands, joints — is in world coordinates.
 * Input:  the base reference space captured at session start, a PlayerPose.
 * Output: an offset XRReferenceSpace to hand to three.js via renderer.xr.setReferenceSpace().
 * Porting: If your app moves a THREE.Group rig instead, skip this file and set
 *          rig.position = pose.position, rig.rotation.y = pose.yaw.
 */
import type { Vec3 } from '../core/types';
import { rotateY, type PlayerPose } from '../locomotion/player-pose';

/**
 * Pure part (unit-testable): the origin offset for a pose.
 * world = R(yaw)·p + position  ⇒  offset = inverse(T(position)·R(yaw)) = T(R(-yaw)·(-position)) · R(-yaw)
 */
export function originOffsetFor(pose: PlayerPose): { position: Vec3; orientation: { x: number; y: number; z: number; w: number } } {
  const p = rotateY({ x: -pose.position.x, y: -pose.position.y, z: -pose.position.z }, -pose.yaw);
  const half = -pose.yaw / 2;
  return { position: p, orientation: { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) } };
}

export function offsetSpaceFor(base: XRReferenceSpace, pose: PlayerPose): XRReferenceSpace {
  const o = originOffsetFor(pose);
  return base.getOffsetReferenceSpace(new XRRigidTransform({ ...o.position, w: 1 }, o.orientation));
}

export interface HeadPose {
  position: Vec3;
  /** Unit vector the head is looking along. */
  forward: Vec3;
}

export function readHeadPose(frame: XRFrame, refSpace: XRReferenceSpace): HeadPose | null {
  const pose = frame.getViewerPose(refSpace);
  if (!pose) return null;
  const { position: p, orientation: q } = pose.transform;
  // Rotate (0, 0, -1) by q.
  const forward = {
    x: -2 * (q.x * q.z + q.w * q.y),
    y: -2 * (q.y * q.z - q.w * q.x),
    z: -(1 - 2 * (q.x * q.x + q.y * q.y)),
  };
  return { position: { x: p.x, y: p.y, z: p.z }, forward };
}
