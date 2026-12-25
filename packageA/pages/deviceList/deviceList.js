const app = getApp();
var http = require("../../../utils/http");
var lock = require("../../../utils/lock");
var util = require("../../../utils/util");
var acControl = require("../../../utils/acControl.js");
Page({
  /**
   * 页面的初始数据
   */
  data: {
    storeId: "",
    roomId: "",
    storeName: "",
    roomList: [],
    roomIndex: "",
    //设备类型清单统一取自 utils/util.js（含智能BOX），新增类型只需改 util.js
    deviceTypes: [{ value: "", text: "请选择类型" }].concat(util.getDeviceTypeOptions()),
    deviceTypeIndex: "",
    deviceType: "",
    //设备类型平铺选择面板
    showTypePanel: false,
    deviceTypeLabel: "设备类型",
    //房间平铺选择面板
    showRoomPanel: false,
    roomLabel: "房间",
    //添加设备弹窗内联平铺
    showAddType: false,
    showAddRoom: false,
    deviceList: [],
    isIpx: app.globalData.isIpx ? true : false,
    pageNo: 1,
    pageSize: 20,
    canLoadMore: true,
    loadingList: false,
    showAdd: false,
    deviceSn: "",
    shareDevice: false,
    beforeCloseFunction: null,
    lockList: [],
    showLockList: false,
    showLockOp: false,
    lockData: "",
    lockSn: "",
    setLockPwdShow: false,
    lockPwd: "",
    qrSn: "",
    showQrConfig: false,
    qrHour: "",
    qrPrice: "",
    //空调控制状态（智能BOX/三路控制器/智能语音喇叭）
    kongtiaoShow: false,
    acRoomId: "",
    //智能调档模块档位配置
    showGearConfig: false,
    gearDeviceId: "",
    gearPlays: [],
    gearTabIndex: 0,
    gearGrid: [],
    gearCurrentType: 0,
    gearSaving: false,
    gearRefreshing: false,
    gearIsCustom: false,
    gearCustomList: [],
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    this.setData({
      storeId: options.storeId,
      storeName: options.storeName,
    });
    this.setData({ beforeCloseFunction: this.beforeClose() });
  },

  /**
   * 生命周期函数--监听页面初次渲染完成
   */
  onReady() {},

  /**
   * 生命周期函数--监听页面显示
   */
  onShow() {
    this.getDeviceList("refresh");
    this.getRoomListAdmin();
  },

  /**
   * 生命周期函数--监听页面隐藏
   */
  onHide() {},

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload() {},

  /**
   * 页面相关事件处理函数--监听用户下拉动作
   */
  onPullDownRefresh() {
    let that = this;
    that.setData({
      pageNo: 1,
      canLoadMore: true,
      deviceList: [],
    });
    that.getDeviceList("refresh");
    wx.stopPullDownRefresh();
  },

  /**
   * 页面上拉触底事件的处理函数
   */
  onReachBottom() {
    let that = this;
    that.loadMore();
  },
  // 加载更多（触底或点击底部提示都会调用）
  loadMore() {
    if (this.data.canLoadMore && !this.data.loadingList) {
      this.getDeviceList("");
    }
  },

  /**
   * 用户点击右上角分享
   */
  onShareAppMessage() {},
  beforeClose() {
    // 这里一定要用箭头函数，否则访问不到this
    return (type) => {
      //console.log(type)
      if (type === "cancel") {
        // 点击取消
        return true;
      } else {
        // 点击确定
      }
    };
  },
  //管理员获取房间下拉列表数据
  getRoomListAdmin: function () {
    var that = this;
    //if (app.globalData.isLogin)
    {
      http.request(
        "/member/store/getRoomList/" + that.data.storeId,
        "1",
        "get",
        {},
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info("下拉房间数据===");
          if (info.code == 0) {
            let roomList = [];
            info.data.map((it) => {
              roomList.push({ text: it.key, value: it.value });
            });
            roomList.unshift({ text: "全部房间", value: "" });
            that.setData({
              roomList: roomList,
            });
          } else {
            wx.showModal({
              content: info.msg,
              showCancel: false,
            });
          }
        },
        function fail(info) {}
      );
    }
  },
  // 获取设备列表
  getDeviceList: function (e) {
    let that = this;
    if (app.globalData.isLogin) {
      if (e == "refresh") {
        //刷新，page变为1（并强制解除上一次请求的锁，否则筛选/下拉会被拦截成空列表）
        that.setData({
          deviceList: [],
          pageNo: 1,
          canLoadMore: true,
          loadingList: false,
        });
      }
      //防止上拉连续触发导致重复请求同一页、列表重复
      if (that.data.loadingList) return;
      var reqPage = that.data.pageNo;
      that.setData({
        loadingList: true,
      });
      http.request(
        "/member/device/getDevicePage",
        "1",
        "post",
        {
          pageNo: reqPage,
          pageSize: that.data.pageSize,
          type: that.data.deviceType,
          storeId: that.data.storeId,
          roomId: that.data.roomId,
        },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          that.setData({
            loadingList: false,
          });
          if (info.code == 0) {
            var list = info.data.list || [];
            if (list.length === 0) {
              that.setData({
                canLoadMore: false,
              });
            } else {
              list.forEach((item) => {
                item.typeName = util.getDeviceTypeName(item.type);
              });
              var arrs = that.data.deviceList.concat(list);
              that.setData({
                deviceList: arrs,
                pageNo: reqPage + 1,
                canLoadMore: arrs.length < info.data.total,
              });
            }
          } else {
            wx.showModal({
              content: info.msg,
              showCancel: false,
            });
          }
        },
        function fail(info) {
          that.setData({
            loadingList: false,
          });
        }
      );
    }
  },
  //筛选平铺面板：展开/收起（互斥）
  toggleRoomPanel() {
    this.setData({
      showRoomPanel: !this.data.showRoomPanel,
      showTypePanel: false,
    });
  },
  toggleTypePanel() {
    this.setData({
      showTypePanel: !this.data.showTypePanel,
      showRoomPanel: false,
    });
  },
  closePanels() {
    this.setData({
      showRoomPanel: false,
      showTypePanel: false,
    });
  },
  //筛选平铺面板：选中房间（"" 为全部房间）
  pickRoom(e) {
    const value = e.currentTarget.dataset.value;
    const target = this.data.roomList.find((it) => it.value === value);
    this.setData({
      roomId: value,
      roomLabel: value === "" ? "房间" : target.text,
      showRoomPanel: false,
    });
    this.getDeviceList("refresh");
  },
  //筛选平铺面板：选中某类型（"" 为全部）
  pickType(e) {
    const value = e.currentTarget.dataset.value;
    const target = this.data.deviceTypes.find((it) => it.value === value);
    this.setData({
      deviceType: value,
      deviceTypeLabel: value === "" ? "设备类型" : target.text,
      showTypePanel: false,
    });
    this.getDeviceList("refresh");
  },
  // 添加
  add() {
    this.setData({
      showAdd: true,
    });
  },
  //添加设备弹窗：类型平铺展开/收起
  toggleAddType() {
    this.setData({
      showAddType: !this.data.showAddType,
      showAddRoom: false,
    });
  },
  pickAddType(e) {
    this.setData({
      deviceTypeIndex: e.currentTarget.dataset.index,
      showAddType: false,
    });
  },
  bindStoreSelect: function (e) {
    console.log(e.detail.value);
    if (e.detail.value && e.detail.value != 0) {
      var that = this;
      that.setData({
        roomIndex: "",
      });
      that.getRoomListAdmin();
    }
  },
  //添加设备弹窗：房间平铺展开/收起
  toggleAddRoom() {
    this.setData({
      showAddRoom: !this.data.showAddRoom,
      showAddType: false,
    });
  },
  pickAddRoom(e) {
    this.setData({
      roomIndex: e.currentTarget.dataset.index,
      showAddRoom: false,
    });
  },
  changeSwitchStatus: function () {
    this.setData({
      shareDevice: !this.data.shareDevice, // 根据当前状态取反
    });
    console.log(this.data.shareDevice);
  },
  submitAdd: function () {
    var that = this;
    if (!that.data.deviceSn) {
      wx.showToast({
        title: "请输入设备编号",
        icon: "error",
      });
      return;
    }
    if (!that.data.deviceTypeIndex || that.data.deviceTypeIndex == 0) {
      wx.showToast({
        title: "请选择设备类型",
        icon: "error",
      });
      return;
    }
    var deviceType = that.data.deviceTypes[that.data.deviceTypeIndex].value;
    //蓝牙音箱必须绑定到房间
    if (deviceType === 20 && (that.data.roomIndex === "" || that.data.roomIndex == 0)) {
      wx.showToast({
        title: "蓝牙音箱必须选择房间",
        icon: "none",
      });
      return;
    }
    var roomId = "";
    if (that.data.roomIndex != 0) {
      roomId = that.data.roomList[that.data.roomIndex].value;
    }
    //保存数据
    if (app.globalData.isLogin) {
      http.request(
        "/member/store/addDevice",
        "1",
        "post",
        {
          deviceSn: that.data.deviceSn,
          shareDevice: that.data.shareDevice,
          deviceType: deviceType,
          storeId: that.data.storeId,
          roomId: roomId,
        },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          console.info("返回111===");
          if (info.code == 0) {
            wx.showToast({
              title: "添加成功",
              icon: "success",
            });
            that.setData({
              deviceSn: "",
            });
            that.getDeviceList("refresh");
          } else {
            wx.showModal({
              content: info.msg,
              showCancel: false,
            });
          }
        },
        function fail(info) {}
      );
    }
  },
  cancelAdd: function () {
    this.setData({
      deviceTypeIndex: "",
      roomIndex: "",
      shareDevice: false,
      deviceSn: "",
    });
  },
  delDevice: function (e) {
    var that = this;
    var deviceId = e.currentTarget.dataset.id;
    wx.showModal({
      title: "提示",
      content: "确定删除此设备绑定吗？为了避免误操作，仅允许超管删除",
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/delDevice/" + deviceId,
              "1",
              "post",
              {},
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                console.info("返回111===");
                if (info.code == 0) {
                  wx.showToast({
                    title: "删除成功",
                    icon: "success",
                  });
                  that.getDeviceList("refresh");
                } else {
                  wx.showModal({
                    content: info.msg,
                    showCancel: false,
                  });
                }
              },
              function fail(info) {}
            );
          }
        }
      },
    });
  },
  checkBall: function (e) {
    var that = this;
    var deviceId = e.currentTarget.dataset.id;
    wx.showModal({
      title: "提示",
      content: "请将台球全部放入锁球器/锁球柜中，不要堆叠摆放台球！",
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          wx.showLoading({
            title: "检测中....",
          });
          if (app.globalData.isLogin) {
            http.request(
              "/member/store/checkBall/" + deviceId,
              "1",
              "post",
              {},
              app.globalData.userDatatoken.accessToken,
              "",
              function success(info) {
                wx.hideLoading();
                if (info.code == 0) {
                  if (info.data) {
                    wx.showModal({
                      title: "提示",
                      content: "全部球已正常归还",
                      showCancel: false,
                      complete: (res) => {
                        if (res.cancel) {
                        }
                        if (res.confirm) {
                        }
                      },
                    });
                  } else {
                    wx.showModal({
                      title: "提示",
                      content:
                        "归还检测不通过！请检查球是否归还完毕，不要堆叠摆放台球！",
                      showCancel: false,
                      complete: (res) => {
                        if (res.cancel) {
                        }
                        if (res.confirm) {
                        }
                      },
                    });
                  }
                } else {
                  wx.showModal({
                    content: info.msg,
                    showCancel: false,
                  });
                }
              },
              function fail(info) {
                wx.hideLoading();
                wx.showToast({
                  title: "请求失败",
                  icon: "error",
                });
              }
            );
          }
        }
      },
    });
  },
  lockAotuOpen: function () {
    var that = this;
    if (that.data.lockData) {
      wx.showModal({
        title: "提示",
        content:
          "请打开手机蓝牙，靠近门锁操作！锁常开=开锁后不会自动关锁，除非收到关锁指令。您确认设置锁常开吗？",
        complete: (res) => {
          if (res.confirm) {
            wx.showLoading({
              title: "请靠近门锁",
            });
            lock.setAotuLockTime(that.data.lockData, 0);
          }
        },
      });
    }
  },
  lockAotuClose: function () {
    var that = this;
    if (that.data.lockData) {
      wx.showModal({
        title: "提示",
        content:
          "请打开手机蓝牙，靠近门锁操作！锁自动关=每次开锁10秒后，锁会自动关闭。您确认设置锁自动关吗？",
        complete: (res) => {
          if (res.confirm) {
            wx.showLoading({
              title: "请靠近门锁",
            });
            lock.setAotuLockTime(that.data.lockData, 10);
          }
        },
      });
    }
  },
  lockConfigWifi: function () {
    var that = this;
    if (that.data.lockData) {
      wx.showModal({
        title: "提示",
        content: "仅带Wifi功能的智能锁支持，您是否确认配置？",
        complete: (res) => {
          if (res.cancel) {
          }
          if (res.confirm) {
            wx.navigateTo({
              url: "../configLockWifi/index?lockData=" + that.data.lockData,
            });
          }
        },
      });
    } else {
      wx.showToast({
        title: "锁数据异常",
      });
    }
  },

  getLockList: function (e) {
    var that = this;
    var deviceId = e.currentTarget.dataset.id;
    http.request(
      "/member/store/getLockList/" + deviceId,
      "1",
      "post",
      {},
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        console.info("返回111===");
        if (info.code == 0) {
          let list = info.data;
          if (list) {
            list.forEach((v) => {
              if (v.rssi >= -75) {
                v.rssi = "强(" + v.rssi + ")";
              } else if (v.rssi >= -85) {
                v.rssi = "中(" + v.rssi + ")";
              } else {
                v.rssi = "弱(" + v.rssi + ")";
              }
            });
          }
          that.setData({
            showLockList: true,
            lockList: list,
          });
        } else {
          wx.showModal({
            content: info.msg,
            showCancel: false,
          });
        }
      },
      function fail(info) {}
    );
  },
  closeLockList: function (e) {
    this.setData({
      lockList: [],
      showLockList: false,
    });
  },
  lockOption: function (e) {
    var that = this;
    var lockData = e.currentTarget.dataset.lock;
    var sn = e.currentTarget.dataset.sn;
    that.setData({
      lockData: lockData,
      lockSn: sn,
      showLockOp: true,
    });
  },
  closeLockOp: function (e) {
    this.setData({
      lockData: "",
      lockSn: "",
      showLockOp: false,
    });
  },
  setLockPwdShow: function () {
    let that = this;
    if (that.data.lockData) {
      that.setData({
        setLockPwdShow: true,
      });
    } else {
      wx.showToast({
        title: "锁数据异常",
        icon: "error",
      });
    }
  },
  confirmSetLockPwd: function () {
    var that = this;
    var lockData = that.data.lockData;
    if (lockData) {
      if (!that.data.lockPwd || that.data.lockPwd < 100000) {
        wx.showToast({
          title: "密码不合法",
          icon: "error",
        });
      } else {
        lock.setLockPwd(lockData, that.data.lockPwd);
        that.setData({
          setLockPwdShow: false,
        });
      }
    } else {
      wx.showToast({
        title: "锁数据异常",
      });
    }
  },
  queryLockPwd: function () {
    let that = this;
    if (that.data.lockData) {
      lock.queryLockPwd(that.data.lockData);
    } else {
      wx.showToast({
        title: "锁数据异常",
      });
    }
  },
  addLockCard: function () {
    var that = this;
    if (that.data.lockData) {
      lock.addCard(that.data.lockData);
    } else {
      wx.showToast({
        title: "锁数据异常",
      });
    }
  },
  updateLockTime: function () {
    var that = this;
    let lockData = that.data.lockData;
    if (lockData) {
      let plugin = lock.getPlugin();
      wx.showLoading({ title: `请靠近门锁` });
      const timestamp = Date.now();
      plugin
        .setLockTime({
          lockData: lockData,
          serverTime: timestamp,
        })
        .then((res) => {
          console.log("updateLockTime success");
          if (res.errorCode === 0) {
            //再打开远程控制开关
            plugin
              .setRemoteUnlockSwitchState({
                enable: true,
                lockData: lockData,
              })
              .then((res) => {
                console.log("setRemoteUnlockSwitchState");
                wx.hideLoading();
                if (res.errorCode === 0) {
                  that.postLockData(res.lockData, that.data.lockSn);
                  wx.showToast({
                    title: "设置成功",
                    icon: "success",
                  });
                } else {
                  wx.showModal({
                    content: `失败：${res.errorMsg}`,
                    showCancel: false,
                  });
                }
              });
          } else {
            wx.hideLoading();
            wx.showModal({
              content: `设置失败：${res.errorMsg}`,
              showCancel: false,
            });
          }
        });
    } else {
      wx.showToast({
        title: "锁数据异常",
      });
    }
  },
  postLockData(upData, sn) {
    var that = this;
    http.request(
      "/member/store/updateRoomLock",
      "1",
      "post",
      {
        upData: upData,
        sn: sn,
      },
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        if (info.code == 0) {
          wx.hideLoading();
          wx.showToast({
            title: "操作成功",
          });
        } else {
          wx.hideLoading();
          wx.showModal({
            content: "操作失败:" + info.msg,
            showCancel: false,
          });
        }
      },
      function fail(info) {
        wx.hideLoading();
        wx.showToast({
          title: "操作失败",
          icon: "error",
        });
      }
    );
  },
  unlock: function () {
    let that = this;
    let lockData = that.data.lockData;
    if (lockData) {
      lock.blueDoorOpen(lockData);
    } else {
      wx.showToast({
        title: "锁数据异常",
      });
    }
  },
  oplock: function () {
    let that = this;
    let lockData = that.data.lockData;
    if (lockData) {
      lock.blueCloseOpen(lockData);
    } else {
      wx.showToast({
        title: "锁数据异常",
      });
    }
  },
  resetLock: function () {
    let that = this;
    wx.showModal({
      title: "重要提示",
      content:
        "恢复出厂将还原锁未初始状态! 系统将不能控制,可再次通过初始化门锁重新恢复。",
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          wx.showModal({
            title: "提示",
            content: "您是否确认将此智能锁恢复出厂设置?",
            complete: (res) => {
              if (res.cancel) {
              }
              if (res.confirm) {
                let lockData = that.data.lockData;
                if (lockData) {
                  wx.showLoading({ title: `请靠近门锁` });
                  lock.handleResetLock(lockData);
                } else {
                  wx.showToast({
                    title: "锁数据异常",
                  });
                }
              }
            },
          });
        }
      },
    });
  },
  initLock: function () {
    wx.showModal({
      title: "提示",
      content:
        "仅当门锁发出‘请添加管理员’时，门锁才可以被初始化！一般用于第一次安装锁使用，正常使用的门锁不需要初始化！",
      complete: (res) => {
        if (res.cancel) {
        }
        if (res.confirm) {
          wx.showModal({
            title: "警告",
            content: "您是否确认初始化此智能锁？",
            complete: (res) => {
              if (res.cancel) {
              }
              if (res.confirm) {
              }
            },
          });
        }
      },
    });
  },
  configQrPrice(e) {
    var that = this;
    var sn = e.currentTarget.dataset.sn;
    http.request(
      "/member/store/getQrConfig?sn="+sn,
      "1",
      "post",
      {
      },
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        if (info.code == 0) {
          that.setData({
            qrSn: sn,
            showQrConfig: true,
            qrPrice: info.data.qrPrice,
            qrHour: info.data.qrHour,
          });
        } else {
          wx.showModal({
            content: "操作失败:" + info.msg,
            showCancel: false,
          });
        }
      },
      function fail(info) {
        wx.showToast({
          title: "操作失败",
          icon: "error",
        });
      }
    );
    
  },
  closeQrConfig() {
    this.setData({
      qrSn: "",
      showQrConfig: false,
      qrHour: "",
      qrPrice: "",
    });
  },
  onInput(e) {
    const field = e.currentTarget.dataset.type;
    const value = e.detail.value;
    this.setData({
      [field]: value,
    });
  },
  //设备打开/关闭
  deviceOpen(e) {
    this.deviceControl(e.currentTarget.dataset.id, "on");
  },
  deviceClose(e) {
    this.deviceControl(e.currentTarget.dataset.id, "off");
  },
  deviceControl(deviceId, cmd) {
    var that = this;
    var isOpen = cmd === "on";
    wx.showLoading({
      title: isOpen ? "正在打开…" : "正在关闭…",
      mask: true,
    });
    http.request(
      "/member/device/control",
      "1",
      "post",
      {
        deviceId: deviceId,
        cmd: cmd,
      },
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        wx.hideLoading();
        if (info.code == 0) {
          wx.showToast({
            title: isOpen ? "已发送打开指令" : "已发送关闭指令",
          });
        } else {
          wx.showModal({
            content: info.msg,
            showCancel: false,
          });
        }
      },
      function fail(info) {
        wx.hideLoading();
        wx.showToast({
          title: "操作失败",
          icon: "error",
        });
      }
    );
  },
  saveQrConfig() {
    var that = this;
    if (that.data.qrHour && that.data.qrPrice) {
      http.request(
        "/member/store/setQrConfig",
        "1",
        "post",
        {
          qrHour: that.data.qrHour,
          qrPrice: that.data.qrPrice,
          sn: that.data.qrSn,
        },
        app.globalData.userDatatoken.accessToken,
        "",
        function success(info) {
          if (info.code == 0) {
            wx.showToast({
              title: "操作成功",
            });
            that.closeQrConfig();
          } else {
            wx.showModal({
              content: "操作失败:" + info.msg,
              showCancel: false,
            });
          }
        },
        function fail(info) {
          wx.showToast({
            title: "操作失败",
            icon: "error",
          });
        }
      );
    } else {
      wx.showToast({
        title: "请输入价格和时长",
        icon: "none",
      });
    }
  },

  // ===== 空调控制（智能BOX/三路控制器/智能语音喇叭，交互与接口同 roomList） =====
  showAcModal(e) {
    var roomId = e.currentTarget.dataset.room;
    if (!roomId) {
      wx.showToast({
        title: "该设备未绑定房间，无法控制空调",
        icon: "none",
      });
      return;
    }
    this.setData({
      kongtiaoShow: true,
      acRoomId: roomId,
    });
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
      roomId: this.data.acRoomId,
      cmd: cmd,
    });
  },
  // 空调学习：弹窗内容待定，先占位
  learnAc() {
    // TODO: 空调学习弹窗内容待定，确定后替换此处交互
    wx.showToast({
      title: "空调学习功能开发中",
      icon: "none",
    });
  },

  // ===== 智能调档模块：档位玩法配置 =====
  // 构造自定义档位的 40 档编辑列表
  buildGearCustomList(cards) {
    var list = [];
    for (var i = 0; i < 40; i++) {
      var value = cards && cards[i] != null ? Number(cards[i]) : 0;
      // 0 档显示为空，突出占位提示「0」，避免 40 个输入框全部显示 0
      list.push({ gate: i + 1, cards: isNaN(value) || value <= 0 ? "" : value });
    }
    return list;
  },
  openGearConfig(e) {
    var that = this;
    var deviceId = e.currentTarget.dataset.id;
    that.setData({
      showGearConfig: true,
      gearDeviceId: deviceId,
      gearPlays: [],
      gearGrid: [],
      gearTabIndex: 0,
      gearCurrentType: 0,
      gearIsCustom: false,
      gearCustomList: that.buildGearCustomList([]),
    });
    wx.showLoading({ title: "加载中..." });
    http.request(
      "/member/device/getGearConfig?deviceId=" + deviceId,
      "1",
      "get",
      {},
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        wx.hideLoading();
        if (info.code == 0) {
          var gearType = info.data.gearType || 1;
          var plays = (info.data.plays || []).slice();
          // 前端追加「自定义」页签，档位由用户自行填写
          plays.push({ type: 4, name: "自定义", brand: "", gearCount: 40, gears: [] });
          var index = 0;
          for (var i = 0; i < plays.length; i++) {
            if (plays[i].type === gearType) {
              index = i;
              break;
            }
          }
          var play = plays[index];
          var isCustom = !!(play && play.type === 4);
          that.setData({
            gearPlays: plays,
            gearCurrentType: gearType,
            gearTabIndex: index,
            gearIsCustom: isCustom,
            gearGrid: play && !isCustom ? play.gears || [] : [],
            gearCustomList: that.buildGearCustomList(info.data.customGears || []),
          });
        } else {
          that.setData({ showGearConfig: false });
          wx.showModal({ content: info.msg, showCancel: false });
        }
      },
      function fail() {
        wx.hideLoading();
        that.setData({ showGearConfig: false });
        wx.showToast({ title: "加载失败", icon: "error" });
      }
    );
  },
  selectGearTab(e) {
    var index = Number(e.currentTarget.dataset.index);
    var play = this.data.gearPlays[index];
    var isCustom = !!(play && play.type === 4);
    this.setData({
      gearTabIndex: index,
      gearIsCustom: isCustom,
      gearGrid: play && !isCustom ? play.gears || [] : [],
    });
  },
  onCustomCardsInput(e) {
    var index = Number(e.currentTarget.dataset.index);
    var raw = (e.detail.value || "").replace(/[^\d]/g, "");
    if (raw.length > 3) {
      raw = raw.slice(0, 3);
    }
    this.setData({
      ["gearCustomList[" + index + "].cards"]: raw,
    });
  },
  // 扫后台「调档二维码」，把 40 个牌数自动填入自定义档位（填充后仍可手动修改）
  scanGearQrcode() {
    var that = this;
    wx.scanCode({
      onlyFromCamera: false,
      scanType: ["qrCode"],
      success: function (res) {
        var text = res && res.result ? String(res.result).trim() : "";
        var items = text.split(/[,，;；\s]+/).filter(function (item) {
          return item !== "";
        });
        if (items.length !== 40) {
          wx.showToast({ title: "该二维码不是40档档位表", icon: "none" });
          return;
        }
        var cards = [];
        for (var i = 0; i < items.length; i++) {
          if (!/^\d+$/.test(items[i]) || Number(items[i]) > 200) {
            wx.showToast({ title: "第" + (i + 1) + "档数据不合法", icon: "none" });
            return;
          }
          cards.push(String(Number(items[i])));
        }
        var list = [];
        for (var g = 0; g < 40; g++) {
          // 0 表示主板不支持该档位，输入框统一显示为空
          list.push({ gate: g + 1, cards: cards[g] === "0" ? "" : cards[g] });
        }
        that.setData({ gearCustomList: list });
        wx.showToast({ title: "已填充，可手动修改", icon: "success" });
      },
      fail: function () {
        // 用户取消扫码，不提示
      },
    });
  },
  closeGearConfig() {
    this.setData({
      showGearConfig: false,
      gearPlays: [],
      gearGrid: [],
      gearIsCustom: false,
      gearCustomList: [],
    });
  },
  saveGearConfig() {
    var that = this;
    var play = that.data.gearPlays[that.data.gearTabIndex];
    if (!play || that.data.gearSaving) {
      return;
    }
    var params = {
      deviceId: that.data.gearDeviceId,
      gearType: play.type,
    };
    if (play.type === 4) {
      var list = that.data.gearCustomList || [];
      var customGears = [];
      var hasValid = false;
      for (var i = 0; i < list.length; i++) {
        var raw = list[i].cards;
        var value = raw === "" || raw == null ? 0 : parseInt(raw, 10);
        if (isNaN(value) || value < 0 || value > 200) {
          wx.showToast({ title: i + 1 + "档牌数不合法", icon: "none" });
          return;
        }
        customGears.push(value);
        if (value > 0) {
          hasValid = true;
        }
      }
      if (customGears.length !== 40) {
        wx.showToast({ title: "自定义档位需共40档", icon: "none" });
        return;
      }
      if (!hasValid) {
        wx.showToast({ title: "请至少填写一个档位的牌数", icon: "none" });
        return;
      }
      params.customGears = customGears;
    }
    that.setData({ gearSaving: true });
    http.request(
      "/member/device/saveGearConfig",
      "1",
      "post",
      params,
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        that.setData({ gearSaving: false });
        if (info.code == 0) {
          wx.showToast({ title: play.type === 4 ? "保存成功" : "已切换为" + play.name, icon: "success" });
          that.closeGearConfig();
          that.getDeviceList("refresh");
        } else {
          wx.showModal({ content: info.msg, showCancel: false });
        }
      },
      function fail() {
        that.setData({ gearSaving: false });
        wx.showToast({ title: "保存失败", icon: "error" });
      }
    );
  },
  /**
   * 刷新调档模块配置
   * 把本地已保存的玩法与档位表重新上传 IOT，由 IOT 按档位表判定玩法并下发设备，
   * 用于设备/平台数据不一致时的一次性对齐（不改动用户已保存的配置）
   */
  refreshGearConfig(e) {
    var that = this;
    var deviceId = e.currentTarget.dataset.id;
    if (!deviceId || that.data.gearRefreshing) {
      return;
    }
    that.setData({ gearRefreshing: true });
    wx.showLoading({ title: "同步中", mask: true });
    http.request(
      "/member/device/getGearConfig?deviceId=" + deviceId,
      "1",
      "get",
      {},
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        if (info.code != 0) {
          wx.hideLoading();
          that.setData({ gearRefreshing: false });
          wx.showModal({ content: info.msg, showCancel: false });
          return;
        }
        var data = info.data || {};
        var gearType = data.gearType || 1;
        var params = {
          deviceId: deviceId,
          gearType: gearType,
        };
        // 自定义玩法需要带上 40 档表，其余玩法由服务端按预置档位表补全后上传
        if (gearType === 4) {
          params.customGears = data.customGears || [];
        }
        http.request(
          "/member/device/saveGearConfig",
          "1",
          "post",
          params,
          app.globalData.userDatatoken.accessToken,
          "",
          function resSuccess(res) {
            wx.hideLoading();
            that.setData({ gearRefreshing: false });
            if (res.code == 0) {
              wx.showToast({ title: "已同步到设备", icon: "success" });
            } else {
              wx.showModal({ content: res.msg, showCancel: false });
            }
          },
          function resFail() {
            wx.hideLoading();
            that.setData({ gearRefreshing: false });
            wx.showToast({ title: "同步失败", icon: "error" });
          }
        );
      },
      function fail() {
        wx.hideLoading();
        that.setData({ gearRefreshing: false });
        wx.showToast({ title: "获取配置失败", icon: "error" });
      }
    );
  },
  noop() {},
});
