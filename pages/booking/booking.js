// pages/doorList/doorList.js
const app = getApp();
var http = require('../../utils/http');
var util1 = require('../../utils/util.js');
var Moment = require("../../lib/moment.js");
Page({

  /**
   * 页面的初始数据
   */
  data: {
    statusBarHeight: '',
    titleBarHeight: '',
    storeId: '',
    storeEnvImg: [],//图片数组
    bannerImg: [],//banner
    doorinfodata: {},//门店信息
    roomClass: [],//房间种类筛选
    timeselectindex: 0,//日期选择索引值
    timebg_primary: 'bg-primary',
    timebg_primary_no: '',
    timeDayArr: [],//时间展示日期：年月日
    timeWeekArr: [],//时间展示：星期
    doorlistArr: [],//房间数组
    timeHourArr: [],//小时数组
    timeHourAllArr: [],//所有门店小时数组
    isLogin: app.globalData.isLogin,
    popshow: false,
    wifiShow: false,
    simpleModel: '',//简洁模式
    maoHeight: 0,//锚链接跳转高度
    tabIndex: '',
    show: false,
    lat: '',
    lon: '',
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    this.setData({
      isLogin: app.globalData.isLogin,
    })
    console.log("onLoad index");
    var that = this;
    that.getTap();
    console.log(options);
    var storeId = '';
    if (options.storeId) {
      storeId = options.storeId;
      wx.setStorageSync('global_store_id', storeId);
    }
    if (!storeId) {
      storeId = wx.getStorageSync('global_store_id', storeId);
    }
    that.setData({
      storeId: storeId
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
    console.log("onShow index");
    var that = this;
    that.setData({
      isLogin: app.globalData.isLogin,
      doorlistArr: [],
    })
    console.log('门店id:' + that.data.storeId)
    if (that.data.storeId) {
      that.loadingtime();
      that.getLocation().then((res) => {
        that.getStoreInfodata();
      }).catch(res => {
        that.getStoreInfodata();
      });

      that.getDoorListdata();
    }

  },
  popClose: function () {
    this.setData({ popshow: false })
  },
  loadingtime: function () {
    var that = this;
    var date = new Date(); //获取当前时间
    var year = date.getFullYear(); //获取当前年份
    var month = date.getMonth() + 1; //获取当前月份
    var day = date.getDate(); //获取当前日期    
    var atimestring = year + '-' + month + '-' + day
    var atimestring1 = [year, month, day].map(util1.formatNumber).join('-')
    //console.log('atimestring1===11111');
    //console.log(atimestring1);

    var atimelist = that.getDates(5, atimestring1);
    var alist1 = [];
    var alist2 = [];
    for (var i = 0; i < atimelist.length; i++) {
      alist1.push(atimelist[i].month + '.' + atimelist[i].day)
      alist2.push(atimelist[i].week)
    }
    that.setData({
      timeDayArr: alist1,
      timeWeekArr: alist2
    })
  },
  //获取当前时间多少天后的日期和对应星期
  getDates: function (days, todate) {//todate默认参数是当前日期，可以传入对应时间
    var dateArry = [];
    for (var i = 0; i < days; i++) {
      var dateObj = this.dateLater(todate, i);
      dateArry.push(dateObj)
    }
    return dateArry;
  },
  /**
   * 传入时间后几天
   * param：传入时间：dates:"2019-04-12",later:往后多少天
   */
  dateLater: function (dates, later) {
    let dateObj = {};
    let show_day = new Array('周日', '周一', '周二', '周三', '周四', '周五', '周六');
    let date = new Date(dates);
    date.setDate(date.getDate() + later);
    let day = date.getDay();
    dateObj.year = date.getFullYear();
    dateObj.month = ((date.getMonth() + 1) < 10 ? ("0" + (date.getMonth() + 1)) : date.getMonth() + 1);
    dateObj.day = (date.getDate() < 10 ? ("0" + date.getDate()) : date.getDate());

    dateObj.week = show_day[day];
    return dateObj;
  },

  /**
   * 生命周期函数--监听页面隐藏
   */
  onHide() {

  },

  /**
   * 生命周期函数--监听页面卸载
   */
  onUnload() {

  },

  /**
   * 用户点击右上角分享
   */
  onShareAppMessage() {

  },
  getTap() {
    const SelectorQuery = wx.createSelectorQuery();
    SelectorQuery.select('#toolbar').boundingClientRect();
    // SelectorQuery.exec(res => {
    //   this.setData({ maoHeight: res[0] + 200 })
    // })
  },
  showWifi() {
    this.setData({
      wifiShow: true
    })
  },
  goTencentMap(e) {
    const store = this.data.doorinfodata;
    wx.openLocation({
      latitude: store.lat,
      longitude: store.lon,
      name: store.storeName,
      address: store.address,
      scale: 28,
    });
  },
  goGuide() {
    wx.navigateTo({
      url: `/packageA/pages/guide/guide?storeId=${this.data.storeId}`,
    });
  },
  //续费
  onclickxufei: function () {
    wx.showToast({
      title: '未找到订单',
      icon: 'none'
    })
  },
  // 打开地图
  goMap(store) {
    wx.openLocation({
      latitude: store.lat,
      longitude: store.lon,
      name: store.storeName,
      address: store.address,
      scale: 28
    })
  },
  goYuyue() {
    wx.navigateTo({
      url: `/pages/booking/booking?storeId=${this.data.storeId}`
    })
  },
  goIndexPage() {
    console.log(this.data.storeId)
    wx.navigateTo({
      url: '/pages/doorList/doorList?storeId=' + this.data.storeId,
    })
  },
  goDoorDetail() {
    var that = this;
    wx.navigateTo({
      url: '../doorDetail/doorDetail?storeId=' + that.data.storeId,
    })
  },
  tempArr: function (key) {
    Object.keys(aobject.disabledTimeSlot).sort().forEach(function (key) {
      requestArr.push(key + '=' + aobject.disabledTimeSlot[key]);
    });
  },
  // 待清洁房间是否允许预订：本地门店配置缺失（网络异常或未加载）时重新拉取，避免误判为"禁止预订"
  resolveClearOpen(cb) {
    var that = this
    var cfg = that.data.doorinfodata || {}
    if (cfg.clearOpen === true || cfg.clearOpen === false) {
      cb(cfg.clearOpen)
      return
    }
    http.request(
      "/member/index/getStoreInfo" + '/' + that.data.storeId,
      "1",
      "get",
      { lat: that.data.lat, lon: that.data.lon },
      app.globalData.userDatatoken.accessToken,
      "",
      function success(info) {
        if (info.code == 0 && info.data) {
          that.setData({ doorinfodata: info.data })
          cb(info.data.clearOpen === true)
        } else {
          cb(null)
        }
      },
      function fail() {
        cb(null)
      }
    )
  },
  goOrder(e) {
    var that = this;
    let status = e.currentTarget.dataset.status;
    if (status == 0) {
      return
    }
    let aroomid = e.currentTarget.dataset.info;
    var atime = '';
    if (that.data.timeselectindex >= 0)
      atime = that.data.timeDayArr[that.data.timeselectindex];
    var storeId = that.data.storeId
    if (status == 2) {
      that.resolveClearOpen(function (clearOpen) {
        if (clearOpen === null) {
          wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
          return
        }
        if (clearOpen) {
          wx.showModal({
            title: '提示',
            content: '您选择的此场地暂未清洁，介意请勿预订！',
            confirmText: '继续预定',
            complete: (res) => {
              if (res.confirm) {
                wx.navigateTo({
                  url: '../orderSubmit/orderSubmit?roomId=' + aroomid + '&goPage=1' + '&storeId=' + storeId + '&timeselectindex=' + that.data.timeselectindex,
                })
              } else if (res.cancel) {
                //console.log('用户点击取消')
              }
            }
          })
        } else {
          wx.showModal({
            title: '提示',
            content: '场地暂未清洁，禁止预订！',
            showCancel: false
          })
        }
      })
      return
    } else {
      wx.navigateTo({
        url: '../orderSubmit/orderSubmit?roomId=' + aroomid + '&goPage=1' + '&storeId=' + storeId + '&timeselectindex=' + that.data.timeselectindex,
      })
    }
  },
  timeFilter(startTime, endTime) {
    if (startTime && !endTime) {
      return Moment(startTime).format("MM月DD日HH:mm");
    } else if (startTime && endTime) {
      const start = Moment(startTime);
      const end = Moment(endTime);
      return `${start.format("MM月DD日HH:mm")}-${end.format("HH:mm")}`;
    } else {
      return "";
    }
  },
  //获取房间列表数据
  getDoorListdata: function (e) {
    var that = this;
    if (that.data.storeId) {
      http.request(
        "/member/index/getRoomInfoList",
        "1",
        "post", {
        "storeId": that.data.storeId,
        "roomClass": that.data.tabIndex,
      },
        app.globalData.userDatatoken.accessToken,
        "获取中...",
        function success(info) {
          console.info('返回111===');
          if (info.code == 0) {
            that.setData({
              doorlistArr: info.data.map((el) => {
                el.timeText = that.timeFilter(el.startTime, el.endTime);
                if (el.orderTimeList) {
                  el.orderTimeList = el.orderTimeList.map((item) =>
                    that.timeFilter(item.startTime, item.endTime)
                  );
                }
                // 新增逻辑：计算当前时间到endTime的等待时间
                if (el.endTime) {
                  const currentTime = new Date();
                  const endDateTime = new Date(el.endTime);
                  const diffInMilliseconds = endDateTime - currentTime;
                  const diffInMinutes = Math.floor(diffInMilliseconds / (1000 * 60));
                  const hours = Math.floor(diffInMinutes / 60);
                  const minutes = diffInMinutes % 60;
                  const timeNumber1 = hours < 10 ? `0${hours}` : `${hours}`;
                  const timeNumber2 = minutes < 10 ? `0${minutes}` : `${minutes}`;
                  el.waitTime = {
                    hours: timeNumber1,
                    minutes: timeNumber2
                  };
                }
                return el;
              }),
            });
            that.setroomlistHour(0);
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
  //设置列表禁用时间轴
  setroomlistHour: function (aindex) {
    //aindex代表选的第几天  从0开始
    var that = this;
    console.log(aindex);
    var atemplist = [];
    //根据门店循环
    for (var i = 0; i < that.data.doorlistArr.length; i++) {
      var atemp = that.data.doorlistArr[i].timeSlot.slice(aindex * 24, aindex * 24 + 24);
      atemplist.push(atemp);
      // console.log(atemp);
    }
    console.log(atemplist);
    that.setData({
      timeHourAllArr: atemplist
    });
  },
  //获取门店信息
  getStoreInfodata: function (e) {
    var that = this;
    //if (app.globalData.isLogin) 
    {
      http.request(
        "/member/index/getStoreInfo" + '/' + that.data.storeId,
        "1",
        "get", {
        "lat": that.data.lat,
        "lon": that.data.lon,
      },
        app.globalData.userDatatoken.accessToken,
        "获取中...",
        function success(info) {
          console.info('门店信息===');
          // console.info(info);
          if (info.code == 0) {
            if (null != info.data) {
              that.setData({
                doorinfodata: info.data,
                simpleModel: info.data.simpleModel
              });
              if (null != info.data.storeEnvImg && info.data.storeEnvImg.length > 0) {
                var arr = info.data.storeEnvImg.split(",");
                that.setData({
                  storeEnvImg: arr
                });
              }
              if (null != info.data.bannerImg && info.data.bannerImg.length > 0) {
                var arr = info.data.bannerImg.split(",");
                that.setData({
                  bannerImg: arr
                });
              }
              //增加房间类别的筛选条件
              if (null != info.data.roomClassList && info.data.roomClassList.length > 0) {
                const classArr = [];
                info.data.roomClassList.forEach(e => {
                  if (e === 0) {
                    classArr.push({ text: '棋牌', value: 0 });
                  } else if (e === 1) {
                    classArr.push({ text: '台球', value: 1 });
                  } else if (e === 2) {
                    classArr.push({ text: 'KTV', value: 2 });
                  }
                });
                that.setData({
                  roomClass: classArr,
                });
                if(!that.data.tabIndex){
                  that.setData({
                    tabIndex: classArr[0].value
                  });
                }
              }
            } else {
              wx.navigateTo({
                url: "../doorList/doorList",
              })
            }
          } else {
            wx.showModal({
              content: info.msg,
              showCancel: false,
            })
            wx.navigateTo({
              url: "../doorList/doorList",
            })
          }
        },
        function fail(info) {
        }
      )
    }
  },
  call: function () {
    let that = this;
    var phone = that.data.doorinfodata.kefuPhone || '';
    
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
  //选中时间
  selectTime: function (e) {
    let that = this
    var index = e.currentTarget.dataset.index//获取当前点击的下标
    that.setData({
      timeselectindex: index
    });
    that.setroomlistHour(index);
  },

  //充值
  goRecharge() {
    var that = this;
    var storeId = that.data.storeId
    console.log(storeId)
    if (app.globalData.isLogin) {
      wx.navigateTo({
        url: '../recharge/recharge?storeId=' + storeId,
      })
    } else {
      that.gotologin();
    }
  },
  //团购
  gototuangou() {
    var that = this;
    wx.navigateTo({
      // url: '../tuangou/tuangou'
      url: '../tuangou/tuangou?storeId=' + that.data.doorinfodata.storeId
    })
  },
  toRecharge() {
    wx.switchTab({
      url: `/pages/recharge/recharge?storeId=${this.data.storeId}&mode=1`,
    });
  },
  //在线组局
  gotodoor() {
    var that = this
    var data = { cityName: that.data.doorinfodata.cityName, storeId: that.data.doorinfodata.storeId }
    wx.setStorageSync('door', data)
    wx.reLaunch({
      url: '../door/door',
    })
  },
  openDoor(e) {
    var that = this;
    // let aindex = e.currentTarget.dataset.index;
    if (app.globalData.isLogin) {
      http.request(
        "/member/order/getOrderInfo",
        "1",
        "get", {
      },
        app.globalData.userDatatoken.accessToken,
        "获取中...",
        function success(info) {
          console.info('订单信息===');
          if (info.code === 0 && info.data) {
            //有订单  调用开门
            let startTime = new Date(info.data.startTime);
            if (info.data.status == 0 && startTime > Date.now()) {
              wx.showModal({
                title: '温馨提示',
                content: '当前还未到预约时间，是否提前开始消费？',
                success: function (res) {
                  if (res.confirm) {
                    that.openRoomDoor(info.data);
                  }
                }
              })
            } else {
              that.openRoomDoor(info.data);
            }
          } else {
            wx.showModal({
              title: '温馨提示',
              content: '当前无有效订单，请先下单！',
              showCancel: false,
              success(res) {
              }
            })
          }
        },
        function fail(info) {
        }
      )
    } else {
      that.gotologin();
    }
  },
  //到登录界面
  gotologin() {
    wx.navigateTo({
      url: '../login/login',
    })
  },
  //图片点击事件
  imgYu: function (event) {
    var that = this;
    let aindex = event.currentTarget.dataset.index;
    var alistimage = that.data.doorlistArr[aindex];
    var aimagearr = alistimage.imageUrls;

    //console.log("点击图片********")

    if (aimagearr.length > 0) {
      var anewimagearr = aimagearr.split(',');
      var src = anewimagearr[0] + '?Content-Type=image/jpg'; //获取data-src
      var imgList = anewimagearr; //获取data-list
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
  gotest: function () {
    wx.navigateTo({
      url: '../roomRenew/roomRenew?storeId=12&roomId=20',
    })
  },
  copyWifi: function (e) {
    let ssid = e.currentTarget.dataset.ssid;
    let pwd = e.currentTarget.dataset.pwd;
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
  connectWifi: function (e) {
    console.log(e)
    var that = this;
    let ssid = e.currentTarget.dataset.ssid;
    let pwd = e.currentTarget.dataset.pwd;
    wx.startWifi({
      success(res) {
        // console.log(res.errMsg)
        wx.connectWifi({
          SSID: ssid,
          password: pwd,
          success(res) {
            this.setData({
              wifiShow: false
            })
            wx.showToast({ title: '自动连接WiFi成功' })
          },
          fail(res) {
            wx.showToast({ title: res })
          }
        })
      },
      fail(res) {
        wx.showToast({ title: res })
      }
    })
  },
  tabChange(e) {
    console.log(e)
    const { target } = e
    this.setData({
      tabIndex: Number(target.dataset.index),
      doorlistArr: []
    }, () => {
      this.getDoorListdata()
    })
  },
  openRoomDoor: function (data) {
    let that = this;
    //开房间门
    console.log('开房间门');
    http.request(
      "/member/order/openRoomDoor?orderKey=" + data.orderKey,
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
  // 续费 逻辑和开门一致 查看是否有订单 有的话拿出订单信息去续单
  roomRenew() {
    var that = this;
    if (app.globalData.isLogin) {
      http.request(
        "/member/order/getOrderInfo",
        "1",
        "get", {
      },
        app.globalData.userDatatoken.accessToken,
        "获取中...",
        function success(info) {
          console.info('订单信息===');
          if (info.code === 0 && info.data) {
            wx.navigateTo({
              url: `/pages/roomRenew/roomRenew?storeId=${this.data.storeId}&roomId=${info.data.roomId}`,
            });
          } else {
            wx.showToast({
              title: "当前无订单",
              icon: "none",
            });
          }
        },
        function fail(info) {
        }
      )
    } else {
      that.gotologin();
    }
    // if (!this.data.currentOrder){
    //     return wx.showToast({
    //     title: "当前无订单",
    //     icon: "none",
    //   });
    // }else{
    //      wx.navigateTo({
    //   url: `/pages/roomRenew/roomRenew?storeId=${this.data.currentOrder.storeId}&roomId=${this.data.currentOrder.roomId}`,
    // });
    // }
  },
  // 在需要获取位置的页面的Page函数中定义获取位置的方法
  getLocation: function () {
    return new Promise((r, t) => {
      let that = this;
      wx.getLocation({
        type: 'gcj02',
        success: function (res) {
          const latitude = res.latitude
          const longitude = res.longitude
          that.setData({
            lat: latitude,
            lon: longitude,
          });
          r();
          // that.getMainListdata('refresh');
          // 处理位置信息，比如将位置信息显示在页面上
          // 示例中使用的是util.js中的函数，开发者可以根据需要自行编写
          //util.showLocation(latitude, longitude)
        },
        fail: function (res) {
          t();
          // that.getMainListdata('refresh');
          // 如果获取位置信息失败，可以处理错误情况
          //console.log('获取位置失败', res.errMsg)
        }
      })
    });
  },
  onShowReserve(e) {
    const list = e.currentTarget.dataset.list;
    console.log(list);
    this.setData({
      orderTimeList: list,
      showReserve: true,
    });
  },
  onHideReserve() {
    this.setData({
      showReserve: false,
      // orderTimeList: [],
    });
  },
})