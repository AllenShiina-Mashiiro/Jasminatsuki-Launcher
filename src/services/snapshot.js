import { bridge } from './bridge'
import { logger } from './logger'
import { backupSourceDir } from './paths'

const MAX_FILES = 50000
const HASH_BATCH_SIZE = 200
const SHA256_RE = /^[a-f0-9]{64}$/i

function safeRelativePath(value) {
  const path = String(value || '').replace(/\\/g, '/')
  if (!path || path.startsWith('/') || /^[a-z]:/i.test(path)) return false
  return path.split('/').every((part) => part && part !== '.' && part !== '..')
}

async function hashInBatches(root, files, onProgress, isCancelled) {
  const hashes = []
  for (let i = 0; i < files.length; i += HASH_BATCH_SIZE) {
    if (isCancelled?.()) return null
    const batch = files.slice(i, i + HASH_BATCH_SIZE)
    const result = await bridge.hashFiles(root, batch.map((file) => file.path))
    if (!Array.isArray(result) || result.length !== batch.length ||
        result.some((hash) => !SHA256_RE.test(hash || ''))) return null
    hashes.push(...result.map((hash) => hash.toLowerCase()))
    const done = Math.min(i + batch.length, files.length)
    onProgress?.({ done, total: files.length, percent: Math.round((done / files.length) * 100) })
  }
  return hashes
}

export async function takeSnapshot(game, version, { withHash = true, onProgress, isCancelled } = {}) {
  if (!version?.path) return null
  const files = await bridge.listFiles(version.path, MAX_FILES)
  if (!files || !files.length) {
    logger.warn('快照跳过：目录不存在或为空 ' + version.path)
    return null
  }

  const normalized = files
    .filter((file) => safeRelativePath(file.path))
    .map((file) => ({ path: String(file.path), size: Number(file.size) || 0 }))
  if (normalized.length !== files.length) {
    logger.warn('快照跳过：发现不安全的相对路径（' + (files.length - normalized.length) + ' 项）')
    return null
  }
  if (isCancelled?.()) return null

  const hashes = withHash ? await hashInBatches(version.path, normalized, onProgress, isCancelled) : null
  if (isCancelled?.()) return null
  const hasCompleteHashes = Array.isArray(hashes) && hashes.length === normalized.length
  const snapshot = {
    at: new Date().toISOString(),
    label: version.label,
    root: version.path,
    hashed: hasCompleteHashes,
    hashAlgorithm: hasCompleteHashes ? 'sha256' : null,
    fileCount: normalized.length,
    bytes: normalized.reduce((sum, file) => sum + file.size, 0),
    files: normalized.map((file, index) => ({
      ...file,
      hash: hasCompleteHashes ? hashes[index] : null
    }))
  }

  version.snapshot = snapshot
  version.sizeBytes = snapshot.bytes
  version.fileCount = snapshot.fileCount
  logger.ok('快照 ' + version.label + '：' + snapshot.fileCount + ' 个文件 / ' +
    (snapshot.bytes / 1e9).toFixed(2) + ' GB' + (hasCompleteHashes ? '（SHA-256）' : '（仅文件清单）'))
  return snapshot
}

export async function verifyVersion(version, { onProgress, isCancelled } = {}) {
  const snap = version?.snapshot
  if (!snap) {
    return { ok: false, reason: 'no-snapshot', total: 0, bytes: 0, missing: [], changed: [], unverifiable: [], ms: 0, snapshotAt: null, cancelled: false }
  }

  const t0 = Date.now()
  const list = Array.isArray(snap.files) ? snap.files : []
  const hasHashes = snap.hashAlgorithm === 'sha256' && list.every((file) => SHA256_RE.test(file.hash || ''))
  const result = {
    ok: false,
    reason: null,
    total: list.length,
    bytes: 0,
    missing: [],
    changed: [],
    unverifiable: hasHashes ? [] : list.map((file) => file.path),
    ms: 0,
    snapshotAt: snap.at || null,
    cancelled: false
  }

  if (!list.length) {
    result.reason = 'empty-snapshot'
    result.ms = Date.now() - t0
    return result
  }

  for (let i = 0; i < list.length; i += HASH_BATCH_SIZE) {
    if (isCancelled?.()) {
      result.cancelled = true
      break
    }
    const batch = list.slice(i, i + HASH_BATCH_SIZE)
    const stats = await bridge.statFiles(snap.root, batch)
    if (!Array.isArray(stats) || stats.length !== batch.length) {
      result.reason = 'stat-unavailable'
      result.ms = Date.now() - t0
      return result
    }
    batch.forEach((file, index) => {
      if (!safeRelativePath(file.path)) {
        result.changed.push({ path: file.path, reason: 'unsafe-path' })
        return
      }
      const stat = stats[index]
      if (!stat?.exists) result.missing.push(file.path)
      else if (stat.size !== file.size) result.changed.push({ path: file.path, expect: file.size, actual: stat.size, reason: 'size' })
      result.bytes += stat?.size || 0
    })
    const done = Math.min(i + batch.length, list.length)
    onProgress?.({ done, total: list.length, percent: Math.round((done / list.length) * 100) })
  }

  if (!result.cancelled && hasHashes && result.missing.length === 0 && result.changed.length === 0) {
    const hashes = await hashInBatches(snap.root, list, onProgress, isCancelled)
    if (!hashes && isCancelled?.()) {
      result.cancelled = true
    } else if (!hashes) {
      result.reason = 'hash-unavailable'
    } else {
      hashes.forEach((hash, index) => {
        if (hash !== list[index].hash.toLowerCase()) {
          result.changed.push({ path: list[index].path, expect: list[index].hash, actual: hash, reason: 'sha256' })
        }
      })
    }
  } else if (!hasHashes && !result.cancelled) {
    result.reason = 'legacy-no-sha256'
  }

  result.ok = !result.cancelled && !result.reason && result.missing.length === 0 && result.changed.length === 0
  result.ms = Date.now() - t0
  logger[result.cancelled ? 'warn' : result.ok ? 'ok' : 'warn'](
    '校验 ' + version.label + '：' + list.length + ' 项，缺失 ' + result.missing.length +
    '，变更 ' + result.changed.length + '，无法校验 ' + result.unverifiable.length +
    (result.cancelled ? '（已取消）' : '')
  )
  return result
}

export async function hasBackup(game) {
  const files = await bridge.listFiles(backupSourceDir(game.id), 1)
  return !!(files && files.length)
}

export async function repairMissing(game, version, report, { onProgress, isCancelled } = {}) {
  const from = backupSourceDir(game.id)
  const to = version?.path
  if (!to) return { ok: false, copied: 0, failed: 0, cancelled: false }

  const targets = [...(report?.missing || []), ...(report?.changed || []).map((item) => item.path)]
    .filter((path, index, all) => safeRelativePath(path) && all.indexOf(path) === index)
  if (!targets.length) return { ok: true, copied: 0, failed: 0, cancelled: false }

  let copied = 0
  let failed = 0
  let cancelled = false
  for (let i = 0; i < targets.length; i++) {
    if (isCancelled?.()) {
      cancelled = true
      break
    }
    const rel = targets[i].replace(/\//g, '\\')
    const ok = await bridge.copyFile(from + '\\' + rel, to + '\\' + rel)
    if (ok) copied++
    else failed++
    onProgress?.({ done: i + 1, total: targets.length, percent: Math.round(((i + 1) / targets.length) * 100) })
  }
  logger[copied ? 'ok' : 'warn']('修复 ' + game.name + '：补回 ' + copied + ' 个文件，失败 ' + failed + ' 个')
  return { ok: failed === 0 && !cancelled, copied, failed, cancelled }
}
