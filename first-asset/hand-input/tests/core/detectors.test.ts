import { describe, expect, it } from 'vitest';
import { config } from '../../src/core/config';
import { detectPalmUp, palmNormal } from '../../src/core/detect-palm-up';
import { detectPinch } from '../../src/core/detect-pinch';
import { detectPoint, fingerStraightness } from '../../src/core/detect-point';
import { fakeHand } from '../fake-hand';

describe('detectPinch', () => {
  it('detects a pinch when thumb and index tips touch', () => {
    expect(detectPinch(fakeHand({ pinch: true }), false)?.pinching).toBe(true);
  });
  it('does not pinch with an open hand', () => {
    expect(detectPinch(fakeHand(), false)?.pinching).toBe(false);
  });
  it('uses hysteresis: a distance between start and end keeps an active pinch', () => {
    const hand = fakeHand();
    const mid = (config.pinch.startDistance + config.pinch.endDistance) / 2;
    const tip = hand.joints['index-finger-tip']!;
    hand.joints['thumb-tip'] = { x: tip.x - mid, y: tip.y, z: tip.z };
    expect(detectPinch(hand, false)?.pinching).toBe(false);
    expect(detectPinch(hand, true)?.pinching).toBe(true);
  });
  it('returns null when joints are missing', () => {
    const hand = fakeHand();
    delete hand.joints['thumb-tip'];
    expect(detectPinch(hand, false)).toBeNull();
  });
});

describe('detectPoint', () => {
  it('measures straight vs curled fingers', () => {
    expect(fingerStraightness(fakeHand(), 'index-finger')).toBeGreaterThan(0.95);
    expect(fingerStraightness(fakeHand({ index: 'curled' }), 'index-finger')).toBeLessThan(0.5);
  });
  it('points when only the index is extended', () => {
    const r = detectPoint(fakeHand({ middle: 'curled', ring: 'curled', pinky: 'curled' }));
    expect(r?.pointing).toBe(true);
    expect(r?.ray.direction.z).toBeLessThan(-0.99); // knuckle ray points forward (-Z)
  });
  it('does not point with an open hand or a fist', () => {
    expect(detectPoint(fakeHand())?.pointing).toBe(false);
    expect(detectPoint(fakeHand({ index: 'curled', middle: 'curled', ring: 'curled' }))?.pointing).toBe(false);
  });
  it('prefers the system aim ray when provided', () => {
    const hand = fakeHand({ middle: 'curled', ring: 'curled' });
    hand.aimRay = { origin: { x: 0, y: 1, z: 0 }, direction: { x: 1, y: 0, z: 0 } };
    expect(detectPoint(hand)?.ray.direction.x).toBe(1);
  });
});

describe('detectPalmUp', () => {
  for (const handedness of ['right', 'left'] as const) {
    it(`${handedness} hand: palm down → normal points down`, () => {
      expect(palmNormal(fakeHand({ handedness }))!.y).toBeLessThan(-0.9);
      expect(detectPalmUp(fakeHand({ handedness }), false)?.palmUp).toBe(false);
    });
    it(`${handedness} hand: palm up → detected`, () => {
      expect(detectPalmUp(fakeHand({ handedness, palmUp: true }), false)?.palmUp).toBe(true);
    });
  }
});
