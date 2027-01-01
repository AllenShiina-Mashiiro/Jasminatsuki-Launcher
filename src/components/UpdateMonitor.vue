<script setup>
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { ui, actions } from '../store'
import { monitor, sparkPath } from '../services/monitor'

const speed = ref(0)
let timer = null

const task = computed(() => ui.task)
const running = computed(() => !!task.value && !task.value.finished)

watch(running, (v) => {
  if (v && !timer) timer = setInterval(() => (speed.value = Math.round((3 + Math.random() * 9) * 10) / 10), 600)
  if (!v && timer) {
    clearInterval(timer)
    timer = null
  }
})

const path = computed(() => sparkPath(monitor.history, 100, 30))
const icon = computed(() =>
  task.value?.kind === 'verify' ? 'shield' : task.value?.kind === 'repair' ? 'wrench' : 'download'
)
</script>

<template>
  <div v-if="task" class="upmon">
    <button class="up-x" @click="ui.task = null"><Icon name="close" /></button>

    <div class="up-head">
      <Icon :name="icon" class="uph-ico" />
      <span class="up-title">{{ task.title }}</span>
      <span class="up-pct">{{ Math.round(task.percent || 0) }}%</span>
    </div>

    <div class="up-sub">{{ task.stage }}</div>

    <div class="bar" style="margin-top: 10px"><i :style="{ width: (task.percent || 0) + '%' }" /></div>

    <div class="up-meta">
      <span><Icon name="file" /> {{ task.done || 0 }}/{{ task.total || 0 }}</span>
      <span v-if="running"><Icon name="download" /> {{ speed.toFixed(1) }} MB/s</span>
    </div>

    <svg class="up-spark" viewBox="0 0 100 30" preserveAspectRatio="none">
      <defs>
        <linearGradient id="upg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="rgba(168,124,255,.5)" />
          <stop offset="100%" stop-color="rgba(168,124,255,0)" />
        </linearGradient>
      </defs>
      <path :d="path + ' L100 30 L0 30 Z'" fill="url(#upg)" />
      <path :d="path" fill="none" stroke="rgba(186,150,255,.9)" stroke-width="1.2" />
    </svg>

    <div class="up-actions">
      <button v-if="running" class="up-btn" @click="actions.cancelTask()">
        <Icon name="close" /> {{ $t('task.cancel') }}
      </button>
      <template v-else>
        <button v-if="task.report" class="up-btn" @click="actions.openModal('repair')">
          <Icon name="file" /> {{ $t('task.report') }}
        </button>
        <button class="up-btn ghost" @click="ui.task = null">{{ $t('task.done') }}</button>
      </template>
    </div>
  </div>
</template>