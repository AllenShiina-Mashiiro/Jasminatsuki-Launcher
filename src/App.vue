<script setup>
import { computed, onMounted } from 'vue'
import BackgroundArt from './components/BackgroundArt.vue'
import TitleBar from './components/TitleBar.vue'
import SidePanel from './components/SidePanel.vue'
import LaunchBar from './components/LaunchBar.vue'
import UpdateMonitor from './components/UpdateMonitor.vue'
import Onboarding from './components/Onboarding.vue'
import SettingsModal from './components/SettingsModal.vue'
import GameSettingsModal from './components/GameSettingsModal.vue'
import AddGameModal from './components/AddGameModal.vue'
import EditGameModal from './components/EditGameModal.vue'
import ImportModal from './components/ImportModal.vue'
import RepairModal from './components/RepairModal.vue'
import AccountModal from './components/AccountModal.vue'
import ConfirmModal from './components/ConfirmModal.vue'
import { state, ui, activeGame, activeVersion, actions } from './store'
import { presentationOf } from './services/games'
import { bridge } from './services/bridge'

function onClosePick(kind, remember) {
  if (remember) actions.setSetting('rememberClose', true)
  actions.setSetting('closeAction', kind)
  actions.applyClose(kind)
}

onMounted(() => actions.boot())

const pres = computed(() => presentationOf(activeGame.value, activeVersion.value))

const cover = computed(() => {
  const p = pres.value
  if (!p.background) return { type: 'gradient', value: p.coverTone || 'violet' }
  return { type: p.backgroundKind === 'video' || p.backgroundKind === 'gif' ? p.backgroundKind : 'image', value: p.background }
})

const heroTitle = computed(() => pres.value.title || activeGame.value?.name || '茉莉花')
</script>

<template>
  <div v-if="state.booted" class="win">
    <BackgroundArt :cover="cover" />
    <TitleBar />

    <main class="stage">      <SidePanel />

      <section class="stage-right">
        <div class="hero" v-if="activeGame">
          <div class="hero-title">{{ heroTitle }}</div>
          <div class="hero-sub">{{ activeGame.name }}</div>
        </div>

        <UpdateMonitor />
        <LaunchBar />
      </section>
    </main>

    <Onboarding v-if="!state.profile" />
    <SettingsModal v-if="ui.modal === 'settings'" />
    <GameSettingsModal v-if="ui.modal === 'game'" />
    <AddGameModal v-if="ui.modal === 'add'" />
    <EditGameModal v-if="ui.modal === 'edit'" />
    <ImportModal v-if="ui.modal === 'import'" />
    <RepairModal v-if="ui.modal === 'repair'" />
    <AccountModal v-if="ui.modal === 'account'" />

    <ConfirmModal
      v-if="ui.modal === 'close'"
      title="关闭启动器"
      message="要完全退出启动器，还是留在后台继续运行？"
      hint="选择「后台运行」后，程序会缩到右下角系统托盘，左键点托盘图标或右键菜单「显示主窗口」即可唤回。"
      remember-label="记住我的选择（下次不再询问）"
      :options="[
        { k: 'tray', label: '后台运行' },
        { k: 'quit', label: '退出启动器', tone: 'danger' }
      ]"
      @close="actions.closeModal()"
      @pick="onClosePick"
    />
<div v-if="ui.toast" class="toast">{{ ui.toast }}</div>
  </div>

  <div v-else class="booting">{{ $t('app.booting') }}</div>
</template>