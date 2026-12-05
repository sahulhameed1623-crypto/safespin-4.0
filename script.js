/**
 * ============================================================================
 * SAFESPIN – Mega Industrial Factory Digital Twin  v3.0
 * 180m × 120m × 30m  |  6-Zone Manufacturing Complex
 * ============================================================================
 */

'use strict';

/* ============================================================
   GLOBAL STATE
   ============================================================ */
const STATE = {
  mode: 'NORMAL',
  audioEnabled: false,
  technicianState: 'IDLE',
  technicianProgress: 0,
  activeTicket: null,
  workflowStage: 'IDLE',
  isRepairing: false,
  repairProgress: 0,
  cinematicDone: false,
  sensors: { rms:0.18, peak:0.42, crest:2.33, temp:42.5, rpm:1785, conveyorSpeed:0.45, health:98.6 },
  cameraPreset: 'cinematic'
};

const FAULT_PROFILES = {
  NORMAL: {
    name:'Normal Operation', rms:0.18, peak:0.42, crest:2.33, temp:42.5, rpm:1785, health:98.6,
    statusText:'OPTIMAL (98.6%)', statusClass:'badge-healthy',
    systemText:'NORMAL OPERATION', systemClass:'badge-normal',
    freqProfile:'Fundamental 29.8 Hz (1X), No Harmonics',
    classification:'NORMAL BASELINE', classColor:'text-success', confidence:'99.2%',
    probableCause:'Rotor balance and shaft alignment within ISO 10816-3 tolerances.',
    actionStatus:'Continuous 1000Hz ADXL345 Monitoring',
    vibAmplitude:0.012, vibFreq:18, misalignWobble:0.0, towerColor:'GREEN'
  },
  IMBALANCE: {
    name:'Rotor Mass Imbalance', rms:0.46, peak:1.21, crest:2.63, temp:51.8, rpm:1772, health:64.2,
    statusText:'WARNING (64.2%)', statusClass:'badge-warning',
    systemText:'VIBRATION WARNING', systemClass:'badge-warning',
    freqProfile:'Dominant 1X RPM Radial Peak @ 29.5 Hz',
    classification:'ROTOR IMBALANCE DETECTED', classColor:'text-warning', confidence:'97.8%',
    probableCause:'Uneven rotor mass distribution or particulate build-up on fan blades.',
    actionStatus:'Trigger Dynamic Balancing / Clean Impeller',
    vibAmplitude:0.09, vibFreq:24, misalignWobble:0.02, towerColor:'AMBER'
  },
  MISALIGNMENT: {
    name:'Shaft Angular Misalignment', rms:0.50, peak:1.36, crest:2.72, temp:68.4, rpm:1740, health:38.5,
    statusText:'CRITICAL (38.5%)', statusClass:'badge-danger',
    systemText:'CRITICAL MISALIGNMENT', systemClass:'badge-danger',
    freqProfile:'High 2X (58.8 Hz) & 3X (88.2 Hz) Axial Harmonics',
    classification:'SEVERE MISALIGNMENT DETECTED', classColor:'text-danger', confidence:'98.9%',
    probableCause:'Shaft angular coupling offset or loose foundation anchor bolts.',
    actionStatus:'Laser Alignment & Coupling Shim Adjustment',
    vibAmplitude:0.14, vibFreq:36, misalignWobble:0.075, towerColor:'RED'
  },
  ESTOP: {
    name:'Emergency Stop Engaged', rms:0.02, peak:0.05, crest:1.10, temp:34.0, rpm:0, health:15.0,
    statusText:'TRIPPED (E-STOP)', statusClass:'badge-danger',
    systemText:'EMERGENCY SHUTDOWN', systemClass:'badge-danger',
    freqProfile:'Machine De-energized • 0.0 Hz',
    classification:'SAFETY TRIP ENGAGED', classColor:'text-estop', confidence:'100%',
    probableCause:'Manual E-Stop mushroom button pressed or interlock loop broken.',
    actionStatus:'Rotate button to release & reset safety relay',
    vibAmplitude:0.0, vibFreq:0, misalignWobble:0.0, towerColor:'RED_FLASH'
  }
};

/* ============================================================
   SCENE GLOBALS
   ============================================================ */
let scene, camera, renderer, controls;
let clock;
let raycaster, mouse;
let interactiveObjects = [];

// Motor parts
let motorGroup, shaftMesh, couplingMesh, drivenShaftMesh, motorStatorMesh;
let towerLightGreen, towerLightAmber, towerLightRed;

// Conveyor packages (Zone B)
let conveyorPackagesB = [];
// Robot arms Zone B
let robotArms = [];
// Forklift Zone F
let forkliftMesh;

// Technician
let technicianGroup, techLegL, techLegR, techArmL, techArmR;

// Chart
let vibrationChart;
const CHART_MAX_POINTS = 55;
let chartTimeIndex = 0;

// Audio
let audioCtx, motorOscillator, subOscillator, audioGainNode;

// Keys
const keysPressed = {};

// Camera transition system
let camTween = {
  active:false,
  startPos: new THREE.Vector3(),
  endPos:   new THREE.Vector3(),
  startTgt: new THREE.Vector3(),
  endTgt:   new THREE.Vector3(),
  t:0, dur:2.0
};

// ============================================================
// CAMERA PRESETS  (mega-scale coordinates)
// ============================================================
const CAM = {
  cinematic:   { pos: new THREE.Vector3( 0, 28, 110), tgt: new THREE.Vector3(0, 2, 0) },
  overview:    { pos: new THREE.Vector3( 0, 55, 90),  tgt: new THREE.Vector3(0, 0, -10) },
  topdown:     { pos: new THREE.Vector3( 0, 100, 1),  tgt: new THREE.Vector3(0, 0, 0) },
  motor:       { pos: new THREE.Vector3( 4,  5, 12),  tgt: new THREE.Vector3(0, 2, 0) },
  sensors:     { pos: new THREE.Vector3( 1,  3,  5),  tgt: new THREE.Vector3(0, 2, 0) },
  zoneA:       { pos: new THREE.Vector3( 5, 12,  30), tgt: new THREE.Vector3(0, 2, 0) },
  zoneB:       { pos: new THREE.Vector3(-18, 12,  10), tgt: new THREE.Vector3(-18, 2, -20) },
  zoneC:       { pos: new THREE.Vector3( 40, 14,  10), tgt: new THREE.Vector3( 40, 2, -20) },
  zoneD:       { pos: new THREE.Vector3(-40, 12, -20), tgt: new THREE.Vector3(-40, 2, -50) },
  zoneE:       { pos: new THREE.Vector3( 50, 12, -50), tgt: new THREE.Vector3( 40, 4, -60) },
  zoneF:       { pos: new THREE.Vector3(-50, 14, -50), tgt: new THREE.Vector3(-50, 2, -70) },
  controlRoom: { pos: new THREE.Vector3( 55, 10, -45), tgt: new THREE.Vector3( 42, 5, -60) },
  technician:  { pos: new THREE.Vector3(  8,  5, 14),  tgt: new THREE.Vector3(  4, 2,  6) },
  conveyor:    { pos: new THREE.Vector3(-15,  8,  5),  tgt: new THREE.Vector3(-18, 2, -15) }
};

// ============================================================
// SHARED PBR MATERIAL LIBRARY
// ============================================================
let MAT = {};

function buildMaterials() {
  MAT.concrete   = new THREE.MeshStandardMaterial({ color:0x1c2430, roughness:0.85, metalness:0.08 });
  MAT.concreteLt = new THREE.MeshStandardMaterial({ color:0x2a3545, roughness:0.80, metalness:0.06 });
  MAT.steel      = new THREE.MeshStandardMaterial({ color:0x2a3f55, roughness:0.40, metalness:0.85 });
  MAT.steelDark  = new THREE.MeshStandardMaterial({ color:0x0f1a28, roughness:0.50, metalness:0.80 });
  MAT.galvanised = new THREE.MeshStandardMaterial({ color:0x8899aa, roughness:0.30, metalness:0.90 });
  MAT.painted    = new THREE.MeshStandardMaterial({ color:0x1d4ed8, roughness:0.55, metalness:0.30 });
  MAT.paintedGrn = new THREE.MeshStandardMaterial({ color:0x065f46, roughness:0.55, metalness:0.30 });
  MAT.paintedYlw = new THREE.MeshStandardMaterial({ color:0xd97706, roughness:0.45, metalness:0.35 });
  MAT.paintedRed = new THREE.MeshStandardMaterial({ color:0x991b1b, roughness:0.45, metalness:0.30 });
  MAT.rubber     = new THREE.MeshStandardMaterial({ color:0x111827, roughness:0.95, metalness:0.02 });
  MAT.aluminum   = new THREE.MeshStandardMaterial({ color:0xb0bec5, roughness:0.25, metalness:0.95 });
  MAT.glass      = new THREE.MeshPhysicalMaterial({ color:0x00f2fe, transparent:true, opacity:0.28, roughness:0.05, metalness:0.1 });
  MAT.emitGrn    = new THREE.MeshStandardMaterial({ color:0x10b981, emissive:0x10b981, emissiveIntensity:1.0, roughness:0.2 });
  MAT.emitAmb    = new THREE.MeshStandardMaterial({ color:0x332505, emissive:0x000000, emissiveIntensity:0.0, roughness:0.2 });
  MAT.emitRed    = new THREE.MeshStandardMaterial({ color:0x3b0a0a, emissive:0x000000, emissiveIntensity:0.0, roughness:0.2 });
  MAT.ledPanel   = new THREE.MeshBasicMaterial({ color:0xe8f4ff });
  MAT.screenCyan = new THREE.MeshBasicMaterial({ color:0x00e5ff });
  MAT.screenGrn  = new THREE.MeshBasicMaterial({ color:0x34d399 });
  MAT.hazardYlw  = new THREE.MeshStandardMaterial({ color:0xfacc15, roughness:0.4, metalness:0.3 });
  MAT.hazardRed  = new THREE.MeshStandardMaterial({ color:0xef4444, roughness:0.3, metalness:0.2 });
}

// ============================================================
// BOOT
// ============================================================
window.addEventListener('DOMContentLoaded', () => {
  setLoadMsg(15, 'Initialising WebGL renderer…');
  setTimeout(() => {
    initScene();
    setLoadMsg(25, 'Building 180 m × 120 m factory shell…');
    buildMaterials();
    createMegaFactory();
    setLoadMsg(55, 'Populating 6 industrial zones…');
    createAllZones();
    setLoadMsg(75, 'Installing motor, sensors & technician…');
    createMotor();
    createTechnician();
    setLoadMsg(88, 'Wiring chart & audio…');
    initChart();
    initAudioSynthesizer();
    setupUIEventListeners();
    setLoadMsg(100, 'SafeSpin Digital Twin online');
    setTimeout(() => {
      const ls = document.getElementById('loading-screen');
      if (ls) { ls.classList.add('fade-out'); setTimeout(() => ls.style.display='none', 800); }
      startCinematicIntro();
    }, 350);
    clock = new THREE.Clock();
    animate();
  }, 80);
});

function setLoadMsg(pct, txt) {
  const b = document.getElementById('loading-bar');
  const s = document.getElementById('loading-status');
  if (b) b.style.width = pct + '%';
  if (s) s.innerText = txt;
}

/* ============================================================
   SCENE / RENDERER / LIGHTING
   ============================================================ */
function initScene() {
  const W = window.innerWidth, H = window.innerHeight;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x08111f);
  scene.fog = new THREE.FogExp2(0x08111f, 0.006);

  camera = new THREE.PerspectiveCamera(55, W/H, 0.5, 2000);
  camera.position.copy(CAM.cinematic.pos);

  renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
  renderer.setSize(W, H);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  document.getElementById('canvas-container').appendChild(renderer.domElement);

  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.04;
  controls.maxPolarAngle = Math.PI / 2 - 0.01;
  controls.minDistance = 2;
  controls.maxDistance = 400;
  controls.target.copy(CAM.cinematic.tgt);

  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2();

  setupFactoryLighting();
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function setupFactoryLighting() {
  // Hemisphere sky/ground
  scene.add(new THREE.HemisphereLight(0xddeeff, 0x222233, 0.6));

  // Primary overhead directional (sun through skylights)
  const sun = new THREE.DirectionalLight(0xfff5e0, 1.8);
  sun.position.set(30, 60, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far  = 400;
  sun.shadow.camera.left   = -120;
  sun.shadow.camera.right  =  120;
  sun.shadow.camera.top    =  100;
  sun.shadow.camera.bottom = -100;
  sun.shadow.bias = -0.0003;
  scene.add(sun);

  // Fill from north
  const fill = new THREE.DirectionalLight(0xaad4ff, 0.55);
  fill.position.set(-60, 40, -80);
  scene.add(fill);

  // Cyan rim accent
  const rim = new THREE.DirectionalLight(0x00e5ff, 0.25);
  rim.position.set(80, 20, -40);
  scene.add(rim);
}

/* ============================================================
   PROCEDURAL TEXTURES
   ============================================================ */
function makeConcreteTexture(size=1024, gridPx=256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b2535';
  ctx.fillRect(0, 0, size, size);
  // grain
  const id = ctx.getImageData(0,0,size,size);
  for (let i=0;i<id.data.length;i+=4) {
    const n = (Math.random()-.5)*22;
    id.data[i]   = Math.min(255,Math.max(0,id.data[i]+n));
    id.data[i+1] = Math.min(255,Math.max(0,id.data[i+1]+n+1));
    id.data[i+2] = Math.min(255,Math.max(0,id.data[i+2]+n+3));
  }
  ctx.putImageData(id, 0, 0);
  // slab grid
  ctx.strokeStyle='rgba(8,12,20,0.75)'; ctx.lineWidth=5;
  for (let v=0;v<=size;v+=gridPx){ctx.beginPath();ctx.moveTo(v,0);ctx.lineTo(v,size);ctx.stroke();}
  for (let v=0;v<=size;v+=gridPx){ctx.beginPath();ctx.moveTo(0,v);ctx.lineTo(size,v);ctx.stroke();}
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeHazardTex() {
  const c = document.createElement('canvas'); c.width=512; c.height=128;
  const ctx = c.getContext('2d');
  ctx.fillStyle='#eab308'; ctx.fillRect(0,0,512,128);
  ctx.fillStyle='#0f172a';
  for (let x=-100;x<620;x+=80){
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+40,0);ctx.lineTo(x,128);ctx.lineTo(x-40,128);ctx.closePath();ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS=THREE.RepeatWrapping; t.repeat.set(5,1);
  return t;
}

function makeFloorMarkingTex() {
  const c = document.createElement('canvas'); c.width=1024; c.height=1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle='rgba(0,0,0,0)'; ctx.fillRect(0,0,1024,1024);
  ctx.strokeStyle='rgba(234,179,8,0.7)'; ctx.lineWidth=18;
  ctx.strokeRect(60,60,904,904);
  const t = new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}

/* ============================================================
   MEGA FACTORY SHELL  (180 × 120 × 30)
   ============================================================ */
function createMegaFactory() {
  const L=180, W2=120, H=30;
  const half_L=L/2, half_W=W2/2;

  // --- Floor ---
  const floorTex = makeConcreteTexture(2048, 512);
  floorTex.repeat.set(18, 12);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(L, W2),
    new THREE.MeshStandardMaterial({ map:floorTex, roughness:0.75, metalness:0.10 })
  );
  floor.rotation.x = -Math.PI/2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Floor zone markings overlay
  const markTex = makeFloorMarkingTex();
  markTex.repeat.set(6, 4);
  const markFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(L, W2),
    new THREE.MeshStandardMaterial({ map:markTex, transparent:true, roughness:1, metalness:0, depthWrite:false })
  );
  markFloor.rotation.x = -Math.PI/2;
  markFloor.position.y = 0.02;
  scene.add(markFloor);

  // --- Walls ---
  const wallMat = new THREE.MeshStandardMaterial({ color:0x131e2d, roughness:0.85, metalness:0.12 });

  // Back wall
  _box(L, H, 0.8, wallMat, 0, H/2, -half_W, true);
  // Front wall (with large openings – just two side pillars)
  _box(20, H, 0.8, wallMat, -half_L+10, H/2,  half_W, true);
  _box(20, H, 0.8, wallMat,  half_L-10, H/2,  half_W, true);
  // Left wall
  _box(0.8, H, W2, wallMat, -half_L, H/2, 0, true);
  // Right wall
  _box(0.8, H, W2, wallMat,  half_L, H/2, 0, true);

  // --- Roof panels (corrugated metal appearance) ---
  const roofMat = new THREE.MeshStandardMaterial({ color:0x1a2535, metalness:0.75, roughness:0.45, side:THREE.BackSide });
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(L+2, W2+2), roofMat);
  roof.rotation.x = Math.PI/2;
  roof.position.y = H;
  scene.add(roof);

  // Skylight strips (emissive glass panels in roof)
  const skylightMat = new THREE.MeshBasicMaterial({ color:0x9fd5ff, transparent:true, opacity:0.18 });
  for (let z=-half_W+15; z<half_W-10; z+=25) {
    const sk = new THREE.Mesh(new THREE.PlaneGeometry(L-10, 3.5), skylightMat);
    sk.rotation.x = Math.PI/2;
    sk.position.set(0, H-0.1, z);
    scene.add(sk);
    // Real point-light from skylight
    const skL = new THREE.PointLight(0x9fd5ff, 1.2, 60, 1.2);
    skL.position.set(0, H-2, z);
    scene.add(skL);
  }

  // --- InstancedMesh: Heavy Steel Columns ---
  buildColumnGrid(L, W2, H);

  // --- Roof Trusses ---
  buildRoofTrusses(L, W2, H);

  // --- Overhead Bridge Cranes ---
  buildBridgeCranes(L, W2, H);

  // --- Cable Trays & Ventilation Ducts ---
  buildCeilingServices(L, W2, H);

  // --- Hanging LED Bay Lights ---
  buildHangingLights(L, W2, H);

  // --- Loading Docks (front face) ---
  buildLoadingDocks(half_L, half_W);

  // --- Zone divider floor striping ---
  buildZoneDividers();
}

function _box(w, h, d, mat, x, y, z, shadow=false) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
  m.position.set(x,y,z);
  if (shadow) { m.castShadow=true; m.receiveShadow=true; }
  scene.add(m);
  return m;
}

function buildColumnGrid(L, W2, H) {
  const colSpacingX = 20, colSpacingZ = 18;
  const cols_x = Math.floor(L/colSpacingX) + 1;
  const cols_z = Math.floor(W2/colSpacingZ) + 1;
  const total  = cols_x * cols_z;

  // Web
  const webGeo = new THREE.BoxGeometry(0.25, H, 0.8);
  const flgGeo = new THREE.BoxGeometry(0.6, H, 0.18);
  const colMat = new THREE.MeshStandardMaterial({ color:0x1e3a5f, metalness:0.85, roughness:0.35 });
  const bollardMat = new THREE.MeshStandardMaterial({ color:0xd97706, metalness:0.3, roughness:0.5 });

  const webIM  = new THREE.InstancedMesh(webGeo, colMat, total);
  const flg1IM = new THREE.InstancedMesh(flgGeo, colMat, total);
  const flg2IM = new THREE.InstancedMesh(flgGeo, colMat, total);
  const bollGeo = new THREE.CylinderGeometry(0.5,0.5,1.4,16);
  const bollIM  = new THREE.InstancedMesh(bollGeo, bollardMat, total);

  const dummy = new THREE.Object3D();
  let idx = 0;

  for (let xi=0; xi<cols_x; xi++) {
    for (let zi=0; zi<cols_z; zi++) {
      const cx = -L/2 + xi*colSpacingX;
      const cz = -W2/2 + zi*colSpacingZ;

      dummy.position.set(cx, H/2, cz); dummy.updateMatrix();
      webIM.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx, H/2, cz+0.45); dummy.updateMatrix();
      flg1IM.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx, H/2, cz-0.45); dummy.updateMatrix();
      flg2IM.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx, 0.7, cz); dummy.updateMatrix();
      bollIM.setMatrixAt(idx, dummy.matrix);

      idx++;
    }
  }
  webIM.castShadow=true; flg1IM.castShadow=true; flg2IM.castShadow=true;
  scene.add(webIM, flg1IM, flg2IM, bollIM);
}

function buildRoofTrusses(L, W2, H) {
  const trussMat = new THREE.MeshStandardMaterial({ color:0x1a3050, metalness:0.80, roughness:0.40 });
  const spacingZ = 18;
  const count = Math.floor(W2/spacingZ)+1;
  // Horizontal chord + 2 rafters per truss
  const dummy = new THREE.Object3D();
  const chordGeo = new THREE.BoxGeometry(L+2, 0.4, 0.4);
  const rafterGeo = new THREE.BoxGeometry(L+2, 0.3, 0.3);
  const chordIM  = new THREE.InstancedMesh(chordGeo, trussMat, count);
  const rafter1  = new THREE.InstancedMesh(rafterGeo, trussMat, count);
  const rafter2  = new THREE.InstancedMesh(rafterGeo, trussMat, count);
  for (let i=0;i<count;i++) {
    const z = -W2/2 + i*spacingZ;
    dummy.rotation.set(0,0,0);
    dummy.position.set(0, H-0.2, z); dummy.updateMatrix();
    chordIM.setMatrixAt(i, dummy.matrix);
    dummy.position.set(0, H-2.5, z); dummy.rotation.z=0.07; dummy.updateMatrix();
    rafter1.setMatrixAt(i, dummy.matrix);
    dummy.rotation.z=-0.07; dummy.updateMatrix();
    rafter2.setMatrixAt(i, dummy.matrix);
  }
  scene.add(chordIM, rafter1, rafter2);

  // Purlins (Z-direction beams linking trusses)
  const purlinGeo = new THREE.BoxGeometry(0.3, 0.3, W2+2);
  const purlinMat = new THREE.MeshStandardMaterial({ color:0x1f3d60, metalness:0.75, roughness:0.45 });
  const purlinCount = Math.floor(L/10)+1;
  const purlinIM = new THREE.InstancedMesh(purlinGeo, purlinMat, purlinCount);
  for (let i=0;i<purlinCount;i++){
    const x = -L/2 + i*10;
    dummy.rotation.set(0,0,0);
    dummy.position.set(x, H-1.0, 0); dummy.updateMatrix();
    purlinIM.setMatrixAt(i, dummy.matrix);
  }
  scene.add(purlinIM);
}

function buildBridgeCranes(L, W2, H) {
  const craneMat = new THREE.MeshStandardMaterial({ color:0xd97706, metalness:0.5, roughness:0.4 });
  const girderMat = new THREE.MeshStandardMaterial({ color:0x1e3a5f, metalness:0.85, roughness:0.35 });

  // Two parallel runway beams
  const runwayGeo = new THREE.BoxGeometry(L-10, 0.6, 0.6);
  [-W2/2+22, W2/2-22].forEach(z => {
    const r = new THREE.Mesh(runwayGeo, craneMat);
    r.position.set(0, H-3, z);
    r.castShadow = true;
    scene.add(r);
  });

  // Bridge girder
  const girderGeo = new THREE.BoxGeometry(0.6, 0.6, W2-45);
  const girder = new THREE.Mesh(girderGeo, girderMat);
  girder.position.set(20, H-3.3, 0);
  girder.castShadow = true;
  scene.add(girder);

  // Hoist trolley + hook
  const hoistGeo = new THREE.BoxGeometry(1.4, 0.8, 1.4);
  const hoist = new THREE.Mesh(hoistGeo, craneMat);
  hoist.position.set(20, H-4.2, 0);
  scene.add(hoist);

  const hookGeo = new THREE.TorusGeometry(0.5, 0.1, 10, 24, Math.PI);
  const hook = new THREE.Mesh(hookGeo, new THREE.MeshStandardMaterial({ color:0x94a3b8, metalness:0.9 }));
  hook.position.set(20, H-4.9, 0);
  hook.rotation.z = Math.PI;
  scene.add(hook);

  // Chain / wire
  const chainGeo = new THREE.CylinderGeometry(0.05,0.05,6,8);
  const chain = new THREE.Mesh(chainGeo, new THREE.MeshStandardMaterial({ color:0x64748b, metalness:0.8 }));
  chain.position.set(20, H-7.5, 0);
  scene.add(chain);
}

function buildCeilingServices(L, W2, H) {
  const ductMat = new THREE.MeshStandardMaterial({ color:0x2e4060, metalness:0.70, roughness:0.45 });
  const trayMat = new THREE.MeshStandardMaterial({ color:0x334155, metalness:0.65, roughness:0.50 });

  // Main ventilation duct (runs lengthwise, centre)
  const mainDuct = new THREE.Mesh(new THREE.BoxGeometry(L+5, 1.5, 2.2), ductMat);
  mainDuct.position.set(0, H-5, -20);
  scene.add(mainDuct);

  // Branch ducts (Z-direction)
  const branchCount = 8;
  const branchIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.8, W2-30), ductMat, branchCount);
  const dummy = new THREE.Object3D();
  for (let i=0;i<branchCount;i++){
    dummy.position.set(-L/2+20+i*20, H-5, 0); dummy.rotation.set(0,0,0); dummy.updateMatrix();
    branchIM.setMatrixAt(i, dummy.matrix);
  }
  scene.add(branchIM);

  // Electrical cable trays (narrower, run parallel to main duct)
  [-5, 5].forEach(offset => {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(L+2, 0.2, 0.6), trayMat);
    tray.position.set(0, H-6.5, -20+offset);
    scene.add(tray);
  });

  // Fire suppression pipe (red)
  const fireMat = new THREE.MeshStandardMaterial({ color:0x991b1b, metalness:0.6, roughness:0.4 });
  const firePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.12,L+2,12), fireMat);
  firePipe.rotation.z = Math.PI/2;
  firePipe.position.set(0, H-7, -40);
  scene.add(firePipe);
}

function buildHangingLights(L, W2, H) {
  const housingMat = new THREE.MeshStandardMaterial({ color:0x0f1a28, metalness:0.8, roughness:0.3 });
  const lensMat    = new THREE.MeshBasicMaterial({ color:0xe8f4ff });
  const spacingX = 20, spacingZ = 18;
  const nx = Math.floor(L/spacingX), nz = Math.floor(W2/spacingZ);
  const total = nx * nz;

  const hGeo = new THREE.CylinderGeometry(0.6, 1.0, 0.5, 16, 1, true);
  const lGeo = new THREE.CircleGeometry(0.95, 16);
  const stemGeo = new THREE.CylinderGeometry(0.03,0.03, 2, 8);
  const stemMat = new THREE.MeshStandardMaterial({ color:0x334155, metalness:0.8 });

  const hIM    = new THREE.InstancedMesh(hGeo, housingMat, total);
  const lIM    = new THREE.InstancedMesh(lGeo, lensMat, total);
  const stemIM = new THREE.InstancedMesh(stemGeo, stemMat, total);

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let xi=0;xi<nx;xi++){
    for (let zi=0;zi<nz;zi++){
      const lx = -L/2+10+xi*spacingX;
      const lz = -W2/2+9+zi*spacingZ;
      dummy.rotation.set(0,0,0);
      dummy.position.set(lx, H-3.5, lz); dummy.updateMatrix();
      hIM.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(lx, H-3.75, lz); dummy.rotation.x=Math.PI/2; dummy.updateMatrix();
      lIM.setMatrixAt(idx, dummy.matrix);
      dummy.rotation.set(0,0,0);
      dummy.position.set(lx, H-2.5, lz); dummy.updateMatrix();
      stemIM.setMatrixAt(idx, dummy.matrix);
      // Light sources (sparse – every 3rd)
      if (idx % 3 === 0) {
        const pt = new THREE.PointLight(0xddeeff, 1.4, 35, 1.5);
        pt.position.set(lx, H-4, lz);
        scene.add(pt);
      }
      idx++;
    }
  }
  scene.add(hIM, lIM, stemIM);
}

function buildLoadingDocks(halfL, halfW) {
  const dockMat = new THREE.MeshStandardMaterial({ color:0x1a2535, metalness:0.3, roughness:0.8 });
  const doorMat = new THREE.MeshStandardMaterial({ color:0xd97706, metalness:0.5, roughness:0.4 });
  const dockPositions = [-halfL+15, -halfL+45, halfL-15, halfL-45];
  dockPositions.forEach((x, i) => {
    // Dock bumper
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(6,2.5,1.5), dockMat);
    bumper.position.set(x, 1.25, halfW-0.5);
    bumper.castShadow = true; scene.add(bumper);
    // Roller door
    const door = new THREE.Mesh(new THREE.BoxGeometry(5,5,0.2), doorMat);
    door.position.set(x, 2.5, halfW-1.1);
    scene.add(door);
    // Dock sign
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3,0.9,0.1),
      new THREE.MeshStandardMaterial({ color: i%2===0?0x0284c7:0x065f46, roughness:0.4 }));
    sign.position.set(x, 5.5, halfW-1);
    scene.add(sign);
  });
}

function buildZoneDividers() {
  // Painted floor stripe lines marking zone boundaries
  const stripeMat = new THREE.MeshBasicMaterial({ color:0xfacc15, transparent:true, opacity:0.6 });
  const stripeGeo = new THREE.PlaneGeometry(120, 0.5);
  const positions = [20, -20, -55]; // zone X boundaries
  positions.forEach(x => {
    const s = new THREE.Mesh(stripeGeo, stripeMat);
    s.rotation.x = -Math.PI/2;
    s.rotation.z = Math.PI/2;
    s.position.set(x, 0.03, 0);
    scene.add(s);
  });
  // Zone labels (simple coloured boards high up on walls)
  const labels = [
    { text:'ZONE A – MOTOR TESTING',   color:0x1d4ed8, x:  5,  z:-55 },
    { text:'ZONE B – PRODUCTION LINE', color:0x065f46, x:-30,  z:-55 },
    { text:'ZONE C – HEAVY MACHINERY', color:0x7c3aed, x: 50,  z:-55 },
    { text:'ZONE D – MAINTENANCE',     color:0x92400e, x:-55,  z: 20 },
    { text:'ZONE E – CONTROL ROOM',    color:0x0f766e, x: 55,  z:-40 },
    { text:'ZONE F – WAREHOUSE',       color:0x9f1239, x:-55,  z:-50 }
  ];
  labels.forEach(l => {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(16, 2.5, 0.3),
      new THREE.MeshStandardMaterial({ color:l.color, roughness:0.4, emissive:l.color, emissiveIntensity:0.2 })
    );
    board.position.set(l.x, 24, l.z);
    scene.add(board);
  });
}

/* ============================================================
   ZONE CREATION DISPATCHER
   ============================================================ */
function createAllZones() {
  createZoneA();   // Motor Testing  (centre-front)
  createZoneB();   // Production Line (left)
  createZoneC();   // Heavy Machinery (right)
  createZoneD();   // Maintenance Workshop (far left)
  createZoneE();   // Control Room (far right)
  createZoneF();   // Warehouse (far back-left)
}

/* ============================================================
   ZONE A – MOTOR TESTING & MONITORING  (x: -20 to +20, z: -10 to +35)
   ============================================================ */
function createZoneA() {
  const G = new THREE.Group(); G.name = 'ZoneA';

  // --- Dedicated Safety Bay floor (brighter concrete) ---
  const bayFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 50),
    new THREE.MeshStandardMaterial({ color:0x1e2d40, roughness:0.70, metalness:0.12 })
  );
  bayFloor.rotation.x = -Math.PI/2;
  bayFloor.position.set(0, 0.01, 10);
  bayFloor.receiveShadow = true;
  G.add(bayFloor);

  // Safety barrier chain (yellow bollards + chain)
  const barrierPositions = [
    [-18,0,-10], [18,0,-10], [-18,0,32], [18,0,32],
    [-18,0,10],  [18,0,10],  [0,0,-10],  [0,0,32]
  ];
  const bollGeo = new THREE.CylinderGeometry(0.22,0.22,1.1,16);
  barrierPositions.forEach(([x,,z]) => {
    const boll = new THREE.Mesh(bollGeo, MAT.hazardYlw);
    boll.position.set(x, 0.55, z);
    boll.castShadow = true;
    G.add(boll);
  });

  // Hazard stripe band around bay perimeter
  const hazTex = makeHazardTex();
  const hazMat = new THREE.MeshStandardMaterial({ map:hazTex, roughness:0.5 });
  const stripGeoPX = new THREE.BoxGeometry(0.3, 0.12, 50);
  const stripGeoZ  = new THREE.BoxGeometry(40, 0.12, 0.3);
  [-18, 18].forEach(x => { const s=new THREE.Mesh(stripGeoPX, hazMat); s.position.set(x,0.06,10); G.add(s); });
  [-10, 32].forEach(z => { const s=new THREE.Mesh(stripGeoZ, hazMat); s.position.set(0,0.06,z); G.add(s); });

  // Additional induction motors (Zone A test bench motors)
  const extraMotorPositions = [[-10,0,20],[10,0,20],[-10,0,5],[10,0,5]];
  extraMotorPositions.forEach(([x,,z]) => addSmallMotor(G, x, 0, z));

  // Motor test monitoring cabinet
  addIndustrialCabinet(G, -15, 0, 8, 0x1d4ed8);
  addIndustrialCabinet(G,  15, 0, 8, 0x1d4ed8);

  // QR identification board
  const qrBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.5, 0.08),
    new THREE.MeshStandardMaterial({ color:0xffffff, roughness:0.2 })
  );
  qrBoard.position.set(-2, 2.5, -8);
  G.add(qrBoard);
  // QR grid pattern on board
  const qrPat = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 1.2),
    new THREE.MeshBasicMaterial({ color:0x000000 })
  );
  qrPat.position.set(0, 0, 0.05);
  qrBoard.add(qrPat);

  // Safety Warning Sign
  const warnSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.0, 0.1),
    new THREE.MeshStandardMaterial({ color:0xef4444, roughness:0.4, emissive:0xef4444, emissiveIntensity:0.15 })
  );
  warnSign.position.set(0, 4.5, -9.5);
  G.add(warnSign);

  // Industrial display panel (facing user at motor)
  const dispPanel = new THREE.Mesh(
    new THREE.BoxGeometry(3.5, 2.2, 0.15),
    new THREE.MeshStandardMaterial({ color:0x0f1a28, metalness:0.6 })
  );
  dispPanel.position.set(-2, 3.0, -7);
  G.add(dispPanel);
  const dispScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.8), MAT.screenCyan);
  dispScreen.position.set(0, 0, 0.09);
  dispPanel.add(dispScreen);

  // Zone A dedicated point light (bright inspection light)
  const bayLight = new THREE.SpotLight(0xffffff, 5, 55, Math.PI/4, 0.4, 1.2);
  bayLight.position.set(0, 25, 10);
  bayLight.target.position.set(0, 0, 0);
  bayLight.castShadow = true;
  bayLight.shadow.mapSize.set(1024,1024);
  G.add(bayLight);
  G.add(bayLight.target);

  scene.add(G);
}

function addSmallMotor(parent, x, y, z) {
  const mg = new THREE.Group();
  // Stator
  const stator = new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,1.4,24), MAT.painted);
  stator.rotation.z = Math.PI/2;
  mg.add(stator);
  // Fins
  for (let f=0;f<10;f++){
    const angle = (f/10)*Math.PI*2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.3,0.04,0.14), MAT.steelDark);
    fin.position.set(0, Math.cos(angle)*0.52, Math.sin(angle)*0.52);
    fin.rotation.x = -angle;
    mg.add(fin);
  }
  // Base feet
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.2,0.18,0.25), MAT.steelDark);
  foot.position.set(0,-0.48, 0.5); mg.add(foot);
  const foot2 = foot.clone(); foot2.position.set(0,-0.48,-0.5); mg.add(foot2);
  // Foundation block
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6,0.3,1.2), MAT.concrete);
  base.position.set(0,-0.65,0); mg.add(base);
  mg.position.set(x, y+1.0, z);
  parent.add(mg);
}

/* ============================================================
   ZONE B – AUTOMATED PRODUCTION LINE  (x: -55 to -20, z: -50 to +30)
   ============================================================ */
function createZoneB() {
  const G = new THREE.Group(); G.name = 'ZoneB';
  G.position.set(-35, 0, -10);

  // Three parallel conveyor lines
  const conveyorConfigs = [
    { x:0,  z:0,  len:50, rot:0 },
    { x:-8, z:5,  len:50, rot:0 },
    { x: 8, z:-5, len:40, rot:0 }
  ];
  conveyorConfigs.forEach(cfg => addConveyorBelt(G, cfg.x, cfg.z, cfg.len));

  // Industrial robotic arms (6-axis style – simplified geometry)
  [-3, 3, -11, 11].forEach((xOff, i) => {
    addRoboticArm(G, xOff, 0, -10 + i*8);
  });

  // Assembly stations
  for (let i=0;i<4;i++) {
    addAssemblyStation(G, 14, 0, -20+i*14);
    addAssemblyStation(G,-14, 0, -20+i*14);
  }

  // Sorting chute at end of line
  const chute = new THREE.Mesh(new THREE.BoxGeometry(8,1.2,2), MAT.galvanised);
  chute.position.set(0, 1.5, -28);
  G.add(chute);

  // Zone B accent lighting (greenish production light)
  const zoneLight = new THREE.PointLight(0x34d399, 2.5, 60, 1.5);
  zoneLight.position.set(0, 20, 0);
  G.add(zoneLight);

  scene.add(G);
}

function addConveyorBelt(parent, x, z, len) {
  const cg = new THREE.Group();
  // Frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8+0.2, 0.2, len), MAT.steel);
  frame.position.y = 1.4;
  frame.castShadow=true; frame.receiveShadow=true;
  cg.add(frame);
  // Belt surface
  const belt = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, len), MAT.rubber);
  belt.position.y = 1.5;
  belt.receiveShadow=true;
  cg.add(belt);
  // Drive rollers
  const rollerGeo = new THREE.CylinderGeometry(0.2,0.2,1.8,20);
  [-len/2, len/2].forEach(rz => {
    const r = new THREE.Mesh(rollerGeo, MAT.galvanised);
    r.rotation.z=Math.PI/2; r.position.set(0,1.4,rz);
    cg.add(r);
  });
  // Support legs
  for (let lz=-len/2+2; lz<len/2-1; lz+=5) {
    [-0.75,0.75].forEach(lx => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12,1.4,0.12), MAT.steel);
      leg.position.set(lx, 0.7, lz); leg.castShadow=true;
      cg.add(leg);
    });
  }
  // Packages on belt
  const pkgColors=[0x0284c7,0x065f46,0xd97706,0x7c3aed];
  for (let i=0;i<5;i++){
    const pkg = new THREE.Mesh(
      new THREE.BoxGeometry(0.7,0.5,0.8),
      new THREE.MeshStandardMaterial({ color:pkgColors[i%4], roughness:0.6, metalness:0.2 })
    );
    pkg.position.set((Math.random()-0.5)*0.4, 1.78, -len/2+2+i*(len/5));
    pkg.castShadow=true;
    cg.add(pkg);
    conveyorPackagesB.push({ mesh:pkg, speed:0.3+Math.random()*0.2, len, zMin:-len/2, zMax:len/2 });
  }
  cg.position.set(x, 0, z);
  parent.add(cg);
}

function addRoboticArm(parent, x, y, z) {
  const rg = new THREE.Group();
  const armMat = new THREE.MeshStandardMaterial({ color:0xf59e0b, metalness:0.5, roughness:0.4 });
  const jointMat = new THREE.MeshStandardMaterial({ color:0x1a2535, metalness:0.85, roughness:0.3 });

  // Base pedestal
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4,0.5,0.6,20), jointMat);
  base.position.y=0.3; rg.add(base);
  // Waist joint
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.35,0.5,20), armMat);
  waist.position.y=0.85; rg.add(waist);
  // Upper arm
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.25,1.6,0.25), armMat);
  upper.position.y=1.85; upper.rotation.z=0.3; rg.add(upper);
  // Elbow joint
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.22,16,12), jointMat);
  elbow.position.set(0.4,2.6,0); rg.add(elbow);
  // Forearm
  const fore = new THREE.Mesh(new THREE.BoxGeometry(0.2,1.2,0.2), armMat);
  fore.position.set(0.65,3.1,0); fore.rotation.z=-0.5; rg.add(fore);
  // Tool head
  const tool = new THREE.Mesh(new THREE.BoxGeometry(0.3,0.3,0.4), jointMat);
  tool.position.set(0.9,3.7,0); rg.add(tool);

  rg.position.set(x, y, z);
  rg.userData.isRobot = true;
  rg.userData.waistRef = waist;
  rg.userData.foreRef  = fore;
  parent.add(rg);
  robotArms.push(rg);
}

function addAssemblyStation(parent, x, y, z) {
  const ag = new THREE.Group();
  // Work table
  const table = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.15, 2.0), MAT.galvanised);
  table.position.y=1.0; ag.add(table);
  // Table legs
  [[-1.5,-0.8],[1.5,-0.8],[-1.5,0.8],[1.5,0.8]].forEach(([lx,lz]) => {
    const leg=new THREE.Mesh(new THREE.BoxGeometry(0.08,1.0,0.08), MAT.steel);
    leg.position.set(lx,0.5,lz); ag.add(leg);
  });
  // Work piece on table
  const piece = new THREE.Mesh(new THREE.BoxGeometry(0.8,0.4,0.6),
    new THREE.MeshStandardMaterial({ color:0x94a3b8, metalness:0.8, roughness:0.3 }));
  piece.position.y=1.3; ag.add(piece);
  // Control pendant
  const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.9,0.1), MAT.steelDark);
  pendant.position.set(1.6, 1.8, 0); ag.add(pendant);
  ag.position.set(x,y,z);
  parent.add(ag);
}

/* ============================================================
   ZONE C – HEAVY MACHINERY  (x: +20 to +65, z: -50 to +25)
   ============================================================ */
function createZoneC() {
  const G = new THREE.Group(); G.name = 'ZoneC';
  G.position.set(42, 0, -15);

  // Large industrial compressors
  addCompressor(G, 0,   0, 0);
  addCompressor(G, 10,  0, 0);
  addCompressor(G, -10, 0, 15);

  // Industrial pumps
  [-8, 0, 8].forEach(x => addPump(G, x, 0, -18));

  // Large gearbox unit
  addGearbox(G, 0, 0, -30);

  // Hydraulic press
  addHydraulicPress(G, 12, 0, -25);
  addHydraulicPress(G,-12, 0, -25);

  // Heavy motor banks (4 large motors in row)
  [-15,-5,5,15].forEach(x => addLargeMotor(G, x, 0, 25));

  // Zone C accent (violet industrial)
  const zoneLight = new THREE.PointLight(0x7c3aed, 2.0, 70, 1.4);
  zoneLight.position.set(0, 20, 0);
  G.add(zoneLight);

  scene.add(G);
}

function addCompressor(parent, x, y, z) {
  const cg = new THREE.Group();
  // Receiver tank (horizontal cylinder)
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9,0.9,3.5,24), MAT.paintedGrn);
  tank.rotation.z=Math.PI/2; tank.position.y=1.6; tank.castShadow=true;
  cg.add(tank);
  // Tank heads
  [-1.75,1.75].forEach(ox => {
    const cap=new THREE.Mesh(new THREE.SphereGeometry(0.9,16,12,0,Math.PI*2,0,Math.PI/2), MAT.paintedGrn);
    cap.rotation.z = ox>0 ? 0 : Math.PI;
    cap.position.set(ox,1.6,0); cg.add(cap);
  });
  // Compressor pump body
  const pump = new THREE.Mesh(new THREE.BoxGeometry(1.2,1.0,0.9), MAT.steelDark);
  pump.position.set(-0.5,2.9,0); cg.add(pump);
  // Motor on compressor
  const mot = new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.35,0.9,20), MAT.painted);
  mot.rotation.z=Math.PI/2; mot.position.set(0.5,2.9,0); cg.add(mot);
  // Frame legs
  const legGeo=new THREE.BoxGeometry(0.1,1.5,0.1);
  [[-1.4,0.4],[-1.4,-0.4],[1.4,0.4],[1.4,-0.4]].forEach(([lx,lz]) => {
    const l=new THREE.Mesh(legGeo, MAT.steel); l.position.set(lx,0.75,lz); cg.add(l);
  });
  cg.position.set(x,y,z);
  parent.add(cg);
}

function addPump(parent, x, y, z) {
  const pg = new THREE.Group();
  const volute=new THREE.Mesh(new THREE.CylinderGeometry(0.65,0.65,0.55,24), MAT.paintedGrn);
  volute.rotation.z=Math.PI/2; volute.position.y=1.0; pg.add(volute);
  const discharge=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.18,1.0,16), MAT.paintedGrn);
  discharge.position.set(0,1.6,0); pg.add(discharge);
  const elbow=new THREE.Mesh(new THREE.TorusGeometry(0.22,0.07,10,20,Math.PI/2), MAT.paintedGrn);
  elbow.position.set(0.22,2.1,0); elbow.rotation.z=-Math.PI/2; pg.add(elbow);
  const motPump=new THREE.Mesh(new THREE.CylinderGeometry(0.38,0.38,1.1,20), MAT.painted);
  motPump.rotation.z=Math.PI/2; motPump.position.set(0.9,1.0,0); pg.add(motPump);
  const base=new THREE.Mesh(new THREE.BoxGeometry(2.4,0.18,1.2), MAT.steelDark);
  base.position.set(0.2,0.09,0); pg.add(base);
  pg.position.set(x,y,z);
  parent.add(pg);
}

function addGearbox(parent, x, y, z) {
  const gg = new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(2.4,1.8,1.6), MAT.steelDark);
  body.position.y=1.3; body.castShadow=true; gg.add(body);
  // Input/output shafts
  [-1.6,1.6].forEach(ox => {
    const sh=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.14,1.0,20), MAT.galvanised);
    sh.rotation.z=Math.PI/2; sh.position.set(ox,1.2,0); gg.add(sh);
  });
  // Inspection cover
  const cover=new THREE.Mesh(new THREE.CircleGeometry(0.5,20), MAT.aluminum);
  cover.position.set(0,2.2,0.81); gg.add(cover);
  const base=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.2,1.8), MAT.concrete);
  base.position.y=0.1; gg.add(base);
  gg.position.set(x,y,z);
  parent.add(gg);
}

function addHydraulicPress(parent, x, y, z) {
  const hg=new THREE.Group();
  // Frame
  const frame=new THREE.Mesh(new THREE.BoxGeometry(0.3,5.0,0.3), MAT.steelDark);
  frame.position.y=2.5; hg.add(frame);
  // Cross beam
  const beam=new THREE.Mesh(new THREE.BoxGeometry(3.0,0.4,0.6), MAT.steel);
  beam.position.y=5.0; hg.add(beam);
  // Cylinder
  const cyl=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.35,2.0,16), MAT.paintedRed);
  cyl.position.y=3.5; hg.add(cyl);
  // Ram
  const ram=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,1.5,16), MAT.galvanised);
  ram.position.y=2.0; hg.add(ram);
  // Bed
  const bed=new THREE.Mesh(new THREE.BoxGeometry(3.0,0.5,2.5), MAT.steelDark);
  bed.position.y=0.25; hg.add(bed);
  hg.position.set(x,y,z);
  parent.add(hg);
}

function addLargeMotor(parent, x, y, z) {
  const mg=new THREE.Group();
  const stator=new THREE.Mesh(new THREE.CylinderGeometry(0.85,0.85,2.4,28), MAT.painted);
  stator.rotation.z=Math.PI/2; stator.position.y=1.3; stator.castShadow=true; mg.add(stator);
  for(let f=0;f<16;f++){
    const angle=(f/16)*Math.PI*2;
    const fin=new THREE.Mesh(new THREE.BoxGeometry(2.3,0.05,0.2), MAT.steelDark);
    fin.position.set(0,Math.cos(angle)*0.88,Math.sin(angle)*0.88);
    fin.rotation.x=-angle; mg.add(fin);
  }
  // Endshields
  [-1.3,1.3].forEach(ox => {
    const es=new THREE.Mesh(new THREE.CylinderGeometry(0.87,0.87,0.28,28), MAT.steel);
    es.rotation.z=Math.PI/2; es.position.set(ox,1.3,0); mg.add(es);
  });
  const base=new THREE.Mesh(new THREE.BoxGeometry(2.8,0.22,1.8), MAT.steelDark);
  base.position.set(0,0.11,0); mg.add(base);
  mg.position.set(x,y,z);
  parent.add(mg);
}

/* ============================================================
   ZONE D – MAINTENANCE WORKSHOP  (x: -80 to -55, z: -50 to +10)
   ============================================================ */
function createZoneD() {
  const G = new THREE.Group(); G.name = 'ZoneD';
  G.position.set(-65, 0, -20);

  // Workbenches (8 of them)
  for (let i=0;i<4;i++) {
    addWorkbench(G, -8, 0, -15+i*10);
    addWorkbench(G,  8, 0, -15+i*10);
  }

  // Tool storage cabinet racks
  [-12, 12].forEach(x => {
    for (let i=0;i<3;i++) {
      addToolCabinet(G, x, 0, -10+i*8);
    }
  });

  // Engine hoist / A-frame crane
  addEngineHoist(G, 0, 0, 5);

  // Motor on inspection bench (disassembled motor)
  addDisassembledMotor(G, 0, 0, -20);

  // Parts storage shelving
  addStorageRack(G, -15, 0, -25, 3);

  // Wash station / parts cleaner
  const washTank = new THREE.Mesh(new THREE.BoxGeometry(1.8,0.9,1.2), MAT.galvanised);
  washTank.position.set(10,0.45,-25);
  G.add(washTank);

  // Warm workshop lighting
  const workshopLight = new THREE.PointLight(0xfff0cc, 3.0, 50, 1.6);
  workshopLight.position.set(0, 20, 0);
  G.add(workshopLight);

  scene.add(G);
}

function addWorkbench(parent, x, y, z) {
  const wg=new THREE.Group();
  const top=new THREE.Mesh(new THREE.BoxGeometry(3.0,0.1,1.2), MAT.galvanised);
  top.position.y=1.0; wg.add(top);
  [[-1.3,-0.5],[-1.3,0.5],[1.3,-0.5],[1.3,0.5]].forEach(([lx,lz]) => {
    const leg=new THREE.Mesh(new THREE.BoxGeometry(0.08,1.0,0.08),MAT.steel);
    leg.position.set(lx,0.5,lz); wg.add(leg);
  });
  // Items on bench
  const item=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,0.5,16),MAT.galvanised);
  item.position.set(-0.5,1.33,0); wg.add(item);
  const wrench=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.08,0.1),MAT.aluminum);
  wrench.position.set(0.5,1.07,0.3); wg.add(wrench);
  wg.position.set(x,y,z);
  parent.add(wg);
}

function addToolCabinet(parent, x, y, z) {
  const tc=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.4,2.0,0.7), MAT.paintedRed);
  body.position.y=1.0; body.castShadow=true; tc.add(body);
  // Drawer handles
  for(let d=0;d<4;d++){
    const handle=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.05,0.04),MAT.aluminum);
    handle.position.set(0,0.4+d*0.4,0.37); tc.add(handle);
  }
  tc.position.set(x,y,z);
  parent.add(tc);
}

function addEngineHoist(parent, x, y, z) {
  const hg=new THREE.Group();
  const colMat=MAT.paintedYlw;
  // A-frame uprights
  [-1.2,1.2].forEach(ox => {
    const col=new THREE.Mesh(new THREE.BoxGeometry(0.12,2.8,0.12),colMat);
    col.position.set(ox,1.4,0); col.castShadow=true; hg.add(col);
    const foot=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.1,0.5),colMat);
    foot.position.set(ox,0.05,0.6); hg.add(foot);
  });
  // Top boom
  const boom=new THREE.Mesh(new THREE.BoxGeometry(3.0,0.14,0.14),colMat);
  boom.position.y=2.8; hg.add(boom);
  // Chain block
  const cb=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.5,0.3),MAT.steelDark);
  cb.position.set(0,2.5,0); hg.add(cb);
  const chain=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.03,1.2,8),MAT.galvanised);
  chain.position.set(0,1.6,0); hg.add(chain);
  hg.position.set(x,y,z);
  parent.add(hg);
}

function addDisassembledMotor(parent, x, y, z) {
  const dg=new THREE.Group();
  // Inspection bench
  const bench=new THREE.Mesh(new THREE.BoxGeometry(3.5,0.12,2.0), MAT.galvanised);
  bench.position.y=1.0; dg.add(bench);
  // Separated stator
  const stator=new THREE.Mesh(new THREE.CylinderGeometry(0.65,0.65,1.6,24),MAT.painted);
  stator.rotation.z=Math.PI/2; stator.position.set(-0.8,1.5,0); dg.add(stator);
  // Rotor (separated)
  const rotor=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,1.5,24),MAT.galvanised);
  rotor.rotation.z=Math.PI/2; rotor.position.set(0.9,1.4,0); dg.add(rotor);
  // Endshield flat on bench
  const es=new THREE.Mesh(new THREE.CylinderGeometry(0.65,0.65,0.18,24),MAT.steel);
  es.position.set(-0.2,1.2,0.6); dg.add(es);
  // Bearing
  const bearing=new THREE.Mesh(new THREE.TorusGeometry(0.22,0.06,12,24),MAT.galvanised);
  bearing.position.set(0.5,1.14,0.6); dg.add(bearing);
  dg.position.set(x,y,z);
  parent.add(dg);
}

function addStorageRack(parent, x, y, z, bays=3) {
  const rg=new THREE.Group();
  const uprightGeo=new THREE.BoxGeometry(0.08,3.5,0.08);
  const shelfGeo=new THREE.BoxGeometry(1.6,0.06,0.8);
  for(let b=0;b<bays;b++){
    const bx=b*2.0;
    // 2 uprights per bay
    [0,1.6].forEach(ox => {
      const up=new THREE.Mesh(uprightGeo, MAT.paintedYlw);
      up.position.set(bx+ox,1.75,0); up.castShadow=true; rg.add(up);
    });
    // 3 shelves per bay
    for(let s=0;s<3;s++){
      const shelf=new THREE.Mesh(shelfGeo, MAT.galvanised);
      shelf.position.set(bx+0.8,0.6+s*1.1,0); rg.add(shelf);
      // Items on shelf
      const box=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.4,0.6),
        new THREE.MeshStandardMaterial({ color:0x1d4ed8+(b*0x001100), roughness:0.5 }));
      box.position.set(0,0.26,0); shelf.add(box);
    }
  }
  rg.position.set(x,y,z);
  parent.add(rg);
}

/* ============================================================
   ZONE E – CONTROL ROOM  (x: +45 to +70, z: -80 to -40)
   ============================================================ */
function createZoneE() {
  const G=new THREE.Group(); G.name='ZoneE';
  G.position.set(55, 0, -60);

  // Glass-walled enclosure
  const wallH=5.5, wallT=0.15;
  const glassMat=MAT.glass;
  const wallMat=MAT.steelDark;

  // Concrete floor raised platform
  const platform=new THREE.Mesh(new THREE.BoxGeometry(22,0.4,16), MAT.concreteLt);
  platform.position.set(0,0.2,0); platform.receiveShadow=true;
  G.add(platform);

  // Walls (back solid, sides & front glass)
  _addCRWall(G,-11, wallH/2, 0, 0.15,wallH,16, wallMat);    // left solid
  _addCRWall(G, 11, wallH/2, 0, 0.15,wallH,16, wallMat);    // right solid
  _addCRWall(G, 0,  wallH/2,-8, 22, wallH, 0.15, wallMat);  // back solid
  _addCRWall(G,-5,  wallH/2, 8, 10, wallH, 0.15, glassMat); // front glass L
  _addCRWall(G, 5,  wallH/2, 8, 10, wallH, 0.15, glassMat); // front glass R

  // Roof
  const crRoof=new THREE.Mesh(new THREE.BoxGeometry(22,0.3,16), wallMat);
  crRoof.position.set(0,wallH+0.15,0); G.add(crRoof);

  // Operator consoles (3 rows)
  for(let i=0;i<3;i++) addOperatorConsole(G, -6+i*6, 0.4, -4);

  // Large wall screens (rear wall)
  for(let i=0;i<4;i++) {
    const scr=new THREE.Mesh(new THREE.PlaneGeometry(4.5,2.8), MAT.screenCyan);
    scr.position.set(-6.5+i*4.5, 3.5, -7.8);
    G.add(scr);
    // Screen glow
    const scrLight=new THREE.PointLight(0x00e5ff,1.0,12,2);
    scrLight.position.set(-6.5+i*4.5, 3.5, -6.5);
    G.add(scrLight);
  }

  // Door frame
  const doorFrame=new THREE.Mesh(new THREE.BoxGeometry(1.8,2.8,0.2),wallMat);
  doorFrame.position.set(0,1.4,8.0);
  G.add(doorFrame);

  // Control room overhead (cool white LED)
  const crLight=new THREE.PointLight(0xf0f8ff, 3.5, 30, 1.8);
  crLight.position.set(0, 5, 0);
  G.add(crLight);

  scene.add(G);
  return G;
}

function _addCRWall(parent, x, y, z, w, h, d, mat) {
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
  m.position.set(x,y,z); parent.add(m);
}

function addOperatorConsole(parent, x, y, z) {
  const og=new THREE.Group();
  const desk=new THREE.Mesh(new THREE.BoxGeometry(3.5,0.1,1.0), MAT.steelDark);
  desk.position.y=1.0; og.add(desk);
  // Monitor screens (2 per console)
  [-0.7,0.7].forEach(ox => {
    const mon=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.75,0.08), MAT.steelDark);
    mon.position.set(ox,1.6,0.3); og.add(mon);
    const scr=new THREE.Mesh(new THREE.PlaneGeometry(1.0,0.6), MAT.screenGrn);
    scr.position.set(0,0,0.05); mon.add(scr);
  });
  // Keyboard
  const kb=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.03,0.4), MAT.aluminum);
  kb.position.set(0,1.07,-0.2); og.add(kb);
  // Chair
  const chair=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.3,0.1,16), MAT.steel);
  chair.position.set(0,0.6,-0.8); og.add(chair);
  const back=new THREE.Mesh(new THREE.BoxGeometry(0.6,0.7,0.08),MAT.steel);
  back.position.set(0,1.0,-1.1); og.add(back);
  og.position.set(x,y,z);
  parent.add(og);
}

/* ============================================================
   ZONE F – WAREHOUSE & LOGISTICS  (x: -80 to -40, z: -90 to -50)
   ============================================================ */
function createZoneF() {
  const G=new THREE.Group(); G.name='ZoneF';
  G.position.set(-55, 0, -68);

  // 4 rows of tall pallet racking
  for(let row=0;row<4;row++) {
    addStorageRack(G, -16+row*10, 0, 0, 5);
    // Taller racks (double height)
    addTallRack(G, -16+row*10, 0, -12);
  }

  // Pallets with goods
  for(let i=0;i<8;i++) {
    addPallet(G, -16+(i%4)*10, 0, 10+(Math.floor(i/4)*5));
  }

  // Forklift vehicle
  forkliftMesh = createForklift(G, 0, 0, 20);

  // Loading bay doors
  [-8, 8].forEach(x => {
    const doorFr=new THREE.Mesh(new THREE.BoxGeometry(5,5.5,0.3), MAT.paintedYlw);
    doorFr.position.set(x, 2.75, 15); G.add(doorFr);
  });

  // Warehouse amber accent lighting
  const whLight=new THREE.PointLight(0xffa040, 2.5, 60, 1.5);
  whLight.position.set(0, 20, 0);
  G.add(whLight);

  scene.add(G);
}

function addTallRack(parent, x, y, z) {
  const rg=new THREE.Group();
  for(let b=0;b<4;b++){
    const bx=b*2.0;
    [0,1.6].forEach(ox => {
      const up=new THREE.Mesh(new THREE.BoxGeometry(0.08,6.5,0.08),MAT.paintedYlw);
      up.position.set(bx+ox,3.25,0); rg.add(up);
    });
    for(let s=0;s<5;s++){
      const shelf=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.06,0.8),MAT.galvanised);
      shelf.position.set(bx+0.8,0.5+s*1.2,0); rg.add(shelf);
    }
  }
  rg.position.set(x,y,z);
  parent.add(rg);
}

function addPallet(parent, x, y, z) {
  const pg=new THREE.Group();
  const pallet=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.15,0.8), MAT.paintedYlw);
  pallet.position.y=0.075; pg.add(pallet);
  // Stacked boxes
  for(let bx2=0;bx2<2;bx2++){
    for(let bz=0;bz<2;bz++){
      const box=new THREE.Mesh(new THREE.BoxGeometry(0.52,0.5,0.35),
        new THREE.MeshStandardMaterial({ color:0x0284c7+(bx2*0x003300), roughness:0.6 }));
      box.position.set(-0.26+bx2*0.52, 0.4, -0.17+bz*0.34); pg.add(box);
    }
  }
  pg.position.set(x,y,z);
  parent.add(pg);
}

function createForklift(parent, x, y, z) {
  const fg=new THREE.Group();
  const bodyMat=new THREE.MeshStandardMaterial({ color:0xd97706, metalness:0.4, roughness:0.5 });
  // Main body
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.4,1.2,2.5), bodyMat);
  body.position.y=0.9; body.castShadow=true; fg.add(body);
  // Counterweight rear
  const cwt=new THREE.Mesh(new THREE.BoxGeometry(1.4,1.0,0.6), MAT.steelDark);
  cwt.position.set(0,0.8,-1.3); fg.add(cwt);
  // Mast
  const mast=new THREE.Mesh(new THREE.BoxGeometry(0.12,3.5,0.12), MAT.steelDark);
  mast.position.set(0,1.75,1.3); fg.add(mast);
  // Fork carriage
  const carriage=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.5,0.15), MAT.galvanised);
  carriage.position.set(0,0.9,1.5); fg.add(carriage);
  // Forks
  [-0.4,0.4].forEach(fx => {
    const fork=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.06,1.2), MAT.galvanised);
    fork.position.set(fx,0.65,2.2); fg.add(fork);
  });
  // Wheels
  const wheelGeo=new THREE.CylinderGeometry(0.35,0.35,0.3,20);
  [[0.75,0,0.9],[-.75,0,0.9],[0.75,0,-0.9],[-.75,0,-0.9]].forEach(([wx,wy,wz]) => {
    const w=new THREE.Mesh(wheelGeo, MAT.rubber);
    w.rotation.z=Math.PI/2; w.position.set(wx,0.35,wz); fg.add(w);
  });
  fg.position.set(x,y,z);
  parent.add(fg);
  return fg;
}

function addIndustrialCabinet(parent, x, y, z, color=0x1d4ed8) {
  const cg=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.0,2.2,0.5),
    new THREE.MeshStandardMaterial({ color, metalness:0.5, roughness:0.4 }));
  body.position.y=1.1; body.castShadow=true; cg.add(body);
  // Screen on cabinet
  const scr=new THREE.Mesh(new THREE.PlaneGeometry(0.7,0.5), MAT.screenCyan);
  scr.position.set(0,1.6,0.26); cg.add(scr);
  // Buttons row
  for(let b=0;b<4;b++){
    const btnColors=[0x10b981,0xf59e0b,0xef4444,0x0284c7];
    const btn=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.04,12),
      new THREE.MeshStandardMaterial({ color: btnColors[b]||0x0284c7, roughness:0.3 }));
    btn.rotation.x=Math.PI/2; btn.position.set(-0.15+b*0.1, 1.1, 0.26); cg.add(btn);
  }
  cg.position.set(x,y,z);
  parent.add(cg);
}

/* ============================================================
   MAIN SAFESPIN MOTOR (Zone A centre)
   ============================================================ */
function createMotor() {
  motorGroup = new THREE.Group();
  motorGroup.position.set(0, 0, 0);

  // Concrete plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.6, 3.0), MAT.concrete);
  plinth.position.set(0, 0.3, 0); plinth.receiveShadow=true; plinth.castShadow=true;
  motorGroup.add(plinth);

  // Hazard stripe
  const hazTex=makeHazardTex();
  const hazMat2=new THREE.MeshStandardMaterial({ map:hazTex, roughness:0.5 });
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(5.55,0.18,3.05), hazMat2);
  stripe.position.set(0,0.46,0);
  motorGroup.add(stripe);

  // Heavy baseplate
  const baseplate=new THREE.Mesh(new THREE.BoxGeometry(4.6,0.18,2.4), MAT.steelDark);
  baseplate.position.set(0,0.69,0); baseplate.castShadow=true;
  motorGroup.add(baseplate);

  // Anchor bolts (hex head)
  const boltGeo=new THREE.CylinderGeometry(0.07,0.07,0.18,6);
  [[-2.0,-1.0],[-2.0,1.0],[2.0,-1.0],[2.0,1.0]].forEach(([bx,bz]) => {
    const bolt=new THREE.Mesh(boltGeo, MAT.aluminum);
    bolt.position.set(bx,0.84,bz);
    motorGroup.add(bolt);
  });

  // Stator group
  const statorGroup=new THREE.Group();
  statorGroup.position.set(-0.9,1.55,0);

  motorStatorMesh=new THREE.Mesh(new THREE.CylinderGeometry(0.80,0.80,2.0,32), MAT.painted);
  motorStatorMesh.rotation.z=Math.PI/2; motorStatorMesh.castShadow=true; motorStatorMesh.receiveShadow=true;
  statorGroup.add(motorStatorMesh);

  // Cooling fins (InstancedMesh)
  const finGeo=new THREE.BoxGeometry(1.9,0.055,0.20);
  const finIM=new THREE.InstancedMesh(finGeo, MAT.steelDark, 20);
  const dummy=new THREE.Object3D();
  for(let f=0;f<20;f++){
    const a=(f/20)*Math.PI*2;
    dummy.position.set(0,Math.cos(a)*0.84,Math.sin(a)*0.84);
    dummy.rotation.set(-a,0,0); dummy.updateMatrix();
    finIM.setMatrixAt(f, dummy.matrix);
  }
  finIM.castShadow=true;
  statorGroup.add(finIM);

  // Endshields
  const esGeo=new THREE.CylinderGeometry(0.82,0.82,0.24,32);
  [-1.1,1.1].forEach(ox => {
    const es=new THREE.Mesh(esGeo, MAT.steel);
    es.rotation.z=Math.PI/2; es.position.set(ox,0,0); es.castShadow=true;
    statorGroup.add(es);
  });

  // Fan cowl
  const cowl=new THREE.Mesh(new THREE.CylinderGeometry(0.84,0.84,0.38,32), MAT.steelDark);
  cowl.rotation.z=Math.PI/2; cowl.position.x=-1.3; cowl.castShadow=true;
  statorGroup.add(cowl);

  // Terminal box
  const jBox=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.45,0.60), MAT.painted);
  jBox.position.set(-0.2,1.05,0); jBox.castShadow=true;
  statorGroup.add(jBox);

  // Nameplate
  const nameplate=new THREE.Mesh(new THREE.PlaneGeometry(0.45,0.22),
    new THREE.MeshStandardMaterial({ color:0xcccccc, metalness:0.9, roughness:0.1 }));
  nameplate.position.set(0.1,0.12,0.84);
  statorGroup.add(nameplate);

  // Lifting eyebolt
  const eyebolt=new THREE.Mesh(new THREE.TorusGeometry(0.1,0.025,12,24),
    new THREE.MeshStandardMaterial({ color:0x94a3b8, metalness:0.9, roughness:0.2 }));
  eyebolt.rotation.y=Math.PI/2; eyebolt.position.set(-0.2,1.35,0);
  statorGroup.add(eyebolt);

  // Motor feet
  const footGeo=new THREE.BoxGeometry(1.8,0.28,0.32);
  [0.78,-0.78].forEach(fz => {
    const foot=new THREE.Mesh(footGeo, MAT.steelDark);
    foot.position.set(0,-0.72,fz);
    statorGroup.add(foot);
  });

  motorGroup.add(statorGroup);

  // Drive shaft
  shaftMesh=new THREE.Mesh(new THREE.CylinderGeometry(0.155,0.155,1.2,24),
    new THREE.MeshStandardMaterial({ color:0xe2e8f0, metalness:0.95, roughness:0.15 }));
  shaftMesh.rotation.z=Math.PI/2; shaftMesh.position.set(0.65,1.55,0);
  shaftMesh.castShadow=true;
  motorGroup.add(shaftMesh);

  // Spider coupling
  const coupGroup=new THREE.Group();
  coupGroup.position.set(1.28,1.55,0);
  const hubMat=new THREE.MeshStandardMaterial({ color:0x475569, metalness:0.85, roughness:0.25 });
  [-0.14,0.14].forEach(ox => {
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.32,0.26,24), hubMat);
    hub.rotation.z=Math.PI/2; hub.position.x=ox; hub.castShadow=true;
    coupGroup.add(hub);
  });
  const elast=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.11,24),
    new THREE.MeshStandardMaterial({ color:0xef4444, roughness:0.6 }));
  elast.rotation.z=Math.PI/2;
  coupGroup.add(elast);
  couplingMesh=coupGroup;
  motorGroup.add(coupGroup);

  // Driven pump
  const pumpG=new THREE.Group(); pumpG.position.set(2.4,1.55,0);
  drivenShaftMesh=new THREE.Mesh(new THREE.CylinderGeometry(0.155,0.155,0.9,24),
    new THREE.MeshStandardMaterial({ color:0xe2e8f0, metalness:0.95, roughness:0.15 }));
  drivenShaftMesh.rotation.z=Math.PI/2; drivenShaftMesh.position.x=-0.55;
  pumpG.add(drivenShaftMesh);
  const volute=new THREE.Mesh(new THREE.CylinderGeometry(0.85,0.85,0.65,28), MAT.paintedGrn);
  volute.rotation.z=Math.PI/2; volute.position.x=0.2; volute.castShadow=true;
  pumpG.add(volute);
  const dischargePipe=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.22,1.5,20), MAT.paintedGrn);
  dischargePipe.position.set(0.2,1.1,0); pumpG.add(dischargePipe);
  motorGroup.add(pumpG);

  // Tower light stack
  buildTowerStack(motorGroup);

  // E-Stop station
  buildEStop(motorGroup);

  // ADXL345 sensor
  const sensorMat=new THREE.MeshStandardMaterial({ color:0x0284c7, metalness:0.5, roughness:0.2 });
  const adxl=new THREE.Mesh(new THREE.BoxGeometry(0.17,0.13,0.17), sensorMat);
  adxl.position.set(0.14,2.42,0); adxl.castShadow=true;
  const sLed=new THREE.Mesh(new THREE.SphereGeometry(0.025,8,8), new THREE.MeshBasicMaterial({ color:0x00f2fe }));
  sLed.position.y=0.08; adxl.add(sLed);
  adxl.userData={ type:'ADXL345', name:'ADXL345 Triaxial Accelerometer (Drive-End Bearing)',
    desc:'High-resolution ±16g SPI accelerometer measuring 1000 Hz DE bearing vibration on X, Y, Z axes.' };
  interactiveObjects.push(adxl);
  motorGroup.add(adxl);

  // DS18B20 probe
  const ds18=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,0.26,16),
    new THREE.MeshStandardMaterial({ color:0xe2e8f0, metalness:0.95, roughness:0.1 }));
  ds18.rotation.z=Math.PI/2; ds18.position.set(-0.9,2.46,0.44); ds18.castShadow=true;
  ds18.userData={ type:'DS18B20', name:'DS18B20 Temperature Probe (Stator)',
    desc:'Stainless 1-Wire thermal probe measuring stator core temperature via DS18B20 1-Wire protocol.' };
  interactiveObjects.push(ds18);
  motorGroup.add(ds18);

  // ESP32 gateway
  const espG=new THREE.Group(); espG.position.set(-2.8,1.9,1.8);
  const espBox=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.4,0.2),
    new THREE.MeshStandardMaterial({ color:0x0f172a, roughness:0.3 }));
  espBox.castShadow=true; espG.add(espBox);
  const ant=new THREE.Mesh(new THREE.CylinderGeometry(0.016,0.016,0.44,8),
    new THREE.MeshStandardMaterial({ color:0x111111 }));
  ant.position.set(0.18,0.38,0); espG.add(ant);
  const wifiLed=new THREE.Mesh(new THREE.SphereGeometry(0.025,8,8), new THREE.MeshBasicMaterial({ color:0x10b981 }));
  wifiLed.position.set(-0.14,0.1,0.11); espG.add(wifiLed);
  espBox.userData={ type:'ESP32_HUB', name:'ESP32 Industrial IoT Gateway',
    desc:'Dual-core 240MHz edge MCU computing RMS, Peak & Crest factor at 1000 Hz, streaming via MQTT/WiFi.' };
  interactiveObjects.push(espBox);
  motorGroup.add(espG);

  // Interactive stator registration
  motorStatorMesh.userData={ type:'MOTOR', name:'Three-Phase Induction Motor (415V / 15kW)',
    desc:'Siemens SIMOTICS SD squirrel-cage induction motor – the SafeSpin primary asset under continuous vibration monitoring.' };
  interactiveObjects.push(motorStatorMesh);

  scene.add(motorGroup);
}

function buildTowerStack(parent) {
  const tG=new THREE.Group(); tG.position.set(-3.0,0.6,-1.5);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.055,0.055,2.6,16),
    new THREE.MeshStandardMaterial({ color:0x475569, metalness:0.9 }));
  pole.position.y=1.3; pole.castShadow=true; tG.add(pole);
  const tierGeo=new THREE.CylinderGeometry(0.17,0.17,0.24,24);
  towerLightGreen=new THREE.Mesh(tierGeo, MAT.emitGrn.clone()); towerLightGreen.position.y=2.5; tG.add(towerLightGreen);
  towerLightAmber=new THREE.Mesh(tierGeo, MAT.emitAmb.clone()); towerLightAmber.position.y=2.78; tG.add(towerLightAmber);
  towerLightRed  =new THREE.Mesh(tierGeo, MAT.emitRed.clone()); towerLightRed.position.y=3.06;   tG.add(towerLightRed);
  parent.add(tG);
}

function buildEStop(parent) {
  const eG=new THREE.Group(); eG.position.set(-3.0,0.6,1.5);
  const post=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,1.5,12),
    new THREE.MeshStandardMaterial({ color:0x334155, metalness:0.8 }));
  post.position.y=0.75; eG.add(post);
  const enclosure=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.5,0.28), MAT.hazardYlw);
  enclosure.position.y=1.6; enclosure.castShadow=true; eG.add(enclosure);
  const mushroom=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.07,0.09,24), MAT.hazardRed);
  mushroom.rotation.x=Math.PI/2; mushroom.position.set(0,1.6,0.18); eG.add(mushroom);
  enclosure.userData={ type:'ESTOP', name:'Emergency Stop Mushroom Station',
    desc:'Fail-safe IEC 60947-5-5 E-Stop for immediate power isolation of motor drive and conveyor circuits.' };
  interactiveObjects.push(enclosure);
  parent.add(eG);
}

/* ============================================================
   TECHNICIAN CHARACTER
   ============================================================ */
function createTechnician() {
  technicianGroup=new THREE.Group(); technicianGroup.position.set(5.5,0,2.0);

  const skinM =new THREE.MeshStandardMaterial({ color:0xe2a77a, roughness:0.6 });
  const vestM =new THREE.MeshStandardMaterial({ color:0xf97316, roughness:0.5 });
  const refM  =new THREE.MeshStandardMaterial({ color:0xf8fafc, metalness:0.9, roughness:0.1 });
  const hatM  =new THREE.MeshStandardMaterial({ color:0xfacc15, roughness:0.3, metalness:0.4 });
  const pantM =new THREE.MeshStandardMaterial({ color:0x1e293b, roughness:0.8 });
  const bootM =new THREE.MeshStandardMaterial({ color:0x090d16, roughness:0.6 });

  // Torso
  const torso=new THREE.Mesh(new THREE.BoxGeometry(0.58,0.80,0.34), vestM);
  torso.position.y=1.38; torso.castShadow=true;
  technicianGroup.add(torso);
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(0.59,0.09,0.35), refM);
  stripe.position.y=1.38; technicianGroup.add(stripe);

  // Head
  const head=new THREE.Mesh(new THREE.BoxGeometry(0.30,0.32,0.30), skinM);
  head.position.y=1.98; head.castShadow=true; technicianGroup.add(head);
  const helmet=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.26,0.17,16), hatM);
  helmet.position.y=2.15; technicianGroup.add(helmet);
  const brim=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,0.045,16), hatM);
  brim.position.y=2.09; technicianGroup.add(brim);
  const goggles=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.09,0.11),
    new THREE.MeshStandardMaterial({ color:0x0284c7, transparent:true, opacity:0.65, roughness:0.1 }));
  goggles.position.set(0,1.99,0.16); technicianGroup.add(goggles);

  // Legs
  const legGeo=new THREE.BoxGeometry(0.22,0.84,0.24);
  techLegL=new THREE.Mesh(legGeo,pantM); techLegL.position.set(-0.17,0.62,0); techLegL.castShadow=true;
  techLegR=new THREE.Mesh(legGeo,pantM); techLegR.position.set( 0.17,0.62,0); techLegR.castShadow=true;
  technicianGroup.add(techLegL, techLegR);

  // Boots
  [[-.17],[.17]].forEach(([lx]) => {
    const b=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.20,0.36), bootM);
    b.position.set(lx,0.1,0.06); technicianGroup.add(b);
  });

  // Arms
  const armGeo=new THREE.BoxGeometry(0.18,0.72,0.18);
  techArmL=new THREE.Mesh(armGeo, vestM); techArmL.position.set(-0.38,1.38,0); techArmL.castShadow=true;
  techArmR=new THREE.Mesh(armGeo, vestM); techArmR.position.set( 0.38,1.38,0); techArmR.castShadow=true;
  technicianGroup.add(techArmL, techArmR);

  // Diagnostic tablet
  const tablet=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.4,0.04), new THREE.MeshBasicMaterial({ color:0x00f2fe }));
  tablet.position.set(0.28,1.1,0.30); tablet.rotation.x=-Math.PI/4;
  technicianGroup.add(tablet);

  // Interaction registration
  torso.userData={ type:'TECHNICIAN', name:'Tech Alex Vance (ID: T-84) – Senior Reliability Analyst',
    desc:'ISO 18436-2 Level-II certified vibration analyst with laser alignment tools, full-body PPE and SafeSpin rugged diagnostic tablet.' };
  interactiveObjects.push(torso);

  scene.add(technicianGroup);
}

/* ============================================================
   CHART.JS LIVE WAVEFORM
   ============================================================ */
function initChart() {
  const ctx=document.getElementById('vibrationChart').getContext('2d');
  const labels=Array.from({length:CHART_MAX_POINTS},()=>'');
  const data=Array.from({length:CHART_MAX_POINTS},()=>0);
  vibrationChart=new Chart(ctx,{
    type:'line',
    data:{ labels, datasets:[{ label:'g', data,
      borderColor:'#00e5ff', backgroundColor:'rgba(0,229,255,0.07)',
      borderWidth:2, tension:0.35, fill:true, pointRadius:0 }] },
    options:{ responsive:true, maintainAspectRatio:false, animation:false,
      scales:{
        x:{ display:false },
        y:{ min:-2, max:2,
          grid:{ color:'rgba(255,255,255,0.05)' },
          ticks:{ color:'#64748b', font:{ family:'JetBrains Mono', size:9 }, stepSize:0.5 }
        }
      },
      plugins:{ legend:{display:false}, tooltip:{enabled:false} }
    }
  });
}

function updateChartWaveform() {
  if(!vibrationChart) return;
  chartTimeIndex+=0.25;
  let s=0;
  if(STATE.mode==='NORMAL')
    s=Math.sin(chartTimeIndex*2.2)*0.18 + (Math.random()-.5)*0.04;
  else if(STATE.mode==='IMBALANCE')
    s=Math.sin(chartTimeIndex*2.2)*1.15 + Math.sin(chartTimeIndex*4.4)*0.22 + (Math.random()-.5)*0.12;
  else if(STATE.mode==='MISALIGNMENT')
    s=Math.sin(chartTimeIndex*2.2)*0.55 + Math.sin(chartTimeIndex*4.4)*1.25 + (Math.random()-.5)*0.18;
  else s=(Math.random()-.5)*0.025;

  const ds=vibrationChart.data.datasets[0];
  ds.data.shift(); ds.data.push(s);
  ds.borderColor = STATE.mode==='NORMAL'?'#10b981':STATE.mode==='IMBALANCE'?'#f59e0b':STATE.mode==='MISALIGNMENT'?'#ef4444':'#64748b';
  ds.backgroundColor = STATE.mode==='NORMAL'?'rgba(16,185,129,0.07)':STATE.mode==='IMBALANCE'?'rgba(245,158,11,0.10)':STATE.mode==='MISALIGNMENT'?'rgba(239,68,68,0.12)':'rgba(100,116,139,0.04)';
  vibrationChart.update('none');
}

/* ============================================================
   WEB AUDIO SYNTHESIZER
   ============================================================ */
function initAudioSynthesizer() {
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC) return;
  audioCtx=new AC();
  audioGainNode=audioCtx.createGain(); audioGainNode.gain.value=0.0001;
  audioGainNode.connect(audioCtx.destination);
  motorOscillator=audioCtx.createOscillator(); motorOscillator.type='sawtooth'; motorOscillator.frequency.value=60;
  subOscillator=audioCtx.createOscillator(); subOscillator.type='sine'; subOscillator.frequency.value=30;
  motorOscillator.connect(audioGainNode); subOscillator.connect(audioGainNode);
  motorOscillator.start(); subOscillator.start();
}

function updateAudioProfile() {
  if(!audioCtx||!STATE.audioEnabled) return;
  const now=audioCtx.currentTime;
  const p=FAULT_PROFILES[STATE.mode];
  const freqs={NORMAL:[60,30,0.08], IMBALANCE:[58,29,0.22], MISALIGNMENT:[118,59,0.3], ESTOP:[0,0,0.0001]};
  const [mf,sf,gain]=freqs[STATE.mode]||[60,30,0.08];
  motorOscillator.frequency.setTargetAtTime(mf,now,0.1);
  subOscillator.frequency.setTargetAtTime(sf,now,0.1);
  audioGainNode.gain.setTargetAtTime(STATE.audioEnabled?gain:0.0001,now,0.1);
}

/* ============================================================
   CINEMATIC INTRO SEQUENCE
   ============================================================ */
let cinematicKeyframes=[];
let cinematicIndex=0;
let cinematicTimer=0;

function startCinematicIntro() {
  // Keyframes: [camPos, camTarget, holdSeconds, label]
  cinematicKeyframes=[
    { pos:new THREE.Vector3(0,38,105),  tgt:new THREE.Vector3(0,0,-5),    hold:3.5 },
    { pos:new THREE.Vector3(-60,22,40), tgt:new THREE.Vector3(-35,2,-10), hold:2.8 },
    { pos:new THREE.Vector3(55,20,20),  tgt:new THREE.Vector3(42,2,-10),  hold:2.5 },
    { pos:new THREE.Vector3(-55,16,-30),tgt:new THREE.Vector3(-55,2,-55), hold:2.5 },
    { pos:new THREE.Vector3(55,12,-50), tgt:new THREE.Vector3(55,4,-60),  hold:2.2 },
    { pos:CAM.motor.pos.clone(),        tgt:CAM.motor.tgt.clone(),        hold:1.5 }
  ];
  cinematicIndex=0;
  cinematicTimer=0;
  STATE.cinematicDone=false;

  // Set to first keyframe
  camera.position.copy(cinematicKeyframes[0].pos);
  controls.target.copy(cinematicKeyframes[0].tgt);

  showToast('Welcome to SafeSpin Mega Factory Digital Twin — cinematic tour starting…');
}

function updateCinematicIntro(delta) {
  if(STATE.cinematicDone) return;
  if(cinematicIndex>=cinematicKeyframes.length-1) {
    STATE.cinematicDone=true;
    // Update camera toolbar active button
    document.querySelectorAll('.cam-btn').forEach(b=>b.classList.remove('active'));
    document.querySelector('[data-preset="motor"]')?.classList.add('active');
    return;
  }

  cinematicTimer+=delta;
  const kf=cinematicKeyframes[cinematicIndex];
  const nextKf=cinematicKeyframes[cinematicIndex+1];
  const t=Math.min(1.0, cinematicTimer/kf.hold);
  const ease=1-Math.pow(1-t,3);

  camera.position.lerpVectors(kf.pos, nextKf.pos, ease);
  controls.target.lerpVectors(kf.tgt, nextKf.tgt, ease);

  if(t>=1.0) { cinematicIndex++; cinematicTimer=0; }
}

/* ============================================================
   MAIN ANIMATION LOOP
   ============================================================ */
function animate() {
  requestAnimationFrame(animate);
  const delta=clock.getDelta();
  const elapsed=clock.getElapsedTime();

  if(!STATE.cinematicDone) updateCinematicIntro(delta);
  animateMotor(elapsed);
  animateConveyorsB(delta);
  animateRobotArms(elapsed);
  animateForklift(elapsed);
  animateTechnician(delta);
  handleCameraTransitions(delta);
  handleKeyboardNavigation(delta);
  animateTowerLights(elapsed);
  updateSensorData(delta);
  updateChartWaveform();
  controls.update();
  renderer.render(scene, camera);
}

/* ============================================================
   MOTOR ANIMATION
   ============================================================ */
function animateMotor(t) {
  if(!shaftMesh) return;
  const p=FAULT_PROFILES[STATE.mode];
  if(STATE.mode!=='ESTOP'){
    const spd=(p.rpm/60)*Math.PI*2*0.016*0.15;
    shaftMesh.rotation.x+=spd;
    if(couplingMesh) couplingMesh.rotation.x+=spd;
    if(drivenShaftMesh) drivenShaftMesh.rotation.x+=spd;
  }
  if(STATE.mode==='NORMAL'){
    motorStatorMesh.position.y=Math.sin(t*p.vibFreq)*p.vibAmplitude;
    motorStatorMesh.position.z=Math.cos(t*p.vibFreq)*p.vibAmplitude;
    if(couplingMesh) { couplingMesh.position.y=0; couplingMesh.rotation.y=0; }
  } else if(STATE.mode==='IMBALANCE'){
    const sy=Math.sin(t*p.vibFreq)*p.vibAmplitude;
    const sz=Math.cos(t*p.vibFreq)*p.vibAmplitude;
    motorStatorMesh.position.y=sy; motorStatorMesh.position.z=sz;
    if(couplingMesh) couplingMesh.position.y=sy*0.4;
  } else if(STATE.mode==='MISALIGNMENT'){
    const sy=(Math.sin(t*p.vibFreq)+Math.sin(t*p.vibFreq*2))*p.vibAmplitude;
    const sz=Math.cos(t*p.vibFreq*2)*p.vibAmplitude;
    motorStatorMesh.position.y=sy; motorStatorMesh.position.z=sz;
    if(couplingMesh){ couplingMesh.position.y=Math.sin(t*30)*p.misalignWobble; couplingMesh.rotation.y=Math.sin(t*25)*0.09; }
  } else {
    motorStatorMesh.position.set(0,0,0);
  }
}

function animateTowerLights(t) {
  if(!towerLightGreen) return;
  if(STATE.mode==='NORMAL'){
    towerLightGreen.material.emissiveIntensity=1.0;
    towerLightAmber.material.emissiveIntensity=0.0;
    towerLightRed.material.emissiveIntensity=0.0;
  } else if(STATE.mode==='IMBALANCE'){
    towerLightGreen.material.emissiveIntensity=0.0;
    towerLightAmber.material.emissiveIntensity=Math.sin(t*8)>0?1.0:0.1;
    towerLightRed.material.emissiveIntensity=0.0;
  } else {
    towerLightGreen.material.emissiveIntensity=0.0;
    towerLightAmber.material.emissiveIntensity=0.0;
    towerLightRed.material.emissiveIntensity=Math.sin(t*12)>0?1.0:0.1;
  }
}

function animateConveyorsB(delta) {
  if(STATE.mode==='ESTOP') return;
  conveyorPackagesB.forEach(item => {
    item.mesh.position.z += item.speed * delta * 2.5;
    if(item.mesh.position.z > item.zMax) item.mesh.position.z = item.zMin;
  });
}

function animateRobotArms(t) {
  robotArms.forEach((ra,i) => {
    if(!ra.userData.foreRef) return;
    const phase=i*1.2;
    ra.rotation.y = Math.sin(t*0.6+phase)*0.4;
    ra.userData.foreRef.rotation.z = -0.5+Math.sin(t*1.2+phase)*0.3;
  });
}

function animateForklift(t) {
  if(!forkliftMesh) return;
  forkliftMesh.position.z = 20 + Math.sin(t*0.15)*8;
}

/* ============================================================
   TECHNICIAN ANIMATION
   ============================================================ */
function animateTechnician(delta) {
  if(!technicianGroup) return;
  const idleSpot =new THREE.Vector3(5.5,0, 2.0);
  const workSpot  =new THREE.Vector3(1.5,0, 2.0);

  if(STATE.technicianState==='WALKING_TO_MOTOR'){
    STATE.technicianProgress+=delta*0.45;
    technicianGroup.position.lerpVectors(idleSpot, workSpot, Math.min(1,STATE.technicianProgress));
    technicianGroup.lookAt(workSpot.x-1,0,workSpot.z);
    const w=Math.sin(STATE.technicianProgress*18);
    techLegL.rotation.x=w*0.4; techLegR.rotation.x=-w*0.4;
    techArmL.rotation.x=-w*0.5; techArmR.rotation.x=w*0.5;
    if(STATE.technicianProgress>=1){ STATE.technicianState='INSPECTING'; STATE.technicianProgress=0;
      techLegL.rotation.x=0; techLegR.rotation.x=0;
      technicianGroup.lookAt(0,0,0); onTechnicianArrived(); }
  } else if(STATE.technicianState==='REPAIRING'){
    const w=Math.sin(clock.getElapsedTime()*10);
    techArmR.rotation.x=-Math.PI/3+w*0.3; techArmL.rotation.x=-Math.PI/4;
  } else if(STATE.technicianState==='RETURNING'){
    STATE.technicianProgress+=delta*0.45;
    technicianGroup.position.lerpVectors(workSpot, idleSpot, Math.min(1,STATE.technicianProgress));
    const w=Math.sin(STATE.technicianProgress*18);
    techLegL.rotation.x=w*0.4; techLegR.rotation.x=-w*0.4;
    if(STATE.technicianProgress>=1){ STATE.technicianState='IDLE'; STATE.technicianProgress=0;
      techLegL.rotation.x=0; techLegR.rotation.x=0; }
  }
}

/* ============================================================
   SENSOR TELEMETRY  (identical logic to v1 — values unchanged)
   ============================================================ */
function updateSensorData(delta) {
  const tgt=FAULT_PROFILES[STATE.mode];
  ['rms','peak','crest','temp','rpm','health'].forEach(k => {
    const spd=k==='temp'?0.04:0.08;
    STATE.sensors[k]+=(tgt[k]-STATE.sensors[k])*spd;
  });
  const j=(Math.random()-.5)*0.006;
  setText('val-rms',  Math.max(0,STATE.sensors.rms+j).toFixed(2));
  setText('val-peak', Math.max(0,STATE.sensors.peak+j*2).toFixed(2));
  setText('val-crest',Math.max(0,STATE.sensors.crest+j).toFixed(2));
  setText('val-temp', (STATE.sensors.temp+(Math.random()-.5)*0.08).toFixed(1));
  const rpm=Math.round(STATE.sensors.rpm);
  setText('val-rpm',  rpm.toLocaleString()+' RPM ('+(rpm/60).toFixed(1)+' Hz)');

  const hb=document.getElementById('health-badge');
  const ht=document.getElementById('health-text');
  const sb=document.getElementById('system-state-badge');
  if(ht) ht.innerText=tgt.statusText;
  if(hb) hb.className=`badge-status ${tgt.statusClass}`;
  if(sb){ sb.className=`badge-status ${tgt.systemClass}`; sb.innerHTML=`<i class="fa-solid fa-triangle-exclamation"></i> ${tgt.systemText}`; }

  ['metric-box-rms','metric-box-peak','metric-box-crest','metric-box-temp'].forEach(id=>{
    const el=document.getElementById(id); if(!el) return;
    el.classList.remove('alert-warning','alert-danger');
    if(STATE.mode==='IMBALANCE') el.classList.add('alert-warning');
    else if(STATE.mode==='MISALIGNMENT') el.classList.add('alert-danger');
  });
}
function setText(id,val){ const el=document.getElementById(id); if(el) el.innerText=val; }

/* ============================================================
   FAULT DETECTION & AI DIAGNOSIS
   ============================================================ */
function detectFault(mode) {
  STATE.mode=mode;
  const p=FAULT_PROFILES[mode];
  document.querySelectorAll('.fault-btn').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
  setText2('diag-fault-class',  p.classification,  `diag-val ${p.classColor}`);
  setText2('diag-probable-cause',p.probableCause,  'diag-val');
  setText2('diag-freq-profile', p.freqProfile,     'diag-val text-mono');
  setText2('diag-action-status',p.actionStatus,    'diag-val text-cyan');
  const ci=document.getElementById('ai-confidence'); if(ci) ci.innerText='CONFIDENCE: '+p.confidence;
  updateAudioProfile();
  if(mode==='IMBALANCE'||mode==='MISALIGNMENT'){
    generateTicket(mode);
    switchCam('motor');
    showToast(`AI Classified: ${p.name} — Maintenance ticket generated.`);
  } else if(mode==='ESTOP') showToast('SAFETY TRIP: Emergency Stop activated!');
  else showToast('System reset to Normal baseline.');
}
function setText2(id,val,cls){ const el=document.getElementById(id); if(!el) return; el.innerText=val; if(cls) el.className=cls; }

/* ============================================================
   MAINTENANCE TICKET SYSTEM
   ============================================================ */
function generateTicket(mode) {
  const p=FAULT_PROFILES[mode];
  const id=`TKT-2026-${Math.floor(1000+Math.random()*9000)}`;
  STATE.activeTicket={
    id, assetId:'MTR-IND-415V-01', fault:p.name, faultMode:mode,
    rms:p.rms+' g', peak:p.peak+' g', crest:p.crest,
    cause:p.probableCause,
    priority:mode==='MISALIGNMENT'?'CRITICAL PRIORITY':'HIGH PRIORITY',
    time:new Date().toLocaleTimeString(), technician:'Tech Alex Vance (ID: T-84)', status:'OPEN'
  };
  STATE.workflowStage='TICKETED';
  updateWorkflowUI();
  const tb=document.getElementById('active-ticket-badge');
  if(tb){ tb.className='badge-status badge-warning'; tb.innerText=`${id} (OPEN)`; }
}

function updateWorkflowUI() {
  const noTkt =document.getElementById('no-ticket-state');
  const actTkt=document.getElementById('active-ticket-state');
  const pill  =document.getElementById('workflow-step-pill');
  if(!STATE.activeTicket){
    noTkt?.classList.remove('hidden'); actTkt?.classList.add('hidden');
    if(pill) pill.innerText='STAGE: IDLE'; updateSteps(0); return;
  }
  noTkt?.classList.add('hidden'); actTkt?.classList.remove('hidden');
  const t=STATE.activeTicket;
  setText('tkt-id',t.id); setText('tkt-priority',t.priority); setText('tkt-status',t.status);
  setText('tkt-fault',t.fault); setText('tkt-rms',t.rms); setText('tkt-crest',t.crest);
  setText('tkt-cause',t.cause); setText('tkt-time',t.time); setText('tkt-tech',t.technician);

  ['btn-dispatch-tech','btn-start-repair','btn-verify-repair','btn-close-ticket','repair-progress-container']
    .forEach(id=>document.getElementById(id)?.classList.add('hidden'));

  if(t.status==='OPEN'){ show('btn-dispatch-tech'); updateSteps(2); if(pill) pill.innerText='STAGE: TICKET OPEN'; }
  else if(t.status==='IN PROGRESS'){
    if(STATE.workflowStage==='INSPECTING'){ show('btn-start-repair'); updateSteps(3); if(pill) pill.innerText='STAGE: INSPECTION'; }
    else if(STATE.workflowStage==='REPAIRING'){ show('repair-progress-container'); updateSteps(4); if(pill) pill.innerText='STAGE: REPAIRING'; }
    else if(STATE.workflowStage==='REPAIRED'){ show('btn-verify-repair'); updateSteps(4); if(pill) pill.innerText='STAGE: REPAIRED'; }
  } else if(t.status==='VERIFIED'){
    const bc=document.getElementById('btn-close-ticket');
    if(bc){ bc.classList.remove('hidden'); bc.disabled=false; }
    updateSteps(5); if(pill) pill.innerText='STAGE: VERIFIED';
  }
}
function show(id){ document.getElementById(id)?.classList.remove('hidden'); }

function updateSteps(active){
  ['step-detect','step-ticket','step-inspect','step-repair','step-verify','step-close'].forEach((id,i)=>{
    const el=document.getElementById(id); if(!el) return;
    el.classList.remove('active','completed');
    if(i+1<active) el.classList.add('completed');
    else if(i+1===active) el.classList.add('active');
  });
}

/* ============================================================
   CLOSED-LOOP WORKFLOW ACTIONS
   ============================================================ */
function dispatchTechnician(){
  if(!STATE.activeTicket) return;
  STATE.technicianState='WALKING_TO_MOTOR'; STATE.technicianProgress=0;
  STATE.workflowStage='DISPATCHED'; STATE.activeTicket.status='IN PROGRESS';
  updateWorkflowUI(); switchCam('technician');
  showToast('Tech Alex Vance dispatched to motor testing bay.');
}

function onTechnicianArrived(){
  STATE.workflowStage='INSPECTING'; updateWorkflowUI();
  showToast('Technician arrived at motor. Ready to begin repair.');
}

function startRepair(){
  if(STATE.isRepairing) return;
  STATE.isRepairing=true; STATE.workflowStage='REPAIRING';
  STATE.technicianState='REPAIRING'; updateWorkflowUI();
  const fb=document.getElementById('repair-bar-fill');
  const pt=document.getElementById('repair-percent-text');
  const st=document.getElementById('repair-status-text');
  if(st) st.innerText=STATE.activeTicket.faultMode==='IMBALANCE'?
    'Applying precision balance counterweights to rotor assembly…':
    'Performing laser shaft alignment & coupling shimming…';
  let prog=0;
  const iv=setInterval(()=>{
    prog+=3; if(fb) fb.style.width=prog+'%'; if(pt) pt.innerText=prog+'%';
    if(prog>=100){ clearInterval(iv); STATE.isRepairing=false; STATE.workflowStage='REPAIRED'; updateWorkflowUI();
      showToast('Mechanical repair complete. Verify machine condition to close ticket.'); }
  }, 110);
}

function verifyRepair(){
  if(!STATE.activeTicket||STATE.workflowStage!=='REPAIRED') return;
  STATE.mode='NORMAL'; STATE.activeTicket.status='VERIFIED'; STATE.workflowStage='VERIFIED';
  STATE.technicianState='RETURNING'; STATE.technicianProgress=0;
  detectFault('NORMAL'); updateWorkflowUI();
  showToast('Verification pass: RMS dropped to 0.18 g baseline. Ticket ready to close.');
}

function closeTicket(){
  if(!STATE.activeTicket||STATE.activeTicket.status!=='VERIFIED'){
    showToast('Cannot close ticket — verification required first!'); return; }
  const t=STATE.activeTicket;
  const tbody=document.getElementById('history-table-body');
  if(tbody){
    const row=document.createElement('tr');
    row.innerHTML=`<td><code>${t.id}</code></td><td>${t.assetId}</td>
      <td><span class="history-badge ${t.faultMode==='MISALIGNMENT'?'badge-danger':'badge-warning'}">${t.fault}</span></td>
      <td>${t.rms}</td><td>0.18 g</td><td>${t.technician}</td><td>${t.time}</td>
      <td><span class="history-badge badge-closed"><i class="fa-solid fa-check-double"></i> VERIFIED &amp; CLOSED</span></td>`;
    tbody.prepend(row);
  }
  const id=t.id; STATE.activeTicket=null; STATE.workflowStage='IDLE';
  updateWorkflowUI();
  const tb=document.getElementById('active-ticket-badge');
  if(tb){ tb.className='badge-status badge-idle'; tb.innerText='NO OPEN INCIDENT'; }
  showToast(`Ticket ${id} archived in ISO 55000 audit trail.`);
}

/* ============================================================
   RAYCASTING & INSPECTION MODAL
   ============================================================ */
function initInteractions(){
  const tooltip=document.getElementById('object-tooltip');
  const tooltipTitle=document.getElementById('tooltip-title');

  window.addEventListener('mousemove', e=>{
    mouse.x=(e.clientX/window.innerWidth)*2-1;
    mouse.y=-(e.clientY/window.innerHeight)*2+1;
    raycaster.setFromCamera(mouse, camera);
    const hits=raycaster.intersectObjects(interactiveObjects, true);
    if(hits.length>0){
      const root=getRoot(hits[0].object);
      if(root?.userData?.name){
        tooltipTitle.innerText=root.userData.name;
        tooltip.style.left=e.clientX+'px'; tooltip.style.top=e.clientY+'px';
        tooltip.classList.remove('hidden'); document.body.style.cursor='pointer'; return;
      }
    }
    tooltip.classList.add('hidden'); document.body.style.cursor='default';
  });

  window.addEventListener('click', e=>{
    if(e.target.closest('.hud-panel,.top-hud,.camera-toolbar,.inspection-modal')) return;
    mouse.x=(e.clientX/window.innerWidth)*2-1;
    mouse.y=-(e.clientY/window.innerHeight)*2+1;
    raycaster.setFromCamera(mouse, camera);
    const hits=raycaster.intersectObjects(interactiveObjects, true);
    if(hits.length>0){ const root=getRoot(hits[0].object); if(root?.userData) openModal(root.userData); }
  });
}

function getRoot(obj){
  while(obj){ if(obj.userData?.type) return obj; obj=obj.parent; }
  return null;
}

function openModal(data){
  document.getElementById('modal-title').innerText=data.name;
  document.getElementById('modal-subtitle').innerText=data.desc;
  const specs=document.getElementById('modal-specs'); specs.innerHTML='';
  const diag=document.getElementById('modal-diag-text');
  if(data.type==='MOTOR'){
    addSpec('Rated Power','15 kW (20 HP) @ 415 V 50 Hz');
    addSpec('Full Load Speed',`${Math.round(STATE.sensors.rpm).toLocaleString()} RPM`);
    addSpec('Vibration Standard','ISO 10816-3 Class I Zone A');
    addSpec('Stator Temp',`${STATE.sensors.temp.toFixed(1)} °C`);
    addSpec('Insulation Class','Class F (155 °C rise limit)');
    diag.innerText=`Current mode: ${STATE.mode}. RMS=${STATE.sensors.rms.toFixed(2)} g, Temp=${STATE.sensors.temp.toFixed(1)} °C.`;
  } else if(data.type==='ADXL345'){
    addSpec('Interface','SPI / I2C High-Speed');
    addSpec('Range','±16 g Triaxial X/Y/Z');
    addSpec('Sample Rate','1000 SPS');
    addSpec('Current Peak',`${STATE.sensors.peak.toFixed(2)} g`);
    addSpec('Crest Factor',`${STATE.sensors.crest.toFixed(2)}`);
    diag.innerText='Mounted on Drive-End bearing. Streams acceleration data to ESP32 for edge RMS/Crest computation.';
  } else if(data.type==='DS18B20'){
    addSpec('Type','1-Wire Digital Thermal');
    addSpec('Accuracy','±0.5 °C (−10 to +85 °C)');
    addSpec('Current Temp',`${STATE.sensors.temp.toFixed(1)} °C`);
    addSpec('Alarm Setpoint','75.0 °C');
    diag.innerText='Stainless probe thermally coupled to stator outer casing for winding temperature monitoring.';
  } else if(data.type==='ESP32_HUB'){
    addSpec('Core','Xtensa LX6 Dual-Core 240 MHz');
    addSpec('Edge Analytics','RMS · Peak · Crest Factor');
    addSpec('Protocols','MQTT · Modbus-TCP · WebSockets');
    addSpec('Buffer','1024-pt Rolling FFT');
    diag.innerText='Autonomous gateway triggering closed-loop maintenance alerts without cloud dependency.';
  } else if(data.type==='TECHNICIAN'){
    addSpec('Name','Alex Vance (ID: T-84)');
    addSpec('Cert','ISO 18436-2 Level II Vibration Analyst');
    addSpec('Status',STATE.technicianState);
    addSpec('Active Job',STATE.activeTicket?STATE.activeTicket.id:'Standby Monitoring');
    diag.innerText='Equipped with laser alignment tools, precision balance weights and SafeSpin rugged diagnostic tablet.';
  } else {
    addSpec('Asset Tag','FAC-ZONE-01'); addSpec('Status','Online');
    diag.innerText=data.desc;
  }
  document.getElementById('inspection-modal').classList.remove('hidden');
}
function addSpec(k,v){ const d=document.createElement('div'); d.className='spec-item';
  d.innerHTML=`<span class="k">${k}:</span><span class="v">${v}</span>`;
  document.getElementById('modal-specs').appendChild(d); }

/* ============================================================
   CAMERA SYSTEM
   ============================================================ */
function switchCam(key){
  const p=CAM[key]; if(!p) return;
  STATE.cameraPreset=key;
  document.querySelectorAll('.cam-btn').forEach(b=>b.classList.toggle('active',b.dataset.preset===key));
  camTween.active=true;
  camTween.startPos.copy(camera.position);
  camTween.endPos.copy(p.pos);
  camTween.startTgt.copy(controls.target);
  camTween.endTgt.copy(p.tgt);
  camTween.t=0;
}

function handleCameraTransitions(delta){
  if(!camTween.active) return;
  camTween.t+=delta/camTween.dur;
  const e=Math.min(1.0,camTween.t);
  const ease=1-Math.pow(1-e,3);
  camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
  controls.target.lerpVectors(camTween.startTgt, camTween.endTgt, ease);
  if(e>=1.0) camTween.active=false;
}

function handleKeyboardNavigation(delta){
  if(!STATE.cinematicDone) return;
  const spd=12*delta;
  const fwd=new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y=0; fwd.normalize();
  const side=new THREE.Vector3().crossVectors(camera.up, fwd).normalize();
  if(keysPressed['KeyW']||keysPressed['ArrowUp']){ camera.position.addScaledVector(fwd,spd); controls.target.addScaledVector(fwd,spd); }
  if(keysPressed['KeyS']||keysPressed['ArrowDown']){ camera.position.addScaledVector(fwd,-spd); controls.target.addScaledVector(fwd,-spd); }
  if(keysPressed['KeyA']||keysPressed['ArrowLeft']){ camera.position.addScaledVector(side,spd); controls.target.addScaledVector(side,spd); }
  if(keysPressed['KeyD']||keysPressed['ArrowRight']){ camera.position.addScaledVector(side,-spd); controls.target.addScaledVector(side,-spd); }
  if(keysPressed['KeyQ']) camera.position.y=Math.max(1,camera.position.y-spd);
  if(keysPressed['KeyE']) camera.position.y=Math.min(50,camera.position.y+spd);
}

/* ============================================================
   UI EVENT WIRING
   ============================================================ */
function setupUIEventListeners(){
  document.getElementById('btn-fault-normal')     ?.addEventListener('click',()=>detectFault('NORMAL'));
  document.getElementById('btn-fault-imbalance')  ?.addEventListener('click',()=>detectFault('IMBALANCE'));
  document.getElementById('btn-fault-misalignment')?.addEventListener('click',()=>detectFault('MISALIGNMENT'));
  document.getElementById('btn-fault-estop')      ?.addEventListener('click',()=>detectFault('ESTOP'));

  document.getElementById('btn-dispatch-tech') ?.addEventListener('click', dispatchTechnician);
  document.getElementById('btn-start-repair')  ?.addEventListener('click', startRepair);
  document.getElementById('btn-verify-repair') ?.addEventListener('click', verifyRepair);
  document.getElementById('btn-close-ticket')  ?.addEventListener('click', closeTicket);

  document.querySelectorAll('.cam-btn[data-preset]').forEach(b=>b.addEventListener('click',()=>switchCam(b.dataset.preset)));
  document.getElementById('btn-reset-cam')?.addEventListener('click',()=>switchCam('overview'));

  document.getElementById('btn-audio-toggle')  ?.addEventListener('click', toggleAudio);
  document.getElementById('btn-history-toggle')?.addEventListener('click',()=>document.getElementById('history-modal')?.classList.remove('hidden'));
  document.getElementById('btn-help-toggle')   ?.addEventListener('click',()=>document.getElementById('help-modal')?.classList.remove('hidden'));

  document.getElementById('btn-close-modal')  ?.addEventListener('click',()=>document.getElementById('inspection-modal')?.classList.add('hidden'));
  document.getElementById('btn-close-history')?.addEventListener('click',()=>document.getElementById('history-modal')?.classList.add('hidden'));
  document.getElementById('btn-close-help')   ?.addEventListener('click',()=>document.getElementById('help-modal')?.classList.add('hidden'));
  document.getElementById('modal-focus-btn')  ?.addEventListener('click',()=>{ document.getElementById('inspection-modal')?.classList.add('hidden'); switchCam('motor'); });
  document.getElementById('modal-action-btn') ?.addEventListener('click',()=>{ document.getElementById('inspection-modal')?.classList.add('hidden'); document.getElementById('help-modal')?.classList.remove('hidden'); });

  window.addEventListener('keydown',e=>{
    keysPressed[e.code]=true;
    const presetMap={Digit1:'overview',Digit2:'motor',Digit3:'sensors',Digit4:'zoneB',Digit5:'zoneE',Digit6:'zoneF',Digit7:'zoneC',Digit8:'zoneD',Digit9:'topdown'};
    if(presetMap[e.code]) switchCam(presetMap[e.code]);
    if(e.code==='Space'){ e.preventDefault(); detectFault(STATE.mode==='ESTOP'?'NORMAL':'ESTOP'); }
    if(e.code==='Escape') document.querySelectorAll('.inspection-modal').forEach(m=>m.classList.add('hidden'));
  });
  window.addEventListener('keyup',e=>{ keysPressed[e.code]=false; });

  initInteractions();
}

function toggleAudio(){
  if(!audioCtx) initAudioSynthesizer();
  if(audioCtx.state==='suspended') audioCtx.resume();
  STATE.audioEnabled=!STATE.audioEnabled;
  const btn=document.getElementById('btn-audio-toggle');
  if(STATE.audioEnabled){
    btn.classList.add('active');
    btn.innerHTML='<i class="fa-solid fa-volume-high"></i> <span>AUDIO: ON</span>';
    updateAudioProfile();
  } else {
    btn.classList.remove('active');
    btn.innerHTML='<i class="fa-solid fa-volume-xmark"></i> <span>AUDIO: MUTED</span>';
    if(audioGainNode) audioGainNode.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  }
  showToast(STATE.audioEnabled?'Industrial audio synthesizer enabled':'Audio muted');
}

function showToast(msg){
  const t=document.getElementById('toast-notification');
  const m=document.getElementById('toast-message');
  if(!t||!m) return;
  m.innerText=msg; t.classList.remove('hidden');
  clearTimeout(t._tid); t._tid=setTimeout(()=>t.classList.add('hidden'), 4500);
}
