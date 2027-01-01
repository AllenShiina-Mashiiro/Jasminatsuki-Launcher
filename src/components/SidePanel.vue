<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import SystemMonitor from './SystemMonitor.vue'
import { state, ui, actions, activeGame, activeVersion, stats, fmt } from '../store'
import { presentationOf } from '../services/games'
import { avatarClass, avatarStyle } from '../services/avatar'
import { shortUuid } from '../services/uuid'

const g = activeGame
const v = activeVersion
const pres = computed(() => presentationOf(g.value, v.value))
const versions = computed(() => g.value?.versions ?? [])

const tones = {
  violet: 'radial-gradient(320px 220px at 30% 24%, rgba(150,250,230,.34), transparent 62%), radial-gradient(300px 260px at 74% 66%, rgba(190,150,255,.42), transparent 66%), linear-gradient(160deg,#14313f 0%,#1d2350 46%,#2a1c46 100%)',
  teal: 'radial-gradient(320px 220px at 34% 28%, rgba(120,240,220,.4), transparent 62%), radial-gradient(300px 260px at 70% 70%, rgba(120,160,255,.4), transparent 66%), linear-gradient(160deg,#0b2a2f 0%,#10394a 48%,#0a1a2a 100%)',
  rose: 'radial-gradient(320px 220px at 32% 26%, rgba(255,170,200,.42), transparent 62%), radial-gradient(300px 260px at 72% 68%, rgba(200,160,255,.4), transparent 66%), linear-gradient(160deg,#3a1226 0%,#3c1a34 48%,#1a0d1c 100%)',
  deep: 'radial-gradient(320px 220px at 30% 26%, rgba(130,170,255,.4), transparent 62%), radial-gradient(300px 260px at 74% 68%, rgba(90,220,200,.3), transparent 66%), linear-gradient(160deg,#0a1024 0%,#101c3c 48%,#070b16 100%)'
}

const coverStyle = computed(() =>
  pres.value.cover
    ? { backgroundImage: `url("${pres.value.cover}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { background: tones[pres.value.coverTone] || tones.violet }
)

function step(d) {
  const list = versions.value
  if (list.length < 2) return
  const i = list.findIndex((x) => x.id === v.value?.id)
  const next = (i + d + list.length) % list.length
  actions.switchVersion(list[next].id)
}
</script>

<template>
  <aside class="side">
    <div class="gbar" style="position: relative">
      <button class="gchip" @click="ui.popover = ui.popover === 'games' ? null : 'games'">
        <span
          v-if="g?.icon"
          class="gico"
          :style="{ backgroundImage: `url(${g.icon})` }"
        />
        <Icon v-else name="box" />
        <span class="gn">{{ g?.name || $t('side.noGame') }}</span>
        <span class="gc">{{ state.games.length }}</span>
        <Icon name="down" />
      </button>
      <div style="flex: 1" />
      <button class="icolink" title="添加游戏" @click="actions.openModal('add')"><Icon name="plus" /></button>

      <div v-if="ui.popover === 'games'" style="position: fixed; inset: 0; z-index: 35" @click="ui.popover = null" />
      <div v-if="ui.popover === 'games'" class="popover" style="left: 0; top: 44px; width: 320px; z-index: 40">
        <div class="vhead"><span>{{ $t('side.library') }}</span><span>{{ state.games.length }}</span></div>
        <div class="vlist">
          <button v-for="x in state.games" :key="x.id" class="vrow" :class="{ on: x.id === g?.id }"
                  @click="actions.switchGame(x.id); ui.popover = null">
            <div>
              <div class="vn">{{ x.name }}</div>
              <div class="vs">{{ x.mode === 'online' ? $t('side.online') : $t('side.offline') }} · {{ x.versions.length }}</div>
            </div>
            <span v-if="x.id === g?.id" class="vbadge">当前</span>
          </button>
          <div v-if="!state.games.length" class="empty" style="height: 80px">{{ $t('side.empty') }}</div>
        </div>
        <div class="vfoot">
          <button class="qitem" @click="actions.openModal('add')"><Icon name="plus" /><span>{{ $t('side.addGameEllipsis') }}</span></button>
        </div>
      </div>
    </div>

    <div class="card news-card" v-if="g">
      <div class="banner-wrap">
        <div class="banner">
          <div class="banner-media" :style="coverStyle" />
          <div class="banner-scrim" />
          <div class="banner-tag">JASMINATSUKI</div>
          <div class="banner-meta">{{ pres.subtitle }}</div>
          <div class="banner-name">{{ pres.title || g.name }}</div>
          <div class="dots">
            <i v-for="(x, i) in versions" :key="x.id" class="dot"
               :class="{ on: x.id === v?.id }" @click="actions.switchVersion(x.id)" />
          </div>
        </div>
        <button class="bnav prev" @click="step(-1)"><Icon name="left" /></button>
        <button class="bnav next" @click="step(1)"><Icon name="right" /></button>
      </div>

      <div class="news-body">
        <div class="tabs">
          <button class="tab" :class="{ on: ui.tab === '简介' }" @click="ui.tab = '简介'">{{ $t('side.intro') }}</button>
          <button class="tab" :class="{ on: ui.tab === '历程' }" @click="ui.tab = '历程'">{{ $t('side.history') }}</button>
        </div>
        <div class="tabline" />

        <div class="pane">
          <template v-if="ui.tab === '简介'">
            <div class="intro">
              <span class="tagline">{{ pres.subtitle || g.mode === 'online' ? '在线游戏' : '离线游戏' }}</span>
              <p>{{ pres.description || $t('side.noIntro') }}</p>
            </div>
          </template>
          <template v-else>
            <div class="row" v-for="(h, i) in g.history" :key="i">
              <span class="t">{{ h.t }}</span>
              <span v-if="h.badge" class="badge">{{ h.badge }}</span>
              <span class="d">{{ h.d }}</span>
            </div>
            <div v-if="!g.history.length" class="empty" style="height: 80px">{{ $t('side.noHistory') }}</div>
          </template>
        </div>
      </div>
    </div>

    <div class="card news-card" v-else style="justify-content: center; align-items: center">
      <div class="empty" style="padding: 40px 0">
        {{ $t('side.empty') }}<br />
        <button class="btn primary sm" style="margin-top: 14px" @click="actions.openModal('add')">添加游戏</button>
      </div>
    </div>

    <div class="card stats">
      <div class="who">
        <span class="avatar" :class="avatarClass(state.profile?.avatar)" :style="avatarStyle(state.profile?.avatar)" />
        <div>
          <div class="who-name">{{ state.profile?.nickname || '未登录' }}</div>
          <div class="who-sub">UUID {{ shortUuid(state.profile?.id) }}</div>
        </div>
        <div class="who-actions">
          <button class="icolink" title="切换账号" @click="actions.openModal('account')"><Icon name="swap" /></button>
          <button class="icolink" title="刷新" @click="actions.toast('已刷新')"><Icon name="refresh" /></button>
        </div>
      </div>

      <div class="meta-row">
        <span>{{ $t('side.lastLaunch') }} <b>{{ fmt.ago(stats.lastPlayedAt) }}</b></span>
        <span>
          {{ $t('side.currentVersion') }} <b>{{ stats.version }}</b>
          <template v-if="g?.mode === 'online'"> · <span class="ok">{{ $t('side.officialUpdate') }}</span></template>
          <template v-else-if="stats.isLatest"> · <span class="ok">{{ $t('side.latest') }}</span></template>
        </span>
      </div>

      <div class="grid4">
        <div class="cell"><Icon name="clock" class="ci c1" /><div><div class="v">{{ fmt.duration(stats.totalSeconds) }}</div><div class="s">{{ $t('side.playtime') }}</div></div></div>
        <div class="cell"><Icon name="box" class="ci c2" /><div><div class="v">{{ stats.count }} 个</div><div class="s">{{ $t('side.versions') }}</div></div></div>
        <div class="cell"><Icon name="archive" class="ci c3" /><div><div class="v">{{ fmt.size(stats.size) }}</div><div class="s">{{ $t('side.size') }}</div></div></div>
        <div class="cell"><Icon name="shield" class="ci c4" /><div><div class="v">{{ g?.mode === 'online' ? ('side.isolationNa') : ('side.isolationOn') }}</div><div class="s">{{ $t('side.isolation') }}</div></div></div>
      </div>

      <SystemMonitor />

      <div class="note">
        <Icon name="info" />
        <span>{{ g ? $t('side.recordDir') + 'D:\\Project\\Jasminatsuki\\data\\' + g.name : $t('side.noGame') }}</span>
      </div>
    </div>
  </aside>
</template>