import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import './style.css';

const viewport = document.querySelector('#viewport');
const status = document.querySelector('#status');

async function start() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#182736');
  const target = new THREE.Vector3(0, 1.35, -1.4);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 50);
  camera.position.set(1.0, 1.8, 0.25);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.xr.enabled = true;
  viewport.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.minDistance = 0.35;
  controls.maxDistance = 6;
  controls.update();
  controls.saveState();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7d8694, 2));
  const keyLight = new THREE.DirectionalLight(0xffffff, 3);
  keyLight.position.set(3, 4, 2);
  scene.add(keyLight);

  function resize() {
    if (renderer.xr.isPresenting) return;
    const { clientWidth: width, clientHeight: height } = viewport;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(viewport);
  resize();
  renderer.setAnimationLoop(() => renderer.render(scene, camera));

  try {
    const modelUrl = new URL(import.meta.env.BASE_URL + 'models/stuffer.glb', document.baseURI);
    const response = await fetch(modelUrl);
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
      throw new Error('The GLB file is missing or the URL returned a webpage.');
    }
    const bytes = await response.arrayBuffer();
    const { scene: model } = await new GLTFLoader().parseAsync(bytes, new URL('./', modelUrl).href);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const extent = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(extent) || extent <= 0) throw new Error('The GLB has no visible geometry.');
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = 0.9 / extent;
    const frame = new THREE.Group();
    frame.scale.setScalar(scale);
    frame.position.copy(target).addScaledVector(center, -scale);
    frame.add(model);
    scene.add(frame);

    status.textContent = 'Loaded stuffer.glb · ' + (bytes.byteLength / 1024).toFixed(1) + ' KiB';
  } catch (error) {
    console.error(error);
    status.textContent = 'Could not load the model. Put your exported GLB at public/models/stuffer.glb, then refresh.';
    return;
  }

  renderer.xr.addEventListener('sessionstart', () => {
    controls.enabled = false;
    camera.position.set(0, 0, 0);
    camera.quaternion.identity();
    camera.updateMatrixWorld(true);
  });
  renderer.xr.addEventListener('sessionend', () => {
    controls.enabled = true;
    controls.reset();
    resize();
  });
  document.body.appendChild(VRButton.createButton(renderer));
}

start().catch((error) => {
  console.error(error);
  status.textContent = 'The viewer could not start. Try a current Edge or Chrome browser with graphics acceleration enabled.';
});
