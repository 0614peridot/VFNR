/**
 * DEMO ONLY — graybox scene to try the gestures on Quest / Android XR. Not meant to be merged.
 *
 * Shows how the layers connect:  WebXR → adapters/webxr-hand → core/GestureTracker → features/* → host callbacks.
 * Everything visual (line, marker, panel, colors) is a throwaway placeholder.
 *
 * Try:
 *   any hand:   pinch the joystick (lower-left, in front of you) and drag → walk; release → stop
 *               touch the ◀ / ▶ arrows next to it → snap turn 30°
 *   right hand: point (index out, other fingers curled) → aim line + ring on the floor → pinch → teleport
 *   left hand:  turn palm up → wrist menu appears above the wrist. Poke it with your right index finger:
 *               1–4 quick teleport (Lobby / Bridge / Core / Cooling), Settings, Exit lab (logged only)
 *   any hand:   pinch a small cube on the table → carry it (it turns with your hand) → open the pinch over the
 *               blue pad → it snaps in. Dropped elsewhere it falls to the table / floor.
 *   both hands: drawn as ghost hands with white bone lines (visible through objects)
 */
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { readHandFrame } from '../adapters/webxr-hand';
import { offsetSpaceFor, readHeadPose, type HeadPose } from '../adapters/webxr-reference-space';
import { GestureTracker } from '../core/gesture-events';
import type { GestureEvent, HandFrame, Handedness, Ray, Vec3 } from '../core/types';
import { HandGrab, type Grabbable } from '../features/grab';
import { HandTeleport } from '../features/teleport';
import { WristMenu } from '../features/wrist-menu';
import { QUICK_SPOTS, WristMenuPanel, type QuickSpotId, type WristMenuPanelState } from '../features/wrist-menu-panel';
import { anchorFromHead, shouldReanchor } from '../locomotion/joystick-anchor';
import { locomotionConfig } from '../locomotion/locomotion-config';
import { IDENTITY_POSE, moveBy, snapTurn, teleportHeadTo, type PlayerPose } from '../locomotion/player-pose';
import { VirtualJoystick } from '../locomotion/virtual-joystick';
import { HandGhost } from '../visuals/hand-ghost';
import { JoystickView } from './joystick-view';
import { WristMenuView } from './wrist-menu-view';
import { installRecorder } from './recorder';

// ---- scene -----------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer, { optionalFeatures: ['hand-tracking'] }));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9dde3);
scene.add(new THREE.HemisphereLight(0xffffff, 0x888888, 2));
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 100);
camera.position.set(0, 1.6, 0);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0xbfc4cc }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor, new THREE.GridHelper(30, 30, 0x888888, 0xaaaaaa));
for (let i = 0; i < 6; i++) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1 + i * 0.2, 0.6), new THREE.MeshStandardMaterial({ color: 0x6a6f7a }));
  box.position.set(Math.sin(i) * 5, box.geometry.parameters.height / 2, -3 - i * 1.5);
  scene.add(box);
}

// Ghost hands (replaces XRHandModelFactory). Drawn from our own HandFrames, so they are always in world space.
const ghosts: Record<Handedness, HandGhost> = { left: new HandGhost(), right: new HandGhost() };
scene.add(ghosts.left.object, ghosts.right.object);
const joystickView = new JoystickView();
scene.add(joystickView.object);

// ---- grab & drop props (placeholder for the tutorial sample + its tray) -------
const TABLE_TOP = 0.85;
const table = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.45), new THREE.MeshStandardMaterial({ color: 0x4a505c }));
table.position.set(0, TABLE_TOP - 0.025, -0.6);
const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 32), new THREE.MeshStandardMaterial({ color: 0x618ae6, transparent: true, opacity: 0.5 }));
pad.position.set(0.3, TABLE_TOP + 0.005, -0.6);
scene.add(table, pad);
const props = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>>();
[0xe0a458, 0x77d3c8, 0xd7d9de].forEach((color, i) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), new THREE.MeshStandardMaterial({ color }));
  m.position.set(-0.3 + i * 0.12, TABLE_TOP + 0.03, -0.6);
  props.set(`cube-${i}`, m);
  scene.add(m);
});

// ---- placeholder visuals ---------------------------------------------------
const aimLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x618ae6 }));
const marker = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.22, 32), new THREE.MeshBasicMaterial({ color: 0x77d3c8, side: THREE.DoubleSide }));
marker.rotation.x = -Math.PI / 2;
aimLine.visible = marker.visible = false;
scene.add(aimLine, marker);

// Wrist menu (drawn from the Figma layout) + graybox quick-teleport spots.
// In the app these are the spawn points in first-asset/src/vfnr-room.js (samplePoint, bridgePoint, corePoint, coolingPoint).
const SPOTS: Record<QuickSpotId, Vec3> = {
  lobby: { x: 0, y: 0, z: 0 },
  bridge: { x: 0, y: 0, z: -6 },
  core: { x: 4, y: 0, z: -9 },
  cooling: { x: -4, y: 0, z: -9 },
};
for (const spot of QUICK_SPOTS) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), new THREE.MeshBasicMaterial({ color: 0x618ae6, transparent: true, opacity: 0.35 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(SPOTS[spot.id].x, 0.005, SPOTS[spot.id].z);
  scene.add(m);
}
const menuView = new WristMenuView([
  { label: 'Moving around', done: true },
  { label: 'Teleport', done: true },
  { label: 'Grab & Drop', done: false },
  { label: 'Wrist menu', done: false },
]);
scene.add(menuView.object);

const v3 = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);
const log = (s: string) => { const el = document.getElementById('log'); if (el) el.textContent = s; };

// ---- host callbacks the features need --------------------------------------
const raycaster = new THREE.Raycaster();
function findTarget(ray: Ray): Vec3 | null {
  raycaster.set(v3(ray.origin), v3(ray.direction));
  raycaster.far = 10;
  const hit = raycaster.intersectObject(floor)[0];
  return hit ? { x: hit.point.x, y: hit.point.y, z: hit.point.z } : null;
}

// ---- locomotion: one PlayerPose, applied by offsetting the reference space --------
let baseRefSpace: XRReferenceSpace | null = null;
let pose: PlayerPose = IDENTITY_POSE;
let head: HeadPose | null = null;
renderer.xr.addEventListener('sessionstart', () => { baseRefSpace = renderer.xr.getReferenceSpace(); pose = IDENTITY_POSE; });
function applyPose(next: PlayerPose): void {
  pose = next;
  if (baseRefSpace) renderer.xr.setReferenceSpace(offsetSpaceFor(baseRefSpace, pose));
}
function teleportTo(t: Vec3): void {
  if (!head) return;
  applyPose(teleportHeadTo(pose, t, head.position));
  log(`teleported to ${t.x.toFixed(2)}, ${t.z.toFixed(2)}`);
}
function teleportGesture(t: Vec3): void {
  teleportTo(t);
  menuPanel.setCurrentSpot(null); // free teleport → no quick spot selected
}
function turn(dir: 'left' | 'right'): void {
  if (!head) return;
  const a = locomotionConfig.turn.snapAngle;
  applyPose(snapTurn(pose, dir === 'left' ? a : -a, head.position));
}

// ---- wiring ----------------------------------------------------------------
const tracker = new GestureTracker();
const teleport = new HandTeleport({
  hand: 'right',
  findTarget,
  teleportTo: teleportGesture,
  onAim: (state) => {
    aimLine.visible = !!state;
    marker.visible = !!state?.target;
    if (!state) return;
    const end = state.target ? v3(state.target) : v3(state.ray.origin).addScaledVector(v3(state.ray.direction), 3);
    aimLine.geometry.setFromPoints([v3(state.ray.origin), end]);
    if (state.target) marker.position.copy(v3(state.target)).setY(0.01);
  },
});
let menuWrist: Vec3 | null = null;
const wristMenu = new WristMenu({
  hand: 'left',
  onShow: () => log('wrist menu'),
  onHide: () => { menuWrist = null; menuPanel.reset(); },
  onAnchor: (wrist) => { menuWrist = wrist; },
});
const menuPanel = new WristMenuPanel({
  onTeleportSpot: (spot) => { teleportTo(SPOTS[spot]); log(`quick teleport → ${spot}`); },
  onSettings: () => log('Settings (separate flow)'),
  onExitLab: () => log('Exit lab (confirm popup in the app)'),
});
const joystick = new VirtualJoystick({ onTurn: turn });
const box3 = new THREE.Box3();
const grab = new HandGrab({
  findGrabbable(point, radius): Grabbable | null {
    let best: Grabbable | null = null;
    let bestD = radius;
    for (const [id, m] of props) {
      const d = box3.setFromObject(m).distanceToPoint(v3(point));
      if (d <= bestD) { bestD = d; best = { id, position: { ...m.position }, rotation: { x: m.quaternion.x, y: m.quaternion.y, z: m.quaternion.z, w: m.quaternion.w } }; }
    }
    return best;
  },
  onHover: (_hand, id) => { for (const [pid, m] of props) m.material.emissive.setHex(pid === id ? 0x333333 : 0x000000); },
  onGrab: (hand, id) => log(`${hand} grabbed ${id}`),
  onMove: (_hand, id, pose) => {
    const m = props.get(id)!;
    m.position.copy(v3(pose.position));
    m.quaternion.set(pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w);
  },
  findDropZone: (_id, p) => (Math.hypot(p.x - pad.position.x, p.z - pad.position.z) < 0.09 && p.y < TABLE_TOP + 0.25 ? 'pad' : null),
  onZoneHover: (_id, zone) => { pad.material.opacity = zone ? 1 : 0.5; },
  onDrop: (hand, id, zone) => {
    const m = props.get(id)!;
    if (zone === 'pad') {
      m.position.set(pad.position.x, TABLE_TOP + 0.04, pad.position.z);
      m.quaternion.identity();
    } else {
      // Placeholder "gravity": land on the table if above it, else on the floor. Use your physics instead.
      const onTable = Math.abs(m.position.x - table.position.x) < 0.45 && Math.abs(m.position.z - table.position.z) < 0.225 && m.position.y > TABLE_TOP;
      m.position.y = (onTable ? TABLE_TOP : 0) + 0.03;
    }
    log(`${hand} dropped ${id}${zone ? ' on ' + zone : ''}`);
  },
});
const recorder = installRecorder();

let lastTime = 0;
renderer.setAnimationLoop((time, frame) => {
  if (frame) {
    const refSpace = renderer.xr.getReferenceSpace();
    const hands: Partial<Record<Handedness, HandFrame>> = {};
    if (refSpace) {
      for (const source of frame.session.inputSources) {
        const hf = readHandFrame(source, frame, refSpace, time);
        if (hf) hands[hf.handedness] = hf;
      }
    }
    const events: GestureEvent[] = [];
    for (const h of ['left', 'right'] as const) {
      const hf = hands[h];
      events.push(...(hf ? tracker.update(hf) : tracker.lose(h, time)));
      if (hf) recorder.push(hf);
      ghosts[h].update(hf ?? null, { pinching: tracker.isActive(h, 'pinch') });
    }

    // Joystick: keep it near the body, read it, walk.
    head = refSpace ? readHeadPose(frame, refSpace) : null;
    if (head) {
      const desired = anchorFromHead(head.position, head.forward);
      if (shouldReanchor(joystick.getAnchor(), desired)) joystick.setAnchor(desired);
    }
    const js = joystick.update(hands, tracker, events, time);
    const a = joystick.getAnchor();
    if (js.phase === 'active' && a && (js.move.x || js.move.y)) {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      const k = locomotionConfig.move.maxSpeed * dt;
      const d = { x: (a.right.x * js.move.x + a.forward.x * js.move.y) * k, y: 0, z: (a.right.z * js.move.x + a.forward.z * js.move.y) * k };
      applyPose(moveBy(pose, d));
      joystick.translateAnchor(d);
    }
    lastTime = time;
    joystickView.update(a, js);

    // Wrist menu: left palm up shows it, right index pokes it. Kept open while the finger is on it.
    wristMenu.update(hands.left ?? null, tracker);
    let menuState: WristMenuPanelState | null = null;
    if (wristMenu.isVisible() && menuWrist && head) {
      menuState = menuPanel.update({ wrist: menuWrist, head: head.position, fingertip: hands.right?.joints['index-finger-tip'] ?? null, time });
    }
    wristMenu.setHeld(menuPanel.isEngaged());
    menuView.update(menuState);
    const rightOnMenu = !!menuState && menuPanel.isEngaged();

    // Grab & drop. One pinch / finger, one owner: wrist menu > joystick > grab > teleport.
    for (const h of ['left', 'right'] as const) grab.setEnabled(h, !joystick.isEngaged(h) && !(h === 'right' && rightOnMenu));
    grab.update(hands, tracker, events);
    teleport.setEnabled(!rightOnMenu && !joystick.isEngaged('right') && !grab.isEngaged('right'));
    teleport.update(hands.right ?? null, tracker, events);
    if (events.length) log(events.map((e) => `${e.hand} ${e.gesture} ${e.phase}`).join('\n'));
  }
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
