/**
 * WebXR Hand Input → HandFrame.
 *
 * Role:   Read the 25 joint poses (and the system aim ray) of a hand input source for one XR frame.
 * Input:  XRInputSource with `.hand`, the XRFrame, the reference space the scene uses, a timestamp (ms).
 * Output: HandFrame, or null if the source is not a tracked hand.
 * Works on: Quest Browser and Android XR Chrome (both support the WebXR Hand Input module).
 *          Request the session with optionalFeatures: ['hand-tracking'].
 * Porting: This is the only file that touches the WebXR API. If your app already reads joints
 *          (e.g. three.js renderer.xr.getHand()), build a HandFrame from that instead and drop this file.
 */
import { JOINT_NAMES, type HandFrame, type JointName, type Ray, type Vec3 } from '../core/types';

export function readHandFrame(
  source: XRInputSource,
  frame: XRFrame,
  refSpace: XRReferenceSpace,
  time: number,
): HandFrame | null {
  if (!source.hand || (source.handedness !== 'left' && source.handedness !== 'right')) return null;
  if (!frame.getJointPose) return null;

  const joints: Partial<Record<JointName, Vec3>> = {};
  for (const name of JOINT_NAMES) {
    const space = source.hand.get(name);
    const pose = space ? frame.getJointPose(space, refSpace) : undefined;
    if (pose) joints[name] = toVec(pose.transform.position);
  }
  if (Object.keys(joints).length === 0) return null;

  return { handedness: source.handedness, time, joints, aimRay: readAimRay(source, frame, refSpace) };
}

function readAimRay(source: XRInputSource, frame: XRFrame, refSpace: XRReferenceSpace): Ray | undefined {
  const pose = frame.getPose(source.targetRaySpace, refSpace);
  if (!pose) return undefined;
  const t = pose.transform;
  return { origin: toVec(t.position), direction: rotate({ x: 0, y: 0, z: -1 }, t.orientation) };
}

const toVec = (p: DOMPointReadOnly): Vec3 => ({ x: p.x, y: p.y, z: p.z });

/** Rotate v by unit quaternion q. */
function rotate(v: Vec3, q: DOMPointReadOnly): Vec3 {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}
