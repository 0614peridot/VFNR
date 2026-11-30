import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { nextPlacementPhase } from './iron-wire-placement.js';

const viewport = document.querySelector('#viewport');
const asset = document.querySelector('#asset');
const step = document.querySelector('#step');
const resetButton = document.querySelector('#reset');
const home = new THREE.Vector3(-0.58, 1.10, -1.65);
const target = new THREE.Vector3(0.58, 1.10, -1.65);
const dropRadius = 0.25;

function makeLabel(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = 2;
  return {
    sprite,
    set(text) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#13273a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f0f5fa';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 56px sans-serif';
      ctx.fillText(text, 512, 64, 950);
      texture.needsUpdate = true;
    },
  };
}

async function loadModel() {
  const loader = new GLTFLoader();
  for (const name of ['sample-paddle.glb', 'stuffer.glb']) {
    const url = new URL('./models/' + name, document.baseURI);
    try {
      const response = await fetch(url);
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) continue;
      const { scene } = await loader.parseAsync(await response.arrayBuffer(), new URL('./', url).href);
      const bounds = new THREE.Box3().setFromObject(scene);
      const size = bounds.getSize(new THREE.Vector3());
      const max = Math.max(size.x, size.y, size.z);
      if (!Number.isFinite(max) || max <= 0) continue;
      return { name, model: scene, center: bounds.getCenter(new THREE.Vector3()), scale: 0.55 / max };
    } catch (error) {
      console.warn('Could not load ' + name, error);
    }
  }
  return null;
}

async function main() {
  const result = await loadModel();
  if (!result) {
    asset.textContent = 'No usable model found. Add stuffer.glb or sample-paddle.glb to first-asset/public/models, then refresh.';
    step.textContent = 'Model required.';
    return;
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  viewport.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#17293a');
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7f9cb6, 2.2));
  const light = new THREE.DirectionalLight(0xffffff, 3.2);
  light.position.set(1, 4, 3);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(43, 1, 0.025, 30);
  function desktopCamera() {
    camera.position.set(0, 2.75, 1.65);
    camera.lookAt(0, 1.28, -1.65);
    camera.updateMatrixWorld(true);
  }
  desktopCamera();

  const { name, model, center, scale } = result;
  const sample = new THREE.Group();
  model.scale.setScalar(scale);
  model.position.copy(center).multiplyScalar(-scale);
  sample.add(model);
  scene.add(sample);
  asset.textContent = name === 'sample-paddle.glb'
    ? 'Loaded the exported sample paddle.'
    : 'Loaded stuffer.glb as a stand-in. Add sample-paddle.glb to use the actual Iron Wire model.';

  // Procedural UI marker; no new model assets are included in the project.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(dropRadius - 0.025, dropRadius, 64),
    new THREE.MeshBasicMaterial({ color: '#65d9ff', side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(target).y -= 0.16;
  scene.add(ring);
  const dropLabel = makeLabel(0.60, 0.10);
  dropLabel.set('Bridge drop-off');
  dropLabel.sprite.position.copy(target).add(new THREE.Vector3(0, 0.42, 0));
  scene.add(dropLabel.sprite);
  const statusLabel = makeLabel(1.35, 0.17);
  statusLabel.sprite.position.set(0, 1.9, -2.0);
  scene.add(statusLabel.sprite);

  const raycaster = new THREE.Raycaster();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ring.position.y);
  const sampleBounds = new THREE.Box3();
  const point = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  let phase = 'ready';
  let owner = null;

  function status(text) {
    step.textContent = text;
    statusLabel.set(text);
  }
  function overTarget() {
    return nextPlacementPhase(phase, 'drop', sample.position, target, dropRadius) === 'placed';
  }
  function updateRing() {
    ring.material.color.set(phase === 'placed' || overTarget() ? '#8df5ae' : '#65d9ff');
  }
  function reset() {
    phase = nextPlacementPhase(phase, 'reset');
    owner = null;
    sample.position.copy(home);
    status('Pick up the sample.');
    updateRing();
  }
  function aim() {
    if (!raycaster.ray.intersectPlane(dragPlane, point)) return false;
    sample.position.x = THREE.MathUtils.clamp(point.x, -1.40, 1.40);
    sample.position.z = THREE.MathUtils.clamp(point.z, -2.6, -0.85);
    updateRing();
    return true;
  }
  function hitsSample() {
    sample.updateWorldMatrix(true, true);
    sampleBounds.setFromObject(sample).expandByScalar(0.085);
    return raycaster.ray.intersectsBox(sampleBounds);
  }
  function pick(input) {
    phase = nextPlacementPhase(phase, 'pick');
    owner = input;
    status('Move the sample to the bridge ring.');
  }
  function place() {
    phase = nextPlacementPhase(phase, 'drop', sample.position, target, dropRadius);
    if (phase !== 'placed') {
      status('Outside the ring. Aim at the bridge and try again.');
      return;
    }
    sample.position.copy(target);
    owner = null;
    updateRing();
    status('Sample placed. Prototype complete.');
  }
  function pointerRay(event) {
    const bounds = renderer.domElement.getBoundingClientRect();
    ndc.set(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height);
    raycaster.setFromCamera(ndc, camera);
  }
  renderer.domElement.addEventListener('pointermove', (event) => {
    if (renderer.xr.isPresenting || phase !== 'holding' || owner !== 'pointer') return;
    pointerRay(event);
    aim();
  });
  renderer.domElement.addEventListener('click', (event) => {
    if (renderer.xr.isPresenting) return;
    viewport.focus({ preventScroll: true });
    pointerRay(event);
    if (phase === 'ready' && hitsSample()) pick('pointer');
    else if (phase === 'holding' && aim()) place();
  });
  viewport.addEventListener('keydown', (event) => {
    if (renderer.xr.isPresenting) return;
    if (event.code === 'Space') {
      event.preventDefault();
      if (event.repeat) return;
      if (phase === 'ready') pick('keyboard');
      else if (phase === 'holding') place();
    }
    if (phase !== 'holding') return;
    const deltas = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] };
    if (!Object.hasOwn(deltas, event.code)) return;
    event.preventDefault();
    owner = 'keyboard';
    const [x, z] = deltas[event.code];
    sample.position.x = THREE.MathUtils.clamp(sample.position.x + x, -1.40, 1.40);
    sample.position.z = THREE.MathUtils.clamp(sample.position.z + z, -2.6, -0.85);
    updateRing();
  });

  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i);
    const ray = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -3)]),
      new THREE.LineBasicMaterial({ color: '#c5eaff' }),
    );
    controller.add(ray);
    controller.addEventListener('select', () => {
      controller.updateWorldMatrix(true, false);
      raycaster.setFromXRController(controller);
      if (phase === 'ready' && hitsSample()) pick(controller);
      else if (phase === 'holding' && owner === controller && aim()) place();
    });
    controller.addEventListener('disconnected', () => { if (owner === controller) reset(); });
    scene.add(controller);
  }

  function resize() {
    if (renderer.xr.isPresenting || !viewport.clientWidth || !viewport.clientHeight) return;
    camera.aspect = viewport.clientWidth / viewport.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(viewport.clientWidth, viewport.clientHeight, false);
  }
  new ResizeObserver(resize).observe(viewport);
  renderer.xr.addEventListener('sessionstart', () => {
    if (phase === 'holding') reset();
    camera.position.set(0, 0, 0);
    camera.quaternion.identity();
    camera.updateMatrixWorld(true);
  });
  renderer.xr.addEventListener('sessionend', () => {
    if (phase === 'holding') reset();
    desktopCamera();
    resize();
  });
  resetButton.disabled = false;
  resetButton.addEventListener('click', reset);
  reset();
  resize();
  document.querySelector('#actions').append(VRButton.createButton(renderer));
  renderer.setAnimationLoop(() => {
    if (renderer.xr.isPresenting && phase === 'holding' && owner instanceof THREE.Object3D && owner.visible) {
      owner.updateWorldMatrix(true, false);
      raycaster.setFromXRController(owner);
      aim();
    }
    renderer.render(scene, camera);
  });
}

main().catch((error) => {
  console.error(error);
  step.textContent = '3D preview could not start. Try Chrome or Edge with graphics acceleration enabled.';
});
