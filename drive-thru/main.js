// IT Drive-Thru — Stage 1: scaffold, placeholder scene, loading screen.
// Vanilla Three.js via CDN ES modules (import map in index.html) — no build step,
// matching the rest of this site. Swap for a bundler later only if the scene
// outgrows this (e.g. needs code-splitting); not needed for Stage 1-4 scope.

import * as THREE from 'three';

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

// ---------- Loading manager (real asset loads hook in here from Stage 2 on) ----------
const loadingEl = document.getElementById('loading');
const barFill = document.getElementById('bar-fill');
const hud = document.getElementById('hud');

const manager = new THREE.LoadingManager();
manager.onProgress = (_url, loaded, total) => {
  const pct = total ? Math.round((loaded / total) * 100) : 100;
  barFill.style.width = pct + '%';
};
manager.onLoad = () => {
  loadingEl.classList.add('hidden');
  hud.hidden = false;
};

// ---------- Scene ----------
const app = document.getElementById('app');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07060d);
scene.fog = new THREE.FogExp2(0x120b24, 0.045);

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
// Driver's-seat eye height, looking toward the menu board. Tuned in Stage 2/3
// once the real car interior and board geometry exist.
camera.position.set(0, 1.15, 2.6);
camera.lookAt(0, 1.2, -4);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

// Lighting: night scene, neon accent lights (placeholder colors/positions —
// Stage 2 swaps these for the real menu-board and restaurant-sign lights).
scene.add(new THREE.AmbientLight(0x22163a, 0.6));

const cyanLight = new THREE.PointLight(0x2ee6ff, 2.2, 12);
cyanLight.position.set(-2, 2, -3);
scene.add(cyanLight);

const magentaLight = new THREE.PointLight(0xff2ee6, 2.2, 12);
magentaLight.position.set(2, 2, -3);
scene.add(magentaLight);

// Ground
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.MeshStandardMaterial({ color: 0x0c0a17, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.9;
scene.add(ground);

// Placeholder "menu board" — Stage 2 replaces this with the real low-poly
// restaurant + board. Keeping it a simple glowing panel for now so the
// camera framing and lighting can be judged before any modeling work starts.
const board = new THREE.Mesh(
  new THREE.BoxGeometry(2.4, 1.6, 0.15),
  new THREE.MeshStandardMaterial({
    color: 0x1a1430,
    emissive: 0x2ee6ff,
    emissiveIntensity: 0.35,
  })
);
board.position.set(0, 1.2, -4);
scene.add(board);

// Placeholder dashboard rim (suggests "inside the car" framing without a
// modeled interior yet).
const dash = new THREE.Mesh(
  new THREE.BoxGeometry(3.2, 0.5, 0.6),
  new THREE.MeshStandardMaterial({ color: 0x15101f, roughness: 0.8 })
);
dash.position.set(0, 0.55, 1.6);
scene.add(dash);

// ---------- Idle camera sway (skipped under prefers-reduced-motion) ----------
const basePos = camera.position.clone();
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  if (!prefersReducedMotion) {
    camera.position.x = basePos.x + Math.sin(t * 0.4) * 0.03;
    camera.position.y = basePos.y + Math.sin(t * 0.6) * 0.02;
  }

  renderer.render(scene, camera);
}

animate();

// ---------- Resize ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Stage 1 has no real assets to load yet, so fade the loading
// screen on a short fixed delay instead of manager.onLoad (which only fires
// once something is queued through `manager`). Stage 2 will load textures/
// models through `manager` and this manual timeout goes away. ----------
setTimeout(() => {
  barFill.style.width = '100%';
  setTimeout(() => {
    loadingEl.classList.add('hidden');
    hud.hidden = false;
  }, 250);
}, 600);
