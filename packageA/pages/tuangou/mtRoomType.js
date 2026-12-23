// packageA/pages/tuangou/mtRoomType.js
const app = getApp();
var http = require('../../../utils/http');

Page({

  data: {
    storeId: '',
    // 门店已锁定的同步方式：'' 未同步（两种都可选）| type 按房型 | room 按房间
    storeSyncMode: '',
    showTypeTab: true,
    showRoomTab: true,
    // 首屏加载中：同步方式判定完成前用骨架占位，避免两个 TAB 先闪现再消失
    firstLoading: true,
    activeTab: '', // 当前展开的 TAB：'' 全部收起 | 'type' 按房间类型 | 'room' 按具体房间
    list: [], // TAB1：按房间类型维度
    roomList: [], // TAB2：按具体房间维度（由 list 拍平）
    pkgRoomNames: {}, // 套餐里保存过的房间展示名称：roomId -> name（再次同步时回填）
    mainColor: app.globalData.mainColor || '#5AAB6E',

    // 同步弹窗
    syncDialogVisible: false,
    currentSyncItem: null,
    confirmLoading: false,
    uploadCount: 0,

    // 表单数据
    form: {
      roomClass: '',
      roomTypeImageUrlList: [],
      // 棋牌室
      space: '',
      hasWindow: '',
      hasIndependentWashRoom: '',
      windowTypes: [],
      tableAndChairInformation: '',
      tableAndChairInformationCustom: '',
      // 自助KTV
      minCount: '',
      maxCount: '',
      screenConfig: '',
      audioEquipment: '',
      audioEquipmentCustom: '',
      roomFacilities: [],
      roomFacilitiesCustom: '',
      // 房间设施多选布尔字段
      fHasWindow: false,
      fHasVentilation: false,
      fHasAC: false,
      fHasBathroom: false,
      fHasWIFI: false,
      fHasCustom: false
    }
  },

  onLoad(options) {
    this.setData({
      storeId: options.storeId || ''
    }, function() {
      // 进页面先拉一次数据：同步方式决定两个 TAB 显示哪个，不先拉会导致首屏入口不准
      this.getMtRoomList(null, true);
      // 预加载套餐里保存过的房间名称，保证打开同步弹窗时能直接回填
      this.loadPkgRoomNames();
    }.bind(this));
  },

  // 读取套餐里已保存的房间展示名称（room_type_ids 中的 R<房间ID>#<名称>），用于同步弹窗回填
  loadPkgRoomNames() {
    var that = this;
    if (!that.data.storeId || that._pkgNamesLoaded) return;
    that._pkgNamesLoaded = true;
    http.request(
      '/member/tuangou/getYudingPkgList',
      '1',
      'post',
      { storeId: that.data.storeId },
      app.globalData.userDatatoken.accessToken,
      '',
      function success(info) {
        if (info.code != 0) {
          that._pkgNamesLoaded = false;
          return;
        }
        var map = {};
        (info.data || []).forEach(function(pkg) {
          String(pkg.roomTypeIds || '').split(',').forEach(function(t) {
            var s = t.trim();
            if (s.charAt(0) !== 'R') return;
            var idx = s.indexOf('-');
            if (idx === -1) return;
            var roomId = s.substring(1, idx);
            var name = s.substring(idx + 1);
            if (roomId && name && !map[roomId]) map[roomId] = name;
          });
        });
        that.setData({ pkgRoomNames: map });
      },
      function fail() {
        that._pkgNamesLoaded = false;
      }
    );
  },

  onPullDownRefresh() {
    // 始终刷新，TAB 收起状态下也要能刷新同步方式
    this.getMtRoomList(function() {
      wx.stopPullDownRefresh();
    });
  },

  // 顶部右侧刷新按钮
  onRefresh() {
    this.getMtRoomList();
  },

  // ========== TAB 展开/收起（展开时调接口获取数据） ==========
  onTabToggle(e) {
    var tab = e.currentTarget.dataset.tab;
    if (!tab) return;
    // 再次点击已展开的 TAB 则收起
    if (this.data.activeTab === tab) {
      this.setData({ activeTab: '' });
      return;
    }
    this.setData({ activeTab: tab });
    this.getMtRoomList();
  },

  // ========== 获取列表 ==========
  // silent=true 时不显示 loading（进页面自动加载用）
  getMtRoomList(cb, silent) {
    var that = this;
    if (!that.data.storeId) {
      that.setData({ firstLoading: false });
      if (typeof cb === 'function') cb();
      return;
    }
    http.request(
      '/member/tuangou/getMtRoomList',
      '1',
      'post',
      { storeId: that.data.storeId },
      app.globalData.userDatatoken.accessToken,
      silent ? '' : '加载中',
      function success(info) {
        if (info.code == 0) {
          var list = info.data || [];
          // 同步方式以后端整店判定为准（美团返回的 roomTypeId 不等于房间ID，前端不能再据此推断），
          // 后端未下发时回退到本地特征判断
          list.forEach(function(roomType) {
            roomType.syncMode = roomType.syncMode || that.getSyncMode(roomType);
          });
          // 门店只要还有任一已同步的包型/房间，就锁定同步方式，另一个入口隐藏
          var modes = { type: false, room: false };
          var hasSynced = false;
          list.forEach(function(roomType) {
            if (!roomType.roomList || roomType.roomList.length === 0) return;
            hasSynced = true;
            if (roomType.syncMode) modes[roomType.syncMode] = true;
          });
          var storeSyncMode = modes.room ? 'room' : (modes.type ? 'type' : '');
          var showTypeTab = !hasSynced || storeSyncMode === 'type';
          var showRoomTab = !hasSynced || storeSyncMode === 'room';
          // 当前展开的 TAB 若已被隐藏则收起，避免页面出现空白区域
          var activeTab = that.data.activeTab;
          if ((activeTab === 'type' && !showTypeTab) || (activeTab === 'room' && !showRoomTab)) {
            activeTab = '';
          }
          that.setData({
            list: list,
            roomList: that.buildRoomList(list),
            storeSyncMode: storeSyncMode,
            // 未同步时两个入口都展示，由用户首次选择；同步后只保留当前方式的入口
            showTypeTab: showTypeTab,
            showRoomTab: showRoomTab,
            activeTab: activeTab,
            firstLoading: false
          }, function() {
            if (typeof cb === 'function') cb();
          });
        } else {
          that.setData({ firstLoading: false });
          wx.showModal({ content: info.msg || '获取列表失败', showCancel: false });
        }
      },
      function fail() {
        that.setData({ firstLoading: false });
        wx.showToast({ title: '网络错误', icon: 'none' });
      }
    );
  },

  // 将包型列表拍平为按具体房间维度的列表：roomTypeId 直接用 roomId、roomTypeName 直接用 roomName
  buildRoomList(list) {
    var that = this;
    // 汇总所有已同步到美团的房间ID（各包型已同步包间的并集）
    var syncedIdMap = {};
    (list || []).forEach(function(roomType) {
      (roomType.roomList || []).forEach(function(roomId) {
        syncedIdMap[String(roomId)] = true;
      });
    });

    var result = [];
    (list || []).forEach(function(roomType) {
      var parentMode = that.getSyncMode(roomType);
      (roomType.roomInfoList || []).forEach(function(room) {
        var synced = !!syncedIdMap[String(room.roomId)];
        // 「按具体房间」TAB 的每一项就是一个房间，提交时固定按房间维度；
        // roomTypeId 用该房间在美团侧的真实包型ID（更新时原样回传），首次同步为 null
        result.push({
          roomTypeId: room.mtRoomTypeId || null,
          // 包型级美团包型ID：按包型同步时删除/更新以包型为粒度，房间行需要回退到它
          parentRoomTypeId: roomType.roomTypeId,
          roomTypeStr: room.roomName,
          roomTypeCode: String(room.roomId),
          roomId: room.roomId,
          roomName: room.roomName,
          parentTypeName: roomType.roomTypeStr || '', // 所属包型中文名（TAB2 显示房间类型用）
          synced: synced,
          parentMode: parentMode, // 所属包型的同步方式（提交时用于二选一检测）
          // 同步弹窗据此构建 roomList，限定只同步当前房间
          roomInfoList: [room]
        });
      });
    });
    return result;
  },

  // 判断包型当前的同步方式：'' 未同步 | 'type' 按包型同步 | 'room' 按房间同步
  getSyncMode(roomType) {
    if (!roomType) return '';
    // 后端按整店数据判定后下发的同步方式优先
    if (roomType.syncMode) return roomType.syncMode;
    if (!roomType.roomList || roomType.roomList.length === 0) return '';
    // 按房间同步时 roomTypeId 就是房间ID：需同时满足「属于该包型的本地房间」且「在美团已同步列表里」
    // 这样即使房间ID恰好是 1~8，也不会和按包型同步混淆
    if (roomType.roomTypeId != null) {
      var roomIds = (roomType.roomInfoList || []).map(function(r) { return String(r.roomId); });
      var syncedIds = (roomType.roomList || []).map(function(x) { return String(x); });
      var idStr = String(roomType.roomTypeId);
      if (roomIds.indexOf(idStr) > -1 && syncedIds.indexOf(idStr) > -1) return 'room';
    }
    return 'type';
  },

  // 提交时校验：门店已锁定同步方式后，只能继续沿用，不能混用
  checkSyncModeConflict(item) {
    if (!item) return '';
    // 拍平后的房间项带有 roomId，属于按房间同步提交；原始包型项属于按包型同步提交
    var submitMode = item.roomId != null ? 'room' : 'type';
    var storeMode = this.data.storeSyncMode || '';
    if (!storeMode || storeMode === submitMode) return '';
    return storeMode === 'room'
      ? '该门店已按具体房间同步，只能继续按房间同步，不能切换为按房型同步。'
      : '该门店已按房型同步，只能继续按房型同步，不能切换为按房间同步。';
  },

  // ========== 打开同步弹窗 ==========
  // 若门店已用另一种方式同步，先提示切换（会清除旧同步），确认后再打开弹窗
  openSyncDialog(e) {
    var that = this;
    var item = null;
    if (e && e.currentTarget) {
      item = e.currentTarget.dataset.item;
    }
    if (!item) {
      that.openSyncDialogNow(e);
      return;
    }
    // 包型 TAB 的 item 没有 roomId，提交目标固定为「按房型」
    var targetMode = item.roomId != null ? 'room' : 'type';
    var storeMode = that.data.storeSyncMode || '';
    // 已同步过的门店只能沿用同一种方式，另一种入口已隐藏，这里再兜一层提示
    if (storeMode && storeMode !== targetMode) {
      wx.showModal({
        title: '提示',
        content: storeMode === 'room'
          ? '该门店已按具体房间同步，只能继续按房间同步。'
          : '该门店已按房型同步，只能继续按房型同步。',
        showCancel: false
      });
      return;
    }
    that.openSyncDialogNow(e);
  },

  openSyncDialogNow(e) {
    var item = null;
    if (e && e.currentTarget) {
      item = e.currentTarget.dataset.item;
    }

    var storageKey = 'syncFormCache';
    var cached = null;
    try {
      var raw = wx.getStorageSync(storageKey);
      if (raw && raw.storeId === this.data.storeId) {
        cached = raw;
      }
    } catch (err) {
      // ignore
    }

    var initialForm = {
      roomTypeName: '',
      roomClass: '',
      roomTypeImageUrlList: [],
      space: '',
      hasWindow: '',
      hasIndependentWashRoom: '',
      windowTypes: [],
      tableAndChairInformation: '',
      minCount: '',
      maxCount: '',
      screenConfig: '',
      audioEquipment: '',
      audioEquipmentCustom: '',
      roomFacilities: [],
      roomFacilitiesCustom: '',
      fHasWindow: false,
      fHasVentilation: false,
      fHasAC: false,
      fHasBathroom: false,
      fHasWIFI: false,
      fHasCustom: false
    };

    if (cached && cached.form) {
      var cf = cached.form;
      var imageUrls = (cf.roomTypeImageUrlList || []).map(function(url) {
        return { url: url, isImage: true };
      });
      var facilities = [];
      try { facilities = JSON.parse(cf.roomFacilities) || []; } catch (err) { facilities = []; }
      initialForm = {
        // 业态必须本次重新选择：缓存里可能是上一个包型的业态，套用会导致美团报 no attribute found
        roomClass: '',
        roomTypeImageUrlList: imageUrls,
        space: cf.space || '',
        hasWindow: cf.hasWindow || '',
        hasIndependentWashRoom: cf.hasIndependentWashRoom || '',
        // 单选：统一转成数字，保证与 radio 的 name（number）严格相等才能回显
        windowTypes: (cf.windowTypes || []).map(function(v) { return parseInt(v); })
          .filter(function(v) { return !isNaN(v); }).slice(0, 1),
        tableAndChairInformation: cf.tableAndChairInformation || '',
        tableAndChairInformationCustom: cf.tableAndChairInformationCustom || '',
        minCount: cf.minCount || '',
        maxCount: cf.maxCount || '',
        screenConfig: cf.screenConfig || '',
        audioEquipment: cf.audioEquipment || '',
        audioEquipmentCustom: cf.audioEquipmentCustom || '',
        roomFacilities: facilities,
        roomFacilitiesCustom: cf.roomFacilitiesCustom || '',
        fHasWindow: facilities.indexOf('有窗') > -1,
        fHasVentilation: facilities.indexOf('新风系统') > -1,
        fHasAC: facilities.indexOf('空调') > -1,
        fHasBathroom: facilities.indexOf('独立卫生间') > -1,
        fHasWIFI: facilities.indexOf('WIFI') > -1,
        fHasCustom: facilities.indexOf('自定义') > -1
      };
    }

    // 按房间同步：房间名称默认取上次保存的名称，没有则用原房间名（必须符合美团命名规则）
    if (item && item.roomId) {
      if (!initialForm.roomTypeName) {
        initialForm.roomTypeName = this.data.pkgRoomNames[String(item.roomId)] || item.roomName || '';
      }
      this.loadPkgRoomNames();
    } else {
      // 按包型同步：名称沿用包型名，不允许修改
      initialForm.roomTypeName = '';
    }

    this.setData({
      syncDialogVisible: true,
      currentSyncItem: item,
      confirmLoading: false,
      uploadCount: 0,
      form: initialForm
    });
  },

  // 持久化表单缓存
  persistFormCache() {
    var f = this.data.form;
    // 桌椅类型：选了"自定义"则缓存实际输入值
    var cachedChair = (f.tableAndChairInformationCustom && f.tableAndChairInformationCustom.trim())
      ? f.tableAndChairInformationCustom.trim()
      : f.tableAndChairInformation;
    // 房间设施：去掉"自定义"字面量，替换为实际输入值
    var cachedFacilities = (f.roomFacilities || []).filter(function(v) { return v !== '自定义'; });
    if (f.roomFacilitiesCustom && f.roomFacilitiesCustom.trim()) {
      cachedFacilities.push(f.roomFacilitiesCustom.trim());
    }
    var cache = {
      storeId: this.data.storeId,
      form: {
        // 业态不缓存，避免把上一个包型的棋牌/KTV 业态套到当前包型
        roomClass: '',
        roomTypeImageUrlList: f.roomTypeImageUrlList.map(function(img) { return img.url; }),
        space: f.space,
        hasWindow: f.hasWindow,
        hasIndependentWashRoom: f.hasIndependentWashRoom,
        windowTypes: f.windowTypes || [],
        tableAndChairInformation: cachedChair,
        tableAndChairInformationCustom: f.tableAndChairInformationCustom,
        minCount: f.minCount,
        maxCount: f.maxCount,
        screenConfig: f.screenConfig,
        audioEquipment: f.audioEquipment,
        audioEquipmentCustom: f.audioEquipmentCustom,
        roomFacilities: JSON.stringify(cachedFacilities)
      }
    };
    try {
      wx.setStorageSync('syncFormCache', cache);
    } catch (err) {
      // ignore
    }
  },

  // 关闭同步弹窗
  closeSyncDialog() {
    this.setData({
      syncDialogVisible: false,
      currentSyncItem: null,
      confirmLoading: false,
      uploadCount: 0
    });
    try {
      wx.removeStorageSync('syncFormCache');
    } catch (err) {
      // ignore
    }
  },

  // ========== 表单字段 change 处理 ==========

  onRoomClassChange(e) {
    var roomClass = e.detail;
    this.setData({
      'form.roomClass': roomClass,
      'form.space': '',
      'form.hasWindow': '',
      'form.hasIndependentWashRoom': '',
      'form.tableAndChairInformation': '',
      'form.tableAndChairInformationCustom': '',
      'form.minCount': '',
      'form.maxCount': '',
      'form.screenConfig': '',
      'form.audioEquipment': '',
      'form.audioEquipmentCustom': '',
      'form.roomFacilities': [],
      'form.roomFacilitiesCustom': '',
      'form.fHasWindow': false,
      'form.fHasVentilation': false,
      'form.fHasAC': false,
      'form.fHasBathroom': false,
      'form.fHasWIFI': false,
      'form.fHasCustom': false
    }, function() {
      this.persistFormCache();
    }.bind(this));
  },

  onSpaceChange(e) { this.setData({ 'form.space': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onRoomTypeNameChange(e) { this.setData({ 'form.roomTypeName': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onHasWindowChange(e) { this.setData({ 'form.hasWindow': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onWindowTypesChange(e) {
    // 单选：0-无窗 1-内窗 2-外窗；仍按数组保存，兼容后端 List<Integer> 与历史缓存
    var value = parseInt(e.detail);
    this.setData({ 'form.windowTypes': isNaN(value) ? [] : [value] }, function() { this.persistFormCache(); }.bind(this));
  },
  onHasWashRoomChange(e) { this.setData({ 'form.hasIndependentWashRoom': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onTableAndChairChange(e) { this.setData({ 'form.tableAndChairInformation': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onTableAndChairCustomChange(e) { this.setData({ 'form.tableAndChairInformationCustom': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onMinCountChange(e) { this.setData({ 'form.minCount': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onMaxCountChange(e) { this.setData({ 'form.maxCount': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onScreenConfigChange(e) { this.setData({ 'form.screenConfig': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onAudioEquipmentChange(e) { this.setData({ 'form.audioEquipment': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onAudioEquipmentCustomChange(e) { this.setData({ 'form.audioEquipmentCustom': e.detail }, function() { this.persistFormCache(); }.bind(this)); },
  onFacilityToggle(e) {
    var boolKey = e.currentTarget.dataset.key;
    var arrValMap = {
      fHasWindow: '有窗', fHasVentilation: '新风系统', fHasAC: '空调',
      fHasBathroom: '独立卫生间', fHasWIFI: 'WIFI', fHasCustom: '自定义'
    };
    var arrVal = arrValMap[boolKey];
    if (!boolKey || arrVal === undefined) return;

    var checked = this.data.form[boolKey];
    var facilities = (this.data.form.roomFacilities || []).slice();
    if (checked) {
      var i = facilities.indexOf(arrVal);
      if (i > -1) facilities.splice(i, 1);
    } else {
      facilities.push(arrVal);
    }
    var patch = {};
    patch['form.' + boolKey] = !checked;
    patch['form.roomFacilities'] = facilities;
    // 取消勾选「自定义」时同步清空输入内容，避免下次启用时残留旧值
    if (boolKey === 'fHasCustom' && checked) {
      patch['form.roomFacilitiesCustom'] = '';
    }
    this.setData(patch, function() { this.persistFormCache(); }.bind(this));
  },
  onRoomFacilitiesCustomChange(e) { this.setData({ 'form.roomFacilitiesCustom': e.detail }, function() { this.persistFormCache(); }.bind(this)); },

  // ========== 图片上传 ==========

  afterImageRead(e) {
    var that = this;
    var files = e.detail.file;
    // multiple=true 时 file 是数组，逐个上传
    var list = that.data.form.roomTypeImageUrlList;
    var pending = Array.isArray(files) ? files.length : 1;
    var successCount = 0;

    var doUpload = function(file) {
      var uploadUrl = app.globalData.baseUrl + '/member/store/uploadImg';

      wx.uploadFile({
        url: uploadUrl,
        filePath: file.url,
        name: 'file',
        header: {
          'tenant-id': app.globalData.tenantId,
          'Authorization': 'Bearer ' + app.globalData.userDatatoken.accessToken
        },
        success(res) {
          try {
            var data = JSON.parse(res.data);
            var url = data.data || '';
            if (url) {
              list.push({ url: url, isImage: true });
              successCount++;
              if (successCount >= pending) {
                that.setData({ 'form.roomTypeImageUrlList': list }, function() {
                  that.persistFormCache();
                });
              }
              return;
            }
          } catch (err) { /* ignore */ }
          wx.showToast({ title: '图片上传失败', icon: 'none' });
        },
        fail() {
          wx.showToast({ title: '图片上传失败', icon: 'none' });
        }
      });
    };

    if (Array.isArray(files)) {
      files.forEach(function(file) { doUpload(file); });
    } else {
      doUpload(files);
    }
  },

  deleteImage(e) {
    var index = e.detail.index;
    var list = this.data.form.roomTypeImageUrlList;
    list.splice(index, 1);
    this.setData({ 'form.roomTypeImageUrlList': list }, function() {
      this.persistFormCache();
    }.bind(this));
  },

  // ========== 校验 & 提交 ==========

  onSubmitSync() {
    var that = this;
    var f = this.data.form;
    var item = this.data.currentSyncItem;

    // 提交时检测：按包型同步与按房间同步只能二选一
    var conflictMsg = this.checkSyncModeConflict(item);
    if (conflictMsg) {
      wx.showModal({ title: '同步方式冲突', content: conflictMsg, showCancel: false });
      return;
    }

    // 必填校验
    if (!f.roomClass) {
      wx.showToast({ title: '请选择门店类型', icon: 'none' });
      return;
    }
    if (!f.roomTypeImageUrlList || f.roomTypeImageUrlList.length === 0) {
      wx.showToast({ title: '请上传包型头图', icon: 'none' });
      return;
    }

    // 棋牌室字段校验
    if (f.roomClass === '0') {
      if (!f.space || isNaN(f.space) || parseInt(f.space) < 1 || parseInt(f.space) > 99) {
        wx.showToast({ title: '请输入包间面积(1-99)', icon: 'none' });
        return;
      }
      if (f.hasWindow === '') {
        wx.showToast({ title: '请选择是否有窗', icon: 'none' });
        return;
      }
      if (f.hasIndependentWashRoom === '') {
        wx.showToast({ title: '请选择是否有独立卫生间', icon: 'none' });
        return;
      }
      if (!f.tableAndChairInformation && (!f.tableAndChairInformationCustom || !f.tableAndChairInformationCustom.trim())) {
        wx.showToast({ title: '请选择或输入桌椅类型', icon: 'none' });
        return;
      }
      if (f.tableAndChairInformation === '自定义' && (!f.tableAndChairInformationCustom || !f.tableAndChairInformationCustom.trim())) {
        wx.showToast({ title: '请输入桌椅类型', icon: 'none' });
        return;
      }
    }

    // 自助KTV字段校验
    if (f.roomClass === '2') {
      if (!f.minCount || isNaN(f.minCount) || parseInt(f.minCount) < 1 || parseInt(f.minCount) > 99) {
        wx.showToast({ title: '请输入最小容纳人数(1-99)', icon: 'none' });
        return;
      }
      if (!f.maxCount || isNaN(f.maxCount) || parseInt(f.maxCount) < 1 || parseInt(f.maxCount) > 99) {
        wx.showToast({ title: '请输入最大容纳人数(1-99)', icon: 'none' });
        return;
      }
      if (!f.screenConfig) {
        wx.showToast({ title: '请选择屏幕配置', icon: 'none' });
        return;
      }
      if (!f.audioEquipment) {
        wx.showToast({ title: '请选择音响设备', icon: 'none' });
        return;
      }
      if (f.audioEquipment === '自定义' && (!f.audioEquipmentCustom || !f.audioEquipmentCustom.trim())) {
        wx.showToast({ title: '请输入音响设备名称', icon: 'none' });
        return;
      }
      if (!f.roomFacilities || !Array.isArray(f.roomFacilities) || f.roomFacilities.length === 0) {
        wx.showToast({ title: '请选择房间设施', icon: 'none' });
        return;
      }
      if (f.roomFacilities.indexOf('自定义') > -1 && (!f.roomFacilitiesCustom || !f.roomFacilitiesCustom.trim())) {
        wx.showToast({ title: '请输入其他设施名称', icon: 'none' });
        return;
      }
    }

    // 棋牌室：窗户类型（仅小程序端必填，接口不校验，兼容旧版本小程序）
    if (f.roomClass === '0') {
      if (!f.windowTypes || !Array.isArray(f.windowTypes) || f.windowTypes.length === 0) {
        wx.showToast({ title: '请选择窗户类型', icon: 'none' });
        return;
      }
    }

    // 按房间同步：校验自定义房间名称（美团规则：非空、仅汉字/英文/数字、不超过20字）
    var isRoomSync = !!(item && item.roomId);
    var customRoomName = '';
    if (isRoomSync) {
      customRoomName = (f.roomTypeName || '').trim();
      if (!customRoomName) {
        wx.showToast({ title: '请输入房间名称', icon: 'none' });
        return;
      }
      if (customRoomName.length > 20) {
        wx.showToast({ title: '房间名称最多20个字符', icon: 'none' });
        return;
      }
      if (!/^[\u4e00-\u9fa5A-Za-z0-9]+$/.test(customRoomName)) {
        wx.showToast({ title: '房间名称仅支持汉字、英文、数字', icon: 'none' });
        return;
      }
    }

    this.setData({ confirmLoading: true });

    // 构造 properties
    var properties = [];
    if (f.roomClass === '0') {
      // 棋牌室：space、hasWindow、hasIndependentWashRoom、tableAndChairInformation
      // tableAndChairInformation：选"自定义"时取自定义输入值
      var chairVal = f.tableAndChairInformation;
      if (f.tableAndChairInformation === '自定义' && f.tableAndChairInformationCustom && f.tableAndChairInformationCustom.trim()) {
        chairVal = f.tableAndChairInformationCustom.trim();
      }
      properties.push({ attrName: 'space', attrValue: String(f.space) });
      properties.push({ attrName: 'hasWindow', attrValue: String(f.hasWindow) });
      properties.push({ attrName: 'hasIndependentWashRoom', attrValue: String(f.hasIndependentWashRoom) });
      properties.push({ attrName: 'tableAndChairInformation', attrValue: String(chairVal) });
    } else if (f.roomClass === '2') {
      // 自助KTV：minCount、maxCount、screenConfig、audioEquipment、roomFacilities
      // audioEquipment：单选，选"自定义"时取自定义输入值
      var audioVal = f.audioEquipment;
      if (f.audioEquipment === '自定义' && f.audioEquipmentCustom && f.audioEquipmentCustom.trim()) {
        audioVal = f.audioEquipmentCustom.trim();
      }
      // roomFacilities：多选数组，去掉"自定义"字面量，替换为实际输入值
      var facilitiesList = (f.roomFacilities || []).filter(function(v) { return v !== '自定义'; });
      if (f.roomFacilitiesCustom && f.roomFacilitiesCustom.trim()) {
        facilitiesList.push(f.roomFacilitiesCustom.trim());
      }
      properties.push({ attrName: 'minCount', attrValue: String(f.minCount) });
      properties.push({ attrName: 'maxCount', attrValue: String(f.maxCount) });
      properties.push({ attrName: 'screenConfig', attrValue: String(f.screenConfig) });
      properties.push({ attrName: 'audioEquipment', attrValue: String(audioVal) });
      properties.push({ attrName: 'roomFacilities', attrValue: JSON.stringify(facilitiesList) });
    }

    // 业态属性自检：属性集合必须与所选业态匹配，否则美团会报 "no attribute found for key: xxx"
    var propertyNames = properties.map(function(p) { return p.attrName; });
    var requiredNames = f.roomClass === '2'
      ? ['minCount', 'maxCount', 'screenConfig', 'audioEquipment', 'roomFacilities']
      : ['space', 'hasWindow', 'hasIndependentWashRoom', 'tableAndChairInformation'];
    var missingNames = requiredNames.filter(function(name) { return propertyNames.indexOf(name) === -1; });
    if (missingNames.length) {
      this.setData({ confirmLoading: false });
      wx.showToast({ title: '缺少必填属性：' + missingNames.join('、'), icon: 'none' });
      return;
    }

    // 头图 URL 列表
    var imageUrls = f.roomTypeImageUrlList.map(function(img) { return img.url; });

    // 构造 roomList
    var roomList = [];
    if (item && item.roomInfoList && item.roomInfoList.length > 0) {
      for (var i = 0; i < item.roomInfoList.length; i++) {
        var r = item.roomInfoList[i];
        var roomObj = {
          roomCode: r.roomId,
          roomName: r.roomName
        };
        // roomClass=2 (KTV) 时：roomImageUrlList 直接复用 roomTypeImageUrlList
        if (f.roomClass === '2') {
          roomObj.roomImageUrlList = imageUrls;
        }
        roomList.push(roomObj);
      }
    }

    var reqData = {
      storeId: that.data.storeId,
      // 是否按房间维度同步：中间层据此决定 roomTypeCode 是否需要与房间编码对齐
      roomLevel: !!isRoomSync,
      roomInfoList: [{
        roomTypeId: (item && item.roomTypeId) ? item.roomTypeId : null,
        roomClass: parseInt(f.roomClass),
        roomTypeCode: (item && item.roomTypeCode) ? item.roomTypeCode : '',
        roomTypeName: isRoomSync ? customRoomName : ((item && item.roomTypeStr) ? item.roomTypeStr : ''),
        roomTypeImageUrlList: imageUrls,
        properties: properties,
        // 窗户类型：0-无窗 1-内窗 2-外窗（美团棋牌必填）
        windowTypes: f.windowTypes || [],
        roomList: roomList
      }]
    };

    http.request(
      '/member/tuangou/roomsync',
      '1',
      'post',
      reqData,
      app.globalData.userDatatoken.accessToken,
      '同步中...',
      function success(info) {
        that.setData({ confirmLoading: false });
        if (info.code == 0) {
          wx.showToast({ title: '同步成功,预计30秒后更新', icon: 'none' , duration: 2000 });
          that.closeSyncDialog();
          setTimeout(function() {
            that.getMtRoomList();
          }, 1500);
        } else {
          wx.showModal({ content: info.msg || '同步失败', showCancel: false });
        }
      },
      function fail() {
        that.setData({ confirmLoading: false });
        wx.showToast({ title: '网络错误', icon: 'none' });
      }
    );
  },

  // ========== 删除（type=按包型、room=按房间，均限已同步数据）==========
  onDelete(e) {
    var that = this;
    var item = e.currentTarget.dataset.item;
    var isRoom = e.currentTarget.dataset.from === 'room';
    // 是否按房间维度删除（决定删除文案）：按房间同步时一个本地包型对应多个美团包型
    var roomLevel = item.roomId != null
      ? (item.parentMode === 'room')
      : (that.getSyncMode(item) === 'room');
    // 待删除的美团包型ID：包型维度用 roomTypeId；房间维度用每间房的美团包型ID，并去重
    var ids = [];
    if (item.roomTypeId) ids.push(item.roomTypeId);
    if (roomLevel && item.roomInfoList) {
      item.roomInfoList.forEach(function(room) {
        if (room.mtRoomTypeId && ids.indexOf(room.mtRoomTypeId) === -1) ids.push(room.mtRoomTypeId);
      });
    }
    // 按包型同步时从「按具体房间」删除：美团侧只有包型粒度，回退到包型级美团ID
    if (!ids.length && item.parentRoomTypeId) ids.push(item.parentRoomTypeId);

    var contentText = roomLevel
      ? (isRoom
        ? '确定要删除房间「' + (item.roomName || '') + '」与美团的同步关联吗？'
        : '确定要删除该包型下所有已同步房间（共' + ids.length + '间）与美团的同步关联吗？')
      : '确定要删除包型「' + (item.roomTypeStr || '') + '」与美团的同步关联吗？删除后其已同步的房间将解除关联。';

    wx.showModal({
      title: '删除确认',
      content: contentText,
      confirmText: '删除',
      cancelText: '取消',
      success(res) {
        if (res.confirm) {
          that.deleteRooms(ids, 0, roomLevel);
        }
      }
    });
  },

  // 串行删除：按房间同步时一个包型下有多间房，需逐间调用删除接口
  deleteRooms(ids, index, roomLevel) {
    var that = this;
    if (!ids || index >= ids.length) {
      wx.showToast({ title: '删除成功', icon: 'success' });
      setTimeout(function() {
        that.getMtRoomList();
      }, 1500);
      return;
    }
    http.request(
      '/member/tuangou/deleteMtRoomType',
      '1',
      'post',
      {
        storeId: that.data.storeId,
        roomTypeId: ids[index]
      },
      app.globalData.userDatatoken.accessToken,
      index === 0 ? '删除中...' : '',
      function success(info) {
        if (info.code != 0) {
          wx.showModal({ content: info.msg || '删除失败', showCancel: false });
          that.getMtRoomList();
          return;
        }
        that.deleteRooms(ids, index + 1, roomLevel);
      },
      function fail() {
        wx.showToast({ title: '网络错误', icon: 'none' });
        that.getMtRoomList();
      }
    );
  },

});
