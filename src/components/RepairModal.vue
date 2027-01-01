<script setup>
import { computed } from 'vue'
import Modal from './Modal.vue'
import Icon from './Icon.vue'
import { ui, actions, activeGame, activeVersion, fmt } from '../store'
import { backupSourceDir } from '../services/paths'

const g = activeGame
const v = activeVersion
const r = computed(() => ui.task)
const report = computed(() => ui.task?.report ?? null)

async function run() {
  if (!v.value?.snapshot) await actions.snapshotNow()
  await actions.verifyGame()
}


</script>

<template>
  <Modal :width="660" :height="520" title="检查与修复" @close="actions.closeModal()">
    <div class="sheet-body" style="padding-top: 26px">
      <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 20px">
        <div style="flex: 1; min-width: 0">
          <div style="font-size: 15px; font-weight: 600">{{ g?.name }} {{ v?.label }}</div>
          <div style="font-size: 11px; color: var(--dim-2); margin-top: 3px; font-family: Consolas, monospace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">
            {{ v?.path }}
          </div>
        </div>
        <button class="btn ghost sm" @click="run"><Icon name="loop" /> 重新检查</button>
        <button class="btn ghost sm" @click="actions.snapshotNow()">建立快照</button>
      </div>

      <div v-if="!r" class="sect" style="margin-top: 16px">
        <button class="btn primary" @click="run">开始校验</button>
      </div>

      <div v-if="r" class="sect">
        <div class="sect-h">
          {{ r.running ? '正在校验…' : '校验完成' }}
          <span style="float: right; color: var(--dim-2)">{{ r.done }}/{{ r.total }}</span>
        </div>
        <div class="bar"><i :style="{ width: (r.percent || 0) + '%' }" /></div>
      </div>

      <template v-if="report">
        <div v-if="report.reason === 'no-snapshot'" class="pathbox" style="margin-top: 16px">
          这个版本还没有快照。快照会在首次成功启动后自动生成，也可以点上方「建立快照」。
        </div>

        <template v-else>
          <div class="sect" style="margin-top: 18px">
            <div class="grid4" style="padding: 0">
              <div class="cell"><Icon name="file" class="ci c1" /><div><div class="v">{{ report.total }}</div><div class="s">清单文件数</div></div></div>
              <div class="cell"><Icon name="archive" class="ci c2" /><div><div class="v">{{ fmt.size(report.bytes) }}</div><div class="s">已统计体积</div></div></div>
              <div class="cell"><Icon name="trash" class="ci c3" /><div><div class="v">{{ report.missing.length }}</div><div class="s">缺失文件</div></div></div>
              <div class="cell"><Icon name="info" class="ci c4" /><div><div class="v">{{ report.changed.length }}</div><div class="s">大小不符</div></div></div>
            </div>
          </div>

          <div class="pathbox" style="margin-top: 6px; justify-content: space-between">
            <span style="font-size: 12.5px">
              <span v-if="report.ok" style="color: var(--accent)">✓ 文件完整</span>
              <span v-else>发现 {{ report.missing.length + report.changed.length }} 个问题</span>
            </span>
            <span style="font-size: 11px; color: var(--dim-2)">耗时 {{ report.ms }} ms</span>
          </div>

          <div v-if="report.missing.length || report.changed.length" class="errlist">
            <div v-for="f in report.missing.slice(0, 30)" :key="'m' + f">缺失 · {{ f }}</div>
            <div v-for="f in report.changed.slice(0, 30)" :key="'c' + f.path">不符 · {{ f.path }}（{{ f.actual }} / {{ f.expect }}）</div>
          </div>

          <p v-if="!report.ok" style="font-size: 11.5px; color: var(--dim-2); margin-top: 12px; line-height: 1.9">
            修复需要把「{{ g?.name }}」的源文件副本放到：<br />
            <code style="font-family: Consolas, monospace; color: rgba(220,230,240,.85)">{{ backupSourceDir(g?.name || '') }}</code><br />
            放好后点「开始修复」，程序会自动恢复到游戏目录。
          </p>
        </template>
      </template>

      <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 22px">
        <button class="btn ghost" @click="actions.closeModal()">关闭</button>
        <button class="btn primary" :disabled="!report || report.ok || report.reason === 'no-snapshot'" @click="actions.repairGame()">
          <Icon name="wrench" /> 开始修复
        </button>
      </div>
    </div>
  </Modal>
</template>