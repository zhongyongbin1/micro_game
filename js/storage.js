/** 本地战绩日志 —— M0 阶段用来对比"哪张卡那局更好玩" */

var KEY = 'ghostbr_log_v1';

function loadLog() {
  try {
    var v = wx.getStorageSync(KEY);
    return v ? JSON.parse(v) : [];
  } catch (e) {
    return [];
  }
}

function pushLog(entry) {
  var a = loadLog();
  a.push(entry);
  if (a.length > 8) a = a.slice(a.length - 8);
  try {
    wx.setStorageSync(KEY, JSON.stringify(a));
  } catch (e) {}
  return a;
}

function clearLog() {
  try { wx.removeStorageSync(KEY); } catch (e) {}
}

module.exports = { loadLog: loadLog, pushLog: pushLog, clearLog: clearLog };
