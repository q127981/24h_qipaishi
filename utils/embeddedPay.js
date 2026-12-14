/**
 * 半屏小程序收银台支付统一封装
 *
 * 使用方式（页面接入半屏支付）：
 *  1. 后端返回支付数据后，调用 launchPay(payData, orderNo, onFail) 拉起半屏。
 *     必须在用户点击事件的同步调用链内调用（勿放入 setTimeout，否则会弹"即将打开"系统确认框）。
 *     返回 false 表示无 prePayTn，调用方按原逻辑回退原生 wx.requestPayment（原生逻辑不受影响）。
 *  2. 页面 onShow 里调用 onPageShow()：返回 null 表示非支付返回；
 *     返回 {orderNo, appId, surePaid} 表示从收银台返回（surePaid=true 表示收银台已明确支付成功，
 *     旧版收银台无此标记时为 false，页面按保守方式处理）。
 *  3. 支付回调异步落库有延迟，返回后的刷新用 refreshAfterPay 做"立即执行 + 延迟补刷"。
 */

// 当前支付会话（同一时刻只有一个半屏支付在途）
var paySession = null;

/**
 * 发起半屏收银台支付
 * @param {Object} payData 后端返回的支付数据，支持两种结构：
 *   - 接口完整返回 {code, data: {appId, prePayTn}}
 *   - 或直接传 data 部分 {appId, prePayTn}
 * @param {string} orderNo 本次支付对应的订单号（可选，供返回后核对来源）
 * @param {Function} onFail 拉起失败回调（可选，调用方用于恢复自身状态）
 * @returns {boolean} true=已发起半屏支付；false=无 prePayTn，调用方应回退原生支付
 */
function launchPay(payData, orderNo, onFail) {
  var data = (payData && payData.data) || payData || {};
  if (!data.prePayTn) {
    return false;
  }
  paySession = {
    orderNo: orderNo || data.orderNo || '',
    appId: data.appId || '',
  };
  wx.openEmbeddedMiniProgram({
    appId: data.appId,
    envVersion: 'release',
    // envVersion: 'trial',
    path: data.prePayTn,
    success: function (res) {
      console.log('打开半屏支付小程序成功');
    },
    fail: function (err) {
      //半屏未打开（用户取消/拉起失败）：未产生支付，结束支付会话
      paySession = null;
      var msg = '支付未完成';
      if (err && err.errMsg && err.errMsg.indexOf('cancel') > -1) {
        msg = '已取消支付';
      }
      wx.showToast({
        title: msg,
        icon: 'none',
      });
      if (typeof onFail === 'function') {
        onFail(err);
      }
    },
  });
  return true;
}

/**
 * 页面 onShow 中调用：识别是否从收银台半屏返回
 * @returns {Object|null} null=非支付返回（含未发起过支付）；否则 {orderNo, appId, surePaid}
 *   surePaid：收银台 extraData 已明确支付成功（旧版收银台无此标记时为 false）
 */
function onPageShow() {
  if (!paySession) {
    return null;
  }
  var opts = wx.getEnterOptionsSync();
  var referrer = (opts && opts.referrerInfo) || {};
  var extraData = referrer.extraData || {};
  //referrerInfo.appId 匹配发起支付时记录的收银台 appId，才认可是本次支付返回
  if (!(paySession.appId && referrer.appId === paySession.appId)) {
    return null;
  }
  var session = paySession;
  paySession = null; //本次支付会话结束
  return {
    orderNo: session.orderNo,
    appId: session.appId,
    surePaid: extraData.payStatus === 'SUCCESS',
  };
}

/**
 * 支付返回后的刷新动作：立即执行一次，再按间隔补执行数次
 * （支付回调异步落库有延迟，立即刷新可能拿不到最新状态）
 * @param {Function} action 刷新动作（页面自身的查询/刷新方法）
 * @param {number} times 补执行次数（默认2）
 * @param {number} intervalMs 补执行间隔毫秒（默认2500）
 */
function refreshAfterPay(action, times, intervalMs) {
  if (typeof action !== 'function') {
    return;
  }
  var count = typeof times === 'number' ? times : 2;
  var interval = typeof intervalMs === 'number' ? intervalMs : 2500;
  action();
  for (var i = 1; i <= count; i++) {
    setTimeout(action, interval * i);
  }
}

module.exports = {
  launchPay: launchPay,
  onPageShow: onPageShow,
  refreshAfterPay: refreshAfterPay,
};
