import { reactive } from 'vue'
import { bridge } from './bridge'

/** 运行日志：内存环形缓冲，掉电不保留，够定位问题即可 */
const MAX = 400

export const logs = reactive([])
let seq = 0

const pad = (n) => String(n).padStart(2, '0')

function stamp(d = new Date()) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function log(level, msg) {
  logs.push({ id: ++seq, t: stamp(), level, msg: String(msg) })
  if (logs.length > MAX) logs.splice(0, logs.length - MAX)
  const line = `[${new Date().toISOString()}] [${level}] ${String(msg).replace(/[\\r\\n]+/g, ' ')}`
  bridge.appendLog(line).catch((err) => console.warn('[logger] 日志落盘失败：', err))
  if (level === 'ERROR') console.error(`[${level}] ${msg}`)
  else console.info(`[${level}] ${msg}`)
}

export const logger = {
  info: (m) => log('INFO', m),
  warn: (m) => log('WARN', m),
  error: (m) => log('ERROR', m),
  ok: (m) => log('OK', m),
  clear: () => logs.splice(0),
  text: (withDate = false) =>
    logs
      .map((l) => `[${withDate ? new Date().toISOString().slice(0, 10) + ' ' : ''}${l.t}] [${l.level.padEnd(5, ' ')}] ${l.msg}`)
      .join('\n')
}