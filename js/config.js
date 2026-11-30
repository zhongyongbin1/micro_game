/**
 * 全局配置与常量
 * 数值来源: docs/GDD.md §8（场地/时间/大者恒危映射）
 * 注意: M0 阶段卡片行为在 match.js 里硬编码, 等 M1 再换成 data/rules.example.json 驱动
 */

var C = {
  // —— 场地与时间 (§8.1) ——
  arenaR: 900,          // 初始安全区半径
  safeEnd: 180,         // 最终安全区半径
  shrinkStart: 60,      // 最终缩圈开始时刻(秒)
  duration: 90,         // 局时长(秒)
  switchAt: 20,         // 每 20 秒换一张规则卡 (§4.3)
  count: 12,            // 场上角色数 (§6.2)

  // —— 手感参数 ——
  hpMax: 100,
  baseSpeed: 300,       // 世界单位/秒, 再乘速度倍率
  accel: 2600,
  damp: 5.5,
  zoneDps: 30,          // 圈外伤害/秒

  // —— 大者恒危映射 (§8.2) ——
  rLead: 28, rLast: 12,     // 碰撞半径 lerp(28, 12)
  sLead: 0.70, sLast: 1.35, // 移动速度 lerp(0.70, 1.35)
  aLead: 1.0, aLast: 0.55,  // 不透明度 lerp(1.0, 0.55)

  // —— 尾迹 (§5.1 trail) ——
  trailLife: 2.2,
  trailEmit: 0.1,
  trailW: 3,
  trailArmSegments: 8,     // 铺够 10 段(≈1s) 才武装, 防止开局/被撞自杀
  trailGrace: 1.2,          // 单段宽限(秒)
  // GDD §5.1 原设定是"碰到自己的尾迹即死"。实测(18 局):
  //   - 即死 → 尾迹卡一开, 12 人 3 秒内团灭, 回合变成空场
  //   - 改成接触扣血 + 冷却后 每局 3–4 个 AI 死于此, 玩家存活取决于走位
  // 想回到 GDD 原设定: 把 trailInstantKill 改 true
  trailInstantKill: false,
  trailDamage: 34,          // 100 血 → 3 次接触才死
  trailHitCooldown: 1.5,
  // M0 临时开关: 尾迹是否只对本地玩家生效。
  // 实测 12 人同时铺尾迹 → 全场 5 秒内团灭, 卡池会变成"集体自杀"。
  trailOnlyHuman: true,

  // —— 相机 ——
  viewRadius: 470           // 可视半径(世界单位)
};

// M0 只实现 3 张卡 + 空卡, 用于验证"规则轮盘是加分还是添乱"
var CARDS = {
  none:     { id: 'none',     name: '基础规则', verb: '—' },
  mirror:   { id: 'mirror',   name: '镜像',     verb: '适应' },
  trail:    { id: 'trail',    name: '尾迹',     verb: '绕' },
  momentum: { id: 'momentum', name: '借力',     verb: '撞' }
};

// 每局洗牌, 4 个卡槽各出一张, 便于横向对比"哪张卡好玩"
var SLOT_POOL = ['mirror', 'trail', 'momentum', 'none'];

// 结算称号 (§3 结算页)
var TITLES = {
  trail: ['被自己尾迹勒死的第 {r} 名', '绕着绕着把自己绕进去的第 {r} 名', '以为能拐过去的第 {r} 名'],
  zone:  ['贪了 3 秒被圈吃掉的第 {r} 名', '差半步没进圈的第 {r} 名', '看着圈缩小的第 {r} 名'],
  top:   ['就差一点点的第 {r} 名', '触手可及的第 {r} 名', '手抖了一下的第 {r} 名'],
  free:  ['苟到停服的第 {r} 名', '活着就是胜利的第 {r} 名', '什么都没做的第 {r} 名']
};

module.exports = { C: C, CARDS: CARDS, SLOT_POOL: SLOT_POOL, TITLES: TITLES };
