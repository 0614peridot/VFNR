import { describe, expect, it, vi } from 'vitest';
import { config } from '../../src/core/config';
import { GestureTracker } from '../../src/core/gesture-events';
import type { HandFrame, Vec3 } from '../../src/core/types';
import { HandGrab, type Grabbable } from '../../src/features/grab';
import { IDENTITY_QUAT } from '../../src/features/grab-math';
import { fakeHand } from '../fake-hand';
import { placePinchAt, rotateHandY } from '../hand-utils';

const hold = config.timing.startHoldMs;
const end = config.timing.endHoldMs;
const box = { x: 0, y: 1, z: -0.5 };
const zoneCenter = { x: 0.5, y: 1, z: -0.5 };

function setup() {
  const objects: Grabbable[] = [{ id: 'sample', position: { ...box }, rotation: IDENTITY_QUAT }];
  const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const cb = {
    onHover: vi.fn(),
    onGrab: vi.fn(),
    onMove: vi.fn((_h, id: string, pose) => { const o = objects.find((x) => x.id === id)!; o.position = pose.position; o.rotation = pose.rotation; }),
    onZoneHover: vi.fn(),
    onDrop: vi.fn(),
  };
  const grab = new HandGrab({
    ...cb,
    findGrabbable: (p, r) => objects.find((o) => dist(o.position, p) <= r) ?? null,
    findDropZone: (_id, p) => (dist(p, zoneCenter) < 0.1 ? 'pad' : null),
  });
  const tracker = new GestureTracker();
  const step = (right: HandFrame | null, time = 0) => {
    const events = right ? tracker.update(right) : tracker.lose('right', time);
    grab.update(right ? { right } : {}, tracker, events);
  };
  return { grab, step, cb, objects };
}

describe('HandGrab', () => {
  it('hovers, grabs on pinch start, carries, drops into a zone', () => {
    const { grab, step, cb, objects } = setup();
    step(placePinchAt(fakeHand({ time: 0 }), box));
    expect(cb.onHover).toHaveBeenLastCalledWith('right', 'sample');
    expect(grab.isEngaged('right')).toBe(true);

    step(placePinchAt(fakeHand({ pinch: true, time: 10 }), box));
    step(placePinchAt(fakeHand({ pinch: true, time: 10 + hold }), box));
    expect(cb.onGrab).toHaveBeenCalledWith('right', 'sample');
    expect(grab.isHolding('right')).toBe(true);

    step(placePinchAt(fakeHand({ pinch: true, time: 200 }), zoneCenter));
    expect(objects[0].position.x).toBeCloseTo(0.5);
    expect(cb.onZoneHover).toHaveBeenLastCalledWith('sample', 'pad');

    step(placePinchAt(fakeHand({ time: 300 }), zoneCenter));
    step(placePinchAt(fakeHand({ time: 300 + end }), zoneCenter));
    expect(cb.onDrop).toHaveBeenCalledWith('right', 'sample', 'pad');
    expect(grab.isHolding('right')).toBe(false);
  });

  it('keeps the grab offset (object does not jump into the fingers)', () => {
    const { step, objects } = setup();
    const at = { x: box.x - 0.03, y: box.y, z: box.z }; // pinch 3 cm to the left of the centre
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), at));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), at));
    step(placePinchAt(fakeHand({ pinch: true, time: hold + 16 }), { x: at.x, y: at.y + 0.2, z: at.z }));
    expect(objects[0].position.x).toBeCloseTo(box.x);
    expect(objects[0].position.y).toBeCloseTo(box.y + 0.2);
  });

  it('turns the object with the hand', () => {
    const { step, objects } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), box));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), box));
    const turned = rotateHandY(placePinchAt(fakeHand({ pinch: true, time: hold + 16 }), box), Math.PI / 2, box);
    step(turned);
    const q = objects[0].rotation; // 90° around +Y
    expect(Math.abs(q.y)).toBeCloseTo(Math.SQRT1_2, 4);
    expect(Math.abs(q.w)).toBeCloseTo(Math.SQRT1_2, 4);
  });

  it('a pinch that starts away from the object does not grab when swept through it', () => {
    const { grab, step, cb } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), { x: 1, y: 1, z: 1 }));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), { x: 1, y: 1, z: 1 }));
    step(placePinchAt(fakeHand({ pinch: true, time: hold + 16 }), box));
    expect(cb.onGrab).not.toHaveBeenCalled();
    expect(grab.isHolding('right')).toBe(false);
  });

  it('losing tracking drops the object', () => {
    const { step, cb } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), box));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), box));
    step(null, 200);
    expect(cb.onDrop).toHaveBeenCalledWith('right', 'sample', null);
  });

  it('disabled hand does not grab', () => {
    const { grab, step, cb } = setup();
    grab.setEnabled('right', false);
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), box));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), box));
    expect(cb.onGrab).not.toHaveBeenCalled();
  });
});
