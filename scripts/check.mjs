/** 用 jsdom 真跑一遍打包产物，验证 Vue 是否成功挂载并渲染 */
import { JSDOM } from 'jsdom'
import fs from 'node:fs'

const html = fs.readFileSync('dist/index.html', 'utf8')
  .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, '')
  .replace(/<link[^>]*>/g, '')

const dom = new JSDOM(html, {
  runScripts: 'outside-only',
  url: 'http://127.0.0.1:4173/#demo',
  pretendToBeVisual: true
})
const { window } = dom

/* jsdom 缺少的少量 API */
if (!window.structuredClone) {
  window.structuredClone = (o) => JSON.parse(JSON.stringify(o))
}
window.addEventListener('error', (e) => console.error('[window error]', e.message))

const code = fs.readFileSync('dist/test.iife.js', 'utf8')

const errors = []
try {
  window.eval(code)
} catch (err) {
  errors.push('eval 失败: ' + err.message)
}

await new Promise((r) => setTimeout(r, 600))

const root = window.document.querySelector('#app')
const text = root ? root.textContent : ''

const tokens = [
  '茉莉花', '进入游戏', '内存优化', '日语转区', '简介', '历程',
  'AllenShiina', '版本隔离', '累计游玩', '已是最新', 'DX12', '上次启动'
]

console.log('--- 渲染校验 ---')
console.log('挂载节点数 :', root ? root.querySelectorAll('*').length : 0)
console.log('文本长度   :', text.length)
for (const t of tokens) {
  console.log(`${t.padEnd(10, ' ')} : ${text.includes(t) ? 'OK' : 'MISS'}`)
}
console.log('--- 结构校验 ---')
for (const sel of ['.win', '.topbar', '.side', '.banner', '.stats', '.dock', '.play', '.vchip']) {
  console.log(`${sel.padEnd(10, ' ')} : ${window.document.querySelector(sel) ? 'OK' : 'MISS'}`)
}
if (errors.length) {
  console.log('--- 错误 ---')
  errors.forEach((e) => console.log(e))
  process.exitCode = 1
}

/* 交互：打开设置弹窗 */
const btn = window.document.querySelector('.topbar-right .winbtn')
if (btn) {
  btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  await new Promise((r) => setTimeout(r, 250))
  const sheet = window.document.querySelector('.sheet')
  console.log('--- 交互校验 ---')
  console.log('设置弹窗     :', sheet ? 'OK' : 'MISS')
  if (sheet) {
    console.log('弹窗文本     :', sheet.textContent.replace(/\s+/g, ' ').slice(0, 80))
  }
  const navs = sheet ? sheet.querySelectorAll('.nav-item').length : 0
  console.log('左侧导航项   :', navs)
  const x = sheet ? sheet.querySelector('.sheet-x') : null
  if (x) {
    x.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
    await new Promise((r) => setTimeout(r, 200))
    console.log('关闭后残留   :', window.document.querySelector('.sheet') ? 'MISS' : 'OK')
  }
} else {
  console.log('设置按钮     : MISS')
}

process.exit(process.exitCode || 0)
