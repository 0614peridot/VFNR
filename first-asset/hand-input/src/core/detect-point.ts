/**
 * Point = index finger extended, middle and ring fingers curled.
 *
 * Role:   Decide whether the hand is pointing and return a pointing ray.
 * Input:  HandFrame.
 * Output: { pointing, ray } or null when the joints are not tracked.
 * Porting: Pure function. "Straightness" = straight-line length / summed segment length of a finger,
 *          so it does not depend on hand size.
 *
 * Ray choice: the system aim ray (hand.aimRay) when available, otherwise the index knuckle direction
 * (metacarpal → proximal). The knuckle direction barely moves when the user pinches to confirm,
 * which keeps the teleport target still at the moment of confirmation.
 */
import { config } from './config';
import type { HandFrame, JointName, Ray } from './types';
import { distance, normalize, sub } from './vec';

type Finger = 'index-finger' | 'middle-finger' | 'ring-finger';

const fingerJoints = (f: Finger): JointName[] => [
  `${f}-metacarpal`, `${f}-phalanx-proximal`, `${f}-phalanx-intermediate`, `${f}-phalanx-distal`, `${f}-tip`,
] as JointName[];

/** 1 = straight, ~0.5 = fully curled. null when any joint is missing. */
export function fingerStraightness(hand: HandFrame, finger: Finger): number | null {
  const pts = fingerJoints(finger).map((j) => hand.joints[j]);
  if (pts.some((p) => !p)) return null;
  const p = pts as NonNullable<(typeof pts)[number]>[];
  let path = 0;
  for (let i = 1; i < p.length; i++) path += distance(p[i - 1], p[i]);
  return path > 0 ? distance(p[0], p[p.length - 1]) / path : null;
}

export interface PointResult {
  pointing: boolean;
  ray: Ray;
}

export function detectPoint(hand: HandFrame): PointResult | null {
  const index = fingerStraightness(hand, 'index-finger');
  const middle = fingerStraightness(hand, 'middle-finger');
  const ring = fingerStraightness(hand, 'ring-finger');
  const knuckle = hand.joints['index-finger-metacarpal'];
  const proximal = hand.joints['index-finger-phalanx-proximal'];
  if (index === null || middle === null || ring === null || !knuckle || !proximal) return null;

  const pointing =
    index >= config.point.extendedMin && middle <= config.point.curledMax && ring <= config.point.curledMax;

  const ray: Ray = hand.aimRay ?? { origin: proximal, direction: normalize(sub(proximal, knuckle)) };
  return { pointing, ray };
}
