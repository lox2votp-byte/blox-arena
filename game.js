/* ساحة بلوكس — لعبة قتال ثلاثية الأبعاد */
/* global THREE */

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);

const ARENA = 34;          // half extent of the playfield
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

  scene.add(new THREE.HemisphereLight(0xffffff, 0x5d7f4a, 0.62));
  const sun = new THREE.DirectionalLight(0xffffff, 0.92);
  sun.position.set(24, 38, 16);
  scene.add(sun);

  buildWorld();

  playerGroup = makeCharacter({ body: 0x2f7cf6, head: 0xf5cd30, arms: 0x2b6cd4, legs: 0x1f3f86 });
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

function buildWorld() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA * 2 + 12, ARENA * 2 + 12),
    new THREE.MeshLambertMaterial({ color: 0x5da845 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const grid = new THREE.GridHelper(ARENA * 2, 34, 0x4c8f3a, 0x549a41);
  grid.position.y = 0.02;
  scene.add(grid);

  // boundary walls
  const W = ARENA + 1;
  block(0, -W, W * 2 + 4, 2.2, 2, 0x9aa0aa);
  block(0, W, W * 2 + 4, 2.2, 2, 0x9aa0aa);
  block(-W, 0, 2, 2.2, W * 2 + 4, 0x9aa0aa);
  block(W, 0, 2, 2.2, W * 2 + 4, 0x9aa0aa);

  // cover: crates and walls
  const layout = [
    [0, 0, 3, 2.0, 3, 0xb98a55],
    [-7, -7, 4, 2.4, 4, 0xc79a63],
    [7, -7, 4, 2.4, 4, 0xc79a63],
    [-7, 7, 4, 2.4, 4, 0xc79a63],
    [7, 7, 4, 2.4, 4, 0xc79a63],
    [-18, -4, 2, 3, 12, 0x8d94a3],
    [18, 4, 2, 3, 12, 0x8d94a3],
    [-4, -18, 12, 3, 2, 0x8d94a3],
    [4, 18, 12, 3, 2, 0x8d94a3],
    [-24, -24, 5, 2.4, 5, 0xb98a55],
    [24, -24, 5, 2.4, 5, 0xb98a55],
    [-24, 24, 5, 2.4, 5, 0xb98a55],
    [24, 24, 5, 2.4, 5, 0xb98a55],
    [-14, 14, 3, 1.6, 3, 0xd0a06b],
    [14, -14, 3, 1.6, 3, 0xd0a06b],
    [14, 14, 3, 1.6, 3, 0xd0a06b],
    [-14, -14, 3, 1.6, 3, 0xd0a06b],
    [-25, 0, 3, 1.6, 3, 0xd0a06b],
    [25, 0, 3, 1.6, 3, 0xd0a06b],
    [0, -25, 3, 1.6, 3, 0xd0a06b],
    [0, 25, 3, 1.6, 3, 0xd0a06b],
  ];
  for (const [x, z, w, h, d, c] of layout) block(x, z, w, h, d, c);
}

function block(x, z, w, h, d, color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, h / 2, z);
  scene.add(m);
  obstacles.push({ x, z, hw: w / 2, hd: d / 2, h });
  return m;
}

function makeCharacter(c) {
  const g = new THREE.Group();
  const mat = (col) => new THREE.MeshLambertMaterial({ color: col });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 0.5), mat(c.body));
  torso.position.y = 1.3;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), mat(c.head));
  head.position.y = 2.1;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.26), mat(c.arms));
  armL.position.set(-0.57, 1.3, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.26), mat(c.arms));
  armR.position.set(0.57, 1.3, 0);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.32), mat(c.legs));
  legL.position.set(-0.23, 0.4, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.32), mat(c.legs));
  legR.position.set(0.23, 0.4, 0);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(torso, head, armL, armR, legL, legR, shadow);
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

function startGame() {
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

  const g = makeCharacter({ body: 0xd23b32, head: 0xf0c04a, arms: 0xb32b24, legs: 0x6f1a16 });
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
  sfx(180, 0.05, 'square', 0.02);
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
  sfx(520, 0.1, 'triangle', 0.03);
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
  sfx(340, 0.05, 'square', 0.03);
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
  sfx(110, 0.12, 'sine', 0.05);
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
      sfx(700, 0.12, 'sine', 0.04);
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
    startGame();
  });
  $('restartBtn').addEventListener('click', () => {
    initAudio();
    startGame();
  });
}

/* ------------------------------------------------------------------ */
/* audio                                                              */
/* ------------------------------------------------------------------ */

function initAudio() {
  if (audio) {
    if (audio.state === 'suspended') audio.resume();
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audio = new Ctx();
  } catch (err) {
    audio = null;
  }
}

function sfx(freq, dur, type, vol) {
  if (!audio) return;
  try {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type || 'square';
    o.frequency.value = freq;
    const t = audio.currentTime;
    g.gain.setValueAtTime(vol || 0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(audio.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch (err) { /* ignore */ }
}

init();
