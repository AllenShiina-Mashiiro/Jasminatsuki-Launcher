<script setup>
import { computed } from 'vue'

const props = defineProps({ name: { type: String, required: true } })

/* 全部为 24×24 线性图标，stroke 跟随 currentColor */
const paths = {
  code: '<path d="M9 7 4.5 12 9 17"/><path d="M15 7l4.5 5L15 17"/>',
  send: '<path d="M20.5 3.5 3.6 10.2l6.1 2.2 2.2 6.1 8.6-15Z"/><path d="M9.7 12.4 20.5 3.5"/>',
  chat: '<path d="M4 6.6A2.6 2.6 0 0 1 6.6 4h6.8A2.6 2.6 0 0 1 16 6.6v3.8A2.6 2.6 0 0 1 13.4 13H8l-3.4 2.8V6.6Z"/><path d="M18.6 9.6 20 11v6.6L17.4 16H12"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.4"/><path d="m3.8 7 8.2 6 8.2-6"/>',
  sliders: '<path d="M4 7h9M18.5 7H20M4 12h3.5M13 12h7M4 17h9M18.5 17H20"/><circle cx="15.6" cy="7" r="2.1"/><circle cx="10.4" cy="12" r="2.1"/><circle cx="15.6" cy="17" r="2.1"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8"/>',
  menu: '<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>',
  left: '<path d="M14.6 4.8 7.4 12l7.2 7.2"/>',
  right: '<path d="M9.4 4.8 16.6 12l-7.2 7.2"/>',
  down: '<path d="M5.5 9 12 15.5 18.5 9"/>',
  up: '<path d="M5.5 15 12 8.5 18.5 15"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.35-5.66"/><path d="M20.2 4.6v4.6h-4.6"/>',
  swap: '<path d="M7.4 4.2 4.2 7.4l3.2 3.2"/><path d="M4.2 7.4h10.4a3.4 3.4 0 0 1 3.4 3.4v1.4"/><path d="M16.6 19.8l3.2-3.2-3.2-3.2"/><path d="M19.8 16.6H9.4A3.4 3.4 0 0 1 6 13.2v-1.4"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.2"/><path d="M15.2 5.6A1.6 1.6 0 0 0 13.6 4H5.6A1.6 1.6 0 0 0 4 5.6v8a1.6 1.6 0 0 0 1.6 1.6"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11.2v5M12 7.9h.01"/>',
  monitor: '<rect x="3" y="4.6" width="18" height="12.2" rx="2.2"/><path d="M8.4 20h7.2M12 16.8V20"/>',
  coin: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.6v8.8M9.4 10.2h5.2M9.4 13.8h5.2"/>',
  folder: '<path d="M3.5 7.4A2 2 0 0 1 5.5 5.4h3.4l2 2.4h7.6a2 2 0 0 1 2 2v7.2a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V7.4Z"/>',
  download: '<path d="M12 4v10"/><path d="m7.6 10 4.4 4.4 4.4-4.4"/><path d="M4.6 19.4h14.8"/>',
  upload: '<path d="M12 20V10"/><path d="m7.6 14 4.4-4.4 4.4 4.4"/><path d="M4.6 4.6h14.8"/>',
  trash: '<path d="M4.8 7.2h14.4"/><path d="M9.6 7.2V5.4h4.8v1.8"/><path d="M6.6 7.2l.9 11.4a1.6 1.6 0 0 0 1.6 1.5h5.8a1.6 1.6 0 0 0 1.6-1.5l.9-11.4"/>',
  file: '<path d="M13.5 4h4a1.6 1.6 0 0 1 1.6 1.6v12.8a1.6 1.6 0 0 1-1.6 1.6H6.5a1.6 1.6 0 0 1-1.6-1.6V5.6A1.6 1.6 0 0 1 6.5 4h4"/><path d="M13.5 4v4.4h4"/>',
  link: '<path d="M10.2 13.8a3.6 3.6 0 0 0 5.1 0l2.6-2.6a3.6 3.6 0 0 0-5.1-5.1l-1.3 1.3"/><path d="M13.8 10.2a3.6 3.6 0 0 0-5.1 0l-2.6 2.6a3.6 3.6 0 0 0 5.1 5.1l1.3-1.3"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.4"/><circle cx="8.6" cy="10.2" r="1.8"/><path d="m4.6 17.6 4.6-4.4 3.4 3.2 2.8-2.4 4 3.6"/>',
  power: '<path d="M12 4v8"/><path d="M7.4 6.8a7.4 7.4 0 1 0 9.2 0"/>',
  user: '<circle cx="12" cy="8.4" r="3.6"/><path d="M5 20c.9-3.6 3.6-5.6 7-5.6s6.1 2 7 5.6"/>',
  palette: '<path d="M12 3.6a8.4 8.4 0 1 0 0 16.8c1.2 0 1.8-.8 1.8-1.7 0-1.5-1.3-1.9-1.3-3.1 0-1 .8-1.8 1.9-1.8h1.6A4.4 4.4 0 0 0 20.4 9C19.8 5.9 16.3 3.6 12 3.6Z"/><circle cx="8.4" cy="9.4" r="1.1"/><circle cx="12" cy="7.6" r="1.1"/><circle cx="15.4" cy="9.4" r="1.1"/>',
  shield: '<path d="M12 3.8 5 6.6v5.2c0 4.1 2.9 7.1 7 8.4 4.1-1.3 7-4.3 7-8.4V6.6L12 3.8Z"/><path d="m9.2 12 2 2 3.6-3.8"/>',
  archive: '<rect x="3.5" y="4.6" width="17" height="4.2" rx="1.4"/><path d="M5 8.8v9.4a1.6 1.6 0 0 0 1.6 1.6h10.8a1.6 1.6 0 0 0 1.6-1.6V8.8"/><path d="M10 12.4h4"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.6V12l3 2"/>',
  check: '<path d="m5.4 12.6 4.2 4.2 9-9.4"/>',
  play: '<path d="M8 5.4 18.6 12 8 18.6V5.4Z"/>',
  external: '<path d="M14 4.6h5.4V10"/><path d="M19.4 4.6 11 13"/><path d="M18 14.4v4a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 18.4V7.6A1.6 1.6 0 0 1 5.6 6h4"/>',
  terminal: '<rect x="3.4" y="4.6" width="17.2" height="14.8" rx="2.2"/><path d="m7.6 10 2.2 2.2-2.2 2.2"/><path d="M12.6 14.4h3.8"/>',
  wrench: '<path d="M15.2 4.4a5 5 0 0 0-5.9 6.3L4 16v4h4l5.3-5.3a5 5 0 0 0 6.3-5.9l-3 3-2.4-2.4 3-3Z"/>',
  gamepad: '<rect x="3" y="8" width="18" height="9" rx="4.5"/><path d="M8 12.5h3M9.5 11v3M15.6 12h.01M17.6 13.6h.01"/>',
  star: '<path d="M12 4.6 13.9 10l5.6.3-4.4 3.6 1.5 5.4L12 16.4 7.4 19.3l1.5-5.4L4.5 10.3 10.1 10 12 4.6Z"/>',
  bell: '<path d="M6.6 16.6V11a5.4 5.4 0 0 1 10.8 0v5.6l1.6 2H5l1.6-2Z"/><path d="M10 20.4a2 2 0 0 0 4 0"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  save: '<path d="M5 4.6h11L19.4 8v11.4a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 19.4V6.2A1.6 1.6 0 0 1 5.6 4.6Z"/><path d="M8 4.6v5h7v-5"/><rect x="7.6" y="13.2" width="8.8" height="7.2" rx="1.2"/>',
  loop: '<path d="M4.6 11.2a7.4 7.4 0 0 1 12.9-4.4l1.9 1.8"/><path d="M19.4 4v4.6h-4.6"/><path d="M19.4 12.8a7.4 7.4 0 0 1-12.9 4.4l-1.9-1.8"/><path d="M4.6 20v-4.6h4.6"/>',
  box: '<path d="M12 3.6 20 8v8l-8 4.4L4 16V8l8-4.4Z"/><path d="M4 8l8 4.4L20 8"/><path d="M12 12.4v8"/>',
  ram: '<rect x="2.5" y="7" width="19" height="8" rx="1.6"/><path d="M6 15v2.6M9.5 15v2.6M13 15v2.6M16.5 15v2.6"/><path d="M7.5 10h9"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2.4"/><path d="M9.5 2.8v3.2M14.5 2.8v3.2M9.5 18v3.2M14.5 18v3.2M2.8 9.5h3.2M2.8 14.5h3.2M18 9.5h3.2M18 14.5h3.2"/>',
  hdd: '<rect x="3" y="5" width="18" height="14" rx="2.4"/><path d="M3 12h18"/><circle cx="7" cy="15.4" r="1"/><circle cx="11" cy="15.4" r="1"/>',
  gpu: '<rect x="2.5" y="5.5" width="17" height="11" rx="2"/><circle cx="8" cy="11" r="2.4"/><path d="M12.5 8.5h4M12.5 13.5h4"/><path d="M6 16.5v2M16 16.5v2"/>'
}

const markup = computed(() => {
  const body = paths[props.name] || ''
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
})
</script>

<template>
  <span class="ico" v-html="markup" />
</template>
