import { reactive, computed } from 'vue'
import { dict } from './dict'

export const LOCALES = [
  { v: 'zh-CN', label: '简体中文' },
  { v: 'ja-JP', label: '日本語' },
  { v: 'en-US', label: 'English' }
]

const state = reactive({ locale: 'zh-CN' })

export const locale = computed(() => state.locale)

export function setLocale(v) {
  if (LOCALES.some((l) => l.v === v)) state.locale = v
}

/**
 * t('key', { name: 'x', n: 3 })
 * 找不到 key 时回退中文，再回退 key 本身。
 */
export function t(key, params) {
  const entry = dict[key]
  let str = entry ? entry[state.locale] ?? entry.zh : key
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.split(`{${k}}`).join(String(v))
    }
  }
  return str
}

/** 模板里直接用 $t */
export const i18nPlugin = {
  install(app) {
    app.config.globalProperties.$t = t
    app.provide('t', t)
  }
}