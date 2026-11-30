/** 纯数学工具, 不依赖 wx / 画布 */

function lerp(a, b, k) { return a + (b - a) * k; }

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function rand(a, b) { return a + Math.random() * (b - a); }

/** 点到线段的距离, 用于尾迹碰撞 */
function distSeg(px, py, ax, ay, bx, by) {
  var dx = bx - ax, dy = by - ay;
  var l2 = dx * dx + dy * dy;
  var t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  var qx = ax + dx * t - px, qy = ay + dy * t - py;
  return Math.sqrt(qx * qx + qy * qy);
}

/** 圆角矩形路径, 小游戏 canvas 不一定有 roundRect */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

module.exports = {
  lerp: lerp, clamp01: clamp01, clamp: clamp, rand: rand,
  distSeg: distSeg, roundRect: roundRect
};
