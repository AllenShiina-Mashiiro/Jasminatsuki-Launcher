<script setup>
import Icon from './Icon.vue'
import { computed } from 'vue'
import { state, actions } from '../store'
import { t } from '../i18n'
import { bridge } from '../services/bridge'

const meta = [
  { icon: 'code', label: 'GitHub', k: 'github', key: 'tb.github', prefix: '' },
  { icon: 'send', label: 'Telegram', k: 'telegram', key: 'tb.telegram', prefix: '' },
  { icon: 'chat', label: 'QQ', k: 'qq', key: 'tb.qq', prefix: '' },
  { icon: 'mail', label: '邮箱', k: 'email', key: 'tb.email', prefix: 'mailto:' }
]

const links = computed(() =>
  meta.map((m) => {
    const v = state.settings.social?.[m.k]
    return { ...m, url: v ? m.prefix + v : '' }
  })
)

function open(link) {
  if (!link.url) return actions.toast(t('tb.needSocial', { name: t(link.key) }))
  bridge.openExternal(link.url)
  actions.toast(t('tb.opening', { name: t(link.key) }))
}
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <div class="brand-mark">茉莉花</div>
      <div class="brand-sub">Jasminatsuki</div>
    </div>

    <nav class="social">
      <button
        v-for="l in links"
        :key="l.label"
        class="soc"
        :title="$t(l.key)"
        @click="open(l)"
      >
        <Icon :name="l.icon" />
      </button>
    </nav>

    <span class="grow" style="-webkit-app-region: drag" />

    <div class="topbar-right">
      <button class="winbtn" :title="$t('tb.settings')" @click="actions.openModal('settings')">
        <Icon name="sliders" />
      </button>
      <button class="winbtn" :title="$t('tb.minimize')" @click="bridge.window.minimize()">
        <Icon name="minus" />
      </button>
      <button class="winbtn close" :title="$t('tb.close')" @click="actions.requestClose()">
        <Icon name="close" />
      </button>
    </div>
  </header>
</template>
