/**
 * 小游戏入口逻辑: 建画布 -> 布局 -> 主循环 -> 接输入 -> 结算落库
 */

var cfg = require('./config.js');
var M = require('./match.js');
var R = require('./render.js');
var input = require('./input.js');
var storage = require('./storage.js');

var info;
try {
  info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync());
} catch (e) {
  info = { windowWidth: 375, windowHeight: 667, pixelRatio: 2 };
}

// 小游戏里第一个 canvas 就是上屏 canvas
var canvas = wx.createCanvas();
var ctx = canvas.getContext('2d');

var view = { w: 0, h: 0, dpr: 1, scale: 1, cx: 0, cy: 0 };
var log = [];

function vibrate(type) {
  try { wx.vibrateShort({ type: type || 'light' }); } catch (e) {}
}

function layout() {
  var w = info.windowWidth;
  var h = info.windowHeight;
  var dpr = Math.min(info.pixelRatio || 1, 2);
  view.w = w;
  view.h = h;
  view.dpr = dpr;
  view.cx = w / 2;
  view.cy = h / 2;
  view.scale = Math.min(w, h) / (2 * cfg.C.viewRadius);
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
}

layout();
log = storage.loadLog();
M.newMatch();

var prevCardIdx = -1;
var prevOver = false;
var TAP_GUARD = 0.35;   // 死亡瞬间的触摸不当作"再来一局"

function onTouchStartUI(x, y) {
  if (M.G.over && M.G.overT > TAP_GUARD) {
    M.newMatch();
    prevCardIdx = -1;
    prevOver = false;
    vibrate('light');
    return true;
  }
  return false;
}

input.bind(onTouchStartUI);

function tick(dt) {
  var v = input.vec();
  M.setInput(v.x, v.y);
  M.update(dt);

  // 换卡震动: 强化"规则变了"的体感
  if (M.G.cardIdx !== prevCardIdx) {
    prevCardIdx = M.G.cardIdx;
    vibrate('light');
  }

  // 结算: 落一次战绩
  if (M.G.over && !prevOver) {
    prevOver = true;
    var r = M.G.result;
    log = storage.pushLog({
      rank: r.rank,
      survive: +r.survive.toFixed(1),
      cause: r.cause,
      cards: r.cards
    });
    vibrate('heavy');
  }

  R.updateCamera(dt);
  R.draw(ctx, view, input.touch, log);
}

var last = 0;
function frame(now) {
  now = now || Date.now();
  if (!last) last = now;
  var dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;     // 切后台回来不要瞬移
  tick(dt);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// 调试句柄: 开发者工具 console 里可改数值调手感
if (typeof GameGlobal !== 'undefined') {
  GameGlobal.__ghostbr = { M: M, R: R, C: cfg.C, CARDS: cfg.CARDS, layout: layout, view: view };
} else if (typeof window !== 'undefined') {
  window.__ghostbr = { M: M, R: R, C: cfg.C, CARDS: cfg.CARDS, layout: layout, view: view };
}
