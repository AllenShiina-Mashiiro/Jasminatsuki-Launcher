<script setup>
import { ref } from 'vue'
import Icon from './Icon.vue'
import { DIRS } from '../services/paths'
import { bridge } from '../services/bridge'
import { detectExe } from '../services/games'
import { actions, activeGame } from '../store'
import { importMedia } from '../services/assets'

const step = ref(1)
const scanned = ref([])
const dir = ref('')
const exes = ref([])
const exec = ref('')
const updataVersions = ref([])   // 检测到的 updata 子目录
const pickedLabel = ref('')      // 当前选中的版本
const rootDir = ref('')          // 游戏根目录（updata 的父级）
const name = ref('')
const mode = ref('offline')
const organize = ref(false)
const busy = ref(false)
const scanning = ref(false)
const manual = ref('')

const title = ref('')
const subtitle = ref('')
const desc = ref('')
const tone = ref('violet')
const coverImg = ref('')
const bgImg = ref('')
const bgVideoSrc = ref('')
const bgMediaKind = ref('video')
const iconUrl = ref('')
const tones = ['violet', 'teal', 'rose', 'deep']

function pickImage(target, maxW) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.onchange = () => {
    const f = input.files?.[0]
    if (!f) return
    const r = new FileReader()
    r.onload = () => {
      const img = new Image()
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width)
        const cv = document.createElement('canvas')
        cv.width = Math.round(img.width * scale)
        cv.height = Math.round(img.height * scale)
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
        const url = cv.toDataURL('image/jpeg', 0.8)
        if (target === 'cover') coverImg.value = url
        else {
          bgImg.value = url
          bgVideoSrc.value = ''
          bgMediaKind.value = 'image'
        }
      }
      img.src = String(r.result)
    }
    r.readAsDataURL(f)
  }
  input.click()
}

async function pickVideo() {
  const src = await bridge.pickFile('选择背景视频 / GIF', ['mp4', 'webm', 'gif', 'mov'])
  if (!src) return actions.toast('当前环境无法打开文件选择器')
  bgVideoSrc.value = src
  bgMediaKind.value = String(src).toLowerCase().endsWith('.gif') ? 'gif' : 'video'
  bgImg.value = ''
  actions.toast('已选择动态背景')
}

async function grabIcon() {
  const exePath = `${dir.value}\\${exec.value}`
  const url = await bridge.extractIcon(exePath)
  if (url) {
    iconUrl.value = url
    actions.toast('已提取图标')
  } else actions.toast('无法提取，可稍后手动设置')
}

async function scanGamesDir() {
  if (scanning.value) return
  scanning.value = true
  try {
    const list = await bridge.listDirs(DIRS.games)
    scanned.value = list || []
    if (!scanned.value.length) actions.toast(`没有扫到子目录，请把游戏放到 ${DIRS.games} 或手动填路径`)
  } finally {
    scanning.value = false
  }
}

async function pickDir() {
  const p = await bridge.pickFolder('选择游戏目录')
  if (!p) return actions.toast('当前环境无法打开文件夹选择器')
  await openDir(p)
}

function sortLabels(list) {
  return [...list].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}

async function scanExes(targetPath) {
  exes.value = (await bridge.listExes(targetPath)) || []
  exec.value = detectExe(exes.value, name.value) || exes.value[0] || ''
}

async function openDir(p) {
  if (!p) return actions.toast('请填写有效的路径')

  // 如果用户直接选了 updata\1.2.0 这种子目录，回退到游戏根目录
  let root = String(p).replace(/[\\/]+$/, '')
  const m = root.match(/^(.*)[\\/]updata[\\/][^\\/]+$/i)
  if (m) root = m[1]

  let baseName = root.split(/[\\/]/).filter(Boolean).pop() || '未命名'
  const children = await bridge.listDirs(root)
  const rootFiles = await bridge.listFiles(root, 50000)
  const hasRootFiles = (rootFiles || []).some((f) => !/[\\/]/.test(f.path))
  if (!hasRootFiles && children?.length === 1 && children[0].name.toLowerCase() === baseName.toLowerCase()) {
    root = children[0].path
    baseName = root.split(/[\\/]/).filter(Boolean).pop() || baseName
  }

  rootDir.value = root
  dir.value = root
  name.value = baseName
  title.value = name.value

  // 检测已有 updata 结构
  const subs = (await bridge.listDirs(root + '\\updata')) || []
  if (subs.length) {
    const list = sortLabels(subs.map((d) => d.name))
    updataVersions.value = list.map((n) => ({
      label: n,
      path: `${root}\\updata\\${n}`
    }))
    pickedLabel.value = list[list.length - 1]
    await scanExes(`${root}\\updata\\${pickedLabel.value}`)
  } else {
    updataVersions.value = []
    pickedLabel.value = ''
    await scanExes(root)
  }

  step.value = 2
}

async function pickVersion(label) {
  pickedLabel.value = label
  const hit = updataVersions.value.find((v) => v.label === label)
  if (hit) await scanExes(hit.path)
}

async function reselect() {
  const p = await bridge.pickFolder('重新选择启动程序所在目录')
  if (p) await openDir(p)
}

async function submit() {
  if (!dir.value) return actions.toast('请先选择游戏目录')
  if (!exec.value.trim()) return actions.toast('请指定启动程序 exe')
  busy.value = true
  try {
    const gameId = await actions.addGame({
      name: name.value.trim() || '未命名',
      path: dir.value,
      exec: exec.value.trim(),
      mode: mode.value,
      organize: mode.value === 'offline' && organize.value,
      existingVersions: updataVersions.value,
      activeLabel: pickedLabel.value
    })
    let background = bgImg.value
    let backgroundKind = 'image'
    if (bgVideoSrc.value && activeGame.value?.id === gameId) {
      const savedVideo = await importMedia(activeGame.value, 'background', bgVideoSrc.value)
      if (savedVideo) {
        background = savedVideo
        backgroundKind = bgMediaKind.value
      } else {
        actions.toast('动态背景复制失败，已保留图片背景')
      }
    }
    actions.updateGame({
      icon: iconUrl.value,
      presentation: {
        title: title.value || name.value,
        subtitle: subtitle.value,
        description: desc.value,
        cover: coverImg.value,
        background,
        backgroundKind,
        coverTone: tone.value
      }
    })
  } finally {
    busy.value = false
  }
  actions.closeModal()
}
</script>

<template>
  <div class="mask" @click.self="actions.closeModal()">
    <div class="sheet" style="width: 820px; height: 620px">
      <div class="sheet-main">
        <button class="sheet-x" @click="actions.closeModal()"><Icon name="close" /></button>
        <div class="sheet-body" style="padding-top: 26px">
          <div class="sect-h big" style="margin-bottom: 4px">添加游戏</div>
          <div class="steps">
            <span :class="{ on: step >= 1 }">1 选择来源</span><i />
            <span :class="{ on: step >= 2 }">2 指定启动程序</span><i />
            <span :class="{ on: step >= 3 }">3 展示信息</span>
          </div>

          <template v-if="step === 1">
            <div class="pick2">
              <button class="pick" @click="scanGamesDir">
                <Icon name="grid" /><b>扫描 games 目录</b>
                <small>{{ DIRS.games }}</small>
                <span class="go">{{ scanning ? '扫描中…' : '扫描' }}</span>
              </button>
              <button class="pick" @click="pickDir">
                <Icon name="folder" /><b>手动选择文件夹</b>
                <small>从磁盘任意位置添加</small>
              </button>
            </div>

            <div class="sect" style="margin-top: 18px">
              <div class="sect-h">或直接填写路径</div>
              <div style="display: flex; gap: 8px">
                <input v-model="manual" class="input" style="flex: 1" placeholder="C:\Games\某游戏" />
                <button class="btn" @click="openDir(manual)">使用此路径</button>
              </div>
            </div>

            <div v-if="scanned.length" class="sect" style="margin-top: 14px">
              <div class="sect-h">扫描到 {{ scanned.length }} 个目录</div>
              <div class="rowline" v-for="d in scanned" :key="d.name">
                <div class="lb">{{ d.name }}</div>
                <button class="btn ghost sm" @click="openDir(d.path)">选择</button>
              </div>
            </div>
          </template>

          <template v-else-if="step === 2">
            <div class="sect">
              <div class="sect-h">游戏目录</div>
              <div class="pathbox">
                <span class="p">{{ dir }}</span>
                <button class="btn ghost sm" @click="reselect">重新选择</button>
              </div>
            </div>

            <div class="sect" v-if="updataVersions.length">
              <div class="sect-h">检测到 updata 结构 · {{ updataVersions.length }} 个版本</div>
              <div class="exelist" style="max-height: 150px">
                <button
                  v-for="v in updataVersions"
                  :key="v.label"
                  class="exeitem"
                  :class="{ on: pickedLabel === v.label }"
                  @click="pickVersion(v.label)"
                >
                  <Icon name="archive" />
                  <span>{{ v.label }}</span>
                </button>
              </div>
              <p style="font-size: 11.5px; color: var(--dim-2); margin-top: 8px; line-height: 1.8">
                这些目录会一次性导入为独立版本，当前选中「{{ pickedLabel }}」。<br />
                启动程序从该版本目录里检测，切版本时不会互相影响。
              </p>
            </div>

            <div class="sect">
              <div class="sect-h">选择正确的启动程序</div>
              <div v-if="exes.length" class="exelist">
                <button v-for="e in exes" :key="e" class="exeitem" :class="{ on: exec === e }" @click="exec = e">
                  <Icon name="play" /><span>{{ e }}</span>
                </button>
              </div>
              <input v-else v-model="exec" class="input" style="width: 100%" placeholder="例如 game.exe" />
            </div>

            <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px">
              <button class="btn ghost" @click="step = 1">上一步</button>
              <button class="btn primary" @click="step = 3">下一步</button>
            </div>
          </template>

          <template v-else>
            <div class="sect">
              <div class="rowline"><div class="lb">游戏名称</div><input v-model="name" class="input" style="width: 300px" /></div>
              <div class="rowline"><div class="lb">主视觉标题<small>右上角的大字</small></div><input v-model="title" class="input" style="width: 300px" /></div>
              <div class="rowline"><div class="lb">副标题 / 标签</div><input v-model="subtitle" class="input" style="width: 300px" placeholder="离线游戏 / 视觉小说" /></div>
            </div>

            <div class="sect">
              <div class="sect-h">封面（左侧卡片）与背景（整窗）</div>
              <div class="duo">
                <div class="duoitem">
                  <div class="duolabel">封面</div>
                  <div class="duobox" :style="coverImg ? { backgroundImage: `url(${coverImg})` } : {}">
                    <span v-if="!coverImg">未选择</span>
                  </div>
                  <div class="duoact">
                    <button class="btn ghost sm" @click="pickImage('cover', 900)">上传</button>
                    <button v-if="coverImg" class="btn ghost sm" @click="coverImg = ''">清除</button>
                  </div>
                </div>
                <div class="duoitem">
                  <div class="duolabel">背景</div>
                  <div class="duobox wide" :style="bgImg ? { backgroundImage: `url(${bgImg})` } : {}">
                    <span v-if="!bgImg">{{ bgVideoSrc ? '已选择动态背景' : '未选择' }}</span>
                  </div>
                  <div class="duoact">
                    <button class="btn ghost sm" @click="pickImage('bg', 1280)">上传图片</button>
                    <button class="btn ghost sm" @click="pickVideo">选择视频 / GIF</button>
                    <button v-if="bgImg || bgVideoSrc" class="btn ghost sm" @click="bgImg = ''; bgVideoSrc = ''; bgMediaKind = 'image'">清除</button>
                  </div>
                </div>
              </div>

              <div class="rowline" style="margin-top: 10px">
                <div class="lb">没有图片时用<small>内置配色</small></div>
                <div style="display: flex; gap: 8px">
                  <button v-for="t in tones" :key="t" class="palbtn" :class="[t, { on: tone === t }]" @click="tone = t" />
                </div>
              </div>
            </div>

            <div class="sect">
              <div class="sect-h">图标与简介</div>
              <div class="rowline">
                <div class="lb">游戏图标</div>
                <div style="display: flex; gap: 8px; align-items: center">
                  <span class="duoicon" :class="iconUrl ? '' : 'av-2'"
                        :style="iconUrl ? { backgroundImage: `url(${iconUrl})` } : {}" />
                  <button class="btn ghost sm" @click="grabIcon">从 exe 提取</button>
                </div>
              </div>
              <textarea v-model="desc" class="input"
                        style="width: 100%; height: 64px; margin-top: 8px; padding: 10px 12px; resize: none; line-height: 1.8"
                        placeholder="简介，显示在左侧「简介」页"></textarea>
            </div>

            <div class="sect">
              <div class="sect-h">版本处理</div>
              <div style="display: flex; gap: 22px; margin-bottom: 8px">
                <label class="radio" :class="{ on: mode === 'offline' }" @click="mode = 'offline'"><i class="rd" />离线（本地管理版本）</label>
                <label class="radio" :class="{ on: mode === 'online' }" @click="mode = 'online'"><i class="rd" />在线（只启动）</label>
              </div>
              <label v-if="mode === 'offline'" class="cbx" :class="{ on: organize }" @click.prevent="organize = !organize">
                <i class="box" /><span>导入后移动到启动器版本目录（默认关闭）</span>
              </label>
              <p style="font-size: 11px; color: var(--dim-2); margin-top: 6px; letter-spacing: 0">
                开启后会把当前文件搬进 <code>updata\1.0.0\</code>。不勾就直接用原目录。
              </p>
            </div>

            <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px">
              <button class="btn ghost" @click="step = 2">上一步</button>
              <button class="btn primary" :disabled="busy" @click="submit">{{ busy ? '添加中…' : '确认添加' }}</button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>