/* ساحة بلوكس — لعبة قتال ثلاثية الأبعاد */
/* global THREE */

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);

let ARENA = 40;            // half extent of the playfield (per map)
const PLAYER_R = 0.55;
const PLAYER_SPEED = 6.2;
const CAM_DIST = 6.4;

const S = {
  phase: 'menu',           // menu | play | over
  health: 100,
  maxHealth: 100,
  score: 0,
  wave: 0,
  best: loadBest(),
};

function loadBest() {
  try {
    return Number(localStorage.getItem('bloxarena.best') || 0) || 0;
  } catch (e) {
    return 0;
  }
}

function saveBest(v) {
  try {
    localStorage.setItem('bloxarena.best', String(v));
  } catch (e) { /* storage may be blocked */ }
}

let renderer, scene, camera, clock;
let hemiLight = null;
let sunLight = null;
let playerGroup;
const obstacles = [];
const enemies = [];
const bullets = [];
const pickups = [];
const fx = [];
const playerPos = new THREE.Vector3(0, 0, 8);
let camYaw = Math.PI;
let camPitch = 0.22;
let fireCd = 0;
let firing = false;
let toSpawn = 0;
let spawnCd = 0;
let intermission = 0;
let hurt = 0;
let shake = 0;
let walkPhase = 0;
const keys = Object.create(null);
const joy = { on: false, id: null, x: 0, y: 0 };
const look = { on: false, id: null, x: 0, y: 0 };
let audio = null;

const bulletGeo = new THREE.BoxGeometry(0.09, 0.09, 0.6);
const bulletMatP = new THREE.MeshBasicMaterial({ color: 0xffe066 });
const bulletMatE = new THREE.MeshBasicMaterial({ color: 0xff5b4a });
const sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
const shadowGeo = new THREE.CircleGeometry(0.6, 16);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1b2a1a, transparent: true, opacity: 0.22 });

/* ------------------------------------------------------------------ */
/* build                                                              */
/* ------------------------------------------------------------------ */

function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  $('game').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ecfff);
  scene.fog = new THREE.Fog(0x9ecfff, 46, 96);

  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 240);

  hemiLight = new THREE.HemisphereLight(0xffffff, 0x6b8f57, 0.85);
  scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xffffff, 1.0);
  sunLight.position.set(24, 38, 16);
  scene.add(sunLight);

  buildWorld(0);

  playerGroup = makeCharacter({ body: 0x2f7cf6, head: 0xf5cd30, arms: 0x2b6cd4, legs: 0x1f3f86, gear: 'visor' });
  const gun = makeGun();
  gun.position.set(0.46, 1.36, 0.5);
  playerGroup.add(gun);
  playerGroup.userData.armR.rotation.x = -1.15;
  playerGroup.userData.armL.rotation.x = -0.9;
  playerGroup.position.copy(playerPos);
  scene.add(playerGroup);

  clock = new THREE.Clock();
  setupInput();
  window.addEventListener('resize', onResize);
  $('bestStart').textContent = S.best;
  $('bestOver').textContent = S.best;
  animate();
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

const MAPS = [
  {
    name: 'الصحراء',
    sky: 0xf0d9a8, fog: 0xead7a9, ground: 0xd9c08a, grid1: 0xb8a071, grid2: 0xc4ab7c, wall: 0xb08a55,
    crates: [0xb98a55, 0xc79a63, 0xd0a06b], arena: 40, hemi: 0.85, sun: 1.0,
    layout: [
      [0, 0, 3, 2.0, 3, 0], [-7, -7, 4, 2.4, 4, 1], [7, -7, 4, 2.4, 4, 1],
      [-7, 7, 4, 2.4, 4, 1], [7, 7, 4, 2.4, 4, 1],
      [-18, -4, 2, 3, 12, 2], [18, 4, 2, 3, 12, 2], [-4, -18, 12, 3, 2, 2], [4, 18, 12, 3, 2, 2],
      [-26, -26, 5, 2.4, 5, 1], [26, -26, 5, 2.4, 5, 1], [-26, 26, 5, 2.4, 5, 1], [26, 26, 5, 2.4, 5, 1],
      [-14, 14, 3, 1.6, 3, 2], [14, -14, 3, 1.6, 3, 2], [14, 14, 3, 1.6, 3, 2], [-14, -14, 3, 1.6, 3, 2],
      [-28, 0, 3, 1.6, 3, 2], [28, 0, 3, 1.6, 3, 2], [0, -28, 3, 1.6, 3, 2], [0, 28, 3, 1.6, 3, 2],
    ],
  },
  {
    name: 'المدينة ليلاً',
    sky: 0x141a28, fog: 0x1b2233, ground: 0x3a4459, grid1: 0x4a5872, grid2: 0x56647f, wall: 0x4a5568,
    crates: [0x3f4a5f, 0x55607a, 0x2f3a4d], arena: 46, hemi: 1.25, sun: 1.15,
    layout: [
      [-10, -10, 8, 6, 8, 0], [12, -12, 8, 8, 8, 0], [-12, 12, 8, 7, 8, 0], [10, 10, 8, 5, 8, 0],
      [0, 0, 6, 3, 6, 1],
      [-24, 0, 2, 6, 22, 2], [24, 0, 2, 6, 22, 2], [0, -26, 22, 6, 2, 2], [0, 26, 22, 6, 2, 2],
      [-30, -30, 6, 4, 6, 1], [30, -30, 6, 4, 6, 1], [-30, 30, 6, 4, 6, 1], [30, 30, 6, 4, 6, 1],
      [-16, -4, 3, 2, 3, 2], [16, 4, 3, 2, 3, 2], [-4, 18, 3, 2, 3, 2], [4, -18, 3, 2, 3, 2],
      [-32, 8, 4, 2.4, 4, 1], [32, -8, 4, 2.4, 4, 1], [8, 32, 4, 2.4, 4, 1], [-8, -32, 4, 2.4, 4, 1],
    ],
  },
  {
    name: 'الثلج',
    sky: 0x9fc4e8, fog: 0xdfe9f4, ground: 0xe6eef7, grid1: 0xc7d6e6, grid2: 0xd3dfeb, wall: 0x8fa4bb,
    crates: [0xa8bcd0, 0xc2d3e2, 0x94a9bf], arena: 36, hemi: 0.95, sun: 1.05,
    layout: [
      [0, 0, 5, 3, 5, 0], [-9, -9, 5, 4, 5, 1], [9, 9, 5, 4, 5, 1], [-9, 9, 4, 2.4, 4, 2], [9, -9, 4, 2.4, 4, 2],
      [-18, 0, 2, 4, 14, 1], [18, 0, 2, 4, 14, 1], [0, -18, 14, 4, 2, 1], [0, 18, 14, 4, 2, 1],
      [-24, -24, 4, 3, 4, 2], [24, 24, 4, 3, 4, 2], [-24, 24, 4, 3, 4, 2], [24, -24, 4, 3, 4, 2],
      [-13, 13, 3, 1.8, 3, 0], [13, -13, 3, 1.8, 3, 0], [-13, -13, 3, 1.8, 3, 0], [13, 13, 3, 1.8, 3, 0],
    ],
  },
];

const SKINS = [
  { body: 0xd23b32, head: 0xf0c04a, arms: 0xb32b24, legs: 0x6f1a16, gear: 'none' },
  { body: 0x8e44ad, head: 0xf5cd30, arms: 0x6c3483, legs: 0x4a235a, gear: 'visor' },
  { body: 0x2e8b57, head: 0xd9c08a, arms: 0x236b43, legs: 0x17452c, gear: 'helmet' },
  { body: 0x34495e, head: 0xe67e22, arms: 0x2c3e50, legs: 0x1b2631, gear: 'cap' },
  { body: 0xc0392b, head: 0xecf0f1, arms: 0x922b21, legs: 0x641e16, gear: 'visor' },
  { body: 0x16a085, head: 0xf1c40f, arms: 0x117a65, legs: 0x0e6655, gear: 'helmet' },
  { body: 0xe67e22, head: 0x2c3e50, arms: 0xca6f1e, legs: 0x7e5109, gear: 'cap' },
  { body: 0x5d6d7e, head: 0xe74c3c, arms: 0x4a5866, legs: 0x2f3a44, gear: 'none' },
];

let worldObjects = [];
let currentMap = 0;

function buildWorld(idx) {
  if (idx === undefined || !MAPS[idx]) idx = 0;
  const M = MAPS[idx];
  currentMap = idx;
  ARENA = M.arena;

  for (let i = 0; i < worldObjects.length; i++) scene.remove(worldObjects[i]);
  worldObjects.length = 0;
  obstacles.length = 0;

  scene.background = new THREE.Color(M.sky);
  scene.fog = new THREE.Fog(M.fog, M.arena * 1.15, M.arena * 2.6);
  if (hemiLight) hemiLight.intensity = M.hemi || 0.85;
  if (sunLight) sunLight.intensity = M.sun || 1.0;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA * 2 + 12, ARENA * 2 + 12),
    new THREE.MeshLambertMaterial({ color: M.ground })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  worldObjects.push(ground);

  const grid = new THREE.GridHelper(ARENA * 2, Math.round(ARENA), M.grid1, M.grid2);
  grid.position.y = 0.02;
  scene.add(grid);
  worldObjects.push(grid);

  const W = ARENA + 1;
  block(0, -W, W * 2 + 4, 2.2, 2, M.wall);
  block(0, W, W * 2 + 4, 2.2, 2, M.wall);
  block(-W, 0, 2, 2.2, W * 2 + 4, M.wall);
  block(W, 0, 2, 2.2, W * 2 + 4, M.wall);

  for (let i = 0; i < M.layout.length; i++) {
    const b = M.layout[i];
    block(b[0], b[1], b[2], b[3], b[4], M.crates[b[5] % M.crates.length]);
  }
}

function block(x, z, w, h, d, color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, h / 2, z);
  scene.add(m);
  worldObjects.push(m);
  obstacles.push({ x, z, hw: w / 2, hd: d / 2, h });
  return m;
}

function makeCharacter(c) {
  const g = new THREE.Group();
  const mat = (col) => new THREE.MeshLambertMaterial({ color: col });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xe0a86a });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x22262f });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 0.5), mat(c.body));
  torso.position.y = 1.3;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 0.56), mat(c.arms));
  chest.position.y = 1.62;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), mat(c.head));
  head.position.y = 2.1;

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.26), mat(c.arms));
  armL.position.set(-0.57, 1.32, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.26), mat(c.arms));
  armR.position.set(0.57, 1.32, 0);
  const handL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.22), skinMat);
  handL.position.set(0, -0.46, 0);
  armL.add(handL);
  const handR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.22), skinMat);
  handR.position.set(0, -0.46, 0);
  armR.add(handR);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.32), mat(c.legs));
  legL.position.set(-0.23, 0.4, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.32), mat(c.legs));
  legR.position.set(0.23, 0.4, 0);
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.4), darkMat);
  bootL.position.set(0, -0.31, 0.04);
  legL.add(bootL);
  const bootR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.4), darkMat);
  bootR.position.set(0, -0.31, 0.04);
  legR.add(bootR);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.64, 0.24), mat(c.legs));
  pack.position.set(0, 1.34, -0.35);
  const padL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.34), mat(c.arms));
  padL.position.set(-0.57, 1.7, 0);
  const padR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.34), mat(c.arms));
  padR.position.set(0.57, 1.7, 0);

  const parts = [torso, chest, head, armL, armR, legL, legR, pack, padL, padR];

  if (c.gear === 'helmet') {
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.32, 0.66), new THREE.MeshLambertMaterial({ color: 0x2b3444 }));
    helm.position.y = 2.36;
    parts.push(helm);
  } else if (c.gear === 'visor') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.06), new THREE.MeshBasicMaterial({ color: 0x66e0ff }));
    visor.position.set(0, 2.14, 0.29);
    parts.push(visor);
  } else if (c.gear === 'cap') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.6), mat(c.arms));
    cap.position.y = 2.4;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.22), mat(c.arms));
    brim.position.set(0, 2.34, 0.36);
    parts.push(cap, brim);
  }

  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  parts.push(shadow);

  for (let i = 0; i < parts.length; i++) g.add(parts[i]);
  g.userData = { armL, armR, legL, legR, head };
  return g;
}

function makeGun() {
  const g = new THREE.Group();
  const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f3a });
  const grey = new THREE.MeshLambertMaterial({ color: 0x4a5162 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 1.0), dark);
  body.position.set(0, 0, 0.35);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.55), grey);
  barrel.position.set(0, 0.04, 1.0);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.2), dark);
  grip.position.set(0, -0.22, 0.1);
  g.add(body, barrel, grip);
  return g;
}

/* ------------------------------------------------------------------ */
/* collision                                                          */
/* ------------------------------------------------------------------ */

function blocked(x, z, r) {
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const cx = clamp(x, o.x - o.hw, o.x + o.hw);
    const cz = clamp(z, o.z - o.hd, o.z + o.hd);
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

function moveEntity(p, dx, dz, r) {
  const nx = p.x + dx;
  if (!blocked(nx, p.z, r)) p.x = nx;
  const nz = p.z + dz;
  if (!blocked(p.x, nz, r)) p.z = nz;
  p.x = clamp(p.x, -ARENA + 1.2, ARENA - 1.2);
  p.z = clamp(p.z, -ARENA + 1.2, ARENA - 1.2);
}

/* ------------------------------------------------------------------ */
/* game flow                                                          */
/* ------------------------------------------------------------------ */

let selectedMap = 0;

function startGame(mapIdx) {
  selectedMap = (mapIdx === undefined) ? selectedMap : mapIdx;
  buildWorld(selectedMap);
  startMusic('hype');
  S.phase = 'play';
  S.health = S.maxHealth;
  S.score = 0;
  S.wave = 0;
  playerPos.set(0, 0, 8);
  camYaw = Math.PI;
  camPitch = 0.22;
  firing = false;
  fireCd = 0;
  hurt = 0;
  shake = 0;

  for (const e of enemies) scene.remove(e.group);
  for (const b of bullets) scene.remove(b.mesh);
  for (const p of pickups) scene.remove(p.mesh);
  for (const f of fx) scene.remove(f.mesh);
  enemies.length = 0;
  bullets.length = 0;
  pickups.length = 0;
  fx.length = 0;

  playerGroup.position.copy(playerPos);
  $('startScreen').classList.add('hidden');
  $('overScreen').classList.add('hidden');
  nextWave();
  updateHud();
}

function nextWave() {
  S.wave++;
  toSpawn = Math.min(3 + (S.wave - 1) * 2, 14);
  spawnCd = 0;
  intermission = 2.6;
  banner('الموجة ' + S.wave);
  waveSfx();
}

function gameOver() {
  S.phase = 'over';
  firing = false;
  joy.x = joy.y = 0;
  if (S.score > S.best) {
    S.best = S.score;
    saveBest(S.best);
  }
  $('overScore').textContent = S.score;
  $('overWave').textContent = 'وصلت إلى الموجة ' + S.wave;
  $('bestOver').textContent = S.best;
  $('overScreen').classList.remove('hidden');
  stopMusic();
  startMusic('calm');
}

function banner(text) {
  const d = document.createElement('div');
  d.textContent = text;
  d.style.cssText =
    'position:fixed;left:50%;top:24%;transform:translate(-50%,-50%);font-size:28px;font-weight:900;' +
    'color:#ffc21a;text-shadow:0 3px 14px rgba(0,0,0,.85);z-index:9;pointer-events:none;' +
    'opacity:1;transition:opacity .7s ease-out;font-family:inherit;';
  document.body.appendChild(d);
  setTimeout(() => { d.style.opacity = '0'; }, 900);
  setTimeout(() => { d.remove(); }, 1700);
}

/* ------------------------------------------------------------------ */
/* enemies                                                            */
/* ------------------------------------------------------------------ */

function spawnEnemy() {
  let px = 0;
  let pz = 0;
  let tries = 0;
  do {
    const a = rnd(0, Math.PI * 2);
    const rad = rnd(13, 24);
    px = clamp(playerPos.x + Math.cos(a) * rad, -ARENA + 3, ARENA - 3);
    pz = clamp(playerPos.z + Math.sin(a) * rad, -ARENA + 3, ARENA - 3);
    tries++;
  } while ((blocked(px, pz, 1.1) || Math.hypot(px - playerPos.x, pz - playerPos.z) < 11) && tries < 50);

  const skin = SKINS[Math.floor(Math.random() * SKINS.length)];
  const g = makeCharacter(skin);
  const gun = makeGun();
  gun.position.set(0.46, 1.36, 0.5);
  g.add(gun);
  g.userData.armR.rotation.x = -1.15;
  g.userData.armL.rotation.x = -0.9;
  g.position.set(px, 0, pz);
  scene.add(g);

  enemies.push({
    group: g,
    pos: new THREE.Vector3(px, 0, pz),
    hp: 100,
    speed: 2.2 + S.wave * 0.16,
    cd: rnd(0.7, 1.9),
    fireDelay: Math.max(0.85, 2.0 - S.wave * 0.07),
    seed: Math.random() * 10,
    anim: Math.random() * 10,
  });
}

function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const dx = playerPos.x - e.pos.x;
    const dz = playerPos.z - e.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist;
    const nz = dz / dist;

    e.group.rotation.y = Math.atan2(dx, dz);

    let mx = 0;
    let mz = 0;
    if (dist > 9.5) {
      mx = nx;
      mz = nz;
    } else if (dist < 5) {
      mx = -nx;
      mz = -nz;
    }
    const strafe = Math.sin(e.seed + performance.now() * 0.0007) * 0.55;
    mx += -nz * strafe;
    mz += nx * strafe;

    // keep enemies from stacking
    for (let j = 0; j < enemies.length; j++) {
      if (j === i) continue;
      const o = enemies[j];
      const ox = e.pos.x - o.pos.x;
      const oz = e.pos.z - o.pos.z;
      const od = Math.hypot(ox, oz);
      if (od < 1.6 && od > 0.001) {
        mx += (ox / od) * 0.8;
        mz += (oz / od) * 0.8;
      }
    }

    const ml = Math.hypot(mx, mz);
    if (ml > 0.001) {
      moveEntity(e.pos, (mx / ml) * e.speed * dt, (mz / ml) * e.speed * dt, 0.5);
      e.group.position.set(e.pos.x, 0, e.pos.z);
      e.anim += dt * 8;
      const sw = Math.sin(e.anim) * 0.45;
      e.group.userData.legL.rotation.x = sw;
      e.group.userData.legR.rotation.x = -sw;
    }

    e.cd -= dt;
    if (e.cd <= 0 && dist < 32) {
      e.cd = e.fireDelay;
      enemyShoot(e, dist);
    }
  }
}

function enemyShoot(e, dist) {
  const ox = e.pos.x + Math.sin(e.group.rotation.y) * 0.9;
  const oz = e.pos.z + Math.cos(e.group.rotation.y) * 0.9;
  const dir = new THREE.Vector3(
    playerPos.x - ox + rnd(-1.2, 1.2),
    1.1 - 1.3,
    playerPos.z - oz + rnd(-1.2, 1.2)
  ).normalize();
  spawnBullet(new THREE.Vector3(ox, 1.3, oz), dir, 19 + S.wave * 0.5, 'enemy', 7);
  enemyShotSfx();
}

function damageEnemy(e, dmg) {
  e.hp -= dmg;
  if (e.hp > 0) {
    sfx(240, 0.04, 'square', 0.025);
    return;
  }
  const idx = enemies.indexOf(e);
  if (idx >= 0) enemies.splice(idx, 1);
  scene.remove(e.group);
  burst(new THREE.Vector3(e.pos.x, 1.2, e.pos.z), 0xd23b32, 8);
  S.score += 100 + S.wave * 10;
  killSfx();
  if (Math.random() < 0.32) spawnPickup(e.pos.x, e.pos.z);
}

/* ------------------------------------------------------------------ */
/* shooting                                                           */
/* ------------------------------------------------------------------ */

function aimDir() {
  const tilt = -(camPitch - 0.22) * 0.9;
  return new THREE.Vector3(Math.sin(camYaw), tilt, Math.cos(camYaw)).normalize();
}

function shoot() {
  const origin = new THREE.Vector3(playerPos.x, 1.35, playerPos.z);
  let dir = aimDir();

  const assist = findAssistTarget(origin, dir);
  if (assist) {
    dir = new THREE.Vector3(assist.pos.x - origin.x, 1.2 - origin.y, assist.pos.z - origin.z).normalize();
  }

  const muzzle = origin.clone().addScaledVector(dir, 0.9);
  spawnBullet(muzzle, dir, 55, 'player', 34);
  burst(muzzle, 0xffe066, 3, 0.25);
  shake = Math.min(shake + 0.12, 0.35);
  shotSfx();
}

function findAssistTarget(origin, camDir) {
  let best = null;
  let bestScore = 0.22;
  for (const e of enemies) {
    const to = new THREE.Vector3(e.pos.x - origin.x, 0, e.pos.z - origin.z);
    const d = to.length();
    if (d > 32 || d < 0.5) continue;
    to.normalize();
    const flat = new THREE.Vector3(camDir.x, 0, camDir.z).normalize();
    const ang = Math.acos(clamp(to.dot(flat), -1, 1));
    if (ang < bestScore) {
      bestScore = ang;
      best = e;
    }
  }
  return best;
}

function spawnBullet(origin, dir, speed, owner, dmg) {
  const m = new THREE.Mesh(bulletGeo, owner === 'player' ? bulletMatP : bulletMatE);
  m.position.copy(origin);
  m.lookAt(origin.clone().add(dir));
  scene.add(m);
  bullets.push({
    mesh: m,
    vel: dir.clone().multiplyScalar(speed),
    life: 2.4,
    owner,
    dmg,
  });
}

function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.life -= dt;
    const step = b.vel.length() * dt;
    const sub = Math.max(1, Math.ceil(step / 0.35));
    let dead = false;
    for (let s = 0; s < sub && !dead; s++) {
      b.mesh.position.addScaledVector(b.vel, dt / sub);
      const p = b.mesh.position;

      if (Math.abs(p.x) > ARENA + 1 || Math.abs(p.z) > ARENA + 1 || p.y < 0.02 || p.y > 14) {
        dead = true;
        break;
      }
      for (let k = 0; k < obstacles.length; k++) {
        const o = obstacles[k];
        if (Math.abs(p.x - o.x) < o.hw + 0.08 && Math.abs(p.z - o.z) < o.hd + 0.08 && p.y < o.h) {
          dead = true;
          burst(p, 0xffd166, 2, 0.3);
          break;
        }
      }
      if (dead) break;

      if (b.owner === 'player') {
        for (const e of enemies) {
          const dx = p.x - e.pos.x;
          const dz = p.z - e.pos.z;
          const dy = p.y - 1.2;
          if (dx * dx + dz * dz + dy * dy < 0.6 * 0.6) {
            damageEnemy(e, b.dmg);
            dead = true;
            hitMarker();
            break;
          }
        }
      } else {
        const dx = p.x - playerPos.x;
        const dz = p.z - playerPos.z;
        const dy = p.y - 1.1;
        if (dx * dx + dz * dz + dy * dy < 0.55 * 0.55) {
          damagePlayer(b.dmg);
          dead = true;
        }
      }
    }
    if (dead || b.life <= 0) {
      scene.remove(b.mesh);
      bullets.splice(i, 1);
    }
  }
}

function damagePlayer(dmg) {
  S.health -= dmg;
  hurt = Math.min(1, hurt + 0.75);
  shake = Math.min(shake + 0.3, 0.6);
  hurtSfx();
  if (S.health <= 0) {
    S.health = 0;
    updateHud();
    gameOver();
  }
}

let hitTimer = 0;
function hitMarker() {
  const c = $('crosshair');
  c.classList.add('hit');
  hitTimer = 0.1;
}

/* ------------------------------------------------------------------ */
/* pickups + fx                                                       */
/* ------------------------------------------------------------------ */

function spawnPickup(x, z) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.55),
    new THREE.MeshLambertMaterial({ color: 0x3ddc84 })
  );
  const crossA = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.12, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  const crossB = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.5, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  g.add(box, crossA, crossB);
  g.position.set(x, 0.7, z);
  scene.add(g);
  pickups.push({ mesh: g, life: 18 });
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.life -= dt;
    p.mesh.rotation.y += dt * 2.2;
    p.mesh.position.y = 0.7 + Math.sin(performance.now() * 0.003 + i) * 0.12;
    const d = Math.hypot(p.mesh.position.x - playerPos.x, p.mesh.position.z - playerPos.z);
    let gone = false;
    if (d < 1.3) {
      S.health = Math.min(S.maxHealth, S.health + 30);
      pickupSfx();
      burst(p.mesh.position, 0x3ddc84, 6, 0.4);
      gone = true;
    }
    if (p.life <= 0) gone = true;
    if (gone) {
      scene.remove(p.mesh);
      pickups.splice(i, 1);
    }
  }
}

function burst(pos, color, count, scale) {
  const s = scale || 0.6;
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color }));
    m.position.copy(pos);
    m.scale.setScalar(rnd(0.4, 1) * s);
    scene.add(m);
    fx.push({
      mesh: m,
      vel: new THREE.Vector3(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)),
      life: rnd(0.25, 0.5),
    });
  }
}

function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.life -= dt;
    f.vel.y -= 12 * dt;
    f.mesh.position.addScaledVector(f.vel, dt);
    f.mesh.scale.multiplyScalar(0.94);
    if (f.life <= 0) {
      scene.remove(f.mesh);
      fx.splice(i, 1);
    }
  }
}

/* ------------------------------------------------------------------ */
/* loop                                                               */
/* ------------------------------------------------------------------ */

function updatePlayer(dt) {
  let ix = 0;
  let iz = 0;
  if (keys['w'] || keys['arrowup']) iz += 1;
  if (keys['s'] || keys['arrowdown']) iz -= 1;
  if (keys['d'] || keys['arrowright']) ix += 1;
  if (keys['a'] || keys['arrowleft']) ix -= 1;
  ix += joy.x;
  iz += joy.y;

  const len = Math.hypot(ix, iz);
  if (len > 1) {
    ix /= len;
    iz /= len;
  }

  const fx0 = Math.sin(camYaw);
  const fz0 = Math.cos(camYaw);
  const rx = -fz0;
  const rz = fx0;
  const dx = (fx0 * iz + rx * ix) * PLAYER_SPEED * dt;
  const dz = (fz0 * iz + rz * ix) * PLAYER_SPEED * dt;
  moveEntity(playerPos, dx, dz, PLAYER_R);

  playerGroup.position.set(playerPos.x, 0, playerPos.z);
  playerGroup.rotation.y = camYaw;

  const moving = len > 0.06;
  if (moving) walkPhase += dt * 9;
  const sw = moving ? Math.sin(walkPhase) * 0.5 : 0;
  playerGroup.userData.legL.rotation.x = sw;
  playerGroup.userData.legR.rotation.x = -sw;

  fireCd -= dt;
  if (firing && fireCd <= 0) {
    fireCd = 0.16;
    shoot();
  }
}

function updateWaves(dt) {
  if (toSpawn > 0) {
    spawnCd -= dt;
    if (spawnCd <= 0) {
      spawnCd = 0.6;
      spawnEnemy();
      toSpawn--;
    }
  } else if (enemies.length === 0) {
    intermission -= dt;
    if (intermission <= 0) nextWave();
  }
}

function updateCamera(dt) {
  const cp = Math.cos(camPitch);
  const sp = Math.sin(camPitch);
  const fx0 = Math.sin(camYaw);
  const fz0 = Math.cos(camYaw);
  const rx0 = -Math.cos(camYaw);
  const rz0 = Math.sin(camYaw);
  const SHOULDER = 0.85;
  const pivotX = playerPos.x + rx0 * SHOULDER;
  const pivotZ = playerPos.z + rz0 * SHOULDER;
  const wantX = pivotX - fx0 * cp * CAM_DIST;
  const wantZ = pivotZ - fz0 * cp * CAM_DIST;
  const wantY = 1.6 + sp * CAM_DIST;

  // pull the camera in when cover is in the way, so the view never sits inside a crate
  let cx = wantX;
  let cy = wantY;
  let cz = wantZ;
  const hx = playerPos.x;
  const hy = 1.75;
  const hz = playerPos.z;
  const STEPS = 10;
  for (let i = 1; i <= STEPS; i++) {
    const t = i / STEPS;
    const sx = hx + (wantX - hx) * t;
    const sy = hy + (wantY - hy) * t;
    const sz = hz + (wantZ - hz) * t;
    if (pointBlocked(sx, sy, sz, 0.4)) {
      const tt = Math.max(0.12, (i - 1) / STEPS);
      cx = hx + (wantX - hx) * tt;
      cy = hy + (wantY - hy) * tt;
      cz = hz + (wantZ - hz) * tt;
      break;
    }
  }

  if (shake > 0.001) {
    cx += rnd(-1, 1) * shake * 0.4;
    cy += rnd(-1, 1) * shake * 0.4;
    cz += rnd(-1, 1) * shake * 0.4;
    shake = Math.max(0, shake - dt * 2.4);
  }
  camera.position.set(cx, Math.max(0.7, cy), cz);
  camera.lookAt(pivotX, 1.5, pivotZ);
}

function pointBlocked(x, y, z, r) {
  if (y < 0.35) return true;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (Math.abs(x - o.x) < o.hw + r && Math.abs(z - o.z) < o.hd + r && y < o.h + r) return true;
  }
  return false;
}

function updateHud() {
  const hp = Math.max(0, Math.round(S.health));
  $('healthFill').style.width = hp + '%';
  $('healthFill').style.background =
    hp > 55 ? 'linear-gradient(90deg,#3ddc84,#8be36a)' : hp > 25 ? 'linear-gradient(90deg,#ffc21a,#ff9f1a)' : 'linear-gradient(90deg,#e8443a,#ff6b5e)';
  $('healthNum').textContent = hp;
  $('scoreNum').textContent = S.score;
  $('waveNum').textContent = S.wave;
  $('hurt').style.opacity = hurt > 0.02 ? String(hurt) : '0';

  if (camera) {
    const p = new THREE.Vector3(playerPos.x, 1.35, playerPos.z).addScaledVector(aimDir(), 25);
    p.project(camera);
    const sx = (p.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-p.y * 0.5 + 0.5) * window.innerHeight;
    const ch = $('crosshair');
    ch.style.left = sx + 'px';
    ch.style.top = sy + 'px';
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (S.phase === 'play') {
    updatePlayer(dt);
    updateEnemies(dt);
    updateBullets(dt);
    updatePickups(dt);
    updateWaves(dt);
    updateFx(dt);
    hurt = Math.max(0, hurt - dt * 1.6);
    if (hitTimer > 0) {
      hitTimer -= dt;
      if (hitTimer <= 0) $('crosshair').classList.remove('hit');
    }
    updateHud();
  }
  updateCamera(dt);
  renderer.render(scene, camera);
}

/* ------------------------------------------------------------------ */
/* input                                                              */
/* ------------------------------------------------------------------ */

function setupInput() {
  const canvas = renderer.domElement;

  canvas.addEventListener('pointerdown', (e) => {
    initAudio();
    if (S.phase !== 'play') return;
    if (look.id !== null) return;
    look.on = true;
    look.id = e.pointerId;
    look.x = e.clientX;
    look.y = e.clientY;
    if (e.pointerType === 'mouse') firing = true;
    try { if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!look.on || e.pointerId !== look.id) return;
    const dx = e.clientX - look.x;
    const dy = e.clientY - look.y;
    look.x = e.clientX;
    look.y = e.clientY;
    camYaw -= dx * 0.005;
    camPitch = clamp(camPitch + dy * 0.004, -0.1, 0.8);
  });

  const endLook = (e) => {
    if (e.pointerId !== look.id) return;
    look.on = false;
    look.id = null;
    if (e.pointerType === 'mouse') firing = false;
  };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const joyEl = $('joy');
  const knob = $('knob');
  const moveJoy = (e) => {
    const r = joyEl.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const max = r.width / 2 - 14;
    const l = Math.hypot(dx, dy);
    if (l > max) {
      dx = (dx / l) * max;
      dy = (dy / l) * max;
    }
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    joy.x = dx / max;
    joy.y = -dy / max;
  };
  joyEl.addEventListener('pointerdown', (e) => {
    initAudio();
    if (S.phase !== 'play') return;
    joy.on = true;
    joy.id = e.pointerId;
    try { if (joyEl.setPointerCapture) joyEl.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
    moveJoy(e);
    e.preventDefault();
  });
  joyEl.addEventListener('pointermove', (e) => {
    if (joy.on && e.pointerId === joy.id) moveJoy(e);
  });
  const endJoy = (e) => {
    if (e.pointerId !== joy.id) return;
    joy.on = false;
    joy.id = null;
    joy.x = 0;
    joy.y = 0;
    knob.style.transform = 'translate(0px,0px)';
  };
  joyEl.addEventListener('pointerup', endJoy);
  joyEl.addEventListener('pointercancel', endJoy);

  const fireBtn = $('fireBtn');
  fireBtn.addEventListener('pointerdown', (e) => {
    initAudio();
    if (S.phase !== 'play') return;
    firing = true;
    e.preventDefault();
  });
  const endFire = () => { firing = false; };
  fireBtn.addEventListener('pointerup', endFire);
  fireBtn.addEventListener('pointercancel', endFire);
  fireBtn.addEventListener('pointerleave', endFire);

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (k === ' ') {
      if (S.phase === 'play') firing = true;
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    keys[k] = false;
    if (k === ' ') firing = false;
  });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    firing = false;
  });

  $('startBtn').addEventListener('click', () => {
    initAudio();
    startMusic('calm');
    startGame(selectedMap);
  });
  const mapBtns = document.querySelectorAll('.mapBtn');
  for (let i = 0; i < mapBtns.length; i++) {
    mapBtns[i].addEventListener('click', (e) => {
      initAudio();
      const idx = Number(e.currentTarget.getAttribute('data-map')) || 0;
      startGame(idx);
    });
  }
  const mb = $('muteBtn');
  if (mb) mb.addEventListener('click', (e) => { initAudio(); toggleMute(); e.preventDefault(); });
  $('restartBtn').addEventListener('click', () => {
    initAudio();
    startGame();
  });
}

/* ------------------------------------------------------------------ */
/* audio                                                              */
/* ------------------------------------------------------------------ */

let noiseBuf = null;
let muted = false;
let musicMode = 'calm';
let musicTimer = null;
let musicStep = 0;

function initAudio() {
  if (audio) {
    if (audio.state === 'suspended') audio.resume();
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio = new Ctx();
    const len = Math.floor(audio.sampleRate * 0.6);
    noiseBuf = audio.createBuffer(1, len, audio.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  } catch (err) {
    audio = null;
  }
}

function tone(freq, dur, type, vol, endFreq, delay) {
  if (!audio || muted) return;
  try {
    const t0 = audio.currentTime + (delay || 0);
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(Math.max(0.0001, vol || 0.03), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(audio.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  } catch (err) { /* ignore */ }
}

function noise(dur, f0, f1, vol, delay) {
  if (!audio || !noiseBuf || muted) return;
  try {
    const t0 = audio.currentTime + (delay || 0);
    const src = audio.createBufferSource();
    src.buffer = noiseBuf;
    const f = audio.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, f1), t0 + dur);
    const g = audio.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(audio.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  } catch (err) { /* ignore */ }
}

function sfx(freq, dur, type, vol) {
  tone(freq, dur, type, vol);
}

function shotSfx() {
  noise(0.16, 2800, 260, 0.22);
  tone(160, 0.13, 'sine', 0.18, 45);
}

function enemyShotSfx() {
  noise(0.14, 1500, 200, 0.1);
  tone(110, 0.12, 'sine', 0.07, 40);
}

function hurtSfx() {
  tone(95, 0.2, 'sine', 0.12, 45);
  noise(0.1, 800, 200, 0.06);
}

function killSfx() {
  tone(520, 0.09, 'triangle', 0.05);
  tone(780, 0.1, 'triangle', 0.04, 0, 0.07);
}

function pickupSfx() {
  tone(660, 0.1, 'sine', 0.05);
  tone(990, 0.12, 'sine', 0.04, 0, 0.08);
}

function waveSfx() {
  tone(300, 0.22, 'sawtooth', 0.05);
  tone(220, 0.3, 'sawtooth', 0.04, 0, 0.16);
}

function startMusic(mode) {
  musicMode = mode;
  if (!audio || muted) return;
  if (musicTimer) return;
  musicStep = 0;
  musicLoop();
}

function stopMusic() {
  if (musicTimer) {
    clearTimeout(musicTimer);
    musicTimer = null;
  }
}

function musicLoop() {
  if (!audio || muted) {
    musicTimer = null;
    return;
  }
  const step = musicStep++;
  if (musicMode === 'calm') {
    const scale = [220, 261.63, 293.66, 329.63, 392];
    if (step % 2 === 0) {
      const n = scale[((step / 2) | 0) % scale.length];
      tone(n, 1.7, 'sine', 0.03);
      tone(n * 1.5, 1.7, 'sine', 0.014);
    }
    if (step % 8 === 0) tone(110, 3.2, 'sine', 0.026);
    musicTimer = setTimeout(musicLoop, 900);
  } else {
    const riff = [110, 110, 146.83, 110, 164.81, 146.83, 110, 98];
    if (step % 2 === 0) tone(58, 0.16, 'square', 0.05, 40);
    else noise(0.05, 6000, 4200, 0.02);
    tone(riff[step % riff.length], 0.14, 'sawtooth', 0.03);
    if (step % 8 === 4) noise(0.12, 1800, 400, 0.05);
    musicTimer = setTimeout(musicLoop, 215);
  }
}

function toggleMute() {
  muted = !muted;
  const b = $('muteBtn');
  if (b) b.textContent = muted ? '🔇' : '🔊';
  if (muted) stopMusic();
  else startMusic(S.phase === 'play' ? 'hype' : 'calm');
}


init();
