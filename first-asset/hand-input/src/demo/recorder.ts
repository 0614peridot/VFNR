/**
 * DEMO ONLY — record real HandFrames to use as test fixtures and for tuning config.ts.
 *
 * Usage (remote DevTools on the headset):  recordHands(3)  → records 3 s, then logs JSON.
 * Save the output as fixtures/<gesture>-<device>.json (e.g. fixtures/pinch-quest3.json).
 */
import type { HandFrame } from '../core/types';

export function installRecorder() {
  let until = 0;
  let frames: HandFrame[] = [];
  (globalThis as unknown as { recordHands: (s: number) => void }).recordHands = (seconds: number) => {
    frames = [];
    until = performance.now() + seconds * 1000;
    console.log(`[hand-input] recording ${seconds}s…`);
  };
  return {
    push(frame: HandFrame) {
      if (!until) return;
      if (performance.now() < until) { frames.push(frame); return; }
      until = 0;
      console.log(JSON.stringify(frames));
      console.log(`[hand-input] recorded ${frames.length} frames`);
    },
  };
}
