/**
 * Which joints connect to which: the bone list of the WebXR hand.
 *
 * Role:   Topology for drawing a hand (lines / capsules). Pure data.
 * Porting: Copy as-is.
 */
import type { JointName } from './types';

const finger = (f: string): [JointName, JointName][] => {
  const j = (s: string) => `${f}-${s}` as JointName;
  return [
    ['wrist', j('metacarpal')],
    [j('metacarpal'), j('phalanx-proximal')],
    [j('phalanx-proximal'), j('phalanx-intermediate')],
    [j('phalanx-intermediate'), j('phalanx-distal')],
    [j('phalanx-distal'), j('tip')],
  ];
};

export const HAND_BONES: readonly [JointName, JointName][] = [
  ['wrist', 'thumb-metacarpal'],
  ['thumb-metacarpal', 'thumb-phalanx-proximal'],
  ['thumb-phalanx-proximal', 'thumb-phalanx-distal'],
  ['thumb-phalanx-distal', 'thumb-tip'],
  ...finger('index-finger'),
  ...finger('middle-finger'),
  ...finger('ring-finger'),
  ...finger('pinky-finger'),
  // Knuckle line, so the palm reads as a shape and not just five sticks.
  ['index-finger-phalanx-proximal', 'middle-finger-phalanx-proximal'],
  ['middle-finger-phalanx-proximal', 'ring-finger-phalanx-proximal'],
  ['ring-finger-phalanx-proximal', 'pinky-finger-phalanx-proximal'],
];
