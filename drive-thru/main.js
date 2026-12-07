// IT Drive-Thru — Stage 3: the camera actually drives now. Real low-poly
// environment (building, lane, menu board + speaker, order window), a
// driver's-seat interior frame, and the intro pull-up + "pull forward to
// the window" move along the lane. Still vanilla Three.js via CDN ES
// modules (import map in index.html) — no build step, matching the rest
// of this site.
//
// World layout (matches the Excalidraw layout Coco sketched): the building
// runs along the car's left (-X) side the whole approach. The car's path is
// a straight line along -Z, and that path is the whole point of the sketch —
// the car drives it, it isn't a parked diorama. On load the camera drives in
// from down the lane and parks at STOPS.pos1 (the menu board); a HUD button
// then drives it on to STOPS.pos2 (the order window). Stage 4 hangs the real
// menu/ticket flow off the "arrived at Stop 1" moment instead of the button.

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
const loadingHint = document.getElementById('loading-hint');
const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const hudLabel = document.getElementById('hud-label');
const hudAdvance = document.getElementById('hud-advance');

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
  // Scene is ready and parked on the resting establishing shot (see
  // APPROACH below) — wait for the visitor to click before the pull-up
  // swoop plays, instead of auto-driving on load.
  loadingHint.textContent = 'ready when you are';
  startBtn.classList.add('ready');
};
startBtn.addEventListener('click', () => {
  startBtn.disabled = true;
  loadingEl.classList.add('hidden');
  hud.hidden = false;
  driveIntoLot(); // the intro pull-up — see "Camera drive" below
});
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

// Approach point: further down the lane from Stop 1, same x/y, so the intro
// move is a straight drive-up along -Z — matching the sketched path — not a
// teleport. Looking at look1 the whole way there (rather than straight down
// -Z) means the board grows and turns into view as you arrive, which is
// also what gives this static-looking geometry real depth cues once it's
// moving: the earlier "flat color swatch" problem was a dead-on, *stopped*
// camera, and actual motion toward an off-axis target fixes that on its own.
const APPROACH = new THREE.Vector3(STOPS.pos1.x, STOPS.pos1.y, STOPS.pos1.z + 9);

setFovForAspect();
camera.position.copy(APPROACH);
camera.lookAt(STOPS.look1);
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

// Vaporwave/TRON accent — a green rim light low along the building base,
// so the palette reads as blue + yellow/orange + purple + green together
// rather than just the three functional glows above. Placeholder until the
// real building-front pass (neon sign, double doors, glowing windows) adds
// actual green-lit geometry for this to key off of.
const accentLight = new THREE.PointLight(0x2bffb0, 1.1, 12);
accentLight.position.set(-2.4, 0.4, -7);
scene.add(accentLight);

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
  position: [-1.7, 1.78, -4],
  rotationY: Math.PI / 2,
  scale: 0.85,
});
placeModel('detail-light-single.glb', {
  position: [-1.92, 2.3, -4.6],
  rotationY: Math.PI / 2,
  scale: 0.3,
});

placeModel('detail-awning-wide.glb', {
  position: [-1.7, 1.7, -10],
  rotationY: Math.PI / 2,
  scale: 0.85,
});
placeModel('detail-light-single.glb', {
  position: [-1.92, 2.2, -10.6],
  rotationY: Math.PI / 2,
  scale: 0.3,
});

// ---------- Driver's-seat interior frame (Stage: full cockpit) ----------
// Parented to the camera (camera-local space) so it stays put on screen
// however the camera moves or turns in later stages — no need to
// re-position it per stop. Reference for *what must be in frame* (wheel,
// A-pillar, rearview mirror, driver's-side mirror, radio) was a GTA V
// cockpit screenshot — that's a composition/completeness reference only,
// not a style target: this stays flat-shaded low-poly, matching the
// Retro Urban Kit dressing outside the windshield, not photoreal.
// The cockpit sits right against the camera and rides along with it as the
// car moves between stops — it can't count on a convenient world light
// being nearby (the board/window point lights only cover their own stop),
// so it's built flat-shaded/unlit like the rest of this scene's retro
// look, not lit MeshStandardMaterial. A near-black *lit* material here
// rendered as literal black against the night sky: correct position,
// invisible anyway, because the diffuse response to whatever light
// happened to reach it was close to zero. Unlit colors read at a
// consistent brightness no matter where in the lot the car is parked.
const interior = new THREE.Group();
const interiorMat = new THREE.MeshBasicMaterial({ color: 0x322c40 });
const trimMat = new THREE.MeshBasicMaterial({ color: 0x463d58 });
const glassMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.88 });

// Dashboard bar along the bottom of the view. Raised from the original
// -0.75 — at this depth (z=-1.1) that sat below the camera's vertical FOV
// and never actually rendered; -0.5 keeps it just inside frame at both the
// landscape and portrait FOV this scene uses.
const dash = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 0.5), interiorMat);
dash.position.set(0, -0.5, -1.1);
interior.add(dash);

// Steering wheel, lower-right, as if the driver is looking left out the
// window. Rim + hub + three spokes, so it actually reads as a wheel instead
// of a bare ring.
const wheel = new THREE.Group();
wheel.position.set(0.55, -0.35, -0.95);
wheel.rotation.x = Math.PI / 2.3;
const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 10, 20), interiorMat);
wheel.add(wheelRim);
const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 12), trimMat);
wheelHub.rotation.x = Math.PI / 2;
wheel.add(wheelHub);
for (let i = 0; i < 3; i++) {
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.03), interiorMat);
  spoke.rotation.z = (i / 3) * Math.PI * 2;
  spoke.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.13, Math.sin((i / 3) * Math.PI * 2) * 0.13, 0);
  wheel.add(spoke);
}
interior.add(wheel);

// Window-frame A-pillars at the left/right edges of the view, angled inward
// at the top like a real windshield frame rather than straight verticals.
const pillarMat = new THREE.MeshBasicMaterial({ color: 0x241f30 });
const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.3, 0.14), pillarMat);
pillarL.position.set(-1.38, 0.25, -1.2);
pillarL.rotation.z = 0.08;
interior.add(pillarL);
const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.3, 0.14), pillarMat);
pillarR.position.set(1.38, 0.25, -1.2);
pillarR.rotation.z = -0.08;
interior.add(pillarR);

// Rearview mirror, mounted on a stalk from the windshield header, centered
// at the top of the view.
const mirrorStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 6), trimMat);
mirrorStalk.position.set(0, 0.68, -1.15);
interior.add(mirrorStalk);
const mirrorHead = new THREE.Group();
mirrorHead.position.set(0, 0.58, -1.17);
const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.04), trimMat);
mirrorHead.add(mirrorHousing);
const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.06), glassMat);
mirrorGlass.position.z = 0.021;
mirrorHead.add(mirrorGlass);
interior.add(mirrorHead);

// Driver's-side mirror, mounted low on the left A-pillar/window edge.
const sideMirror = new THREE.Group();
sideMirror.position.set(-1.3, -0.15, -1.05);
sideMirror.rotation.y = 0.5;
const sideMirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.16), trimMat);
sideMirrorArm.position.z = -0.08;
sideMirror.add(sideMirrorArm);
const sideMirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), trimMat);
sideMirror.add(sideMirrorHousing);
const sideMirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.09), glassMat);
sideMirrorGlass.position.z = 0.026;
sideMirror.add(sideMirrorGlass);
interior.add(sideMirror);

// Radio, set into the dash right of the wheel — a small unlit-emissive
// "display" plus a row of button/knob dots, in the amber tone that already
// reads as "active system" elsewhere in this scene. The display itself is
// a click target: tapping it opens the full-screen Now Playing overlay
// (see "Radio overlay" below), same idea as tapping a car stereo.
const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.1), trimMat);
radioBody.position.set(0.95, -0.42, -1.08);
interior.add(radioBody);
const radioScreen = new THREE.Mesh(
  new THREE.PlaneGeometry(0.22, 0.08),
  new THREE.MeshBasicMaterial({ color: 0xffb62e })
);
radioScreen.position.set(0.95, -0.36, -1.029);
radioScreen.name = 'radioScreen';
interior.add(radioScreen);
const knobMat = new THREE.MeshBasicMaterial({ color: 0x55506a });
for (let k = -1; k <= 1; k += 2) {
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 10), knobMat);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0.95 + k * 0.14, -0.48, -1.03);
  interior.add(knob);
}

camera.add(interior);
scene.add(camera);

// ---------- Camera drive ----------
// A small tween queue rather than a full timeline library — this scene only
// ever needs "ease from A to B over N seconds," twice (so far: intro pull-up,
// pull-forward-to-window; Stage 4+ can push more of the same shape).
let drive = null; // { fromPos, toPos, fromLook, toLook, duration, startT, onDone }
const basePos = new THREE.Vector3(); // settled parked position, for idle sway
let idleSwayEnabled = false;

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function driveTo(toPos, toLook, duration, onDone) {
  idleSwayEnabled = false;
  mouseLookActive = false;
  recenterLook();
  drive = {
    fromPos: camera.position.clone(),
    toPos: toPos.clone(),
    fromLook: drive ? drive.toLook.clone() : lastLookTarget.clone(),
    toLook: toLook.clone(),
    duration: prefersReducedMotion ? 0.001 : duration,
    startT: clock.getElapsedTime(),
    onDone,
  };
}

function driveIntoLot() {
  hudLabel.textContent = 'pulling up…';
  driveTo(STOPS.pos1, STOPS.look1, 3.2, () => {
    hudLabel.textContent = 'Stop 1 — menu board';
    basePos.copy(STOPS.pos1);
    idleSwayEnabled = true;
    mouseLookActive = true;
    hudAdvance.hidden = false;
    hudAdvance.textContent = 'Pull forward →';
    hudAdvance.disabled = false;
  });
}

hudAdvance.addEventListener('click', () => {
  hudAdvance.disabled = true;
  hudLabel.textContent = 'pulling forward…';
  driveTo(STOPS.pos2, STOPS.look2, 2.4, () => {
    hudLabel.textContent = 'Stop 2 — order window';
    basePos.copy(STOPS.pos2);
    idleSwayEnabled = true;
    mouseLookActive = true;
    hudAdvance.hidden = true; // nothing past here yet — Stage 4 picks up from here
  });
});

// Tracks whatever lookAt target is currently "live" (either mid-drive or the
// parked target), so a drive started while another is still finishing — not
// possible from the UI today, but cheap to keep correct — blends from where
// the camera is actually looking rather than snapping.
const lastLookTarget = STOPS.look1.clone();

// ---------- Mouse-look (parked only) ----------
// While driving, the camera keeps looking toward the stop it's arriving at
// (that lerp above) — it's cinematic, not player-directed. Once parked, the
// cursor steers where the driver is looking (toward the board, the mirror,
// whatever), and it's forward/down-the-lane by default: move the cursor off
// the canvas, or just stop moving it, and the view eases back to straight
// ahead on its own rather than staying wherever it was left.
const MAX_YAW = THREE.MathUtils.degToRad(40);
const MAX_PITCH = THREE.MathUtils.degToRad(16);
let targetYaw = 0;
let targetPitch = 0;
let yaw = 0;
let pitch = 0;
let mouseLookActive = false; // true once parked at a stop; false mid-drive and while the radio overlay is open

function onPointerMove(e) {
  if (!mouseLookActive) return;
  const nx = (e.clientX / window.innerWidth) * 2 - 1;
  const ny = (e.clientY / window.innerHeight) * 2 - 1;
  targetYaw = -nx * MAX_YAW;
  targetPitch = -ny * MAX_PITCH;
}
function recenterLook() {
  targetYaw = 0;
  targetPitch = 0;
}
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerleave', recenterLook);
window.addEventListener('blur', recenterLook);

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const t = clock.elapsedTime;

  if (drive) {
    const u = Math.min((t - drive.startT) / drive.duration, 1);
    const eased = easeInOutCubic(u);
    camera.position.lerpVectors(drive.fromPos, drive.toPos, eased);
    const look = new THREE.Vector3().lerpVectors(drive.fromLook, drive.toLook, eased);
    camera.lookAt(look);
    lastLookTarget.copy(look);
    if (u >= 1) {
      const done = drive.onDone;
      drive = null;
      done?.();
    }
  } else if (idleSwayEnabled) {
    if (!prefersReducedMotion) {
      camera.position.x = basePos.x + Math.sin(t * 0.4) * 0.025;
      camera.position.y = basePos.y + Math.sin(t * 0.6) * 0.018;
    }
    // Smoothly chase the cursor-driven target, resting at straight-ahead
    // (yaw/pitch 0) whenever the cursor isn't actively pushing it elsewhere.
    const damp = prefersReducedMotion ? 1 : 1 - Math.pow(0.001, delta || 0.016);
    yaw += (targetYaw - yaw) * damp;
    pitch += (targetPitch - pitch) * damp;
    const dir = new THREE.Vector3(Math.sin(yaw), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(camera.position.clone().add(dir));
    lastLookTarget.copy(camera.position).add(dir);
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
