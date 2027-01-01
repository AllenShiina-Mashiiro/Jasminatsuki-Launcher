import { bridge } from './bridge'
import { logger } from './logger'

/**
 * 文件校验 / 修复
 *
 * 清单兼容两种格式：
 *   1) { files: [{ path, size, sha256 }] }
 *   2) { "bin/x.dll": { size, md5 } }        ← 鸣潮 filechecklist.json 风格
 */
export function parseManifest(raw) {
  if (!raw || typeof raw !== 'object') return []
  if (Array.isArray(raw.files)) {
    return raw.files
      .filter((f) => f && f.path)
      .map((f) => ({ path: String(f.path), size: Number(f.size ?? 0), hash: f.sha256 ?? f.hash ?? f.md5 ?? null }))
  }
  return Object.entries(raw)
    .filter(([k]) => typeof k === 'string')
    .map(([path, v]) => ({
      path,
      size: Number(v?.size ?? 0),
      hash: v?.sha256 ?? v?.md5 ?? null
    }))
}

/** 生成本地示例清单，用于在没有远端清单时也能演示校验流程 */
export function mockManifest(version) {
  const base = ['bin/game.exe', 'bin/engine.dll', 'data/pak0.pak', 'data/pak1.pak', 'data/audio.pak', 'config/default.ini']
  return base.map((p, i) => ({
    path: p,
    size: 1_000_000 + i * 250_000,
    hash: null
  }))
}

/**
 * 执行校验。返回报告：
 *   { ok, mock, total, checked, missing[], mismatch[], bytes, ms }
 */
export async function verifyVersion({ version, manifest, onProgress }) {
  const list = (manifest?.length ? manifest : version?.manifest) || []
  const t0 = Date.now()

  if (!list.length) {
    return { ok: false, reason: 'no-manifest', total: 0, checked: 0, missing: [], mismatch: [], bytes: 0, ms: 0 }
  }

  const stats = await bridge.statFiles(version?.path ?? '', list)
  const mock = !stats

  const result = {
    ok: true,
    mock,
    reason: null,
    total: list.length,
    checked: 0,
    missing: [],
    mismatch: [],
    bytes: 0,
    ms: 0
  }

  for (let i = 0; i < list.length; i++) {
    const f = list[i]
    const s = mock
      ? { exists: hashOf(f.path) % 23 !== 0, size: f.size }
      : stats[i] || { exists: false, size: 0 }

    if (!s.exists) result.missing.push(f.path)
    else if (f.size && s.size !== f.size) result.mismatch.push({ ...f, actual: s.size })

    result.checked++
    result.bytes += s.size || 0
    onProgress?.({
      done: result.checked,
      total: result.total,
      percent: Math.round((result.checked / result.total) * 100)
    })
  }

  result.ok = result.missing.length === 0 && result.mismatch.length === 0
  result.ms = Date.now() - t0

  logger[result.ok ? 'ok' : 'warn'](
    `校验 ${version?.label ?? ''}：${result.checked}/${result.total} 通过，缺失 ${result.missing.length}，大小不符 ${result.mismatch.length}${mock ? '（演示数据）' : ''}`
  )

  return result
}

function hashOf(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}