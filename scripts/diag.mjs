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
const byText = (sel, t) => [...doc.querySelectorAll(sel)].find((e) => e.textContent.includes(t))
const log = (k, v) => console.log(`${k.padEnd(18, ' ')} : ${v}`)

await wait(500)

click(doc.querySelector('.menu-btn'))
await wait(150)
click(byText('.qitem', '游戏设置'))
await wait(300)
const sheet1 = doc.querySelector('.sheet')
log('游戏设置弹窗', sheet1 ? 'OK' : 'MISS')

const editBtn = byText('.btn', '编辑资料')
log('编辑资料按钮', editBtn ? 'OK' : 'MISS')
if (editBtn) {
  click(editBtn)
  await wait(350)
  const sheet2 = doc.querySelector('.sheet')
  log('编辑弹窗', sheet2 ? 'OK' : 'MISS')
  if (sheet2) {
    const inputs = sheet2.querySelectorAll('input')
    const ta = sheet2.querySelectorAll('textarea')
    log('输入框数', inputs.length)
    log('简介 textarea', ta.length)
    const txt = sheet2.textContent
    log('有 游戏名称', txt.includes('游戏名称') ? 'OK' : 'MISS')
    log('有 简介', txt.includes('简介') ? 'OK' : 'MISS')
    log('有 版本标题', txt.includes('版本标题') ? 'OK' : 'MISS')
    log('有 内置配色', txt.includes('内置配色') ? 'OK' : 'MISS')
    log('有 上传图片', txt.includes('上传图片') ? 'OK' : 'MISS')
    log('有 启动模式', txt.includes('启动模式') ? 'OK' : 'MISS')
  }
}
process.exit(0)