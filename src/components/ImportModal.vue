<script setup>
import Modal from './Modal.vue'
import Icon from './Icon.vue'
import { ref } from 'vue'
import { ui, actions, activeGame, activeVersion } from '../store'
import { bridge } from '../services/bridge'
import { versionDirOf } from '../services/paths'

const label = ref('')
const srcPath = ref('')
const g = activeGame

async function pick() {
  const p = await bridge.pickFolder('选择要导入的版本文件夹')
  if (p) {
    srcPath.value = p
    if (!label.value) {
      const m = p.match(/(\d+\.\d+(?:\.\d+)?)/)
      if (m) label.value = m[1]
    }
  } else actions.toast('当前环境无法打开文件夹选择器')
}

async function submit() {
  if (!label.value.trim()) return actions.toast('请填写版本号')
  if (g.value?.mode === 'online') return actions.toast('在线游戏不支持本地导入版本')
  await actions.addLocalVersion({ label: label.value.trim(), srcPath: srcPath.value })
  actions.closeModal()
}
</script>

<template>
  <Modal :width="700" :height="520" @close="actions.closeModal()">
    <div class="sheet-body" style="padding-top: 26px">
      <div class="sect-h big" style="margin-bottom: 16px">导入本地版本</div>

      <div class="sect">
        <div class="sect-h">版本号</div>
        <input v-model="label" class="input" style="width: 100%" placeholder="例如 2.0.0" />
      </div>

      <div class="sect">
        <div class="sect-h">新版本文件所在文件夹</div>
        <div class="pathbox">
          <span class="p">{{ srcPath || '尚未选择（留空则只创建空目录）' }}</span>
          <button class="btn ghost sm" @click="pick">选择文件夹</button>
        </div>
      </div>

      <div class="sect">
        <div class="sect-h">将迁移到</div>
        <p style="font-size: 12px; line-height: 1.9; color: var(--dim)">
          <code style="font-family: Consolas, monospace; color: rgba(220,230,240,.85)">
            {{ versionDirOf(g?.id || 'game-id', 'version-id', label || '<版本号>') }}
          </code>
          <br />
          已有版本不会被覆盖，可随时在「版本管理」里切换。
        </p>
      </div>

      <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 22px">
        <button class="btn ghost" @click="actions.closeModal()">取消</button>
        <button class="btn primary" @click="submit"><Icon name="download" /> 导入</button>
      </div>
    </div>
  </Modal>
</template>