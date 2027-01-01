<script setup>
import { ref } from 'vue'
import Icon from './Icon.vue'
import { PRESETS, isDataUrl, avatarStyle, fileToAvatar } from '../services/avatar'

const props = defineProps({
  modelValue: { type: String, default: 'av-1' },
  size: { type: Number, default: 34 }
})
const emit = defineEmits(['update:modelValue'])

const fileRef = ref(null)
const busy = ref(false)

async function onFile(e) {
  const f = e.target.files?.[0]
  if (!f) return
  busy.value = true
  try {
    emit('update:modelValue', await fileToAvatar(f))
  } catch (err) {
    console.warn('[avatar]', err)
  } finally {
    busy.value = false
    e.target.value = ''
  }
}
</script>

<template>
  <div class="avpick" style="margin: 0">
    <div
      v-for="p in PRESETS"
      :key="p"
      class="avopt"
      :class="[p, { on: modelValue === p }]"
      :style="{ width: size + 'px', height: size + 'px', borderRadius: size * 0.3 + 'px' }"
      @click="emit('update:modelValue', p)"
    />

    <div
      class="avopt upload"
      :class="{ on: isDataUrl(modelValue) }"
      :style="[
        isDataUrl(modelValue) ? avatarStyle(modelValue) : {},
        { width: size + 'px', height: size + 'px', borderRadius: size * 0.3 + 'px' }
      ]"
      :title="isDataUrl(modelValue) ? '更换图片' : '上传图片'"
      @click="fileRef?.click()"
    >
      <Icon v-if="!isDataUrl(modelValue) && !busy" name="upload" />
    </div>

    <input ref="fileRef" type="file" accept="image/*" hidden @change="onFile" />
  </div>
</template>