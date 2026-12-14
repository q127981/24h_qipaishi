// 蓝牙音箱 BLE 连接与指令下发工具（AC696x / 服务 0xAE3A）
// 指令帧全部由服务端下发，此工具只负责扫描连接、使能通知、写入帧并等待应答
// 针对 iOS / Android / HarmonyOS 的差异做了容错：连接重试、MTU 降级、GATT 重查、断线自愈、写入串行
const SERVICE_KEY = 'AE3A'
const WRITE_KEY = 'AE3B'
const NOTIFY_KEY = 'AE3C'

const CONNECT_RETRY = 2 // 整条连接流程的最大重试次数
const GATT_RETRY = 3 // 服务/特征发现重试次数
const SCAN_TIMEOUT = 15000 // 扫描超时（iOS 扫描慢、安卓需定位权限，给足时间）

const state = {
  deviceId: '',
  serviceId: '',
  writeId: '',
  notifyId: '',
  bleName: '',
  ready: false,
  authenticated: false, // 是否已通过 0x09 认证
  pending: null, // { resolve, reject, timer }
  queue: Promise.resolve(), // 写入串行队列
  notifyBound: false,
  connBound: false,
  adapterBound: false,
}

// 连接/认证状态变化订阅者
const listeners = []

function emit() {
  const payload = {
    connected: state.ready,
    authenticated: state.authenticated,
    bleName: state.bleName,
  }
  for (let i = 0; i < listeners.length; i++) {
    try {
      listeners[i](payload)
    } catch (e) {}
  }
}

/**
 * 订阅连接/认证状态变化，返回取消订阅函数
 */
function onStateChange(fn) {
  if (typeof fn !== 'function') {
    return function () {}
  }
  listeners.push(fn)
  return function () {
    const index = listeners.indexOf(fn)
    if (index >= 0) {
      listeners.splice(index, 1)
    }
  }
}

function isAuthenticated() {
  return !!(state.ready && state.authenticated)
}

/**
 * 解析广播中的厂家数据：AD 结构 [len][0xFF][5A 0A][ver][flags][battery][eq][vol]
 * flags: bit0=A2DP已连接 bit1=正在播放 bit2=音频已锁定
 */
/**
 * 解析广播中的厂家数据：
 * [len][0xFF][5A 0A][ver][flags][battery][eq][vol][tag 6字节ASCII]
 * flags: bit0=A2DP已连接 bit1=正在播放 bit2=音频已锁定
 * tag: 认证时随 0x09 下发的订单归属标签，未绑定或旧固件时为空
 */
function parseAdv(advertisData) {
  if (!advertisData) {
    return null
  }
  const bytes = Array.from(new Uint8Array(advertisData))
  let i = 0
  while (i + 1 < bytes.length) {
    const adLen = bytes[i]
    if (adLen === 0) {
      break
    }
    const adType = bytes[i + 1]
    if (adType === 0xFF && adLen >= 8 && i + 8 < bytes.length
      && bytes[i + 2] === 0x5A && bytes[i + 3] === 0x0A) {
      const flags = bytes[i + 5]
      const hasTag = adLen >= 14 && i + 14 < bytes.length
      let tag = ''
      if (hasTag) {
        let allZero = true
        let str = ''
        for (let k = 0; k < 6; k++) {
          const c = bytes[i + 9 + k]
          if (c !== 0) {
            allZero = false
          }
          str += String.fromCharCode(c)
        }
        //未绑定或 A2DP 未连接时固件填全 0，视为无标签
        tag = allZero ? '' : str
      }
      return {
        version: bytes[i + 4],
        a2dp: !!(flags & 0x01),
        playing: !!(flags & 0x02),
        locked: !!(flags & 0x04),
        battery: bytes[i + 6],
        eq: bytes[i + 7],
        volume: bytes[i + 8],
        hasTag: hasTag,
        tag: tag,
      }
    }
    i += adLen + 1
  }
  return null
}

/**
 * 扫描读取音频状态（A2DP 是否已连接、是否已锁定）
 * 只扫描、不建立也不断开 BLE 连接，因此不会打断正在播放的音乐
 * BLE 已连接时设备停止广播，此时会 reject，交由调用方走 GATT 查询
 */
async function scanAdvOnce(bleName, timeout) {
  if (state.ready) {
    throw new Error('设备已连接')
  }
  await ensureAdapter()
  const limit = timeout || 4000
  let latest = null
  const onFound = (res) => {
    const devices = (res && res.devices) || []
    for (let i = 0; i < devices.length; i++) {
      if (matchName(devices[i], bleName)) {
        const info = parseAdv(devices[i].advertisData)
        if (info) {
          latest = info
        }
      }
    }
  }
  wx.onBluetoothDeviceFound(onFound)
  try {
    await stopDiscovery().catch(() => {})
    await startDiscovery({ allowDuplicatesKey: true, interval: 0 })
    const startAt = Date.now()
    while (!latest && Date.now() - startAt < limit) {
      await sleep(200)
    }
  } finally {
    wx.offBluetoothDeviceFound && wx.offBluetoothDeviceFound(onFound)
    await stopDiscovery().catch(() => {})
  }
  if (!latest) {
    throw new Error('未读取到音箱音频状态')
  }
  return latest
}

// 对外：扫描读取音频状态（串行，避免与其他扫描互相打断）
function scanAdv(bleName, timeout) {
  return withDiscovery(function () {
    return scanAdvOnce(bleName, timeout)
  })
}

function hexToBuffer(hex) {
  const clean = String(hex || '').replace(/\s+/g, '')
  const len = Math.floor(clean.length / 2)
  const buffer = new ArrayBuffer(len)
  const view = new Uint8Array(buffer)
  for (let i = 0; i < len; i++) {
    view[i] = parseInt(clean.substr(i * 2, 2), 16)
  }
  return buffer
}

function bufferToBytes(buffer) {
  return Array.from(new Uint8Array(buffer))
}

function promisify(fn) {
  return (options) =>
    new Promise((resolve, reject) => {
      fn(Object.assign({}, options, {
        success: resolve,
        fail: reject,
      }))
    })
}

const openAdapter = promisify(wx.openBluetoothAdapter)
const startDiscovery = promisify(wx.startBluetoothDevicesDiscovery)
const stopDiscovery = promisify(wx.stopBluetoothDevicesDiscovery)
const createConnection = promisify(wx.createBLEConnection)
const getServices = promisify(wx.getBLEDeviceServices)
const getCharacteristics = promisify(wx.getBLEDeviceCharacteristics)
const notifyChange = promisify(wx.notifyBLECharacteristicValueChange)
const writeValue = promisify(wx.writeBLECharacteristicValue)
const closeConnection = promisify(wx.closeBLEConnection)

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// 扫描串行化：小程序只有一路 BLE 扫描，并发扫描时后启动的那次会被前一次的
// stopDiscovery 打断，读不到广播（表现为"未读取到音箱音频状态"）
let discoveryQueue = Promise.resolve()
function withDiscovery(fn) {
  const run = discoveryQueue.then(fn, fn)
  discoveryQueue = run.catch(() => {})
  return run
}

// 微信蓝牙错误码转成用户能看懂的提示
function friendlyError(err, fallback) {
  const code = err && err.errCode
  const map = {
    10000: '蓝牙适配器未初始化，请重试',
    10001: '手机蓝牙未打开，请打开蓝牙后重试',
    10002: '未找到指定蓝牙设备，请确认音箱已开机并在附近',
    10003: '蓝牙连接失败，请靠近音箱后重试',
    10004: '未找到蓝牙服务，请重试',
    10005: '未找到蓝牙特征，请重试',
    10006: '蓝牙连接已断开，请重新点击认证',
    10007: '当前手机不支持该蓝牙操作',
    10008: '蓝牙系统异常，请关闭再打开手机蓝牙后重试',
    10009: '系统版本过低，不支持蓝牙操作',
    10012: '蓝牙连接超时，请靠近音箱后重试',
  }
  if (code !== undefined && map[code]) {
    return map[code]
  }
  if (err && err.message) {
    return err.message
  }
  if (err && err.errMsg) {
    return err.errMsg
  }
  return fallback || '蓝牙操作失败'
}

// 广播名可能是设备编码本身，也可能带 BT 前缀或 -AUDIO 后缀，这里归一化后匹配
function normalizeName(name) {
  let value = String(name || '').toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (value.length > 2 && value.indexOf('BT') === 0) {
    value = value.substring(2)
  }
  if (value.length > 5 && value.lastIndexOf('AUDIO') === value.length - 5) {
    value = value.substring(0, value.length - 5)
  }
  return value
}

function matchName(device, name) {
  const target = normalizeName(name)
  const deviceName = normalizeName(device.name || device.localName)
  return !!target && !!deviceName && target === deviceName
}

// 打开适配器并确认蓝牙可用（鸿蒙/安卓/iOS 都需先 openBluetoothAdapter）
async function ensureAdapter() {
  try {
    await openAdapter()
  } catch (err) {
    // 已初始化时部分机型报 10001，可继续使用
    if (!err || err.errCode !== 10001) {
      throw new Error(friendlyError(err, '蓝牙初始化失败，请重试'))
    }
  }
  const adapterState = await new Promise((resolve) => {
    wx.getBluetoothAdapterState({
      success: resolve,
      fail: () => resolve(null),
    })
  })
  if (adapterState && adapterState.available === false) {
    throw new Error('手机蓝牙未打开，请打开蓝牙后重试')
  }
  return adapterState
}

function bindNotify() {
  if (state.notifyBound) {
    return
  }
  state.notifyBound = true
  wx.onBLECharacteristicValueChange((res) => {
    const pending = state.pending
    if (!pending) {
      return
    }
    state.pending = null
    clearTimeout(pending.timer)
    pending.resolve(bufferToBytes(res.value))
  })
}

// 监听系统蓝牙连接状态，设备断连（如认证后 15 秒空闲断连）时实时回落为未认证
function bindConnState() {
  if (state.connBound || !wx.onBLEConnectionStateChange) {
    return
  }
  state.connBound = true
  wx.onBLEConnectionStateChange((res) => {
    if (!res || res.connected) {
      return
    }
    if (state.deviceId && res.deviceId !== state.deviceId) {
      return
    }
    resetState()
  })
}

// 系统蓝牙开关变化：关蓝牙时清理本地连接状态，避免页面停留在“已认证”
function bindAdapter() {
  if (state.adapterBound || !wx.onBluetoothAdapterStateChange) {
    return
  }
  state.adapterBound = true
  wx.onBluetoothAdapterStateChange((res) => {
    if (res && res.available === false) {
      resetState()
    }
  })
}

function resetState() {
  if (state.pending) {
    clearTimeout(state.pending.timer)
    state.pending = null
  }
  const changed = state.ready || state.authenticated
  state.deviceId = ''
  state.serviceId = ''
  state.writeId = ''
  state.notifyId = ''
  state.ready = false
  state.authenticated = false
  if (changed) {
    emit()
  }
}

// 扫描并找到目标设备（串行，避免与其他扫描互相打断）
async function findDeviceOnce(bleName, limit) {
  let found = null
  const onFound = (res) => {
    const devices = (res && res.devices) || []
    for (let i = 0; i < devices.length; i++) {
      if (matchName(devices[i], bleName)) {
        found = devices[i]
        break
      }
    }
  }
  wx.onBluetoothDeviceFound(onFound)
  try {
    // 安卓/鸿蒙上残留扫描会让 startDiscovery 报错，先停一次
    await stopDiscovery().catch(() => {})
    await startDiscovery({ allowDuplicatesKey: true, interval: 0 })
    const startAt = Date.now()
    while (!found && Date.now() - startAt < limit) {
      await sleep(200)
    }
  } finally {
    wx.offBluetoothDeviceFound && wx.offBluetoothDeviceFound(onFound)
    await stopDiscovery().catch(() => {})
  }
  if (!found) {
    throw new Error('未搜索到蓝牙音箱：' + bleName + '，请确认音箱已开机、靠近手机，且已打开手机蓝牙（安卓/鸿蒙还需开启定位）')
  }
  return found
}

function findDevice(bleName, limit) {
  return withDiscovery(function () {
    return findDeviceOnce(bleName, limit)
  })
}

// 建立连接：部分机型首次连接会返回 133/10003，先关闭再快速重试一次
async function connectDevice(deviceId) {
  try {
    await createConnection({ deviceId, timeout: 12000 })
  } catch (err) {
    await closeConnection({ deviceId }).catch(() => {})
    await sleep(300)
    await createConnection({ deviceId, timeout: 12000 })
  }
}

// 协商 MTU：iOS 不支持会直接失败，忽略即可；鸿蒙部分机型同样失败，不影响后续写入
async function negotiateMTU() {
  if (!wx.setBLEMTU) {
    return
  }
  await new Promise((resolve) => {
    wx.setBLEMTU({
      deviceId: state.deviceId,
      mtu: 100,
      complete: () => resolve(),
    })
  })
}

// 发现服务与特征：iOS 刚连上时服务列表可能不完整，需要重试
async function discoverGatt() {
  let service = null
  for (let i = 0; i < GATT_RETRY && !service; i++) {
    const res = await getServices({ deviceId: state.deviceId }).catch(() => null)
    const services = (res && res.services) || []
    service = services.find((it) => String(it.uuid).toUpperCase().indexOf(SERVICE_KEY) >= 0)
    if (!service) {
      await sleep(250)
    }
  }
  if (!service) {
    throw new Error('该设备不支持蓝牙音箱控制服务，请确认是马总匠蓝牙音箱')
  }
  state.serviceId = service.uuid

  let writeChar = null
  let notifyChar = null
  for (let i = 0; i < GATT_RETRY && (!writeChar || !notifyChar); i++) {
    const res = await getCharacteristics({
      deviceId: state.deviceId,
      serviceId: state.serviceId,
    }).catch(() => null)
    const chars = (res && res.characteristics) || []
    writeChar = chars.find((it) => String(it.uuid).toUpperCase().indexOf(WRITE_KEY) >= 0)
    notifyChar = chars.find((it) => String(it.uuid).toUpperCase().indexOf(NOTIFY_KEY) >= 0)
    if (!writeChar || !notifyChar) {
      await sleep(250)
    }
  }
  if (!writeChar || !notifyChar) {
    throw new Error('该设备控制特征缺失，无法发送指令')
  }
  state.writeId = writeChar.uuid
  state.notifyId = notifyChar.uuid
}

// 使能通知（同时写入 CCC），失败重试一次
async function enableNotify() {
  for (let i = 0; i < 2; i++) {
    try {
      await notifyChange({
        deviceId: state.deviceId,
        serviceId: state.serviceId,
        characteristicId: state.notifyId,
        state: true,
      })
      return
    } catch (err) {
      if (i === 1) {
        throw err
      }
      await sleep(250)
    }
  }
}

async function cleanupAfterFail() {
  if (state.deviceId) {
    await closeConnection({ deviceId: state.deviceId }).catch(() => {})
  }
  resetState()
}

// 上次连接成功的设备地址，按音箱名称缓存：重连时先直连，避免每次扫描
// （安卓/鸿蒙上 BLE 扫描会与 A2DP 抢占 2.4G 射频，容易造成正在播放的音乐卡顿/暂停）
function cachedDeviceId(bleName) {
  try {
    return wx.getStorageSync('btDevId_' + bleName) || ''
  } catch (e) {
    return ''
  }
}

function saveDeviceId(bleName, deviceId) {
  try {
    wx.setStorageSync('btDevId_' + bleName, deviceId)
  } catch (e) { }
}

/**
 * 扫描并连接指定名称的 BLE 设备
 */
async function connect(bleName, timeout) {
  if (state.ready && state.deviceId) {
    //同名设备复用连接，换设备则先断开
    if (!bleName || state.bleName === bleName) {
      return state
    }
    await disconnect()
  }
  const limit = timeout || SCAN_TIMEOUT
  await ensureAdapter()
  bindNotify()
  bindConnState()
  bindAdapter()

  let lastErr = null
  for (let attempt = 0; attempt <= CONNECT_RETRY; attempt++) {
    try {
      //优先用上次的设备地址直连，避免扫描干扰正在播放的音频
      let connected = false
      const cached = cachedDeviceId(bleName)
      if (cached) {
        try {
          state.deviceId = cached
          await createConnection({ deviceId: cached, timeout: 6000 })
          await negotiateMTU()
          await discoverGatt()
          await enableNotify()
          connected = true
        } catch (e) {
          await cleanupAfterFail()
        }
      }
      if (!connected) {
        //首次扫描给足时间，重试时缩短，避免用户长时间等待
        const device = await findDevice(bleName, attempt === 0 ? limit : 8000)
        state.deviceId = device.deviceId
        await connectDevice(device.deviceId)
        await negotiateMTU()
        await discoverGatt()
        await enableNotify()
        saveDeviceId(bleName, device.deviceId)
      }
      state.bleName = bleName
      state.ready = true
      state.authenticated = false
      emit()
      return state
    } catch (err) {
      lastErr = err
      await cleanupAfterFail()
      if (attempt < CONNECT_RETRY) {
        await sleep(400)
      }
    }
  }
  throw new Error(friendlyError(lastErr, '连接蓝牙音箱失败，请重试'))
}

// 判断是否为链路层错误（需要重连）
function isLinkError(err) {
  if (!err) {
    return false
  }
  const code = err.errCode
  if (code === 10006 || code === 10012 || code === 10000) {
    return true
  }
  const msg = String(err.message || err.errMsg || '')
  return msg.indexOf('未连接') >= 0 || msg.indexOf('断开') >= 0 || msg.indexOf('timeout') >= 0
}

// 判断是否为应答超时（连接仍在，重发即可）
function isTimeoutError(err) {
  if (!err) {
    return false
  }
  const msg = String(err.message || err.errMsg || '')
  return msg.indexOf('等待蓝牙应答超时') >= 0
}

/**
 * 写入一帧并等待应答（串行排队，避免安卓写入过快丢帧）
 */
function writeAndWait(hex, timeout) {
  const task = () =>
    new Promise((resolve, reject) => {
      if (!state.ready || !state.deviceId) {
        reject(Object.assign(new Error('蓝牙未连接，请重新认证'), { errCode: 10006 }))
        return
      }
      const timer = setTimeout(() => {
        if (state.pending && state.pending.timer === timer) {
          state.pending = null
        }
        reject(new Error('等待蓝牙应答超时'))
      }, timeout || 1500)
      state.pending = { resolve, reject, timer }
      const onFail = (err) => {
        clearTimeout(timer)
        state.pending = null
        // 部分安卓/鸿蒙机型不支持 write 类型，退回无响应写
        if (err && err.errCode === 10008) {
          wx.writeBLECharacteristicValue({
            deviceId: state.deviceId,
            serviceId: state.serviceId,
            characteristicId: state.writeId,
            value: hexToBuffer(hex),
            writeType: 'writeNoResponse',
            complete: () => {},
          })
          return
        }
        reject(err || new Error('写入蓝牙指令失败'))
      }
      writeValue({
        deviceId: state.deviceId,
        serviceId: state.serviceId,
        characteristicId: state.writeId,
        value: hexToBuffer(hex),
        writeType: 'write',
        fail: onFail,
      })
    })
  const run = state.queue.then(task, task)
  // 队列中间失败不影响后续帧
  state.queue = run.catch(() => {})
  return run
}

/**
 * 解析应答：A5 5A (CMD|0x80) LEN 结果码 DATA... CRC
 * 返回 { cmd, ok, data: number[] }
 */
function parseResponse(bytes) {
  if (!bytes || bytes.length < 5 || bytes[0] !== 0xA5 || bytes[1] !== 0x5A) {
    return { ok: false, data: [], cmd: -1, raw: bytes }
  }
  const cmd = bytes[2]
  const len = bytes[3]
  const payload = bytes.slice(4, 4 + len)
  const ok = payload.length > 0 && payload[0] === 0x00
  return { cmd, ok, data: payload.slice(1), raw: bytes }
}

async function requestFrame(action, extra) {
  if (!requestFrameFn) {
    throw new Error('未配置指令来源')
  }
  const resp = await requestFrameFn(action, extra || {})
  const frames = (resp && resp.frames) || []
  if (!frames.length) {
    throw new Error('服务端未返回指令')
  }
  return frames
}

// 由调用方注入：向服务端请求指令帧
// (action, extra) => Promise< { frames: ['A5 5A ...'] } >
let requestFrameFn = null

function setFrameProvider(fn) {
  requestFrameFn = fn
}

async function writeAll(frames) {
  let last = null
  for (let i = 0; i < frames.length; i++) {
    const bytes = await writeAndWait(frames[i])
    last = parseResponse(bytes)
  }
  return last
}

// 断线自愈：重新连接并认证
async function recover() {
  const bleName = state.bleName
  if (!bleName) {
    return false
  }
  await disconnect()
  await connect(bleName)
  await authenticate(true)
  return true
}

/**
 * 执行一条服务端指令（写入所有帧，返回最后一条指令的应答）
 * noRecover=true 时不触发断线自愈（避免认证流程内递归重连）
 */
async function exec(action, extra, noRecover) {
  const frames = await requestFrame(action, extra)
  try {
    return await writeAll(frames)
  } catch (err) {
    //应答超时多为设备刚建链时首帧丢包，同一条连接内重发一次即可，不必重连
    if (!noRecover && isTimeoutError(err)) {
      return await writeAll(frames)
    }
    if (!noRecover && isLinkError(err)) {
      const ok = await recover().catch(() => false)
      if (ok) {
        return await writeAll(frames)
      }
    }
    throw err
  }
}

/**
 * 认证：0x08 取随机数(+音频状态与归属标签) -> 服务端生成 0x09 帧 -> 写入
 * noTag=true 时不写订单归属标签（用于重置音箱，避免把本单标签写到别人的音频链路上）
 * expectTag=本订单标签时，先用 0x08 应答里的「A2DP 状态 + 设备当前归属标签」
 * 判断音频是否属于本机；设备的 A2DP 状态是全局的，不能直接当成"本机已连接"
 */
async function authenticate(noRecover, noTag, expectTag) {
  const initResp = await exec('authInit', null, noRecover)
  if (!initResp || initResp.data.length < 6) {
    throw new Error('获取认证随机数失败')
  }
  const random = String.fromCharCode.apply(null, initResp.data.slice(0, 6))
  if (!/^\d{6}$/.test(random)) {
    throw new Error('认证随机数异常')
  }
  if (expectTag && initResp.data.length >= 13) {
    //扩展字段: data[6]=状态(bit0 A2DP已连, bit1 音频锁定), data[7..12]=设备当前归属标签
    //注意: 这里不校验 A2DP 状态(bit0)。iOS 上对音箱建立 BLE 连接时系统会把 A2DP
    //短暂拆开, 此刻读到的"未连接"是假象; "未连接"由广播扫描 + 认证后的 status 查询兜底判断
    let devTag = ''
    let allZero = true
    for (let k = 0; k < 6; k++) {
      const c = initResp.data[7 + k] || 0
      if (c !== 0) {
        allZero = false
      }
      devTag += String.fromCharCode(c)
    }
    if (allZero) {
      devTag = ''
    }
    //标签非空且不是本单 => 音频正被其他订单手机占用
    if (devTag && devTag !== expectTag) {
      throw new Error('音箱音频正被其他手机占用，请稍后重试')
    }
  }
  const authResp = await exec('auth', noTag ? { random: random, noTag: 1 } : { random: random }, noRecover)
  if (!authResp || !authResp.ok) {
    throw new Error('蓝牙音箱认证失败')
  }
  state.authenticated = true
  emit()
  return random
}

async function disconnect() {
  const deviceId = state.deviceId
  const changed = state.ready || state.authenticated
  state.deviceId = ''
  state.serviceId = ''
  state.writeId = ''
  state.notifyId = ''
  state.bleName = ''
  state.ready = false
  state.authenticated = false
  if (state.pending) {
    clearTimeout(state.pending.timer)
    state.pending = null
  }
  if (deviceId) {
    await closeConnection({ deviceId }).catch(() => {})
  }
  if (changed) {
    emit()
  }
}

/**
 * 一次性执行：连接 -> 认证 -> 执行 -> 无论成败立即断开 BLE
 * 音箱同一时间只允许一条 BLE 连接，长期占用会导致别人无法认证或设置，
 * 因此任何指令都必须用完即断，不能挂着连接保活。
 * opts.noTag=true 时认证不写订单归属标签（用于清场重置）
 * opts.expectTag=本订单标签时，认证前会校验音频是否属于本机
 */
async function runOnce(bleName, fn, opts) {
  const options = opts || {}
  await connect(bleName)
  try {
    if (!state.authenticated) {
      await authenticate(false, options.noTag, options.expectTag)
    }
    return await fn()
  } finally {
    await disconnect().catch(() => {})
  }
}

/**
 * 直接写入一组服务端已下发的帧（不再请求服务端）
 */
async function writeFrames(frames) {
  return writeAll(frames || [])
}

module.exports = {
  setFrameProvider,
  connect,
  authenticate,
  exec,
  runOnce,
  writeFrames,
  disconnect,
  scanAdv,
  parseAdv,
  onStateChange,
  isAuthenticated,
  hexToBuffer,
  parseResponse,
}
