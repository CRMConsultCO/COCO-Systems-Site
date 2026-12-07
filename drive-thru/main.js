// IT Drive-Thru — Stage 2: real low-poly environment (building, lane, menu
// board + speaker, order window) and a proper driver's-seat interior frame.
// Still vanilla Three.js via CDN ES modules (import map in index.html) — no
// build step, matching the rest of this site.
//
// World layout (matches the Excalidraw layout Coco sketched): the building
// runs along the car's left (-X) side the whole approach. The car's path is
// a straight line along -Z. Stop 1 (menu board + speaker) sits on the
// building wall partway down; Stop 2 (order window) sits further along the
// same wall. Stage 3/4 will animate the camera between STOPS.pos1 and
// STOPS.pos2 for the intro pull-up and the "pull forward to pay" move —
// kept here as named constants so that logic has something fixed to target.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- WebGL capability check ----------
function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
  } catch (e) {
    return false;
  }
}

if (!hasWebGL()) {
  document.getElementById('loading')?.classList.add('hidden');
  document.getElementById('no-webgl').style.display = 'flex';
  throw new Error('WebGL unavailable — showing plain-menu fallback.');
}

// ---------- Loading screen ----------
const loadingEl = document.getElementById('loading');
const barFill = document.getElementById('bar-fill');
const hud = document.getElementById('hud');

// ---------- Asset loading ----------
// Real low-poly GLTF pieces (Kenney "Retro Urban Kit", CC0) start replacing
// hand-coded primitive geometry here, piece by piece. The LoadingManager
// drives the existing progress bar instead of the old fixed-delay fade.
const MODEL_BASE = './assets/models/retro-urban/';
const loadManager = new THREE.LoadingManager();
loadManager.onProgress = (_url, loaded, total) => {
  barFill.style.width = `${Math.round((loaded / total) * 100)}%`;
};
loadManager.onLoad = () => {
  setTimeout(() => {
    loadingEl.classList.add('hidden');
    hud.hidden = false;
  }, 250);
};
const gltfLoader = new GLTFLoader(loadManager);
const modelCache = new Map();

// Loads a .glb once and hands back a fresh clone of its scene graph each call
// (materials are shared, geometry is shared — only the Object3D wrapper is
// cloned — so placing the same piece many times stays cheap).
function placeModel(file, { position, rotationY = 0, scale = 1 } = {}) {
  const key = file;
  const apply = (gltf) => {
    const obj = gltf.scene.clone(true);
    if (position) obj.position.set(position[0], position[1], position[2]);
    obj.rotation.y = rotationY;
    if (typeof scale === 'number') obj.scale.setScalar(scale);
    else obj.scale.set(scale[0], scale[1], scale[2]);
    scene.add(obj);
    return obj;
  };
  if (modelCache.has(key)) {
    return apply(modelCache.get(key));
  }
  gltfLoader.load(
    MODEL_BASE + file,
    (gltf) => {
      modelCache.set(key, gltf);
      apply(gltf);
    },
    undefined,
    (err) => console.error('[drive-thru] failed to load', file, err)
  );
  return null;
}

// ---------- Scene ----------
const app = document.getElementById('app');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07060d);
scene.fog = new THREE.FogExp2(0x120b24, 0.035);

// Base vertical FOV for a normal landscape/desktop view. On a narrow
// portrait phone this gets widened (see setFovForAspect) — otherwise the
// horizontal field of view becomes much narrower than the vertical one,
// and anything close on the car's left (the whole building wall) fills
// the entire screen with no sense of depth or surroundings.
const BASE_VFOV = 62;
const MIN_HFOV_DEG = 52; // never let the *horizontal* FOV get narrower than this

const camera = new THREE.PerspectiveCamera(
  BASE_VFOV,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);

function setFovForAspect() {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  if (aspect < 1) {
    // Portrait: solve for the vertical FOV that keeps the horizontal FOV
    // at MIN_HFOV_DEG, so close-up wall geometry doesn't swallow the frame.
    const halfHRad = THREE.MathUtils.degToRad(MIN_HFOV_DEG / 2);
    const halfVRad = Math.atan(Math.tan(halfHRad) / aspect);
    camera.fov = Math.min(THREE.MathUtils.radToDeg(halfVRad) * 2, 100);
  } else {
    camera.fov = BASE_VFOV;
  }
  camera.updateProjectionMatrix();
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

// ---------- Named stops along the lane (world space) ----------
// Stage 3/4 animate the camera between these; Stage 2 just parks at STOP 1.
// The car's path sits a bit further off the building wall than the menu
// board/window themselves (x = 1.3 vs. the wall-mounted gear at x = -1.9)
// so there's visible depth — the board reads as something mounted on a
// building you're pulling up to, not a wall right against the windshield.
const STOPS = {
  pos1: new THREE.Vector3(1.3, 1.15, -4),   // at the menu board
  look1: new THREE.Vector3(-1.9, 1.25, -4),
  pos2: new THREE.Vector3(1.3, 1.15, -10),  // at the order window
  look2: new THREE.Vector3(-1.9, 1.15, -10),
};

// Stage 2 has no camera animation yet (that's Stage 3's intro pull-up), so
// looking squarely at STOPS.look1 — dead-on at a single flat, close panel —
// gives zero depth cues: no corner, no edge, no perspective, just a lit
// rectangle filling the frame. Until the real approach move exists, aim a
// bit further down the lane instead, so this static shot is a 3/4 view that
// actually reads as a building you're pulling up alongside, not a color
// swatch. Swap this back to STOPS.look1 once Stage 3 drives the camera.
const STAGE2_PREVIEW_LOOK = new THREE.Vector3(-2.6, 1.0, -7.5);

setFovForAspect();
camera.position.copy(STOPS.pos1);
camera.lookAt(STAGE2_PREVIEW_LOOK);
// ---------- Lighting ----------
scene.add(new THREE.AmbientLight(0x22163a, 0.55));

// Menu board glow (amber — matches the "active / what you're ordering" color
// from the layout sketch).
const menuLight = new THREE.PointLight(0xffb62e, 2.4, 10);
menuLight.position.set(-1.8, 1.6, -4);
scene.add(menuLight);

// Order window glow (cyan/blue — functional, distinct from the menu).
const windowLight = new THREE.PointLight(0x2ee6ff, 2, 9);
windowLight.position.set(-1.8, 1.6, -10);
scene.add(windowLight);

// Rooftop neon strip glow, cast down the length of the building.
const neonStripLight = new THREE.PointLight(0xff2ee6, 1.4, 14);
neonStripLight.position.set(-3.6, 2.6, -7);
scene.add(neonStripLight);

// ---------- Ground + lane ----------
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x0b0914, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.9;
scene.add(ground);

// Lane strip: a lighter strip the car drives along, slightly raised to avoid
// z-fighting with the ground plane. Centered under the car's path (x = 1.3),
// wide enough to still read as one continuous lane next to the building.
// Textured with the Retro Urban Kit's real asphalt tile (CC0) instead of a
// flat color swatch.
const asphaltTex = new THREE.TextureLoader(loadManager).load(
  MODEL_BASE + 'Textures/asphalt.png'
);
asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping;
asphaltTex.repeat.set(2, 10);
asphaltTex.colorSpace = THREE.SRGBColorSpace;
const lane = new THREE.Mesh(
  new THREE.PlaneGeometry(4.2, 20),
  new THREE.MeshStandardMaterial({ map: asphaltTex, color: 0x4a4a52, roughness: 0.9 })
);
lane.rotation.x = -Math.PI / 2;
lane.position.set(0.4, -0.89, -6);
scene.add(lane);

// ---------- Building ----------
const building = new THREE.Group();

const buildingBody = new THREE.Mesh(
  new THREE.BoxGeometry(3.2, 3, 16),
  new THREE.MeshStandardMaterial({ color: 0x14101f, roughness: 0.85 })
);
buildingBody.position.set(-3.6, 0.6, -6);
building.add(buildingBody);

// Rooftop neon strip (thin glowing bar along the building's length).
const neonStrip = new THREE.Mesh(
  new THREE.BoxGeometry(3.3, 0.08, 16.2),
  new THREE.MeshStandardMaterial({
    color: 0x2a1030,
    emissive: 0xff2ee6,
    emissiveIntensity: 0.6,
  })
);
neonStrip.position.set(-3.6, 2.15, -6);
building.add(neonStrip);

// A few small lit "windows" along the wall facing the lane, for life.
const paneMat = new THREE.MeshStandardMaterial({
  color: 0x10263a,
  emissive: 0x2ee6ff,
  emissiveIntensity: 0.25,
});
for (let i = 0; i < 5; i++) {
  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.9), paneMat);
  pane.position.set(-1.98, 1.5, -1 - i * 3);
  building.add(pane);
}

scene.add(building);

// ---------- Menu board + speaker (Stop 1) ----------
const menuBoard = new THREE.Mesh(
  new THREE.BoxGeometry(0.15, 1.35, 2.0),
  new THREE.MeshStandardMaterial({
    color: 0x1a1430,
    emissive: 0xffb62e,
    emissiveIntensity: 0.4,
  })
);
menuBoard.position.set(-1.9, 1.2, -4);
scene.add(menuBoard);

const speakerBox = new THREE.Mesh(
  new THREE.BoxGeometry(0.12, 0.4, 0.4),
  new THREE.MeshStandardMaterial({ color: 0x0b0a12, roughness: 0.6 })
);
speakerBox.position.set(-1.9, 0.75, -3.4);
scene.add(speakerBox);
// Small grille dots on the speaker box face — purely decorative, cheap.
const grilleMat = new THREE.MeshStandardMaterial({ color: 0x2a2838 });
for (let gx = -1; gx <= 1; gx++) {
  for (let gy = -1; gy <= 1; gy++) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), grilleMat);
    dot.position.set(-1.83, 0.75 + gy * 0.08, -3.4 + gx * 0.08);
    scene.add(dot);
  }
}

// ---------- Order window (Stop 2) ----------
const orderWindow = new THREE.Mesh(
  new THREE.BoxGeometry(0.12, 0.9, 1.3),
  new THREE.MeshStandardMaterial({
    color: 0x0c1824,
    emissive: 0x2ee6ff,
    emissiveIntensity: 0.45,
  })
);
orderWindow.position.set(-1.9, 1.1, -10);
scene.add(orderWindow);

const windowLedge = new THREE.Mesh(
  new THREE.BoxGeometry(0.3, 0.1, 1.8),
  new THREE.MeshStandardMaterial({ color: 0x1a1726, roughness: 0.7 })
);
windowLedge.position.set(-1.85, 0.55, -10);
scene.add(windowLedge);

// ---------- Real low-poly dressing (pass 1) ----------
// Kenney "Retro Urban Kit" (CC0) pieces mounted at the two stops, replacing
// the bare glowing boxes with an actual awning + light fixture. Building
// shell/roofline tiling and the car model are later passes — this pass
// targets exactly what the camera is looking at in Stage 2's static shot.
placeModel('detail-awning-wide.glb', {
  position: [-1.7, 2.05, -4],
  rotationY: Math.PI / 2,
  scale: 0.85,
});
placeModel('detail-light-single.glb', {
  position: [-1.92, 2.3, -4.6],
  rotationY: Math.PI / 2,
  scale: 0.3,
});

placeModel('detail-awning-wide.glb', {
  position: [-1.7, 1.95, -10],
  rotationY: Math.PI / 2,
  scale: 0.85,
});
placeModel('detail-light-single.glb', {
  position: [-1.92, 2.2, -10.6],
  rotationY: Math.PI / 2,
  scale: 0.3,
});

// ---------- Driver's-seat interior frame ----------
// Parented to the camera (camera-local space) so it stays put on screen
// however the camera moves or turns in later stages — no need to
// re-position it per stop.
const interior = new THREE.Group();
const interiorMat = new THREE.MeshStandardMaterial({ color: 0x100d1a, roughness: 0.8 });

// Dashboard bar along the bottom of the view.
const dash = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 0.5), interiorMat);
dash.position.set(0, -0.75, -1.1);
interior.add(dash);

// Steering wheel, lower-right, as if the driver is looking left out the window.
const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 10, 20), interiorMat);
wheel.position.set(0.55, -0.55, -0.95);
wheel.rotation.x = Math.PI / 2.3;
interior.add(wheel);
const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), interiorMat);
wheelHub.position.copy(wheel.position);
wheelHub.rotation.x = Math.PI / 2;
interior.add(wheelHub);

// Window-frame pillars at the left/right edges of the view.
const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0a0812, roughness: 0.9 });
const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 0.14), pillarMat);
pillarL.position.set(-1.35, 0.1, -1.2);
interior.add(pillarL);
const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 0.14), pillarMat);
pillarR.position.set(1.35, 0.1, -1.2);
interior.add(pillarR);

camera.add(interior);
scene.add(camera);

// ---------- Idle camera sway (skipped under prefers-reduced-motion) ----------
const basePos = camera.position.clone();
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  if (!prefersReducedMotion) {
    camera.position.x = basePos.x + Math.sin(t * 0.4) * 0.025;
    camera.position.y = basePos.y + Math.sin(t * 0.6) * 0.018;
  }

  renderer.render(scene, camera);
}

animate();

// ---------- Resize ----------
window.addEventListener('resize', () => {
  setFovForAspect();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Loading-screen fade is now driven by loadManager.onLoad above, once the
// real GLTF/texture assets finish loading.
