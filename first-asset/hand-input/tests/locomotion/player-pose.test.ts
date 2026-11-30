import { describe, expect, it } from 'vitest';
import { anchorFromHead, shouldReanchor } from '../../src/locomotion/joystick-anchor';
import { IDENTITY_POSE, moveBy, playspaceToWorld, rotateY, snapTurn, teleportAndFace, teleportHeadTo, worldToPlayspace } from '../../src/locomotion/player-pose';

const close = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
  expect(a.z).toBeCloseTo(b.z, 6);
};

describe('player pose', () => {
  it('positive yaw turns forward (-Z) toward the left (-X)', () => {
    close(rotateY({ x: 0, y: 0, z: -1 }, Math.PI / 2), { x: -1, y: 0, z: 0 });
  });

  it('playspace ↔ world round-trips', () => {
    const pose = { position: { x: 2, y: 0, z: -3 }, yaw: 0.7 };
    const p = { x: 0.3, y: 1.6, z: -0.4 };
    close(worldToPlayspace(pose, playspaceToWorld(pose, p)), p);
  });

  it('snap turn keeps the head in place', () => {
    const pose = { position: { x: 1, y: 0, z: 1 }, yaw: 0.2 };
    const headLocal = { x: 0.4, y: 1.6, z: -0.3 };
    const head = playspaceToWorld(pose, headLocal);
    const turned = snapTurn(pose, Math.PI / 6, head);
    expect(turned.yaw).toBeCloseTo(0.2 + Math.PI / 6);
    close(playspaceToWorld(turned, headLocal), head);
  });

  it('teleport puts the head above the target', () => {
    const headLocal = { x: 0.5, y: 1.6, z: 0.2 };
    const head = playspaceToWorld(IDENTITY_POSE, headLocal);
    const next = teleportHeadTo(IDENTITY_POSE, { x: 3, y: 0, z: -4 }, head);
    const after = playspaceToWorld(next, headLocal);
    expect(after.x).toBeCloseTo(3);
    expect(after.z).toBeCloseTo(-4);
  });

  it('teleports the head to the target and faces the requested point', () => {
    const pose = { position: { x: 1, y: 0, z: 2 }, yaw: 0.3 };
    const headLocal = { x: 0.25, y: 1.6, z: -0.15 };
    const localForward = rotateY({ x: 0, y: 0, z: -1 }, 0.2);
    const head = playspaceToWorld(pose, headLocal);
    const headForward = rotateY(localForward, pose.yaw);
    const target = { x: 3, y: 0, z: -4 };
    const next = teleportAndFace(pose, target, head, headForward, { x: 5, y: 0, z: -4 });

    close(playspaceToWorld(next, headLocal), { x: target.x, y: headLocal.y, z: target.z });
    const afterForward = rotateY(localForward, next.yaw);
    expect(afterForward.x).toBeCloseTo(1, 6);
    expect(afterForward.z).toBeCloseTo(0, 6);
  });

  it('move ignores vertical delta', () => {
    expect(moveBy(IDENTITY_POSE, { x: 1, y: 5, z: -1 }).position).toEqual({ x: 1, y: 0, z: -1 });
  });
});

describe('joystick anchor', () => {
  it('sits lower-left in front of the head and high enough to stay in view', () => {
    const a = anchorFromHead({ x: 0, y: 1.6, z: 0 }, { x: 0, y: -0.3, z: -1 });
    close(a.forward, { x: 0, y: 0, z: -1 });
    close(a.right, { x: 1, y: 0, z: 0 });
    close(a.center, { x: -0.22, y: 1.4, z: -0.4 });
  });

  it('follows lazily', () => {
    const a = anchorFromHead({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(shouldReanchor(a, anchorFromHead({ x: 0.1, y: 1.6, z: 0 }, { x: 0.1, y: 0, z: -1 }))).toBe(false);
    expect(shouldReanchor(a, anchorFromHead({ x: 0.6, y: 1.6, z: 0 }, { x: 0, y: 0, z: -1 }))).toBe(true);
    expect(shouldReanchor(a, anchorFromHead({ x: 0, y: 1.6, z: 0 }, { x: -1, y: 0, z: -1 }))).toBe(true);
  });
});
