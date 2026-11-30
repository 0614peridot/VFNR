import { describe, expect, it } from 'vitest';
import { originOffsetFor } from '../../src/adapters/webxr-reference-space';
import { playspaceToWorld } from '../../src/locomotion/player-pose';

/** Apply inverse(T(a)·R(q)) to x, i.e. what WebXR reports for a base-space point in the offset space. */
function inOffsetSpace(o: ReturnType<typeof originOffsetFor>, x: { x: number; y: number; z: number }) {
  const d = { x: x.x - o.position.x, y: x.y - o.position.y, z: x.z - o.position.z };
  const yaw = -2 * Math.atan2(o.orientation.y, o.orientation.w); // inverse rotation angle
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: d.x * c + d.z * s, y: d.y, z: -d.x * s + d.z * c };
}

describe('originOffsetFor', () => {
  it('makes offset-space poses equal world poses', () => {
    const pose = { position: { x: 2, y: 0.5, z: -3 }, yaw: 0.8 };
    const local = { x: 0.3, y: 1.6, z: -0.2 };
    const w = playspaceToWorld(pose, local);
    const r = inOffsetSpace(originOffsetFor(pose), local);
    expect(r.x).toBeCloseTo(w.x);
    expect(r.y).toBeCloseTo(w.y);
    expect(r.z).toBeCloseTo(w.z);
  });
});
