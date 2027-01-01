/**
 * 项目目录约定（根目录可配置，不再写死盘符）
 */

export const DIRS = { root: '', data: '', games: '', backup: '', user: '', log: '' }

export function setRoot(p) {
  if (!p) return
  DIRS.root = p
  DIRS.data = p + '\\data'
  DIRS.games = p + '\\games'
  DIRS.backup = p + '\\backup'
  DIRS.user = p + '\\user'
  DIRS.log = p + '\\log'
}

// 默认值：可以用设置里的「启动器根目录」覆盖
setRoot('D:\\Project\\Jasminatsuki')

export const TOP_DIRS = () => [DIRS.data, DIRS.games, DIRS.backup, DIRS.user, DIRS.log]

export function safeName(name) {
  return (
    String(name || '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim() || 'untitled'
  )
}

export function gameDir(name) {
  return `${DIRS.data}\\${safeName(name)}`
}

export function gameAssetsDir(name) {
  return `${gameDir(name)}\\assets`
}

export function gameBackupDir(name) {
  return `${gameDir(name)}\\backup`
}

export function gameMetaFile(name) {
  return `${gameDir(name)}\\meta.json`
}

export function gameVersionsFile(name) {
  return `${gameDir(name)}\\versions.json`
}

export function gameHistoryFile(name) {
  return `${gameDir(name)}\\history.json`
}

export function gameVersionsDir(name) {
  return gameDir(name) + '\\versions'
}

export function gameDirs(name) {
  return [gameDir(name), gameAssetsDir(name), gameBackupDir(name), gameVersionsDir(name)]
}

/** 离线游戏：<游戏根>\updata\<版本号>\ */
export function versionDirOf(gamePath, label) {
  return `${gamePath}\\updata\\${safeName(label)}`
}

export function backupSourceDir(name) {
  return `${DIRS.backup}\\${safeName(name)}`
}