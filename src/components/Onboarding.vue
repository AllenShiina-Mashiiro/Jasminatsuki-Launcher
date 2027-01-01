<script setup>
import { ref } from 'vue'
import AvatarPicker from './AvatarPicker.vue'
import { actions } from '../store'
import { t } from '../i18n'

const nick = ref('')
const avatar = ref('av-2')

function submit() {
  const n = nick.value.trim()
  if (!n) return actions.toast(t('ob.needName'))
  actions.createProfile({ nickname: n, avatar: avatar.value })
}
</script>

<template>
  <div class="welcome">
    <div class="card wcard">
      <h1>{{ $t('ob.hello') }}</h1>
      <div class="sub">Jasminatsuki Launcher</div>

      <p class="desc">
        {{ $t('ob.desc1') }}<br />
        {{ $t('ob.desc2') }}<br />
        {{ $t('ob.desc3') }}
      </p>

      <div class="avwrap">
        <AvatarPicker v-model="avatar" :size="46" />
      </div>

      <div class="namefield">
        <input
          v-model="nick"
          class="input"
          maxlength="16"
          :placeholder="$t('ob.namePh')"
          @keyup.enter="submit"
        />
      </div>

      <div class="wfoot">
        <button class="btn primary" style="height: 40px; padding: 0 34px" @click="submit">
          {{ $t('ob.start') }}
        </button>
      </div>
    </div>
  </div>
</template>