<script setup>
import Icon from './Icon.vue'

defineProps({
  width: { type: Number, default: 880 },
  height: { type: Number, default: 560 },
  title: { type: String, default: '' },
  nav: { type: Array, default: () => [] },
  active: { type: String, default: '' }
})
const emit = defineEmits(['close', 'nav'])
</script>

<template>
  <div class="mask" @click.self="emit('close')">
    <div class="sheet" :style="{ width: width + 'px', height: height + 'px' }">
      <aside v-if="nav.length" class="sheet-nav">
        <div class="sheet-title">{{ title }}</div>
        <button
          v-for="n in nav"
          :key="n.k"
          class="nav-item"
          :class="{ on: active === n.k }"
          @click="emit('nav', n.k)"
        >
          <Icon :name="n.icon" />
          <span>{{ n.label }}</span>
        </button>
      </aside>

      <div class="sheet-main">
        <button class="sheet-x" @click="emit('close')"><Icon name="close" /></button>
        <slot />
      </div>
    </div>
  </div>
</template>
