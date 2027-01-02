import { reactive } from 'vue'
import { bridge } from './bridge'

/**
 * 系统监视：真实系统数据优先；仅在浏览器预览或原生采样不可用时显示演示数据。
 * 使用单次调度，避免上一次采样尚未结束时又启动下一次请求。
 */
export const monitor = reactive({
  on: false,
  mock: true,
  cpu: 0,
  memUsed: 0,
  memTotal: 0,
  gpu: null,
  disks: [],
  net: { up: 0, down: 0 }, // KB/s
  history: []
})

let timer = null
let intervalMs = 1500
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
  const stats = await bridge.systemStats()
  if (!stats) {
    monitor.mock = true
    tickMock()
    return
  }
  monitor.mock = false
  monitor.cpu = Math.round(stats.cpu ?? 0)
  monitor.memUsed = Math.round(stats.memUsedMB ?? 0)
  monitor.memTotal = Math.round(stats.memTotalMB ?? 0)
  monitor.gpu = stats.gpu ?? null
  monitor.disks = stats.disks ?? []
  monitor.net = stats.net ?? { up: 0, down: 0 }
}

async function poll() {
  if (!monitor.on) return
  try {
    await tickReal()
  } catch {
    monitor.mock = true
    tickMock()
  }
  monitor.history.push(monitor.cpu)
  if (monitor.history.length > 60) monitor.history.shift()
  if (monitor.on) timer = setTimeout(poll, intervalMs)
}

export async function startMonitor(nextIntervalMs = 1500) {
  if (monitor.on) return
  intervalMs = Math.max(750, Number(nextIntervalMs) || 1500)
  monitor.on = true
  await poll()
}

export function stopMonitor() {
  monitor.on = false
  if (timer) clearTimeout(timer)
  timer = null
}

/** 折线路径，viewBox 100×30 */
export function sparkPath(values, w = 100, h = 30) {
  if (!values.length) return ''
  const step = w / Math.max(1, values.length - 1)
  const pts = values.map((v, i) => [i * step, h - (Math.min(100, Math.max(0, v)) / 100) * h])
  return pts.map((p, i) => \`\${i ? 'L' : 'M'}\${p[0].toFixed(1)} \${p[1].toFixed(1)}\`).join(' ')
}
