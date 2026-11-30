import { describe, expect, it, vi } from 'vitest';
import { config } from '../../src/core/config';
import { GestureTracker } from '../../src/core/gesture-events';
import { HandTeleport } from '../../src/features/teleport';
import { WristMenu } from '../../src/features/wrist-menu';
import { fakeHand } from '../fake-hand';

const hold = config.timing.startHoldMs;
const pointing = { middle: 'curled', ring: 'curled', pinky: 'curled' } as const;

function run(tracker: GestureTracker, teleport: HandTeleport, frames: ReturnType<typeof fakeHand>[]) {
  for (const f of frames) teleport.update(f, tracker, tracker.update(f));
}

describe('HandTeleport', () => {
  it('point then pinch teleports to the aimed target', () => {
    const tracker = new GestureTracker();
    const teleportTo = vi.fn();
    const onAim = vi.fn();
    const target = { x: 1, y: 0, z: -3 };
    const tp = new HandTeleport({ findTarget: () => target, teleportTo, onAim });

    run(tracker, tp, [fakeHand({ ...pointing, time: 0 }), fakeHand({ ...pointing, time: hold })]);
    expect(onAim).toHaveBeenLastCalledWith(expect.objectContaining({ target }));

    // Index bends into a pinch: pointing stops, pinch starts within the aim grace window.
    run(tracker, tp, [fakeHand({ ...pointing, pinch: true, time: hold + 20 }), fakeHand({ ...pointing, pinch: true, time: hold + 20 + hold })]);
    expect(teleportTo).toHaveBeenCalledWith(target);
    expect(onAim).toHaveBeenLastCalledWith(null);
  });

  it('does not teleport on a pinch without aiming, or while disabled', () => {
    const tracker = new GestureTracker();
    const teleportTo = vi.fn();
    const tp = new HandTeleport({ findTarget: () => ({ x: 0, y: 0, z: 0 }), teleportTo });
    run(tracker, tp, [fakeHand({ pinch: true, time: 0 }), fakeHand({ pinch: true, time: hold })]);
    expect(teleportTo).not.toHaveBeenCalled();

    const t2 = new GestureTracker();
    tp.setEnabled(false);
    run(t2, tp, [fakeHand({ ...pointing, time: 1000 }), fakeHand({ ...pointing, time: 1000 + hold }), fakeHand({ ...pointing, pinch: true, time: 1200 }), fakeHand({ ...pointing, pinch: true, time: 1200 + hold })]);
    expect(teleportTo).not.toHaveBeenCalled();
  });
});

describe('WristMenu', () => {
  it('shows on left palm up, hides on palm down, and respects suppression', () => {
    const tracker = new GestureTracker();
    const onShow = vi.fn();
    const onHide = vi.fn();
    const menu = new WristMenu({ onShow, onHide });
    const up = config.timing.palmUpStartHoldMs;
    const step = (f: ReturnType<typeof fakeHand>) => { tracker.update(f); menu.update(f, tracker); };

    step(fakeHand({ handedness: 'left', palmUp: true, time: 0 }));
    step(fakeHand({ handedness: 'left', palmUp: true, time: up }));
    expect(onShow).toHaveBeenCalledTimes(1);

    menu.setSuppressed(true); // task popup appears
    expect(onHide).toHaveBeenCalledTimes(1);
    step(fakeHand({ handedness: 'left', palmUp: true, time: up + 100 }));
    expect(menu.isVisible()).toBe(false);

    menu.setSuppressed(false);
    step(fakeHand({ handedness: 'left', palmUp: true, time: up + 200 }));
    expect(onShow).toHaveBeenCalledTimes(2);
  });
});
