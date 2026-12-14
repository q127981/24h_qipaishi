// pages/roomList/roomList.js
const app = getApp()
var http = require('../../../utils/http');
var lock = require('../../../utils/lock.js');
var acControl = require('../../../utils/acControl.js');
var bleSpeaker = require('../../../utils/bleSpeaker.js');

Page({

  /**
   * 页面的初始数据
   */
  data: {
    storeId: '', //列表搜索门店id
    stores: [],
    userinfo: {},
    doorList: [],
    pageNo: 1,
    pageSize: 10,
    isIpx: app.globalData.isIpx ? true : false,
    foldIndex: -1,
    showRoomOp: false,
    roomItem: {},
    mainColor: app.globalData.mainColor,
    roomName: '',
    roomId: '',
    kongtiaoShow: false,//空调控制显示
    showShopBtn: false,//是否显示商品点单按钮（门店存在上架商品时才显示）
    //蓝牙音箱
    showBtSpeaker: false,
    btInfo: {},
    btConnected: false,
    btBusy: false,
    btLoadingText: '',//蓝牙操作进行中的提示文案（为空表示不在进行中）
    btMaxVol: 100,
    btMaxVolOptions: [50, 60, 70, 80, 90, 100],
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    this.getXiaLaListAdmin();
    this.getuserinfo();
    this.bindBtState();
  },

  /**
   * 生命周期函数--监听页面初次渲染完成
   */
  onReady() {

  },
  foldTap(e) {
    console.log(e)
    const { target: { dataset = {} } = {} } = e
    this.setData({
      foldIndex: this.data.foldIndex === dataset.index ? -1 : dataset.index
    })
  },
  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    this.getDoorList()
    this.checkShopProduct(this.data.storeId)
  },

  /**
   * 生命周期函数--监听页面隐藏
   */
  onHide() {
    //离开页面时释放 BLE，避免占着音箱唯一的一条连接
    bleSpeaker.disconnect().catch(function () { })
  },

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload() {
    this.unbindBtState()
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

  },
  //管理员获取门店下拉列表数据
  getXiaLaListAdmin: function (e) {
    var that = this;
    let url ="/member/store/getStoreListByAdmin";
    if(that.data.userinfo.userType==14){
      url ="/member/store/getStoreListByAdmin2";
    }
    //if (app.globalData.isLogin) 
    {
      http.request(
        url,
        "1",
        "get", {
      },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info('下拉门店数据===');
          console.info(info);
          if (info.code == 0) {
            let stores = []
            info.data.map(it => {
              stores.push({ text: it.key, value: it.value })
            })
            stores.unshift({ text: "全部门店", value: "" })
            that.setData({
              stores: stores,
            })
            // if(stores){
            //   if(!that.data.storeId){
            //     that.setData({
            //       storeId: stores[1].value
            //     })
            //   }
            // }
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
  // 获取房间列表
  getDoorList: function () {
    let that = this
    if (app.globalData.isLogin) {
      http.request(
        "/member/store/getRoomInfoList?storeId=" + that.data.storeId,
        "1",
        "post", {
        // "storeId": that.data.storeId
      },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info('返回111===');
          console.info(info);
          if (info.code == 0) {
            that.setData({
              doorList: info.data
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
  },
  //门店下拉菜单发生变化
  storeDropdown(event) {
    //console.log(event)
    this.data.stores.map(it => {
      if (it.value === event.detail) {
        this.setData({
          storeId: it.value,
        })
      }
    })
    this.getDoorList("refresh")
    this.checkShopProduct(this.data.storeId)
  },
  // 查询门店是否有上架商品，决定是否显示商品点单按钮
  checkShopProduct: function (storeId) {
    let that = this
    if (!storeId) {
      that.setData({
        showShopBtn: false
      })
      return
    }
    http.request(
      "/member/store/hasOnSaleProduct/" + storeId,
      "1",
      "post", {
    },
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        if (info.code == 0) {
          that.setData({
            showShopBtn: info.data === true
          })
        }
      },
      function fail(info) {

      }
    )
  },
  // 开房间门
  openDoor: function (e) {
    let that = this;
    let roomId = that.data.roomItem.roomId;
    let storeId = that.data.roomItem.storeId;
    let type = e.currentTarget.dataset.type
    let tip = ''
    if(type == "1"){
      tip = '确定打开门和全部电源吗？'
    }else if(type == "2"){
      tip = '确定仅打开房间门锁吗？'
    }else if(type == "3"){
      tip = '确定仅打开房间灯光吗？'
    }
    // console.log(roomId);
    wx.showModal({
      title: '提示',
      content: tip,
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            // that.openBlueDoor();
            http.request(
              "/member/store/openRoomDoor/" + roomId,
              "1",
              "post", {
              "roomId": roomId,
              "type": type
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                console.info('返回111===');
                console.info(info);
                if (info.code == 0) {
                  wx.showToast({
                    title: '发送成功',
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
          }
          //如果用了密码锁的  生成开锁密码
          if (that.data.roomItem.lockData) {
            //获取随机密码
            http.request(
              "/member/store/getLockPwd",
              "1",
              "post", {
              "storeId": storeId,
              "roomId": roomId
            },
              app.globalData.userDatatoken.accessToken,
              "",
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
                        lock.blueDoorOpen(that.data.roomItem.lockData);
                      }
                    }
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
      }
    })
  },
  // 操作房间设备
  opRoom: function (e) {
    let that = this
    let roomId = that.data.roomItem.roomId;
    let type = e.currentTarget.dataset.type
    let tip = ''
    //1 开门开电 2关门关电  3仅开门  4仅关门  5仅开灯 6仅关灯
    if(type == "1"){
      tip = '确定打开门和全部电源吗？'
    }else if(type == "2"){
      tip = '确定关闭门和全部电源吗？'
    }else if(type == "3"){
      tip = '确定仅打开房间门锁吗？'
    }else if(type == "4"){
      tip = '确定仅关闭房间门锁吗？'
    }else if(type == "5"){
      tip = '确定仅打开房间灯光吗？'
    }else if(type == "6"){
      tip = '确定仅关闭房间灯光吗？'
    }
    wx.showModal({
      title: '提示',
      content: tip,
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/opRoom",
              "1",
              "post", {
              "roomId": roomId,
              "type": type
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                console.info('返回111===');
                console.info(info);
                if (info.code == 0) {
                  wx.showToast({
                    title: '操作成功',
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
          }
        }
      }
    })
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
            // that.getXiaLaListAdmin();
          }
        },
        function fail(info) {

        }
      )
    } else {
      //console.log('未登录失败！')
    }
  },
  // 打开大门
  openStoreDoor: function () {
    var that = this;
    if (!that.data.storeId) {
      wx.showModal({
        content: '请选择需要开门的门店',
        showCancel: false,
      })
    } else {
      http.request(
        "/member/store/openStoreDoor/" + that.data.storeId,
        "1",
        "post", {
      },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info(info);
          if (info.code == 0) {
            wx.showToast({
              title: "操作成功",
              icon: 'success'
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
    // console.info(id);

  },
  openStoreDoorById: function (e) {
    var that = this;
    let room = e.currentTarget.dataset.room
    let storeId = room.storeId
    http.request(
      "/member/store/openStoreDoor/" + storeId,
      "1",
      "post", {
    },
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        console.info(info);
        if (info.code == 0) {
          wx.showToast({
            title: "操作成功",
            icon: 'success'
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

  },
  roomOp: function (e) {
    let room = e.currentTarget.dataset.room
    this.setData({
      roomItem: room,
      showRoomOp: true,
      roomId: room.roomId,
      roomName: room.roomName
    })
  },
  closeRoomOp: function () {
    this.setData({
      roomItem: {},
      showRoomOp: false,
      roomId: '',
      roomName: '',
    })
  },
  // ===== 蓝牙音箱（管理员） =====
  //订阅 BLE 连接状态，用于判断是否需要重新连接后再下发改名指令
  bindBtState() {
    var that = this
    if (that._btUnbind) {
      return
    }
    that._btUnbind = bleSpeaker.onStateChange(function (st) {
      that.setData({ btConnected: !!st.connected })
    })
  },
  unbindBtState() {
    if (this._btUnbind) {
      this._btUnbind()
      this._btUnbind = null
    }
  },
  //打开蓝牙音箱弹窗
  openBtSpeaker() {
    var that = this
    //隐藏房间控制弹层，避免两个弹层重叠
    that.setData({ showRoomOp: false, showBtSpeaker: true, btBusy: true, btConnected: false, btLoadingText: '正在获取音箱信息…' })
    that.bindBtState()
    http.request(
      '/member/device/bluetooth/info',
      '1',
      'post',
      { roomId: that.data.roomId },
      app.globalData.userDatatoken.accessToken,
      '获取中...',
      function success(info) {
        that.setData({ btBusy: false, btLoadingText: '' })
        if (info.code == 0) {
          that._btBleName = info.data.bleName
          that.setData({
            btInfo: info.data,
            //设备端最大音量无查询指令，这里回显本机上次设置的值
            btMaxVol: that.getBtMaxVol(),
          })
        } else {
          wx.showModal({ content: info.msg, showCancel: false })
        }
      },
      function fail(info) {
        that.setData({ btBusy: false, btLoadingText: '' })
      }
    )
  },
  closeBtSpeaker() {
    //关闭弹窗时确保不残留 BLE 连接（音箱只允许一条连接）
    bleSpeaker.disconnect().catch(function () { })
    this.setData({ showBtSpeaker: false, showRoomOp: true, btConnected: false })
  },
  //向服务端请求指令帧
  requestBtFrames(action, extra) {
    var that = this
    return new Promise(function (resolve, reject) {
      http.request(
        '/member/device/bluetooth/command',
        '1',
        'post',
        Object.assign({ roomId: that.data.roomId, action: action }, extra || {}),
        app.globalData.userDatatoken.accessToken,
        '',
        function success(info) {
          if (info.code == 0) {
            if (info.data && info.data.a2dpName) {
              that.setData({ 'btInfo.a2dpName': info.data.a2dpName, 'btInfo.bleName': info.data.bleName })
            }
            resolve(info.data)
          } else {
            reject(new Error(info.msg || '获取指令失败'))
          }
        },
        function fail(info) {
          reject(new Error('网络异常'))
        }
      )
    })
  },
  //一次性执行：连接 -> 认证 -> 写指令 -> 立即断开
  //音箱同一时间只允许一条 BLE 连接，管理员不能长期占用，否则用户端无法认证
  btRunOnce(task) {
    var that = this
    var bleName = that.data.btInfo.bleName
    if (!bleName) {
      return Promise.reject(new Error('缺少蓝牙音箱编码'))
    }
    bleSpeaker.setFrameProvider(that.requestBtFrames.bind(that))
    return bleSpeaker.runOnce(bleName, task).then(
      function (resp) {
        that.setData({ btConnected: false })
        return resp
      },
      function (err) {
        that.setData({ btConnected: false })
        throw err
      }
    )
  },
  //最大音量本地缓存（设备无查询指令，按房间记住上次设置值）
  getBtMaxVol() {
    try {
      var val = Number(wx.getStorageSync('btMaxVol_' + this.data.roomId))
      return val >= 50 && val <= 100 ? val : 100
    } catch (e) {
      return 100
    }
  },
  //设置音箱最大音量（50~100），设备持久化并对所有调音量路径生效
  onBtMaxVolSelect(e) {
    var that = this
    var volume = Number(e.currentTarget.dataset.value)
    if (!volume || that.data.btBusy) {
      return
    }
    var prevVol = that.data.btMaxVol
    that.setData({ btMaxVol: volume, btBusy: true, btLoadingText: '正在连接音箱并设置…' })
    that
      .btRunOnce(function () {
        return bleSpeaker.exec('maxVolume', { volume: volume })
      })
      .then(function (resp) {
        if (!resp || !resp.ok) {
          that.setData({ btBusy: false, btLoadingText: '', btMaxVol: prevVol })
          wx.showToast({ title: '最大音量设置失败', icon: 'none' })
          return
        }
        if (wx.vibrateShort) {
          wx.vibrateShort({ type: 'light' })
        }
        try {
          wx.setStorageSync('btMaxVol_' + that.data.roomId, volume)
        } catch (e) { }
        that.setData({ btBusy: false, btLoadingText: '' })
        wx.showToast({ title: '最大音量已设为' + volume + '%', icon: 'none' })
      })
      .catch(function (err) {
        that.setData({ btBusy: false, btLoadingText: '', btMaxVol: prevVol })
        wx.showToast({ title: (err && err.message) || '最大音量设置失败', icon: 'none' })
      })
  },
  //修改 A2DP 蓝牙名称（最多31字节，中文最多10个字）
  editBtName() {
    var that = this
    if (that.data.btBusy) {
      return
    }
    wx.showModal({
      title: '修改蓝牙名称',
      editable: true,
      placeholderText: '名称最长10个中文或字母',
      content: that.data.btInfo.a2dpName || '',
      success(res) {
        if (!res.confirm) {
          return
        }
        var name = (res.content || '').trim()
        if (!name) {
          wx.showToast({ title: '名称不能为空', icon: 'none' })
          return
        }
        if (that.utf8Length(name) > 31) {
          wx.showToast({ title: '名称最长10个中文或字母', icon: 'none' })
          return
        }
        that.saveBtName(name)
      },
    })
  },
  utf8Length(str) {
    var len = 0
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i)
      if (code < 0x80) len += 1
      else if (code < 0x800) len += 2
      else len += 3
    }
    return len
  },
  saveBtName(name) {
    var that = this
    that.setData({ btBusy: true, btLoadingText: '正在保存名称…' })
    http.request(
      '/member/device/bluetooth/saveName',
      '1',
      'post',
      { roomId: that.data.roomId, name: name },
      app.globalData.userDatatoken.accessToken,
      '保存中...',
      function success(info) {
        if (info.code == 0) {
          that.setData({
            'btInfo.a2dpName': info.data.a2dpName,
            'btInfo.bleName': info.data.bleName,
            btLoadingText: '正在连接音箱并写入名称…',
          })
          //一次性连接并认证，写入服务端返回的改名帧后立即断开
          that
            .btRunOnce(function () {
              return bleSpeaker.writeFrames(info.data.frames)
            })
            .then(function () {
              that.setData({ btBusy: false, btLoadingText: '', btConnected: false })
              wx.showToast({ title: '改名成功，音箱将断开需重新配对', icon: 'none', duration: 2500 })
            })
            .catch(function (err) {
              that.setData({ btBusy: false, btLoadingText: '', btConnected: false })
              wx.showModal({
                content: '名称已保存，但下发到音箱失败：' + ((err && err.message) || ''),
                showCancel: false,
              })
            })
        } else {
          that.setData({ btBusy: false, btLoadingText: '' })
          wx.showModal({ content: info.msg, showCancel: false })
        }
      },
      function fail(info) {
        that.setData({ btBusy: false, btLoadingText: '' })
      }
    )
  },
  runStoreYunlaba: function (e) {
    var that = this;
    if (!that.data.storeId) {
      wx.showModal({
        content: '请选择门店',
        showCancel: false,
      })
      return
    }
    wx.showModal({
      title: '提示',
      content: '喇叭将播放自定义提示内容，确定操作吗？',
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/runYunlaba",
              "1",
              "post", {
              "storeId": that.data.storeId,
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                console.info('返回111===');
                console.info(info);
                if (info.code == 0) {
                  wx.showToast({
                    title: '操作成功',
                    icon: 'success'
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
      }
    })
  },
  testYunlaba: function (e) {
    let that = this;
    let roomId = that.data.roomItem.roomId;
    let storeId = that.data.roomItem.storeId;
    wx.showModal({
      title: '提示',
      content: '喇叭将播放自定义提示内容，确定操作吗？',
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/runYunlaba",
              "1",
              "post", {
              "roomId": roomId,
              "storeId": storeId,
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                console.info('返回111===');
                console.info(info);
                if (info.code == 0) {
                  wx.showToast({
                    title: '操作成功',
                    icon: 'success'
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
      }
    })
  },
  // 清洁并结单
  clearAndFinish: function (e) {
    let that = this;
    let roomId = that.data.roomItem.roomId;
    let storeId = that.data.roomItem.storeId;
    wx.showModal({
      title: '注意提示',
      content: '注意！！！房间状态将变为空闲！并立即关电！如果有进行中的订单，订单将会被结束！请谨慎确认后再操作！！！',
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/clearAndFinish/" + roomId,
              "1",
              "get", {
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                // console.info('返回111===');
                // console.info(info);
                if (info.code == 0) {
                  wx.showToast({
                    title: '操作成功',
                    icon: 'success'
                  })
                  that.getDoorList();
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
      }
    })
  },
  // 结单
  finishOrder: function (e) {
    let that = this;
    let roomId = that.data.roomItem.roomId;
    let storeId = that.data.roomItem.storeId;
    wx.showModal({
      title: '注意提示',
      content: '注意！！！进行中的订单，将会被结束，并立即关电！！请谨慎确认后再操作！！！',
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/finishRoomOrder/" + roomId,
              "1",
              "get", {
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                // console.info('返回111===');
                // console.info(info);
                if (info.code == 0) {
                  wx.showToast({
                    title: '操作成功',
                    icon: 'success'
                  })
                  that.getDoorList();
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
      }
    })
  },
  disableRoom: function (e) {
    let that = this;
    let roomId = that.data.roomItem.roomId;
    wx.showModal({
      title: '提示',
      content: '确定修改房间状态吗？',
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/disableRoom/" + roomId,
              "1",
              "post", {
              "roomId": roomId
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                console.info('返回111===');
                console.info(info);
                if (info.code == 0) {
                  wx.showToast({
                    title: '操作成功',
                    icon: 'success'
                  })
                  that.getDoorList();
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
      }
    })
  },
  // 设为脏房
  setRoomDirty: function (e) {
    let that = this;
    let roomId = that.data.roomItem.roomId;
    wx.showModal({
      title: '提示',
      content: '该房间状态变成待清洁状态，并新增一条保洁任务。您是否确认设置此房间为脏房?',
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/setRoomDirty/" + roomId,
              "1",
              "post", {
              "roomId": roomId
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                if (info.code == 0) {
                  wx.showToast({
                    title: '操作成功',
                    icon: 'success'
                  })
                  that.getDoorList();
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
      }
    })
  },
  // 代下单
  toPlaceOrder: function () {
    this.setData({
      showRoomOp: false
    })
    wx.navigateTo({
      url: `/packageA/pages/placeOrder/placeOrder?id=${this.data.roomId}&roomName=${this.data.roomName}`
    })

  },
  showModal(e) {
    let that = this;
    if (that.data.roomItem.kongtiaoCount) {
      this.setData({
        kongtiaoShow: true,
        showRoomOp: false,
      });
    } else {
      wx.showModal({
        title: '温馨提示',
        content: '商家未开通空调控制功能',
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
    acControl.sendAcCommand("/member/store/controlKT", {
      roomId: this.data.roomId,
      cmd: cmd,
    });
  },
  opBlueLock(e){
    let that = this;
    let type = e.currentTarget.dataset.type
    if (that.data.roomItem.lockData) {
      if(type=="unlock"){
        lock.blueDoorOpen(that.data.roomItem.lockData);
      }else{
        lock.blueCloseOpen(that.data.roomItem.lockData);
      }
    }else{
      wx.showToast({
        title: '未使用蓝牙锁',
        icon: 'none'
      })
    }
  },
  openShop(){
    var that = this;
    if (!that.data.storeId) {
      wx.showModal({
        content: '请选择操作的门店',
        showCancel: false,
      })
    } else {
      http.request(
        "/member/store/opShop" ,
        "1",
        "post", {
          "storeId":  that.data.storeId,
          "open": true
      },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info(info);
          if (info.code == 0) {
            wx.showToast({
              title: "操作成功",
              icon: 'success'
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
  },
  closeShop(){
    var that = this;
    if (!that.data.storeId) {
      wx.showModal({
        content: '请选择操作的门店',
        showCancel: false,
      })
    } else {
      http.request(
        "/member/store/opShop" ,
        "1",
        "post", {
          "storeId":  that.data.storeId,
          "open": false
      },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info(info);
          if (info.code == 0) {
            wx.showToast({
              title: "操作成功",
              icon: 'success'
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
  },
  finishOrder2(e){
    var that = this;
    let roomId= e.currentTarget.dataset.room;
    let url = "/member/store/finishRoomOrder/" + roomId;
    if(that.data.userinfo.userType == 14){
      url = "/member/clear/finishRoomOrder/" + roomId;
    }
    wx.showModal({
      title: '注意提示',
      content: '注意！！！进行中的订单，将会被结束，并立即关电！！请谨慎确认后再操作！！！',
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              url,
              "1",
              "get", {
            },
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                // console.info('返回111===');
                // console.info(info);
                if (info.code == 0) {
                  wx.showToast({
                    title: '操作成功',
                    icon: 'success'
                  })
                  that.getDoorList();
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
      }
    })

  },
  upQrcode(){
    var that = this;
    let roomId= that.data.roomItem.roomId;
    http.request(
      "/member/store/upQrUrl?roomId="+roomId,
      "1",
      "post", {
      },
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        if (info.code == 0) {
          wx.showToast({
            title: '操作成功',
            icon: 'success'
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

  },
})
