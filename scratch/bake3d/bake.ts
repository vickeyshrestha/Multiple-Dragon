// Offline baker: renders a .glb head-on (or top-down) with an orthographic camera to a transparent PNG.
// Open /scratch/bake3d/bake.html?file=door&view=front&px=1024 in a browser; the result lands in window.__out.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const q = new URLSearchParams(location.search);
const file = q.get('file')!;
const view = q.get('view') ?? 'front';
const px = +(q.get('px') ?? 1024);
const env = +(q.get('env') ?? 1);
const crop = q.get('crop'); // optional "x0,x1,y0,y1" in model units (front: x/y, top: x/z)
const yaw = +(q.get('yaw') ?? 0);
const pitch = +(q.get('pitch') ?? 0);
const w = window as unknown as { __out?: string; __info?: unknown; __err?: string };

try {
  const gltf = await new GLTFLoader().loadAsync(`./in/${file}.glb`);
  const root = gltf.scene;
  root.rotation.y = (yaw * Math.PI) / 180;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  let x0 = box.min.x, x1 = box.max.x, y0 = view === 'top' ? box.min.z : box.min.y, y1 = view === 'top' ? box.max.z : box.max.y;
  if (crop) [x0, x1, y0, y1] = crop.split(',').map(Number);
  const aw = x1 - x0, ah = y1 - y0;
  const W = aw >= ah ? px : Math.round((px * aw) / ah);
  const H = aw >= ah ? Math.round((px * ah) / aw) : px;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = +(q.get('exp') ?? 1);
  renderer.setClearColor(0x000000, 0);
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(root);
  if (env) scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.AmbientLight(0xffffff, +(q.get('amb') ?? 0.35)));
  const key = new THREE.DirectionalLight(0xffffff, +(q.get('key') ?? 1.6));
  key.position.set(-0.6, 1, 0.8).multiplyScalar(100);
  scene.add(key);
  const cam = new THREE.OrthographicCamera(-aw / 2, aw / 2, ah / 2, -ah / 2, 0.01, 10000);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, far = Math.max(size.x, size.y, size.z) * 4;
  if (view === 'top') {
    cam.position.set(cx, box.max.y + far, cy);
    cam.up.set(0, 0, -1);
    cam.lookAt(cx, box.min.y, cy);
  } else if (view === 'back') {
    cam.position.set(cx, cy, box.min.z - far);
    cam.lookAt(cx, cy, c.z);
    cam.left = aw / 2; cam.right = -aw / 2; // keep model x left-to-right as seen from the front
  } else {
    cam.position.set(cx, cy, box.max.z + far);
    if (pitch) cam.position.y += Math.tan((pitch * Math.PI) / 180) * far;
    cam.lookAt(cx, cy, c.z);
  }
  cam.far = far * 3;
  if (q.get('depth')) {
    // depth pass across the model's own thickness (front view): white = nearest
    cam.near = far - 0.05;
    cam.far = far + size.z + 0.05;
    scene.environment = null;
    scene.overrideMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  }
  cam.updateProjectionMatrix();
  renderer.render(scene, cam);
  w.__info = { W, H, box: [box.min.toArray(), box.max.toArray()], crop: [x0, x1, y0, y1] };
  w.__out = renderer.domElement.toDataURL('image/png');
} catch (e) {
  w.__err = String((e as Error)?.stack ?? e);
}
