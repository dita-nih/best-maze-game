// LUMEN LABYRINTH — a maze of light and wardens.
// Original browser game: seeded procedural labyrinths, a lantern that reveals
// the maze as you walk, a golden key and locked exit portal, hunting wardens,
// stars, power-ups, a filling map, and a timed, counted run on every level.
// Plain canvas + WebAudio, no libraries, no network. Runs offline from file.

'use strict';

/* ============================== seeded random ============================== */
// mulberry32: tiny deterministic PRNG. Every labyrinth is built from a fixed
// per-level seed, so a level is identical on every machine and every visit.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

/* ============================== level table ============================== */
// Ten labyrinths. Size, wardens, stars and par time all climb. Each level has
// its own palette so a screenshot of level 7 never looks like level 1.
const LEVELS = [
  { name: 'Ember Deep',    w: 15, h: 11, wardens: 1, stars: 5, braid: 2,  seed: 1101,
    pal: { wall: '#4a2c3d', wallTop: '#7a4660', floor: '#241627', floor2: '#2e1c33', glow: '#ffb347' } },
  { name: 'Verdant Halls', w: 17, h: 13, wardens: 1, stars: 6, braid: 3,  seed: 2202,
    pal: { wall: '#1e4034', wallTop: '#35705a', floor: '#10231c', floor2: '#163026', glow: '#7dffb0' } },
  { name: 'Frost Vault',   w: 19, h: 13, wardens: 2, stars: 6, braid: 3,  seed: 3303,
    pal: { wall: '#27435f', wallTop: '#48779e', floor: '#122031', floor2: '#182b40', glow: '#9fe8ff' } },
  { name: 'Violet Maze',   w: 21, h: 15, wardens: 2, stars: 7, braid: 4,  seed: 4404,
    pal: { wall: '#3d2760', wallTop: '#65479e', floor: '#1d1333', floor2: '#261a42', glow: '#d9a5ff' } },
  { name: 'Gilded Warren', w: 23, h: 15, wardens: 2, stars: 7, braid: 5,  seed: 5505,
    pal: { wall: '#6b5224', wallTop: '#b08d42', floor: '#332712', floor2: '#40321a', glow: '#ffd34d' } },
  { name: 'Crimson Run',   w: 25, h: 17, wardens: 3, stars: 8, braid: 5,  seed: 6606,
    pal: { wall: '#57222b', wallTop: '#8c3a47', floor: '#2a1218', floor2: '#361922', glow: '#ff8a7a' } },
  { name: 'Abyssal Deep',  w: 27, h: 19, wardens: 3, stars: 8, braid: 6,  seed: 7707,
    pal: { wall: '#17384f', wallTop: '#2c5f80', floor: '#0b1e2e', floor2: '#10283c', glow: '#5fe3ff' } },
  { name: 'Thorn Garden',  w: 29, h: 19, wardens: 3, stars: 9, braid: 7,  seed: 8808,
    pal: { wall: '#2c4420', wallTop: '#4c7238', floor: '#17250f', floor2: '#1f3316', glow: '#c6ff7a' } },
  { name: 'Obsidian Coil', w: 31, h: 21, wardens: 4, stars: 9, braid: 8,  seed: 9909,
    pal: { wall: '#2b2b38', wallTop: '#4c4c63', floor: '#14141e', floor2: '#1c1c2a', glow: '#b8c4ff' } },
  { name: 'Heart of Light',w: 35, h: 23, wardens: 4, stars: 10, braid: 10, seed: 10101,
    pal: { wall: '#4d3560', wallTop: '#7d5aa0', floor: '#241633', floor2: '#2f1f42', glow: '#ffe9a3' } },
];

/* ============================== maze building ============================== */
// Recursive-backtracker on a cell grid (odd dimensions). Returns a tile grid:
// 1 = wall, 0 = floor. A few walls are then "braided" away to open loops so
// wardens can be dodged instead of trapping the player in a dead end.
function buildMaze(w, h, seed, braid) {
  const rng = mulberry32(seed);
  const grid = [];
  for (let y = 0; y < h; y++) { grid.push(new Array(w).fill(1)); }
  const stack = [[1, 1]];
  grid[1][1] = 0;
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = [];
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && grid[ny][nx] === 1) opts.push([nx, ny]);
    }
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny] = opts[Math.floor(rng() * opts.length)];
    grid[(cy + ny) / 2][(cx + nx) / 2] = 0;
    grid[ny][nx] = 0;
    stack.push([nx, ny]);
  }
  // Braid: knock out some interior walls that join two floors.
  let opened = 0, guard = 0;
  while (opened < braid && guard++ < 400) {
    const x = 1 + Math.floor(rng() * (w - 2));
    const y = 1 + Math.floor(rng() * (h - 2));
    if (grid[y][x] !== 1) continue;
    const horiz = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
    const vert = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
    if (horiz !== vert) { grid[y][x] = 0; opened++; }
  }
  return grid;
}

// Breadth-first distances over floor tiles from (sx,sy). Used for placing the
// exit, key, stars and wardens far apart, for warden hunting, and for
// click-to-walk pathfinding.
function bfsDist(grid, w, h, sx, sy) {
  const dist = new Int32Array(w * h).fill(-1);
  const q = [sy * w + sx];
  dist[sy * w + sx] = 0;
  for (let head = 0; head < q.length; head++) {
    const cur = q[head], cx = cur % w, cy = (cur / w) | 0;
    const d = dist[cur] + 1;
    const nb = [cx + 1, cy, cx - 1, cy, cx, cy + 1, cx, cy - 1];
    for (let i = 0; i < 8; i += 2) {
      const nx = nb[i], ny = nb[i + 1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (grid[ny][nx] === 1 || dist[ny * w + nx] !== -1) continue;
      dist[ny * w + nx] = d;
      q.push(ny * w + nx);
    }
  }
  return dist;
}
function bfsPath(grid, w, h, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Int32Array(w * h).fill(-2);
  const q = [sy * w + sx];
  prev[sy * w + sx] = -1;
  for (let head = 0; head < q.length; head++) {
    const cur = q[head], cx = cur % w, cy = (cur / w) | 0;
    if (cx === tx && cy === ty) break;
    const nb = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
    for (const [nx, ny] of nb) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (grid[ny][nx] === 1 || prev[ny * w + nx] !== -2) continue;
      prev[ny * w + nx] = cur;
      q.push(ny * w + nx);
    }
  }
  if (prev[ty * w + tx] === -2) return null;
  const path = [];
  let cur = ty * w + tx;
  while (cur !== -1 && cur !== sy * w + sx) { path.push([cur % w, (cur / w) | 0]); cur = prev[cur]; }
  path.reverse();
  return path;
}

/* ============================== game state ============================== */
const TILE = 40;               // pixels per maze tile in world space
const VIEW_W = 960, VIEW_H = 640;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const mini = document.getElementById('minimap');
const mctx = mini.getContext('2d');
const fog = document.createElement('canvas');
fog.width = VIEW_W; fog.height = VIEW_H;
const fctx = fog.getContext('2d');

const G = {
  mode: 'title',          // title | play | pause | win | lose
  levelIdx: 0,
  grid: null, w: 0, h: 0, pal: null,
  start: [1, 1], exit: [0, 0], keyPos: [0, 0],
  solution: [],           // BFS path start -> exit (for par time + shots)
  stars: [], powers: [], wardens: [],
  explored: null,         // Uint8Array: tiles the lantern has revealed
  px: 0, py: 0,           // player position in world pixels (centre)
  vx: 0, vy: 0, face: 1, walkPhase: 0,
  cellX: 1, cellY: 1, steps: 0,
  hasKey: false, lives: 3, score: 0,
  starsGot: 0, timeLeft: 0, timeTotal: 0, elapsed: 0,
  lightR: 190, speedMul: 1, shield: false, invuln: 0,
  clickPath: null, particles: [],
  camX: 0, camY: 0, shake: 0, flash: 0, flashColor: '#ffd34d',
  unlocked: 1, ratings: {}, muted: false, shotMode: 0, frozen: false,
};
try {
  const saved = JSON.parse(localStorage.getItem('lumen-labyrinth') || '{}');
  if (saved.unlocked) G.unlocked = Math.min(LEVELS.length, saved.unlocked);
  if (saved.ratings) G.ratings = saved.ratings;
  if (saved.score) G.score = saved.score;
} catch (e) { /* fresh start */ }
function saveProgress() {
  try {
    localStorage.setItem('lumen-labyrinth', JSON.stringify(
      { unlocked: G.unlocked, ratings: G.ratings, score: G.score }));
  } catch (e) { /* storage unavailable: play on without saving */ }
}

/* ============================== audio ============================== */
// Procedural WebAudio: soft blips and chimes, created on first interaction.
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slideTo) {
  if (G.muted || !audio()) return;
  const t = AC.currentTime;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol || 0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(AC.destination);
  o.start(t); o.stop(t + dur);
}
const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.02); },
  star() { tone(880, 0.12, 'sine', 0.09); setTimeout(() => tone(1318, 0.16, 'sine', 0.07), 60); },
  key() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.09), i * 70)); },
  power() { tone(392, 0.2, 'sine', 0.09, 784); },
  hurt() { tone(220, 0.25, 'sawtooth', 0.09, 90); },
  locked() { tone(160, 0.12, 'square', 0.05); setTimeout(() => tone(140, 0.14, 'square', 0.05), 110); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.1), i * 95)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.26, 'triangle', 0.09), i * 130)); },
  tick() { tone(1100, 0.04, 'sine', 0.03); },
};

/* ============================== level setup ============================== */
function farCells(dist, w, h, minD) {
  const out = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (dist[y * w + x] >= minD) out.push([x, y, dist[y * w + x]]);
  }
  return out;
}
function loadLevel(idx, keepLives) {
  const L = LEVELS[idx];
  G.levelIdx = idx;
  G.w = L.w; G.h = L.h; G.pal = L.pal;
  G.grid = buildMaze(L.w, L.h, L.seed, L.braid);
  const rng = mulberry32(L.seed * 7 + 13);
  G.start = [1, 1];
  const dist = bfsDist(G.grid, L.w, L.h, 1, 1);
  // Exit: the farthest reachable tile. Key: far, but off the direct line.
  let far = [1, 1], farD = -1;
  for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
    if (dist[y * L.w + x] > farD) { farD = dist[y * L.w + x]; far = [x, y]; }
  }
  G.exit = far;
  G.solution = bfsPath(G.grid, L.w, L.h, 1, 1, far[0], far[1]) || [];
  const used = new Set(['1,1', far[0] + ',' + far[1]]);
  const claim = (cells) => {
    const free = cells.filter(c => !used.has(c[0] + ',' + c[1]));
    if (!free.length) return null;
    const c = free[Math.floor(rng() * free.length)];
    used.add(c[0] + ',' + c[1]);
    return [c[0], c[1]];
  };
  // Key sits at 55-80% of the exit distance, away from the solution path.
  const onSol = new Set(G.solution.map(p => p[0] + ',' + p[1]));
  const keyCells = farCells(dist, L.w, L.h, Math.floor(farD * 0.5))
    .filter(c => c[2] <= farD * 0.85 && !onSol.has(c[0] + ',' + c[1]));
  G.keyPos = claim(keyCells.length ? keyCells : farCells(dist, L.w, L.h, Math.floor(farD * 0.4))) || [1, L.h - 2];
  // Stars: prefer dead ends (exactly one floor neighbour), then far cells.
  const deadEnds = [];
  for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) {
    if (G.grid[y][x] !== 0 || dist[y * L.w + x] < 6) continue;
    let n = 0;
    if (G.grid[y][x + 1] === 0) n++; if (G.grid[y][x - 1] === 0) n++;
    if (G.grid[y + 1][x] === 0) n++; if (G.grid[y - 1][x] === 0) n++;
    if (n === 1) deadEnds.push([x, y, dist[y * L.w + x]]);
  }
  shuffle(rng, deadEnds);
  G.stars = [];
  for (const c of deadEnds) {
    if (G.stars.length >= L.stars) break;
    const p = claim([c]); if (p) G.stars.push({ x: p[0], y: p[1], got: false, ph: rng() * 6.28 });
  }
  while (G.stars.length < L.stars) {
    const p = claim(farCells(dist, L.w, L.h, 8));
    if (!p) break;
    G.stars.push({ x: p[0], y: p[1], got: false, ph: rng() * 6.28 });
  }
  // Power-ups: lantern, boots, shield, hourglass — two to three per level.
  const kinds = shuffle(rng, ['lantern', 'boots', 'shield', 'hourglass']);
  G.powers = [];
  for (let i = 0; i < Math.min(3, 1 + (idx > 1 ? 2 : 1)); i++) {
    const p = claim(farCells(dist, L.w, L.h, 7));
    if (p) G.powers.push({ x: p[0], y: p[1], kind: kinds[i], got: false, ph: rng() * 6.28 });
  }
  // Wardens start far from the player, each with patrol waypoints.
  G.wardens = [];
  for (let i = 0; i < L.wardens; i++) {
    const p = claim(farCells(dist, L.w, L.h, Math.floor(farD * 0.55))) || [L.w - 2, 1];
    const wp = [];
    const wpCells = farCells(dist, L.w, L.h, 6);
    for (let k = 0; k < 3; k++) {
      const q = wpCells.length ? wpCells[Math.floor(rng() * wpCells.length)] : p;
      wp.push([q[0], q[1]]);
    }
    G.wardens.push({
      x: p[0] * TILE + TILE / 2, y: p[1] * TILE + TILE / 2,
      path: [], wp, wpi: 0, repath: rng() * 0.5, ph: rng() * 6.28, alert: 0,
      stun: 0, _near: false,
    });
  }
  // Par time: solution length at a brisk walk, plus slack for the key detour.
  G.timeTotal = Math.round((G.solution.length * 0.55 + 45 + idx * 4));
  G.timeLeft = G.timeTotal;
  G.elapsed = 0; G.steps = 0; G.starsGot = 0;
  G.hasKey = false; G.lightR = 190; G.speedMul = 1; G.shield = false; G.invuln = 0;
  if (!keepLives) G.lives = 3;
  G.explored = new Uint8Array(L.w * L.h);
  G.px = G.start[0] * TILE + TILE / 2;
  G.py = G.start[1] * TILE + TILE / 2;
  G.cellX = G.start[0]; G.cellY = G.start[1];
  G.clickPath = null; G.particles = []; G.shake = 0;
  revealAround();
  updateHUD(); buildLevelButtons();
}

/* ============================== movement & collision ============================== */
const keys = {};
let touchDir = null;
function isWall(cx, cy) {
  if (cx < 0 || cy < 0 || cx >= G.w || cy >= G.h) return true;
  return G.grid[cy][cx] === 1;
}
// Circle-vs-grid collision: test the four corners of the player's box.
function collides(x, y, r) {
  const pts = [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]];
  for (const [px, py] of pts) {
    if (isWall(Math.floor(px / TILE), Math.floor(py / TILE))) return true;
  }
  return false;
}
function revealAround() {
  const rTiles = Math.ceil(G.lightR / TILE) + 1;
  const cx = Math.floor(G.px / TILE), cy = Math.floor(G.py / TILE);
  for (let y = cy - rTiles; y <= cy + rTiles; y++) {
    for (let x = cx - rTiles; x <= cx + rTiles; x++) {
      if (x < 0 || y < 0 || x >= G.w || y >= G.h) continue;
      const dx = (x + 0.5) * TILE - G.px, dy = (y + 0.5) * TILE - G.py;
      if (dx * dx + dy * dy <= (G.lightR + TILE * 0.6) * (G.lightR + TILE * 0.6)) {
        G.explored[y * G.w + x] = 1;
      }
    }
  }
}
function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (0.3 + Math.random() * 0.7) * (speed || 90);
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
      life: 0.5 + Math.random() * 0.5, t: 0, color, r: 2 + Math.random() * 2.5 });
  }
}
function hurtPlayer(why) {
  if (G.invuln > 0 || G.mode !== 'play') return;
  if (G.shield) {
    G.shield = false; G.invuln = 2; G.flash = 0.25; G.flashColor = '#5fe3ff';
    burst(G.px, G.py, '#5fe3ff', 18, 120); sfx.power();
    setObjective('Your <span class="cyan">shield</span> shattered — the warden recoils. Keep moving!');
    return;
  }
  G.lives--; G.shake = 10; G.flash = 0.35; G.flashColor = '#ff6b8a';
  burst(G.px, G.py, '#ff6b8a', 22, 140); sfx.hurt();
  updateHUD();
  if (G.lives <= 0) { endRun(false, why); return; }
  // Back to the entrance, key and stars kept, brief safety. The wardens
  // lose the scent too: their hunt paths clear and they drift back to
  // patrol, so one mistake never becomes a death spiral.
  G.px = G.start[0] * TILE + TILE / 2;
  G.py = G.start[1] * TILE + TILE / 2;
  G.clickPath = null; G.invuln = 2.5;
  for (const wd of G.wardens) { wd.path = []; wd.alert = 0; wd.repath = 1.2; }
  setObjective('A warden snuffed your light! You wake at the entrance — ' +
    G.lives + (G.lives === 1 ? ' life' : ' lives') + ' left.');
}

function update(dt) {
  if (G.mode !== 'play' || G.frozen) return;
  G.elapsed += dt;
  G.timeLeft -= dt;
  // Final ten seconds: a tick each second and a soft red pulse at the edges.
  if (G.timeLeft <= 10 && G.timeLeft > 0 && Math.floor(G.timeLeft) !== Math.floor(G.timeLeft + dt)) sfx.tick();
  if (G.timeLeft <= 10 && G.timeLeft > 0) G.flash = Math.max(G.flash, 0.06 + 0.05 * Math.sin(G.elapsed * 6));
  if (G.flash > 0 && G.timeLeft <= 10) G.flashColor = '#ff6b8a';
  if (G.timeLeft <= 0) { G.timeLeft = 0; updateHUD(); endRun(false, 'time'); return; }
  if (G.invuln > 0) G.invuln -= dt;

  // --- player movement (keyboard / touch / click-path) ---
  let mx = 0, my = 0;
  if (keys.left) mx -= 1; if (keys.right) mx += 1;
  if (keys.up) my -= 1; if (keys.down) my += 1;
  if (touchDir === 'left') mx -= 1; if (touchDir === 'right') mx += 1;
  if (touchDir === 'up') my -= 1; if (touchDir === 'down') my += 1;
  if ((mx || my) && G.clickPath) G.clickPath = null;
  if (!mx && !my && G.clickPath && G.clickPath.length) {
    const [tx, ty] = G.clickPath[0];
    const gx = tx * TILE + TILE / 2, gy = ty * TILE + TILE / 2;
    const dx = gx - G.px, dy = gy - G.py;
    if (Math.abs(dx) < 3 && Math.abs(dy) < 3) G.clickPath.shift();
    else {
      // Steer straight at the tile centre (not axis-by-axis): the keeper
      // centres himself in each corridor, so corners never wedge him
      // against a wall the way dominant-axis movement can.
      const d = Math.hypot(dx, dy) || 1;
      mx = dx / d; my = dy / d;
    }
  }
  const speed = 175 * G.speedMul;
  const len = Math.hypot(mx, my) || 1;
  const nx = G.px + (mx / len) * speed * dt;
  const ny = G.py + (my / len) * speed * dt;
  const R = 13;
  if (!collides(nx, G.py, R)) G.px = nx;
  if (!collides(G.px, ny, R)) G.py = ny;
  if (mx) G.face = Math.sign(mx);
  if (mx || my) {
    G.walkPhase += dt * 11;
    if (Math.random() < dt * 6) burst(G.px, G.py + 12, 'rgba(200,205,255,0.5)', 1, 18);
  }
  const cx = Math.floor(G.px / TILE), cy = Math.floor(G.py / TILE);
  if (cx !== G.cellX || cy !== G.cellY) {
    G.cellX = cx; G.cellY = cy; G.steps++; sfx.step(); updateHUD();
  }
  revealAround();

  // --- pickups ---
  for (const s of G.stars) {
    if (!s.got && s.x === cx && s.y === cy) {
      s.got = true; G.starsGot++; G.score += 50;
      burst(s.x * TILE + 20, s.y * TILE + 20, '#ffd34d', 16, 110); sfx.star(); updateHUD();
    }
  }
  if (!G.hasKey && G.keyPos[0] === cx && G.keyPos[1] === cy) {
    G.hasKey = true; G.score += 100;
    burst(G.px, G.py, '#ffd34d', 24, 130); sfx.key();
    setObjective('<span class="gold">Key found!</span> Now reach the <span class="cyan">exit portal</span> — follow the cyan arrow.');
    updateHUD();
  }
  for (const p of G.powers) {
    if (p.got || p.x !== cx || p.y !== cy) continue;
    p.got = true; G.score += 30; sfx.power();
    if (p.kind === 'lantern') { G.lightR = Math.min(300, G.lightR + 55); setObjective('🔆 <span class="cyan">Brighter lantern!</span> Your light reaches further.'); }
    if (p.kind === 'boots') { G.speedMul = Math.min(1.6, G.speedMul + 0.25); setObjective('👢 <span class="cyan">Swift boots!</span> You move faster.'); }
    if (p.kind === 'shield') { G.shield = true; setObjective('🛡 <span class="cyan">Shield raised!</span> It will block one warden strike.'); }
    if (p.kind === 'hourglass') { G.timeLeft += 15; setObjective('⏳ <span class="cyan">+15 seconds!</span> The dark retreats a little.'); }
    burst(G.px, G.py, '#5fe3ff', 16, 110); updateHUD();
  }
  // --- exit ---
  if (G.exit[0] === cx && G.exit[1] === cy) {
    if (G.hasKey) { endRun(true); return; }
    if (!G._lockNudge || G.elapsed - G._lockNudge > 2) {
      G._lockNudge = G.elapsed; sfx.locked();
      setObjective('The portal is <span class="gold">locked</span>. Find the <span class="gold">golden key</span> first — follow the gold arrow.');
    }
  }

  // --- wardens: patrol waypoints; hunt only when truly close, measured
  // along corridors (BFS distance), never through walls by crow-flight.
  // A keeper who breaks line of pursuit and puts six turns between
  // himself and a warden is safe again — dodging works.
  const pcx = cx, pcy = cy;
  let huntDist = null;
  for (const wd of G.wardens) {
    wd.repath -= dt;
    const wcx = Math.floor(wd.x / TILE), wcy = Math.floor(wd.y / TILE);
    if (wd.repath <= 0) {
      if (!huntDist) huntDist = bfsDist(G.grid, G.w, G.h, pcx, pcy);
      const dHere = huntDist[wcy * G.w + wcx];
      const wasNear = !!wd._near;
      wd._near = dHere >= 0 && dHere <= 6;
      // Telegraph: a warden that just caught your scent rears up for a
      // beat before lunging — a fair, readable warning to run.
      if (wd._near && !wasNear) wd.stun = 0.45;
    }
    const near = !!wd._near;
    if (wd.stun > 0) wd.stun -= dt;
    wd.alert = near ? Math.min(1, wd.alert + dt * 3) : Math.max(0, wd.alert - dt * 1.5);
    if (wd.repath <= 0) {
      wd.repath = 0.45;
      if (near) {
        wd.path = bfsPath(G.grid, G.w, G.h, wcx, wcy, pcx, pcy) || [];
      } else if (!wd.path || !wd.path.length) {
        const [wx, wy] = wd.wp[wd.wpi % wd.wp.length]; wd.wpi++;
        wd.path = bfsPath(G.grid, G.w, G.h, wcx, wcy, wx, wy) || [];
      }
    }
    if (wd.path && wd.path.length && !(wd.stun > 0)) {
      const [tx, ty] = wd.path[0];
      const gx = tx * TILE + TILE / 2, gy = ty * TILE + TILE / 2;
      const dx = gx - wd.x, dy = gy - wd.y, d = Math.hypot(dx, dy);
      const ws = (near ? 120 : 80) * (1 + G.levelIdx * 0.03);
      if (d < 3) wd.path.shift();
      else { wd.x += (dx / d) * ws * dt; wd.y += (dy / d) * ws * dt; }
    }
    if (Math.hypot(wd.x - G.px, wd.y - G.py) < 24) hurtPlayer('warden');
    if (G.mode !== 'play') return;
  }

  // --- particles / camera ---
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  const worldW = G.w * TILE, worldH = G.h * TILE;
  G.camX = Math.max(0, Math.min(worldW - VIEW_W, G.px - VIEW_W / 2));
  G.camY = Math.max(0, Math.min(worldH - VIEW_H, G.py - VIEW_H / 2));
  if (worldW < VIEW_W) G.camX = (worldW - VIEW_W) / 2;
  if (worldH < VIEW_H) G.camY = (worldH - VIEW_H) / 2;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt);
  if (Math.floor(G.elapsed * 2) !== Math.floor((G.elapsed - dt) * 2)) updateHUD();
}

/* ============================== run endings ============================== */
function ratingFor() {
  const starFrac = G.stars.length ? G.starsGot / G.stars.length : 1;
  const timeFrac = G.timeTotal ? G.timeLeft / G.timeTotal : 0;
  let r = 1;
  if (starFrac >= 0.5 || timeFrac >= 0.25) r = 2;
  if (starFrac >= 0.85 && timeFrac >= 0.3) r = 3;
  return r;
}
function endRun(won, why) {
  if (won) {
    G.mode = 'win';
    const r = ratingFor();
    const bonus = Math.round(G.timeLeft) * 5 + r * 100;
    G.score += bonus;
    const prev = G.ratings[G.levelIdx] || 0;
    G.ratings[G.levelIdx] = Math.max(prev, r);
    if (G.levelIdx + 2 > G.unlocked) G.unlocked = Math.min(LEVELS.length, G.levelIdx + 2);
    saveProgress(); sfx.win();
    burst(G.px, G.py, '#ffd34d', 40, 170); burst(G.px, G.py, '#5fe3ff', 30, 140);
    const last = G.levelIdx === LEVELS.length - 1;
    document.getElementById('winTitle').textContent =
      last ? '🏆 LABYRINTH MASTERED!' : 'LEVEL ' + (G.levelIdx + 1) + ' COMPLETE!';
    const stars = document.getElementById('winStars').children;
    for (let i = 0; i < 3; i++) stars[i].className = i < r ? 'lit' : '';
    document.getElementById('winTime').textContent = fmtTime(G.timeLeft);
    document.getElementById('winSteps').textContent = G.steps;
    document.getElementById('winStarN').textContent = G.starsGot + '/' + G.stars.length;
    document.getElementById('winScore').textContent = G.score;
    document.getElementById('btnNext').textContent = last ? 'Play again ▶' : 'Next level ▶';
    show('ovWin');
    buildLevelButtons();
  } else {
    G.mode = 'lose';
    sfx.lose(); saveProgress();
    document.getElementById('loseText').textContent =
      why === 'time' ? 'Time ran out and the dark closed in.' : 'The wardens caught your lantern three times.';
    document.getElementById('loseLevel').textContent = G.levelIdx + 1;
    document.getElementById('loseScore').textContent = G.score;
    show('ovLose');
  }
  updateHUD();
}
function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

/* ============================== rendering ============================== */
let animT = 0;
function tileHash(x, y) { // stable per-tile speckle so floors have texture
  let h = (x * 374761393 + y * 668265263) ^ (G.levelIdx * 974711);
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}
function drawStarShape(c, x, y, r, rot) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
}
function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function render() {
  const pal = G.pal;
  ctx.fillStyle = '#070a1c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (G.shake > 0) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  ctx.translate(-G.camX, -G.camY);

  const x0 = Math.max(0, Math.floor(G.camX / TILE) - 1);
  const y0 = Math.max(0, Math.floor(G.camY / TILE) - 1);
  const x1 = Math.min(G.w - 1, Math.ceil((G.camX + VIEW_W) / TILE) + 1);
  const y1 = Math.min(G.h - 1, Math.ceil((G.camY + VIEW_H) / TILE) + 1);

  // Floors first (with a faint trail of where the keeper has walked).
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (G.grid[y][x] === 1) continue;
    ctx.fillStyle = (x + y) % 2 === 0 ? pal.floor : pal.floor2;
    ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    const hsh = tileHash(x, y);
    if (hsh > 0.72) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.arc(x * TILE + 8 + hsh * 24, y * TILE + 8 + ((hsh * 97) % 1) * 24, 2.2, 0, 6.29);
      ctx.fill();
    }
    if (G.explored[y * G.w + x]) {
      ctx.fillStyle = 'rgba(255,220,140,0.045)';
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }
  // Start tile marker.
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(G.start[0] * TILE + 6, G.start[1] * TILE + 6, TILE - 12, TILE - 12);

  // Walls: raised stone blocks with a lit top edge and a soft drop shadow.
  // Drawn before the portal, key, stars and actors so nothing important is
  // ever painted over by a neighbouring wall.
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (G.grid[y][x] !== 1) continue;
    const wx = x * TILE, wy = y * TILE;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(wx + 2, wy + 5, TILE - 2, TILE - 3);
    const grad = ctx.createLinearGradient(wx, wy, wx, wy + TILE);
    grad.addColorStop(0, pal.wallTop); grad.addColorStop(0.35, pal.wall); grad.addColorStop(1, pal.wall);
    ctx.fillStyle = grad;
    roundRect(ctx, wx + 1, wy + 1, TILE - 2, TILE - 3, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(wx + 4, wy + 3, TILE - 8, 3);
    // A faint bevel line along the bottom edge sells the raised-stone look.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(wx + 4, wy + TILE - 6, TILE - 8, 2);
    const hsh = tileHash(x + 40, y + 9);
    if (hsh > 0.6) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.arc(wx + 8 + hsh * 22, wy + 12 + ((hsh * 53) % 1) * 18, 3, 0, 6.29); ctx.fill();
    }
  }

  // Exit portal: swirling ring, gold chains while locked, cyan when open.
  {
    const ex = G.exit[0] * TILE + 20, ey = G.exit[1] * TILE + 20;
    const pulse = 1 + Math.sin(animT * 3) * 0.08;
    const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, 46 * pulse);
    glow.addColorStop(0, G.hasKey ? 'rgba(95,227,255,0.55)' : 'rgba(255,211,77,0.4)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(ex, ey, 46 * pulse, 0, 6.29); ctx.fill();
    ctx.strokeStyle = G.hasKey ? '#5fe3ff' : '#ffd34d';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(ex, ey, 15 * pulse, animT * 1.4, animT * 1.4 + 4.6); ctx.stroke();
    ctx.strokeStyle = G.hasKey ? '#bdf3ff' : '#ffe9a3';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ex, ey, 9, -animT * 2.1, -animT * 2.1 + 4.2); ctx.stroke();
    ctx.fillStyle = G.hasKey ? '#eafcff' : '#fff6d8';
    ctx.beginPath(); ctx.arc(ex, ey, 3.2, 0, 6.29); ctx.fill();
    if (!G.hasKey) { // chain + padlock
      ctx.strokeStyle = '#8a6c30'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ex - 13, ey - 13); ctx.lineTo(ex + 13, ey + 13); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex + 13, ey - 13); ctx.lineTo(ex - 13, ey + 13); ctx.stroke();
      ctx.fillStyle = '#ffd34d';
      roundRect(ctx, ex - 5, ey - 2, 10, 9, 2); ctx.fill();
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ex, ey - 2, 4, Math.PI, 0); ctx.stroke();
    }
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = G.hasKey ? '#bdf3ff' : '#ffe9a3';
    ctx.fillText(G.hasKey ? 'EXIT' : 'EXIT 🔒', ex, ey - 24);
  }
  // Golden key.
  if (!G.hasKey) {
    const kx = G.keyPos[0] * TILE + 20, ky = G.keyPos[1] * TILE + 20 + Math.sin(animT * 2.4) * 3;
    const glow = ctx.createRadialGradient(kx, ky, 2, kx, ky, 30);
    glow.addColorStop(0, 'rgba(255,211,77,0.5)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(kx, ky, 30, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(kx - 6, ky, 6, 0, 6.29); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + 12, ky); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx + 9, ky); ctx.lineTo(kx + 9, ky + 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(kx + 13, ky); ctx.lineTo(kx + 13, ky + 5); ctx.stroke();
  }
  // Stars.
  for (const s of G.stars) {
    if (s.got) continue;
    const sx = s.x * TILE + 20, sy = s.y * TILE + 20 + Math.sin(animT * 2 + s.ph) * 2.5;
    ctx.save();
    ctx.shadowColor = '#ffd34d'; ctx.shadowBlur = 12;
    drawStarShape(ctx, sx, sy, 10, animT * 0.9 + s.ph);
    ctx.fillStyle = '#ffd34d'; ctx.fill();
    ctx.shadowBlur = 0;
    drawStarShape(ctx, sx, sy, 5, animT * 0.9 + s.ph);
    ctx.fillStyle = '#fff3c4'; ctx.fill();
    ctx.restore();
  }
  // Power-ups.
  const powerIcon = { lantern: '🔆', boots: '👢', shield: '🛡', hourglass: '⏳' };
  for (const p of G.powers) {
    if (p.got) continue;
    const px = p.x * TILE + 20, py = p.y * TILE + 20 + Math.sin(animT * 2.2 + p.ph) * 2.5;
    ctx.fillStyle = 'rgba(95,227,255,0.16)';
    ctx.beginPath(); ctx.arc(px, py, 15, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#5fe3ff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(px, py, 15, 0, 6.29); ctx.stroke();
    ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(powerIcon[p.kind], px, py + 1);
    ctx.textBaseline = 'alphabetic';
  }

  // Wardens: hooded shades with a single burning eye.
  for (const wd of G.wardens) {
    const bob = Math.sin(animT * 3 + wd.ph) * 2.5;
    const wx = wd.x, wy = wd.y + bob;
    const aura = ctx.createRadialGradient(wx, wy, 2, wx, wy, 34);
    aura.addColorStop(0, wd.alert > 0.4 ? 'rgba(255,80,110,0.4)' : 'rgba(140,90,255,0.3)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(wx, wy, 34, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#191233';
    ctx.beginPath();
    ctx.moveTo(wx - 12, wy + 13);
    ctx.quadraticCurveTo(wx - 13, wy - 10, wx, wy - 15);
    ctx.quadraticCurveTo(wx + 13, wy - 10, wx + 12, wy + 13);
    ctx.quadraticCurveTo(wx + 6, wy + 9, wx, wy + 13);
    ctx.quadraticCurveTo(wx - 6, wy + 9, wx - 12, wy + 13);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = wd.alert > 0.4 ? '#ff6b8a' : '#7d5aa0'; ctx.lineWidth = 1.6; ctx.stroke();
    const look = Math.atan2(G.py - wy, G.px - wx);
    const exx = wx + Math.cos(look) * 3, eyy = wy - 4 + Math.sin(look) * 2;
    ctx.save();
    ctx.shadowColor = wd.alert > 0.4 ? '#ff6b8a' : '#d9a5ff'; ctx.shadowBlur = 10;
    ctx.fillStyle = wd.alert > 0.4 ? '#ff8aa5' : '#e6ccff';
    ctx.beginPath(); ctx.arc(exx, eyy, 3.4, 0, 6.29); ctx.fill();
    ctx.restore();
    if (wd.alert > 0.4) {
      ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8aa5'; ctx.fillText('!', wx, wy - 20);
    }
  }

  // The Lantern Keeper.
  {
    const blink = G.invuln > 0 && Math.floor(animT * 10) % 2 === 0;
    const px = G.px, py = G.py + Math.sin(G.walkPhase) * 1.6;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(px, py + 14, 11, 4, 0, 0, 6.29); ctx.fill();
    if (!blink) {
      // cloak
      ctx.fillStyle = '#2e4a8f';
      ctx.beginPath();
      ctx.moveTo(px - 10, py + 13);
      ctx.quadraticCurveTo(px - 11, py - 6, px, py - 12);
      ctx.quadraticCurveTo(px + 11, py - 6, px + 10, py + 13);
      ctx.quadraticCurveTo(px, py + 9, px - 10, py + 13);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5fe3ff'; ctx.lineWidth = 1.4; ctx.stroke();
      // hood + face
      ctx.fillStyle = '#3d63b8';
      ctx.beginPath(); ctx.arc(px, py - 8, 7.5, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffe3c2';
      ctx.beginPath(); ctx.arc(px + G.face * 1.5, py - 7, 4.6, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#22223a';
      ctx.beginPath(); ctx.arc(px + G.face * 3.2, py - 7.5, 1.1, 0, 6.29); ctx.fill();
      // lantern in hand
      const lx = px + G.face * 11, ly = py + 2 + Math.sin(G.walkPhase * 0.9) * 1.5;
      ctx.save();
      ctx.shadowColor = '#ffd34d'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffd34d';
      roundRect(ctx, lx - 4, ly - 5, 8, 10, 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#8a6c30'; ctx.lineWidth = 1.4;
      ctx.strokeRect(lx - 4, ly - 5, 8, 10);
      if (G.hasKey) {
        ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('🔑', px - G.face * 11, py - 2);
      }
      if (G.shield) {
        ctx.strokeStyle = 'rgba(95,227,255,0.75)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(px, py, 19 + Math.sin(animT * 4) * 1.5, 0, 6.29); ctx.stroke();
      }
    }
  }

  // Particles.
  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Darkness: unexplored tiles are black, explored-but-unlit are dim,
  // and a warm radial lantern glow follows the keeper.
  fctx.clearRect(0, 0, VIEW_W, VIEW_H);
  fctx.fillStyle = 'rgba(3,4,14,0.985)';
  fctx.fillRect(0, 0, VIEW_W, VIEW_H);
  fctx.globalCompositeOperation = 'destination-out';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!G.explored[y * G.w + x]) continue;
    // Explored but unlit: remembered, not bright — the lantern stays the hero.
    fctx.fillStyle = 'rgba(0,0,0,0.46)';
    fctx.fillRect(x * TILE - G.camX, y * TILE - G.camY, TILE, TILE);
  }
  const sx = G.px - G.camX, sy = G.py - G.camY;
  const flicker = 1 + Math.sin(animT * 7.3) * 0.02 + Math.sin(animT * 13.7) * 0.012;
  const hole = fctx.createRadialGradient(sx, sy, 8, sx, sy, G.lightR * flicker);
  hole.addColorStop(0, 'rgba(0,0,0,1)');
  hole.addColorStop(0.55, 'rgba(0,0,0,0.92)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  fctx.fillStyle = hole;
  fctx.beginPath(); fctx.arc(sx, sy, G.lightR * flicker, 0, 6.29); fctx.fill();
  // Exit beacon: a clear glow so the way out is always worth finding,
  // even before its corridor has been walked.
  const ebx = G.exit[0] * TILE + 20 - G.camX, eby = G.exit[1] * TILE + 20 - G.camY;
  const beacon = fctx.createRadialGradient(ebx, eby, 2, ebx, eby, 74);
  beacon.addColorStop(0, 'rgba(0,0,0,0.88)'); beacon.addColorStop(1, 'rgba(0,0,0,0)');
  fctx.fillStyle = beacon;
  fctx.beginPath(); fctx.arc(ebx, eby, 74, 0, 6.29); fctx.fill();
  fctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(fog, 0, 0);
  // Warm tint inside the lantern radius.
  const warm = ctx.createRadialGradient(sx, sy, 4, sx, sy, G.lightR);
  warm.addColorStop(0, 'rgba(255,205,110,0.14)'); warm.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = warm;
  ctx.beginPath(); ctx.arc(sx, sy, G.lightR, 0, 6.29); ctx.fill();

  // Objective arrow at the screen edge: gold to the key, cyan to the exit.
  if (G.mode === 'play') {
    const tgt = G.hasKey ? G.exit : G.keyPos;
    const tx = tgt[0] * TILE + 20 - G.camX, ty = tgt[1] * TILE + 20 - G.camY;
    const onScreen = tx > 30 && tx < VIEW_W - 30 && ty > 30 && ty < VIEW_H - 30;
    if (!onScreen) {
      const ang = Math.atan2(ty - sy, tx - sx);
      const ax = Math.max(26, Math.min(VIEW_W - 26, tx));
      const ay = Math.max(26, Math.min(VIEW_H - 26, ty));
      ctx.save();
      ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.fillStyle = G.hasKey ? '#5fe3ff' : '#ffd34d';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = G.hasKey ? '#bdf3ff' : '#ffe9a3';
      ctx.fillText(G.hasKey ? 'EXIT' : 'KEY', ax, ay - 14);
    }
  }
  if (G.flash > 0) {
    ctx.globalAlpha = Math.min(0.4, G.flash);
    ctx.fillStyle = G.flashColor;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.globalAlpha = 1;
  }
  drawMinimap();
}

/* ============================== minimap ============================== */
function drawMinimap() {
  const mw = mini.width, mh = mini.height;
  mctx.fillStyle = '#05071a';
  mctx.fillRect(0, 0, mw, mh);
  const tw = mw / G.w, th = mh / G.h;
  for (let y = 0; y < G.h; y++) for (let x = 0; x < G.w; x++) {
    if (!G.explored[y * G.w + x]) continue;
    mctx.fillStyle = G.grid[y][x] === 1 ? '#3a4678' : '#8fa3d8';
    mctx.fillRect(x * tw, y * th, Math.ceil(tw), Math.ceil(th));
  }
  // Exit + key markers appear once their tile has been seen (exit always glows faintly).
  mctx.fillStyle = G.hasKey ? '#5fe3ff' : '#2c7d94';
  mctx.fillRect(G.exit[0] * tw - 1, G.exit[1] * th - 1, tw + 2, th + 2);
  if (!G.hasKey && G.explored[G.keyPos[1] * G.w + G.keyPos[0]]) {
    mctx.fillStyle = '#ffd34d';
    mctx.beginPath(); mctx.arc(G.keyPos[0] * tw + tw / 2, G.keyPos[1] * th + th / 2, Math.max(2.4, tw * 0.4), 0, 6.29); mctx.fill();
  }
  for (const s of G.stars) {
    if (s.got || !G.explored[s.y * G.w + s.x]) continue;
    mctx.fillStyle = '#ffd34d';
    mctx.fillRect(s.x * tw + tw * 0.3, s.y * th + th * 0.3, Math.max(1.6, tw * 0.4), Math.max(1.6, th * 0.4));
  }
  for (const wd of G.wardens) {
    const wx = Math.floor(wd.x / TILE), wy = Math.floor(wd.y / TILE);
    if (!G.explored[wy * G.w + wx]) continue;
    mctx.fillStyle = '#ff6b8a';
    mctx.beginPath(); mctx.arc(wx * tw + tw / 2, wy * th + th / 2, Math.max(2, tw * 0.35), 0, 6.29); mctx.fill();
  }
  // Player: bright dot with a soft ring.
  const px = (G.px / TILE) * tw, py = (G.py / TILE) * th;
  mctx.strokeStyle = 'rgba(255,233,163,0.8)'; mctx.lineWidth = 1.4;
  mctx.beginPath(); mctx.arc(px, py, Math.max(3.4, tw * 0.7), 0, 6.29); mctx.stroke();
  mctx.fillStyle = '#fff3c4';
  mctx.beginPath(); mctx.arc(px, py, Math.max(2.2, tw * 0.42), 0, 6.29); mctx.fill();
  const seen = G.explored.reduce((a, b) => a + b, 0);
  mctx.fillStyle = '#aab4d8';
  mctx.font = '10px sans-serif'; mctx.textAlign = 'left';
  mctx.fillText('explored ' + Math.round((seen / (G.w * G.h)) * 100) + '%', 5, mh - 5);
}

/* ============================== HUD & screens ============================== */
const $ = (id) => document.getElementById(id);
function setObjective(html) { $('objective').innerHTML = html; }
function updateHUD() {
  const L = LEVELS[G.levelIdx];
  $('hLevel').textContent = (G.levelIdx + 1) + ' · ' + L.name;
  $('hTimer').textContent = fmtTime(G.timeLeft);
  $('timerChip').className = 'chip' + (G.timeLeft <= 15 && G.mode === 'play' ? ' warn' : '');
  $('hSteps').textContent = G.steps;
  $('hStars').textContent = '★ ' + G.starsGot + '/' + G.stars.length;
  const k = $('hKey');
  k.textContent = G.hasKey ? '🔑 held' : '✕ none';
  k.className = G.hasKey ? 'keyOn' : 'keyOff';
  $('hLives').textContent = '♥'.repeat(Math.max(0, G.lives)) + '♡'.repeat(Math.max(0, 3 - G.lives));
  $('hScore').textContent = G.score;
}
function show(id) {
  for (const o of ['ovTitle', 'ovWin', 'ovLose', 'ovPause']) {
    $(o).classList.toggle('show', o === id);
  }
}
function buildLevelButtons() {
  const box = $('levels');
  box.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button');
    const r = G.ratings[i] || 0;
    b.innerHTML = (i + 1) + '<span class="st">' + ('★'.repeat(r) || '&nbsp;') + '</span>';
    b.title = L.name;
    if (i + 1 > G.unlocked && !G.shotMode) b.className = 'locked';
    if (i === G.levelIdx) b.className += ' cur';
    b.addEventListener('click', () => {
      if (i + 1 > G.unlocked && !G.shotMode) return;
      audio(); startLevel(i);
    });
    box.appendChild(b);
  });
}
function startLevel(idx) {
  loadLevel(idx, false);
  G.mode = 'play';
  show(null);
  setObjective('Find the <span class="gold">golden key</span>, then reach the ' +
    '<span class="cyan">exit portal</span> before time runs out. Stars raise your rating.');
  updateHUD();
}

/* ============================== input ============================== */
const KEYMAP = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down',
};
window.addEventListener('keydown', (e) => {
  audio();
  if (KEYMAP[e.key]) { keys[KEYMAP[e.key]] = true; e.preventDefault(); }
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') togglePause();
  if (e.key === 'r' || e.key === 'R') { if (G.mode !== 'title') startLevel(G.levelIdx); }
  if (e.key === 'm' || e.key === 'M') toggleMute();
  if (e.key === 'h' || e.key === 'H') { show('ovTitle'); if (G.mode === 'play') G.mode = 'pause'; }
  if (e.key === 'Enter' || e.key === ' ') {
    if (G.mode === 'title') startLevel(G.levelIdx);
    else if (G.mode === 'win') nextLevel();
    else if (G.mode === 'lose') startLevel(G.levelIdx);
  }
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.key]) keys[KEYMAP[e.key]] = false; });
canvas.addEventListener('pointerdown', (e) => {
  audio();
  if (G.mode !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const wx = ((e.clientX - rect.left) / rect.width) * VIEW_W + G.camX;
  const wy = ((e.clientY - rect.top) / rect.height) * VIEW_H + G.camY;
  const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
  if (isWall(tx, ty)) return;
  const path = bfsPath(G.grid, G.w, G.h, Math.floor(G.px / TILE), Math.floor(G.py / TILE), tx, ty);
  if (path) G.clickPath = path;
});
document.querySelectorAll('#touch button').forEach((b) => {
  const d = b.getAttribute('data-dir');
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); audio(); touchDir = d; });
  b.addEventListener('pointerup', () => { if (touchDir === d) touchDir = null; });
  b.addEventListener('pointerleave', () => { if (touchDir === d) touchDir = null; });
});
function togglePause() {
  if (G.mode === 'play') { G.mode = 'pause'; show('ovPause'); }
  else if (G.mode === 'pause') { G.mode = 'play'; show(null); }
}
function toggleMute() {
  G.muted = !G.muted;
  $('btnMute').textContent = G.muted ? '🔇 Muted' : '🔊 Sound';
}
function nextLevel() {
  const n = G.levelIdx + 1;
  startLevel(n >= LEVELS.length ? 0 : n);
}
$('btnPlay').addEventListener('click', () => { audio(); startLevel(G.levelIdx); });
$('btnHow').addEventListener('click', () => {
  setObjective('<b>How to play:</b> move with <kbd>WASD</kbd>/<kbd>arrows</kbd> or click a tile. ' +
    'Grab the <span class="gold">key</span>, dodge the <span style="color:#ff8aa5">wardens</span>, ' +
    'collect <span class="gold">stars</span>, and step into the <span class="cyan">portal</span> before the timer ends. ' +
    'The map fills as your lantern reveals the maze.');
});
$('btnNext').addEventListener('click', () => { audio(); nextLevel(); });
$('btnReplay').addEventListener('click', () => startLevel(G.levelIdx));
$('btnRetry').addEventListener('click', () => startLevel(G.levelIdx));
$('btnMenu').addEventListener('click', () => { G.mode = 'title'; show('ovTitle'); });
$('btnResume').addEventListener('click', togglePause);
$('btnRestart2').addEventListener('click', () => startLevel(G.levelIdx));
$('btnPause').addEventListener('click', togglePause);
$('btnRestart').addEventListener('click', () => { if (G.mode !== 'title') startLevel(G.levelIdx); });
$('btnMute').addEventListener('click', toggleMute);

/* ============================== screenshot staging ============================== */
// ?shot=1..4 (or window.__shot(n)) places the game in a deterministic,
// representative state for the entry screenshots: a real run mid-flight with
// the map partly filled, the timer counting, and every objective on screen.
// The staging walks the keeper along the real solution path and marks the
// same tiles explored that walking there would have revealed.
function stageShot(n) {
  G.shotMode = n;
  G.unlocked = LEVELS.length;
  const stage = (levelIdx, frac, opts) => {
    loadLevel(levelIdx, false);
    G.mode = 'play';
    show(null);
    const path = G.solution;
    const upto = Math.max(1, Math.floor(path.length * frac));
    for (let i = 0; i < upto; i++) {
      G.px = path[i][0] * TILE + TILE / 2;
      G.py = path[i][1] * TILE + TILE / 2;
      G.cellX = path[i][0]; G.cellY = path[i][1];
      revealAround();
    }
    G.steps = upto + (opts.extraSteps || 0);
    G.timeLeft = opts.timeLeft;
    G.elapsed = G.timeTotal - opts.timeLeft;
    G.starsGot = 0;
    G.stars.forEach((s, i) => { s.got = i < opts.stars; if (s.got) G.starsGot++; });
    G.score = opts.score;
    G.lives = opts.lives;
    if (opts.key) G.hasKey = true;
    if (opts.shield) G.shield = true;
    if (opts.light) G.lightR = opts.light;
    revealAround();
    // Park the first warden a few tiles ahead on the path so it reads on camera.
    if (G.wardens.length && opts.wardenAhead) {
      const wi = Math.min(path.length - 1, upto + opts.wardenAhead);
      G.wardens[0].x = path[wi][0] * TILE + TILE / 2;
      G.wardens[0].y = path[wi][1] * TILE + TILE / 2;
      G.wardens[0].path = [];
      G.wardens[0].alert = 0.8;
    }
    const worldW = G.w * TILE, worldH = G.h * TILE;
    G.camX = Math.max(0, Math.min(worldW - VIEW_W, G.px - VIEW_W / 2));
    G.camY = Math.max(0, Math.min(worldH - VIEW_H, G.py - VIEW_H / 2));
    if (worldW < VIEW_W) G.camX = (worldW - VIEW_W) / 2;
    if (worldH < VIEW_H) G.camY = (worldH - VIEW_H) / 2;
    setObjective(opts.objective);
    updateHUD();
  };
  if (n === 1) {
    // Cover: Violet Maze mid-run — the keeper's lantern, a warden ahead,
    // the golden key just off the path, the exit portal glowing at the
    // heart of the maze, a half-filled map and the full HUD.
    stage(3, 0.58, { timeLeft: 83, stars: 3, score: 420, lives: 3, wardenAhead: 4, light: 220,
      objective: 'The <span class="gold">golden key</span> glints nearby — grab it, then reach the glowing ' +
        '<span class="cyan">exit portal</span>. A <span style="color:#ff8aa5">warden</span> patrols ahead!' });
  } else if (n === 2) {
    // A bigger, deeper labyrinth with the key already in hand.
    stage(6, 0.55, { timeLeft: 117, stars: 5, score: 1250, lives: 2, key: true, wardenAhead: 5,
      objective: '<span class="gold">Key found!</span> Reach the <span class="cyan">exit portal</span> — ' +
        'the map shows how far you have come.' });
  } else if (n === 3) {
    // Power-up moment in the Crimson Run: shield up, bright lantern,
    // star burst mid-flight, warden closing in.
    stage(5, 0.5, { timeLeft: 64, stars: 4, score: 860, lives: 3, shield: true, light: 265, wardenAhead: 3,
      objective: '🛡 <span class="cyan">Shield raised</span> and lantern blazing — ' +
        'grab stars for a ★★★ finish!' });
    burst(G.px + 30, G.py - 10, '#ffd34d', 14, 90);
    burst(G.px, G.py, '#5fe3ff', 10, 80);
    for (const p of G.particles) p.t = p.life * 0.35;
  } else if (n === 4) {
    // Level-complete screen with a three-star rating.
    stage(2, 0.97, { timeLeft: 71, stars: 6, score: 980, lives: 3, key: true,
      objective: 'The portal hums with light…' });
    G.mode = 'win';
    const r = 3;
    G.score += Math.round(G.timeLeft) * 5 + r * 100;
    G.ratings[G.levelIdx] = 3;
    document.getElementById('winTitle').textContent = 'LEVEL 3 COMPLETE!';
    const stars = document.getElementById('winStars').children;
    for (let i = 0; i < 3; i++) stars[i].className = i < r ? 'lit' : '';
    document.getElementById('winTime').textContent = fmtTime(G.timeLeft);
    document.getElementById('winSteps').textContent = G.steps;
    document.getElementById('winStarN').textContent = G.starsGot + '/' + G.stars.length;
    document.getElementById('winScore').textContent = G.score;
    document.getElementById('btnNext').textContent = 'Next level ▶';
    show('ovWin');
    buildLevelButtons(); updateHUD();
  }
  G.frozen = true;      // hold the staged frame steady for the camera
  animT = 1.7;          // fixed animation phase: identical pixels every time
  render();
}
window.__shot = stageShot;

/* ============================== boot & loop ============================== */
loadLevel(0, false);
G.mode = 'title';
show('ovTitle');
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(parseInt(shotParam, 10) || 1);

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (!G.frozen) {
    animT += dt;
    update(dt);
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
