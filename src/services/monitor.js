import { reactive } from 'vue'
import { bridge } from './bridge'

/**
 * 系统监视：CPU / 内存 / 显卡 / 磁盘
 * 浏览器里拿不到真实数据，用平滑的伪随机值占位并标记 mock。
 */
export const monitor = reactive({
  on: false,
  mock: true,
  cpu: 0,
  memUsed: 0,
  memTotal: 0,
  gpu: null, // { name, util, temp, memUsed, memTotal }
  disks: [], // [{ name, used, total }]
  net: { up: 0, down: 0 },
  history: [] // 最近 60 个 cpu 采样，画曲线
})

let timer = null
let seed = 0.5

function tickMock() {
  seed = Math.min(0.95, Math.max(0.05, seed + (Math.random() - 0.5) * 0.12))
  monitor.cpu = Math.round(seed * 100)
  monitor.memTotal = 32 * 1024
  monitor.memUsed = Math.round(16 * 1024 + seed * 6 * 1024)
  monitor.gpu = {
    name: 'Mock GPU',
    util: Math.round(Math.min(99, seed * 120)),
    temp: 48 + Math.round(seed * 20),
    memUsed: Math.round(4 * 1024 + seed * 3 * 1024),
    memTotal: 12 * 1024
  }
  monitor.disks = [
    { name: 'C:', used: 780, total: 1024 },
    { name: 'D:', used: 1420, total: 2048 }
  ]
  monitor.net = { up: Math.round(seed * 40), down: Math.round(seed * 320) }
}

async function tickReal() {
  const s = await bridge.systemStats()
  if (!s) {
    monitor.mock = true
    tickMock()
    return
  }
  monitor.mock = false
  monitor.cpu = Math.round(s.cpu ?? 0)
  monitor.memUsed = Math.round(s.memUsedMB ?? 0)
  monitor.memTotal = Math.round(s.memTotalMB ?? 0)
  monitor.gpu = s.gpu ?? null
  monitor.disks = s.disks ?? []
  monitor.net = s.net ?? { up: 0, down: 0 }
}

export async function startMonitor(intervalMs = 1500) {
  if (monitor.on) return
  monitor.on = true
  const run = async () => {
    try {
      await tickReal()
    } catch {
      tickMock()
    }
    monitor.history.push(monitor.cpu)
    if (monitor.history.length > 60) monitor.history.shift()
  }
  await run()
  timer = setInterval(run, intervalMs)
}

export function stopMonitor() {
  monitor.on = false
  if (timer) clearInterval(timer)
  timer = null
}

/** 折线路径，viewBox 100×30 */
export function sparkPath(values, w = 100, h = 30) {
  if (!values.length) return ''
  const step = w / Math.max(1, values.length - 1)
  const pts = values.map((v, i) => [i * step, h - (Math.min(100, Math.max(0, v)) / 100) * h])
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
}
