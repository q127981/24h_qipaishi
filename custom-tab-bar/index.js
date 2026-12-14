// custom-tab-bar/index.js
const app = getApp()

// 全部底部 tab，顺序需与 app.json 中 tabBar.list 保持一致
const ALL_TABS = [
  {
    pagePath: "/pages/index/index",
    text: "首页",
    iconPath: "../pages/static/icon/home.png",
    selectedIconPath: "../pages/static/icon/home-in.png",
  },
  {
    pagePath: "/pages/recharge/recharge",
    text: "优惠中心",
    iconPath: "../pages/static/icon/bar-coupon.png",
    selectedIconPath: "../pages/static/icon/coupon-in.png",
  },
  {
    pagePath: "/pages/ktv/index",
    text: "手机点歌",
    iconPath: "../pages/static/icon/ktv.png",
    selectedIconPath: "../pages/static/icon/ktv-in.png",
    ktv: true, // 受 app.globalData.showKtvTab 控制
  },
  {
    pagePath: "/pages/orderList/orderList",
    text: "我的订单",
    iconPath: "../pages/static/icon/order.png",
    selectedIconPath: "../pages/static/icon/order-in.png",
  },
  {
    pagePath: "/pages/user/user",
    text: "个人中心",
    iconPath: "../pages/static/icon/my.png",
    selectedIconPath: "../pages/static/icon/my-in.png",
  },
]

Component({
  data: {
    list: [],
    color: "#BCBCBC",
    safeAreaInsetBottom: 0,
    selectedColor: "#6DA773",
    borderStyle: "white",
    selected: 0,
  },
  methods: {
    // 根据开关生成 tab 列表，并同步当前选中项
    refresh() {
      const showKtv = app.globalData.showKtvTab !== false
      const list = ALL_TABS.filter(item => !item.ktv || showKtv)
      this.setData({ list })
      this.syncSelected()
    },
    syncSelected() {
      const pages = getCurrentPages()
      const current = pages.length ? "/" + pages[pages.length - 1].route : ""
      let selected = this.data.list.findIndex(item => item.pagePath === current)
      if (selected < 0) {
        selected = 0
      }
      this.setData({ selected })
    },
    switchTab(e) {
      const { path } = e.currentTarget.dataset
      wx.switchTab({
        url: path,
      })
    },
    setSafeAreaInsetBottom() {
      const sysinfo = app.globalData.sysinfo || {}
      const statusBarHeight = sysinfo.statusBarHeight || 0
      if (app.globalData.isIpx) {
        this.setData({ safeAreaInsetBottom: 44 })
      } else if (statusBarHeight > 20) {
        this.setData({ safeAreaInsetBottom: (statusBarHeight - 20) * 2 + 4 })
      }
    },
  },
  attached() {
    this.refresh()
    this.setSafeAreaInsetBottom()
  },
})
