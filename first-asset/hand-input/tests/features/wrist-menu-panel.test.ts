import { describe, expect, it, vi } from 'vitest';
import { PokeButtons, type PanelPose } from '../../src/features/poke-buttons';
import { layoutButtons, WristMenuPanel, wristPanelPose, wristPanelConfig } from '../../src/features/wrist-menu-panel';

// Panel at z = -0.5 facing the user at the origin (+Z normal).
const panel: PanelPose = { center: { x: 0, y: 1.2, z: -0.5 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: 0, z: 1 } };
const at = (u: number, v: number, d: number) => ({ x: u, y: 1.2 + v, z: -0.5 + d });

describe('PokeButtons', () => {
  const btn = [{ id: 'a', u: 0, v: 0, width: 0.03, height: 0.03 }];

  it('presses once when the finger comes from the front', () => {
    const onPress = vi.fn();
    const p = new PokeButtons(btn, { onPress });
    expect(p.update(panel, at(0, 0, 0.03), 0).hovered).toBe('a');
    p.update(panel, at(0, 0, 0.002), 16);
    p.update(panel, at(0, 0, -0.005), 32); // pushing further
    expect(onPress).toHaveBeenCalledTimes(1);
    p.update(panel, at(0, 0, 0.03), 400); // pull back
    p.update(panel, at(0, 0, 0.002), 420);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('ignores a finger arriving from behind or sliding in under the surface', () => {
    const onPress = vi.fn();
    const p = new PokeButtons(btn, { onPress });
    p.update(panel, at(0, 0, -0.02), 0);
    p.update(panel, at(0, 0, 0.001), 16);
    p.update(panel, at(0.1, 0, 0.001), 300);
    p.update(panel, at(0, 0, 0.001), 316);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('ignores disabled buttons', () => {
    const onPress = vi.fn();
    const p = new PokeButtons([{ ...btn[0], disabled: true }], { onPress });
    p.update(panel, at(0, 0, 0.03), 0);
    p.update(panel, at(0, 0, 0.0), 16);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('WristMenuPanel', () => {
  const s = wristPanelConfig.metresPerPx;
  const btn = (id: string) => layoutButtons(s).find((b) => b.id === id)!;

  it('layout matches Figma: 4 spots in a row, 2 actions below', () => {
    const spots = ['lobby', 'bridge', 'core', 'cooling'].map((x) => btn(`spot:${x}`));
    expect(new Set(spots.map((b) => b.v.toFixed(6))).size).toBe(1);
    expect(spots[1].u - spots[0].u).toBeCloseTo(60 * s);
    expect(btn('settings').v).toBeLessThan(spots[0].v);
    expect(btn('exit-lab').u).toBeGreaterThan(0);
  });

  it('panel sits above the wrist and faces the head', () => {
    const pose = wristPanelPose({ x: 0, y: 1, z: -0.4 }, { x: 0, y: 1.6, z: 0 }, 0.2);
    expect(pose.center.y).toBeCloseTo(1 + wristPanelConfig.aboveWrist + 0.1);
    const toHead = { x: 0 - pose.center.x, y: 1.6 - pose.center.y, z: 0 - pose.center.z };
    const len = Math.hypot(toHead.x, toHead.y, toHead.z);
    expect((pose.normal.x * toHead.x + pose.normal.y * toHead.y + pose.normal.z * toHead.z) / len).toBeCloseTo(1);
    expect(pose.right.x).toBeCloseTo(1);
  });

  it('poking a spot teleports there, poking it again does nothing', () => {
    const onTeleportSpot = vi.fn();
    const onExitLab = vi.fn();
    const menu = new WristMenuPanel({ onTeleportSpot, onExitLab });
    const wrist = { x: 0, y: 1, z: -0.4 };
    const head = { x: 0, y: 1.1, z: 2 }; // far away & level → panel faces +Z almost exactly
    const pose = menu.update({ wrist, head, fingertip: null, time: 0 }).pose;
    const poke = (id: string, t: number) => {
      const b = btn(id);
      const p = (d: number) => ({
        x: pose.center.x + pose.right.x * b.u + pose.up.x * b.v + pose.normal.x * d,
        y: pose.center.y + pose.right.y * b.u + pose.up.y * b.v + pose.normal.y * d,
        z: pose.center.z + pose.right.z * b.u + pose.up.z * b.v + pose.normal.z * d,
      });
      menu.update({ wrist, head, fingertip: p(0.03), time: t });
      menu.update({ wrist, head, fingertip: p(0.0), time: t + 16 });
      menu.update({ wrist, head, fingertip: null, time: t + 32 });
    };
    poke('spot:core', 0);
    expect(onTeleportSpot).toHaveBeenCalledWith('core');
    poke('spot:core', 500);
    expect(onTeleportSpot).toHaveBeenCalledTimes(1);
    poke('exit-lab', 1000);
    expect(onExitLab).toHaveBeenCalledTimes(1);
  });
});
