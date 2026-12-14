const app = getApp()
var http = require('../../utils/http');
var lock = require('../../utils/lock.js');
var embeddedPay = require('../../utils/embeddedPay');
var Moment = require('../../lib/moment.js');
var acControl = require('../../utils/acControl.js');
var bleSpeaker = require('../../utils/bleSpeaker.js');
import drawQrcode from '../../utils/weapp.qrcode.min.js'
// const { TABLE } = require('XrFrame/core/Component');

Page({

  /**
   * 页面的初始数据
   */
  data: {
    renewShow: false, //续费弹窗
    cancelOrderShow: false, //订单取消弹窗
    cancelOrderSucShow: false, //取消成功弹窗
    kongtiaoShow: false,//空调控制显示
    //蓝牙放歌引导弹窗
    btGuideShow: false,
    btGuide: {},
    btConnecting: false,
    btGuideState: '',
    btTipShow: false,
    btAuthed: false, //音频解锁状态（本机蓝牙音频已解锁，可播放）
    btEqIndex: 0,
    btEqOptions: ['正常', '摇滚', '流行', '古典', '爵士', '乡村'],
    wifiShow: false,
    orderNo: '',//订单编码
    orderKey: '',//订单key  用于分享好友 直接打开使用
    isLogin: app.globalData.isLogin,
    OrderInfodata: {},
    roominfodata: '',
    RoomImageList: [],//房间图片数组
    damenSwitchBool: false,
    roomSwitchBool: false,
    userinfo: {},//用户信息
    addTime: 0, //续费时长
    newTime: '',//增加后的时间
    totalPay: 0, //增加后支付价格
    beforeCloseFunction: null,
    payTypes: [
      { name: "微信支付", value: 1, checked: true },
      { checked: false, name: "钱包余额", value: 2 },
    ],
    payType: 1,
    weixinOrderNo: '',//支付订单号
    renewOrderNo: '',//续费订单号
    giftBalance: '',
    balance: '',
    submit_couponInfo: {},//选中的提交的优惠券信息
    couponId: '',
    couponCount: 0,
    show: false,
    modeIndex: 0,
    scrollPosition: 0,
    select_pkg_index: -1,
    showQrModal: false,
    // 团购续费
    groupPayNo: '',
    groupPayTitle: '',
    groupPayHours: 0,
    // 提前离店倒计时确认
    stopOrderConfirmShow: false,
    stopOrderConfirmContent: '',
    stopOrderConfirmText: '5秒后确认',
    stopOrderCountdown: 0,
    stopOrderTimer: null,
    stopOrderBeforeClose: null,
    stopOrderConfirmClass: 'can-disable',
    stopOrderConfirmColor: '#999',
    stopOrderConfirmLoading: false,
    groupPayError: '',
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    var that = this;
    that.setData({
      isLogin: app.globalData.isLogin,
    })
    var orderNo = '';
    var orderKey = '';
    if (options.orderNo) {
      orderNo = options.orderNo;
    }
    if (options.orderKey) {
      orderKey = options.orderKey;
    }
    if (!options.toPage) {
      var query = wx.getEnterOptionsSync().query;
      if (query) {
        if (query.orderNo) {
          orderNo = query.orderNo;
        }
        if (query.orderKey) {
          orderKey = query.orderKey;
        }
      }
    }
    that.setData({
      beforeCloseFunction: this.beforeClose(),
      orderNo: orderNo,
      orderKey: orderKey,
    })

  },

  /**
   * 生命周期函数--监听页面初次渲染完成
   */
  onReady() {

  },

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    var that = this;
    //从半屏收银台返回：结束本次续费流程（关闭续费弹窗、清空续费选择），并延迟补刷确保续费时长已更新
    var payBack = embeddedPay.onPageShow();
    this.getOrderInfoData();
    this.getCouponListData();
    if (payBack) {
      that.renewCancel();
      embeddedPay.refreshAfterPay(function () {
        that.getOrderInfoData();
      }, 1, 3000);
    }
  },

  /**
   * 生命周期函数--监听页面隐藏
   */
  onHide() {
    //离开页面时确保不残留 BLE 连接（音箱只允许一条连接）
    bleSpeaker.disconnect().catch(function () { })
  },

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload() {
    bleSpeaker.disconnect().catch(function () { })
  },

  /**
   * 页面相关事件处理函数--监听用户下拉动作
   */
  onPullDownRefresh() {

  },

  /**
   * 页面上拉触底事件的处理函数
   */
  onReachBottom() {

  },

  /**
   * 用户点击右上角分享
   */
  onShareAppMessage() {
    let that = this;
    return {
      title: '打开订单，一键开门!',
      path: '/pages/orderDetail/orderDetail?toPage=true&orderKey=' + that.data.orderKey,
      success: function (res) {
        if (res.confirm) {
          // 转发成功
          wx.showToast({
            title: "分享成功",
            icon: 'success',
            duration: 2000
          })
        }
      },
      fail: function (res) {
        // 分享失败
      },
    }
  },
  share: function () {

  },
  copyOrderNo(e) {
    wx.setClipboardData({
      data: e.currentTarget.dataset.order,
      success: function () {
        wx.showToast({ title: "订单号已复制" });
      },
    });
  },
  onClickShow(e) {
    const { index } = e.currentTarget.dataset;
    this.setData({
      show: true,
      popupIndex: +index
    });
  },
  onClickHide() {
    this.setData({ show: false });
  },
  goGuide() {
    wx.navigateTo({
      url: `/packageA/pages/guide/guide?storeId=${this.data.OrderInfodata.storeId}`,
    });
  },
  modeChange(e) {
    const { index } = e.target.dataset;
    const newPayType = +index === 2 ? 3 : 1;
    this.setData({
      modeIndex: +index,
      payType: newPayType,
      // 同步重置支付方式选项的选中态，避免与 radio 内部状态残留不一致
      payTypes: (this.data.payTypes || []).map((item) => ({
        ...item,
        checked: +item.value === newPayType,
      })),
      select_pkg_index: -1,
      groupPayNo: '',
      groupPayTitle: '',
      groupPayHours: 0,
      groupPayError: '',
      couponId: '',
      submit_couponInfo: {},
    });
    if (index == 0) {
      //小时模式
      console.log('小时模式');
      this.setData({
        pkgId: '',
        addTime: 0
      })
      this.timeChange(0);
    }
  },
  //点击的套餐
  selectPkgInfo: function (event) {
    var that = this;
    var pkgIndex = event.currentTarget.dataset.index;
    var pkgId = event.currentTarget.dataset.id;
    var hour = event.currentTarget.dataset.hour;
    var newTime = Moment(this.data.OrderInfodata.endTime)
      .add(hour, "hours")
      .format("YYYY/MM/DD HH:mm");
    that.setData({
      select_pkg_index: pkgIndex,
      pkgId: pkgId,
      payType: 1,
      // 同步重置支付方式选项的选中态（用新数组，避免旧引用残留）
      payTypes: (that.data.payTypes || []).map((item) => ({
        ...item,
        checked: +item.value === 1,
      })),
      newTime,
      totalPay: that.data.pkgList[pkgIndex].price,
    });
  },
  convertEnableTime(enableTime) {
    if (
      (enableTime.length === 24 &&
        enableTime.every((num, index) => num === index)) ||
      enableTime.length === 0
    ) {
      return "全天可用";
    } else {
      const startTime = enableTime[0].toString().padStart(2, "0");
      const endTime = enableTime[enableTime.length - 1]
        .toString()
        .padStart(2, "0");
      return `${startTime}:00 - ${endTime}:00可用`;
    }
  },
  convertEnableWeek(enableWeek) {
    const weekdays = ["一", "二", "三", "四", "五", "六", "周日"];
    const selectedWeekdays = enableWeek.map((day) => weekdays[day - 1]);

    if (enableWeek.length === 7 || enableWeek.length === 0) {
      return "周一至周日";
    } else {
      return `周${selectedWeekdays.join("、")}`;
    }
  },
  getPkgList: function (e) {
    var that = this;
    if (app.globalData.isLogin) {
      http.request(
        "/member/pkg/getPkgPage",
        "1",
        "post",
        {
          storeId: that.data.OrderInfodata.storeId,
          roomId: that.data.OrderInfodata.roomId,
        },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          if (info.code == 0) {
            const newMeals = info.data.list.map((el) => ({
              ...el,
              desc:
                that.convertEnableWeek(el.enableWeek) +
                ", " +
                that.convertEnableTime(el.enableTime),
            }));

            that.setData({
              pkgList: newMeals,
            });
          } else {
            wx.showModal({
              content: info.msg,
              showCancel: false,
            });
          }
        },
        function fail(info) { }
      );
    }
  },
  getPrice: function (startDate) {
    var that = this;
    var day = new Date(startDate).getDay();
    switch (day) {
      case 1:
      case 2:
      case 3:
      case 4:
        return that.data.OrderInfodata.workPrice;
      case 0:
      case 5:
      case 6:
        return that.data.OrderInfodata.roomPrice;
    }
  },
  timeChange(addTime) {
    var newTime = Moment(this.data.OrderInfodata.endTime)
      .add(addTime, "hours")
      .format("YYYY/MM/DD HH:mm");
    this.setData({
      addTime: addTime,
      newTime: newTime,
      totalPay: (addTime * this.getPrice(newTime)).toFixed(2),
    });
  },
  onRenewAdd() {
    var addTime = this.data.addTime + 1;
    if (addTime > 8) return;
    this.timeChange(addTime);
  },
  onRenewMinus() {
    var addTime = this.data.addTime - 1;
    if (addTime < 0) return;
    this.timeChange(addTime);
  },
  // 结束订单
  endOrder: function () {
    var that = this
    wx.showModal({
      title: '提示',
      content: '由于订单已开始计费，提前结束将无法退款。因设备故障等原因导致无法正常消费的，请联系客服人工处理。请问您是否需要联系客服？',
      cancelText: '取消',
      confirmText: '联系客服',
      complete: (res) => {
        if (res.cancel) {

        }

        if (res.confirm) {
          that.call()
        }
      }
    })
  },
  // 开始订单
  beginOrder: function () {
    var that = this
    if (app.globalData.isLogin) {
      http.request(
        "/member/order/startOrder/" + that.data.OrderInfodata.orderId,
        "1",
        "post", {
        "orderId": that.data.OrderInfodata.orderId
      },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info('返回111===');
          if (info.code == 0) {
            wx.showToast({
              title: '确认到店成功',
            })
            that.getOrderInfoData()
          } else {
            wx.showModal({
              content: info.msg,
              showCancel: false,
            })
          }
        },
        function fail(info) {

        }
      )
    }
  },
  // 去更换房间
  goChangeDoor() {
    var orderInfo = {
      "orderId": this.data.OrderInfodata.orderId,
      "storeId": this.data.OrderInfodata.storeId,
      "storeName": this.data.OrderInfodata.storeName,
      "roomName": this.data.OrderInfodata.roomName,
      "startTime": this.data.OrderInfodata.startTime,
      "endTime": this.data.OrderInfodata.endTime,
      "roomType": this.data.OrderInfodata.roomType,
      "roomId": this.data.OrderInfodata.roomId,
      "roomClass": this.data.OrderInfodata.roomClass,
      "kefuPhone": this.data.OrderInfodata.kefuPhone,
    };
    console.log(orderInfo);
    wx.navigateTo({
      url: '../changeDoor/changeDoor?orderInfo=' + JSON.stringify(orderInfo),
    })
  },
  // 蓝牙放歌：展示连接引导弹窗
  goBluetoothMusic() {
    var that = this
    var orderKey = that.data.OrderInfodata.orderKey || that.data.orderKey
    if (!orderKey) {
      wx.showToast({ title: '订单信息缺失', icon: 'none' })
      return
    }
    that._btOrderKey = orderKey
    // 指令帧统一由服务端下发，用户操作会校验订单是否进行中
    bleSpeaker.setFrameProvider(function (action, extra) {
      return new Promise(function (resolve, reject) {
        http.request(
          '/member/order/bluetoothCmd',
          '1',
          'post',
          Object.assign({ orderKey: orderKey, action: action }, extra || {}),
          app.globalData.userDatatoken.accessToken,
          '',
          function success(info) {
            if (info.code == 0) {
              resolve(info.data)
            } else {
              reject(new Error(info.msg || '获取指令失败'))
            }
          },
          function fail() {
            reject(new Error('网络异常'))
          }
        )
      })
    })
    http.request(
      '/member/order/bluetoothInfo?orderKey=' + encodeURIComponent(orderKey),
      '1',
      'get',
      {},
      app.globalData.userDatatoken.accessToken,
      '',
      function success(info) {
        if (info.code != 0) {
          wx.showModal({ content: info.msg || '该房间暂不支持蓝牙音箱', showCancel: false })
          return
        }
        that.setData({
          btGuideShow: true,
          btGuide: info.data,
          btGuideState: '',
          btConnecting: false,
        })
        //换音箱才重置认证状态；同一音箱重新打开弹窗保持已认证，避免刚认证完又被刷新成未认证
        if (that._btBleName !== info.data.bleName) {
          that._btBleName = info.data.bleName
          that._btAuthedAt = 0
          that.setData({ btAuthed: false, btEqIndex: 0 })
        }
        that.checkAudioState()
      },
      function fail() {
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    )
  },
  // 静默读取认证状态（A2DP 已连接且音频未锁定）
  checkAudioState() {
    var that = this
    var bleName = that.data.btGuide.bleName
    if (!bleName) {
      return
    }
    //刚认证成功后 30 秒内不覆盖：设备广播约 2 秒才刷新一次，此时读到可能是旧值
    if (that._btAuthedAt && Date.now() - that._btAuthedAt < 30000) {
      return
    }
    bleSpeaker
      .scanAdv(bleName, 3000)
      .then(function (adv) {
        that.setData({ btAuthed: that.isMyAudio(adv) })
      })
      .catch(function () { })
  },
  // 广播中的归属标签与本订单一致、且音频已解锁，才是本人已认证的音频
  isMyAudio(adv) {
    if (!adv) {
      return false
    }
    var myTag = this.data.btGuide && this.data.btGuide.tag
    return !!(adv.a2dp && !adv.locked && myTag && adv.tag && adv.tag === myTag)
  },
  // 本订单是否已认证过（按订单持久化，重开弹窗也保留）
  btVerifiedKey() {
    return 'btVerified_' + (this.data.orderKey || this.data.orderNo || '')
  },
  isBtVerified() {
    try {
      return !!wx.getStorageSync(this.btVerifiedKey())
    } catch (e) {
      return false
    }
  },
  markBtVerified() {
    try {
      wx.setStorageSync(this.btVerifiedKey(), 1)
    } catch (e) { }
  },
  // 自动清场：断开并忘记上一台手机与音箱的音频连接，让新用户能重新搜索到音箱
  clearOtherPhone(bleName) {
    var that = this
    that.setData({ btGuideState: '正在重置音箱连接...' })
    //用完即断：清场指令写完立即断开 BLE，不占用音箱唯一的连接名额
    return bleSpeaker
      .runOnce(
        bleName,
        function () {
          //清场不触发断线自愈（自愈会重新认证并写标签）
          return bleSpeaker.exec('disconnectA2dp', null, true)
        },
        { noTag: true }
      )
      .then(function () {
        that.setData({
          btConnecting: false,
          btAuthed: false,
          btGuideState: '检测到本机未连接到蓝牙音箱,请先去系统设置连接设备',
        })
      })
      .catch(function (err) {
        that.setData({
          btConnecting: false,
          btGuideState: (err && err.message) || '音箱正在被占用，请稍后重试',
        })
      })
  },
  // 音效切换（需音频已认证）
  btEq(e) {
    var that = this
    var index = Number(e.currentTarget.dataset.index)
    if (that.data.btConnecting || that._btEqBusy) {
      return
    }
    if (!that.data.btAuthed) {
      wx.showToast({ title: '请先点「连接认证」', icon: 'none' })
      return
    }
    var bleName = that.data.btGuide.bleName
    if (!bleName) {
      return
    }
    if (wx.vibrateShort) {
      wx.vibrateShort({ type: 'light' })
    }
    //串行执行：连点多次时不能并发建链，否则认证随机数会被覆盖导致失败
    that._btEqBusy = true
    that.setData({ btEqIndex: index })
    //用完即断：连接->认证(校验音频属于本机)->写 EQ->断开
    bleSpeaker
      .runOnce(
        bleName,
        function () {
          return bleSpeaker.exec('eq', { preset: index })
        },
        { expectTag: that.data.btGuide.tag }
      )
      .then(function (resp) {
        that._btEqBusy = false
        if (!resp || !resp.ok) {
          wx.showToast({ title: '音效设置失败', icon: 'none' })
          return
        }
        wx.showToast({ title: '音效·' + that.data.btEqOptions[index], icon: 'none', duration: 800 })
      })
      .catch(function (err) {
        that._btEqBusy = false
        wx.showToast({ title: (err && err.message) || '音效设置失败', icon: 'none' })
      })
  },
  closeBtGuide() {
    this.setData({ btGuideShow: false })
  },
  // 检测到未连接音频时，引导用户去系统蓝牙设置（安卓可直接跳转，iOS 无接口只能提示）
  gotoBluetoothSetting() {
    var that = this
    if (wx.openSystemBluetoothSetting) {
      wx.openSystemBluetoothSetting({
        fail: function () {
          that.showBluetoothGuide()
        },
      })
      return
    }
    that.showBluetoothGuide()
  },
  showBluetoothGuide() {
    this.setData({ btTipShow: true })
  },
  closeBtTip() {
    this.setData({ btTipShow: false })
  },
  noop() { },
  // 连接认证：本质是解锁手机与音箱的蓝牙音频，GATT 认证在后台自动完成
  btConnectAuth() {
    var that = this
    if (that.data.btConnecting) {
      return
    }
    var bleName = that.data.btGuide.bleName
    if (!bleName) {
      that.setData({ btGuideState: '音箱信息缺失，请关闭后重试' })
      return
    }
    if (wx.vibrateShort) {
      wx.vibrateShort({ type: 'light' })
    }
    that.setData({ btConnecting: true, btGuideState: '正在检查蓝牙音频状态...' })
    // 先靠广播判断：已解锁就直接返回，绝不重连 BLE，避免打断正在播放的音乐
    bleSpeaker
      .scanAdv(bleName, 4000)
      .then(function (adv) {
        var myTag = (that.data.btGuide && that.data.btGuide.tag) || ''
        //标签已确认属于本订单：说明本机此前已认证过
        var isMine = !!(adv.hasTag && myTag && adv.tag && adv.tag === myTag)
        if (!adv.a2dp) {
          that.setData({
            btConnecting: false,
            btAuthed: false,
            btGuideState: '检测到本机未连接到蓝牙音箱,请先去系统设置连接设备',
          })
          that.gotoBluetoothSetting()
          return 'stop'
        }
        //固件在广播中回显归属标签：只有标签确实是别的订单时才清场；
        //标签为空（首次使用/设备重启/重置后未绑定）不能据此判断归属，
        //否则会误发 0x04 把本机刚连上的音频断开（iOS 还会自动重连一次）
        if (adv.tag && !isMine) {
          return 'clear'
        }
        if (adv.tag) {
          //标签是本单但音频仍锁定 ⇒ 需要认证解锁
          if (adv.locked) {
            return null
          }
          that._btAuthedAt = Date.now()
          that.markBtVerified()
          that.setData({
            btConnecting: false,
            btAuthed: true,
            btGuideState: '认证成功，享受音乐时间吧~',
          })
          wx.showToast({ title: '已认证，可直接播放', icon: 'none' })
          return 'stop'
        }
        //无标签（首次使用/设备重启/A2DP 刚重新建链）：归属未知，不能据此判定成功，
        //只有本订单在本机已认证过、且音频已解锁时才直接通过；否则必须走认证，
        //否则设备会一直停在出厂模式（音频永久免认证），而且拿不到归属标签
        if (!adv.locked && that.isBtVerified()) {
          that._btAuthedAt = Date.now()
          that.setData({
            btConnecting: false,
            btAuthed: true,
            btGuideState: '认证成功，享受音乐时间吧~',
          })
          wx.showToast({ title: '已认证，可直接播放', icon: 'none' })
          return 'stop'
        }
        return null
      }, function () {
        //读不到广播（BLE 仍连着或扫描失败）时不做重置，直接走认证，避免误断开本机音频
        return null
      })
      .then(function (result) {
        if (result === 'clear') {
          return that.clearOtherPhone(bleName)
        }
        if (result === 'stop') {
          return null
        }
        that.setData({ btGuideState: '正在认证...' })
        //用完即断：连接->认证->断连；认证前会校验「音频是不是本机连的」
        return bleSpeaker
          .runOnce(
            bleName,
            function () {
              //查 A2DP 状态；iOS 上刚建 BLE 时 A2DP 可能短暂断开，读到 0 先等重连再查一次
              return bleSpeaker.exec('status').then(function (resp) {
                if (resp && resp.data && resp.data[0] === 1) {
                  return resp
                }
                return new Promise(function (resolve) {
                  setTimeout(function () {
                    resolve(bleSpeaker.exec('status').catch(function () { return null }))
                  }, 1500)
                })
              })
            },
            { expectTag: that.data.btGuide.tag }
          )
          .then(function (resp) {
            //兜底：旧固件 0x08 应答没有状态字段，用 0x05 再确认一次音频确实连着
            if (resp && resp.data && resp.data[0] === 1) {
              that._btAuthedAt = Date.now()
              that.markBtVerified()
              that.setData({
                btConnecting: false,
                btAuthed: true,
                btGuideState: '认证成功，享受音乐时间吧~',
              })
              wx.showToast({ title: '认证成功', icon: 'none', duration: 2000 })
              return
            }
            that.setData({
              btConnecting: false,
              btAuthed: false,
              btGuideState: '检测到本机未连接到蓝牙音箱,请先去系统设置连接设备',
            })
            that.gotoBluetoothSetting()
          })
      })
      .catch(function (err) {
        var msg = (err && err.message) || '认证失败，请确认手机蓝牙已连接该音箱后重试'
        that.setData({
          btConnecting: false,
          btAuthed: false,
          btGuideState: msg,
        })
        if (msg.indexOf('未连接到蓝牙音箱') >= 0) {
          that.gotoBluetoothSetting()
          return
        }
        if (msg.indexOf('被其他手机占用') >= 0) {
          //音频被别的订单手机占着：清场（断开并忘记对方）后提示去系统连接设备
          that.clearOtherPhone(bleName)
        }
      })
  },
  // 麻将机调档位
  goAdjustGate() {
    wx.navigateTo({
      url: '/packageA/pages/tiaodang/tiaodang?orderKey=' + (this.data.OrderInfodata.orderKey || '') +
        '&roomName=' + encodeURIComponent(this.data.OrderInfodata.roomName || '') +
        '&storeName=' + encodeURIComponent(this.data.OrderInfodata.storeName || ''),
      fail(err) {
        console.error('打开调档页失败', err)
        wx.showToast({ title: '打开调档页失败：' + (err.errMsg || ''), icon: 'none' })
      },
    })
  },
  //获取房间信息
  getRoomInfodata: function (roomId) {
    var that = this;
    http.request(
      "/member/index/getRoomInfo" + "/" + roomId,
      "1",
      "post",
      {
        roomId: roomId,
      },
      app.globalData.userDatatoken.accessToken,
      "获取中...",
      function success(info) {
        if (info.code == 0) {
          that.setData({
            roominfodata: info.data,
          });
        } else {
          wx.showModal({
            content: info.msg,
            showCancel: false,
          });
        }
      },
      function fail(info) { }
    );
  },
  // 续费弹窗
  renewClick() {
    var that = this;
    let OrderInfodata = that.data.OrderInfodata;
    if (OrderInfodata.status == 3 || OrderInfodata.status == 2) {
      wx.showToast({
        title: "订单已结束！",
        icon: "error",
      });
    } else {
      that.getRoomInfodata(OrderInfodata.roomId);
      if (app.globalData.isLogin) {
        //已登录
        that.setData({
          renewShow: true,
          modeIndex: 0,
          payType: 1,
          couponId: '',
          submit_couponInfo: {},
          payTypes: [
            { name: "微信支付", value: 1, checked: true },
            { checked: false, name: "钱包余额", value: 2 },
          ],
        });
        that.getPkgList();
      } else {
        //未登录
        that.setData({
          renewShow: true,
          modeIndex: 0,
          payType: 1,
          payTypes: [{ name: "微信支付", value: 1, checked: true }],
        });
      }
    }
  },
  // 续费加时间
  onChange: function (event) {
    var that = this
    var addTime = event.detail
    // console.info('时间===');
    // console.info(addTime);
    var newTime = Moment(that.data.OrderInfodata.endTime).add(addTime, "hours").format("YYYY/MM/DD HH:mm")
    //console.log(`newtime:${newTime}`)
    that.setData({
      addTime: addTime,
      // totalPay: addTime * that.data.orderInfo.price,
      newTime: newTime,
      totalPay: (addTime * that.data.OrderInfodata.roomPrice).toFixed(2)
    })
  },

  // 支付方式选择（radio 原生事件兜底）
  radioChange(e) {
    this.applyPayType(e.detail.value);
  },
  // 点击支付方式选项：不依赖 radio 内部状态，避免模式切换后 radio 选中态残留导致无法切换
  onPayTypeTap(e) {
    this.applyPayType(e.currentTarget.dataset.type);
  },
  // 统一设置支付方式，同步 payType 与各选项 checked 状态
  applyPayType(type) {
    type = +type;
    const payTypes = (this.data.payTypes || []).map((item) => ({
      ...item,
      checked: +item.value === type,
    }));
    this.setData({
      payType: type,
      payTypes: payTypes,
    });
  },
  // 处理续费
  beforeClose() {
    var that = this
    // 这里一定要用箭头函数，否则访问不到this
    return (type) => {
      //console.log(type)
      if (type === 'cancel') {
        // 点击取消
        // return true
        that.renewCancel()
      } else {
        // 点击确定
        if (that.data.addTime < 0.5) {
          wx.showToast({
            title: '请选择增加时间!',
            icon: 'error'
          })
          return
        }
        that.SubmitOrderInfoData();
      }
    }
  },
  //预支付
  SubmitOrderInfoData() {
    if (
      (this.data.modeIndex === 0 && !this.data.addTime) ||
      (this.data.modeIndex === 1 && !this.data.pkgId) ||
      (this.data.modeIndex === 2 && (!this.data.groupPayNo || !this.data.groupPayTitle))
    ) {
      wx.showToast({
        title: this.data.modeIndex === 2
          ? "请输入有效的团购券码"
          : (this.data.modeIndex === 1 ? "请选择套餐" : "请选择增加时间"),
        icon: "none",
      });
      return false;
    }
    var that = this;
    if (this.data.modeIndex === 2) {
      // 团购续费：直接用券码延长订单时间，禁用优惠券
      var renewParams = {
        orderId: that.data.OrderInfodata.orderId,
        orderNo: that.data.OrderInfodata.orderNo,
        endTime: that.data.newTime,
        payType: 3,
        groupPayNo: that.data.groupPayNo,
        couponId: null,
      };
      http.request(
        "/member/order/renew",
        "1",
        "post",
        renewParams,
        app.globalData.userDatatoken.accessToken,
        "续费中...",
        function success(info) {
          if (info.code == 0) {
            wx.showToast({ title: '续费成功', icon: 'success' });
            that.getOrderInfoData();
            that.renewCancel();
          } else {
            wx.showModal({
              title: "温馨提示",
              content: info.msg,
              showCancel: false,
            });
          }
        },
        function fail() {
          wx.showToast({ title: '网络错误', icon: 'none' });
        }
      );
      return;
    }
    let wxpay = false;
    if (that.data.payType == 1) {
      wxpay = true;
    }
    if (app.globalData.isLogin) {
      http.request(
        "/member/order/preOrder",
        "1",
        "post",
        {
          roomId: that.data.OrderInfodata.roomId,
          couponId: that.data.couponId,
          startTime: that.data.OrderInfodata.endTime,
          endTime: that.data.newTime,
          orderId: that.data.OrderInfodata.orderId,
          payType: that.data.payType,
          pkgId: that.data.pkgId,
          wxPay: wxpay,
        },
        app.globalData.userDatatoken.accessToken,
        "提交中...",
        function success(info) {
          console.info("支付信息===");
          console.info(info);
          if (info.code == 0) {
            that.data.renewOrderNo = info.data.orderNo;
            //判断是不是微信支付 微信支付让回调去处理
            if (that.data.payType == 1 && info.data.payPrice > 0) {
              that.lockWxOrder(info);
            } else {
              that.renewConfirm();
            }
          } else {
            wx.showModal({
              title: "温馨提示",
              content: info.msg,
              showCancel: false,
              confirmText: "确定",
              success(res) { },
            });
          }
        },
        function fail(info) { }
      );
    }
  },
  // 锁定微信订单
  lockWxOrder: function (pay) {
    var that = this;
    if (app.globalData.isLogin) {
      http.request(
        "/member/order/lockWxOrder",
        "1",
        "post", {
        roomId: that.data.OrderInfodata.roomId,
        couponId: that.data.couponId,
        startTime: that.data.OrderInfodata.endTime,
        endTime: that.data.newTime,
        orderId: that.data.OrderInfodata.orderId
      },
        app.globalData.userDatatoken.accessToken,
        "提交中...",
        function success(info) {
          if (info.code == 0) {
            console.log('锁定微信支付订单');
            //半屏收银台支付；无prePayTn时回退原生微信支付（payMent，原生逻辑不变）
            if (!embeddedPay.launchPay(pay, that.data.renewOrderNo)) {
              that.payMent(pay);
            }
          } else {
            wx.showModal({
              title: '温馨提示',
              content: info.msg,
              showCancel: false,
              confirmText: "确定",
              success(res) {
              }
            })
          }
        },
        function fail(info) {
        }
      )
    }
  },
  //支付
  payMent: function (pay) {
    var that = this;
    wx.requestPayment({
      'timeStamp': pay.data.timeStamp,
      'nonceStr': pay.data.nonceStr,
      'package': pay.data.pkg,
      'signType': pay.data.signType,
      'paySign': pay.data.paySign,
      'success': function (res) {
        //console.log('*************支付成功');
        // that.renewConfirm();
        that.getOrderInfoData()
        that.renewCancel()
      },
      'fail': function (res) {
        wx.showToast({
          title: '支付失败!',
          icon: 'error'
        })
        //console.log('*************支付失败');
      },
      'complete': function (res) {
        //console.log('*************支付完成');
      }
    })
  },
  handleScroll(e) {
    const { scrollLeft, scrollWidth } = e.detail;
    let itemLength = 0;
    if (this.data.modeIndex === 1 && this.data.pkgList.length) {
      itemLength = scrollWidth / this.data.pkgList.length;
    } else if (this.data.modeIndex === 2) {
    }
    const position = scrollLeft / (scrollWidth - itemLength);
    this.setData({
      scrollPosition: position * 100,
    });
  },
  handleScrollStart() {
    this.setData({
      scrollPosition: 0,
    });
  },
  //支付
  renewConfirm: function () {
    if (!this.data.newTime) {
      wx.showToast({
        title: '请选择增加时间',
        icon: "none"
      })
      return false;
    } else {
      var that = this
      if (app.globalData.isLogin) {
        http.request(
          "/member/order/renew",
          "1",
          "post", {
          "orderId": that.data.OrderInfodata.orderId,
          "couponId": that.data.couponId,
          "endTime": that.data.newTime,
          "payType": that.data.payType,
          "orderNo": that.data.renewOrderNo,
          "pkgId": that.data.pkgId,
        },
          app.globalData.userDatatoken.accessToken,
          "",
          function success(info) {
            console.info('续费返回111===');
            console.info(info);
            if (info.code == 0) {
              wx.showToast({
                title: '续时成功',
              })
              that.getOrderInfoData()
              that.renewCancel()
            } else {
              wx.showModal({
                content: info.msg,
                showCancel: false,
              })
            }
          },
          function fail(info) {

          }
        )
      }
    }
  },
  // 取消续费重置数据
  renewCancel: function () {
    this.setData({
      renewShow: false,
      addTime: 0,
      newTime: '',
      renewOrderNo: '',
      totalPay: 0,
      payType: 1,
      groupPayNo: '',
      groupPayTitle: '',
      groupPayHours: 0,
      groupPayError: '',
    })
  },
  //取消成功
  SucessConfirm() {
    //订单取消成功
    //刷新页面
    var that = this;
    that.getOrderInfoData();
    that.renewCancel()
  },
  // 取消弹窗
  cancelOrder(e) {
    var that = this;
    var astatus = e.currentTarget.dataset.info;
    if (astatus == 2 || astatus == 3) {
      wx.showToast({
        title: '订单已完成，暂无法取消！',
        icon: 'none'
      })
    } else {
      this.setData({
        cancelOrderShow: true
      })
    }
  },
  // 提前离店
  stopOrder(e) {
    var that = this;
    var orderId = e.currentTarget.dataset.id;
    let content = '';
    if (that.data.OrderInfodata.prePay) {
      content = '未消费金额及押金在订单结束5分钟后会自动退还，请问是否确认提前离店？';
    } else {
      content = '提前离店不退费，会立即结束订单，已支付的押金5分钟后会自动退还，请问是否确认提前离店？';
    }
    if (that.data.stopOrderTimer) {
      clearInterval(that.data.stopOrderTimer);
    }
    that.setData({
      stopOrderConfirmContent: content,
      stopOrderConfirmShow: true,
      stopOrderCountdown: 5,
      _pendingStopOrderId: orderId,
      stopOrderConfirmText: '5秒后确认',
      stopOrderConfirmColor: '#999',
      stopOrderConfirmLoading: false,
      stopOrderBeforeClose: that._stopOrderBeforeClose(),
    });
    that._startStopOrderCountdown();
  },
  _stopOrderBeforeClose() {
    var that = this;
    return function(action) {
      if (action === 'confirm') {
        if (that.data.stopOrderCountdown > 0 || that.data.stopOrderConfirmLoading) {
          return false;
        }
        that.setData({ stopOrderConfirmLoading: true, stopOrderConfirmShow: false });
        wx.showLoading({ title: '关台中...' });
        http.request(
          "/member/order/closeOrder/" + that.data._pendingStopOrderId,
          "1",
          "post",
          {},
          app.globalData.userDatatoken.accessToken,
          "",
          function success(info) {
            wx.hideLoading();
            if (info.code == 0) {
              that.getOrderInfoData();
            } else {
              wx.showModal({
                title: '温馨提示',
                content: info.msg,
                showCancel: false,
              });
            }
          },
          function fail() {
            wx.hideLoading();
          }
        );
        return false;
      }
      if (that.data.stopOrderTimer) {
        clearInterval(that.data.stopOrderTimer);
        that.setData({ stopOrderTimer: null, stopOrderCountdown: 0, stopOrderConfirmLoading: false });
      }
      return true;
    };
  },
  _startStopOrderCountdown() {
    var that = this;
    if (that.data.stopOrderTimer) {
      clearInterval(that.data.stopOrderTimer);
    }
    var timer = setInterval(function() {
      var remaining = that.data.stopOrderCountdown - 1;
      if (remaining <= 0) {
        clearInterval(timer);
        that.setData({
          stopOrderCountdown: 0,
          stopOrderConfirmText: '确认离店',
          stopOrderConfirmColor: '#F73F4C',
          stopOrderTimer: null,
          stopOrderConfirmLoading: false,
        });
      } else {
        that.setData({
          stopOrderCountdown: remaining,
          stopOrderConfirmText: remaining + '秒后确认',
        });
      }
    }, 1000);
    that.setData({ stopOrderTimer: timer });
  },
  stopOrderConfirm() {
    // Handled by beforeClose callback in _stopOrderBeforeClose
  },
  //订单取消成功弹窗
  cancelConfirm() {
    var that = this;
    if (app.globalData.isLogin) {
      if (that.data.OrderInfodata) {
        http.request(
          "/member/order/cancelOrder" + '/' + that.data.OrderInfodata.orderId,
          "1",
          "post", {
          "orderId": that.data.OrderInfodata.roomId
        },
          app.globalData.userDatatoken.accessToken,
          "",
          function success(info) {
            console.info('取消订单===');
            console.info(info);
            if (info.code == 0) {
              //刷新页面
              that.getOrderInfoData();
              that.renewCancel()
              that.setData({
                cancelOrderSuccess: true
              })
            } else {
              wx.showModal({
                content: info.msg,
                showCancel: false,
              })
            }
          },
          function fail(info) {
          }
        )
      }
    }
  },
  //获取订单详情
  getOrderInfoData: function (e) {
    var that = this;
    http.request(
      "/member/order/getOrderInfoByNo",
      "1",
      "get", {
      "orderNo": that.data.orderNo,
      "orderKey": that.data.orderKey
    },
      app.globalData.userDatatoken.accessToken,
      "获取中...",
      function success(info) {
        console.info('订单信息===');
        // console.info(info);
        if (info.code === 0) {
          that.setData({
            OrderInfodata: info.data,
            orderKey: info.data.orderKey
          });
          that.getStoreBalance();
        } else {
          wx.showModal({
            title: '温馨提示',
            content: info.msg,
            showCancel: false,
            success(res) {
              if (res.confirm) {
                let pages = getCurrentPages();
                if (pages.length > 1) {
                  wx.navigateBack({//返回
                    delta: 1
                  });
                }
                if (pages.length == 1) {
                  wx.reLaunch({
                    url: '/pages/index/index',
                  })
                }
              }
            }
          })
        }
      },
      function fail(info) {
      }
    )
  },
  call: function () {
    // let that = this
    let that = this;
    var phone = that.data.OrderInfodata.kefuPhone || '';
    
    if (phone.length === 0) return;
    
    // 判断是否为手机号、座机号或400电话
    var isPhone = false;
    
    // 手机号：1开头，第二位是3-9，共11位
    var mobileReg = /^1[3-9]\d{9}$/;
    // 座机号：区号(3-4位)-号码(7-8位)，或没有区号的7-8位号码
    var telReg = /^(\d{3,4}-?\d{7,8}|\d{7,8})$/;
    // 400电话：400开头，后面跟7位数字
    var fourReg = /^400\d{7}$/;
    
    if (mobileReg.test(phone) || telReg.test(phone) || fourReg.test(phone)) {
      isPhone = true;
    }
    
    if (isPhone) {
      wx.makePhoneCall({
        phoneNumber: phone,
        success: function () {
          //console.log("拨打电话成功！")
        },
        fail: function () {
          //console.log("拨打电话失败！")
        }
      })
    } else {
      wx.showModal({
        title: '提示',
        content: '如您遇到问题，建议先查看"使用帮助"！\n本店客服微信号：' + phone,
        confirmText: '复制',
        complete: (res) => {
          if (res.confirm) {
            wx.setClipboardData({
              data: phone,
              success: function (res) {
                wx.showToast({ title: '微信号已复制到剪贴板！' })
              }
            })
          } else if (res.cancel) {
            //console.log('用户点击取消')
          }
        }
      })
    }
  },
  goTencentMap(e) {
    let store = this.data.OrderInfodata
    this.goMap(store)
  },
  // 打开地图
  goMap(store) {
    let that = this
    wx.openLocation({
      latitude: store.lat,
      longitude: store.lon,
      name: store.storeName,
      address: store.address,
      scale: 28
    })
  },
  //图片点击事件
  imgYu: function (event) {
    var that = this;

    if (that.data.RoomImageList.length > 0) {
      var src = that.data.RoomImageList[0] + '?Content-Type=image/jpg'; //获取data-src
      var imgList = that.data.RoomImageList; //获取data-list
      //图片预览
      wx.previewImage({
        current: src, // 当前显示图片的http链接
        urls: imgList // 需要预览的图片http链接列表
      })
    } else {
      wx.showToast({
        title: '该房间暂无图片介绍',
        icon: 'none'
      })
    }
  },
  //大门
  damenbindchange: function (event) {
    let that = this;
    http.request(
      "/member/order/openStoreDoor?orderKey=" + that.data.orderKey,
      "1",
      "post", {
      "orderKey": that.data.orderKey
    },
      app.globalData.userDatatoken.accessToken,
      "提交中...",
      function success(info) {
        console.info('打开大门===');
        if (info.code == 0) {
          wx.showToast({
            title: "操作成功",
            icon: 'success'
          })
        } else {
          wx.showModal({
            title: "提示",
            content: info.msg,
            showCancel: false,
          })
        }
      },
      function fail(info) {
      }
    )
  },
  openRoomDoor: function (e) {
    let that = this;
    //开房间门
    console.log('开房间门');
    http.request(
      "/member/order/openRoomDoor?orderKey=" + that.data.orderKey,
      "1",
      "post", {
      // "orderKey":that.data.orderKey,
    },
      app.globalData.userDatatoken.accessToken,
      "提交中...",
      function success(info) {
        if (info.code == 0) {
          wx.showToast({
            title: "操作成功",
            icon: 'success'
          })
          that.getOrderInfoData();
          //如果用了密码锁，获取一个随机密码 避免密码锁开门失败
          console.log(that.data.OrderInfodata.lockData);
          if (that.data.OrderInfodata.lockData) {
            console.log("获取随机密码");
            http.request(
              "/member/order/getLockPwd?orderKey=" + that.data.orderKey,
              "1",
              "post", {
              // "orderKey":that.data.orderKey,
            },
              app.globalData.userDatatoken.accessToken,
              "提交中...",
              function success(info) {
                if (info.code == 0) {
                  wx.showModal({
                    title: "开门密码：" + info.data + "#",
                    content: "如果门没有自动打开，请使用密码开门，该密码仅6小时内一次有效！您也可以靠近门锁时点击'蓝牙开锁'按钮自动开锁。",
                    cancelText: '关闭',
                    showCancel: true,
                    confirmText: '打开门锁',
                    complete: (res) => {
                      if (res.cancel) {
                      }
                      if (res.confirm) {
                        lock.blueDoorOpen(that.data.OrderInfodata.lockData);
                      }
                    }
                  })
                } else {
                  wx.showModal({
                    title: "提示",
                    content: info.msg,
                    showCancel: false,
                  })
                }
              }
            )
          }
        } else {
          wx.showModal({
            title: "提示",
            content: info.msg,
            showCancel: false,
          })
        }
      },
      function fail(info) {
      }
    )
  },
  roomOpen: function (event) {
    let that = this;
    let startTime = new Date(that.data.OrderInfodata.startTime);
    if (that.data.OrderInfodata.status == 0 && startTime > Date.now()) {
      wx.showModal({
        title: '温馨提示',
        content: '当前还未到预约时间，是否提前开始消费？',
        success: function (res) {
          if (res.confirm) {
            that.openRoomDoor()
          }
        }
      })
    } else {
      that.openRoomDoor()
    }
  },
  getuserinfo: function () {
    var that = this;
    if (app.globalData.isLogin) {
      http.request(
        "/member/user/get",
        "1",
        "get", {
      },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info('我的信息===');
          console.info(info);
          if (info.code == 0) {
            that.setData({
              userinfo: info.data,
            })
          }
        },
        function fail(info) {

        }
      )
    } else {
      //console.log('未登录失败！')
    }
  },
  // 获取门店余额
  getStoreBalance: function () {
    var that = this;
    if (app.globalData.isLogin) {
      http.request(
        "/member/user/getStoreBalance/" + that.data.OrderInfodata.storeId,
        "1",
        "get", {
        "storeId": that.data.OrderInfodata.storeId
      },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info('赠送余额===');
          console.info(info);
          if (info.code == 0) {
            that.setData({
              giftBalance: info.data.giftBalance,
              balance: info.data.balance
            })
          }
        },
        function fail(info) {

        }
      )
    } else {
      //console.log('未登录失败！')
    }
  },
  showModal() {
    let that = this;
    if (that.data.OrderInfodata.kongtiaoCount) {
      this.setData({ kongtiaoShow: true });
    } else {
      wx.showModal({
        title: '温馨提示',
        content: '商家未开通空调远程控制功能',
        showCancel: false,
        complete: (res) => {
        }
      })
    }
  },

  // 空调组件回调：关闭弹窗 / 上报控制指令
  onAcClose() {
    this.setData({ kongtiaoShow: false });
  },
  onAcAction(e) {
    this.sendKongtiaoControl(e.detail.cmd);
  },
  sendKongtiaoControl(cmd) {
    let that = this;
    let startTime = new Date(that.data.OrderInfodata.startTime);
    if (that.data.OrderInfodata.status == 0 && startTime > Date.now()) {
      wx.showModal({
        title: '提示',
        content: '订单将从当前时间开始计费。您确定要提前开始吗？',
        cancelText: '继续等待',
        confirmText: '现在开始',
        complete: (res) => {
          if (res.cancel) {
          }
          if (res.confirm) {
            that.openRoomDoor();
            that.controlKT(cmd);
          }
        }
      })
    } else {
      that.controlKT(cmd);
    }
  },
  controlKT(cmd) {
    acControl.sendAcCommand("/member/order/controlKT", {
      orderKey: this.data.orderKey,
      cmd: cmd,
    });
  },

  // 去优惠券页面
  goCoupon() {
    var that = this;
    if (that.data.modeIndex !== 0) {
      return;
    }
    if (!that.data.newTime) {
      wx.showToast({
        title: '请先选择时间',
        icon: 'none'
      })
      return
    }
    wx.navigateTo({
      url: '../coupon/coupon?from=1&roomId=' + that.data.OrderInfodata.roomId + '&nightLong=false' + '&startTime=' + that.data.OrderInfodata.endTime + '&endTime=' + that.data.newTime,
      events: {
        // 为指定事件添加一个监听器，获取被打开页面传送到当前页面的数据
        pageDataList: function (data) {
          console.log('页面B触发事件时传递的数据1：', data)
          that.setData({
            submit_couponInfo: data,
            couponId: data.couponId
          });
          // that.setshowpayMoney(data);
        },
        pageDataList_no: function (data) {
          //console.log('页面B触发事件时传递的数据1：',data)
          that.setData({
            submit_couponInfo: data,
            couponId: ''
          });
          // that.setshowpayMoney(data);
        },
      }
    })
  },
  //获取优惠券列表数据
  getCouponListData: function (e) {
    var that = this;
    let message = "";
    if (app.globalData.isLogin) {
      http.request(
        "/member/user/getCouponPage",
        "1",
        "post",
        {
          pageNo: 1,
          pageSize: 100,
          status: 0,
          storeId: that.data.storeId,
        },
        app.globalData.userDatatoken.accessToken,
        message,
        function success(info) {
          if (info.code == 0) {
            that.setData({
              couponCount: info.data.total
            })
          } else {
            wx.showModal({
              content: info.msg,
              showCancel: false,
            });
          }
        },
        function fail(info) { }
      );
    }
  },
  onGroupPayNoInput(e) {
    var that = this;
    var code = e.detail.value;
    that.setData({ groupPayNo: code, groupPayTitle: '', groupPayHours: 0, groupPayError: '' });
    if (code && code.length >= 8) {
      that._verifyGroupPayNo(code);
    }
  },
  _verifyGroupPayNo(code) {
    var that = this;
    http.request(
      "/member/order/preGroupNo",
      "1",
      "post",
      { code: code, storeId: that.data.OrderInfodata.storeId },
      app.globalData.userDatatoken.accessToken,
      "验证中...",
      function success(info) {
        if (info.code == 0 && info.data) {
          var hours = info.data.hours || 0;
          if (hours === 99) {
            hours = (that.data.roominfodata && that.data.roominfodata.txHour) || 0;
          }
          var newTime = Moment(that.data.OrderInfodata.endTime)
            .add(hours, "hours")
            .format("YYYY/MM/DD HH:mm");
          that.setData({
            groupPayTitle: info.data.title || '',
            groupPayHours: hours,
            groupPayError: '',
            newTime: newTime,
          });
        } else {
          that.setData({ groupPayTitle: '', groupPayHours: 0, groupPayError: info.msg || '券码无效' });
        }
      },
      function fail() {
        that.setData({ groupPayTitle: '', groupPayHours: 0, groupPayError: '验证失败' });
      }
    );
  },
  scanGroupBuyCode() {
    var that = this;
    wx.scanCode({
      success: function(res) {
        var code = res.result || '';
        that.setData({ groupPayNo: code });
        if (code) that._verifyGroupPayNo(code);
      },
      fail: function() {
        wx.showToast({ title: '扫码失败', icon: 'none' });
      }
    });
  },
  showWifi() {
    this.setData({
      wifiShow: true
    })
  },
  copyWifi: function () {
    var that = this;
    let ssid = that.data.OrderInfodata.wifiInfo;
    let pwd = that.data.OrderInfodata.wifiPwd;
    wx.setClipboardData({
      data: pwd,
      success: function (res) {
        wx.showToast({ title: '已复制到剪贴板！' })
      }
    })
    this.setData({
      wifiShow: false
    })
  },
  //初始化 Wi-Fi 模块
  startWifi: function () {
    var that = this;
    wx.startWifi({
      success: function () {
        //请求成功连接Wifi
        that.wifiConnected();
      },
      fail: function (res) {
        wx.showToast({
          title: '打开WIFI失败',
          icon: 'error'
        });
      }
    });
  },
  wifiConnected: function () {
    var that = this;
    let ssid = that.data.OrderInfodata.wifiInfo;
    let pwd = that.data.OrderInfodata.wifiPwd;
    wx.connectWifi({
      SSID: ssid,// wifi名称
      password: pwd,// wifi密码
      success: function (res) {
        wx.showToast({
          title: 'wifi连接成功'
        });
        setTimeout(() => {
          this.showWifi();
        }, 2000)
      },
      fail: function (res) {
        let errMsg = '自动连接失败';
        if (res.errCode == "12001") errMsg = "自动连接失败";// 当前系统不支持相关能力
        if (res.errCode == "12002") errMsg = "自动连接失败";// 查不到账号，请联系系统管理员
        if (res.errCode == "12003") errMsg = "自动连接失败";// 请确认是否在组织Wifi覆盖范围内
        if (res.errCode == "12004") errMsg = "重复连接Wifi";
        if (res.errCode == "12005") errMsg = "未打开Wifi开关";
        if (res.errCode == "12006") errMsg = "未打开GPS定位开关";
        if (res.errCode == "12007") errMsg = "用户拒绝授权连接";
        if (res.errCode == "12008") errMsg = "自动连接失败";// 查不到账号，请联系系统管理员
        if (res.errCode == "12009") errMsg = "系统拒绝连接";// 系统运行商配置拒绝链接Wifi
        if (res.errCode == "12010") errMsg = "自动连接失败";// 未知错误，请联系系统管理员
        if (res.errCode == "12011") errMsg = "自动连接失败"; //应用在后台无法配置Wifi
        if (res.errCode == "12013") errMsg = "自动连接失败";// 查不到账号，请联系系统管理员
        if (res.errCode == "12014") errMsg = "自动连接失败";
        wx.showToast({
          title: errMsg
        });
      }
    });
  },
  showOrderQr(e) {
    const orderNo = e.currentTarget.dataset.no;
    this.setData({ showQrModal: true }, () => {
      // 使用 nextTick 确保 DOM 渲染完成
      wx.nextTick(() => {
        drawQrcode({
          width: 200,  
          height: 200,
          canvasId: 'myQrcode2',
          text: "houey_" + orderNo,
          // x: 20,
          // y: 20,
          callback: (e) => {
            console.log(e);
          }
        });
      });
    });
  },
  closeModal() {
    this.setData({ showQrModal: false });
  },
  preventTouch() {
    // 空函数即可阻止页面滚动
  },
})