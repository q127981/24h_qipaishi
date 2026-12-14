const app = getApp()
const http = require('../../../utils/http')

const IMG_FIELDS = [
  { field: 'welcomeImg', label: '欢迎图 - 订单开始第1分钟提醒' },
  { field: 'endImg30', label: '结束前30分钟提醒图' },
  { field: 'endImg5', label: '结束前5分钟提醒图' },
  { field: 'endImg', label: '结束提醒图' }
]

// 显示设置默认值与允许范围
const SETTING_RANGE = {
  duration: { min: 5, max: 60, def: 15, unit: '秒' },
  xAxis: { min: 1, max: 999, def: 10, unit: '' },
  yAxis: { min: 1, max: 999, def: 5, unit: '' }
}

function limitValue(key, value) {
  const range = SETTING_RANGE[key]
  let num = parseInt(value, 10)
  if (isNaN(num)) {
    return { value: range.def, changed: false }
  }
  if (num < range.min) {
    return { value: range.min, changed: true }
  }
  if (num > range.max) {
    return { value: range.max, changed: true }
  }
  return { value: num, changed: false }
}

// 解析后端返回：兼容只有图片地址的历史数据
function parseImg(value) {
  const result = { url: '', duration: 15, xAxis: 10, yAxis: 5 }
  if (!value) {
    return result
  }
  const text = String(value).trim()
  if (text.charAt(0) !== '{') {
    result.url = text
    return result
  }
  try {
    const obj = JSON.parse(text)
    result.url = obj.url || ''
    result.duration = limitValue('duration', obj.duration).value
    result.xAxis = limitValue('xAxis', obj.xAxis).value
    result.yAxis = limitValue('yAxis', obj.yAxis).value
  } catch (e) {
    result.url = text
  }
  return result
}

function buildImgValue(item) {
  return JSON.stringify({
    url: item.url || '',
    duration: item.duration,
    xAxis: item.xAxis,
    yAxis: item.yAxis
  })
}

Page({
  data: {
    storeId: '',
    ktvCustomQr: false,
    imgs: IMG_FIELDS.map(item =>
      Object.assign({}, item, { url: '', duration: 15, xAxis: 10, yAxis: 5, editing: false })
    ),
    qrChanging: false
  },

  onLoad(options) {
    this.setData({ storeId: options.storeId || '' })
    this.getSetting()
  },

  // 获取点歌机设置
  getSetting() {
    const that = this
    http.request(
      '/member/store/getDetail/' + that.data.storeId,
      '1',
      'get',
      {},
      app.globalData.userDatatoken.accessToken,
      '',
      function success(info) {
        if (info.code == 0 && info.data) {
          const detail = info.data
          const imgs = that.data.imgs.map(item =>
            Object.assign({}, item, parseImg(detail[item.field]), { editing: false })
          )
          that.setData({
            ktvCustomQr: detail.ktvCustomQr === true,
            imgs
          })
        }
      }
    )
  },

  // 自定义点歌码开关：二次确认后保存
  onQrSwitchChange(e) {
    const that = this
    const next = e.detail.value
    if (this.data.qrChanging) {
      this.setData({ ktvCustomQr: !next })
      return
    }
    wx.showModal({
      title: '温馨提示',
      content: next
        ? '开启后将使用自定义点歌二维码，关闭后使用官方点歌二维码。您是否确认开启？'
        : '关闭后将使用官方点歌二维码，开启后使用自定义点歌二维码。您是否确认关闭？',
      success(res) {
        if (res.confirm) {
          that.setData({ qrChanging: true })
          that.saveSetting({ ktvCustomQr: next }, function onDone(ok) {
            that.setData({ qrChanging: false, ktvCustomQr: ok ? next : !next })
          })
        } else {
          that.setData({ ktvCustomQr: !next })
        }
      },
      fail() {
        that.setData({ ktvCustomQr: !next })
      }
    })
  },

  // 选择图片
  onChoose(e) {
    const that = this
    const field = e.currentTarget.dataset.field
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success(res) {
        that.uploadImg(res.tempFiles[0].tempFilePath, field)
      }
    })
  },

  // 预览图片
  onPreview(e) {
    const field = e.currentTarget.dataset.field
    const item = this.data.imgs.find(x => x.field === field)
    if (!item || !item.url) {
      return
    }
    wx.previewImage({ urls: [item.url], current: item.url })
  },

  // 输入时只更新本地值，点“保存”才提交
  onFieldInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const key = e.currentTarget.dataset.key
    const path = 'imgs[' + index + '].' + key
    this.setData({ [path]: e.detail.value })
  },

  // 进入编辑：记录原值，取消时还原
  onEdit(e) {
    const index = Number(e.currentTarget.dataset.index)
    if (!this._snapshots) {
      this._snapshots = {}
    }
    this._snapshots[index] = Object.assign({}, this.data.imgs[index])
    this.setData({ ['imgs[' + index + '].editing']: true })
  },

  // 取消编辑
  onCancel(e) {
    const index = Number(e.currentTarget.dataset.index)
    const snapshot = this._snapshots && this._snapshots[index]
    if (snapshot) {
      this.setData({ ['imgs[' + index + ']']: Object.assign({}, snapshot, { editing: false }) })
      delete this._snapshots[index]
    } else {
      this.setData({ ['imgs[' + index + '].editing']: false })
    }
  },

  // 保存当前图片（地址 + 显示设置）
  onSave(e) {
    const that = this
    const index = Number(e.currentTarget.dataset.index)
    const item = this.data.imgs[index]
    if (!item) {
      return
    }
    let clamped = false
    const patch = {}
    ;['duration', 'xAxis', 'yAxis'].forEach(key => {
      const result = limitValue(key, item[key])
      if (result.value !== Number(item[key])) {
        clamped = true
      }
      patch['imgs[' + index + '].' + key] = result.value
    })
    if (clamped) {
      wx.showToast({ title: '超出范围的值已自动调整', icon: 'none' })
    }
    const path = 'imgs[' + index + ']'
    this.setData(patch, function onDone() {
      that.saveImgItem(that.data.imgs[index], function onSaved(ok) {
        that.setData({ [path + '.editing']: !ok })
        if (ok && that._snapshots) {
          delete that._snapshots[index]
        }
      })
    })
  },

  // 上传图片：只更新预览，点“保存”后再提交
  uploadImg(filePath, field) {
    const that = this
    wx.showLoading({ title: '上传中...', mask: true })
    wx.uploadFile({
      url: app.globalData.baseUrl + '/member/store/uploadImg',
      filePath,
      name: 'file',
      header: {
        'tenant-id': app.globalData.tenantId,
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + app.globalData.userDatatoken.accessToken
      },
      success(res) {
        let data = {}
        try {
          data = JSON.parse(res.data)
        } catch (err) {
          data = {}
        }
        if (data.code != 0 || !data.data) {
          wx.showToast({ title: data.msg || '上传失败', icon: 'none' })
          return
        }
        const index = that.data.imgs.findIndex(x => x.field === field)
        if (index < 0) {
          return
        }
        const item = that.data.imgs[index]
        // 未在编辑状态时，先记录原值并进入编辑状态，等待用户点保存
        if (!item.editing) {
          if (!that._snapshots) {
            that._snapshots = {}
          }
          that._snapshots[index] = Object.assign({}, item)
        }
        that.setData({
          ['imgs[' + index + '].url']: data.data,
          ['imgs[' + index + '].editing']: true
        })
        wx.showToast({ title: '图片已上传，请点保存生效', icon: 'none' })
      },
      fail() {
        wx.showToast({ title: '上传失败', icon: 'none' })
      },
      complete() {
        wx.hideLoading()
      }
    })
  },

  // 保存单张图片的完整配置（地址 + 显示设置）
  saveImgItem(item, callback) {
    const that = this
    this.saveSetting({ [item.field]: buildImgValue(item) }, callback)
  },

  // 保存设置
  saveSetting(patch, callback) {
    const that = this
    http.request(
      '/member/store/updateKtvSetting',
      '1',
      'post',
      Object.assign({ storeId: this.data.storeId }, patch),
      app.globalData.userDatatoken.accessToken,
      '保存中...',
      function success(info) {
        wx.hideLoading()
        const ok = info.code == 0
        wx.showToast({ title: ok ? '保存成功' : (info.msg || '保存失败'), icon: ok ? 'success' : 'none' })
        if (callback) {
          callback(ok)
        }
      },
      function fail() {
        wx.hideLoading()
        wx.showToast({ title: '保存失败', icon: 'none' })
        if (callback) {
          callback(false)
        }
      }
    )
  }
})
