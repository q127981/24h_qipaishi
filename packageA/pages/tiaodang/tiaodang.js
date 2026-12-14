const app = getApp()
const http = require('../../../utils/http')

const SIDES_LABEL = { 4: '四方', 3: '三方', 2: '二方', 1: '一方' }
const CN_NUM = ['零', '一', '两', '三', '四']

function formatStack(value) {
  return value === Math.floor(value) ? String(value) : String(Math.round(value * 10) / 10)
}

function sidesWord(sides) {
  return (CN_NUM[sides] || sides) + '个方向'
}

function buildDesc(stacks, sides) {
  const active = stacks.filter(function (stack) {
    return stack > 0
  })
  if (!active.length) {
    return '0墩'
  }
  const countMap = {}
  active.forEach(function (stack) {
    const key = formatStack(stack)
    countMap[key] = (countMap[key] || 0) + 1
  })
  const keys = Object.keys(countMap).sort(function (a, b) {
    return Number(a) - Number(b)
  })
  if (keys.length === 1) {
    return sidesWord(sides) + keys[0] + '墩'
  }
  return keys.map(function (key) {
    return CN_NUM[countMap[key]] + '个方向' + key + '墩'
  }).join('，')
}

function decorate(gear) {
  let stacks = (gear.stacks || []).slice()
  let sides = gear.sides == null ? stacks.filter(function (stack) {
    return stack > 0
  }).length : gear.sides
  // 厂家表里一方玩法记为 0,0,0,0，按牌数推算单方墩数
  if (sides === 0) {
    stacks = [gear.cards / 2, 0, 0, 0]
    sides = 1
  }
  return Object.assign({}, gear, {
    sides: sides,
    stacks: stacks,
    stacksText: stacks.map(formatStack).join(','),
    desc: buildDesc(stacks, sides)
  })
}

Page({
  data: {
    orderKey: '',
    roomName: '',
    storeName: '',
    loading: true,
    play: null,
    groups: [],
    activeSides: null,
    activeLabel: '',
    gears: [],
    activeGate: null,
    submitting: false
  },

  onLoad(options) {
    this.setData({
      orderKey: options.orderKey || '',
      roomName: this.safeDecode(options.roomName) || '当前房间',
      storeName: this.safeDecode(options.storeName)
    })
    this.loadGearPlay()
  },

  safeDecode(value) {
    if (!value) {
      return ''
    }
    try {
      return decodeURIComponent(value)
    } catch (e) {
      return value
    }
  },

  // 按方数分组：四方 / 三方 / 二方 / 一方
  buildGroups(gears) {
    const map = {}
    ;(gears || []).forEach(function (item) {
      if (!map[item.sides]) {
        map[item.sides] = []
      }
      map[item.sides].push(item)
    })
    const order = [4, 3, 2, 1, 0]
    const groups = []
    order.forEach(function (sides) {
      if (map[sides] && map[sides].length) {
        groups.push({ sides: sides, label: SIDES_LABEL[sides] || sides + '方', gears: map[sides] })
      }
    })
    return groups
  },

  applyGroups(rawGears) {
    const gears = (rawGears || []).map(decorate)
    const groups = this.buildGroups(gears)
    const first = groups[0]
    this.setData({
      groups: groups,
      activeSides: first ? first.sides : null,
      activeLabel: first ? first.label : '',
      gears: first ? first.gears : [],
      activeGate: null
    })
  },

  selectSides(e) {
    const group = this.data.groups[Number(e.currentTarget.dataset.index)]
    if (!group) {
      return
    }
    this.setData({
      activeSides: group.sides,
      activeLabel: group.label,
      gears: group.gears,
      activeGate: null
    })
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
            play: info.data
          })
          that.applyGroups(info.data.gears || [])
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
    this.setData({ activeGate: gear.gate })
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
