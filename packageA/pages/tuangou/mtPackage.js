// packageA/pages/tuangou/mtPackage.js
const app = getApp();
var http = require('../../../utils/http');

var ROOM_TYPE_OPTIONS = [
  { value: 1, label: '小包' },
  { value: 2, label: '中包' },
  { value: 3, label: '大包' },
  { value: 4, label: '豪包' },
  { value: 5, label: '商务包' },
  { value: 6, label: '斯洛克' },
  { value: 7, label: '黑八' },
  { value: 8, label: '美式球桌' }
];
var ROOM_TYPE_MAP = {};
ROOM_TYPE_OPTIONS.forEach(function(o) { ROOM_TYPE_MAP[o.value] = o.label; });

var WEEK_OPTIONS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' }
];
var WEEK_MAP = {};
WEEK_OPTIONS.forEach(function(o) { WEEK_MAP[o.value] = o.label; });
var WEEK_SHORT = { 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六', 7: '日' };

var HOLIDAY_OPTIONS = [
  { value: 101, label: '元旦' },
  { value: 102, label: '春节' },
  { value: 103, label: '劳动节' },
  { value: 104, label: '端午节' },
  { value: 105, label: '国庆节' },
  { value: 106, label: '清明节' },
  { value: 107, label: '中秋节' },
  { value: 108, label: '儿童节' },
  { value: 109, label: '元宵节' },
  { value: 110, label: '七夕' },
  { value: 111, label: '冬至' },
  { value: 201, label: '情人节' },
  { value: 202, label: '圣诞节' },
  { value: 203, label: '平安夜' }
];
var HOLIDAY_MAP = {};
HOLIDAY_OPTIONS.forEach(function(o) { HOLIDAY_MAP[o.value] = o.label; });

function buildHourOptions() {
  var arr = [];
  for (var i = 0; i <= 23; i++) arr.push(i + ' 时');
  return arr;
}

// 同步超值套餐弹窗的输入行：固定 5 行，id 仅用于 wx:key
function buildGreatValueInputs() {
  var arr = [];
  for (var i = 1; i <= 5; i++) arr.push({ id: i, value: '' });
  return arr;
}

function buildEmptyForm() {
  return {
    id: null,
    dealGroupIdStr: '',
    roomTypeIdsMap: {},
    startHour: 0,
    endHour: 0,
    enableWeekMap: {},
    holidaysMap: {},
    timeSelectType: 2
  };
}

function toInt(v, def) {
  var n = parseInt(v, 10);
  return isNaN(n) ? def : n;
}

Page({

  data: {
    storeId: '',
    list: [],
    loaded: false,
    dialogVisible: false,
    editMode: false,
    confirmLoading: false,
    form: buildEmptyForm(),
    roomTypeOptions: ROOM_TYPE_OPTIONS,
    weekOptions: WEEK_OPTIONS,
    holidayOptions: HOLIDAY_OPTIONS,
    hourOptions: buildHourOptions(),
    forceMode2: false,
    // 美团同步方式：'' 未同步 | 'type' 按包型同步（选包型） | 'room' 按房间同步（选具体房间）
    syncMode: '',
    syncLoaded: false,
    syncLoading: false,
    syncConflict: false,
    syncTypeOptions: [],
    syncRoomOptions: [],
    nameMap: {},
    // 同步超值套餐弹窗：固定 5 行输入，至少填 1 个团购ID
    greatValueVisible: false,
    greatValueLoading: false,
    greatValueInputs: buildGreatValueInputs()
  },

  onLoad(options) {
    if (options.storeId) {
      this.setData({ storeId: options.storeId });
    }
    this.refreshList();
  },

  onPullDownRefresh() {
    this.refreshList();
    wx.stopPullDownRefresh();
  },

  refreshList() {
    var that = this;
    var storeId = that.data.storeId;
    if (!storeId) {
      wx.showToast({ title: '门店ID缺失', icon: 'none' });
      return;
    }
    http.request(
      '/member/tuangou/getYudingPkgList',
      '1',
      'post',
      { storeId: storeId },
      app.globalData.userDatatoken.accessToken,
      '正在加载',
      function success(info) {
        if (info.code != 0) {
          wx.showModal({ content: info.msg || '获取套餐失败', showCancel: false });
          that.setData({ loaded: true });
          return;
        }
        var arr = info.data || [];
        that.rawList = arr;
        var processed = arr.map(function(p) { return that.normalizeItem(p); });
        that.setData({ list: processed, loaded: true }, function() {
          // 套餐可选维度由门店的同步方式决定，列表加载完再补齐
          that.loadSyncData();
        });
      },
      function fail() {
        wx.showToast({ title: '网络错误', icon: 'none' });
        that.setData({ loaded: true });
      }
    );
  },

  normalizeItem: function(p) {
    var that = this;
    function split(str) {
      if (!str) return [];
      return String(str).split(',').map(function(s) { return s.trim(); }).filter(function(s) { return s !== ''; });
    }
    // 房间维度存的是 R<房间ID>-<名称>，不能转数字，否则整条会被当成无效值丢弃
    var roomIds = split(p.roomTypeIds);
    var weeks = split(p.enableWeek).map(function(s) { return toInt(s, null); }).filter(function(n) { return n !== null; });
    var holidays = split(p.holidays).map(function(s) { return toInt(s, null); }).filter(function(n) { return n !== null; });
    function namesOf(ids, map) { return ids.map(function(id) { return map[id] || ('' + id); }); }
    var startHour = p.startHour == null ? 0 : p.startHour;
    var endHour = p.endHour == null ? 0 : p.endHour;
    var timeRangeText;
    if (startHour === endHour) {
      timeRangeText = '全天 24h';
    } else if (startHour < endHour) {
      timeRangeText = startHour + ':00 - ' + endHour + ':00';
    } else {
      timeRangeText = startHour + ':00 - 次日 ' + endHour + ':00';
    }
    return {
      id: p.id,
      dealGroupId: p.dealGroupId,
      timeSelectType: p.timeSelectType,
      timeRangeText: timeRangeText,
      roomTypeNames: roomIds.map(function(id) {
        var raw = String(id);
        var sep = raw.indexOf('-');
        var base = sep > -1 ? raw.substring(0, sep) : raw;
        // 房间维度存的是 R<房间ID>-<名称>，存过名称就优先展示
        if (base.charAt(0) === 'R' && sep > -1 && raw.length > sep + 1) {
          return raw.substring(sep + 1);
        }
        // 没有名称时：R 前缀去掉后查同步数据（房间名），再退回内置包型名
        var lookup = base.charAt(0) === 'R' ? base.substring(1) : base;
        return that.data.nameMap[lookup] || ROOM_TYPE_MAP[lookup] || base;
      }),
      enableWeekShorts: namesOf(weeks, WEEK_SHORT),
      holidayShorts: namesOf(holidays, HOLIDAY_MAP).join('')
    };
  },

  // ============================================
  // 同步方式：按包型同步 -> 选包型；按房间同步 -> 选具体房间
  // ============================================
  loadSyncData() {
    var that = this;
    if (!that.data.storeId) return;
    // 防止并发重复请求（新建弹窗与刷新同时触发）
    if (that._syncLoading) return;
    that._syncLoading = true;
    that.setData({ syncLoading: true });
    http.request(
      '/member/tuangou/getMtRoomList',
      '1',
      'post',
      { storeId: that.data.storeId },
      app.globalData.userDatatoken.accessToken,
      '',
      function success(info) {
        that._syncLoading = false;
        if (info.code != 0) {
          that.setData({ syncLoaded: true, syncLoading: false });
          return;
        }
        var view = that.buildSyncView(info.data || []);
        var raw = that.rawList || [];
        that.setData({
          syncMode: view.syncMode,
          syncConflict: view.syncConflict,
          syncTypeOptions: view.typeOptions,
          syncRoomOptions: view.roomOptions,
          nameMap: view.nameMap,
          syncLoaded: true,
          syncLoading: false,
          list: raw.map(function(p) { return that.normalizeItem(p); })
        });
      },
      function fail() {
        that._syncLoading = false;
        that.setData({ syncLoaded: true, syncLoading: false });
      }
    );
  },

  // 根据 getMtRoomList 的返回，得出门店用的是哪种同步方式，以及可选的包型/房间
  buildSyncView(list) {
    var that = this;
    // 套餐里已保存过的房间名称（同步时自定义的名称会随套餐落库到 room_type_ids）
    var storedRoomNames = that.buildStoredRoomNames(that.rawList || []);
    var nameMap = {};
    var typeOptions = [];
    var roomOptions = [];
    var hasType = false;
    var hasRoom = false;

    (list || []).forEach(function(roomType) {
      var syncedIds = (roomType.roomList || []).map(function(x) { return String(x); });
      // 未同步到美团的包型不参与套餐可选范围
      if (!syncedIds.length) return;
      var rooms = roomType.roomInfoList || [];
      var roomIds = rooms.map(function(r) { return String(r.roomId); });
      // 同步方式以后端整店判定为准（roomTypeId 现在是美团自建包型ID，不等于房间ID，不能再据此推断）
      var isRoomMode;
      if (roomType.syncMode) {
        isRoomMode = roomType.syncMode === 'room';
      } else {
        // 后端未下发时回退旧特征：roomTypeId 同时属于本地房间且已在美团同步列表里
        var typeIdStr = roomType.roomTypeId != null ? String(roomType.roomTypeId) : '';
        isRoomMode = !!typeIdStr && roomIds.indexOf(typeIdStr) > -1 && syncedIds.indexOf(typeIdStr) > -1;
      }

      if (isRoomMode) {
        hasRoom = true;
        rooms.forEach(function(room) {
          var roomId = String(room.roomId);
          if (syncedIds.indexOf(roomId) === -1) return;
          var roomName = storedRoomNames[roomId] || room.roomName || roomId;
          nameMap[roomId] = roomName;
          // R 前缀 = 房间维度，与旧的包型ID（1~8）区分，后端据此按房间关联
          roomOptions.push({ value: 'R' + roomId, label: roomName, sub: '' });
        });
      } else {
        hasType = true;
        // 包型维度必须用「包型编码」（本地包型ID 1~8），不能用 roomTypeId：
        // roomTypeId 现在是美团自建ID，而 room_type_ids 和 iot 的 roomTypeCode 都是包型编码语义
        var typeCode = roomType.roomTypeCode != null ? String(roomType.roomTypeCode) : '';
        if (!typeCode) return;
        var typeName = roomType.roomTypeStr || typeCode;
        nameMap[typeCode] = typeName;
        typeOptions.push({ value: typeCode, label: typeName, sub: syncedIds.length + ' 间' });
        // 已同步房间也登记名称，兼容历史套餐里存的是房间ID的情况
        rooms.forEach(function(room) {
          var roomId = String(room.roomId);
          if (syncedIds.indexOf(roomId) > -1) nameMap[roomId] = storedRoomNames[roomId] || room.roomName || roomId;
        });
      }
    });

    return {
      // 同时存在两种方式时按房间维度展示，并给出冲突提示（正常不会出现，房间同步页有互斥校验）
      syncMode: hasRoom ? 'room' : (hasType ? 'type' : ''),
      syncConflict: hasRoom && hasType,
      typeOptions: typeOptions,
      roomOptions: roomOptions,
      nameMap: nameMap
    };
  },

  // 解析套餐里保存过的房间名称：R<房间ID>-<名称>
  buildStoredRoomNames(list) {
    var map = {};
    (list || []).forEach(function(pkg) {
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
    return map;
  },

  // ============================================
  // 弹窗 — 新增 / 编辑
  // ============================================
  openCreateDialog() {
    var form = buildEmptyForm();
    form.timeSelectType = 2;
    this.setData({ dialogVisible: true, editMode: false, form: form, forceMode2: false, confirmLoading: false });
    if (!this.data.syncLoaded) this.loadSyncData();
  },

  openEditDialog(e) {
    var that = this;
    var idx = e.currentTarget.dataset.index;
    var pkg = that.data.list[idx];
    if (!pkg) return;
    // 从接口拿最新一条避免列表展示字段被解析损耗
    http.request(
      '/member/tuangou/getYudingPkgList',
      '1',
      'post',
      { storeId: that.data.storeId },
      app.globalData.userDatatoken.accessToken,
      '',
      function success(info) {
        if (info.code == 0 && info.data) {
          var original = (info.data || []).find(function(x) { return x.id == pkg.id; });
          if (original) that.fillEditForm(original);
          else that.fillEditForm(pkg);
        } else {
          that.fillEditForm(pkg);
        }
      },
      function fail() { that.fillEditForm(pkg); }
    );
  },

  fillEditForm(p) {
    function split(str) {
      var obj = {};
      if (!str) return obj;
      String(str).split(',').forEach(function(s) {
        s = s.trim();
        if (s !== '') obj[s] = true;
      });
      return obj;
    }
    // 房间维度存的是 R<房间ID>-<名称>，选中态要用去掉名称后的 ID 与选项匹配
    function splitRoomTypeIds(str) {
      var obj = {};
      if (!str) return obj;
      String(str).split(',').forEach(function(s) {
        s = s.trim();
        if (!s) return;
        var idx = s.indexOf('-');
        obj[idx > -1 ? s.substring(0, idx) : s] = true;
      });
      return obj;
    }
    var form = {
      id: p.id,
      dealGroupIdStr: p.dealGroupId != null ? String(p.dealGroupId) : '',
      roomTypeIdsMap: splitRoomTypeIds(p.roomTypeIds),
      startHour: p.startHour == null ? 0 : p.startHour,
      endHour: p.endHour == null ? 0 : p.endHour,
      enableWeekMap: split(p.enableWeek),
      holidaysMap: split(p.holidays),
      timeSelectType: p.timeSelectType || 1
    };
    var forceMode2 = form.startHour === form.endHour;
    if (forceMode2) form.timeSelectType = 2;
    this.setData({ dialogVisible: true, editMode: true, form: form, forceMode2: forceMode2, confirmLoading: false });
  },

  closeDialog() {
    this.setData({ dialogVisible: false });
  },

  // ============================================
  // 删除套餐（仅删除小程序数据，不下架美团预订）
  // ============================================
  onDelete(e) {
    var that = this;
    var idx = e.currentTarget.dataset.index;
    var pkg = that.data.list[idx];
    if (!pkg || !pkg.id) return;
    wx.showModal({
      title: '确认删除套餐',
      content: '删除套餐并不会下架美团预订，只是删除小程序的数据，美团套餐需要手动下架。您是否确认删除？',
      confirmText: '确认删除',
      confirmColor: '#FF3B30',
      success: function(res) {
        if (!res.confirm) return;
        that.doDelete(pkg.id);
      }
    });
  },

  doDelete(id) {
    var that = this;
    if (that._deleting) return;
    that._deleting = true;
    http.request(
      '/member/tuangou/deleteYudingPkg',
      '1',
      'post',
      { storeId: that.data.storeId, id: id },
      app.globalData.userDatatoken.accessToken,
      '删除中...',
      function success(info) {
        that._deleting = false;
        if (info.code == 0) {
          wx.showToast({ title: '删除成功', icon: 'success' });
          that.refreshList();
        } else {
          wx.showModal({ content: info.msg || '删除失败', showCancel: false });
        }
      },
      function fail() {
        that._deleting = false;
        wx.showToast({ title: '网络错误', icon: 'none' });
      }
    );
  },

  // ============================================
  // 表单字段
  // ============================================
  onDealGroupIdChange(e) {
    this.setData({ 'form.dealGroupIdStr': e.detail });
  },

  onStartHourChange(e) {
    this.updateHour('startHour', parseInt(e.detail.value, 10));
  },

  onEndHourChange(e) {
    this.updateHour('endHour', parseInt(e.detail.value, 10));
  },

  updateHour(key, value) {
    var form = this.data.form;
    form[key] = value;
    var forceMode2 = form.startHour === form.endHour;
    if (forceMode2) form.timeSelectType = 2;
    this.setData({ form: form, forceMode2: forceMode2 });
  },

  onRoomTypeToggle(e) {
    var value = String(e.currentTarget.dataset.value);
    var map = Object.assign({}, this.data.form.roomTypeIdsMap);
    if (map[value]) delete map[value]; else map[value] = true;
    this.setData({ 'form.roomTypeIdsMap': map });
  },

  onWeekToggle(e) {
    var value = String(e.currentTarget.dataset.value);
    var map = Object.assign({}, this.data.form.enableWeekMap);
    if (map[value]) delete map[value]; else map[value] = true;
    this.setData({ 'form.enableWeekMap': map });
  },

  onHolidayToggle(e) {
    var value = String(e.currentTarget.dataset.value);
    var map = Object.assign({}, this.data.form.holidaysMap);
    if (map[value]) delete map[value]; else map[value] = true;
    this.setData({ 'form.holidaysMap': map });
  },

  onModeToggle(e) {
    var mode = parseInt(e.currentTarget.dataset.mode, 10);
    if (this.data.forceMode2 && mode === 1) {
      wx.showToast({ title: '24小时可用只能选进场模式', icon: 'none' });
      return;
    }
    this.setData({ 'form.timeSelectType': mode });
  },

  // ============================================
  // 保存
  // ============================================
  onSave() {
    var that = this;
    if (that.data.confirmLoading) return;
    var form = that.data.form;

    var dealGroupId = parseInt(form.dealGroupIdStr, 10);
    if (!dealGroupId || isNaN(dealGroupId)) {
      wx.showToast({ title: '请输入美团套餐ID', icon: 'none' });
      return;
    }
    var isRoomMode = that.data.syncMode === 'room';
    if (!that.data.syncLoaded) {
      wx.showToast({ title: '正在加载同步信息，请稍后重试', icon: 'none' });
      that.loadSyncData();
      return;
    }
    if (!that.data.syncMode) {
      wx.showToast({ title: '请先同步包型或房间', icon: 'none' });
      return;
    }
    var roomTypeIds = Object.keys(form.roomTypeIdsMap || {});
    if (!roomTypeIds.length) {
      wx.showToast({ title: isRoomMode ? '请选择房间' : '请选择包型', icon: 'none' });
      return;
    }
    // 只允许提交当前同步方式下仍然有效的选项，避免已删除/已取消同步的房间混进套餐
    var allowMap = {};
    (isRoomMode ? that.data.syncRoomOptions : that.data.syncTypeOptions).forEach(function(o) {
      allowMap[String(o.value)] = true;
    });
    var invalidIds = roomTypeIds.filter(function(id) { return !allowMap[String(id)]; });
    if (invalidIds.length) {
      var invalidNames = invalidIds.map(function(id) {
        var key = String(id);
        var lookup = key.charAt(0) === 'R' ? key.substring(1) : key;
        return that.data.nameMap[lookup] || ('ID:' + key);
      });
      wx.showModal({
        title: '选项已失效',
        content: '以下选项已不在美团同步范围内，请重新选择：' + invalidNames.join('、'),
        showCancel: false
      });
      return;
    }
    var enableWeek = Object.keys(form.enableWeekMap || {});
    if (!enableWeek.length) {
      wx.showToast({ title: '请选择可用星期', icon: 'none' });
      return;
    }
    var startHour = form.startHour;
    var endHour = form.endHour;
    var forceMode2 = startHour === endHour;
    var timeSelectType = form.timeSelectType;
    if (forceMode2 && timeSelectType !== 2) {
      wx.showToast({ title: '24小时可用只能选进场模式', icon: 'none' });
      return;
    }
    var holidays = Object.keys(form.holidaysMap || {});

    var payload = {
      storeId: that.data.storeId,
      dealGroupId: dealGroupId,
      // 房间维度带上展示名称（R<房间ID>-<名称>），后端调平台前会剥离名称
      roomTypeIds: roomTypeIds.map(function(id) {
        var key = String(id);
        if (key.charAt(0) !== 'R') return key;
        var name = that.data.nameMap[key.substring(1)] || '';
        return name ? (key + '-' + name) : key;
      }).join(','),
      startHour: startHour,
      endHour: endHour,
      enableWeek: enableWeek.join(','),
      holidays: holidays.length ? holidays.join(',') : null,
      timeSelectType: timeSelectType
    };

    that.setData({ confirmLoading: true });
    http.request(
      '/member/tuangou/createRelate',
      '1',
      'post',
      payload,
      app.globalData.userDatatoken.accessToken,
      '保存中...',
      function success(info) {
        if (info.code == 0) {
          wx.showToast({ title: '保存成功', icon: 'success' });
          that.setData({ dialogVisible: false, confirmLoading: false });
          setTimeout(function() { that.refreshList(); }, 600);
        } else {
          wx.showModal({ content: info.msg || '保存失败', showCancel: false });
          that.setData({ confirmLoading: false });
        }
      },
      function fail() {
        wx.showToast({ title: '网络错误', icon: 'none' });
        that.setData({ confirmLoading: false });
      }
    );
  },

  // ========== 同步超值套餐 ==========
  openGreatValueDialog() {
    this.setData({
      greatValueVisible: true,
      greatValueLoading: false,
      greatValueInputs: buildGreatValueInputs()
    });
  },

  closeGreatValueDialog() {
    if (this.data.greatValueLoading) return;
    this.setData({ greatValueVisible: false });
  },

  onGreatValueInput(e) {
    var index = e.currentTarget.dataset.index;
    var inputs = this.data.greatValueInputs.slice();
    // 只保留数字，避免粘贴内容带空格或符号
    inputs[index] = { id: inputs[index].id, value: (e.detail.value || '').replace(/\D/g, '') };
    this.setData({ greatValueInputs: inputs });
  },

  submitGreatValueSync() {
    var that = this;
    if (that.data.greatValueLoading) return;
    // 收集非空且去重后的团购ID
    var dealGroupIds = [];
    (that.data.greatValueInputs || []).forEach(function(input) {
      var value = String((input && input.value) || '').trim();
      if (!value) return;
      var id = Number(value);
      if (!isNaN(id) && dealGroupIds.indexOf(id) === -1) {
        dealGroupIds.push(id);
      }
    });
    if (dealGroupIds.length === 0) {
      wx.showToast({ title: '请至少输入1个团购ID', icon: 'none' });
      return;
    }
    if (dealGroupIds.length > 5) {
      wx.showToast({ title: '最多输入5个团购ID', icon: 'none' });
      return;
    }
    that.setData({ greatValueLoading: true });
    http.request(
      '/member/tuangou/greatValueSync',
      '1',
      'post',
      { storeId: that.data.storeId, dealGroupIds: dealGroupIds },
      app.globalData.userDatatoken.accessToken,
      '',
      function success(info) {
        that.setData({ greatValueLoading: false });
        if (info.code != 0) {
          wx.showModal({ content: info.msg || '同步失败', showCancel: false });
          return;
        }
        var data = info.data || {};
        // 门店维度失败：整体不可用（非一品多态门店、团购不在线等）
        if (data.shopSuccess === false) {
          wx.showModal({
            title: '同步失败',
            content: data.shopFailReason || '门店不满足超值套餐条件',
            showCancel: false
          });
          return;
        }
        // 团购维度失败：逐条展示原因
        var failList = [];
        (data.dealGroupResultList || []).forEach(function(item) {
          if (!item || item.success) return;
          failList.push(item.dealGroupId + '：' + (item.failReason || '未知原因'));
        });
        if (failList.length > 0) {
          wx.showModal({
            title: '部分团购同步失败',
            content: failList.join('\n'),
            showCancel: false
          });
          return;
        }
        wx.showToast({ title: '同步成功', icon: 'success' });
        that.setData({ greatValueVisible: false });
      },
      function fail() {
        that.setData({ greatValueLoading: false });
        wx.showToast({ title: '网络错误', icon: 'none' });
      }
    );
  }

})
