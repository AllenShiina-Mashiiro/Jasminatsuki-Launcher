import { bridge } from './bridge'
import { logger } from './logger'
import { gameAssetsDir, gameMetaFile, gameVersionsFile, gameHistoryFile } from './paths'

function extOfDataUrl(dataUrl) {
  const mime = String(dataUrl || '').match(/^data:([^;,]+)/i)?.[1]?.toLowerCase()
  const extensions = {
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/x-icon': 'ico',
    'image/vnd.microsoft.icon': 'ico',
    'image/svg+xml': 'svg'
  }
  return extensions[mime] || 'jpg'
}

function fnv(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

/**
 * 把 dataURL 落盘到 data\<游戏名>\assets\<kind>-<hash>.<ext>
 * 同名（同内容）直接跳过 —— 天然去重。
 */
export async function persistImage(game, kind, dataUrl) {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null
  const ext = extOfDataUrl(dataUrl)
  const path = `${gameAssetsDir(game.id)}\\${kind}-${fnv(dataUrl)}.${ext}`
  const ok = await bridge.writeDataUrl(path, dataUrl, true)
  if (ok) logger.info(`资源已落盘 ${path}`)
  return ok ? path : null
}

/** 元信息 + 版本记录写回 data\<游戏名>\ */
export async function persistGameMeta(game) {
  const meta = {
    name: game.name,
    mode: game.mode,
    path: game.path,
    exec: game.exec,
    compat: !!game.compat,
    icon: game.icon || '',
    presentation: game.presentation,
    updatedAt: new Date().toISOString()
  }
  await bridge.writeText(gameMetaFile(game.id), JSON.stringify(meta, null, 2))

  const versions = (game.versions || []).map((v) => ({
    id: v.id,
    label: v.label,
    channel: v.channel,
    path: v.path,
    sizeBytes: v.sizeBytes || 0,
    fileCount: v.fileCount || 0,
    isLatest: !!v.isLatest,
    playSeconds: v.playSeconds || 0,
    lastPlayedAt: v.lastPlayedAt || null,
    snapshotAt: v.snapshot?.at || null,
    presentation: v.presentation || null
  }))
  await bridge.writeText(gameVersionsFile(game.id), JSON.stringify({ versions }, null, 2))
  await bridge.writeText(gameHistoryFile(game.id), JSON.stringify(game.history || [], null, 2))
}

/** 保存展示信息时顺带落盘图片 */
export async function syncGameAssets(game) {
  if (!game) return
  const p = game.presentation || {}
  if (p.cover?.startsWith('data:')) {
    const saved = await persistImage(game, 'cover', p.cover)
    if (saved) p.cover = saved
  }
  if (p.background?.startsWith('data:')) {
    const saved = await persistImage(game, 'background', p.background)
    if (saved) p.background = saved
  }
  if (game.icon?.startsWith('data:')) {
    const saved = await persistImage(game, 'icon', game.icon)
    if (saved) game.icon = saved
  }
  await persistGameMeta(game)
  await cleanupAssets(game)
}
/** 把外部视频/GIF 复制进 assets，返回目标路径 */
export async function importMedia(game, kind, srcPath) {
  if (!srcPath) return null
  const ext = (srcPath.split('.').pop() || 'mp4').toLowerCase()
  const base = srcPath.split(/[\\/]/).pop() || `media.${ext}`
  const hash = fnv(base + Date.now())
  const dest = `${gameAssetsDir(game.id)}\\${kind}-${hash}.${ext}`
  const ok = await bridge.copyFile(srcPath, dest)
  if (ok) logger.info(`媒体已复制 ${dest}`)
  return ok ? dest : null
}

/** 清掉 assets 里不再被引用的 cover/background/icon 文件 */
export async function cleanupAssets(game) {
  const dir = gameAssetsDir(game.id)
  const files = await bridge.listFiles(dir, 500)
  if (!files || !files.length) return

  const p = game.presentation || {}
  const keep = new Set()
  for (const v of [p.cover, p.background, game.icon]) {
    if (v && !v.startsWith('data:')) keep.add(v.split(/[\\/]/).pop())
  }
  // dataURL 的图按哈希命名规则也能算出来，这里统一按「当前哈希」保留
  for (const [kind, val] of [['cover', p.cover], ['background', p.background], ['icon', game.icon]]) {
    if (val?.startsWith('data:')) {
      const ext = extOfDataUrl(val)
      keep.add(`${kind}-${fnv(val)}.${ext}`)
    }
  }

  let removed = 0
  for (const f of files) {
    const name = f.path.split(/[\\/]/).pop()
    if (!/^(cover|background|icon)-/i.test(name)) continue
    if (keep.has(name)) continue
    if (await bridge.removeFile(`${dir}\\${name}`)) removed++
  }
  if (removed) logger.info(`清理孤儿资源 ${removed} 个`)
}