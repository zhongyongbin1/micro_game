/**
 * 触摸输入 —— 全屏单指拖拽摇杆(§15 Q1 的 C 方案)
 * 开发者工具里用鼠标拖拽即可模拟
 */

var MAXR = 70;

var touch = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };

var startCb = null;   // (x, y) => bool, 返回 true 表示这次触摸被 UI 消费掉

function reset() {
  touch.active = false;
  touch.dx = 0;
  touch.dy = 0;
}

function findTouch(list, id) {
  for (var i = 0; i < list.length; i++) {
    if (list[i].identifier === id) return list[i];
  }
  return null;
}

function bind(onTouchStart) {
  startCb = onTouchStart || null;

  wx.onTouchStart(function (e) {
    var t = e.touches && e.touches[0];
    if (!t) return;
    if (startCb && startCb(t.clientX, t.clientY)) return;   // 被 UI 吃掉
    touch.active = true;
    touch.id = t.identifier;
    touch.ox = t.clientX;
    touch.oy = t.clientY;
    touch.dx = 0;
    touch.dy = 0;
  });

  wx.onTouchMove(function (e) {
    if (!touch.active) return;
    var t = findTouch(e.touches || [], touch.id);
    if (!t) return;
    var dx = t.clientX - touch.ox;
    var dy = t.clientY - touch.oy;
    var m = Math.sqrt(dx * dx + dy * dy);
    if (m > MAXR) {
      dx = dx / m * MAXR;
      dy = dy / m * MAXR;
      // 摇杆原点跟随, 手指拖远也不会失控
      touch.ox = t.clientX - dx;
      touch.oy = t.clientY - dy;
    }
    touch.dx = dx / MAXR;
    touch.dy = dy / MAXR;
  });

  wx.onTouchEnd(function () { reset(); });
  wx.onTouchCancel(function () { reset(); });
}

function vec() {
  return { x: touch.dx, y: touch.dy };
}

module.exports = { bind: bind, vec: vec, touch: touch, reset: reset };
