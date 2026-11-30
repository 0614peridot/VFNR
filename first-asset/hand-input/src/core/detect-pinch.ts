/**
 * Pinch = thumb tip touches index tip.
 *
 * Role:   Report the thumb–index distance and whether it counts as a pinch.
 * Input:  HandFrame, whether the hand was already pinching (for hysteresis).
 * Output: { distance, pinching } or null when the joints are not tracked.
 * Porting: Pure function. The only decision is the two distances in config.pinch.
 */
import { config } from './config';
import type { HandFrame } from './types';
import { distance } from './vec';

export interface PinchResult {
  distance: number;
  pinching: boolean;
}

export function detectPinch(hand: HandFrame, wasPinching: boolean): PinchResult | null {
  const thumb = hand.joints['thumb-tip'];
  const index = hand.joints['index-finger-tip'];
  if (!thumb || !index) return null;

  const d = distance(thumb, index);
  const threshold = wasPinching ? config.pinch.endDistance : config.pinch.startDistance;
  return { distance: d, pinching: d < threshold };
}
