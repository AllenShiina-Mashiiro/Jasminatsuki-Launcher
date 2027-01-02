/**
 * 版本隔离目录统一落在 data/<gameId>/versions/<versionId>。
 * 这与 paths.js 的 versionDataDir 保持同一规则，避免出现第二套 versions 根目录。
 */
import { versionDataDir } from './paths'

export const SUBDIRS = ['saves', 'config', 'screenshots', 'logs']

export function versionRoot(gameId, versionId) {
  return versionDataDir(gameId, versionId)
}

export function dirsOf(gameId, versionId) {
  const root = versionRoot(gameId, versionId)
  const out = { root }
  for (const name of SUBDIRS) out[name] = `${root}\\\\${name}`
  return out
}

export function planDirs(gameId, versionId) {
  const dirs = dirsOf(gameId, versionId)
  return [dirs.root, ...SUBDIRS.map((name) => dirs[name])]
}

export function isolationLabel(version) {
  if (!version) return '未知'
  return version.isolationReady ? '已建立' : '待创建'
}
