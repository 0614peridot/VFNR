/**
 * OPTIONAL — connection point for Meta Immersive Web SDK (IWSDK). Delete this file if you don't use IWSDK.
 *
 * Role:   Let features/teleport.ts drive IWSDK's locomotion instead of moving the reference space by hand.
 * Why only this: IWSDK is a full framework (its own World / ECS). Merging it into an existing Three.js app
 *          is a bigger decision than hand gestures, so the gesture logic here does not depend on it.
 *          IWSDK's locomotion gives a parabolic teleport arc, landing validation and comfort features
 *          that the demo's straight-ray teleport does not.
 *
 * IWSDK docs (Locomotion › Teleport) describe the commit step as `locomotor.teleport(position)`.
 * Verify the exact API against the IWSDK version you install before relying on this.
 * https://developers.meta.com/horizon/documentation/web/iwsdk-concept-locomotion-teleport/
 */
import type { Vec3 } from '../core/types';

/** The one method this project needs from IWSDK's locomotor. */
export interface LocomotorLike {
  teleport(position: { x: number; y: number; z: number }): void;
}

/** Returns a `teleportTo` callback for features/teleport.ts. */
export function teleportViaLocomotor(locomotor: LocomotorLike): (target: Vec3) => void {
  return (target) => locomotor.teleport({ x: target.x, y: target.y, z: target.z });
}
