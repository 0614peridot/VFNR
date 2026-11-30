/**
 * Data types shared by every layer.
 *
 * Role:   Describe one hand at one moment, independent of WebXR, Three.js or IWSDK.
 * Input:  —
 * Output: HandFrame, Vec3, Ray, GestureEvent.
 * Porting: Plain types. Replace Vec3 with your math type (e.g. THREE.Vector3) if you prefer;
 *          the detectors only need x/y/z.
 */

/** Metres, in the same reference space as the rest of the scene (e.g. 'local-floor'). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Ray {
  origin: Vec3;
  /** Unit vector. */
  direction: Vec3;
}

export type Handedness = 'left' | 'right';

/** The 25 joint names defined by the WebXR Hand Input spec. */
export const JOINT_NAMES = [
  'wrist',
  'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip',
  'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip',
  'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip',
  'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip',
] as const;

export type JointName = (typeof JOINT_NAMES)[number];

/** One tracked hand at one frame. Joints can be missing when tracking is lost. */
export interface HandFrame {
  handedness: Handedness;
  /** Milliseconds (e.g. the XRFrame time). Used for hold / debounce timing. */
  time: number;
  joints: Partial<Record<JointName, Vec3>>;
  /**
   * Optional system aim ray (WebXR `inputSource.targetRaySpace`).
   * Prefer it for aiming: the runtime already stabilises it.
   */
  aimRay?: Ray;
}

export type GestureName = 'pinch' | 'point' | 'palmUp';

export interface GestureEvent {
  hand: Handedness;
  gesture: GestureName;
  phase: 'start' | 'end';
  time: number;
}
