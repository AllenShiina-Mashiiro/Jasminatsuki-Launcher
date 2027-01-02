<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import { monitor, sparkPath } from '../services/monitor'
import { t } from '../i18n'

const memPct = computed(() => (monitor.memTotal ? Math.round((monitor.memUsed / monitor.memTotal) * 100) : 0))
const gpuMemPct = computed(() => (monitor.gpu?.memTotal ? Math.round((monitor.gpu.memUsed / monitor.gpu.memTotal) * 100) : 0))
const path = computed(() => sparkPath(monitor.history, 100, 26))
const gb = (mb) => (mb / 1024).toFixed(1)
const rate = (kb) => kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB/s' : Math.round(kb) + ' KB/s'
const bars = computed(() => [
  { k: 'cpu', icon: 'cpu', label: t('mon.cpu'), pct: monitor.cpu, text: monitor.cpu + '%' },
  { k: 'mem', icon: 'ram', label: t('mon.mem'), pct: memPct.value, text: gb(monitor.memUsed) + ' / ' + gb(monitor.memTotal) + ' G' },
  {
    k: 'gpu',
    icon: 'gpu',
    label: t('mon.gpu'),
    pct: monitor.gpu?.util ?? 0,
    text: monitor.gpu ? (monitor.gpu.temp > 0 ? monitor.gpu.util + '% · ' + monitor.gpu.temp + '°C' : monitor.gpu.util + '%') : t('mon.na')
  }
])
</script>

<template>
  <div class="sysmon">
    <div class="sm-head">
      <span class="sm-t"><i class="pulse" /> {{ $t('mon.title') }}</span>
      <span class="sm-badge" :class="{ live: !monitor.mock }">{{ monitor.mock ? $t('mon.sample') : $t('mon.live') }}</span>
    </div>

    <div class="sm-row" v-for="b in bars" :key="b.k">
      <Icon :name="b.icon" class="sm-ico" :class="b.k" />
      <span class="sm-k">{{ b.label }}</span>
      <div class="sm-bar">
        <i :class="b.k" :style="{ width: Math.min(100, b.pct) + '%' }" />
      </div>
      <span class="sm-v">{{ b.text }}</span>
    </div>

    <div class="sm-row" v-if="monitor.gpu?.memTotal">
      <Icon name="memory-stick" class="sm-ico gpu" />
      <span class="sm-k">显存</span>
      <div class="sm-bar">
        <i class="gpu" :style="{ width: gpuMemPct + '%' }" />
      </div>
      <span class="sm-v">{{ gb(monitor.gpu.memUsed) }} / {{ gb(monitor.gpu.memTotal) }} G</span>
    </div>

    <div class="sm-row" v-for="d in monitor.disks.slice(0, 2)" :key="d.name">
      <Icon name="hdd" class="sm-ico disk" />
      <span class="sm-k">{{ d.name }}</span>
      <div class="sm-bar">
        <i class="disk" :style="{ width: (d.total ? Math.min(100, (d.used / d.total) * 100) : 0) + '%' }" />
      </div>
      <span class="sm-v">{{ d.used }} / {{ d.total }} G</span>
    </div>

    <div class="sm-row">
      <Icon name="activity" class="sm-ico disk" />
      <span class="sm-k">网络</span>
      <div class="sm-bar"><i class="disk" :style="{ width: Math.min(100, (monitor.net.up + monitor.net.down) / 20) + '%' }" /></div>
      <span class="sm-v">↑ {{ rate(monitor.net.up) }} · ↓ {{ rate(monitor.net.down) }}</span>
    </div>

    <svg class="sm-spark" viewBox="0 0 100 26" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sparkg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="rgba(98,203,203,.45)" />
          <stop offset="100%" stop-color="rgba(98,203,203,0)" />
        </linearGradient>
      </defs>
      <path :d="path + ' L100 26 L0 26 Z'" fill="url(#sparkg)" />
      <path :d="path" fill="none" stroke="rgba(110,224,210,.85)" stroke-width="1.1" />
    </svg>
  </div>
</template>
