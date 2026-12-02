import * as THREE from 'three';
import { readHandFrame } from '../hand-input/src/adapters/webxr-hand.ts';
import { offsetSpaceFor, readHeadPose } from '../hand-input/src/adapters/webxr-reference-space.ts';
import { GestureTracker } from '../hand-input/src/core/gesture-events.ts';
import { HandTeleport } from '../hand-input/src/features/teleport.ts';
import { WristMenu } from '../hand-input/src/features/wrist-menu.ts';
import { WristMenuPanel } from '../hand-input/src/features/wrist-menu-panel.ts';
import { anchorFromHead } from '../hand-input/src/locomotion/joystick-anchor.ts';
import { locomotionConfig } from '../hand-input/src/locomotion/locomotion-config.ts';
import { moveBy, snapTurn, teleportAndFace } from '../hand-input/src/locomotion/player-pose.ts';
import { VirtualJoystick } from '../hand-input/src/locomotion/virtual-joystick.ts';
import { HandGhost } from '../hand-input/src/visuals/hand-ghost.ts';
import { JoystickView } from '../hand-input/src/demo/joystick-view.ts';
import { WristMenuView } from '../hand-input/src/demo/wrist-menu-view.ts';

const v3 = point => new THREE.Vector3(point.x, point.y, point.z);
const point = vector => ({ x: vector.x, y: vector.y, z: vector.z });

export function createXRHandControls({ renderer, scene, camera, meshes, getSpots, isSuppressed, onStatus, tutorial }) {
  const ghosts = { left: new HandGhost(), right: new HandGhost() };
  const joystickView = new JoystickView();
  const menuView = new WristMenuView([
    { label: 'Move with the joystick', done: false },
    { label: 'Pinch to teleport', done: false },
    { label: 'Use snap turn', done: false },
    { label: 'Open the wrist menu', done: false },
  ]);
  scene.add(ghosts.left.object, ghosts.right.object, joystickView.object, menuView.object);

  const aimLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: 0x618ae6, depthTest: false }),
  );
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.22, 32),
    new THREE.MeshBasicMaterial({ color: 0x77d3c8, side: THREE.DoubleSide, depthTest: false }),
  );
  aimLine.renderOrder = marker.renderOrder = 12;
  marker.rotation.x = -Math.PI / 2;
  aimLine.visible = marker.visible = false;
  scene.add(aimLine, marker);

  const floorRaycaster = new THREE.Raycaster();
  const normalMatrix = new THREE.Matrix3();
  const worldNormal = new THREE.Vector3();
  function findTarget(ray) {
    floorRaycaster.set(v3(ray.origin), v3(ray.direction).normalize());
    floorRaycaster.far = 12;
    for (const hit of floorRaycaster.intersectObjects(meshes.filter(mesh => !mesh.userData.nonSolid), false)) {
      if (!hit.face) continue;
      normalMatrix.getNormalMatrix(hit.object.matrixWorld);
      worldNormal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
      if (worldNormal.y > 0.55) return point(hit.point);
    }
    return null;
  }

  const wallRaycaster = new THREE.Raycaster();
  const floorCheckRaycaster = new THREE.Raycaster();
  const walkDirection = new THREE.Vector3();
  function canWalk(delta) {
    if (!head) return false;
    const solids = meshes.filter(mesh => !mesh.userData.nonSolid);
    const distance = Math.hypot(delta.x, delta.z);
    if (!distance) return true;

    walkDirection.set(delta.x, 0, delta.z).normalize();
    wallRaycaster.set(v3(head.position).add(new THREE.Vector3(0, -0.35, 0)), walkDirection);
    wallRaycaster.far = distance + 0.22;
    for (const hit of wallRaycaster.intersectObjects(solids, false)) {
      if (!hit.face) continue;
      normalMatrix.getNormalMatrix(hit.object.matrixWorld);
      worldNormal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
      if (Math.abs(worldNormal.y) < 0.55) return false;
    }

    const candidate = new THREE.Vector3(head.position.x + delta.x, head.position.y + 0.4, head.position.z + delta.z);
    floorCheckRaycaster.set(candidate, new THREE.Vector3(0, -1, 0));
    floorCheckRaycaster.far = 3;
    for (const hit of floorCheckRaycaster.intersectObjects(solids, false)) {
      if (!hit.face) continue;
      normalMatrix.getNormalMatrix(hit.object.matrixWorld);
      worldNormal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
      if (worldNormal.y > 0.55 && head.position.y - hit.point.y > 0.8 && head.position.y - hit.point.y < 2.4) return true;
    }
    return false;
  }

  let baseRefSpace = null;
  let pose = { position: { x: 0, y: 0, z: 0 }, yaw: 0 };
  let head = null;
  let menuWrist = null;
  let lastTime = 0;

  function applyPose(next) {
    pose = next;
    if (baseRefSpace) renderer.xr.setReferenceSpace(offsetSpaceFor(baseRefSpace, pose));
  }

  // lookAt (optional): turn the user toward this point on arrival, like the desktop 1–4 keys do.
  function teleportTo(target, spot = null, lookAt = undefined) {
    if (!head) return;
    applyPose(teleportAndFace(pose, target, head.position, head.forward, lookAt));
    menuPanel.setCurrentSpot(spot);
    onStatus?.(spot ? `Teleported to ${spot}.` : 'Teleported.');
  }

  function turn(direction) {
    if (!head) return;
    const angle = locomotionConfig.turn.snapAngle;
    applyPose(snapTurn(pose, direction === 'left' ? angle : -angle, head.position));
    onStatus?.(`Snap turned ${direction}.`);
  }

  const tracker = new GestureTracker();
  const teleport = new HandTeleport({
    hand: 'right',
    findTarget,
    teleportTo: target => teleportTo(target),
    onAim: state => {
      aimLine.visible = !!state;
      marker.visible = !!state?.target;
      if (!state) return;
      const end = state.target ? v3(state.target) : v3(state.ray.origin).addScaledVector(v3(state.ray.direction), 3);
      aimLine.geometry.setFromPoints([v3(state.ray.origin), end]);
      if (state.target) marker.position.copy(v3(state.target)).add(new THREE.Vector3(0, 0.015, 0));
    },
  });
  const joystick = new VirtualJoystick({ onTurn: turn });
  const wristMenu = new WristMenu({
    hand: 'left',
    onShow: () => onStatus?.('Wrist menu opened.'),
    onHide: () => { menuWrist = null; menuPanel.reset(); },
    onAnchor: wrist => { menuWrist = wrist; },
  });
  const menuPanel = new WristMenuPanel({
    onTeleportSpot: spot => { const s = getSpots()[spot]; teleportTo(s, spot, s.lookAt); },
    onSettings: () => onStatus?.('Settings are not available in this prototype.'),
    onExitLab: () => renderer.xr.getSession()?.end(),
  });

  function start(startFloor) {
    baseRefSpace = renderer.xr.getReferenceSpace();
    pose = { position: { ...startFloor }, yaw: 0 };
    head = null;
    lastTime = 0;
    menuPanel.setCurrentSpot('lobby');
    applyPose(pose);
  }

  function stop() {
    baseRefSpace = null;
    head = null;
    menuWrist = null;
    aimLine.visible = marker.visible = false;
    joystickView.object.visible = menuView.object.visible = false;
    ghosts.left.update(null);
    ghosts.right.update(null);
  }

  function update(time, frame) {
    if (!frame || !baseRefSpace) return;
    const refSpace = renderer.xr.getReferenceSpace();
    if (!refSpace) return;
    const hands = {};
    for (const source of frame.session.inputSources) {
      const handFrame = readHandFrame(source, frame, refSpace, time);
      if (handFrame) hands[handFrame.handedness] = handFrame;
    }

    const events = [];
    for (const hand of ['left', 'right']) {
      const handFrame = hands[hand];
      events.push(...(handFrame ? tracker.update(handFrame) : tracker.lose(hand, time)));
      ghosts[hand].update(handFrame ?? null, { pinching: tracker.isActive(hand, 'pinch') });
    }

    head = readHeadPose(frame, refSpace);
    if (head && tutorial?.isActive()) {
      joystickView.object.visible = menuView.object.visible = false;
      aimLine.visible = marker.visible = false;
      tutorial.updateXR({
        head,
        fingertip: hands.right?.joints['index-finger-tip'] ?? hands.left?.joints['index-finger-tip'] ?? null,
        time,
      });
      teleport.setEnabled(false);
      lastTime = time;
      return;
    }
    if (head) {
      // Keep the panel locked to the viewer instead of waiting for a large head turn.
      // VirtualJoystick ignores anchor changes while the handle is held.
      joystick.setAnchor(anchorFromHead(head.position, head.forward));
    }
    const joystickState = joystick.update(hands, tracker, events, time);
    const anchor = joystick.getAnchor();
    if (joystickState.phase === 'active' && anchor && (joystickState.move.x || joystickState.move.y)) {
      const deltaTime = lastTime ? Math.min(0.05, (time - lastTime) / 1000) : 0;
      const speed = locomotionConfig.move.maxSpeed * deltaTime;
      const delta = {
        x: (anchor.right.x * joystickState.move.x + anchor.forward.x * joystickState.move.y) * speed,
        y: 0,
        z: (anchor.right.z * joystickState.move.x + anchor.forward.z * joystickState.move.y) * speed,
      };
      if (canWalk(delta)) {
        applyPose(moveBy(pose, delta));
        joystick.translateAnchor(delta);
      }
    }
    lastTime = time;
    joystickView.update(anchor, joystickState);

    wristMenu.setSuppressed(!!isSuppressed?.());
    wristMenu.update(hands.left ?? null, tracker);
    let menuState = null;
    if (wristMenu.isVisible() && menuWrist && head) {
      menuState = menuPanel.update({
        wrist: menuWrist,
        head: head.position,
        fingertip: hands.right?.joints['index-finger-tip'] ?? null,
        time,
      });
    }
    wristMenu.setHeld(menuPanel.isEngaged());
    menuView.update(menuState);
    const rightOnMenu = !!menuState && menuPanel.isEngaged();
    teleport.setEnabled(!rightOnMenu && !joystick.isEngaged('right'));
    teleport.update(hands.right ?? null, tracker, events);
  }

  return { start, stop, update };
}
