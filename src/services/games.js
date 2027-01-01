import { uuid } from './uuid'
import { versionDirOf, safeName } from './paths'

export const DEFAULT_LAUNCH = { dx: 'auto', jaLocale: false, memoryOpt: false, maxMemMB: 8192 }

/** 展示信息：封面 / 背景 / 标题 分开存 */
export const EMPTY_PRESENTATION = {
  title: '',
  subtitle: '',
  description: '',
  cover: '',
  background: '',
  backgroundKind: 'image',
  coverTone: 'violet'
}

export function bumpVersion(label) {
  const parts = String(label || '1.0.0').split('.').map((n) => parseInt(n, 10) || 0)
  while (parts.length < 3) parts.push(0)
  parts[2] += 1
  return parts.join('.')
}

const BAD = /(unins|uninst|setup|install|update|crash|report|helper|launcher|redist|vc_?redist|dxsetup|config|readme)/i

export function detectExe(exes, gameName) {
  if (!exes || !exes.length) return ''
  const name = safeName(gameName || '').toLowerCase()
  const scored = exes.map((e) => {
    const base = e.replace(/\.exe$/i, '')
    let s = 0
    if (name && base.toLowerCase().includes(name)) s += 100
    if (name && name.includes(base.toLowerCase())) s += 60
    if (BAD.test(base)) s -= 80
    if (/^(game|start|main|play|launch)$/i.test(base)) s += 40
    if (e.length < 12) s += 5
    return { e, s }
  })
  scored.sort((a, b) => b.s - a.s)
  return scored[0].e
}

export function makeVersion({ label, path, channel = 'local', root }) {
  return {
    id: uuid(),
    label,
    channel,
    path: path || root,
    root: root || path,
    addedAt: new Date().toISOString(),
    sizeBytes: 0,
    fileCount: 0,
    isLatest: false,
    playSeconds: 0,
    lastPlayedAt: null,
    isolationReady: false,
    snapshot: null,
    // 为空则继承游戏的展示信息
    presentation: { ...EMPTY_PRESENTATION },
    launch: { ...DEFAULT_LAUNCH }
  }
}

export function makeGame({ name, path, exec, mode = 'offline' }) {
  return {
    id: uuid(),
    name,
    slug: safeName(name),
    mode,
    path,
    exec,
    compat: false,
    dlssDisabled: false,
    addedAt: new Date().toISOString(),
    activeVersionId: null,
    // 游戏级展示信息（版本可覆盖）
    presentation: {
      ...EMPTY_PRESENTATION,
      title: name,
      subtitle: mode === 'online' ? '在线游戏' : '离线游戏',
      coverTone: 'violet'
    },
    icon: '',
    history: [],
    versions: []
  }
}

/** 版本 → 生效的展示信息（空字段回落到游戏级） */
export function presentationOf(game, version) {
  const g = game?.presentation || EMPTY_PRESENTATION
  const v = version?.presentation || {}
  const pick = (k) => (v[k] !== undefined && v[k] !== '' ? v[k] : g[k])
  return {
    title: pick('title'),
    subtitle: pick('subtitle'),
    description: pick('description'),
    cover: pick('cover'),
    background: pick('background'),
    backgroundKind: pick('backgroundKind'),
    coverTone: pick('coverTone')
  }
}