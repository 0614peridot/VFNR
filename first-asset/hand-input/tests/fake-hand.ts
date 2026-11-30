/**
 * Builds synthetic hands for tests (no headset needed).
 * Right hand, palm down, fingers pointing toward -Z, wrist at the origin, metres.
 * Replace with recorded frames from fixtures/ once real data exists.
 */
import type { HandFrame, Handedness, JointName, Vec3 } from '../src/core/types';

type FingerPose = 'straight' | 'curled';
interface Pose {
  index?: FingerPose;
  middle?: FingerPose;
  ring?: FingerPose;
  pinky?: FingerPose;
  pinch?: boolean;
  palmUp?: boolean;
  handedness?: Handedness;
  time?: number;
}

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

function finger(name: string, ox: number, pose: FingerPose): Partial<Record<JointName, Vec3>> {
  const j = (s: string) => `${name}-${s}` as JointName;
  const straight = pose === 'straight';
  return {
    [j('metacarpal')]: v(ox, 0, -0.03),
    [j('phalanx-proximal')]: v(ox, 0, -0.08),
    [j('phalanx-intermediate')]: straight ? v(ox, 0, -0.12) : v(ox, -0.03, -0.09),
    [j('phalanx-distal')]: straight ? v(ox, 0, -0.145) : v(ox, -0.04, -0.07),
    [j('tip')]: straight ? v(ox, 0, -0.165) : v(ox, -0.03, -0.055),
  };
}

export function fakeHand(p: Pose = {}): HandFrame {
  const joints: Partial<Record<JointName, Vec3>> = {
    wrist: v(0, 0, 0),
    ...finger('index-finger', -0.02, p.index ?? 'straight'),
    ...finger('middle-finger', 0, p.middle ?? 'straight'),
    ...finger('ring-finger', 0.02, p.ring ?? 'straight'),
    ...finger('pinky-finger', 0.035, p.pinky ?? 'straight'),
    'thumb-metacarpal': v(-0.03, 0, -0.01),
    'thumb-phalanx-proximal': v(-0.05, 0, -0.03),
    'thumb-phalanx-distal': v(-0.06, 0, -0.05),
    'thumb-tip': v(-0.065, 0, -0.07),
  };
  if (p.pinch) {
    const t = joints['index-finger-tip']!;
    joints['thumb-tip'] = v(t.x - 0.005, t.y - 0.005, t.z + 0.005);
  }
  // Palm up: rotate 180° around Z (x → -x, y → -y).
  if (p.palmUp) for (const k of Object.keys(joints) as JointName[]) { const q = joints[k]!; joints[k] = v(-q.x, -q.y, q.z); }
  // Left hand: mirror X.
  if (p.handedness === 'left') for (const k of Object.keys(joints) as JointName[]) { const q = joints[k]!; joints[k] = v(-q.x, q.y, q.z); }
  return { handedness: p.handedness ?? 'right', time: p.time ?? 0, joints };
}
