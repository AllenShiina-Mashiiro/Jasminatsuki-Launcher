import { bridge } from './bridge'
import { logger } from './logger'
import { backupSourceDir } from './paths'

const MAX_FILES = 50000

export async function takeSnapshot(game, version, { withHash = false } = {}) {
  if (!version?.path) return null
  const files = await bridge.listFiles(version.path, MAX_FILES)
  if (!files || !files.length) {
    logger.warn(`快照跳过：目录不存在或为空 ${version.path}`)
    return null
  }
  const hashes = withHash ? await bridge.hashFiles(version.path, files.map((f) => f.path)) : null
  const snapshot = {
    at: new Date().toISOString(),
    label: version.label,
    root: version.path,
    hashed: !!hashes,
    fileCount: files.length,
    bytes: files.reduce((s, f) => s + (f.size || 0), 0),
    files: files.map((f, i) => ({ path: f.path, size: f.size || 0, hash: hashes ? hashes[i] ?? null : null }))
  }
  version.snapshot = snapshot
  version.sizeBytes = snapshot.bytes
  version.fileCount = snapshot.fileCount
  logger.ok(`快照 ${version.label}：${snapshot.fileCount} 个文件 / ${(snapshot.bytes / 1e9).toFixed(2)} GB`)
  return snapshot
}

export async function verifyVersion(version, { onProgress, isCancelled } = {}) {
  const snap = version?.snapshot
  if (!snap) {
    return { ok: false, reason: 'no-snapshot', total: 0, bytes: 0, missing: [], changed: [], ms: 0, snapshotAt: null, cancelled: false }
  }
  const t0 = Date.now()
  const list = snap.files || []
  const result = { ok: true, reason: null, total: list.length, bytes: 0, missing: [], changed: [], ms: 0, snapshotAt: snap.at, cancelled: false }

  for (let i = 0; i < list.length; i += 200) {
    if (isCancelled?.()) {
      result.cancelled = true
      break
    }
    const batch = list.slice(i, i + 200)
    const stats = await bridge.statFiles(snap.root, batch)
    batch.forEach((f, k) => {
      const st = stats ? stats[k] : { exists: true, size: f.size }
      if (!st.exists) result.missing.push(f.path)
      else if (st.size !== f.size) result.changed.push({ path: f.path, expect: f.size, actual: st.size })
      result.bytes += st.size || 0
    })
    onProgress?.({ done: Math.min(i + 200, list.length), total: list.length, percent: Math.round((Math.min(i + 200, list.length) / list.length) * 100) })
  }

  result.ok = !result.cancelled && result.missing.length === 0 && result.changed.length === 0
  result.ms = Date.now() - t0
  logger[result.cancelled ? 'warn' : result.ok ? 'ok' : 'warn'](
    `校验 ${version.label}：${list.length} 项，缺失 ${result.missing.length}，变更 ${result.changed.length}${result.cancelled ? '（已取消）' : ''}`
  )
  return result
}

export async function hasBackup(game) {
  const files = await bridge.listFiles(backupSourceDir(game.name), 1)
  return !!(files && files.length)
}

/**
 * 只补缺失/变更的文件，绝不整目录复制 —— 从根上避免重复文件。
 */
export async function repairMissing(game, version, report, { onProgress, isCancelled } = {}) {
  const from = backupSourceDir(game.name)
  const to = version?.path
  if (!to) return { ok: false, copied: 0, failed: 0 }

  const targets = [...(report?.missing || []), ...(report?.changed || []).map((c) => c.path)]
  if (!targets.length) return { ok: true, copied: 0, failed: 0 }

  let copied = 0
  let failed = 0
  for (let i = 0; i < targets.length; i++) {
    if (isCancelled?.()) break
    const rel = targets[i]
    const ok = await bridge.copyFile(`${from}\\${rel}`, `${to}\\${rel}`)
    if (ok) copied++
    else failed++
    onProgress?.({ done: i + 1, total: targets.length, percent: Math.round(((i + 1) / targets.length) * 100) })
  }
  logger[copied ? 'ok' : 'warn'](`修复 ${game.name}：补回 ${copied} 个文件，失败 ${failed} 个`)
  return { ok: failed === 0, copied, failed }
}