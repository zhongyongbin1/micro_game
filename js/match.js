/**
 * 对局核心逻辑 —— 纯逻辑, 不碰 wx / 画布, 可在 Node 里直接跑测试
 *
 * M0 范围 (docs/GDD.md §10):
 *   圆形场地 + 缩圈 + 12 人 + AI 走位 + 碰撞淘汰 + 名次 + 3 张规则卡
 * 刻意不做: 幽灵回放、排行榜、亡者议会、赢家选卡
 */

var cfg = require('./config.js');
var util = require('./util.js');

var C = cfg.C, CARDS = cfg.CARDS, SLOT_POOL = cfg.SLOT_POOL, TITLES = cfg.TITLES;
var lerp = util.lerp, clamp01 = util.clamp01, rand = util.rand, distSeg = util.distSeg;

var G = {
  t: 0,
  running: false,
  over: false,
  overT: 0,
  players: [],
  human: null,
  alive: 0,
  cards: [],
  cardIdx: 0,
  bannerT: 0,
  input: { x: 0, y: 0 },
  result: null
};

function currentCard() { return G.cards[G.cardIdx] || 'none'; }

function safeRadius() {
  if (G.t <= C.shrinkStart) return C.arenaR;
  var k = clamp01((G.t - C.shrinkStart) / (C.duration - C.shrinkStart));
  return lerp(C.arenaR, C.safeEnd, k);
}

function makePlayer(i, isHuman) {
  var ang = rand(0, Math.PI * 2);
  var r = C.arenaR * 0.62 * Math.sqrt(Math.random());
  return {
    i: i,
    isHuman: !!isHuman,
    x: Math.cos(ang) * r,
    y: Math.sin(ang) * r,
    vx: 0, vy: 0,
    hp: C.hpMax,
    alive: true,
    rank: i + 1,
    radius: 20,
    speedMul: 1,
    alpha: 1,
    hue: isHuman ? 195 : (i * 47 + 15) % 360,
    trail: [],
    emitT: 0,
    wander: rand(0, Math.PI * 2),
    wT: 0,
    hitT: -999,
    survive: 0,
    cause: ''
  };
}

function newMatch() {
  G.t = 0;
  G.over = false;
  G.overT = 0;
  G.running = true;
  G.cardIdx = 0;
  G.bannerT = 2;   // 开局就播第一张卡的演示
  G.result = null;
  G.input.x = 0;
  G.input.y = 0;

  G.players = [];
  for (var i = 0; i < C.count; i++) G.players.push(makePlayer(i, i === 0));
  G.human = G.players[0];
  G.alive = C.count;

  // 洗牌 4 个卡槽
  var pool = SLOT_POOL.slice();
  for (var j = pool.length - 1; j > 0; j--) {
    var k = Math.floor(Math.random() * (j + 1));
    var tmp = pool[j]; pool[j] = pool[k]; pool[k] = tmp;
  }
  G.cards = pool;

  updateRanks();
  return G;
}

function setInput(x, y) {
  var m = Math.sqrt(x * x + y * y);
  if (m > 1) { x /= m; y /= m; }
  G.input.x = x;
  G.input.y = y;
}

/** 名次 (§8.3): 存活者按"离场地中心距离"排, 越近越安全名次越高 */
function updateRanks() {
  var alive = [];
  for (var i = 0; i < G.players.length; i++) {
    if (G.players[i].alive) alive.push(G.players[i]);
  }
  alive.sort(function (a, b) {
    return (a.x * a.x + a.y * a.y) - (b.x * b.x + b.y * b.y);
  });
  for (var j = 0; j < alive.length; j++) alive[j].rank = j + 1;
  G.alive = alive.length;
}

/** 大者恒危 (§8.2) */
function applyRankStats(p) {
  var k = clamp01((p.rank - 1) / (C.count - 1));
  p.radius = lerp(C.rLead, C.rLast, k);
  p.speedMul = lerp(C.sLead, C.sLast, k);
  p.alpha = p.isHuman ? 1 : lerp(C.aLead, C.aLast, k);
}

function killPlayer(p, cause) {
  if (!p.alive) return;
  p.alive = false;
  p.cause = cause;
  p.rank = G.alive;      // 死在 N 人存活时 = 第 N 名
  p.survive = G.t;
  G.alive--;
  p.trail.length = 0;
  if (p.isHuman) endMatch();
}

function integrate(p, dt, inp) {
  var target = C.baseSpeed * p.speedMul;
  var dvx = inp.x * target - p.vx;
  var dvy = inp.y * target - p.vy;
  var dm = Math.sqrt(dvx * dvx + dvy * dvy);
  if (dm > 0.001) {
    var f = Math.min(1, (C.accel * dt) / dm);
    p.vx += dvx * f;
    p.vy += dvy * f;
  }
  if (inp.x === 0 && inp.y === 0) {
    var d = Math.exp(-C.damp * dt);
    p.vx *= d;
    p.vy *= d;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

/** 限制在场地内 —— 碰撞推力会把角色推出 900 半径, 不限制就会变成"圈外猝死" */
function constrainArena(p) {
  var lim = C.arenaR - p.radius;
  var d = Math.sqrt(p.x * p.x + p.y * p.y);
  if (d <= lim || d === 0) return;
  var nx = p.x / d, ny = p.y / d;
  p.x = nx * lim;
  p.y = ny * lim;
  var vn = p.vx * nx + p.vy * ny;
  if (vn > 0) {          // 反弹, 不再向外
    p.vx -= vn * nx * 1.4;
    p.vy -= vn * ny * 1.4;
  }
}

/** 速度上限 —— 防止 12 人叠在一起时碰撞冲量不断叠加 */
function clampSpeed(p) {
  var max = C.baseSpeed * p.speedMul * 1.8;
  var m = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
  if (m > max && m > 0) {
    p.vx = p.vx / m * max;
    p.vy = p.vy / m * max;
  }
}

function trailNear(p, x, y, r) {
  for (var i = 0; i < p.trail.length; i++) {
    var a = p.trail[i];
    if (G.t - a.born < C.trailGrace) continue;
    var dx = a.x - x, dy = a.y - y;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}

function stepAI(p, dt, safeR) {
  var d = Math.sqrt(p.x * p.x + p.y * p.y) || 1;
  var dx = 0, dy = 0;
  var anger = currentCard() === 'trail' ? 0.35 : 1.1;   // 尾迹卡期间转得更缓, 免得自绕

  if (d > safeR * 0.90) {
    // 圈外/贴边: 拼命往中心跑
    dx = -p.x / d;
    dy = -p.y / d;
  } else {
    p.wT -= dt;
    if (p.wT <= 0) {
      p.wT = rand(0.5, 1.7) * (anger < 1 ? 2 : 1);
      p.wander += rand(-anger, anger);
    }
    dx = Math.cos(p.wander);
    dy = Math.sin(p.wander);
    if (d > safeR * 0.72) {
      var w = 1.8 * (d - safeR * 0.72) / (safeR * 0.28 + 1);
      dx += (-p.x / d) * w;
      dy += (-p.y / d) * w;
    }
  }

  // 尾迹卡: 看前方有没有自己的尾迹, 有就绕开
  if (currentCard() === 'trail' && p.trail.length > 3) {
    var ax = p.x + dx * 110, ay = p.y + dy * 110;
    if (trailNear(p, ax, ay, 46)) {
      var a = Math.atan2(dy, dx) + 1.9;
      dx = Math.cos(a);
      dy = Math.sin(a);
    }
  }

  var m = Math.sqrt(dx * dx + dy * dy) || 1;
  var inp = { x: dx / m, y: dy / m };
  if (currentCard() === 'mirror') inp.x = -inp.x;   // 镜像对所有人生效
  integrate(p, dt, inp);
}

function collideAll(dt) {
  var ps = G.players;
  var momentum = currentCard() === 'momentum';
  var e = momentum ? 0.92 : 0.25;
  for (var i = 0; i < ps.length; i++) {
    var a = ps[i];
    if (!a.alive) continue;
    for (var j = i + 1; j < ps.length; j++) {
      var b = ps[j];
      if (!b.alive) continue;
      var dx = b.x - a.x, dy = b.y - a.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var min = a.radius + b.radius;
      if (d >= min || d === 0) continue;

      var nx = dx / d, ny = dy / d;
      var ov = min - d;
      a.x -= nx * ov * 0.5; a.y -= ny * ov * 0.5;
      b.x += nx * ov * 0.5; b.y += ny * ov * 0.5;

      var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      var vn = rvx * nx + rvy * ny;
      if (vn > 0) continue;
      var imp = -(1 + e) * vn / 2;
      a.vx -= imp * nx; a.vy -= imp * ny;
      b.vx += imp * nx; b.vy += imp * ny;

      // 额外推力, 让碰撞有"被撞飞"的手感
      var shove = (momentum ? 110 : 45) * (ov / min) * dt * 60;
      a.vx -= nx * shove; a.vy -= ny * shove;
      b.vx += nx * shove; b.vy += ny * shove;
    }
  }
  // 碰撞后统一收尾: 速度封顶 + 关回场地内
  for (var m = 0; m < ps.length; m++) {
    if (!ps[m].alive) continue;
    clampSpeed(ps[m]);
    constrainArena(ps[m]);
  }
}

function updateTrails(dt) {
  var on = currentCard() === 'trail';
  for (var i = 0; i < G.players.length; i++) {
    var p = G.players[i];
    if (!on) {
      if (p.trail.length) p.trail.length = 0;
      continue;
    }
    if (!p.alive) continue;
    if (C.trailOnlyHuman && !p.isHuman) continue;

    p.emitT -= dt;
    if (p.emitT <= 0) {
      p.emitT = C.trailEmit;
      // 尾迹从身后发出: 从角色中心发出的话, 任何转向都会立刻自撞
      var sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      var off = p.radius * 0.95;
      var ex = p.x, ey = p.y;
      if (sp > 5) {
        ex -= p.vx / sp * off;
        ey -= p.vy / sp * off;
      }
      var last = p.trail[p.trail.length - 1];
      if (!last || (Math.abs(last.x - ex) + Math.abs(last.y - ey)) > 2) {
        p.trail.push({ x: ex, y: ey, born: G.t });
      }
    }

    if (p.trail.length < C.trailArmSegments) continue;

    var rad = p.radius * 0.55 + C.trailW;
    if (G.t - p.hitT < C.trailHitCooldown) continue;
    for (var k = 0; k < p.trail.length - 1; k++) {
      var a = p.trail[k], b = p.trail[k + 1];
      if (G.t - a.born < C.trailGrace) continue;
      if (distSeg(p.x, p.y, a.x, a.y, b.x, b.y) < rad) {
        p.hitT = G.t;
        if (C.trailInstantKill) {
          killPlayer(p, 'trail');
        } else {
          p.hp -= C.trailDamage;
          if (p.hp <= 0) killPlayer(p, 'trail');
        }
        break;
      }
    }
  }
}

function pruneTrails() {
  for (var i = 0; i < G.players.length; i++) {
    var t = G.players[i].trail;
    while (t.length && G.t - t[0].born > C.trailLife) t.shift();
  }
}

function pickTitle(rank, cause) {
  var bank;
  if (cause === 'trail') bank = TITLES.trail;
  else if (cause === 'zone') bank = TITLES.zone;
  else if (rank <= 3) bank = TITLES.top;
  else bank = TITLES.free;
  var s = bank[Math.floor(Math.random() * bank.length)];
  return s.replace('{r}', rank);
}

function endMatch() {
  if (G.over) return;
  G.over = true;
  G.overT = 0;
  G.running = false;

  var h = G.human;
  var rank = h.alive ? Math.max(1, h.rank) : h.rank;
  var cause = h.alive ? 'free' : h.cause;
  var surv = h.alive ? C.duration : h.survive;

  G.result = {
    rank: rank,
    cause: cause,
    survive: surv,
    title: pickTitle(rank, cause),
    cards: G.cards.slice()
  };
}

function update(dt) {
  if (G.over) { G.overT += dt; return; }
  if (!G.running) return;

  G.t += dt;

  if (G.bannerT > 0) G.bannerT -= dt;

  // 卡槽切换
  while (G.cardIdx < G.cards.length - 1 && G.t >= (G.cardIdx + 1) * C.switchAt) {
    G.cardIdx++;
    G.bannerT = 2;
  }

  updateRanks();
  var safeR = safeRadius();

  var inp = { x: G.input.x, y: G.input.y };
  if (currentCard() === 'mirror') inp.x = -inp.x;

  for (var i = 0; i < G.players.length; i++) {
    var p = G.players[i];
    if (!p.alive) continue;
    applyRankStats(p);
    if (p.isHuman) integrate(p, dt, inp);
    else stepAI(p, dt, safeR);
  }

  collideAll(dt);

  // 圈外伤害
  for (var j = 0; j < G.players.length; j++) {
    var q = G.players[j];
    if (!q.alive) continue;
    var d = Math.sqrt(q.x * q.x + q.y * q.y);
    if (d > safeR) {
      q.hp -= C.zoneDps * dt;
      if (q.hp <= 0) killPlayer(q, 'zone');
    }
  }

  updateTrails(dt);
  pruneTrails();
  updateRanks();

  if (G.t >= C.duration) endMatch();
}

module.exports = {
  G: G,
  C: C,
  newMatch: newMatch,
  update: update,
  setInput: setInput,
  currentCard: currentCard,
  safeRadius: safeRadius,
  endMatch: endMatch
};
