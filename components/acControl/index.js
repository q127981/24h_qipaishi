// 空调遥控弹窗组件：纯 UI + 交互
// 操作通过 action 事件上报 { cmd }，由页面决定调用哪个接口发送
// cmd 码：0开机 1关机 20制冷 21制热 24自动 63上扫开 64左扫开 65上扫停 66左扫停 67升温 68降温 69增风 70减风
Component({
  properties: {
    // 弹窗显隐
    show: {
      type: Boolean,
      value: false,
    },
  },
  data: {
    temperature: 26, // 温度本地显示值
    mode: "", // cool/heat/auto 高亮
    verticalSwing: false,
    horizontalSwing: false,
    fanSpeed: 0, // 1-5
  },
  methods: {
    onClose() {
      this.triggerEvent("close");
    },
    stopPropagation() {},
    onTemperature(e) {
      //升温67 降温68
      const delta = parseInt(e.currentTarget.dataset.delta);
      const temp = Math.max(16, Math.min(30, this.data.temperature + delta));
      this.setData({ temperature: temp });
      this.triggerEvent("action", { cmd: delta == 1 ? 67 : 68 });
    },
    onMode(e) {
      //设置模式 制冷20 制热21 自动24
      const newMode = e.currentTarget.dataset.mode;
      this.setData({ mode: newMode });
      setTimeout(() => {
        this.setData({ mode: "" });
      }, 300);
      if (newMode == "cool") {
        this.triggerEvent("action", { cmd: 20 });
      } else if (newMode == "heat") {
        this.triggerEvent("action", { cmd: 21 });
      } else if (newMode == "auto") {
        this.triggerEvent("action", { cmd: 24 });
      }
    },
    onVerticalSwing() {
      //上下扫风 开始63 停止65
      const next = !this.data.verticalSwing;
      this.setData({ verticalSwing: next });
      this.triggerEvent("action", { cmd: next ? 63 : 65 });
    },
    onHorizontalSwing() {
      //左右扫风 开始64 停止66
      const next = !this.data.horizontalSwing;
      this.setData({ horizontalSwing: next });
      this.triggerEvent("action", { cmd: next ? 64 : 66 });
    },
    onFanSpeed(e) {
      //增大风速69 减小风速70
      const delta = parseInt(e.currentTarget.dataset.delta);
      let newSpeed = this.data.fanSpeed + delta;
      newSpeed = Math.max(1, Math.min(5, newSpeed));
      this.setData({ fanSpeed: newSpeed });
      this.triggerEvent("action", { cmd: delta == 1 ? 69 : 70 });
    },
    onPowerOn() {
      // 开机 0 温度默认26度
      this.setData({ temperature: 26 });
      this.triggerEvent("action", { cmd: 0 });
    },
    onPowerOff() {
      // 关机 1
      this.triggerEvent("action", { cmd: 1 });
    },
  },
});
