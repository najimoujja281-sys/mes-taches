'use strict';
// Jet Arena : le cœur du jeu (cartes, physique, armes, robots). Partagé par l'hôte et les joueurs.

const PROTO = 1;
const TILE = 32, PW = 20, PH = 38;
const PHYS = {grav: 1500, run: 230, accG: 2600, accA: 1500, fric: 2400, airFric: 320, jet: 2950, maxUp: 400, maxFall: 950, drain: 0.4, regen: 0.3, regenG: 0.6, kick: 240};
const MAX_HP = 100, RESPAWN = 3, PROTECT = 1.6;

const WEAPONS = {
  pistol: {dmg: 19, rate: 3.4, mag: 12, res: -1, reload: 1.0, speed: 1750, spread: 0.035, range: 950, len: 16},
  smg: {dmg: 10, rate: 11, mag: 32, res: 96, reload: 1.4, speed: 1650, spread: 0.1, range: 850, len: 20},
  rifle: {dmg: 15, rate: 7.5, mag: 30, res: 90, reload: 1.6, speed: 2100, spread: 0.045, range: 1300, len: 26},
  shotgun: {dmg: 13, pellets: 7, rate: 1.25, mag: 6, res: 18, reload: 1.9, speed: 1500, spread: 0.2, range: 480, len: 24},
  sniper: {dmg: 95, rate: 0.85, mag: 5, res: 10, reload: 2.1, speed: 3400, spread: 0.004, range: 2600, len: 32, zoom: 1.3},
  rocket: {dmg: 105, radius: 100, rate: 0.8, mag: 1, res: 4, reload: 1.3, speed: 760, spread: 0.01, range: 2000, len: 28, explosive: true},
};
const WEAPON_IDS = ['pistol', 'smg', 'rifle', 'shotgun', 'sniper', 'rocket'];
const PICKUP_WEAPONS = ['smg', 'rifle', 'shotgun', 'sniper', 'rocket', 'sniper', 'rocket', 'shotgun'];
const START_WEAPONS = ['smg', 'rifle', 'shotgun'];
const GRENADE = {dmg: 100, radius: 105, fuse: 2.0, speed: 620, max: 3};
const MELEE = {dmg: 45, range: 40, cd: 0.55};

const TEAM_COLORS = ['#ff5247', '#3b8cff'];
const FFA_COLORS = ['#ff5247', '#3b8cff', '#2fd16b', '#ffb020', '#b36bff', '#ff6fb5', '#21d4d4', '#f2f2f2', '#9ccc3c', '#ff8a3d', '#6f7dff', '#c8a57a'];
const BOT_NAMES = ['Simo', 'Hamza', 'Zineb', 'Yassine', 'Salma', 'Karim', 'Imane', 'Ayoub', 'Nora', 'Reda', 'Hiba', 'Amine', 'Kawtar', 'Driss', 'Meryem', 'Anas'];

// ------------------------------------------------------------------ outils

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const approach = (v, t, d) => v < t ? Math.min(v + d, t) : Math.max(v - d, t);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const lerpAng = (a, b, t) => a + angDiff(a, b) * t;
const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;

// ------------------------------------------------------------------ cartes
// Chaque carte est décrite par sa moitié gauche ; la moitié droite est le miroir (A <-> B), pour que les équipes soient à égalité.
// # roche   = métal   A/B départ d'équipe   W arme   H soin

const MAPS = {
  canyon: {theme: 'canyon', half: [
    '####################################',
    '#...................................',
    '#...................................',
    '#...................................',
    '#......W............................',
    '#....#####...................W......',
    '#.....###..................######...',
    '#...........................####....',
    '#...................................',
    '#...................................',
    '##..................................',
    '###.............H...................',
    '####.........#######................',
    '###...........#####.................',
    '##.............###..........##......',
    '#..........................####.....',
    '#.A.......................######....',
    '#####......................####.....',
    '#####=====..................##......',
    '####................................',
    '###.................................',
    '##..........W...............H.......',
    '#.A.......#####.........#########...',
    '######.....###.........###########..',
    '#######...............#############.',
    '########.............###############',
    '#########...........################',
    '###########...W....#################',
    '####################################',
    '####################################',
  ]},
  station: {theme: 'station', half: [
    '####################################',
    '#...................................',
    '#...................................',
    '#...W...............................',
    '#=======..........W.................',
    '#...............=======.............',
    '#...................................',
    '#...................................',
    '#.....................H.........W...',
    '#=====.........===========....======',
    '#...................................',
    '#...................................',
    '#.A.................................',
    '#=======.......=====................',
    '#...............................=...',
    '#.........H.....................=...',
    '#=====..=====...........========....',
    '#...................................',
    '#...................W...............',
    '#..........==================.......',
    '#.A.................................',
    '#=======.............H..............',
    '#....=...........=========.........=',
    '#....=..............................',
    '#....=....W.........................',
    '#....============..........=====....',
    '#...................................',
    '#.......H............W..............',
    '####################################',
    '####################################',
  ]},
  islands: {theme: 'islands', half: [
    '####################################',
    '#...................................',
    '#...................................',
    '#...................................',
    '#...........W.......................',
    '#.........#####.................H...',
    '#..........###...............######.',
    '#...........#.................####..',
    '#...................................',
    '#...................................',
    '#..A..........................W.....',
    '######..................##########..',
    '#####..........H.........########...',
    '####.........######........####.....',
    '#.............####..................',
    '#..............##...................',
    '#...................................',
    '#.......W...........................',
    '#.....######...................H....',
    '#......####..........W.......######.',
    '#..A.............#######......####..',
    '#######...........#####.............',
    '#######............###..............',
    '##.......................####.......',
    '#.......................######......',
    '#.....H...............#########.....',
    '#....####...........#############...',
    '#...######....W....################.',
    '####################################',
    '####################################',
  ]},
};
const MAP_IDS = Object.keys(MAPS);

class GameMap {
  constructor(id) {
    const def = MAPS[id] || MAPS.canyon;
    this.id = MAPS[id] ? id : 'canyon';
    this.theme = def.theme;
    const swap = c => c === 'A' ? 'B' : c === 'B' ? 'A' : c;
    const rows = def.half.map(r => r + [...r].reverse().map(swap).join(''));
    this.w = rows[0].length;
    this.h = rows.length;
    this.pw = this.w * TILE;
    this.ph = this.h * TILE;
    this.t = new Uint8Array(this.w * this.h);
    this.spawns = [[], []];
    this.pickups = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = rows[y][x];
      if (c === '#') this.t[y * this.w + x] = 1;
      else if (c === '=') this.t[y * this.w + x] = 2;
      else if (c === 'A' || c === 'B') this.spawns[c === 'A' ? 0 : 1].push({x: (x + 0.5) * TILE, y: (y + 1) * TILE - PH / 2 - 0.05});
      else if (c === 'W' || c === 'H') this.pickups.push({x: (x + 0.5) * TILE, y: (y + 1) * TILE - 13, kind: c === 'W' ? 'w' : 'h'});
    }
    this.nav = buildNav(this);
  }
  solid(cx, cy) {
    return cx < 0 || cy < 0 || cx >= this.w || cy >= this.h || this.t[cy * this.w + cx] > 0;
  }
  tile(cx, cy) {
    return cx < 0 || cy < 0 || cx >= this.w || cy >= this.h ? 1 : this.t[cy * this.w + cx];
  }
  solidAt(x, y) {
    return this.solid(Math.floor(x / TILE), Math.floor(y / TILE));
  }
  boxSolid(x0, y0, x1, y1) {
    const cx0 = Math.floor(x0 / TILE), cx1 = Math.floor((x1 - 1e-6) / TILE);
    const cy0 = Math.floor(y0 / TILE), cy1 = Math.floor((y1 - 1e-6) / TILE);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (this.solid(cx, cy)) return true;
    return false;
  }
}

// Premier point où le segment entre dans une case pleine : t entre 0 et 1, ou 2 si rien.
function rayHit(map, x0, y0, x1, y1) {
  let cx = Math.floor(x0 / TILE), cy = Math.floor(y0 / TILE);
  if (map.solid(cx, cy)) return 0;
  const dx = x1 - x0, dy = y1 - y0;
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  const tdx = adx > 1e-9 ? TILE / adx : Infinity, tdy = ady > 1e-9 ? TILE / ady : Infinity;
  let tx = adx > 1e-9 ? (sx > 0 ? (cx + 1) * TILE - x0 : x0 - cx * TILE) / adx : Infinity;
  let ty = ady > 1e-9 ? (sy > 0 ? (cy + 1) * TILE - y0 : y0 - cy * TILE) / ady : Infinity;
  for (let i = 0; i < 400; i++) {
    let t;
    if (tx < ty) { t = tx; tx += tdx; cx += sx; } else { t = ty; ty += tdy; cy += sy; }
    if (t > 1) return 2;
    if (map.solid(cx, cy)) return t;
  }
  return 2;
}

function segBox(x0, y0, x1, y1, bx0, by0, bx1, by1) {
  let tmin = 0, tmax = 1;
  const dx = x1 - x0, dy = y1 - y0;
  if (Math.abs(dx) < 1e-9) { if (x0 < bx0 || x0 > bx1) return Infinity; } else {
    let a = (bx0 - x0) / dx, b = (bx1 - x0) / dx;
    if (a > b) [a, b] = [b, a];
    tmin = Math.max(tmin, a); tmax = Math.min(tmax, b);
    if (tmin > tmax) return Infinity;
  }
  if (Math.abs(dy) < 1e-9) { if (y0 < by0 || y0 > by1) return Infinity; } else {
    let a = (by0 - y0) / dy, b = (by1 - y0) / dy;
    if (a > b) [a, b] = [b, a];
    tmin = Math.max(tmin, a); tmax = Math.min(tmax, b);
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

function canSee(map, ax, ay, bx, by) {
  return rayHit(map, ax, ay, bx, by) > 1;
}

// ------------------------------------------------------------------ joueurs

function makePawn(id, name, team, color) {
  return {id, name, team, color, x: 0, y: 0, vx: 0, vy: 0, aim: 0, face: 1, ground: false, jet: false, jetT: 1, fuel: 1,
    hp: MAX_HP, alive: false, prot: 0, w: [null, 'pistol'], am: [[0, 0], [WEAPONS.pistol.mag, -1]], cur: 1, rl: 0, cd: 0,
    nades: 2, mcd: 0, walk: 0, kills: 0, deaths: 0, melee: 0};
}

function resetLoadout(p, prim) {
  p.w = [null, 'pistol'];
  p.am = [[0, 0], [WEAPONS.pistol.mag, -1]];
  p.cur = 1; p.rl = 0; p.cd = 0; p.nades = 2; p.mcd = 0; p.fuel = 1;
  if (prim) giveWeapon(p, prim);
}

function giveWeapon(p, wid) {
  const W = WEAPONS[wid];
  if (!W || wid === 'pistol') return;
  if (p.w[0] === wid) { p.am[0][1] = Math.min(W.res * 2, p.am[0][1] + W.mag + W.res); return; }
  p.w[0] = wid;
  p.am[0] = [W.mag, W.res];
  p.cur = 0; p.rl = 0; p.cd = Math.max(p.cd, 0.15);
}

const curWeapon = p => p.w[p.cur] || 'pistol';

function swapWeapon(p) {
  if (!p.w[0]) return;
  p.cur ^= 1; p.rl = 0; p.cd = Math.max(p.cd, 0.22);
}

function movePawn(p, map, dt) {
  const hw = PW / 2, hh = PH / 2;
  let nx = p.x + p.vx * dt;
  if (map.boxSolid(nx - hw, p.y - hh, nx + hw, p.y + hh)) {
    if (p.vx > 0) nx = Math.floor((nx + hw) / TILE) * TILE - hw - 0.01;
    else if (p.vx < 0) nx = (Math.floor((nx - hw) / TILE) + 1) * TILE + hw + 0.01;
    if (map.boxSolid(nx - hw, p.y - hh, nx + hw, p.y + hh)) nx = p.x;
    p.vx = 0;
  }
  p.x = nx;
  let ny = p.y + p.vy * dt;
  p.ground = false;
  if (map.boxSolid(p.x - hw, ny - hh, p.x + hw, ny + hh)) {
    if (p.vy > 0) { ny = Math.floor((ny + hh) / TILE) * TILE - hh - 0.01; p.ground = true; }
    else if (p.vy < 0) ny = (Math.floor((ny - hh) / TILE) + 1) * TILE + hh + 0.01;
    if (map.boxSolid(p.x - hw, ny - hh, p.x + hw, ny + hh)) ny = p.y;
    p.vy = 0;
  }
  p.y = ny;
}

// Un pas de physique : marche, gravité, jetpack.
function stepPawn(p, inp, map, dt) {
  const mx = clamp(inp.mx || 0, -1, 1);
  if (Math.abs(mx) > 0.05) p.vx = approach(p.vx, mx * PHYS.run, (p.ground ? PHYS.accG : PHYS.accA) * dt);
  else p.vx = approach(p.vx, 0, (p.ground ? PHYS.fric : PHYS.airFric) * dt);
  p.vy += PHYS.grav * dt;
  const jet = !!inp.jet && p.fuel > 0.005;
  if (jet) {
    if (p.ground && p.vy >= 0) p.vy = -PHYS.kick;
    p.vy -= PHYS.jet * dt;
    if (p.vy < -PHYS.maxUp) p.vy = -PHYS.maxUp;
    p.fuel = Math.max(0, p.fuel - PHYS.drain * dt);
    p.jetT = 0;
  } else {
    p.jetT += dt;
    if (p.jetT > 0.3) p.fuel = Math.min(1, p.fuel + (p.ground ? PHYS.regenG : PHYS.regen) * dt);
  }
  p.jet = jet;
  if (p.vy > PHYS.maxFall) p.vy = PHYS.maxFall;
  movePawn(p, map, dt);
  if (typeof inp.aim === 'number' && isFinite(inp.aim)) p.aim = inp.aim;
  p.face = Math.cos(p.aim) >= 0 ? 1 : -1;
  if (p.ground) p.walk += Math.abs(p.vx) * dt * 0.055;
  if (p.melee > 0) p.melee -= dt;
}

const shoulder = p => ({x: p.x, y: p.y - 7});

// Armes : cadence, chargeur, rechargement. onShot(x, y, angle, arme, graine) pour chaque tir.
function stepWeapon(p, inp, dt, onShot) {
  p.cd = Math.max(0, p.cd - dt);
  p.mcd = Math.max(0, p.mcd - dt);
  if (inp.swap) swapWeapon(p);
  const wid = curWeapon(p), W = WEAPONS[wid], am = p.am[p.cur];
  if (p.rl > 0) {
    p.rl -= dt;
    if (p.rl <= 0) {
      const need = W.mag - am[0];
      const take = am[1] < 0 ? need : Math.min(need, am[1]);
      am[0] += take;
      if (am[1] >= 0) am[1] -= take;
      p.rl = 0;
    }
    return;
  }
  if (inp.reload && am[0] < W.mag && am[1] !== 0) { p.rl = W.reload; return; }
  if (!inp.fire || p.cd > 0) return;
  if (am[0] <= 0) {
    if (am[1] !== 0) p.rl = W.reload;
    else if (p.cur === 0) { p.w[0] = null; p.cur = 1; p.cd = 0.2; }
    return;
  }
  am[0]--;
  p.cd = 1 / W.rate;
  const s = shoulder(p);
  onShot(s.x, s.y, p.aim, wid, (Math.random() * 1e9) >>> 0);
  if (am[0] === 0) {
    if (am[1] !== 0) p.rl = W.reload;
    else if (p.cur === 0) { p.w[0] = null; p.cur = 1; p.cd = 0.3; }
  }
}

// ------------------------------------------------------------------ projectiles

function makeShots(x, y, a, wid, seed, owner, team, auth) {
  const W = WEAPONS[wid] || WEAPONS.pistol, r = rng(seed), n = W.pellets || 1, out = [];
  for (let i = 0; i < n; i++) {
    const aa = a + (r() - 0.5) * 2 * W.spread;
    const sp = W.speed * (n > 1 ? 0.88 + r() * 0.24 : 1);
    out.push({x, y, px: x, py: y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, w: wid, o: owner, tm: team, d: 0, auth, dead: false, skip: W.len});
  }
  return out;
}

// Avance un projectile. targets : joueurs touchables. Renvoie {p (joueur touché ou null), x, y} si impact.
function stepShot(pr, dt, map, targets) {
  const W = WEAPONS[pr.w];
  const ex = pr.x + pr.vx * dt, ey = pr.y + pr.vy * dt;
  let best = rayHit(map, pr.x, pr.y, ex, ey), hit = null;
  if (best > 1) best = 2;
  for (const p of targets) {
    if (p.id === pr.o || (pr.tm >= 0 && p.team === pr.tm)) continue;
    const t = segBox(pr.x, pr.y, ex, ey, p.x - PW / 2 - 3, p.y - PH / 2 - 3, p.x + PW / 2 + 3, p.y + PH / 2 + 2);
    if (t < best) { best = t; hit = p; }
  }
  pr.px = pr.x; pr.py = pr.y;
  if (best <= 1) {
    pr.x += (ex - pr.x) * best;
    pr.y += (ey - pr.y) * best;
    pr.dead = true;
    return {p: hit, x: pr.x, y: pr.y};
  }
  pr.x = ex; pr.y = ey;
  pr.d += Math.hypot(pr.vx, pr.vy) * dt;
  if (pr.d > W.range) pr.dead = true;
  return null;
}

function shotDamage(pr) {
  const W = WEAPONS[pr.w];
  if (W.pellets) return Math.round(W.dmg * (1 - 0.5 * clamp(pr.d / W.range, 0, 1)));
  return W.dmg;
}

// Dégâts d'explosion pour chaque joueur proche et visible.
function blastHits(map, x, y, radius, dmg, targets, ownerId) {
  const out = [];
  for (const p of targets) {
    const nx = clamp(x, p.x - PW / 2, p.x + PW / 2), ny = clamp(y, p.y - PH / 2, p.y + PH / 2);
    const d = Math.hypot(nx - x, ny - y);
    if (d > radius) continue;
    if (!canSee(map, x, y, p.x, p.y) && !canSee(map, x, y, p.x, p.y - 14) && !canSee(map, x, y, p.x, p.y + 14)) continue;
    let dm = dmg * Math.pow(1 - d / radius, 0.7);
    if (p.id === ownerId) dm *= 0.5;
    if (dm >= 3) out.push({p, d: Math.round(dm)});
  }
  return out;
}

function knockback(p, x, y, radius, power = 700) {
  const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
  if (d > radius * 1.2 || d < 1) return;
  const f = power * (1 - d / (radius * 1.2));
  p.vx += dx / d * f;
  p.vy += dy / d * f - f * 0.25;
}

// Grenade rebondissante
function makeGrenade(p, gid, auth) {
  const s = shoulder(p);
  return {x: s.x, y: s.y, vx: Math.cos(p.aim) * GRENADE.speed + p.vx * 0.5, vy: Math.sin(p.aim) * GRENADE.speed + p.vy * 0.3 - 80,
    t: GRENADE.fuse, o: p.id, tm: p.team, gid, auth, dead: false};
}

function stepGrenade(g, dt, map) {
  g.t -= dt;
  g.vy += 1250 * dt;
  const nx = g.x + g.vx * dt;
  if (map.solidAt(nx, g.y)) { g.vx = -g.vx * 0.45; g.vy *= 0.85; } else g.x = nx;
  const ny = g.y + g.vy * dt;
  if (map.solidAt(g.x, ny)) {
    if (g.vy > 0) { g.vx *= 0.7; }
    g.vy = -g.vy * 0.4;
    if (Math.abs(g.vy) < 40) g.vy = 0;
  } else g.y = ny;
  if (map.solidAt(g.x, g.y)) g.y -= 2;
  return g.t <= 0;
}

function meleeHits(p, targets) {
  const out = [];
  for (const q of targets) {
    if (q.id === p.id) continue;
    const dx = q.x - p.x, dy = q.y - p.y;
    if (Math.abs(dy) < 30 && dx * p.face > -6 && Math.abs(dx) < MELEE.range + PW / 2) out.push(q);
  }
  return out;
}

// ------------------------------------------------------------------ chemins (A*) pour les robots
// Une case est praticable si le joueur y tient debout : la case (pieds) et celle du dessus (tête) sont vides.

function buildNav(map) {
  const w = map.w, h = map.h, n = w * h;
  const ok = new Uint8Array(n), ground = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    ok[i] = !map.solid(x, y) && !map.solid(x, y - 1) ? 1 : 0;
    ground[i] = map.solid(x, y + 1) ? 1 : 0;
  }
  return {ok, ground, g: new Float32Array(n), from: new Int32Array(n), seen: new Uint32Array(n), shut: new Uint32Array(n), stamp: 0,
    heap: new Int32Array(n * 8), hf: new Float32Array(n * 8)};
}

function navCell(map, x, y) {
  const nav = map.nav;
  const cx = Math.floor(x / TILE), cy = Math.floor((y + PH / 2 - 2) / TILE);
  if (cx >= 0 && cy >= 0 && cx < map.w && cy < map.h && nav.ok[cy * map.w + cx]) return cy * map.w + cx;
  for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const ax = cx + dx, ay = cy + dy;
    if (ax >= 0 && ay >= 0 && ax < map.w && ay < map.h && nav.ok[ay * map.w + ax]) return ay * map.w + ax;
  }
  return -1;
}

const cellPos = (map, i) => ({x: ((i % map.w) + 0.5) * TILE, y: (Math.floor(i / map.w) + 1) * TILE - PH / 2 - 1});

function findPath(map, sx, sy, gx, gy) {
  const nav = map.nav, w = map.w;
  const s = navCell(map, sx, sy), g = navCell(map, gx, gy);
  if (s < 0 || g < 0) return null;
  if (s === g) return [cellPos(map, g)];
  const stamp = ++nav.stamp;
  const gxC = g % w, gyC = Math.floor(g / w);
  const H = i => { const dx = Math.abs(i % w - gxC), dy = Math.abs(Math.floor(i / w) - gyC); return Math.max(dx, dy) + 0.41 * Math.min(dx, dy); };
  const heap = nav.heap, hf = nav.hf;
  let hn = 0;
  const push = (i, f) => {
    let k = hn++;
    while (k > 0) { const pk = (k - 1) >> 1; if (hf[pk] <= f) break; heap[k] = heap[pk]; hf[k] = hf[pk]; k = pk; }
    heap[k] = i; hf[k] = f;
  };
  const pop = () => {
    const top = heap[0], li = heap[--hn], lf = hf[hn];
    let k = 0;
    while (true) {
      let c = 2 * k + 1;
      if (c >= hn) break;
      if (c + 1 < hn && hf[c + 1] < hf[c]) c++;
      if (hf[c] >= lf) break;
      heap[k] = heap[c]; hf[k] = hf[c]; k = c;
    }
    heap[k] = li; hf[k] = lf;
    return top;
  };
  nav.seen[s] = stamp; nav.g[s] = 0; nav.from[s] = -1;
  push(s, H(s));
  let iter = 0;
  while (hn > 0 && iter++ < 6000) {
    const c = pop();
    if (nav.shut[c] === stamp) continue;
    nav.shut[c] = stamp;
    if (c === g) break;
    const cx = c % w, cy = Math.floor(c / w);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= map.h) continue;
      const ni = ny * w + nx;
      if (!nav.ok[ni] || nav.shut[ni] === stamp) continue;
      if (dx && dy && (!nav.ok[cy * w + nx] || !nav.ok[ny * w + cx])) continue;
      let cost = dx && dy ? 1.414 : 1;
      if (dy < 0) cost += 0.8;
      if (!nav.ground[ni]) cost += 0.35;
      const ng = nav.g[c] + cost;
      if (nav.seen[ni] !== stamp || ng < nav.g[ni]) {
        nav.seen[ni] = stamp; nav.g[ni] = ng; nav.from[ni] = c;
        if (hn < heap.length) push(ni, ng + H(ni));
      }
    }
  }
  if (nav.shut[g] !== stamp) return null;
  const cells = [];
  for (let c = g; c !== -1 && cells.length < 500; c = nav.from[c]) cells.push(c);
  cells.reverse();
  // garde seulement les changements de direction
  const out = [];
  for (let i = 1; i < cells.length; i++) {
    const a = cells[i - 1], b = cells[i], c = cells[i + 1];
    if (c === undefined || (b - a) !== (c - b)) out.push(cellPos(map, b));
  }
  return out;
}

// ------------------------------------------------------------------ robots

const BOT_LEVELS = {
  easy: {react: 0.6, err: 0.17, turn: 5, lead: 0, nade: 0.15, keep: 1.2},
  normal: {react: 0.34, err: 0.085, turn: 9, lead: 0.5, nade: 0.3, keep: 1},
  hard: {react: 0.18, err: 0.035, turn: 15, lead: 0.9, nade: 0.45, keep: 0.9},
};

function newBrain() {
  return {think: 0, target: null, path: null, pi: 0, repath: 0, goalKey: '', react: 0, err: 0, errTo: 0, errT: 0,
    aim: 0, strafe: 1, strafeT: 0, stuckT: 0, lx: 0, ly: 0, unstuck: 0, nadeCd: 3 + Math.random() * 3, jetLock: false, hopT: 0};
}

// world : {map, pawns (tableau), pickups, tdm}. Renvoie les commandes du robot pour ce pas.
function botThink(b, world, dt, level) {
  const L = BOT_LEVELS[level] || BOT_LEVELS.normal, ai = b.ai, map = world.map;
  const inp = {mx: 0, jet: false, aim: ai.aim, fire: false, reload: false, swap: false, nade: false, melee: false};
  const enemy = q => q !== b && q.alive && (!world.tdm || q.team !== b.team);
  ai.think -= dt; ai.react -= dt; ai.nadeCd -= dt; ai.strafeT -= dt; ai.errT -= dt; ai.hopT -= dt;

  if (ai.think <= 0) {
    ai.think = 0.22 + Math.random() * 0.08;
    // cible visible la plus proche
    let best = null, bd = 1100 * 1100;
    for (const q of world.pawns) {
      if (!enemy(q)) continue;
      const d = dist2(b.x, b.y, q.x, q.y);
      const bonus = q === ai.target ? 0.6 : 1;
      if (d * bonus < bd && canSee(map, b.x, b.y - 10, q.x, q.y - 10)) { bd = d * bonus; best = q; }
    }
    if (best !== ai.target) {
      if (best && !ai.target) ai.react = L.react * (0.7 + Math.random() * 0.6);
      ai.target = best;
    }
    // but du déplacement
    let goal = null;
    const W = WEAPONS[curWeapon(b)];
    if (ai.target) {
      const d = Math.sqrt(dist2(b.x, b.y, ai.target.x, ai.target.y));
      const keep = (W.pellets ? 170 : W.zoom ? 520 : W.explosive ? 380 : 300) * L.keep;
      if (d > keep) goal = ai.target;
    } else {
      const free = world.pickups.filter(k => k.on && (k.kind === 'w' ? !b.w[0] : b.hp < 50));
      let pk = null, pd = 1000 * 1000;
      for (const k of free) { const d = dist2(b.x, b.y, k.x, k.y); if (d < pd) { pd = d; pk = k; } }
      if (pk) goal = pk;
      else {
        let near = null, nd = Infinity;
        for (const q of world.pawns) if (enemy(q)) { const d = dist2(b.x, b.y, q.x, q.y); if (d < nd) { nd = d; near = q; } }
        goal = near || world.pickups[(b.id * 7 + Math.floor(Date.now() / 9000)) % Math.max(1, world.pickups.length)];
      }
    }
    ai.repath -= ai.think;
    if (goal) {
      const key = Math.floor(goal.x / TILE / 2) + ',' + Math.floor(goal.y / TILE / 2);
      if (key !== ai.goalKey || ai.repath <= 0 || !ai.path) {
        ai.goalKey = key;
        ai.repath = 1 + Math.random() * 0.5;
        ai.path = findPath(map, b.x, b.y, goal.x, goal.y);
        ai.pi = 0;
      }
    } else ai.path = null;
    // reload au calme
    const am = b.am[b.cur];
    if (!ai.target && am[0] < WEAPONS[curWeapon(b)].mag * 0.5 && am[1] !== 0) inp.reload = true;
    if (b.w[0] && b.cur !== 0 && b.am[0][0] + b.am[0][1] > 0) inp.swap = true;
    // bloqué ?
    if (Math.abs(b.x - ai.lx) + Math.abs(b.y - ai.ly) < 6 && ai.path && ai.path.length) ai.stuckT += ai.think; else ai.stuckT = 0;
    ai.lx = b.x; ai.ly = b.y;
    if (ai.stuckT > 1.2) { ai.unstuck = 0.6; ai.stuckT = 0; ai.strafe = Math.random() < 0.5 ? -1 : 1; ai.path = null; ai.repath = 0; }
  }

  // déplacement le long du chemin
  let desiredVy = 300;
  if (ai.unstuck > 0) {
    ai.unstuck -= dt;
    inp.mx = ai.strafe;
    desiredVy = -300;
  } else if (ai.path && ai.pi < ai.path.length) {
    let wp = ai.path[ai.pi];
    if (Math.abs(wp.x - b.x) < 10 && Math.abs(wp.y - b.y) < 18) { ai.pi++; wp = ai.path[ai.pi]; }
    if (wp) {
      const dx = wp.x - b.x, dy = wp.y - b.y;
      inp.mx = Math.abs(dx) > 5 ? clamp(dx / 40, -1, 1) : 0;
      desiredVy = clamp(dy * 4, -380, 500);
      if (Math.abs(dy) < 12 && !b.ground) desiredVy = Math.min(desiredVy, 60);
      if (b.ground && Math.abs(dx) > 8 && Math.abs(b.vx) < 30 && map.boxSolid(b.x + Math.sign(dx) * (PW / 2 + 4) - 2, b.y - PH / 2, b.x + Math.sign(dx) * (PW / 2 + 4) + 2, b.y + PH / 2 - 2)) desiredVy = -300;
    }
  }

  // combat
  const T = ai.target;
  if (T && T.alive) {
    const W = WEAPONS[curWeapon(b)];
    const s = shoulder(b);
    const d = Math.hypot(T.x - s.x, T.y - 7 - s.y);
    const lead = L.lead * d / W.speed;
    let want = Math.atan2(T.y - 7 + (T.vy || 0) * lead * 0.5 - s.y, T.x + (T.vx || 0) * lead - s.x);
    if (ai.errT <= 0) { ai.errTo = (Math.random() - 0.5) * 2 * L.err; ai.errT = 0.25 + Math.random() * 0.3; }
    ai.err += (ai.errTo - ai.err) * Math.min(1, dt * 6);
    want += ai.err;
    const diff = angDiff(ai.aim, want);
    ai.aim += clamp(diff, -L.turn * dt, L.turn * dt);
    const tol = W.zoom || W.explosive ? 0.09 : 0.22;
    if (ai.react <= 0 && Math.abs(diff) < tol && d < W.range * 0.92) inp.fire = true;
    if (d < MELEE.range + 8 && b.mcd <= 0) inp.melee = true;
    if (!ai.path || ai.pi >= (ai.path ? ai.path.length : 0)) {
      // esquive sur place
      if (ai.strafeT <= 0) { ai.strafe = Math.random() < 0.5 ? -1 : 1; ai.strafeT = 0.5 + Math.random() * 0.9; }
      inp.mx = ai.strafe * 0.8;
      desiredVy = ai.hopT > 0 ? -250 : (b.ground ? 0 : 80);
      if (ai.hopT < -1.5 && Math.random() < 0.02) ai.hopT = 0.35;
    }
    if (ai.nadeCd <= 0 && b.nades > 0 && d > 140 && d < 470 && ai.react <= 0) {
      ai.nadeCd = 5 + Math.random() * 5;
      if (Math.random() < L.nade * 2) { inp.nade = true; inp.aim = Math.atan2(T.y - s.y - d * 0.35, T.x - s.x); return finishBot(b, inp, desiredVy, ai); }
    }
    inp.aim = ai.aim;
  } else {
    const look = Math.atan2(0, inp.mx || b.face);
    ai.aim = lerpAng(ai.aim, inp.mx ? look : ai.aim, Math.min(1, dt * 4));
    inp.aim = ai.aim;
  }
  return finishBot(b, inp, desiredVy, ai);
}

function finishBot(b, inp, desiredVy, ai) {
  if (b.fuel < 0.1) ai.jetLock = true;
  if (b.fuel > 0.45) ai.jetLock = false;
  inp.jet = !ai.jetLock && b.vy > desiredVy;
  return inp;
}

if (typeof module !== 'undefined') module.exports = {PROTO, TILE, PW, PH, PHYS, WEAPONS, WEAPON_IDS, MAPS, MAP_IDS, GameMap, rayHit, segBox, makePawn, resetLoadout, giveWeapon, stepPawn, stepWeapon, makeShots, stepShot, findPath, navCell, botThink, newBrain, blastHits, makeGrenade, stepGrenade};
