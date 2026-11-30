/**
 * 渲染层 —— 只读状态, 不改逻辑
 * 小游戏 canvas 没有 DOM, HUD / 结算面板全部画在 canvas 上
 */

var cfg = require('./config.js');
var util = require('./util.js');
var M = require('./match.js');

var C = cfg.C, CARDS = cfg.CARDS;
var roundRect = util.roundRect;

var cam = { x: 0, y: 0 };

var COL = {
  bg: '#0b0e14',
  danger: 'rgba(255,64,80,0.10)',
  arena: 'rgba(110,140,190,0.28)',
  zone: 'rgba(90,220,255,0.80)',
  text: '#e6edf3',
  dim: '#8899aa',
  faint: '#55677a',
  gold: '#fbbf24',
  panel: '#121822',
  border: '#23303f',
  btn: '#2563eb'
};

function updateCamera(dt) {
  var h = M.G.human;
  if (!h) return;
  if (M.G.t < 0.05) { cam.x = h.x; cam.y = h.y; return; }
  if (!h.alive) return;
  var k = Math.min(1, dt * 9);
  cam.x += (h.x - cam.x) * k;
  cam.y += (h.y - cam.y) * k;
}

function draw(ctx, view, touch, log) {
  var G = M.G;
  var s = view.scale, cx = view.cx, cy = view.cy;

  var SX = function (x) { return cx + (x - cam.x) * s; };
  var SY = function (y) { return cy + (y - cam.y) * s; };

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = COL.bg;
  ctx.fillRect(0, 0, view.w, view.h);

  var safeR = M.safeRadius();

  // —— 圈外危险区 (evenodd 挖洞) ——
  ctx.beginPath();
  ctx.rect(0, 0, view.w, view.h);
  ctx.moveTo(SX(safeR), SY(0));
  ctx.arc(SX(0), SY(0), safeR * s, 0, Math.PI * 2);
  ctx.fillStyle = COL.danger;
  ctx.fill('evenodd');

  // —— 场地边界 ——
  ctx.beginPath();
  ctx.arc(SX(0), SY(0), C.arenaR * s, 0, Math.PI * 2);
  ctx.strokeStyle = COL.arena;
  ctx.lineWidth = 2;
  ctx.stroke();

  // —— 安全区 ——
  ctx.beginPath();
  ctx.arc(SX(0), SY(0), safeR * s, 0, Math.PI * 2);
  ctx.strokeStyle = COL.zone;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(SX(0), SY(0), 3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90,220,255,0.5)';
  ctx.fill();

  // —— 尾迹 ——
  if (M.currentCard() === 'trail') {
    ctx.lineCap = 'round';
    for (var i = 0; i < G.players.length; i++) {
      var p = G.players[i];
      if (!p.alive || p.trail.length < 2) continue;
      for (var k = 1; k < p.trail.length; k++) {
        var a = p.trail[k - 1], b = p.trail[k];
        var age = G.t - b.born;
        var al = Math.max(0, 1 - age / C.trailLife) * 0.6;
        ctx.beginPath();
        ctx.moveTo(SX(a.x), SY(a.y));
        ctx.lineTo(SX(b.x), SY(b.y));
        ctx.strokeStyle = 'hsla(' + p.hue + ',85%,62%,' + al + ')';
        ctx.lineWidth = Math.max(1, C.trailW * s * 0.9);
        ctx.stroke();
      }
    }
  }

  // —— 角色 ——
  for (var j = 0; j < G.players.length; j++) {
    var q = G.players[j];
    if (!q.alive) continue;
    var px = SX(q.x), py = SY(q.y), pr = Math.max(3, q.radius * s);

    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = 'hsla(' + q.hue + ',80%,60%,' + q.alpha + ')';
    ctx.fill();

    if (q.isHuman) {
      ctx.beginPath();
      ctx.arc(px, py, pr + 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '600 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('#' + q.rank, px, py - pr - 8);
    }
  }

  // —— 虚拟摇杆 ——
  if (touch && touch.active) {
    ctx.beginPath();
    ctx.arc(touch.ox, touch.oy, 42, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(touch.ox + touch.dx * 42, touch.oy + touch.dy * 42, 18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fill();
  }

  drawHUD(ctx, view);
  drawBanner(ctx, view);
  if (G.over) drawSettle(ctx, view, G.result, log);
}

function drawHUD(ctx, view) {
  var G = M.G;
  var left = Math.max(0, Math.ceil(C.duration - G.t));

  ctx.textBaseline = 'alphabetic';

  // 左上: 时间 / 存活
  ctx.textAlign = 'left';
  ctx.fillStyle = COL.text;
  ctx.font = '700 26px sans-serif';
  ctx.fillText(String(left), 16, 44);
  var tw = ctx.measureText(String(left)).width;
  ctx.font = '400 12px sans-serif';
  ctx.fillStyle = COL.faint;
  ctx.fillText('秒', 16 + tw + 4, 44);

  ctx.font = '400 12.5px sans-serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText('存活 ' + G.alive + '/' + C.count, 16, 64);

  // 右上: 名次 / 当前卡 / 下一张
  ctx.textAlign = 'right';
  var rx = view.w - 16;

  ctx.font = '400 13px sans-serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText('第', rx - 34, 32);
  ctx.font = '700 24px sans-serif';
  ctx.fillStyle = COL.gold;
  ctx.fillText(String(G.human ? G.human.rank : '-'), rx - 18, 34);
  ctx.font = '400 13px sans-serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText('名', rx, 32);

  ctx.font = '400 12.5px sans-serif';
  ctx.fillStyle = COL.text;
  ctx.fillText('当前 ' + CARDS[M.currentCard()].name, rx, 56);

  var nx = (G.cardIdx + 1) * C.switchAt;
  ctx.fillStyle = COL.faint;
  var nextTxt = G.cardIdx < G.cards.length - 1
    ? '下一张 ' + Math.max(0, Math.ceil(nx - G.t)) + 's'
    : '最终缩圈中';
  ctx.fillText(nextTxt, rx, 74);
}

function drawBanner(ctx, view) {
  var G = M.G;
  if (G.bannerT <= 0) return;
  var card = CARDS[M.currentCard()];
  var a = Math.min(1, G.bannerT / 0.35);

  ctx.globalAlpha = a;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 38px sans-serif';
  ctx.fillText(card.name, view.w / 2, view.h * 0.34);

  ctx.fillStyle = COL.zone;
  ctx.font = '400 14px sans-serif';
  ctx.fillText(card.verb, view.w / 2, view.h * 0.34 + 34);

  ctx.fillStyle = COL.faint;
  ctx.font = '400 11.5px sans-serif';
  ctx.fillText('规则切换', view.w / 2, view.h * 0.34 + 56);

  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
}

function drawSettle(ctx, view, r, log) {
  if (!r) return;

  ctx.fillStyle = 'rgba(6,9,14,0.88)';
  ctx.fillRect(0, 0, view.w, view.h);

  var pw = Math.min(360, view.w - 40);
  var ph = 380;
  var px = (view.w - pw) / 2;
  var py = (view.h - ph) / 2;

  roundRect(ctx, px, py, pw, ph, 16);
  ctx.fillStyle = COL.panel;
  ctx.fill();
  ctx.strokeStyle = COL.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  var cxm = view.w / 2;
  var y = py + 34;

  ctx.textAlign = 'center';
  ctx.fillStyle = COL.dim;
  ctx.font = '400 13px sans-serif';
  ctx.fillText('最终名次', cxm, y);

  y += 46;
  ctx.fillStyle = COL.gold;
  ctx.font = '800 44px sans-serif';
  ctx.fillText('第 ' + r.rank + ' 名', cxm, y);

  y += 30;
  ctx.fillStyle = '#f0f4f8';
  ctx.font = '700 16px sans-serif';
  ctx.fillText(r.title, cxm, y);

  y += 26;
  ctx.fillStyle = COL.dim;
  ctx.font = '400 12px sans-serif';
  var causeTxt = r.cause === 'trail' ? '被尾迹淘汰'
    : r.cause === 'zone' ? '被圈外伤害淘汰' : '存活到时间结束';
  ctx.fillText('存活 ' + r.survive.toFixed(1) + ' 秒 · ' + causeTxt, cxm, y);

  y += 22;
  ctx.fillStyle = COL.zone;
  ctx.font = '400 11.5px sans-serif';
  var seq = r.cards.map(function (c) { return CARDS[c].name; }).join(' → ');
  ctx.fillText('卡序 ' + seq, cxm, y);

  // 按钮
  var bw = pw - 44, bh = 44;
  var bx = px + 22, by = py + ph - bh - 58;
  roundRect(ctx, bx, by, bw, bh, 10);
  ctx.fillStyle = COL.btn;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 15px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('再来一局', cxm, by + bh / 2);
  ctx.textBaseline = 'alphabetic';

  // 最近战绩
  if (log && log.length) {
    ctx.textAlign = 'left';
    ctx.fillStyle = COL.faint;
    ctx.font = '400 11px sans-serif';
    var ly = by + bh + 20;
    for (var i = Math.min(log.length, 3) - 1; i >= 0; i--) {
      var e = log[log.length - 1 - i];
      var cause2 = e.cause === 'trail' ? '尾迹' : e.cause === 'zone' ? '缩圈' : '存活';
      ctx.fillText('第 ' + e.rank + ' 名 · ' + e.survive + 's · ' + cause2,
        px + 22, ly);
      ly += 14;
    }
  }
}

module.exports = { draw: draw, updateCamera: updateCamera, cam: cam };
