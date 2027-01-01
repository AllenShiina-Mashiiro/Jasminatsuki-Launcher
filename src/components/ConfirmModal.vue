<script setup>
import { ref } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  title: { type: String, default: '确认' },
  message: { type: String, default: '' },
  hint: { type: String, default: '' },
  rememberLabel: { type: String, default: '' },
  options: { type: Array, default: () => [] }
})
const emit = defineEmits(['close', 'pick'])
const remember = ref(false)
</script>

<template>
  <div class="mask" style="z-index: 80" @click.self="emit('close')">
    <div class="confirm">
      <button class="sheet-x" @click="emit('close')"><Icon name="close" /></button>
      <div class="ct">{{ title }}</div>
      <p class="cm">{{ message }}</p>
      <p v-if="hint" class="ch">{{ hint }}</p>

      <label
        v-if="rememberLabel"
        class="cbx"
        :class="{ on: remember }"
        style="margin-top: 14px"
        @click.prevent="remember = !remember"
      >
        <i class="box" /><span>{{ rememberLabel }}</span>
      </label>

      <div class="ca">
        <button
          v-for="o in options"
          :key="o.k"
          class="btn"
          :class="o.tone"
          @click="emit('pick', o.k, remember)"
        >
          {{ o.label }}
        </button>
      </div>
    </div>
  </div>
</template>