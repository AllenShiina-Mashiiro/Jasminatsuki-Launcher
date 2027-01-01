<script setup>
import { computed, ref } from 'vue'
import Modal from './Modal.vue'
import Icon from './Icon.vue'
import ConfirmModal from './ConfirmModal.vue'
import { state, ui, actions, activeGame, activeVersion, stats, fmt, gameDir } from '../store'
import { bridge } from '../services/bridge'
import { logger, logs } from '../services/logger'
import { versionDirOf, backupSourceDir } from '../services/paths'

const nav = [
  { k: 'info', label: '游戏信息', icon: 'file' },
  { k: 'versions', label: '版本管理', icon: 'archive' },
  { k: 'log', label: '日志', icon: 'terminal' }
]

const tab = computed(() => ui.gameTab)
const g = activeGame
const confirming = ref(false)

async function relocate() {
  const p = await bridge.pickFolder('选择游戏目录')
  if (!p) return actions.toast('当前环境无法打开文件夹选择器')
  actions.updateGame({ path: p })
  logger.info(`重新定位 -> ${p}`)
}

function copyLog() {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(logger.text(true))
    actions.toast('日志已复制')
  } else actions.toast('当前环境不支持剪贴板')
}

async function remove(kind) {
  confirming.value = false
  await actions.removeGame({ mode: kind })
}
</script>

<template>
  <Modal
    :width="900"
    :height="600"
    title="游戏设置"
    :nav="nav"
    :active="tab"
    @nav="(k) => (ui.gameTab = k)"
    @close="actions.closeModal()"
  >
    <div class="sheet-body">
      <!-- 信息 -->
      <template v-if="tab === 'info'">
        <div class="ghead">
          <span class="gicon" :class="g?.icon ? '' : 'av-' + (1 + (g?.covers?.length || 1) % 6)" :style="g?.icon ? { backgroundImage: `url(${g.icon})`, backgroundSize: 'cover' } : {}" />
          <div style="flex: 1; min-width: 0">
            <div class="gname">
              {{ g?.name }}
              <span class="tag" :class="g?.mode">{{ g?.mode === 'online' ? '在线' : '离线' }}</span>
            </div>
            <div class="gmeta">{{ g?.versions?.length }} 个版本 · {{ fmt.size(stats.size) }}</div>
          </div>
          <button class="btn ghost sm" @click="actions.openModal('edit')"><Icon name="palette" /> 编辑资料</button>
        </div>

        <div class="sect">
          <div class="sect-h">游戏安装目录</div>
          <div class="pathbox">
            <span class="p">{{ g?.path }}</span>
            <button class="btn ghost sm" @click="bridge.openPath(g?.path)">打开目录</button>
          </div>
          <div class="rowline" style="border: 0; padding-top: 10px">
            <div class="lb" style="font-size: 12px; color: var(--dim)">
              启动程序　<b>{{ g?.exec }}</b>
            </div>
            <button class="btn ghost sm" @click="relocate">重新定位</button>
          </div>
        </div>

        <div class="sect">
          <div class="sect-h">快照与备份</div>
          <div class="pathbox" style="flex-direction: column; align-items: stretch; gap: 8px">
            <div class="rowline" style="border: 0; padding: 0">
              <div class="lb" style="font-size: 12px">
                当前版本快照
                <small>{{ activeVersion?.snapshot ? fmt.date(activeVersion.snapshot.at) + ' · ' + activeVersion.snapshot.fileCount + ' 个文件' : '尚未生成（首次成功启动后自动生成）' }}</small>
              </div>
              <button class="btn ghost sm" @click="actions.snapshotNow()">立即快照</button>
            </div>
            <div class="rowline" style="border: 0; padding: 0">
              <div class="lb" style="font-size: 12px">
                修复源目录
                <small>{{ backupSourceDir(g?.name || '') }}</small>
              </div>
              <button class="btn ghost sm" @click="bridge.openPath(backupSourceDir(g?.name || ''))">打开</button>
            </div>
          </div>
        </div>

        <div class="sect">
          <div class="sect-h">其他启动选项</div>
          <label class="cbx" :class="{ on: g?.dlssDisabled }" @click.prevent="g.dlssDisabled = !g.dlssDisabled">
            <i class="box" /><span>禁用 DLSS（游戏异常时选择）</span>
          </label>
        </div>

        <div class="sect">
          <div class="sect-h">危险操作</div>
          <button class="btn danger" @click="confirming = true"><Icon name="trash" /> 卸载游戏</button>
        </div>
      </template>

      <!-- 版本 -->
      <template v-else-if="tab === 'versions'">
        <div class="sect-h big" style="margin-bottom: 14px">已安装版本（{{ g?.versions?.length || 0 }}）</div>

        <div class="vcards">
          <div
            v-for="v in g?.versions || []"
            :key="v.id"
            class="vcard"
            :class="{ on: v.id === g.activeVersionId }"
          >
            <div class="vc-top">
              <b>{{ v.label }}</b>
              <span v-if="v.isLatest" class="tag new">最新</span>
              <span v-if="v.id === g.activeVersionId" class="tag cur">当前</span>
            </div>
            <div class="vc-meta">
              {{ v.channel === 'online' ? '在线启动' : v.channel === 'remote' ? '远程更新' : '本地导入' }}
              · {{ fmt.size(v.sizeBytes) }}
            </div>
            <div class="vc-path">{{ v.path }}</div>
            <div class="vc-foot">`n              <button class="btn ghost sm" @click="ui.editScope = 'version'; actions.switchVersion(v.id); actions.openModal('edit')">展示</button>
              <span class="vc-snap">
                {{ v.snapshot ? '快照 ' + v.snapshot.fileCount : '无快照' }}
              </span>
              <button class="btn ghost sm" @click="ui.editScope = 'game'; actions.openModal('edit')" v-if="false">/</button>`n              <button class="btn ghost sm" @click="actions.switchVersion(v.id)">切换</button>
              <button class="btn ghost sm" @click="actions.removeVersion(v.id)">移除</button>
            </div>
          </div>
        </div>

        <div class="sect" style="margin-top: 20px">
          <div class="sect-h">添加版本</div>
          <div style="display: flex; gap: 10px">
            <button class="btn" @click="actions.openModal('import')"><Icon name="download" /> 本地导入</button>
            <button class="btn" :disabled="g?.mode === 'online'" @click="actions.addRemoteVersion()">
              <Icon name="loop" /> 远程更新
            </button>
            <span v-if="g?.mode === 'online'" style="font-size: 11.5px; color: var(--dim-2); align-self: center">
              在线游戏的更新请使用官方启动器
            </span>
          </div>
        </div>
      </template>

      <!-- 日志 -->
      <template v-else>
        <div class="sect" style="display: flex; gap: 10px; align-items: center">
          <div class="sect-h" style="margin: 0; flex: 1">运行日志（{{ logs.length }} 条）</div>
          <button class="btn ghost sm" @click="copyLog">复制</button>
          <button class="btn ghost sm" @click="logger.clear()">清空</button>
        </div>

        <div class="logbox">
          <div v-for="l in logs" :key="l.id" class="logline" :class="l.level.toLowerCase()">
            <span class="lt">{{ l.t }}</span>
            <span class="lv">{{ l.level }}</span>
            <span class="lm">{{ l.msg }}</span>
          </div>
          <div v-if="!logs.length" class="empty" style="height: 120px">暂无日志</div>
        </div>
      </template>
    </div>

    <ConfirmModal
      v-if="confirming"
      title="卸载游戏"
      :message="`要从启动器里移除「${g?.name}」吗？`"
      hint="「移除记录」保留磁盘文件；「彻底卸载」会删除该目录下所有文件，不可恢复。"
      :options="[
        { k: 'cancel', label: '取消', tone: 'ghost' },
        { k: 'remove', label: '仅移除记录', tone: 'ghost' },
        { k: 'purge', label: '彻底卸载', tone: 'danger' }
      ]"
      @close="confirming = false"
      @pick="(k) => (k === 'cancel' ? (confirming = false) : remove(k))"
    />
  </Modal>
</template>