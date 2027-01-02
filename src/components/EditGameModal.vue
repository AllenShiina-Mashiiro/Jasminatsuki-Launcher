<script setup>
import { ref, computed } from 'vue'
import Modal from './Modal.vue'
import Icon from './Icon.vue'
import { ui, actions, activeGame, activeVersion } from '../store'
import { EMPTY_PRESENTATION } from '../services/games'
import { importMedia } from '../services/assets'
import { bridge } from '../services/bridge'

const g = activeGame
const v = activeVersion
const scope = ref(ui.editScope || 'game')
const tones = ['violet', 'teal', 'rose', 'deep']

const source = computed(() =>
  scope.value === 'version' ? v.value?.presentation : g.value?.presentation
)

const name = ref(g.value?.name || '')
const exec = ref(g.value?.exec || '')
const compat = ref(!!g.value?.compat)
const icon = ref(g.value?.icon || '')

const title = ref(source.value?.title || '')
const subtitle = ref(source.value?.subtitle || '')
const desc = ref(source.value?.description || '')
const tone = ref(source.value?.coverTone || 'violet')
const coverImg = ref(source.value?.cover || '')
const bgImg = ref(source.value?.background && !['video', 'gif'].includes(source.value?.backgroundKind) ? source.value.background : '')
const bgVideo = ref(['video', 'gif'].includes(source.value?.backgroundKind) ? source.value.background : '')
const bgMediaKind = ref(source.value?.backgroundKind === 'gif' ? 'gif' : 'video')

function reload() {
  const s = source.value || EMPTY_PRESENTATION
  title.value = s.title || ''
  subtitle.value = s.subtitle || ''
  desc.value = s.description || ''
  tone.value = s.coverTone || 'violet'
  coverImg.value = s.cover || ''
  bgVideo.value = ['video', 'gif'].includes(s.backgroundKind) ? s.background || '' : ''
  bgMediaKind.value = s.backgroundKind === 'gif' ? 'gif' : 'video'
  bgImg.value = ['video', 'gif'].includes(s.backgroundKind) ? '' : s.background || ''
}

function setScope(s) {
  scope.value = s
  reload()
}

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
          bgVideo.value = ''
          bgMediaKind.value = 'image'
        }
      }
      img.src = String(r.result)
    }
    r.readAsDataURL(f)
  }
  input.click()
}

async function grabIcon() {
  const url = await bridge.extractIcon(`${g.value.path}\\${exec.value || g.value.exec}`)
  if (url) {
    icon.value = url
    actions.toast('已提取图标')
  } else actions.toast('无法提取图标')
}

function resetPresentation() {
  title.value = ''
  subtitle.value = ''
  desc.value = ''
  coverImg.value = ''
  bgImg.value = ''
  bgVideo.value = ''
  bgMediaKind.value = 'image'
  actions.toast('已清空，将继承游戏默认')
}

async function pickVideo() {
  const src = await bridge.pickFile('选择背景视频 / GIF', ['mp4', 'webm', 'gif', 'mov'])
  if (!src) return actions.toast('当前环境无法打开文件选择器')
  const dest = await importMedia(g.value, 'background', src)
  if (!dest) return actions.toast('复制视频失败')
  bgVideo.value = dest
  bgMediaKind.value = String(src).toLowerCase().endsWith('.gif') ? 'gif' : 'video'
  bgImg.value = ''
  actions.toast('已选择动态背景')
}

function save() {
  const presentation = {
    title: title.value,
    subtitle: subtitle.value,
    description: desc.value,
    cover: coverImg.value,
    background: bgVideo.value || bgImg.value,
    backgroundKind: bgVideo.value ? bgMediaKind.value : 'image',
    coverTone: tone.value
  }
  if (scope.value === 'version') {
    actions.setVersionPresentation(presentation)
  } else {
    actions.updateGame({
      name: name.value.trim() || g.value.name,
      exec: exec.value.trim() || g.value.exec,
      compat: compat.value,
      icon: icon.value,
      presentation
    })
  }
  actions.closeModal()
}
</script>

<template>
  <Modal :width="820" :height="640" @close="actions.closeModal()">
    <div class="sheet-body" style="padding-top: 24px">
      <div class="sect-h big" style="margin-bottom: 12px">编辑资料</div>

      <div class="seg" style="margin-bottom: 16px">
        <button :class="{ on: scope === 'game' }" @click="setScope('game')">游戏默认</button>
        <button :class="{ on: scope === 'version' }" @click="setScope('version')">
          当前版本（{{ v?.label }}）
        </button>
      </div>

      <template v-if="scope === 'game'">
        <div class="sect">
          <div class="rowline"><div class="lb">游戏名称</div><input v-model="name" class="input" style="width: 300px" /></div>
          <div class="rowline"><div class="lb">启动程序</div><input v-model="exec" class="input" style="width: 300px" /></div>
          <div class="rowline">
            <div class="lb">启动模式<small>galgame 选兼容：不传引擎参数</small></div>
            <div class="seg">
              <button :class="{ on: !compat }" @click="compat = false">标准</button>
              <button :class="{ on: compat }" @click="compat = true">兼容</button>
            </div>
          </div>
          <div class="rowline">
            <div class="lb">游戏图标</div>
            <div style="display: flex; gap: 8px; align-items: center">
              <span class="duoicon" :class="icon ? '' : 'av-2'" :style="icon ? { backgroundImage: `url(${icon})` } : {}" />
              <button class="btn ghost sm" @click="grabIcon">从 exe 提取</button>
            </div>
          </div>
        </div>
      </template>

      <div class="sect">
        <div class="rowline"><div class="lb">主视觉标题</div><input v-model="title" class="input" style="width: 300px" :placeholder="g?.name" /></div>
        <div class="rowline"><div class="lb">副标题 / 标签</div><input v-model="subtitle" class="input" style="width: 300px" /></div>
      </div>

      <div class="sect">
        <div class="sect-h">封面（左侧卡片）与背景（整窗）</div>
        <div class="duo">
          <div class="duoitem">
            <div class="duolabel">封面</div>
            <div class="duobox" :style="coverImg ? { backgroundImage: `url(${coverImg})` } : {}"><span v-if="!coverImg">未选择</span></div>
            <div class="duoact">
              <button class="btn ghost sm" @click="pickImage('cover', 900)">上传</button>
              <button v-if="coverImg" class="btn ghost sm" @click="coverImg = ''">清除</button>
            </div>
          </div>
          <div class="duoitem">
            <div class="duolabel">背景</div>
            <div class="duobox" :style="bgImg ? { backgroundImage: `url(${bgImg})` } : {}"><span v-if="!bgImg">{{ bgVideo ? "已选动态背景" : "未选择" }}</span></div>
            <div class="duoact">
              <button class="btn ghost sm" @click="pickImage('bg', 1280)">上传图片</button>
              <button class="btn ghost sm" @click="pickVideo">选择视频 / GIF</button>
              <button v-if="bgImg || bgVideo" class="btn ghost sm" @click="bgImg = ''; bgVideo = ''; bgMediaKind = 'image'">清除</button>
            </div>
          </div>
        </div>
        <div class="rowline" style="margin-top: 10px">
          <div class="lb">内置配色<small>无图片时使用</small></div>
          <div style="display: flex; gap: 8px">
            <button v-for="t in tones" :key="t" class="palbtn" :class="[t, { on: tone === t }]" @click="tone = t" />
          </div>
        </div>
      </div>

      <div class="sect">
        <div class="sect-h">简介</div>
        <textarea v-model="desc" class="input" style="width: 100%; height: 76px; padding: 10px 12px; resize: none; line-height: 1.8"></textarea>
      </div>

      <div style="display: flex; justify-content: space-between; gap: 10px; margin-top: 14px">
        <button v-if="scope === 'version'" class="btn ghost sm" @click="resetPresentation">清空以继承游戏默认</button>
        <span v-else />
        <div style="display: flex; gap: 10px">
          <button class="btn ghost" @click="actions.closeModal()">取消</button>
          <button class="btn primary" @click="save"><Icon name="save" /> 保存</button>
        </div>
      </div>
    </div>
  </Modal>
</template>