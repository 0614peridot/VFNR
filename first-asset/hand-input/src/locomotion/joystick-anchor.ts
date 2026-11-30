/**
 * Where the virtual joystick floats.
 *
 * Role:   Compute a body-relative anchor (lower-left of the view, within reach). Consumers can
 *         update it every frame so a viewer-facing panel follows the headset; VirtualJoystick
 *         keeps the current anchor fixed while the user is holding it.
 * Input:  head world position + head forward (any length; flattened here).
 * Output: JoystickAnchor { center, right, forward } — horizontal view axes used to place the panel.
 * Porting: Pure. Tune the offsets in locomotion-config.ts.
 */
import type { Vec3 } from '../core/types';
import { cross, distance, dot, normalize, UP } from '../core/vec';
import { locomotionConfig } from './locomotion-config';

export interface JoystickAnchor {
  center: Vec3;
  /** Unit, horizontal. */
  right: Vec3;
  /** Unit, horizontal, pointing away from the user. */
  forward: Vec3;
}

/** Panel normal, yawed 45° inward from the view plane so the lower-left control faces the user. */
export function joystickPanelNormal(anchor: JoystickAnchor): Vec3 {
  return normalize({
    x: -anchor.forward.x + anchor.right.x,
    y: 0,
    z: -anchor.forward.z + anchor.right.z,
  });
}

/** Local horizontal axis of the yawed controller panel. */
export function joystickPanelRight(anchor: JoystickAnchor): Vec3 {
  return normalize(cross(UP, joystickPanelNormal(anchor)));
}

/** Local vertical axis remains world-up so moving the handle feels natural. */
export function joystickPanelUp(_anchor: JoystickAnchor): Vec3 {
  return UP;
}

export function anchorFromHead(head: Vec3, headForward: Vec3): JoystickAnchor {
  const forward = normalize({ x: headForward.x, y: 0, z: headForward.z });
  const right = normalize(cross(forward, UP));
  const a = locomotionConfig.anchor;
  return {
    forward,
    right,
    center: {
      x: head.x + forward.x * a.forward + right.x * a.right,
      y: head.y - a.belowHead,
      z: head.z + forward.z * a.forward + right.z * a.right,
    },
  };
}

export function shouldReanchor(current: JoystickAnchor | null, desired: JoystickAnchor): boolean {
  if (!current) return true;
  const a = locomotionConfig.anchor;
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(current.forward, desired.forward))));
  return distance(current.center, desired.center) > a.followDistance || angle > a.followAngle;
}
