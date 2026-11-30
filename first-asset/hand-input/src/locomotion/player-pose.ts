/**
 * Where the player's play space sits in the world: position + yaw.
 *
 * Role:   Pure math for moving, snap-turning and teleporting the player.
 * Input:  current PlayerPose, the head's world position (turns and teleports are around the head).
 * Output: a new PlayerPose. Apply it with adapters/webxr-reference-space.ts or your own rig.
 * Model:  world = playspaceToWorld(pose, pointInPlayspace) = R_y(yaw) · p + position
 * Porting: If your app moves a THREE.Group rig instead of the reference space, the same pose maps
 *          directly to rig.position / rig.rotation.y.
 */
import type { Vec3 } from '../core/types';

export interface PlayerPose {
  position: Vec3;
  /** Radians around +Y. Positive = turned left (counter-clockwise seen from above). */
  yaw: number;
}

export const IDENTITY_POSE: PlayerPose = { position: { x: 0, y: 0, z: 0 }, yaw: 0 };

export function rotateY(v: Vec3, yaw: number): Vec3 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}

export function playspaceToWorld(pose: PlayerPose, p: Vec3): Vec3 {
  const r = rotateY(p, pose.yaw);
  return { x: r.x + pose.position.x, y: r.y + pose.position.y, z: r.z + pose.position.z };
}

export function worldToPlayspace(pose: PlayerPose, w: Vec3): Vec3 {
  return rotateY({ x: w.x - pose.position.x, y: w.y - pose.position.y, z: w.z - pose.position.z }, -pose.yaw);
}

/** Walk: shift the play space by a world-space delta (y ignored; stay on the same floor). */
export function moveBy(pose: PlayerPose, delta: Vec3): PlayerPose {
  return { yaw: pose.yaw, position: { x: pose.position.x + delta.x, y: pose.position.y, z: pose.position.z + delta.z } };
}

/** Snap turn around the head, so the view rotates without the user sliding sideways. */
export function snapTurn(pose: PlayerPose, deltaYaw: number, headWorld: Vec3): PlayerPose {
  const headLocal = worldToPlayspace(pose, headWorld);
  const yaw = pose.yaw + deltaYaw;
  const r = rotateY(headLocal, yaw);
  return { yaw, position: { x: headWorld.x - r.x, y: pose.position.y, z: headWorld.z - r.z } };
}

/** Teleport: put the head (x/z) above the target and the floor at target.y. */
export function teleportHeadTo(pose: PlayerPose, target: Vec3, headWorld: Vec3): PlayerPose {
  const headLocal = worldToPlayspace(pose, headWorld);
  const r = rotateY({ x: headLocal.x, y: 0, z: headLocal.z }, pose.yaw);
  return { yaw: pose.yaw, position: { x: target.x - r.x, y: target.y, z: target.z - r.z } };
}

/** Teleport and optionally rotate so the headset faces a world-space point on arrival. */
export function teleportAndFace(
  pose: PlayerPose,
  target: Vec3,
  headWorld: Vec3,
  headForward: Vec3,
  lookAt?: Vec3,
): PlayerPose {
  if (!lookAt) return teleportHeadTo(pose, target, headWorld);

  const desired = { x: lookAt.x - target.x, y: 0, z: lookAt.z - target.z };
  const desiredLength = Math.hypot(desired.x, desired.z);
  const localForward = rotateY({ x: headForward.x, y: 0, z: headForward.z }, -pose.yaw);
  const localLength = Math.hypot(localForward.x, localForward.z);
  if (!desiredLength || !localLength) return teleportHeadTo(pose, target, headWorld);

  const desiredYaw = Math.atan2(-desired.x / desiredLength, -desired.z / desiredLength);
  const headsetYaw = Math.atan2(-localForward.x / localLength, -localForward.z / localLength);
  const yaw = desiredYaw - headsetYaw;
  const headLocal = worldToPlayspace(pose, headWorld);
  const r = rotateY({ x: headLocal.x, y: 0, z: headLocal.z }, yaw);
  return { yaw, position: { x: target.x - r.x, y: target.y, z: target.z - r.z } };
}
