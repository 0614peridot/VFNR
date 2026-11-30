import { describe, expect, it } from 'vitest';
import { config } from '../../src/core/config';
import { GestureTracker } from '../../src/core/gesture-events';
import { fakeHand } from '../fake-hand';

const hold = config.timing.startHoldMs;

describe('GestureTracker', () => {
  it('fires pinch start only after the hold time', () => {
    const t = new GestureTracker();
    expect(t.update(fakeHand({ pinch: true, time: 0 }))).toEqual([]);
    expect(t.update(fakeHand({ pinch: true, time: hold - 1 }))).toEqual([]);
    const events = t.update(fakeHand({ pinch: true, time: hold }));
    expect(events).toContainEqual({ hand: 'right', gesture: 'pinch', phase: 'start', time: hold });
    expect(t.isActive('right', 'pinch')).toBe(true);
  });

  it('ignores a one-frame glitch', () => {
    const t = new GestureTracker();
    t.update(fakeHand({ pinch: true, time: 0 }));
    t.update(fakeHand({ time: 50 })); // released for one frame
    expect(t.update(fakeHand({ pinch: true, time: hold + 10 }))).toEqual([]);
  });

  it('fires end after release hold, and lose() ends active gestures', () => {
    const t = new GestureTracker();
    t.update(fakeHand({ pinch: true, time: 0 }));
    t.update(fakeHand({ pinch: true, time: hold }));
    t.update(fakeHand({ time: 500 }));
    const ended = t.update(fakeHand({ time: 500 + config.timing.endHoldMs }));
    expect(ended).toContainEqual({ hand: 'right', gesture: 'pinch', phase: 'end', time: 500 + config.timing.endHoldMs });

    t.update(fakeHand({ pinch: true, time: 1000 }));
    t.update(fakeHand({ pinch: true, time: 1000 + hold }));
    expect(t.lose('right', 2000)).toEqual([{ hand: 'right', gesture: 'pinch', phase: 'end', time: 2000 }]);
    expect(t.isActive('right', 'pinch')).toBe(false);
  });

  it('tracks hands independently', () => {
    const t = new GestureTracker();
    t.update(fakeHand({ handedness: 'left', palmUp: true, time: 0 }));
    const e = t.update(fakeHand({ handedness: 'left', palmUp: true, time: config.timing.palmUpStartHoldMs }));
    expect(e).toContainEqual({ hand: 'left', gesture: 'palmUp', phase: 'start', time: config.timing.palmUpStartHoldMs });
    expect(t.isActive('right', 'palmUp')).toBe(false);
  });
});
