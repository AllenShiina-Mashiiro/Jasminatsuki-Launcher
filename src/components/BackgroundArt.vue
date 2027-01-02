<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { bridge } from '../services/bridge'

const props = defineProps({
  cover: { type: Object, default: () => ({ type: 'gradient', value: 'violet' }) }
})

/* 内置的动态封面配方：后续接「远程封面 URL / 视频」时只需换成 type: image|video */
const gradients = {
  violet: `radial-gradient(880px 700px at 63% 30%, rgba(158,132,255,.32), transparent 62%),
           radial-gradient(760px 640px at 84% 68%, rgba(86,202,220,.16), transparent 66%),
           radial-gradient(1100px 860px at 10% 86%, rgba(74,46,110,.55), transparent 70%),
           linear-gradient(158deg,#0a0814 0%,#16112a 42%,#0b0918 100%)`,
  teal: `radial-gradient(820px 680px at 58% 28%, rgba(96,232,214,.3), transparent 62%),
         radial-gradient(720px 600px at 82% 74%, rgba(120,150,255,.2), transparent 66%),
         radial-gradient(1000px 800px at 12% 82%, rgba(18,80,90,.6), transparent 70%),
         linear-gradient(158deg,#061213 0%,#0d2130 44%,#07131a 100%)`,
  rose: `radial-gradient(860px 700px at 60% 30%, rgba(255,150,190,.26), transparent 62%),
         radial-gradient(740px 640px at 84% 70%, rgba(190,150,255,.24), transparent 66%),
         radial-gradient(1080px 840px at 14% 84%, rgba(96,36,64,.55), transparent 70%),
         linear-gradient(158deg,#120812 0%,#25101f 44%,#12070f 100%)`,
  deep: `radial-gradient(900px 720px at 62% 32%, rgba(120,150,255,.26), transparent 62%),
         radial-gradient(760px 620px at 86% 72%, rgba(70,200,190,.14), transparent 66%),
         radial-gradient(1100px 860px at 10% 84%, rgba(16,30,70,.6), transparent 70%),
         linear-gradient(158deg,#05070f 0%,#0a1226 46%,#050810 100%)`
}

const isVideo = computed(() => props.cover?.type === 'video')
const isGif = computed(() => props.cover?.type === 'gif')
const videoSrc = computed(() => bridge.assetUrl(props.cover?.value || ''))

const bgStyle = computed(() => {
  const c = props.cover || { type: 'gradient', value: 'violet' }
  if (c.type === 'image') return { backgroundImage: `url("${c.value}")`, backgroundSize: 'cover' }
  return { backgroundImage: gradients[c.value] || gradients.violet }
})

const petals = [0, 60, 120, 180, 240, 300]
const PETAL = 'M0 0 C -58 -92 -68 -232 0 -300 C 68 -232 58 -92 0 0 Z'
const motes = [
  [212, 148, 9, -24, 0.3], [402, 96, 6, 18, 0.22], [138, 372, 7, 42, 0.18],
  [356, 452, 10, -12, 0.26], [1244, 132, 8, 26, 0.24], [1428, 246, 6, -34, 0.18],
  [1332, 420, 11, 14, 0.2], [1188, 512, 7, -20, 0.16], [806, 118, 6, 34, 0.14]
]

/* 鼠标视差：位移量很小，避免头晕 */
const mx = ref(0)
const my = ref(0)
let raf = 0
function onMove(e) {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(() => {
    mx.value = (e.clientX / window.innerWidth - 0.5) * 14
    my.value = (e.clientY / window.innerHeight - 0.5) * 10
  })
}
onMounted(() => window.addEventListener('mousemove', onMove))
onBeforeUnmount(() => {
  window.removeEventListener('mousemove', onMove)
  cancelAnimationFrame(raf)
})

const mediaTransform = computed(
  () => `translate3d(${mx.value}px, ${my.value}px, 0) scale(1.06)`
)
</script>

<template>
  <div class="bg" aria-hidden="true">
    <video
      v-if="isVideo"
      class="bg-media"
      :style="{ transform: mediaTransform }"
      :src="videoSrc"
      autoplay
      loop
      muted
      playsinline
    />
    <img
      v-else-if="isGif"
      class="bg-media"
      :style="{ transform: mediaTransform }"
      :src="videoSrc"
      alt=""
    />
    <div v-else class="bg-media" :style="[bgStyle, { transform: mediaTransform }]" />

    <svg class="bg-bloom" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="petal" cx="50%" cy="92%" r="96%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.3" />
          <stop offset="52%" stop-color="#d6c6ff" stop-opacity="0.09" />
          <stop offset="100%" stop-color="#8f6fe0" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.42" />
          <stop offset="42%" stop-color="#cbb4ff" stop-opacity="0.14" />
          <stop offset="100%" stop-color="#a98fe4" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="hazea" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#7fe3dd" stop-opacity="0.16" />
          <stop offset="100%" stop-color="#7fe3dd" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="hazeb" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#b58cff" stop-opacity="0.18" />
          <stop offset="100%" stop-color="#b58cff" stop-opacity="0" />
        </radialGradient>
        <filter id="soft" x="-45%" y="-45%" width="190%" height="190%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="softer" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="42" />
        </filter>
      </defs>

      <ellipse cx="1010" cy="330" rx="520" ry="470" fill="url(#hazeb)" filter="url(#softer)" />
      <ellipse cx="1330" cy="600" rx="420" ry="340" fill="url(#hazea)" filter="url(#softer)" />
      <ellipse cx="330" cy="720" rx="480" ry="380" fill="url(#hazeb)" filter="url(#softer)" />

      <g filter="url(#soft)" transform="translate(1012 336)">
        <g v-for="(deg, i) in petals" :key="'o' + i" :transform="`rotate(${deg})`">
          <path :d="PETAL" fill="url(#petal)" opacity="0.85" />
        </g>
        <g opacity="0.5">
          <path v-for="(deg, i) in petals" :key="'i' + i" :d="PETAL" fill="url(#petal)"
                :transform="`rotate(${deg + 30}) scale(0.56)`" />
        </g>
        <circle r="150" fill="url(#core)" />
      </g>

      <g filter="url(#soft)">
        <ellipse v-for="(m, i) in motes" :key="'m' + i" :cx="m[0]" :cy="m[1]"
                 :rx="m[2]" :ry="m[2] * 1.9"
                 :transform="`rotate(${m[3]} ${m[0]} ${m[1]})`"
                 fill="#ffffff" :opacity="m[4]" />
      </g>
    </svg>

    <div class="bg-rays" />
    <div class="bg-shade" />
    <div class="bg-grain" />
  </div>
</template>