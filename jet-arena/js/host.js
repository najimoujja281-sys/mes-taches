'use strict';
// Jet Arena : la partie elle-même, sur le téléphone qui héberge (ou en solo).
// Décide de la vie, des morts, des scores, des objets et fait jouer les robots.
// Chaque joueur calcule lui-même son déplacement et ses tirs, puis annonce ses touches à l'hôte.

const ROBOT_ID = 1000;

class HostSim {
  // cfg : {map, mode: 'ffa'|'tdm', time (s), limit (éliminations), level, players: [{id, name, team, color, kind: 'local'|'remote'|'bot'}]}
  // net : {send(id, msg), bcast(msg, saufId)}
  constructor(cfg, net) {
    this.cfg = cfg;
    this.net = net;
    this.map = new GameMap(cfg.map);
    this.tdm = cfg.mode === 'tdm';
    this.pawns = new Map();
    this.list = [];
    this.proj = [];
    this.nades = [];
    this.gid = 1;
    this.timeLeft = cfg.time;
    this.state = 'play';
    this.teamScore = [0, 0];
    this.tick = 0;
    this.clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    this.pickups = this.map.pickups.map((k, i) => ({x: k.x, y: k.y, kind: k.kind, i, on: true, t: 0, w: k.kind === 'w' ? pick(PICKUP_WEAPONS) : null}));
    cfg.players.forEach((p, i) => this.addPawn(p, 0.4 + i * 0.12));
  }

  get pawnList() {
    return this.list;
  }

  addPawn(info, delay = 1) {
    if (this.pawns.has(info.id)) return this.pawns.get(info.id);
    const p = makePawn(info.id, info.name, this.tdm ? info.team : -1, info.color);
    p.kind = info.kind;
    p.respawn = delay;
    p.regenT = 0;
    p.lastSt = 0;
    if (p.kind === 'bot') p.ai = newBrain();
    this.pawns.set(p.id, p);
    this.list = [...this.pawns.values()];
    return p;
  }

  removePawn(id) {
    if (!this.pawns.delete(id)) return;
    this.list = [...this.pawns.values()];
    this.net.bcast({t: 'gone', id});
  }

  roster() {
    return this.list.map(p => ({id: p.id, name: p.name, team: p.team, color: p.color, bot: p.kind === 'bot', k: p.kills, d: p.deaths}));
  }

  startMsg() {
    return {t: 'start', map: this.cfg.map, mode: this.cfg.mode, time: this.timeLeft, limit: this.cfg.limit, players: this.roster(),
      pk: this.pickups.map(k => [k.on ? 1 : 0, k.w]), ts: this.teamScore, T: this.clock()};
  }

  // Envoie la partie en cours à un joueur qui arrive.
  join(info) {
    const p = this.addPawn(info, 1.2);
    this.net.bcast({t: 'ros', players: this.roster()}, info.id);
    this.net.send(info.id, this.startMsg());
    return p;
  }

  pickSpawn(p) {
    const sp = this.tdm ? this.map.spawns[p.team] : this.ffaSpawns || (this.ffaSpawns = [...this.map.spawns[0], ...this.map.spawns[1],
      ...this.map.pickups.map(k => ({x: k.x, y: (Math.floor(k.y / TILE) + 1) * TILE - PH / 2 - 0.05}))]);
    let best = sp[0], bs = -Infinity;
    for (const s of sp) {
      let near = Infinity;
      for (const q of this.list) if (q !== p && q.alive && (!this.tdm || q.team !== p.team)) near = Math.min(near, Math.hypot(q.x - s.x, q.y - s.y));
      const score = Math.min(near, 1500) + Math.random() * 250;
      if (score > bs) { bs = score; best = s; }
    }
    return {x: best.x + (Math.random() - 0.5) * 24, y: best.y};
  }

  spawn(p) {
    const s = this.pickSpawn(p);
    p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0;
    p.hp = MAX_HP; p.alive = true; p.prot = PROTECT; p.regenT = 0;
    const prim = pick(START_WEAPONS);
    resetLoadout(p, prim);
    p.aim = p.x < this.map.pw / 2 ? 0 : Math.PI;
    if (p.ai) p.ai = newBrain();
    this.net.bcast({t: 'spawn', id: p.id, x: Math.round(p.x), y: Math.round(p.y), w: prim});
  }

  // ------------------------------------------------------------ messages des joueurs

  onMsg(id, m) {
    const p = this.pawns.get(id);
    if (!p || !m || typeof m !== 'object') return;
    switch (m.t) {
      case 'st':
        if (!p.alive) return;
        if (isFinite(m.x) && isFinite(m.y)) { p.x = clamp(+m.x, 0, this.map.pw); p.y = clamp(+m.y, 0, this.map.ph); }
        p.vx = +m.vx || 0; p.vy = +m.vy || 0; p.aim = +m.a || 0; p.face = Math.cos(p.aim) >= 0 ? 1 : -1;
        p.jet = !!(m.f & 1); p.reloading = !!(m.f & 8); p.ground = !!(m.f & 16);
        if (WEAPON_IDS[m.w]) p.wid = WEAPON_IDS[m.w];
        p.lastSt = this.clock();
        break;
      case 'sh':
        if (p.alive && WEAPONS[m.w]) this.net.bcast({t: 'sh', o: id, x: Math.round(m.x), y: Math.round(m.y), a: +m.a, w: m.w, s: m.s >>> 0}, id);
        break;
      case 'hit':
        if (p.alive || m.w === 'nade' || m.w === 'rocket') this.damage(m.v, clamp(+m.d || 0, 0, 200), id, m.w);
        break;
      case 'gr':
        this.net.bcast({t: 'gr', o: id, g: m.g, x: Math.round(m.x), y: Math.round(m.y), vx: Math.round(m.vx), vy: Math.round(m.vy)}, id);
        break;
      case 'bm':
        this.net.bcast({t: 'bm', o: id, g: m.g, x: Math.round(m.x), y: Math.round(m.y), w: m.w === 'rocket' ? 'rocket' : 'nade'}, id);
        for (const b of this.list) if (b.kind === 'bot' && b.alive) knockback(b, m.x, m.y, m.w === 'rocket' ? WEAPONS.rocket.radius : GRENADE.radius);
        break;
      case 'ml':
        this.net.bcast({t: 'ml', o: id}, id);
        break;
      case 'take':
        this.take(p, m.i | 0);
        break;
    }
  }

  take(p, i) {
    const k = this.pickups[i];
    if (!k || !k.on || !p.alive) return;
    if (Math.abs(p.x - k.x) > 48 || Math.abs(p.y - k.y) > 60) return;
    k.on = false;
    k.t = k.kind === 'w' ? 12 : 20;
    if (k.kind === 'h') { p.hp = Math.min(MAX_HP, p.hp + 50); p.nades = Math.min(GRENADE.max, p.nades + 1); }
    else if (p.kind === 'bot') giveWeapon(p, k.w);
    this.net.bcast({t: 'pk', i, on: 0, by: p.id, w: k.w, kind: k.kind});
  }

  // ------------------------------------------------------------ dégâts et scores

  damage(vid, dmg, aid, w) {
    const v = this.pawns.get(vid), a = this.pawns.get(aid);
    if (!v || !v.alive || v.prot > 0 || this.state !== 'play' || !(dmg > 0)) return;
    if (a && a !== v && this.tdm && a.team === v.team) return;
    v.hp -= dmg;
    v.regenT = 0;
    if (v.kind === 'bot' && a && a !== v && v.ai && !v.ai.target) v.ai.think = 0;
    if (v.hp <= 0) this.kill(v, a, w);
  }

  kill(v, a, w) {
    v.alive = false; v.hp = 0; v.deaths++; v.respawn = RESPAWN;
    if (a && a !== v) {
      a.kills++;
      if (this.tdm) this.teamScore[a.team]++;
    } else {
      v.kills = Math.max(0, v.kills - 1);
    }
    this.net.bcast({t: 'die', v: v.id, k: a ? a.id : -1, w: w || 'pistol', x: Math.round(v.x), y: Math.round(v.y)});
    this.net.bcast({t: 'sc', s: this.list.map(p => [p.id, p.kills, p.deaths]), ts: this.teamScore});
    const lim = this.cfg.limit;
    if (lim > 0) {
      if (this.tdm ? Math.max(...this.teamScore) >= lim : this.list.some(p => p.kills >= lim)) this.end();
    }
  }

  ranking() {
    return [...this.list].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map(p => [p.id, p.kills, p.deaths]);
  }

  end() {
    if (this.state !== 'play') return;
    this.state = 'end';
    const rank = this.ranking();
    let win;
    if (this.tdm) win = this.teamScore[0] === this.teamScore[1] ? -1 : (this.teamScore[0] > this.teamScore[1] ? 0 : 1);
    else win = rank.length ? rank[0][0] : -1;
    this.net.bcast({t: 'end', rank, ts: this.teamScore, win, players: this.roster()});
  }

  // ------------------------------------------------------------ boucle

  step(dt) {
    if (this.state !== 'play') return;
    this.tick++;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.end(); return; }
    const world = {map: this.map, pawns: this.list, pickups: this.pickups, tdm: this.tdm};
    for (const p of this.list) {
      if (!p.alive) {
        p.respawn -= dt;
        if (p.respawn <= 0) this.spawn(p);
        continue;
      }
      if (p.prot > 0) p.prot -= dt;
      p.regenT += dt;
      if (p.regenT > 4 && p.hp < MAX_HP) p.hp = Math.min(MAX_HP, p.hp + 16 * dt);
      if (p.kind === 'bot') this.stepBot(p, world, dt);
    }
    this.stepShots(dt);
    for (const k of this.pickups) {
      if (!k.on && (k.t -= dt) <= 0) {
        k.on = true;
        if (k.kind === 'w') k.w = pick(PICKUP_WEAPONS);
        this.net.bcast({t: 'pk', i: k.i, on: 1, w: k.w, kind: k.kind});
      }
    }
    const snap = this.snapshot();
    this.net.send(0, snap);
    if (this.tick % 2 === 0) this.net.bcast(snap, 0);
  }

  stepBot(b, world, dt) {
    const inp = botThink(b, world, dt, this.cfg.level);
    stepPawn(b, inp, this.map, dt);
    b.wid = curWeapon(b);
    b.reloading = b.rl > 0;
    stepWeapon(b, inp, dt, (x, y, a, w, s) => {
      for (const pr of makeShots(x, y, a, w, s, b.id, b.team, true)) this.proj.push(pr);
      this.net.bcast({t: 'sh', o: b.id, x: Math.round(x), y: Math.round(y), a: Math.round(a * 1000) / 1000, w, s});
    });
    if (inp.nade && b.nades > 0) {
      b.nades--;
      const g = makeGrenade(b, this.gid++, true);
      this.nades.push(g);
      this.net.bcast({t: 'gr', o: b.id, g: g.gid, x: Math.round(g.x), y: Math.round(g.y), vx: Math.round(g.vx), vy: Math.round(g.vy)});
    }
    if (inp.melee && b.mcd <= 0) {
      b.mcd = MELEE.cd; b.melee = 0.25;
      this.net.bcast({t: 'ml', o: b.id});
      for (const q of meleeHits(b, this.list.filter(q => q.alive))) this.damage(q.id, MELEE.dmg, b.id, 'melee');
    }
    // objets
    for (const k of this.pickups) {
      if (!k.on || Math.abs(b.x - k.x) > 22 || Math.abs(b.y - k.y) > 30) continue;
      if (k.kind === 'h' ? b.hp < MAX_HP : (!b.w[0] || b.w[0] === k.w || (b.am[0][0] + b.am[0][1] === 0))) this.take(b, k.i);
    }
  }

  stepShots(dt) {
    const alive = this.list.filter(p => p.alive);
    for (const pr of this.proj) {
      const hit = stepShot(pr, dt, this.map, alive);
      if (!hit) continue;
      if (WEAPONS[pr.w].explosive) this.blast(hit.x - pr.vx * 0.004, hit.y - pr.vy * 0.004, 'rocket', pr.o, 0);
      else if (hit.p) this.damage(hit.p.id, shotDamage(pr), pr.o, pr.w);
    }
    this.proj = this.proj.filter(p => !p.dead);
    for (const g of this.nades) {
      if (stepGrenade(g, dt, this.map)) {
        g.dead = true;
        this.blast(g.x, g.y, 'nade', g.o, g.gid);
      }
    }
    this.nades = this.nades.filter(g => !g.dead);
  }

  blast(x, y, w, owner, gid) {
    const rocket = w === 'rocket';
    const R = rocket ? WEAPONS.rocket.radius : GRENADE.radius, D = rocket ? WEAPONS.rocket.dmg : GRENADE.dmg;
    const alive = this.list.filter(p => p.alive);
    this.net.bcast({t: 'bm', o: owner, g: gid, x: Math.round(x), y: Math.round(y), w});
    for (const h of blastHits(this.map, x, y, R, D, alive, owner)) {
      if (h.p.kind === 'bot') knockback(h.p, x, y, R);
      this.damage(h.p.id, h.d, owner, w);
    }
  }

  snapshot() {
    const p = [];
    for (const q of this.list) {
      const f = (q.jet ? 1 : 0) | (q.alive ? 0 : 2) | (q.prot > 0 ? 4 : 0) | (q.reloading ? 8 : 0) | (q.ground ? 16 : 0) | (q.melee > 0 ? 32 : 0);
      p.push([q.id, Math.round(q.x), Math.round(q.y), Math.round(q.vx), Math.round(q.vy), Math.round(q.aim * 100) / 100, f, Math.ceil(q.hp), Math.max(0, WEAPON_IDS.indexOf(q.wid || 'pistol')), q.nades]);
    }
    return {t: 's', T: Math.round(this.clock()), tl: Math.round(this.timeLeft * 10) / 10, p};
  }
}

if (typeof module !== 'undefined') module.exports = {HostSim, ROBOT_ID};
