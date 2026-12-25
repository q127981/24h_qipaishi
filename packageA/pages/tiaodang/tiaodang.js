const app = getApp()
const http = require('../../../utils/http')

Page({
  data: {
    orderKey: '',
    loading: true,
    play: null,
    // 档位列表仅展示「档位号 + 牌数」
    gears: [],
    activeGate: null,
    selectedText: '',
    submitting: false
  },

  onLoad(options) {
    this.setData({
      orderKey: options.orderKey || ''
    })
    this.loadGearPlay()
  },

  // 获取当前调档模块配置的玩法及全部档位
  loadGearPlay() {
    const that = this
    if (!this.data.orderKey) {
      that.setData({ loading: false })
      wx.showModal({
        title: '提示',
        content: '订单信息缺失，请返回重试',
        showCancel: false
      })
      return
    }
    wx.showLoading({ title: '加载中...', mask: true })
    http.request(
      '/member/order/getAdjustGear?orderKey=' + encodeURIComponent(this.data.orderKey),
      '1',
      'get',
      {},
      app.globalData.userDatatoken.accessToken,
      '',
      function success(info) {
        wx.hideLoading()
        if (info.code == 0 && info.data) {
          that.setData({
            loading: false,
            play: info.data,
            gears: info.data.gears || [],
            activeGate: null,
            selectedText: ''
          })
        } else {
          that.setData({ loading: false })
          wx.showModal({
            title: '无法调档',
            content: info.msg || '当前房间暂不支持调档',
            showCancel: false,
            success: function () {
              wx.navigateBack()
            }
          })
        }
      },
      function fail() {
        wx.hideLoading()
        that.setData({ loading: false })
        wx.showModal({
          title: '加载失败',
          content: '网络异常，请稍后重试',
          showCancel: false
        })
      }
    )
  },

  selectGear(e) {
    const gear = this.data.gears[Number(e.currentTarget.dataset.index)]
    if (!gear) {
      return
    }
    this.setData({
      activeGate: gear.gate,
      selectedText: gear.gate + ' 档 · ' + gear.cards + ' 张'
    })
  },

  submit() {
    const that = this
    if (this.data.submitting) {
      return
    }
    if (!this.data.activeGate) {
      wx.showToast({ title: '请选择档位', icon: 'none' })
      return
    }
    // 调档为不可逆操作，先二次确认再下发指令
    wx.showModal({
      title: '确认调档',
      content: '请不要在麻将机洗牌时调档！调档完成后请您取出多余麻将牌，并妥善放置。是否确认调档？',
      confirmText: '确认调档',
      confirmColor: '#5AAB6E',
      cancelText: '取消',
      success(res) {
        if (res.confirm) {
          that.doSubmit()
        }
      }
    })
  },

  doSubmit() {
    const that = this
    if (this.data.submitting) {
      return
    }
    this.setData({ submitting: true })
    wx.showLoading({ title: '调档中...', mask: true })
    http.request(
      '/member/order/adjustGate',
      '1',
      'post',
      {
        orderKey: this.data.orderKey,
        gate: this.data.activeGate
      },
      app.globalData.userDatatoken.accessToken,
      '',
      function success(info) {
        wx.hideLoading()
        if (info.code == 0) {
          wx.showToast({ title: '调档指令已发送', icon: 'success', duration: 1500 })
          setTimeout(function () {
            wx.navigateBack()
          }, 1500)
        } else {
          that.setData({ submitting: false })
          wx.showModal({
            title: '调档失败',
            content: info.msg || '请稍后重试',
            showCancel: false
          })
        }
      },
      function fail() {
        wx.hideLoading()
        that.setData({ submitting: false })
        wx.showModal({
          title: '调档失败',
          content: '网络异常，请稍后重试',
          showCancel: false
        })
      }
    )
  }
})
