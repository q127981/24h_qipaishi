// 空调控制指令统一发送（roomList / deviceList / orderDetail / ktv 共用）
// 接口地址与业务参数由页面传入，加载提示与成功/失败反馈统一在此维护
const http = require("./http");

function sendAcCommand(url, data) {
  const app = getApp();
  http.request(
    url,
    "1",
    "post",
    data,
    app.globalData.userDatatoken.accessToken,
    "提交中...",
    function success(info) {
      if (info.code == 0) {
        wx.showToast({
          title: "操作成功",
          icon: "none",
        });
      } else {
        wx.showModal({
          title: "提示",
          content: info.msg,
          showCancel: false,
        });
      }
    },
    function fail(info) {}
  );
}

module.exports = {
  sendAcCommand,
};
