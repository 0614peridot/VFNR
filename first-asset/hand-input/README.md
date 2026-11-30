# hand-input

Hand-tracking input for VFNR: **joystick walk + snap turn**, **point → pinch to teleport**, **pinch to grab & drop**, **left palm up → wrist menu**,
and **ghost hands with white bone lines** so users can see where their tracked hands are.
Works with the WebXR Hand Input module, so the same code runs on **Quest Browser** and **Android XR Chrome**.

> **This is a reference implementation, not a library.** It is written to be read and re-implemented in your
> own code. Copy what helps, rewrite the rest. Nothing here imports from the app, and the app does not need to
> import from here.

## Run

```bash
cd hand-input
npm install
npm run dev     # HTTPS dev server. Open the "Network" URL on the headset (same Wi-Fi)
npm test        # 46 unit tests, no headset needed
```
Enter VR, put the controllers down, use your hands.
- Either hand: pinch the joystick (floats lower-left in front of you) and drag → walk. Touch ◀ / ▶ → snap turn 30°
- Right hand: point (index out, other fingers curled) → aim line + ring → pinch → teleport
- Either hand: pinch a cube on the table → carry it (turns with your hand) → release over the blue pad → snaps in
- Left hand: palm up → wrist menu above the wrist. Poke with the right index: 1–4 quick teleport (Lobby / Bridge / Core / Cooling), Settings, Exit lab
- Both hands are drawn as a translucent ghost + white bone lines, visible through objects

## How it is layered

```
WebXR frame
   │
   ▼
adapters/webxr-hand.ts   XRInputSource.hand → HandFrame              (only file that touches WebXR)
   │
   ▼
core/                    HandFrame → gestures → start/end events     (pure TS, no three, no IWSDK)
   │  detect-pinch · detect-point · detect-palm-up · gesture-events · config
   ▼
features/                gestures → callbacks you provide            (no three, no IWSDK)
   │  teleport.ts   findTarget(ray), teleportTo(pos), onAim(state)
   │  wrist-menu.ts onShow(), onHide(), onAnchor(wrist, normal), setSuppressed()
   │  grab.ts       findGrabbable(point, r), onHover, onGrab, onMove(pose), findDropZone, onZoneHover, onDrop
   │  grab-math.ts  palm orientation → rotation delta (so held objects turn with the hand)
   │  wrist-menu-panel.ts  Figma wristMenu layout → poke hit areas; onTeleportSpot(spot), onSettings, onExitLab
   │  poke-buttons.ts      fingertip presses on any flat world-space panel (reuse for popups / quiz)
   │
locomotion/              move / turn / teleport math + joystick      (no three, no IWSDK)
   │  player-pose.ts      PlayerPose {position, yaw}; moveBy, snapTurn, teleportHeadTo (turn/teleport around the head)
   │  virtual-joystick.ts pinch-drag → move {x,y}; touch arrows → onTurn; state = Figma `controller` variants
   │  joystick-anchor.ts  where the joystick floats; lazy follow
   │  locomotion-config.ts speed, snap angle, radii
   │
adapters/webxr-reference-space.ts  PlayerPose → offset XRReferenceSpace; readHeadPose()
visuals/hand-ghost.ts    HandFrame → ghost hand + white lines        (three.js; the only visual worth keeping)
   ▼
demo/main.ts             graybox Three.js scene wiring it together   (throwaway, do not merge)
```
Dependencies only point downward. Each file starts with **Role / Input / Output / Porting** notes.

## Merging into the app — what to take

| Take | Why | Effort |
|---|---|---|
| `core/config.ts` numbers | Thresholds tuned on device. The most valuable part | copy values |
| `core/detect-*.ts` | Pure functions, ~30–50 lines each | copy or rewrite |
| `core/gesture-events.ts` | Debounce → start/end events. Rewrite in your input system's style if you have one | optional |
| `features/teleport.ts`, `features/wrist-menu.ts` | The interaction rules (aim grace, cooldown, disable while grabbing, hide menu during task popup) | re-implement with the same callbacks |
| `adapters/webxr-hand.ts` | Only if you don't already read hand joints | optional |
| `features/grab.ts` (+ `grab-math.ts`) | Grab only on a pinch that *starts* near the object, keeps grab offset + rotation, drop on tracking loss, drop zones. Your scene supplies `findGrabbable` / `findDropZone`; your physics handles the fall | re-implement with the same callbacks |
| `features/wrist-menu-panel.ts` | Button rects copied from Figma px (`WRIST_MENU_LAYOUT`), 0.5 mm/px; panel faces the head but freezes while poked; current spot can't be re-pressed | copy the layout, re-implement the rest |
| `features/poke-buttons.ts` | Press only from the front, once per touch, cooldown. Reusable for task popups and quiz options | copy or re-implement |
| `locomotion/player-pose.ts` | Turn/teleport keep the head in place (no sideways slide). Same pose works for a rig: `rig.position = pose.position; rig.rotation.y = pose.yaw` | copy |
| `locomotion/virtual-joystick.ts` | Grab radius, deadzone, one-turn-per-touch, carries along while walking (`translateAnchor`) | re-implement or copy |
| `visuals/hand-ghost.ts` + `core/hand-skeleton.ts` | Ghost hand + white lines. Self-contained Three.js class; colors/opacity are options | copy |
| `adapters/webxr-reference-space.ts` | Only if you move the player by offsetting the reference space (no rig) | optional |
| `adapters/iwsdk.ts` | Only if you adopt IWSDK's locomotion (parabolic arc, landing validation) | optional, delete otherwise |
| `demo/` (incl. `joystick-view.ts`), `tests/`, `fixtures/` | Testing aids / placeholder visuals | don't merge |

**Three connection points** in your app:
1. **Input source** → build a `HandFrame` per hand per frame (or use the adapter).
2. **`teleportTo(pos)`** → your locomotion (reference-space offset, rig, or IWSDK locomotor). Plus `findTarget(ray)` = your walkable-floor raycast.
3. **Wrist menu `onShow/onHide/onAnchor`** → your world-space panel. Call `setSuppressed(true)` while a task popup is open.
4. **Locomotion** → keep one `PlayerPose`; apply it to your reference space or rig. Each frame:
   `joystick.update(...)` → if `phase === 'active'`, `moveBy(pose, delta)` and `joystick.translateAnchor(delta)`;
   `teleport.setEnabled(!joystick.isEngaged('right'))` so a joystick pinch never teleports.
5. **Wrist menu** → `wristMenu.update(left)`; while visible `menuPanel.update({ wrist, head, fingertip: right index tip, time })`;
   `wristMenu.setHeld(menuPanel.isEngaged())` so the menu doesn't close mid-poke. Map `onTeleportSpot('lobby'|'bridge'|'core'|'cooling')`
   to the spawn points in `first-asset/src/vfnr-room.js` (sample / bridge / core / cooling = keys 1–4), and call
   `menuPanel.setCurrentSpot(...)` when the user teleports another way (keys, gesture → `null`).
   Draw the panel from `WristMenuPanelState` with your UI (demo: `demo/wrist-menu-view.ts`).
6. **Grab** → `grab.update(hands, tracker, events)` each frame. Pinch priority is **joystick > grab > teleport**:
   `grab.setEnabled(h, !joystick.isEngaged(h))`, `teleport.setEnabled(!joystick.isEngaged('right') && !grab.isEngaged('right'))`.
   Call `grab.releaseAll()` when a popup opens or a tutorial step ends.
   Full priority with the menu: **wrist menu (right index on panel) > joystick > grab > teleport**.
7. **Hands** → `new HandGhost()` per hand, `update(handFrame, { pinching })`. Replace your current hand model with it
   (or keep yours and add only the lines).

Keeps the existing project rule: input mapping stays separate from tutorial logic — features only emit callbacks.

## Design references
Figma › *Ford Nuclear Reactor V2* › UI: `Tutorial - control` (joystick move / turn, teleport), component `controller`, `Tutorial - Grab & Drop`, `Tutorial - wrist menu`, components
`instructionChip` (default = instructing, active = gesture in progress) and `wristMenu`.
UI tokens live in `../design-system/` (not imported here on purpose).

## Known limits / next steps
- Thresholds in `config.ts` are first guesses from the WebXR joint model. **Tune on Quest 3 and Android XR** with
  recordings (`recordHands(3)` in the demo, save to `fixtures/`).
- Demo teleport uses a straight ray onto a flat floor. Production should use a parabolic arc and validate the
  landing surface (IWSDK locomotion does both).
- Joystick placement (`anchor` in `locomotion-config.ts`) and speed are first guesses — tune on device. Swap the
  placeholder `demo/joystick-view.ts` for the Figma `controller` component.
- Smooth turning is intentionally not offered (comfort). Add it to `player-pose.ts` if the SME asks.
- Grab: no throwing, by design — objects are placed, not thrown. The demo's
  "gravity" just snaps to table/floor; use real physics or a tween. `grabRadius` 6 cm / `hoverRadius` 12 cm are first guesses.
- Two-hand grab (pass object between hands) works only as release-then-grab; direct hand-off is not handled.
- Wrist menu: panel size (`metresPerPx`) and offset above the wrist are first guesses — check reach and legibility on
  device. Settings / Exit lab only fire callbacks; their flows (settings screen, exit confirm) are separate.
- Pointing uses the system aim ray when available, else the index knuckle direction.
