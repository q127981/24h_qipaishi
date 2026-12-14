const formatTime = date => {
  //console.log(date)
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = date.getHours()
  const minute = date.getMinutes()
  const second = date.getSeconds()

  return `${[year, month, day].map(formatNumber).join('/')} ${[hour, minute, second].map(formatNumber).join(':')}`
}

const formatNumber = n => {
  n = n.toString()
  return n[1] ? n : `0${n}`
}
// 手机号码验证
const checkPhone = value => {
    const reg = /^(13[0-9]|14[01456879]|15[0-35-9]|16[2567]|17[0-8]|18[0-9]|19[0-35-9])\d{8}$/
    const result = reg.test(value)
    return result
}
//设备类型清单（唯一维护处：新增/调整设备类型只需改这里，顺序按业务约定而非ID排序）
const DEVICE_TYPES = [
  { value: 1, name: '磁力锁门禁' },
  { value: 2, name: '空开' },
  { value: 7, name: '插座' },
  { value: 3, name: '云喇叭' },
  { value: 10, name: '智能语音喇叭' },
  { value: 4, name: '灯具' },
  { value: 5, name: '智能锁' },
  { value: 6, name: '智能锁网关' },
  { value: 13, name: '三路控制器' },
  { value: 14, name: 'AI锁球器' },
  { value: 16, name: '计时器' },
  { value: 8, name: '锁球器控制器（12V）' },
  { value: 9, name: '人脸门禁机' },
  { value: 11, name: '二维码识别器' },
  { value: 12, name: '红外控制器' },
  { value: 17, name: '点歌机' },
  { value: 18, name: '智能BOX' },
  { value: 19, name: '智能调档模块' },
  { value: 20, name: '蓝牙音箱' },
]

function getDeviceTypeName(type) {
  const item = DEVICE_TYPES.find((it) => it.value === type)
  return item ? item.name : ''
}

//设备类型选项（供设备筛选下拉、添加设备 picker 使用）
function getDeviceTypeOptions() {
  return DEVICE_TYPES.map((it) => ({ value: it.value, text: it.name }))
}

module.exports = {
  formatTime,
  formatNumber,
  checkPhone,
  getDeviceTypeName,
  getDeviceTypeOptions,
}
