/**
 * Palm up = the palm faces the sky (used to open the wrist menu on the left hand).
 *
 * Role:   Compute the palm normal and compare it with world up.
 * Input:  HandFrame, whether the palm was already up (for hysteresis).
 * Output: { upDot, palmUp } or null when the joints are not tracked.
 * Porting: Pure function. Palm normal = cross(index metacarpal − wrist, pinky metacarpal − wrist),
 *          flipped for the left hand so that it always points out of the palm.
 */
import { config } from './config';
import type { HandFrame, Vec3 } from './types';
import { cross, dot, normalize, scale, sub, UP } from './vec';

export function palmNormal(hand: HandFrame): Vec3 | null {
  const wrist = hand.joints['wrist'];
  const index = hand.joints['index-finger-metacarpal'];
  const pinky = hand.joints['pinky-finger-metacarpal'];
  if (!wrist || !index || !pinky) return null;
  const n = normalize(cross(sub(index, wrist), sub(pinky, wrist)));
  return hand.handedness === 'right' ? n : scale(n, -1);
}

export interface PalmUpResult {
  upDot: number;
  palmUp: boolean;
}

export function detectPalmUp(hand: HandFrame, wasUp: boolean): PalmUpResult | null {
  const n = palmNormal(hand);
  if (!n) return null;
  const upDot = dot(n, UP);
  const threshold = wasUp ? config.palmUp.endDot : config.palmUp.startDot;
  return { upDot, palmUp: upDot > threshold };
}
