import * as THREE from './vendor/three.module.min.js';

// ---------------------------------------------------------------------------
// Configuration & Mobile Performance Profile
// ---------------------------------------------------------------------------
const STAGE_COUNT = 6;
const STEP_ANGLE = (Math.PI * 2) / STAGE_COUNT; // 60° per mini stage
const STAGE_RADIUS = 4.65;
const MINI_ORBIT_RADIUS = 2.94;
const MINI_HEIGHT = 0.58;

const isMobileDevice =
  window.matchMedia('(max-width: 720px)').matches ||
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const GEO_SEGMENTS = isMobileDevice ? 48 : 84;
const TORUS_RADIAL = isMobileDevice ? 12 : 20;
const TORUS_TUBULAR = isMobileDevice ? 64 : 112;
const SHADOW_SIZE = isMobileDevice ? 1024 : 2048;

// Exact measured metadata from assets/goat-1..6.png so every goat sits
// dead-centered and firmly grounded on top of its 3D mini pedestal.
const GOAT_CONFIGS = [
  {
    src: './assets/goat-1.png', // Holding mandarin orange (福)
    width: 512,
    height: 469,
    botPad: 0.026,
    centerX: 0.473,
    targetHeight: 1.48,
    sinkY: 0.06,
    shadowRx: 0.48,
    shadowRz: 0.34,
    hoverBase: 0.0,
    floatAmp: 0.0,
    swayAmp: 0.022,
  },
  {
    src: './assets/goat-2.png', // Standing smiling
    width: 512,
    height: 422,
    botPad: 0.055,
    centerX: 0.503,
    targetHeight: 1.38,
    sinkY: 0.08,
    shadowRx: 0.44,
    shadowRz: 0.32,
    hoverBase: 0.0,
    floatAmp: 0.0,
    swayAmp: 0.028,
  },
  {
    src: './assets/goat-3.png', // Happy Shopping bag
    width: 512,
    height: 455,
    botPad: 0.053,
    centerX: 0.483,
    targetHeight: 1.48,
    sinkY: 0.07,
    shadowRx: 0.46,
    shadowRz: 0.32,
    hoverBase: 0.0,
    floatAmp: 0.0,
    swayAmp: 0.036,
  },
  {
    src: './assets/goat-4.png', // Resting on golden cloud
    width: 512,
    height: 421,
    botPad: 0.067,
    centerX: 0.484,
    targetHeight: 1.36,
    sinkY: 0.0,
    shadowRx: 0.55,
    shadowRz: 0.35,
    hoverBase: 0.14,
    floatAmp: 0.06,
    swayAmp: 0.018,
  },
  {
    src: './assets/goat-5.png', // Lion dance head & red cape
    width: 512,
    height: 494,
    botPad: 0.028,
    centerX: 0.518,
    targetHeight: 1.54,
    sinkY: 0.06,
    shadowRx: 0.46,
    shadowRz: 0.32,
    hoverBase: 0.0,
    floatAmp: 0.0,
    swayAmp: 0.04,
  },
  {
    src: './assets/goat-6.png', // Pot of gold coins
    width: 512,
    height: 512,
    botPad: 0.041,
    centerX: 0.502,
    targetHeight: 1.48,
    sinkY: 0.06,
    shadowRx: 0.46,
    shadowRz: 0.34,
    hoverBase: 0.0,
    floatAmp: 0.0,
    swayAmp: 0.02,
  },
];

// DOM elements
const canvas = document.getElementById('stage-canvas');
const fallbackEl = document.getElementById('webgl-fallback');
const spinLeftBtn = document.getElementById('spin-left');
const spinRightBtn = document.getElementById('spin-right');
const tiltSlider = document.getElementById('tilt-slider');
const tiltValueEl = document.getElementById('tilt-value');
const resetBtn = document.getElementById('reset-btn');
const stageDotButtons = Array.from(document.querySelectorAll('.stage-dot'));

// ---------------------------------------------------------------------------
// Renderer & Scene
// ---------------------------------------------------------------------------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: isMobileDevice ? 'default' : 'high-performance',
  });
} catch {
  fallbackEl.hidden = false;
  throw new Error('WebGL initialization failed.');
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  34,
  window.innerWidth / Math.max(window.innerHeight, 1),
  0.1,
  140
);

// ---------------------------------------------------------------------------
// Lightweight Procedural Canvas Textures
// ---------------------------------------------------------------------------
function createStudioEnvMap(glRenderer) {
  const pmrem = new THREE.PMREMGenerator(glRenderer);
  pmrem.compileEquirectangularShader();

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0.0, '#72aee6');
  g.addColorStop(0.32, '#eaf3fc');
  g.addColorStop(0.49, '#fff9eb');
  g.addColorStop(0.53, '#d7bf96');
  g.addColorStop(0.75, '#8c7252');
  g.addColorStop(1.0, '#4f4030');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);

  const strips = [
    [55, 26, 55, 18, 'rgba(255, 252, 240, 0.95)'],
    [175, 22, 65, 15, 'rgba(255, 246, 222, 0.92)'],
    [128, 54, 110, 9, 'rgba(255, 255, 255, 0.85)'],
    [20, 64, 45, 11, 'rgba(255, 226, 168, 0.65)'],
    [220, 64, 40, 11, 'rgba(255, 232, 182, 0.65)'],
  ];
  for (const [x, y, w, h, color] of strips) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const rawTex = new THREE.CanvasTexture(c);
  rawTex.colorSpace = THREE.SRGBColorSpace;
  rawTex.mapping = THREE.EquirectangularReflectionMapping;
  const envRT = pmrem.fromEquirectangular(rawTex);
  rawTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

function createCreamDeckTexture() {
  const size = isMobileDevice ? 512 : 768;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const rad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.5);
  rad.addColorStop(0.0, '#efe5d0');
  rad.addColorStop(0.28, '#e9dfd0');
  rad.addColorStop(0.64, '#efe7d8');
  rad.addColorStop(0.92, '#dfd3bf');
  rad.addColorStop(1.0, '#c2b098');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6; i++) {
    const a0 = i * STEP_ANGLE - STEP_ANGLE / 2;
    const wedge = ctx.createLinearGradient(
      cx + Math.cos(a0) * size * 0.18,
      cy + Math.sin(a0) * size * 0.18,
      cx + Math.cos(a0 + STEP_ANGLE) * size * 0.18,
      cy + Math.sin(a0 + STEP_ANGLE) * size * 0.18
    );
    wedge.addColorStop(0, 'rgba(255, 252, 244, 0.28)');
    wedge.addColorStop(0.5, 'rgba(220, 204, 180, 0.14)');
    wedge.addColorStop(1, 'rgba(255, 252, 244, 0.26)');
    ctx.fillStyle = wedge;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, size * 0.5, a0, a0 + STEP_ANGLE);
    ctx.closePath();
    ctx.fill();
  }

  for (const rr of [size * 0.145, size * 0.445, size * 0.462]) {
    ctx.strokeStyle = 'rgba(196, 156, 76, 0.42)';
    ctx.lineWidth = Math.max(1.5, size * 0.0025);
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPedestalTopTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.5);
  grad.addColorStop(0.0, '#fcf8ef');
  grad.addColorStop(0.68, '#f1e7d2');
  grad.addColorStop(0.9, '#e0cda8');
  grad.addColorStop(1.0, '#c2a56e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(182, 138, 62, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHubCenterTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx - 16, cy - 16, 12, cx, cy, size * 0.5);
  grad.addColorStop(0.0, '#fbf3df');
  grad.addColorStop(0.55, '#e8d7b7');
  grad.addColorStop(0.9, '#c9aa6c');
  grad.addColorStop(1.0, '#a6823e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(STEP_ANGLE);
    ctx.fillStyle = 'rgba(143, 34, 29, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(8, -54);
    ctx.lineTo(0, -72);
    ctx.lineTo(-8, -54);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(143, 34, 29, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(217, 176, 92, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.18, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftGlowTexture(innerRgba, midRgba) {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.38, midRgba);
  g.addColorStop(1.0, 'rgba(255, 220, 130, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(alpha = 0.56) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
  g.addColorStop(0.0, `rgba(54, 28, 12, ${alpha})`);
  g.addColorStop(0.54, `rgba(54, 28, 12, ${alpha * 0.52})`);
  g.addColorStop(1.0, 'rgba(54, 28, 12, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function createFrontMedallionTexture() {
  const size = 192;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const bg = ctx.createRadialGradient(cx, cy - 12, 8, cx, cy, size * 0.5);
  bg.addColorStop(0.0, '#c2903c');
  bg.addColorStop(0.68, '#8a5d1c');
  bg.addColorStop(1.0, '#5a3a10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#fff7d4';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255, 224, 130, 0.9)';
  ctx.shadowBlur = 12;

  ctx.beginPath();
  ctx.arc(0, 0, 42, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 42, Math.PI * 0.12, Math.PI * 0.88);
  ctx.stroke();

  const drawHead = (angle) => {
    const r = 42;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillStyle = '#fff7d4';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(11, 8);
    ctx.lineTo(-11, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawHead(Math.PI * 1.88);
  drawHead(Math.PI * 0.88);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------------------
// Environment & Lighting Rig
// ---------------------------------------------------------------------------
scene.environment = createStudioEnvMap(renderer);
scene.environmentIntensity = 0.92;

const hemiLight = new THREE.HemisphereLight('#d9eeff', '#c99f6d', 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight('#fff4dc', 2.05);
keyLight.position.set(6.5, 11.5, 8.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 32;
const d = 6.2;
keyLight.shadow.camera.left = -d;
keyLight.shadow.camera.right = d;
keyLight.shadow.camera.top = d;
keyLight.shadow.camera.bottom = -d;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.025;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight('#ffe4ad', 1.15);
rimLight.position.set(-7.5, 5.2, -7.8);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight('#b5dbff', 0.56);
fillLight.position.set(-6.0, 4.0, 6.0);
scene.add(fillLight);

const frontSpotLight = new THREE.PointLight('#ffd57a', 1.5, 7.5, 1.6);
frontSpotLight.position.set(0, 2.35, MINI_ORBIT_RADIUS + 0.65);
scene.add(frontSpotLight);

// ---------------------------------------------------------------------------
// Shared Materials
// ---------------------------------------------------------------------------
const goldMat = new THREE.MeshStandardMaterial({
  color: '#e0b760',
  metalness: 0.88,
  roughness: 0.24,
});

const goldBrightMat = new THREE.MeshStandardMaterial({
  color: '#f5da92',
  metalness: 0.92,
  roughness: 0.17,
});

const goldDarkMat = new THREE.MeshStandardMaterial({
  color: '#9c732e',
  metalness: 0.86,
  roughness: 0.34,
});

const crimsonMat = new THREE.MeshPhysicalMaterial({
  color: '#8f1d17',
  metalness: 0.16,
  roughness: 0.23,
  clearcoat: 0.72,
  clearcoatRoughness: 0.18,
});

const crimsonDeepMat = new THREE.MeshPhysicalMaterial({
  color: '#6e1612',
  metalness: 0.18,
  roughness: 0.32,
});

const creamDeckMat = new THREE.MeshStandardMaterial({
  map: createCreamDeckTexture(),
  metalness: 0.06,
  roughness: 0.48,
});

const pedestalTopMat = new THREE.MeshStandardMaterial({
  map: createPedestalTopTexture(),
  metalness: 0.04,
  roughness: 0.44,
});

const hubCenterMat = new THREE.MeshStandardMaterial({
  map: createHubCenterTexture(),
  metalness: 0.16,
  roughness: 0.36,
});

const bulbGlowTex = createSoftGlowTexture(
  'rgba(255, 252, 232, 0.95)',
  'rgba(255, 212, 118, 0.45)'
);
const heroAuraTex = createSoftGlowTexture(
  'rgba(255, 240, 186, 0.52)',
  'rgba(255, 208, 108, 0.22)'
);
const pedestalShadowTex = createContactShadowTexture(0.46);
const goatShadowTex = createContactShadowTexture(0.76);

// Soft drop shadow underneath floating stage
const stageDropShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(13.5, 13.5),
  new THREE.MeshBasicMaterial({
    map: pedestalShadowTex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  })
);
stageDropShadow.rotation.x = -Math.PI / 2;
stageDropShadow.position.y = -2.1;
scene.add(stageDropShadow);

// ---------------------------------------------------------------------------
// Revolving Stage Group
// ---------------------------------------------------------------------------
const stageTurntable = new THREE.Group();
scene.add(stageTurntable);

function buildMainStageBody() {
  const deckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(4.24, 4.24, 0.18, GEO_SEGMENTS),
    creamDeckMat
  );
  deckMesh.position.y = -0.09;
  deckMesh.receiveShadow = true;
  stageTurntable.add(deckMesh);

  const crimsonProfile = [
    new THREE.Vector2(0.0, -0.82),
    new THREE.Vector2(2.8, -0.8),
    new THREE.Vector2(3.75, -0.7),
    new THREE.Vector2(4.26, -0.54),
    new THREE.Vector2(4.56, -0.34),
    new THREE.Vector2(4.65, -0.14),
    new THREE.Vector2(4.62, 0.08),
    new THREE.Vector2(4.52, 0.2),
    new THREE.Vector2(4.24, 0.16),
    new THREE.Vector2(4.2, -0.04),
    new THREE.Vector2(3.9, -0.08),
  ];
  const crimsonRimGeo = new THREE.LatheGeometry(crimsonProfile, GEO_SEGMENTS);
  crimsonRimGeo.computeVertexNormals();
  const crimsonRim = new THREE.Mesh(crimsonRimGeo, crimsonMat);
  crimsonRim.castShadow = true;
  crimsonRim.receiveShadow = true;
  stageTurntable.add(crimsonRim);

  const outerGoldTorus = new THREE.Mesh(
    new THREE.TorusGeometry(4.55, 0.135, TORUS_RADIAL, TORUS_TUBULAR),
    goldMat
  );
  outerGoldTorus.rotation.x = Math.PI / 2;
  outerGoldTorus.position.y = 0.09;
  outerGoldTorus.castShadow = true;
  outerGoldTorus.receiveShadow = true;
  stageTurntable.add(outerGoldTorus);

  const lowerGoldTorus = new THREE.Mesh(
    new THREE.TorusGeometry(4.63, 0.068, Math.max(10, TORUS_RADIAL - 4), TORUS_TUBULAR),
    goldBrightMat
  );
  lowerGoldTorus.rotation.x = Math.PI / 2;
  lowerGoldTorus.position.y = -0.14;
  stageTurntable.add(lowerGoldTorus);

  const innerLipTorus = new THREE.Mesh(
    new THREE.TorusGeometry(4.21, 0.062, Math.max(10, TORUS_RADIAL - 4), TORUS_TUBULAR),
    goldBrightMat
  );
  innerLipTorus.rotation.x = Math.PI / 2;
  innerLipTorus.position.y = 0.065;
  innerLipTorus.receiveShadow = true;
  stageTurntable.add(innerLipTorus);

  const grooveTorus = new THREE.Mesh(
    new THREE.TorusGeometry(4.36, 0.05, Math.max(8, TORUS_RADIAL - 6), TORUS_TUBULAR),
    crimsonDeepMat
  );
  grooveTorus.rotation.x = Math.PI / 2;
  grooveTorus.position.y = 0.145;
  stageTurntable.add(grooveTorus);

  const underRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.88, 0.075, 10, GEO_SEGMENTS),
    goldDarkMat
  );
  underRing.rotation.x = Math.PI / 2;
  underRing.position.y = -0.64;
  stageTurntable.add(underRing);

  const underPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.1, 0.14, Math.max(32, GEO_SEGMENTS - 16)),
    goldDarkMat
  );
  underPlate.position.y = -0.82;
  stageTurntable.add(underPlate);
}

function buildCenterHub() {
  const hub = new THREE.Group();

  const hubShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 2.8),
    new THREE.MeshBasicMaterial({
      map: pedestalShadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  hubShadow.rotation.x = -Math.PI / 2;
  hubShadow.position.y = 0.005;
  hub.add(hubShadow);

  const hubProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.16, 0.0),
    new THREE.Vector2(1.15, 0.07),
    new THREE.Vector2(1.06, 0.13),
    new THREE.Vector2(0.98, 0.25),
    new THREE.Vector2(0.92, 0.31),
    new THREE.Vector2(0.84, 0.3),
    new THREE.Vector2(0.0, 0.3),
  ];
  const hubGeo = new THREE.LatheGeometry(hubProfile, 48);
  hubGeo.computeVertexNormals();
  const hubMesh = new THREE.Mesh(hubGeo, crimsonMat);
  hubMesh.castShadow = true;
  hubMesh.receiveShadow = true;
  hub.add(hubMesh);

  const baseGold = new THREE.Mesh(
    new THREE.TorusGeometry(1.11, 0.055, 12, 48),
    goldMat
  );
  baseGold.rotation.x = Math.PI / 2;
  baseGold.position.y = 0.055;
  hub.add(baseGold);

  const topGold = new THREE.Mesh(
    new THREE.TorusGeometry(0.91, 0.048, 12, 48),
    goldBrightMat
  );
  topGold.rotation.x = Math.PI / 2;
  topGold.position.y = 0.31;
  topGold.castShadow = true;
  hub.add(topGold);

  const topPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.86, 0.04, 48),
    hubCenterMat
  );
  topPlate.position.y = 0.305;
  topPlate.receiveShadow = true;
  hub.add(topPlate);

  for (let i = 0; i < STAGE_COUNT; i++) {
    const angle = i * STEP_ANGLE + STEP_ANGLE / 2;
    const armGroup = new THREE.Group();
    armGroup.rotation.y = angle;

    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.046, 0.44, 10),
      goldBrightMat
    );
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, 0.1, 1.19);
    arm.castShadow = true;
    armGroup.add(arm);

    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), goldBrightMat);
    bead.position.set(0, 0.1, 1.38);
    bead.castShadow = true;
    armGroup.add(bead);

    hub.add(armGroup);
  }

  stageTurntable.add(hub);
}

const spokeBulbs = [];
function buildRadialSpokes() {
  const bulbGeo = new THREE.SphereGeometry(0.095, 14, 10);
  const socketGeo = new THREE.TorusGeometry(0.115, 0.024, 10, 20);
  const bulbDistances = [1.85, 2.75, 3.62];

  const glowStripMat = new THREE.MeshStandardMaterial({
    color: '#fff4cf',
    emissive: '#ffcf6b',
    emissiveIntensity: 0.58,
    roughness: 0.3,
    metalness: 0.05,
  });

  for (let i = 0; i < STAGE_COUNT; i++) {
    const angle = i * STEP_ANGLE + STEP_ANGLE / 2;
    const spoke = new THREE.Group();
    spoke.rotation.y = angle;

    const railLen = 2.86;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, railLen), goldMat);
    rail.position.set(0, 0.025, 2.74);
    rail.receiveShadow = true;
    rail.castShadow = true;
    spoke.add(rail);

    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.082, railLen + 0.02),
        goldBrightMat
      );
      strip.position.set(side * 0.145, 0.041, 2.74);
      strip.castShadow = true;
      strip.receiveShadow = true;
      spoke.add(strip);
    }

    const glowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.022, railLen - 0.08),
      glowStripMat
    );
    glowStrip.position.set(0, 0.052, 2.74);
    spoke.add(glowStrip);

    bulbDistances.forEach((dist, bIdx) => {
      const socket = new THREE.Mesh(socketGeo, goldBrightMat);
      socket.rotation.x = Math.PI / 2;
      socket.position.set(0, 0.068, dist);
      spoke.add(socket);

      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fffdf2',
        emissive: '#ffd573',
        emissiveIntensity: 1.45,
        roughness: 0.16,
        metalness: 0.0,
      });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.scale.set(1, 0.72, 1);
      bulb.position.set(0, 0.078, dist);
      spoke.add(bulb);

      const haloMat = new THREE.SpriteMaterial({
        map: bulbGlowTex,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(0.68, 0.68, 1);
      halo.position.set(0, 0.14, dist);
      spoke.add(halo);

      spokeBulbs.push({ mat: bulbMat, haloMat, phase: i * 1.05 + bIdx * 0.55 });
    });

    stageTurntable.add(spoke);
  }
}

// ---------------------------------------------------------------------------
// 6 Mini Stages + Volumetric 3D-feel Goat Standees (No pins or numbers!)
// ---------------------------------------------------------------------------
const miniStages = [];
const textureLoader = new THREE.TextureLoader();

// Subtle stacked edge colors give every 2D goat real physical standee depth
// when viewed slightly off-angle as the stage revolves!
const EDGE_LAYERS = isMobileDevice
  ? [
      { z: -0.018, color: '#e6d8c8' },
      { z: -0.036, color: '#cbb59e' },
      { z: -0.054, color: '#9f866e' },
    ]
  : [
      { z: -0.015, color: '#efe3d5' },
      { z: -0.03, color: '#dccab6' },
      { z: -0.045, color: '#c4ab93' },
      { z: -0.06, color: '#a38971' },
      { z: -0.075, color: '#826a54' },
    ];

function buildMiniStages() {
  const miniSegs = isMobileDevice ? 36 : 56;
  const miniProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.9, 0.0),
    new THREE.Vector2(0.9, 0.09),
    new THREE.Vector2(0.84, 0.16),
    new THREE.Vector2(0.8, 0.26),
    new THREE.Vector2(0.75, 0.44),
    new THREE.Vector2(0.72, 0.56),
    new THREE.Vector2(0.67, 0.58),
    new THREE.Vector2(0.0, 0.58),
  ];
  const miniBodyGeo = new THREE.LatheGeometry(miniProfile, miniSegs);
  miniBodyGeo.computeVertexNormals();

  const sharedBaseShadowGeo = new THREE.PlaneGeometry(2.38, 2.38);
  const sharedGoatShadowGeo = new THREE.PlaneGeometry(1, 1);

  for (let i = 0; i < STAGE_COUNT; i++) {
    const cfg = GOAT_CONFIGS[i];
    const angle = i * STEP_ANGLE;

    const pivot = new THREE.Group();
    pivot.position.set(
      Math.sin(angle) * MINI_ORBIT_RADIUS,
      0,
      Math.cos(angle) * MINI_ORBIT_RADIUS
    );
    pivot.rotation.y = angle;

    // Pedestal contact shadow on main cream deck
    const shadowDisc = new THREE.Mesh(
      sharedBaseShadowGeo,
      new THREE.MeshBasicMaterial({
        map: pedestalShadowTex,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.006;
    pivot.add(shadowDisc);

    // Sculpted crimson mini stage body (clean — NO skirt labels or pins)
    const body = new THREE.Mesh(miniBodyGeo, crimsonMat);
    body.castShadow = true;
    body.receiveShadow = true;
    pivot.add(body);

    const baseGold = new THREE.Mesh(
      new THREE.TorusGeometry(0.885, 0.042, 12, miniSegs),
      goldMat
    );
    baseGold.rotation.x = Math.PI / 2;
    baseGold.position.y = 0.075;
    baseGold.castShadow = true;
    pivot.add(baseGold);

    const midGold = new THREE.Mesh(
      new THREE.TorusGeometry(0.795, 0.026, 10, miniSegs),
      goldBrightMat
    );
    midGold.rotation.x = Math.PI / 2;
    midGold.position.y = 0.27;
    pivot.add(midGold);

    const topGold = new THREE.Mesh(
      new THREE.TorusGeometry(0.705, 0.044, 14, miniSegs),
      goldBrightMat
    );
    topGold.rotation.x = Math.PI / 2;
    topGold.position.y = 0.57;
    topGold.castShadow = true;
    pivot.add(topGold);

    const ledRingMat = new THREE.MeshStandardMaterial({
      color: '#fff4cc',
      emissive: '#ffcf66',
      emissiveIntensity: i === 0 ? 1.8 : 0.65,
      roughness: 0.25,
      metalness: 0.05,
    });
    const ledRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.648, 0.02, 10, miniSegs),
      ledRingMat
    );
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = 0.582;
    pivot.add(ledRing);

    const topPad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.642, 0.642, 0.02, miniSegs),
      pedestalTopMat
    );
    topPad.position.y = MINI_HEIGHT - 0.005;
    topPad.receiveShadow = true;
    pivot.add(topPad);

    // -----------------------------------------------------------------
    // Grounded Contact Shadow + Directional Cast Shadow on Pedestal Pad
    // -----------------------------------------------------------------
    const goatShadow = new THREE.Mesh(
      sharedGoatShadowGeo,
      new THREE.MeshBasicMaterial({
        map: goatShadowTex,
        transparent: true,
        opacity: cfg.hoverBase > 0 ? 0.56 : 0.88,
        depthWrite: false,
      })
    );
    goatShadow.rotation.x = -Math.PI / 2;
    goatShadow.scale.set(cfg.shadowRx * 2, cfg.shadowRz * 2, 1);
    goatShadow.position.set(0, MINI_HEIGHT + 0.014, 0.04);
    pivot.add(goatShadow);

    // Soft elongated angled shadow matching our upper-right-front sunlit key light
    const castShadow = new THREE.Mesh(
      sharedGoatShadowGeo,
      new THREE.MeshBasicMaterial({
        map: goatShadowTex,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    castShadow.rotation.x = -Math.PI / 2;
    castShadow.rotation.z = 0.42;
    castShadow.scale.set(cfg.shadowRx * 2.15, cfg.shadowRz * 2.5, 1);
    castShadow.position.set(-0.14, MINI_HEIGHT + 0.01, -0.11);
    pivot.add(castShadow);

    // -----------------------------------------------------------------
    // Volumetric 3D-feel Goat Standee Carrier (camera-facing Y billboard)
    // -----------------------------------------------------------------
    const goatAnchor = new THREE.Group();
    goatAnchor.position.set(0, MINI_HEIGHT, 0);
    pivot.add(goatAnchor);

    const goatInner = new THREE.Group();
    goatInner.position.z = 0.04;
    goatAnchor.add(goatInner);

    // Subtle warm golden spotlight halo peeking behind the featured goat
    const heroAuraMat = new THREE.SpriteMaterial({
      map: heroAuraTex,
      transparent: true,
      opacity: i === 0 ? 0.42 : 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const heroAura = new THREE.Sprite(heroAuraMat);
    heroAura.scale.set(1.85, 1.85, 1);
    heroAura.position.set(0, cfg.targetHeight * 0.48 + cfg.hoverBase, -0.2);
    goatInner.add(heroAura);

    const aspect = cfg.width / cfg.height;
    const planeH = cfg.targetHeight;
    const planeW = planeH * aspect;
    const planeGeo = new THREE.PlaneGeometry(planeW, planeH);

    // Ground the hooves / orange / pot cleanly right into the contact shadow!
    const offsetY = planeH * (0.5 - cfg.botPad) - cfg.sinkY + cfg.hoverBase;
    const offsetX = (0.5 - cfg.centerX) * planeW;

    const tex = textureLoader.load(cfg.src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobileDevice ? 2 : 4);

    // Front crisp studio-lit mascot layer
    const frontMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: true,
      side: THREE.DoubleSide,
      color: '#ffffff',
    });
    const frontMesh = new THREE.Mesh(planeGeo, frontMat);
    frontMesh.position.set(offsetX, offsetY, 0.01);
    frontMesh.renderOrder = 3;
    goatInner.add(frontMesh);

    // Subtle stacked volumetric edge layers give real thickness when tilted/revolved!
    const edgeMats = [];
    for (const layer of EDGE_LAYERS) {
      const edgeMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.18,
        depthWrite: false,
        color: layer.color,
        side: THREE.DoubleSide,
      });
      const edgeMesh = new THREE.Mesh(planeGeo, edgeMat);
      edgeMesh.position.set(offsetX, offsetY, layer.z);
      edgeMesh.renderOrder = 1;
      goatInner.add(edgeMesh);
      edgeMats.push(edgeMat);
    }

    // Make pedestals AND goats clickable directly in 3D space
    body.userData.stageIndex = i;
    topPad.userData.stageIndex = i;
    frontMesh.userData.stageIndex = i;

    stageTurntable.add(pivot);
    miniStages.push({
      index: i,
      cfg,
      pivot,
      goatAnchor,
      goatInner,
      goatShadow,
      heroAuraMat,
      frontMat,
      edgeMats,
      ledRingMat,
      clickableMeshes: [body, topPad, frontMesh],
      scaleCurrent: i === 0 ? 1.12 : 0.94,
    });
  }
}

buildMainStageBody();
buildCenterHub();
buildRadialSpokes();
buildMiniStages();

// ---------------------------------------------------------------------------
// Stationary Front Emblem Medallion
// ---------------------------------------------------------------------------
const frontMedallionGroup = new THREE.Group();
frontMedallionGroup.position.set(0, -0.02, STAGE_RADIUS + 0.14);
scene.add(frontMedallionGroup);

const medallionHousing = new THREE.Mesh(
  new THREE.TorusGeometry(0.42, 0.068, 14, 36),
  goldBrightMat
);
medallionHousing.castShadow = true;
frontMedallionGroup.add(medallionHousing);

const medallionBack = new THREE.Mesh(
  new THREE.CylinderGeometry(0.4, 0.44, 0.12, 36),
  crimsonDeepMat
);
medallionBack.rotation.x = Math.PI / 2;
medallionBack.position.z = -0.06;
frontMedallionGroup.add(medallionBack);

const medallionFace = new THREE.Mesh(
  new THREE.CircleGeometry(0.37, 36),
  new THREE.MeshStandardMaterial({
    map: createFrontMedallionTexture(),
    roughness: 0.25,
    metalness: 0.55,
    emissive: '#a87c2a',
    emissiveIntensity: 0.4,
  })
);
medallionFace.position.z = 0.015;
frontMedallionGroup.add(medallionFace);

// ---------------------------------------------------------------------------
// Floating 3D Curved Gold Spin Arrows (Left & Right — clickable!)
// ---------------------------------------------------------------------------
const arrowGroups = { left: null, right: null };
const arrowMaterials = { left: null, right: null };
const arrowHover = { left: false, right: false };
const arrowPulse = { left: 0, right: 0 };

function createCurvedArrow(side) {
  const sign = side === 'left' ? -1 : 1;
  const group = new THREE.Group();

  const pts = [
    new THREE.Vector3(sign * 4.25, -0.68, 2.85),
    new THREE.Vector3(sign * 5.02, -0.28, 1.42),
    new THREE.Vector3(sign * 5.2, 0.2, -0.25),
    new THREE.Vector3(sign * 4.86, 0.62, -1.8),
    new THREE.Vector3(sign * 4.22, 0.92, -2.92),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);

  const mat = new THREE.MeshStandardMaterial({
    color: '#e5b85c',
    metalness: 0.86,
    roughness: 0.22,
    emissive: '#a3711e',
    emissiveIntensity: 0.14,
  });

  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, isMobileDevice ? 24 : 36, 0.088, isMobileDevice ? 10 : 14, false),
    mat
  );
  tube.castShadow = true;
  tube.userData.arrowSide = side;
  group.add(tube);

  const tipPos = curve.getPoint(1);
  const endTangent = curve.getTangent(1).normalize();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 16), mat);
  cone.position.copy(tipPos).addScaledVector(endTangent, 0.1);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), endTangent);
  cone.castShadow = true;
  cone.userData.arrowSide = side;
  group.add(cone);

  const tailCap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), mat);
  tailCap.position.copy(curve.getPoint(0));
  group.add(tailCap);

  const hitTube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 14, 0.36, 6, false),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitTube.userData.arrowSide = side;
  group.add(hitTube);

  arrowGroups[side] = group;
  arrowMaterials[side] = mat;
  scene.add(group);
  return hitTube;
}

const arrowHitTargets = [createCurvedArrow('left'), createCurvedArrow('right')];

// ---------------------------------------------------------------------------
// Camera Framing (Fits perfectly on ALL phone, tablet, & desktop sizes)
// ---------------------------------------------------------------------------
let tiltDeg = Number(tiltSlider.value) || 27;

function updateCameraFromTilt() {
  const w = window.innerWidth;
  const h = Math.max(window.innerHeight, 1);
  const aspect = w / h;
  const vFovRad = THREE.MathUtils.degToRad(camera.fov);
  const halfTanV = Math.tan(vFovRad / 2);
  const halfTanH = halfTanV * aspect;

  // Give generous horizontal room for the curved gold arrows & hero goat height
  const isPortrait = aspect < 0.9;
  const requiredHalfWidth = isPortrait ? 5.6 : 6.05;
  const requiredHalfHeight = isPortrait ? 4.4 : 4.25;
  const distForWidth = requiredHalfWidth / Math.max(halfTanH, 0.1);
  const distForHeight = requiredHalfHeight / halfTanV;
  const distance = Math.max(distForWidth, distForHeight, 14.8);

  const rad = THREE.MathUtils.degToRad(tiltDeg);
  // Look slightly above deck center so tall goats sit nicely centered with sky headroom
  const lookY = isPortrait ? 0.32 : 0.08;

  camera.position.set(
    0,
    lookY + Math.sin(rad) * distance,
    Math.cos(rad) * distance
  );
  camera.lookAt(0, lookY - 0.15, 0);
}

updateCameraFromTilt();

// ---------------------------------------------------------------------------
// Spin State, Smooth Inertia, Snap & Controls
// ---------------------------------------------------------------------------
let currentAngle = 0;
let targetAngle = 0;
let angularVelocity = 0;
let activeStageIndex = 0;

let isDragging = false;
let pointerDown = false;
let dragMoved = false;
let dragStartX = 0;
let lastPointerX = 0;
let lastPointerTime = 0;

function normalizeStageIndex(rawAngle) {
  const rawSteps = Math.round(-rawAngle / STEP_ANGLE);
  return ((rawSteps % STAGE_COUNT) + STAGE_COUNT) % STAGE_COUNT;
}

function updateActiveUI(index) {
  if (index === activeStageIndex) return;
  activeStageIndex = index;
  stageDotButtons.forEach((btn, i) => {
    const active = i === index;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function spinStep(deltaSteps) {
  targetAngle += deltaSteps * STEP_ANGLE;
  if (deltaSteps < 0) arrowPulse.left = 1.0;
  else arrowPulse.right = 1.0;
  if (prefersReducedMotion) {
    currentAngle = targetAngle;
    angularVelocity = 0;
  }
  updateActiveUI(normalizeStageIndex(targetAngle));
}

function jumpToStage(targetIdx) {
  const desired = -targetIdx * STEP_ANGLE;
  let diff = desired - targetAngle;
  diff = ((diff + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  targetAngle += diff;
  if (diff < -0.01) arrowPulse.left = 1.0;
  if (diff > 0.01) arrowPulse.right = 1.0;
  if (prefersReducedMotion) {
    currentAngle = targetAngle;
    angularVelocity = 0;
  }
  updateActiveUI(targetIdx);
}

spinLeftBtn.addEventListener('click', () => spinStep(-1));
spinRightBtn.addEventListener('click', () => spinStep(1));

stageDotButtons.forEach((btn) => {
  btn.addEventListener('click', () => jumpToStage(Number(btn.dataset.stage)));
});

tiltSlider.addEventListener('input', () => {
  tiltDeg = Number(tiltSlider.value);
  tiltValueEl.innerHTML = `${tiltDeg}&deg;`;
  updateCameraFromTilt();
});

resetBtn.addEventListener('click', () => {
  tiltDeg = 27;
  tiltSlider.value = '27';
  tiltValueEl.innerHTML = '27&deg;';
  updateCameraFromTilt();
  jumpToStage(0);
});

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
    e.preventDefault();
    spinStep(-1);
  } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
    e.preventDefault();
    spinStep(1);
  } else if (e.key >= '1' && e.key <= '6') {
    e.preventDefault();
    jumpToStage(Number(e.key) - 1);
  } else if (e.key === 'r' || e.key === 'R') {
    resetBtn.click();
  }
});

// ---------------------------------------------------------------------------
// Touch / Mouse Drag-to-Spin + Clickable Arrows & Goats
// ---------------------------------------------------------------------------
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const clickableTargets = miniStages.flatMap((s) => s.clickableMeshes);

function setPointerNDC(e) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  pointerDown = true;
  isDragging = false;
  dragMoved = false;
  dragStartX = lastPointerX = e.clientX;
  lastPointerTime = performance.now();
  angularVelocity = 0;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (pointerDown) {
    const dx = e.clientX - lastPointerX;
    const totalDx = e.clientX - dragStartX;
    const now = performance.now();
    const dt = Math.max(now - lastPointerTime, 8) / 1000;

    if (Math.abs(totalDx) > 5) {
      isDragging = true;
      dragMoved = true;
      canvas.classList.add('is-dragging');
    }

    if (isDragging) {
      const sensitivity = e.pointerType === 'touch' ? 0.0105 : 0.0082;
      const dAngle = dx * sensitivity;
      currentAngle += dAngle;
      targetAngle = currentAngle;
      angularVelocity = THREE.MathUtils.clamp(dAngle / dt, -9, 9);
      updateActiveUI(normalizeStageIndex(currentAngle));
    }

    lastPointerX = e.clientX;
    lastPointerTime = now;
    return;
  }

  if (e.pointerType === 'mouse') {
    setPointerNDC(e);
    raycaster.setFromCamera(pointerNDC, camera);
    const arrowHits = raycaster.intersectObjects(arrowHitTargets, false);
    arrowHover.left = false;
    arrowHover.right = false;
    if (arrowHits.length > 0) {
      arrowHover[arrowHits[0].object.userData.arrowSide] = true;
      canvas.classList.add('is-hover-arrow');
    } else {
      const pedHits = raycaster.intersectObjects(clickableTargets, false);
      canvas.classList.toggle('is-hover-arrow', pedHits.length > 0);
    }
  }
});

function handlePointerEnd(e) {
  if (!pointerDown) return;
  pointerDown = false;
  canvas.classList.remove('is-dragging');
  try {
    canvas.releasePointerCapture(e.pointerId);
  } catch {
    // already released
  }

  if (dragMoved) {
    const projected = currentAngle + angularVelocity * 0.22;
    targetAngle = Math.round(projected / STEP_ANGLE) * STEP_ANGLE;
    updateActiveUI(normalizeStageIndex(targetAngle));
  } else {
    setPointerNDC(e);
    raycaster.setFromCamera(pointerNDC, camera);
    const arrowHits = raycaster.intersectObjects(arrowHitTargets, false);
    if (arrowHits.length > 0) {
      spinStep(arrowHits[0].object.userData.arrowSide === 'left' ? -1 : 1);
      return;
    }
    const pedHits = raycaster.intersectObjects(clickableTargets, false);
    if (pedHits.length > 0) {
      const idx = pedHits[0].object.userData.stageIndex;
      if (typeof idx === 'number') jumpToStage(idx);
    }
  }
}

canvas.addEventListener('pointerup', handlePointerEnd);
canvas.addEventListener('pointercancel', handlePointerEnd);

let wheelCooldown = 0;
canvas.addEventListener(
  'wheel',
  (e) => {
    const now = performance.now();
    if (now - wheelCooldown < 240) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) > 12) {
      wheelCooldown = now;
      spinStep(delta > 0 ? -1 : 1);
    }
  },
  { passive: true }
);

// ---------------------------------------------------------------------------
// Resize Handling
// ---------------------------------------------------------------------------
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = Math.max(window.innerHeight, 1);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  updateCameraFromTilt();
});

// ---------------------------------------------------------------------------
// Animation Loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
const camWorldPos = new THREE.Vector3();
const tmpWorldPos = new THREE.Vector3();
const frontTintColor = new THREE.Color('#ffffff');
const backTintColor = new THREE.Color('#e6dfd6');

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  // Smooth spring rotation
  if (!isDragging) {
    if (prefersReducedMotion) {
      currentAngle = targetAngle;
      angularVelocity = 0;
    } else {
      const error = targetAngle - currentAngle;
      const accel = error * 62 - angularVelocity * 12.2;
      angularVelocity += accel * dt;
      currentAngle += angularVelocity * dt;
      if (Math.abs(error) < 0.0004 && Math.abs(angularVelocity) < 0.0008) {
        currentAngle = targetAngle;
        angularVelocity = 0;
      }
    }
  }

  stageTurntable.rotation.y = currentAngle;
  medallionFace.rotation.z = currentAngle * 1.5;

  const bob = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.04;
  stageTurntable.position.y = bob;
  frontMedallionGroup.position.y = -0.02 + bob;

  // Smart billboard pitch tilts gently with camera angle so goats always feel upright
  // and grounded instead of squashed flat
  const billboardTilt = -THREE.MathUtils.degToRad(Math.max(0, tiltDeg - 15) * 0.42);
  camera.getWorldPosition(camWorldPos);
  const frontIdx = normalizeStageIndex(currentAngle);

  for (const stage of miniStages) {
    const { cfg } = stage;
    stage.pivot.getWorldPosition(tmpWorldPos);
    const worldYawToCam = Math.atan2(camWorldPos.x - tmpWorldPos.x, camWorldPos.z - tmpWorldPos.z);

    // Keep goat facing viewer horizontally; slight tilt lag creates subtle 3D parallax thickness!
    const spinBias = THREE.MathUtils.clamp(angularVelocity * 0.045, -0.22, 0.22);
    stage.goatAnchor.rotation.y = worldYawToCam - (currentAngle + stage.index * STEP_ANGLE) + spinBias;

    // Depth factor: 1.0 = dead front hero, 0.0 = dead back
    const angleDiff = Math.cos(currentAngle + stage.index * STEP_ANGLE);
    const depthFactor = THREE.MathUtils.clamp((angleDiff + 1) * 0.5, 0, 1);

    // Hero scale emphasis + subtle atmospheric depth dimming for back goats
    const isActive = stage.index === frontIdx;
    const targetScale = 0.92 + depthFactor * 0.14 + (isActive ? 0.06 : 0);
    stage.scaleCurrent = THREE.MathUtils.lerp(stage.scaleCurrent, targetScale, 0.12);

    // Playful gentle breathing & floating motion (cloud goat gently hovers!)
    const breathe = prefersReducedMotion
      ? 1
      : 1 + Math.sin(elapsed * 2.1 + stage.index * 1.3) * 0.014;
    const floatY =
      prefersReducedMotion || cfg.floatAmp === 0
        ? 0
        : Math.sin(elapsed * 2.2 + stage.index) * cfg.floatAmp;
    const swayZ = prefersReducedMotion
      ? 0
      : Math.sin(elapsed * 1.7 + stage.index * 1.1) * cfg.swayAmp * (0.6 + depthFactor * 0.5);

    stage.goatInner.scale.set(stage.scaleCurrent, stage.scaleCurrent * breathe, stage.scaleCurrent);
    stage.goatInner.position.y = floatY;
    stage.goatInner.rotation.x = billboardTilt;
    stage.goatInner.rotation.z = swayZ;

    // Shrink shadow slightly as the cloud goat floats higher
    const shadowScale = 1 - floatY * 1.1;
    stage.goatShadow.scale.set(
      cfg.shadowRx * 2 * stage.scaleCurrent * shadowScale,
      cfg.shadowRz * 2 * stage.scaleCurrent * shadowScale,
      1
    );

    // Atmospheric tint makes front goat pop warmly forward vs. back goats
    stage.frontMat.color.lerpColors(backTintColor, frontTintColor, depthFactor * 0.85 + 0.15);

    // Hero golden rim glow & LED pedestal ring highlight
    stage.heroAuraMat.opacity = THREE.MathUtils.lerp(
      stage.heroAuraMat.opacity,
      isActive ? 0.44 : 0.06 + depthFactor * 0.1,
      0.1
    );
    stage.ledRingMat.emissiveIntensity = THREE.MathUtils.lerp(
      stage.ledRingMat.emissiveIntensity,
      isActive ? 1.85 : 0.58 + depthFactor * 0.25,
      0.1
    );
  }

  for (const b of spokeBulbs) {
    const wave = prefersReducedMotion ? 0.5 : Math.sin(elapsed * 2.3 - b.phase) * 0.5 + 0.5;
    b.mat.emissiveIntensity = 1.2 + wave * 0.8;
    b.haloMat.opacity = 0.44 + wave * 0.32;
  }

  for (const side of ['left', 'right']) {
    arrowPulse[side] = Math.max(0, arrowPulse[side] - dt * 2.8);
    const grp = arrowGroups[side];
    const mat = arrowMaterials[side];
    const hover = arrowHover[side] ? 1 : 0;
    const pulse = arrowPulse[side];
    const arrowBob = prefersReducedMotion
      ? 0
      : Math.sin(elapsed * 1.9 + (side === 'left' ? 0 : 1.4)) * 0.06;

    grp.position.y = arrowBob + bob;
    const nudgeX = (side === 'left' ? -1 : 1) * (hover * 0.14 + pulse * 0.24);
    grp.position.x = THREE.MathUtils.lerp(grp.position.x, nudgeX, 0.22);
    mat.emissiveIntensity = 0.14 + hover * 0.42 + pulse * 0.72;
  }

  renderer.render(scene, camera);
}

animate();
