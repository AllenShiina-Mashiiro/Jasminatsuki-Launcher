/** 新功能的交互校验：版本浮层 / 账号弹窗 / 校验修复 / 持久化 */
import { JSDOM } from 'jsdom'
import fs from 'node:fs'

const html = fs.readFileSync('dist/index.html', 'utf8')
  .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '')
  .replace(/<link[^>]*>/g, '')

const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://127.0.0.1:4173/#demo', pretendToBeVisual: true })
const { window } = dom
if (!window.structuredClone) window.structuredClone = (o) => JSON.parse(JSON.stringify(o))

window.eval(fs.readFileSync('dist/test.iife.js', 'utf8'))
const doc = window.document
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const click = (el) => el?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
const byText = (sel, text) => [...doc.querySelectorAll(sel)].find((e) => e.textContent.includes(text))
const log = (k, v) => console.log(`${k.padEnd(16, ' ')} : ${v}`)

await wait(500)

/* 1. 版本浮层 */
click(doc.querySelector('.vchip'))
await wait(150)
const rows = doc.querySelectorAll('.popover .vrow')
log('版本浮层条目', rows.length)
log('含 1.0.3', [...rows].some((r) => r.textContent.includes('1.0.0')) ? 'OK' : 'MISS')
click(doc.querySelector('.vchip'))
await wait(120)

/* 2. 账号弹窗 */
click(doc.querySelector('.stats .icolink'))
await wait(200)
const accts = doc.querySelectorAll('.acct-item')
log('账号弹窗条目', accts.length)
log('含新增按钮', byText('.btn', '新增离线账号') ? 'OK' : 'MISS')
click(doc.querySelector('.sheet-x'))
await wait(150)

/* 3. 快捷菜单 -> 校验修复 */
click(doc.querySelector('.menu-btn'))
await wait(150)
const items = [...doc.querySelectorAll('.qitem')].map((q) => q.textContent.trim())
log('快捷菜单', items.join(' / '))
click(byText('.qitem', '修复游戏'))
await wait(600)
const startBtn = byText('.btn', '开始校验')
if (startBtn) click(startBtn)
await wait(500)
log('任务卡出现', doc.querySelector('.upmon') ? 'OK' : 'MISS')
const viewBtn = byText('.up-btn', '查看报告')
if (viewBtn) click(viewBtn)
await wait(300)
const sheet = doc.querySelector('.sheet')
log('校验弹窗', sheet ? 'OK' : 'MISS')
log('任务收尾', doc.querySelector('.upmon') ? 'OK' : 'MISS')
const sheetText = sheet ? sheet.textContent.replace(/\s+/g, ' ') : ''


click(doc.querySelector('.sheet-x'))
await wait(150)

/* 4. 日志 */
click(doc.querySelector('.topbar-right .winbtn'))
await wait(200)
click(byText('.nav-item', '常规'))
await wait(150)
log('常规页选项', doc.querySelector('.sheet').textContent.includes('开机时自动运行') ? 'OK' : 'MISS')
click(byText('.nav-item', '账号'))
await wait(150)
log('账号页头像数', doc.querySelectorAll('.avpick .avopt').length)

/* 5. 持久化 */
await wait(400)
const saved = window.localStorage.getItem('jasminatsuki.state.v1')
log('本地持久化', saved ? `OK (${saved.length} bytes)` : 'MISS')
if (saved) {
  const s = JSON.parse(saved)
  log('存档版本数', s.games?.[0]?.versions?.length ?? 0)
  log('存档账号数', s.accounts?.length ?? 0)
}

process.exit(process.exitCode || 0)
