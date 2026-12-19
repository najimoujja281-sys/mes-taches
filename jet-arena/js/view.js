'use strict';
// Jet Arena : ce que voit chaque joueur. Fait bouger son propre personnage, affiche les autres
// (positions lissées), les tirs, les explosions, et dessine tout l'écran.

const tr = (k, ...a) => (typeof T === 'function' ? T(k, ...a) : k);

const THEMES = {
  canyon: {sky: ['#2a1640', '#b8456a', '#ffad73'], sun: '#ffe1a6', far: '#6d2f52', mid: '#983f43', rock: '#c46a40', dark: '#8c4428', cap: '#f6cc8c', capD: '#dca866', deco: '#a9583a', metal: '#7b625a', metalD: '#56423c', metalCap: '#c7ab97'},
  station: {sky: ['#05070f', '#0f1733', '#24305c'], far: '#121a36', mid: '#19234a', rock: '#3a4560', dark: '#232b40', cap: '#8294b8', capD: '#5f7093', deco: '#303a53', metal: '#56617b', metalD: '#3a4358', metalCap: '#f2b42c', stars: true, lights: '#ffcf66'},
  islands: {sky: ['#2f9be0', '#79cdf4', '#d8f5ff'], sun: '#fffbe0', far: '#8ed0b7', mid: '#5db58c', rock: '#9b6541', dark: '#6c432a', cap: '#62cc4c', capD: '#3e9d38', deco: '#865739', metal: '#8a909b', metalD: '#5f646e', metalCap: '#d1d6df', clouds: true},
};

const PART_MAX = 700;

class View {
  // start : message 'start' de l'hôte ; link.send(msg) envoie à l'hôte ; opts.local = même appareil que l'hôte
  constructor(start, myId, link, opts = {}) {
    this.myId = myId;
    this.link = link;
    this.local = !!opts.local;
    this.map = new GameMap(start.map);
    this.mode = start.mode;
    this.tdm = start.mode === 'tdm';
    this.limit = start.limit;
    this.timeLeft = start.time;
    this.teamScore = start.ts || [0, 0];
    this.theme = THEMES[this.map.theme] || THEMES.canyon;
    this.ents = new Map();
    this.setRoster(start.players);
    this.pickups = this.map.pickups.map((k, i) => ({x: k.x, y: k.y, kind: k.kind, i, on: !!(start.pk[i] && start.pk[i][0]), w: start.pk[i] && start.pk[i][1]}));
    this.me = null;
    this.deadAt = 0;
    this.killer = -1;
    this.shots = [];
    this.nades = [];
    this.parts = [];
    this.feed = [];
    this.banner = null;
    this.hitT = 0; this.hurtT = 0; this.shake = 0;
    this.inbox = [];
    this.time = 0;
    this.stT = 0;
    this.gid = 1;
    this.off = null;
    this.takeT = {};
    this.over = null;
    this.nearPick = null;
    this.cam = {x: this.map.pw / 2, y: this.map.ph / 2, s: 1, init: false};
    this.lastHp = MAX_HP;
    this.bg = makeBackdrop(this.map.theme);
    this.delay = this.local ? 0.05 : 0.085;
  }

  setRoster(players) {
    const seen = new Set();
    for (const p of players) {
      seen.add(p.id);
      let e = this.ents.get(p.id);
      if (!e) {
        e = {id: p.id, buf: [], x: -999, y: -999, vx: 0, vy: 0, aim: 0, face: 1, jet: false, hp: MAX_HP, alive: false, w: 'pistol', prot: false, ground: true, walk: 0, melee: 0, k: 0, d: 0};
        this.ents.set(p.id, e);
      }
      e.name = p.name; e.team = this.tdm ? p.team : -1; e.color = p.color; e.bot = !!p.bot;
      if (p.k !== undefined) { e.k = p.k; e.d = p.d; }
    }
    for (const id of [...this.ents.keys()]) if (!seen.has(id)) this.ents.delete(id);
  }

  get myTeam() {
    const e = this.ents.get(this.myId);
    return e ? e.team : -1;
  }

  receive(m) {
    this.inbox.push(m);
  }

  name(id) {
    const e = this.ents.get(id);
    return e ? e.name : '?';
  }

  colorOf(id) {
    const e = this.ents.get(id);
    return e ? (this.tdm ? TEAM_COLORS[e.team] : e.color) : '#ccc';
  }

  hostNow() {
    const now = performance.now();
    return this.off === null ? now : now - this.off;
  }

  // ------------------------------------------------------------ messages de l'hôte

  process(m) {
    switch (m.t) {
      case 's': {
        const now = performance.now();
        const sample = now - m.T;
        if (this.off === null || sample < this.off) this.off = sample;
        else this.off += (sample - this.off) * 0.02;
        this.timeLeft = m.tl;
        for (const r of m.p) {
          const [id, x, y, vx, vy, a, f, hp, wi, nd] = r;
          if (id === this.myId) {
            if (this.me) {
              if (hp < this.lastHp - 0.5 && this.me.alive) { this.hurtT = 0.45; Sfx.play('hurt', 0.8); }
              this.lastHp = hp;
              this.me.hp = hp;
              this.me.prot = f & 4 ? 1 : 0;
            }
            continue;
          }
          const e = this.ents.get(id);
          if (!e) continue;
          e.buf.push({t: m.T, x, y, vx, vy, a, f});
          if (e.buf.length > 40) e.buf.splice(0, e.buf.length - 40);
          e.hp = hp; e.w = WEAPON_IDS[wi] || 'pistol'; e.prot = !!(f & 4); e.nades = nd;
          if (!(f & 2) && !e.alive && e.buf.length > 1) e.alive = true;
        }
        break;
      }
      case 'spawn': {
        if (m.id === this.myId) {
          const e = this.ents.get(this.myId) || {name: '', team: -1, color: '#fff'};
          const p = makePawn(this.myId, e.name, e.team, e.color);
          p.x = m.x; p.y = m.y; p.alive = true; p.prot = PROTECT; p.hp = MAX_HP;
          p.aim = m.x < this.map.pw / 2 ? 0 : Math.PI;
          resetLoadout(p, m.w);
          this.me = p;
          this.lastHp = MAX_HP;
          this.prevX = p.x; this.prevY = p.y;
          this.killer = -1;
          Sfx.play('spawn', 0.6);
        } else {
          const e = this.ents.get(m.id);
          if (e) { e.buf = []; e.x = m.x; e.y = m.y; e.vx = e.vy = 0; e.alive = true; e.prot = true; e.hp = MAX_HP; }
        }
        this.puff(m.x, m.y, '#ffffff', 14);
        break;
      }
      case 'die': {
        this.feed.unshift({k: m.k, v: m.v, w: m.w, t: this.time});
        if (this.feed.length > 5) this.feed.length = 5;
        const col = this.colorOf(m.v);
        this.gibs(m.x, m.y, col);
        if (m.v === this.myId) {
          if (this.me) this.me.alive = false;
          this.deadAt = this.time;
          this.killer = m.k;
          Sfx.play('die');
          this.banner = {text: m.k >= 0 && m.k !== this.myId ? tr('killedBy', this.name(m.k)) : tr('selfKill'), color: '#ff6b5e', t: this.time};
        } else {
          const e = this.ents.get(m.v);
          if (e) e.alive = false;
          if (m.k === this.myId) {
            Sfx.play('kill');
            this.banner = {text: tr('youKilled', this.name(m.v)), color: '#7dff9b', t: this.time};
          }
          const cam = this.cam;
          Sfx.play('die', 0.4 * this.near(m.x, m.y));
          void cam;
        }
        break;
      }
      case 'sc':
        for (const [id, k, d] of m.s) { const e = this.ents.get(id); if (e) { e.k = k; e.d = d; } }
        this.teamScore = m.ts;
        break;
      case 'sh': {
        const e = this.ents.get(m.o);
        let x = m.x, y = m.y;
        if (e && e.alive && e.x > -900 && Math.hypot(e.x - x, e.y - 7 - y) < 120) { x = e.x; y = e.y - 7; }
        const team = e ? e.team : -1;
        for (const s of makeShots(x, y, m.a, m.w, m.s, m.o, team, false)) this.shots.push(s);
        this.muzzle(x, y, m.a, m.w);
        Sfx.play(m.w, 0.75 * this.near(x, y));
        break;
      }
      case 'gr': {
        const e = this.ents.get(m.o);
        this.nades.push({x: m.x, y: m.y, vx: m.vx, vy: m.vy, t: GRENADE.fuse, o: m.o, tm: e ? e.team : -1, gid: m.g, auth: false, dead: false});
        Sfx.play('nade', this.near(m.x, m.y));
        break;
      }
      case 'bm': {
        if (m.w === 'nade') { for (const g of this.nades) if (!g.auth && g.o === m.o && g.gid === m.g) g.dead = true; }
        else {
          let best = null, bd = 400 * 400;
          for (const s of this.shots) if (!s.auth && s.o === m.o && s.w === 'rocket') { const d = dist2(s.x, s.y, m.x, m.y); if (d < bd) { bd = d; best = s; } }
          if (best) best.dead = true;
        }
        this.boom(m.x, m.y, m.w === 'rocket' ? WEAPONS.rocket.radius : GRENADE.radius);
        if (this.me && this.me.alive) knockback(this.me, m.x, m.y, m.w === 'rocket' ? WEAPONS.rocket.radius : GRENADE.radius);
        break;
      }
      case 'ml': {
        const e = this.ents.get(m.o);
        if (e) { e.melee = 0.25; Sfx.play('melee', 0.7 * this.near(e.x, e.y)); }
        break;
      }
      case 'pk': {
        const k = this.pickups[m.i];
        if (!k) break;
        k.on = !!m.on;
        k.w = m.w;
        if (!m.on && m.by === this.myId && this.me) {
          if (m.kind === 'w') giveWeapon(this.me, m.w);
          else this.me.nades = Math.min(GRENADE.max, this.me.nades + 1);
          Sfx.play('pick');
          this.sparkle(k.x, k.y);
        } else if (m.on) this.sparkle(k.x, k.y);
        break;
      }
      case 'ros':
        this.setRoster(m.players);
        break;
      case 'gone':
        this.ents.delete(m.id);
        break;
      case 'end':
        this.over = m;
        if (m.players) this.setRoster(m.players);
        for (const [id, k, d] of m.rank) { const e = this.ents.get(id); if (e) { e.k = k; e.d = d; } }
        this.teamScore = m.ts;
        break;
    }
  }

  near(x, y) {
    const c = this.cam;
    return clamp(1 - Math.hypot(x - c.x, y - c.y) / 1400, 0, 1);
  }

  // ------------------------------------------------------------ boucle

  step(dt, inp) {
    for (let i = 0; i < this.inbox.length; i++) this.process(this.inbox[i]);
    this.inbox.length = 0;
    this.time += dt;
    const me = this.me;
    this.prevX = me ? me.x : 0;
    this.prevY = me ? me.y : 0;
    if (me && me.alive && !this.over) this.stepMe(me, inp, dt);
    else Sfx.jet(0);
    this.interpolate();
    this.stepShots(dt);
    this.stepParts(dt);
    if (this.hitT > 0) this.hitT -= dt;
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
    for (const e of this.ents.values()) if (e.melee > 0) e.melee -= dt;
  }

  enemies() {
    const out = [];
    for (const e of this.ents.values()) if (e.alive && e.id !== this.myId && e.x > -900 && (!this.tdm || e.team !== this.myTeam)) out.push(e);
    return out;
  }

  stepMe(me, inp, dt) {
    if (me.prot > 0) me.prot -= dt;
    stepPawn(me, inp, this.map, dt);
    const wasRl = me.rl > 0;
    stepWeapon(me, inp, dt, (x, y, a, w, s) => {
      const tm = this.tdm ? me.team : -1;
      for (const pr of makeShots(x, y, a, w, s, me.id, tm, true)) this.shots.push(pr);
      this.link.send({t: 'sh', x: Math.round(x), y: Math.round(y), a: Math.round(a * 1000) / 1000, w, s});
      this.muzzle(x, y, a, w);
      Sfx.play(w, 0.9);
      if (w === 'sniper' || w === 'shotgun' || w === 'rocket') this.shake = Math.max(this.shake, w === 'shotgun' ? 3 : 4);
    });
    if (!wasRl && me.rl > 0) Sfx.play('reload', 0.8);
    if (inp.fire && me.rl <= 0 && me.am[me.cur][0] === 0 && me.am[me.cur][1] === 0 && Math.random() < 0.1) Sfx.play('empty');
    if (inp.nade && me.nades > 0) {
      me.nades--;
      const g = makeGrenade(me, this.gid++, true);
      this.nades.push(g);
      this.link.send({t: 'gr', g: g.gid, x: Math.round(g.x), y: Math.round(g.y), vx: Math.round(g.vx), vy: Math.round(g.vy)});
      Sfx.play('nade');
    }
    if (inp.melee && me.mcd <= 0) {
      me.mcd = MELEE.cd;
      me.melee = 0.25;
      this.link.send({t: 'ml'});
      Sfx.play('melee');
      for (const q of meleeHits(me, this.enemies())) {
        this.link.send({t: 'hit', v: q.id, d: MELEE.dmg, w: 'melee'});
        this.hitMark(q.x, q.y - 6, q);
      }
    }
    // objets au sol
    this.nearPick = null;
    for (const k of this.pickups) {
      if (!k.on || Math.abs(me.x - k.x) > 22 || Math.abs(me.y - k.y) > 30) continue;
      const last = this.takeT[k.i] || 0;
      if (this.time - last < 0.6) continue;
      let auto;
      if (k.kind === 'h') auto = me.hp < MAX_HP || me.nades < GRENADE.max;
      else auto = !me.w[0] || me.w[0] === k.w || me.am[0][0] + me.am[0][1] === 0;
      if (auto || inp.take) { this.takeT[k.i] = this.time; this.link.send({t: 'take', i: k.i}); }
      else if (k.kind === 'w') this.nearPick = k;
    }
    // envoi de l'état
    this.stT += dt;
    if (this.local || this.stT >= 1 / 30 - 1e-6) {
      this.stT = 0;
      const f = (me.jet ? 1 : 0) | (me.rl > 0 ? 8 : 0) | (me.ground ? 16 : 0);
      this.link.send({t: 'st', x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, vx: Math.round(me.vx), vy: Math.round(me.vy), a: Math.round(me.aim * 100) / 100, f, w: WEAPON_IDS.indexOf(curWeapon(me))});
    }
    Sfx.jet(me.jet ? 1 : 0);
    if (me.jet && Math.random() < 0.7) this.jetSmoke(me);
  }

  interpolate() {
    const rt = this.hostNow() - this.delay * 1000;
    for (const e of this.ents.values()) {
      if (e.id === this.myId) continue;
      const b = e.buf;
      if (!b.length) continue;
      let i = b.length - 1;
      while (i > 0 && b[i - 1].t > rt) i--;
      let s;
      if (rt >= b[b.length - 1].t) {
        const l = b[b.length - 1], ex = clamp((rt - l.t) / 1000, 0, 0.12);
        s = {x: l.x + l.vx * ex, y: l.y + l.vy * ex, a: l.a, f: l.f, vx: l.vx, vy: l.vy};
      } else if (i === 0) {
        s = b[0];
      } else {
        const a = b[i - 1], c = b[i], k = (rt - a.t) / Math.max(1, c.t - a.t);
        s = {x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, a: lerpAng(a.a, c.a, k), f: c.f, vx: c.vx, vy: c.vy};
      }
      if (e.alive && Math.abs(s.x - e.x) > 0.01) e.walk += Math.abs(s.x - e.x) * 0.055;
      e.x = s.x; e.y = s.y; e.vx = s.vx; e.vy = s.vy; e.aim = s.a; e.face = Math.cos(s.a) >= 0 ? 1 : -1;
      e.jet = !!(s.f & 1); e.ground = !!(s.f & 16); e.reloading = !!(s.f & 8);
      if (e.alive && e.jet && Math.random() < 0.5) this.jetSmoke(e);
    }
  }

  stepShots(dt) {
    const enemies = this.enemies();
    const all = [];
    for (const e of this.ents.values()) if (e.alive && e.id !== this.myId && e.x > -900) all.push(e);
    if (this.me && this.me.alive) all.push(this.me);
    for (const s of this.shots) {
      if (s.dead) continue;
      const hit = stepShot(s, dt, this.map, s.auth ? enemies : all);
      if (!hit) continue;
      const W = WEAPONS[s.w];
      if (W.explosive) {
        if (s.auth) this.ownBlast(hit.x - s.vx * 0.004, hit.y - s.vy * 0.004, 'rocket', 0);
      } else if (hit.p) {
        this.bits(hit.x, hit.y, s.vx, s.vy, hit.p === this.me ? this.me.color : this.colorOf(hit.p.id));
        if (s.auth) {
          this.link.send({t: 'hit', v: hit.p.id, d: shotDamage(s), w: s.w});
          this.hitMark(hit.x, hit.y, hit.p);
        }
      } else this.sparks(hit.x, hit.y, s.vx, s.vy);
    }
    this.shots = this.shots.filter(s => !s.dead);
    for (const g of this.nades) {
      if (g.dead) continue;
      const done = stepGrenade(g, dt, this.map);
      if (g.auth && done) { g.dead = true; this.ownBlast(g.x, g.y, 'nade', g.gid); }
      else if (!g.auth && g.t < -0.8) g.dead = true;
    }
    this.nades = this.nades.filter(g => !g.dead);
  }

  ownBlast(x, y, w, gid) {
    const rocket = w === 'rocket';
    const R = rocket ? WEAPONS.rocket.radius : GRENADE.radius, D = rocket ? WEAPONS.rocket.dmg : GRENADE.dmg;
    this.link.send({t: 'bm', x: Math.round(x), y: Math.round(y), w, g: gid});
    this.boom(x, y, R);
    const targets = this.enemies();
    if (this.me && this.me.alive) targets.push(this.me);
    for (const h of blastHits(this.map, x, y, R, D, targets, this.myId)) {
      this.link.send({t: 'hit', v: h.p.id, d: h.d, w});
      if (h.p !== this.me) this.hitMark(h.p.x, h.p.y, h.p);
    }
    if (this.me && this.me.alive) knockback(this.me, x, y, R);
  }

  hitMark(x, y, p) {
    this.hitT = 0.18;
    Sfx.play('hit', 0.7);
    void x; void y; void p;
  }

  // ------------------------------------------------------------ particules

  add(p) {
    if (this.parts.length >= PART_MAX) this.parts.shift();
    this.parts.push(p);
  }

  muzzle(x, y, a, w) {
    const len = WEAPONS[w].len;
    const mx = x + Math.cos(a) * len, my = y + Math.sin(a) * len;
    this.add({k: 'flash', x: mx, y: my, a, life: 0.06, max: 0.06, r: w === 'shotgun' || w === 'rocket' ? 13 : 9});
    if (w === 'rocket') for (let i = 0; i < 6; i++) this.add({k: 'smoke', x: x - Math.cos(a) * 14, y: y - Math.sin(a) * 14, vx: -Math.cos(a) * 120 + (Math.random() - 0.5) * 60, vy: -Math.sin(a) * 120 + (Math.random() - 0.5) * 60, life: 0.6, max: 0.6, r: 6, c: '#d8d2cc'});
  }

  sparks(x, y, vx, vy) {
    const a = Math.atan2(-vy, -vx);
    for (let i = 0; i < 5; i++) {
      const aa = a + (Math.random() - 0.5) * 1.8, sp = 80 + Math.random() * 220;
      this.add({k: 'spark', x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: 0.25, max: 0.25, c: '#ffe08a', g: 600});
    }
    this.add({k: 'smoke', x, y, vx: 0, vy: -20, life: 0.4, max: 0.4, r: 4, c: '#cfc6bd'});
  }

  bits(x, y, vx, vy, col) {
    const a = Math.atan2(vy, vx);
    for (let i = 0; i < 5; i++) {
      const aa = a + (Math.random() - 0.5) * 1.4, sp = 60 + Math.random() * 200;
      this.add({k: 'bit', x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp - 60, life: 0.5, max: 0.5, c: col, g: 900, r: 2 + Math.random() * 2});
    }
  }

  gibs(x, y, col) {
    for (let i = 0; i < 16; i++) {
      const aa = Math.random() * Math.PI * 2, sp = 100 + Math.random() * 320;
      this.add({k: 'bit', x, y: y - 6, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp - 200, life: 1.2, max: 1.2, c: i % 3 ? col : '#2b2f3a', g: 1000, r: 3 + Math.random() * 3, bounce: true});
    }
    this.add({k: 'helmet', x, y: y - 16, vx: (Math.random() - 0.5) * 200, vy: -380, life: 1.4, max: 1.4, c: col, g: 1100, rot: 0, vr: (Math.random() - 0.5) * 18, bounce: true});
    this.puff(x, y, '#ffffff', 8);
  }

  puff(x, y, c, n) {
    for (let i = 0; i < n; i++) {
      const aa = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 90;
      this.add({k: 'smoke', x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: 0.5, max: 0.5, r: 5 + Math.random() * 4, c});
    }
  }

  sparkle(x, y) {
    for (let i = 0; i < 10; i++) {
      const aa = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 80;
      this.add({k: 'spark', x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp - 40, life: 0.5, max: 0.5, c: '#fff6c2', g: 100});
    }
  }

  jetSmoke(p) {
    this.add({k: 'smoke', x: p.x - p.face * 10 + (Math.random() - 0.5) * 4, y: p.y + 10, vx: (Math.random() - 0.5) * 40, vy: 160 + Math.random() * 80, life: 0.35, max: 0.35, r: 3 + Math.random() * 3, c: '#e9e2da'});
  }

  boom(x, y, R) {
    this.add({k: 'boom', x, y, life: 0.35, max: 0.35, r: R});
    this.add({k: 'ring', x, y, life: 0.3, max: 0.3, r: R});
    for (let i = 0; i < 22; i++) {
      const aa = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 200;
      this.add({k: 'smoke', x: x + Math.cos(aa) * 10, y: y + Math.sin(aa) * 10, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp - 40, life: 0.9 + Math.random() * 0.5, max: 1.4, r: 8 + Math.random() * 10, c: i % 2 ? '#5b524c' : '#8a7f76'});
    }
    for (let i = 0; i < 16; i++) {
      const aa = Math.random() * Math.PI * 2, sp = 200 + Math.random() * 400;
      this.add({k: 'spark', x, y, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: 0.5, max: 0.5, c: i % 2 ? '#ffd166' : '#ff7b3a', g: 700});
    }
    const n = this.near(x, y);
    this.shake = Math.max(this.shake, 12 * n);
    Sfx.play('boom', n);
  }

  stepParts(dt) {
    const map = this.map;
    for (const p of this.parts) {
      p.life -= dt;
      if (p.vx !== undefined) {
        if (p.g) p.vy += p.g * dt;
        if (p.k === 'smoke') { p.vx *= 1 - dt * 2; p.vy = p.vy * (1 - dt * 2) - 30 * dt; }
        const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
        if (p.bounce && map.solidAt(nx, ny)) {
          if (map.solidAt(nx, p.y)) p.vx *= -0.4; else p.vy *= -0.35;
          p.vx *= 0.8;
        } else { p.x = nx; p.y = ny; }
        if (p.vr) p.rot += p.vr * dt;
      }
    }
    this.parts = this.parts.filter(p => p.life > 0);
  }

  // ------------------------------------------------------------ dessin

  camTarget() {
    const me = this.me;
    if (me && me.alive) return {x: me.x + Math.cos(me.aim) * 70, y: me.y + Math.sin(me.aim) * 45};
    const k = this.ents.get(this.killer);
    if (k && k.alive && k.x > -900 && this.time - this.deadAt > 0.8) return {x: k.x, y: k.y};
    if (me) return {x: me.x, y: me.y};
    for (const e of this.ents.values()) if (e.alive && e.x > -900) return {x: e.x, y: e.y};
    return {x: this.map.pw / 2, y: this.map.ph / 2};
  }

  render(ctx, W, H, dpr, alpha, fdt) {
    const map = this.map, th = this.theme, cam = this.cam;
    const me = this.me;
    const zoom = me && me.alive && WEAPONS[curWeapon(me)].zoom ? 1 / WEAPONS[curWeapon(me)].zoom : 1;
    const targetS = Math.min(H / 540, W / 880) * zoom;
    cam.s = cam.init ? cam.s + (targetS - cam.s) * Math.min(1, fdt * 5) : targetS;
    const t = this.camTarget();
    if (!cam.init) { cam.x = t.x; cam.y = t.y; cam.init = true; }
    const k = Math.min(1, fdt * 7);
    cam.x += (t.x - cam.x) * k;
    cam.y += (t.y - cam.y) * k;
    const hw = W / 2 / cam.s, hh = H / 2 / cam.s;
    // la caméra peut dépasser un peu les bords pour que le joueur ne soit pas caché par les boutons
    const MX = 170, MY = 50;
    cam.x = map.pw + MX * 2 > hw * 2 ? clamp(cam.x, hw - MX, map.pw + MX - hw) : map.pw / 2;
    cam.y = map.ph + MY * 2 > hh * 2 ? clamp(cam.y, hh - MY, map.ph + MY - hh) : map.ph / 2;
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.direction = 'ltr';
    this.bg(ctx, W, H, cam, map, this.time);

    const ox = W / 2 - cam.x * cam.s + sx, oy = H / 2 - cam.y * cam.s + sy;
    ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, dpr * ox, dpr * oy);
    const vx0 = cam.x - hw - TILE, vx1 = cam.x + hw + TILE, vy0 = cam.y - hh - TILE, vy1 = cam.y + hh + TILE;
    drawTiles(ctx, map, th, vx0, vy0, vx1, vy1);
    this.drawPickups(ctx);

    // grenades
    for (const g of this.nades) {
      ctx.fillStyle = '#2f3a2c';
      ctx.beginPath(); ctx.arc(g.x, g.y, 5, 0, 7); ctx.fill();
      ctx.fillStyle = g.t < 0.6 && Math.floor(this.time * 12) % 2 ? '#ff4040' : '#9bb26b';
      ctx.fillRect(g.x - 1.5, g.y - 7, 3, 3);
    }
    // joueurs
    for (const e of this.ents.values()) {
      if (e.id === this.myId || !e.alive || e.x < -900) continue;
      if (e.x < vx0 - 40 || e.x > vx1 + 40 || e.y < vy0 - 60 || e.y > vy1 + 60) continue;
      drawPawn(ctx, e, this.tdm ? TEAM_COLORS[e.team] : e.color, this.time, e.prot);
    }
    if (me && me.alive) {
      const rx = this.prevX + (me.x - this.prevX) * alpha, ry = this.prevY + (me.y - this.prevY) * alpha;
      const draw = Object.assign({}, me, {x: rx, y: ry, w: curWeapon(me), reloading: me.rl > 0});
      drawPawn(ctx, draw, this.tdm ? TEAM_COLORS[me.team] : me.color, this.time, me.prot > 0);
    }
    // tirs
    ctx.lineCap = 'round';
    for (const s of this.shots) {
      const trav = s.d;
      if (trav < s.skip * 0.6) continue;
      if (s.w === 'rocket') {
        const a = Math.atan2(s.vy, s.vx);
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(a);
        ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(-8, -3); ctx.lineTo(-16 - Math.random() * 8, 0); ctx.lineTo(-8, 3); ctx.fill();
        ctx.fillStyle = '#5d6b4f'; ctx.fillRect(-9, -3, 14, 6);
        ctx.fillStyle = '#e04f3a'; ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(10, 0); ctx.lineTo(5, 3); ctx.fill();
        ctx.restore();
        if (Math.random() < 0.8) this.add({k: 'smoke', x: s.x - s.vx * 0.015, y: s.y - s.vy * 0.015, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.7, max: 0.7, r: 4 + Math.random() * 3, c: '#dcd5ce'});
        continue;
      }
      const L = s.w === 'sniper' ? 0.045 : 0.022;
      ctx.strokeStyle = s.w === 'sniper' ? 'rgba(255,250,220,.95)' : 'rgba(255,233,150,.95)';
      ctx.lineWidth = s.w === 'sniper' ? 3 : s.w === 'shotgun' ? 1.8 : 2.2;
      ctx.beginPath();
      ctx.moveTo(s.x - s.vx * L, s.y - s.vy * L);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    drawParts(ctx, this.parts);
    this.drawNames(ctx);

    // interface
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawHud(ctx, W, H);
  }

  drawPickups(ctx) {
    const bob = Math.sin(this.time * 3) * 2.5;
    for (const k of this.pickups) {
      if (!k.on) continue;
      const y = k.y + bob;
      ctx.save();
      ctx.translate(k.x, y);
      ctx.fillStyle = 'rgba(255,255,220,.18)';
      ctx.beginPath(); ctx.arc(0, 0, 20, 0, 7); ctx.fill();
      if (k.kind === 'h') {
        rrect(ctx, -11, -11, 22, 22, 5); ctx.fillStyle = '#f7f7f7'; ctx.fill();
        ctx.fillStyle = '#ff4d4d'; ctx.fillRect(-3.5, -8, 7, 16); ctx.fillRect(-8, -3.5, 16, 7);
      } else {
        rrect(ctx, -16, -10, 32, 20, 5); ctx.fillStyle = 'rgba(20,24,32,.75)'; ctx.fill();
        ctx.strokeStyle = WEAPON_COLORS[k.w] || '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); ctx.scale(0.85, 0.85); ctx.translate(-14, 0); drawGun(ctx, k.w, true); ctx.restore();
      }
      ctx.restore();
    }
  }

  drawNames(ctx) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 11px system-ui,sans-serif';
    const myTeam = this.myTeam;
    for (const e of this.ents.values()) {
      if (e.id === this.myId || !e.alive || e.x < -900) continue;
      const col = this.tdm ? TEAM_COLORS[e.team] : e.color;
      const y = e.y - PH / 2 - 14;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)';
      ctx.strokeText(e.name, e.x, y);
      ctx.fillStyle = col;
      ctx.fillText(e.name, e.x, y);
      const ally = this.tdm && e.team === myTeam;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(e.x - 13, y + 3, 26, 4);
      ctx.fillStyle = ally ? '#6dff8f' : e.hp > 50 ? '#f5f5f5' : e.hp > 25 ? '#ffc04a' : '#ff5a4a';
      ctx.fillRect(e.x - 13, y + 3, 26 * clamp(e.hp / MAX_HP, 0, 1), 4);
    }
  }

  // Infos pour l'interface (touches, boutons)
  hudInfo() {
    const me = this.me;
    return {alive: !!(me && me.alive), canSwap: !!(me && me.w[0]), nades: me ? me.nades : 0, take: !!this.nearPick};
  }

  drawHud(ctx, W, H) {
    const me = this.me;
    const safeL = 12, top = 10;
    ctx.textBaseline = 'middle';
    // vie et carburant
    if (me) {
      const bw = Math.min(170, W * 0.22);
      hudPanel(ctx, safeL, top, bw + 44, 48);
      drawIcon(ctx, 'heart', safeL + 15, top + 15, 7, '#ff6b6b');
      bar(ctx, safeL + 28, top + 9, bw, 11, me.alive ? me.hp / MAX_HP : 0, me.hp > 30 ? '#4be37a' : '#ff5047');
      drawIcon(ctx, 'flame', safeL + 15, top + 34, 7, '#59c8ff');
      bar(ctx, safeL + 28, top + 28, bw, 11, me.fuel, me.fuel > 0.2 ? '#45b8ff' : '#ff9d3b');
      // grenades
      for (let i = 0; i < GRENADE.max; i++) {
        ctx.globalAlpha = i < me.nades ? 1 : 0.25;
        drawIcon(ctx, 'nade', safeL + 10 + i * 16, top + 62, 6, '#a6c46f');
      }
      ctx.globalAlpha = 1;
    }
    // temps et score
    const tl = Math.max(0, Math.ceil(this.timeLeft));
    const tt = Math.floor(tl / 60) + ':' + String(tl % 60).padStart(2, '0');
    ctx.textAlign = 'center';
    const cx = W / 2;
    if (this.tdm) {
      hudPanel(ctx, cx - 92, top, 184, 34);
      ctx.font = '800 20px system-ui,sans-serif';
      ctx.fillStyle = TEAM_COLORS[0]; ctx.fillText(this.teamScore[0], cx - 62, top + 18);
      ctx.fillStyle = TEAM_COLORS[1]; ctx.fillText(this.teamScore[1], cx + 62, top + 18);
      ctx.fillStyle = '#fff'; ctx.font = '700 16px system-ui,sans-serif'; ctx.fillText(tt, cx, top + 18);
    } else {
      hudPanel(ctx, cx - 70, top, 140, 34);
      ctx.fillStyle = '#fff'; ctx.font = '700 16px system-ui,sans-serif'; ctx.fillText(tt, cx - 26, top + 18);
      const mine = this.ents.get(this.myId);
      let lead = 0;
      for (const e of this.ents.values()) lead = Math.max(lead, e.k);
      ctx.font = '800 15px system-ui,sans-serif'; ctx.fillStyle = '#ffd35c';
      ctx.fillText((mine ? mine.k : 0) + '/' + (this.limit || lead), cx + 34, top + 18);
    }
    // arme et munitions
    if (me) {
      const wid = curWeapon(me), am = me.am[me.cur];
      const pw = 150, px = W - pw - 12;
      hudPanel(ctx, px, top, pw, 48);
      ctx.save(); ctx.translate(px + 14, top + 24); ctx.scale(1.15, 1.15); drawGun(ctx, wid, true); ctx.restore();
      ctx.textAlign = 'right';
      ctx.font = '800 19px system-ui,sans-serif';
      ctx.fillStyle = am[0] === 0 ? '#ff6b5e' : '#fff';
      ctx.fillText(String(am[0]), px + pw - 46, top + 19);
      ctx.font = '600 12px system-ui,sans-serif'; ctx.fillStyle = '#c9cfdb';
      ctx.fillText('/ ' + (am[1] < 0 ? '∞' : am[1]), px + pw - 10, top + 20);
      if (me.w[0]) {
        ctx.font = '600 10px system-ui,sans-serif'; ctx.fillStyle = '#9aa3b5';
        ctx.fillText('⇄ ' + tr('w_' + me.w[me.cur ^ 1]), px + pw - 10, top + 38);
      }
      if (me.rl > 0) {
        const W0 = WEAPONS[wid];
        bar(ctx, px + 8, top + 52, pw - 16, 5, 1 - me.rl / W0.reload, '#ffd35c');
      }
    }
    // fil des éliminations
    ctx.textAlign = 'right';
    ctx.font = '700 12px system-ui,sans-serif';
    let fy = top + 76;
    for (const f of this.feed) {
      const age = this.time - f.t;
      if (age > 6) continue;
      ctx.globalAlpha = clamp(6 - age, 0, 1);
      const vic = this.name(f.v), kil = f.k >= 0 && f.k !== f.v ? this.name(f.k) : '';
      const wv = ctx.measureText(vic).width, wk = ctx.measureText(kil).width;
      const total = wv + wk + 44;
      ctx.fillStyle = 'rgba(10,12,20,.55)';
      rrect(ctx, W - 12 - total - 8, fy - 10, total + 8, 20, 6); ctx.fill();
      ctx.fillStyle = this.colorOf(f.v); ctx.fillText(vic, W - 16, fy);
      ctx.save(); ctx.translate(W - 16 - wv - 30, fy); ctx.scale(0.55, 0.55);
      if (f.w === 'nade') drawIcon(ctx, 'nade', 14, 0, 11, '#a6c46f'); else if (f.w === 'melee') drawIcon(ctx, 'fist', 14, 0, 12, '#fff'); else drawGun(ctx, WEAPONS[f.w] ? f.w : 'pistol', true);
      ctx.restore();
      if (kil) { ctx.fillStyle = this.colorOf(f.k); ctx.fillText(kil, W - 16 - wv - 38, fy); }
      fy += 23;
    }
    ctx.globalAlpha = 1;
    // messages au centre
    ctx.textAlign = 'center';
    if (this.banner && this.time - this.banner.t < 2.2) {
      ctx.globalAlpha = clamp(2.2 - (this.time - this.banner.t), 0, 1);
      ctx.font = '800 20px system-ui,sans-serif';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.strokeText(this.banner.text, W / 2, H * 0.28);
      ctx.fillStyle = this.banner.color; ctx.fillText(this.banner.text, W / 2, H * 0.28);
      ctx.globalAlpha = 1;
    }
    if (me && !me.alive && !this.over) {
      const left = Math.max(0, Math.ceil(RESPAWN - (this.time - this.deadAt)));
      ctx.font = '700 16px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(tr('respawn', left), W / 2, H * 0.36);
    } else if (!me && !this.over) {
      ctx.font = '700 16px system-ui,sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(tr('getReady'), W / 2, H * 0.36);
    }
    if (me && me.alive) {
      const am = me.am[me.cur];
      let msg = '';
      if (me.rl > 0) msg = tr('reloading');
      else if (am[0] === 0 && am[1] === 0) msg = tr('noAmmo');
      else if (am[0] <= Math.ceil(WEAPONS[curWeapon(me)].mag * 0.2) && am[1] !== 0) msg = tr('lowAmmo');
      if (msg) {
        ctx.font = '800 14px system-ui,sans-serif'; ctx.fillStyle = me.rl > 0 ? '#ffd35c' : '#ff8a6b';
        ctx.fillText(msg, W / 2, H * 0.62);
      }
      // viseur et marque de touche
      const c = this.cam;
      const px = W / 2 + (me.x - c.x) * c.s, py = H / 2 + (me.y - 7 - c.y) * c.s;
      const R = 70 * c.s;
      const ax = px + Math.cos(me.aim) * R, ay = py + Math.sin(me.aim) * R;
      ctx.strokeStyle = this.hitT > 0 ? '#ff5d4d' : 'rgba(255,255,255,.75)';
      ctx.lineWidth = 2;
      const g = this.hitT > 0 ? 7 : 5;
      ctx.beginPath();
      ctx.moveTo(ax - g - 4, ay); ctx.lineTo(ax - g, ay); ctx.moveTo(ax + g, ay); ctx.lineTo(ax + g + 4, ay);
      ctx.moveTo(ax, ay - g - 4); ctx.lineTo(ax, ay - g); ctx.moveTo(ax, ay + g); ctx.lineTo(ax, ay + g + 4);
      ctx.stroke();
      if (this.hitT > 0) {
        ctx.beginPath();
        ctx.moveTo(ax - 9, ay - 9); ctx.lineTo(ax - 4, ay - 4); ctx.moveTo(ax + 9, ay - 9); ctx.lineTo(ax + 4, ay - 4);
        ctx.moveTo(ax - 9, ay + 9); ctx.lineTo(ax - 4, ay + 4); ctx.moveTo(ax + 9, ay + 9); ctx.lineTo(ax + 4, ay + 4);
        ctx.stroke();
      }
    }
    // dégâts reçus
    if (this.hurtT > 0 || (me && me.alive && me.hp < 30)) {
      const a = Math.max(this.hurtT > 0 ? this.hurtT * 0.9 : 0, me && me.alive && me.hp < 30 ? 0.25 + Math.sin(this.time * 6) * 0.1 : 0);
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,0,0,0)');
      g.addColorStop(1, 'rgba(200,0,0,' + clamp(a, 0, 0.6) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }
}

// ------------------------------------------------------------------ dessins

const WEAPON_COLORS = {pistol: '#cfd6e3', smg: '#7fd6ff', rifle: '#8dff9a', shotgun: '#ffcf6b', sniper: '#d39bff', rocket: '#ff7b6b'};

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hudPanel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,15,24,.55)';
  rrect(ctx, x, y, w, h, 10);
  ctx.fill();
}

function bar(ctx, x, y, w, h, v, col) {
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  rrect(ctx, x, y, w, h, h / 2); ctx.fill();
  const vw = Math.max(0, Math.min(1, v)) * w;
  if (vw > 1) { ctx.fillStyle = col; rrect(ctx, x, y, Math.max(vw, h), h, h / 2); ctx.fill(); }
}

function drawIcon(ctx, kind, x, y, r, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = col; ctx.strokeStyle = col;
  ctx.beginPath();
  if (kind === 'heart') {
    ctx.moveTo(0, r * 0.9);
    ctx.bezierCurveTo(-r * 1.6, -r * 0.2, -r * 0.7, -r * 1.3, 0, -r * 0.45);
    ctx.bezierCurveTo(r * 0.7, -r * 1.3, r * 1.6, -r * 0.2, 0, r * 0.9);
    ctx.fill();
  } else if (kind === 'flame') {
    ctx.moveTo(0, -r * 1.1);
    ctx.quadraticCurveTo(r * 1.1, 0, r * 0.6, r * 0.7);
    ctx.quadraticCurveTo(0, r * 1.2, -r * 0.6, r * 0.7);
    ctx.quadraticCurveTo(-r * 1.1, 0, 0, -r * 1.1);
    ctx.fill();
  } else if (kind === 'nade') {
    ctx.arc(0, r * 0.2, r * 0.85, 0, 7); ctx.fill();
    ctx.fillRect(-r * 0.35, -r * 1.05, r * 0.7, r * 0.5);
    ctx.lineWidth = r * 0.25; ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.8, r * 0.35, Math.PI, 0); ctx.stroke();
  } else if (kind === 'fist') {
    rrect(ctx, -r * 0.8, -r * 0.6, r * 1.6, r * 1.3, r * 0.4); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    for (let i = 0; i < 3; i++) ctx.fillRect(-r * 0.45 + i * r * 0.45, -r * 0.6, r * 0.08, r * 0.55);
  } else if (kind === 'swap') {
    ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
    ctx.moveTo(-r * 0.8, -r * 0.35); ctx.lineTo(r * 0.8, -r * 0.35); ctx.lineTo(r * 0.4, -r * 0.75);
    ctx.moveTo(r * 0.8, r * 0.35); ctx.lineTo(-r * 0.8, r * 0.35); ctx.lineTo(-r * 0.4, r * 0.75);
    ctx.stroke();
  } else if (kind === 'reload') {
    ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
    ctx.arc(0, 0, r * 0.7, -0.6, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r * 0.75, -r * 0.95); ctx.lineTo(r * 0.75, -r * 0.3); ctx.lineTo(r * 0.15, -r * 0.45); ctx.fill();
  } else if (kind === 'hand') {
    ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
    ctx.moveTo(0, -r * 0.9); ctx.lineTo(0, r * 0.3); ctx.moveTo(-r * 0.5, -r * 0.2); ctx.lineTo(0, r * 0.3); ctx.lineTo(r * 0.5, -r * 0.2);
    ctx.moveTo(-r * 0.8, r * 0.85); ctx.lineTo(r * 0.8, r * 0.85);
    ctx.stroke();
  } else if (kind === 'menu') {
    for (let i = -1; i <= 1; i++) ctx.fillRect(-r * 0.8, i * r * 0.5 - r * 0.1, r * 1.6, r * 0.2);
  } else if (kind === 'board') {
    ctx.fillRect(-r * 0.8, -r * 0.1, r * 0.45, r * 0.9); ctx.fillRect(-r * 0.22, -r * 0.8, r * 0.45, r * 1.6); ctx.fillRect(r * 0.36, r * 0.25, r * 0.45, r * 0.55);
  }
  ctx.restore();
}

// Arme dessinée le long de l'axe x, poignée à l'origine.
function drawGun(ctx, w, icon) {
  const dark = icon ? (WEAPON_COLORS[w] || '#ddd') : '#2a2f3b', mid = icon ? (WEAPON_COLORS[w] || '#ddd') : '#454c5c';
  ctx.fillStyle = dark;
  switch (w) {
    case 'pistol':
      ctx.fillRect(0, -3, 15, 5); ctx.fillStyle = mid; ctx.fillRect(1, 1, 4, 6); break;
    case 'smg':
      ctx.fillRect(-2, -3, 21, 6); ctx.fillStyle = mid; ctx.fillRect(6, 2, 4, 8); ctx.fillRect(-6, -2, 5, 4); break;
    case 'rifle':
      ctx.fillRect(-8, -3, 34, 5); ctx.fillStyle = mid; ctx.fillRect(4, 1, 4, 8); ctx.fillRect(-10, -3, 6, 7); ctx.fillRect(14, -5, 6, 2); break;
    case 'shotgun':
      ctx.fillRect(-8, -4, 32, 6); ctx.fillStyle = mid; ctx.fillRect(10, 2, 10, 3); ctx.fillRect(-10, -3, 6, 8); break;
    case 'sniper':
      ctx.fillRect(-10, -2, 44, 4); ctx.fillStyle = mid; ctx.fillRect(4, -7, 14, 4); ctx.fillRect(-12, -3, 7, 8); ctx.fillRect(2, 2, 3, 6); break;
    case 'rocket':
      ctx.fillRect(-10, -5, 38, 9); ctx.fillStyle = mid; ctx.fillRect(4, 4, 4, 6); ctx.fillRect(24, -6, 5, 11); break;
    default:
      ctx.fillRect(0, -3, 15, 5);
  }
}

function drawPawn(ctx, p, col, time, prot) {
  const f = p.face || 1;
  if (prot && Math.floor(time * 10) % 2) ctx.globalAlpha = 0.45;
  ctx.save();
  ctx.translate(p.x, p.y);
  // flamme du jetpack
  if (p.jet) {
    const fl = 10 + Math.random() * 10;
    ctx.fillStyle = '#ffcf4a';
    ctx.beginPath(); ctx.moveTo(-f * 13, 4); ctx.lineTo(-f * 9.5, 6 + fl); ctx.lineTo(-f * 6, 4); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.moveTo(-f * 12, 4); ctx.lineTo(-f * 9.5, 4 + fl * 0.55); ctx.lineTo(-f * 7, 4); ctx.fill();
  }
  // jambes
  ctx.strokeStyle = '#262a33';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  const sw = p.ground && Math.abs(p.vx) > 20 ? Math.sin(p.walk * 1.6) * 7 : 0;
  ctx.beginPath();
  if (p.ground) {
    ctx.moveTo(-3, 6); ctx.lineTo(-3 + sw, 17);
    ctx.moveTo(3, 6); ctx.lineTo(3 - sw, 17);
  } else {
    ctx.moveTo(-3, 6); ctx.lineTo(-5 - f * 2, 15);
    ctx.moveTo(3, 6); ctx.lineTo(1 - f * 3, 13);
  }
  ctx.stroke();
  // jetpack
  ctx.fillStyle = '#3c4250';
  rrect(ctx, -f * 9 - 5, -11, 10, 16, 3); ctx.fill();
  ctx.fillStyle = '#ffb02e';
  ctx.fillRect(-f * 9 - 5, -6, 10, 2.5);
  // corps
  ctx.fillStyle = col;
  rrect(ctx, -8, -12, 16, 20, 5); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(-8, 2, 16, 3);
  // tête (casque + visière)
  ctx.fillStyle = '#f0d2b4';
  ctx.beginPath(); ctx.arc(0, -16, 7.5, 0, 7); ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(0, -17.5, 8.2, Math.PI, 0); ctx.fill();
  ctx.fillStyle = shade(col, -0.25);
  ctx.fillRect(-8.5, -18, 17, 2.5);
  ctx.fillStyle = '#1d2430';
  rrect(ctx, f > 0 ? 1 : -8, -16.5, 7, 4.5, 2); ctx.fill();
  ctx.fillStyle = 'rgba(140,220,255,.9)';
  ctx.fillRect(f > 0 ? 3 : -6, -15.5, 3, 1.5);
  // bras et arme
  ctx.save();
  ctx.translate(0, -7);
  let a = p.aim || 0;
  if (p.reloading) a += f * 0.6;
  ctx.rotate(a);
  if (f < 0) ctx.scale(1, -1);
  const punch = p.melee > 0 ? Math.sin((0.25 - p.melee) / 0.25 * Math.PI) * 10 : 0;
  ctx.strokeStyle = shade(col, -0.15); ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9 + punch, 2); ctx.stroke();
  ctx.translate(7 + punch, 1);
  drawGun(ctx, p.w || p.wid || 'pistol', false);
  ctx.fillStyle = '#f0d2b4';
  ctx.beginPath(); ctx.arc(1, 1, 2.6, 0, 7); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.globalAlpha = 1;
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = k < 0 ? 0 : 255, a = Math.abs(k);
  r = Math.round(r + (t - r) * a); g = Math.round(g + (t - g) * a); b = Math.round(b + (t - b) * a);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawTiles(ctx, map, th, x0, y0, x1, y1) {
  const cx0 = Math.max(-10, Math.floor(x0 / TILE)), cx1 = Math.min(map.w + 9, Math.floor(x1 / TILE));
  const cy0 = Math.max(-10, Math.floor(y0 / TILE)), cy1 = Math.min(map.h + 9, Math.floor(y1 / TILE));
  const T = TILE;
  const P = {rock: new Path2D(), metal: new Path2D(), cap: new Path2D(), capD: new Path2D(), dark: new Path2D(), metalD: new Path2D(), mcap: new Path2D(), deco: new Path2D()};
  const isMetal = (x, y) => map.tile(x, y) === 2;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const t = map.tile(cx, cy);
    if (!t) continue;
    const x = cx * T, y = cy * T;
    const up = !map.solid(cx, cy - 1), down = !map.solid(cx, cy + 1), left = !map.solid(cx - 1, cy), right = !map.solid(cx + 1, cy);
    if (t === 2) {
      P.metal.rect(x, y, T, T);
      P.metalD.rect(x, y + T - 3, T, 3);
      if (!isMetal(cx - 1, cy)) P.metalD.rect(x, y, 2, T);
      if (!isMetal(cx + 1, cy)) P.metalD.rect(x + T - 2, y, 2, T);
      P.metalD.rect(x + T / 2 - 0.5, y + 4, 1, T - 8);
      if (up) {
        if (th.stars) { for (let i = 0; i < 4; i++) P.mcap.rect(x + i * 8, y, 4, 4); P.metalD.rect(x, y + 4, T, 1); }
        else P.mcap.rect(x, y, T, 4);
      }
      P.deco.rect(x + 4, y + 7, 2, 2); P.deco.rect(x + T - 6, y + 7, 2, 2);
      continue;
    }
    P.rock.rect(x, y, T, T);
    if (down) P.dark.rect(x, y + T - 5, T, 5);
    if (left) P.dark.rect(x, y, 4, T);
    if (right) P.dark.rect(x + T - 4, y, 4, T);
    if (up) {
      if (th.stars) { P.cap.rect(x, y, T, 4); P.capD.rect(x, y + 4, T, 2); }
      else {
        P.cap.rect(x - (left ? 1 : 0), y - 1, T + (left ? 1 : 0) + (right ? 1 : 0), 8);
        P.capD.rect(x, y + 7, T, 3);
        const h = hash2(cx, cy);
        if (th.clouds) {
          // touffes d'herbe
          const gx = x + 4 + h * (T - 10);
          P.cap.moveTo(gx, y - 1); P.cap.lineTo(gx + 2, y - 6 - h * 4); P.cap.lineTo(gx + 4, y - 1);
          P.cap.moveTo(gx + 9, y - 1); P.cap.lineTo(gx + 11, y - 4 - h * 3); P.cap.lineTo(gx + 13, y - 1);
        } else {
          P.cap.moveTo(x + h * 20 + 6, y - 1); P.cap.arc(x + h * 20 + 6, y - 1, 3 + h * 3, Math.PI, 0);
        }
      }
    }
    const h = hash2(cx * 3 + 1, cy * 7 + 2);
    if (th.stars) {
      P.deco.rect(x + 2, y + 2, T - 4, 1); P.deco.rect(x + 2, y + T - 3, T - 4, 1);
      if (h < 0.12 && !up && !down) P.deco.rect(x + 10, y + 10, 12, 12);
    } else if (h < 0.35) {
      const r = 2 + h * 6;
      P.deco.moveTo(x + 8 + h * 40 % 16 + r, y + 14 + h * 30 % 10);
      P.deco.arc(x + 8 + h * 40 % 16, y + 14 + h * 30 % 10, r, 0, 7);
    }
  }
  ctx.fillStyle = th.rock; ctx.fill(P.rock);
  ctx.fillStyle = th.deco; ctx.fill(P.deco);
  ctx.fillStyle = th.dark; ctx.fill(P.dark);
  ctx.fillStyle = th.metal; ctx.fill(P.metal);
  ctx.fillStyle = th.metalD; ctx.fill(P.metalD);
  ctx.fillStyle = th.metalCap; ctx.fill(P.mcap);
  ctx.fillStyle = th.capD; ctx.fill(P.capD);
  ctx.fillStyle = th.cap; ctx.fill(P.cap);
}

function drawParts(ctx, parts) {
  for (const p of parts) {
    const k = p.life / p.max;
    switch (p.k) {
      case 'smoke':
        ctx.globalAlpha = k * 0.55;
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 - k * 0.6), 0, 7); ctx.fill();
        break;
      case 'spark':
        ctx.globalAlpha = Math.min(1, k * 1.5);
        ctx.strokeStyle = p.c; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); ctx.stroke();
        break;
      case 'bit':
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
        break;
      case 'helmet':
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(0, 0, 8, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#1d2430'; ctx.fillRect(1, -4, 6, 3);
        ctx.restore();
        break;
      case 'flash':
        ctx.globalAlpha = k;
        ctx.fillStyle = '#fff1b8';
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.beginPath(); ctx.moveTo(0, -p.r * 0.45); ctx.lineTo(p.r * 1.3, 0); ctx.lineTo(0, p.r * 0.45); ctx.lineTo(-p.r * 0.3, 0); ctx.fill();
        ctx.restore();
        break;
      case 'boom': {
        ctx.globalAlpha = k;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * (1.1 - k * 0.4));
        g.addColorStop(0, '#fffbe6'); g.addColorStop(0.35, '#ffd25a'); g.addColorStop(0.7, 'rgba(255,110,40,.8)'); g.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.1 - k * 0.4), 0, 7); ctx.fill();
        break;
      }
      case 'ring':
        ctx.globalAlpha = k * 0.8;
        ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.2 - k), 0, 7); ctx.stroke();
        break;
    }
  }
  ctx.globalAlpha = 1;
}

// Décor de fond en plusieurs plans (effet de profondeur)
function makeBackdrop(theme) {
  const th = THEMES[theme] || THEMES.canyon;
  const r = rng(theme.length * 977 + 13);
  const ridge = (n, amp, flat) => {
    const a = [];
    let v = 0.5;
    for (let i = 0; i < n; i++) {
      v += (r() - 0.5) * 0.5;
      v = clamp(v, 0, 1);
      a.push(flat ? Math.round(v * 4) / 4 : v);
    }
    return a.map(x => x * amp);
  };
  const far = ridge(40, 1, theme === 'canyon'), mid = ridge(40, 1, false);
  const towers = [];
  for (let i = 0; i < 40; i++) towers.push({w: 40 + r() * 70, h: 0.3 + r() * 0.7, lit: r()});
  const stars = [];
  for (let i = 0; i < 90; i++) stars.push([r(), r() * 0.7, r()]);
  const clouds = [];
  for (let i = 0; i < 9; i++) clouds.push([r(), 0.08 + r() * 0.35, 0.6 + r() * 0.8]);
  let grad = null, gH = 0;
  return (ctx, W, H, cam, map, time) => {
    if (!grad || gH !== H) {
      grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, th.sky[0]); grad.addColorStop(0.55, th.sky[1]); grad.addColorStop(1, th.sky[2]);
      gH = H;
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    const py = (cam.y - map.ph / 2) * cam.s;
    if (th.stars) {
      ctx.fillStyle = '#fff';
      for (const [x, y, b] of stars) {
        ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(time * (0.5 + b) + b * 10));
        ctx.fillRect(((x * W * 1.5 - cam.x * cam.s * 0.03) % W + W) % W, y * H, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    }
    if (th.sun) {
      const sxp = W * 0.72 - cam.x * cam.s * 0.02, syp = H * 0.3 - py * 0.05;
      const g = ctx.createRadialGradient(sxp, syp, 0, sxp, syp, H * 0.35);
      g.addColorStop(0, th.sun); g.addColorStop(0.2, th.sun + 'cc'); g.addColorStop(1, th.sun + '00');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (th.clouds) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const [x, y, s] of clouds) {
        const cx = ((x * W * 2 - cam.x * cam.s * 0.08 + time * 8 * s) % (W + 300) + W + 300) % (W + 300) - 150;
        const cy = y * H - py * 0.06;
        const R = 22 * s * (H / 400);
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.arc(cx + R * 1.1, cy + R * 0.2, R * 0.8, 0, 7); ctx.arc(cx - R * 1.1, cy + R * 0.25, R * 0.7, 0, 7); ctx.fill();
      }
    }
    const layer = (prof, color, factor, base, amp, step) => {
      const off = cam.x * cam.s * factor;
      const per = prof.length * step;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, H);
      const start = Math.floor(off / step) - 1;
      for (let i = start; i * step - off < W + step; i++) {
        const v = prof[((i % prof.length) + prof.length) % prof.length];
        ctx.lineTo(i * step - off, base - v * amp);
      }
      ctx.lineTo(W, H);
      ctx.fill();
      void per;
    };
    const s = H / 400;
    if (theme === 'station') {
      const drawCity = (factor, base, color, scale) => {
        const off = cam.x * cam.s * factor;
        let x = -((off % 2400) + 2400) % 2400;
        let i = 0;
        ctx.fillStyle = color;
        while (x < W) {
          const t = towers[i++ % towers.length];
          const w = t.w * scale * s, h = t.h * 150 * scale * s;
          ctx.fillRect(x, base - h, w - 6 * s, H);
          if (scale > 0.9) {
            ctx.fillStyle = th.lights;
            for (let wy = base - h + 10 * s; wy < base - 8; wy += 16 * s) for (let wx = x + 6 * s; wx < x + w - 14 * s; wx += 14 * s) if (hash2(Math.round(wx), Math.round(wy)) < 0.25 * t.lit + 0.05) ctx.fillRect(wx, wy, 4 * s, 6 * s);
            ctx.fillStyle = color;
          }
          x += w;
        }
      };
      drawCity(0.12, H * 0.75 - py * 0.12, th.far, 0.8);
      drawCity(0.25, H * 0.9 - py * 0.2, th.mid, 1);
    } else {
      layer(far, th.far, 0.1, H * 0.72 - py * 0.1, 150 * s, 70 * s);
      layer(mid, th.mid, 0.22, H * 0.9 - py * 0.2, 110 * s, 55 * s);
    }
  };
}

if (typeof module !== 'undefined') module.exports = {View};
