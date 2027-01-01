<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import { state, ui, actions, activeGame, activeVersion, launchOptions, stats, fmt } from '../store'
import { bridge } from '../services/bridge'
import { t } from '../i18n'

const g = activeGame
const v = activeVersion
const opt = computed(() => launchOptions.value)
const versions = computed(() => g.value?.versions ?? [])

const dxList = [
  { k: 'auto', label: '自动' },
  { k: 'dx11', label: 'DX11' },
  { k: 'dx12', label: 'DX12' }
]

const quick = computed(() => [
  { icon: 'sliders', label: t('launch.settings'), run: () => actions.openModal('game') },
  { icon: 'plus', label: t('side.addGame'), run: () => actions.openModal('add') },
  { icon: 'loop', label: t('launch.checkUpdate'), run: () => actions.checkUpdate() },
  { icon: 'wrench', label: t('launch.repair'), run: () => actions.openModal('repair') },
  { icon: 'archive', label: t('launch.versions'), run: () => { ui.gameTab = 'versions'; actions.openModal('game') } },
  { icon: 'power', label: t('launch.kill'), danger: true, run: async () => { await bridge.killGame(); actions.toast(t('launch.kill')) } }
])
</script>

<template>
  <div class="dock" style="position: relative">
    <button class="vchip" @click="ui.popover = ui.popover === 'version' ? null : 'version'">
      <span class="dotok" />
      <span class="k">{{ $t('launch.version') }}</span>
      <span>{{ stats.version }}</span>
      <Icon name="down" />
    </button>

    <div class="opts">
      <label class="cbx" :class="{ on: opt.memoryOpt }" @click.prevent="actions.setLaunchOption('memoryOpt', !opt.memoryOpt)">
        <i class="box" /><span>{{ $t('launch.memory') }}</span>
      </label>


      <span class="seg">
        <button v-for="d in dxList" :key="d.k" :class="{ on: opt.dx === d.k }" @click="actions.setLaunchOption('dx', d.k)">{{ d.label }}</button>
      </span>

      <label class="cbx" :class="{ on: opt.jaLocale }" @click.prevent="actions.setLaunchOption('jaLocale', !opt.jaLocale)">
        <i class="box" /><span>{{ $t('launch.jaLocale') }}</span>
      </label>
    </div>

    <div class="btn-row">
      <button class="menu-btn" @click="ui.popover = ui.popover === 'quick' ? null : 'quick'"><Icon name="menu" /></button>
      <button class="play" :disabled="!g" @click="actions.launchGame()"><span>{{ $t('launch.enter') }}</span></button>
    </div>

    <div class="hint">
      <span>{{ $t('launch.lastLaunch') }} {{ fmt.date(stats.lastPlayedAt) }}</span>
      <i />
      <span>{{ g?.mode === 'online' ? $t('launch.onlineGame') : $t('launch.offlineGame') }}</span>
      <i />
      <span>{{ $t('launch.versionsN', { n: stats.count }) }}</span>
    </div>

    <div v-if="ui.popover" style="position: fixed; inset: 0; z-index: 35" @click="ui.popover = null" />

    <div v-if="ui.popover === 'version'" class="popover" style="right: 0; bottom: calc(100% + 10px); width: 310px">
      <div class="vhead"><span>{{ $t('launch.installed') }}</span><span>{{ versions.length }}</span></div>
      <div class="vlist">
        <button v-for="x in versions" :key="x.id" class="vrow" :class="{ on: x.id === v?.id }" @click="actions.switchVersion(x.id)">
          <div>
            <div class="vn">{{ x.label }}</div>
            <div class="vs">{{ fmt.size(x.sizeBytes) }} · {{ x.lastPlayedAt ? fmt.ago(x.lastPlayedAt) : $t('launch.notPlayed') }}</div>
          </div>
          <span v-if="x.isLatest" class="vbadge">{{ $t('launch.newest') }}</span>
        </button>
      </div>
      <div class="vfoot">
        <button class="qitem" @click="ui.gameTab = 'versions'; actions.openModal('game')">
          <Icon name="archive" /><span>{{ $t('launch.manage') }}</span>
        </button>
      </div>
    </div>

    <div v-if="ui.popover === 'quick'" class="popover" style="right: 356px; bottom: 64px; width: 236px">
      <button v-for="q in quick" :key="q.label" class="qitem" :class="{ danger: q.danger }" @click="q.run()">
        <Icon :name="q.icon" /><span>{{ q.label }}</span>
      </button>
    </div>
  </div>
</template>