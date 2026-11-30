import { describe, expect, it, vi } from 'vitest';
import { config } from '../../src/core/config';
import { GestureTracker } from '../../src/core/gesture-events';
import type { HandFrame } from '../../src/core/types';
import { joystickPanelRight, joystickPanelUp, type JoystickAnchor } from '../../src/locomotion/joystick-anchor';
import { locomotionConfig } from '../../src/locomotion/locomotion-config';
import { VirtualJoystick } from '../../src/locomotion/virtual-joystick';
import { fakeHand } from '../fake-hand';
import { placeJointAt, placePinchAt } from '../hand-utils';

const anchor: JoystickAnchor = { center: { x: 0, y: 1, z: -0.4 }, right: { x: 1, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 } };
const hold = config.timing.startHoldMs;
const off = (dx: number, dz: number, dy = 0) => ({ x: anchor.center.x + dx, y: anchor.center.y + dy, z: anchor.center.z + dz });

function setup() {
  const tracker = new GestureTracker();
  const onTurn = vi.fn();
  const js = new VirtualJoystick({ onTurn });
  js.setAnchor(anchor);
  const step = (right: HandFrame | null) => {
    const hands = right ? { right } : {};
    const events = right ? tracker.update(right) : tracker.lose('right', 0);
    return js.update(hands, tracker, events, right?.time ?? 0);
  };
  return { js, step, onTurn };
}

describe('VirtualJoystick', () => {
  it('pinch on the handle grabs it; dragging up walks forward', () => {
    const { js, step } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), anchor.center));
    const grabbed = step(placePinchAt(fakeHand({ pinch: true, time: hold }), anchor.center));
    expect(grabbed.phase).toBe('active');
    expect(js.isEngaged('right')).toBe(true);

    const up = joystickPanelUp(anchor);
    const distance = locomotionConfig.joystick.maxDisplacement;
    const draggedUp = {
      x: anchor.center.x + up.x * distance,
      y: anchor.center.y + up.y * distance,
      z: anchor.center.z + up.z * distance,
    };
    const s = step(placePinchAt(fakeHand({ pinch: true, time: hold + 16 }), draggedUp));
    expect(s.move.y).toBeCloseTo(1);
    expect(s.direction).toBe('up');
  });

  it('a small displacement stays in the deadzone', () => {
    const { step } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), anchor.center));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), anchor.center));
    const s = step(placePinchAt(fakeHand({ pinch: true, time: hold + 16 }), off(0.005, 0)));
    expect(s.move).toEqual({ x: 0, y: 0 });
    expect(s.direction).toBe('none');
  });

  it('releasing the pinch lets go', () => {
    const { js, step } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), anchor.center));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), anchor.center));
    step(placePinchAt(fakeHand({ time: 300 }), anchor.center));
    const s = step(placePinchAt(fakeHand({ time: 300 + config.timing.endHoldMs }), anchor.center));
    expect(js.isHeld()).toBe(false);
    expect(s.move).toEqual({ x: 0, y: 0 });
  });

  it('a pinch away from the handle does not grab', () => {
    const { js, step } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), off(0.3, 0)));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), off(0.3, 0)));
    expect(js.isHeld()).toBe(false);
  });

  it('touching the left arrow turns left once per touch', () => {
    const { step, onTurn } = setup();
    const panelRight = joystickPanelRight(anchor);
    const arrow = {
      x: anchor.center.x - panelRight.x * locomotionConfig.joystick.arrowOffset,
      y: anchor.center.y,
      z: anchor.center.z - panelRight.z * locomotionConfig.joystick.arrowOffset,
    };
    const s = step(placeJointAt(fakeHand({ time: 0 }), 'index-finger-tip', arrow));
    step(placeJointAt(fakeHand({ time: 50 }), 'index-finger-tip', arrow));
    expect(onTurn).toHaveBeenCalledTimes(1);
    expect(onTurn).toHaveBeenCalledWith('left');
    expect(s.phase).toBe('highlight');
    expect(s.direction).toBe('left');

    step(placeJointAt(fakeHand({ time: 500 }), 'index-finger-tip', off(-0.3, 0))); // leave
    step(placeJointAt(fakeHand({ time: 600 }), 'index-finger-tip', arrow)); // touch again
    expect(onTurn).toHaveBeenCalledTimes(2);
  });

  it('ignores anchor changes while held', () => {
    const { js, step } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), anchor.center));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), anchor.center));
    js.setAnchor({ ...anchor, center: { x: 5, y: 5, z: 5 } });
    expect(js.getAnchor()).toBe(anchor);
  });

  it('moves with the player so walking does not feed back into the input', () => {
    const { js, step } = setup();
    step(placePinchAt(fakeHand({ pinch: true, time: 0 }), anchor.center));
    step(placePinchAt(fakeHand({ pinch: true, time: hold }), anchor.center));
    const walked = { x: 0, y: 0, z: -0.5 };
    js.translateAnchor(walked);
    // Hand moved with the body: same offset from the (moved) handle → still neutral.
    const s = step(placePinchAt(fakeHand({ pinch: true, time: hold + 16 }), off(0, -0.5)));
    expect(s.move).toEqual({ x: 0, y: 0 });
  });
});
