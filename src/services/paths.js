/**
 * Jasminatsuki 统一目录布局。
 * root 由 Rust 根据当前启动器可执行文件所在目录提供，不写死开发机路径。
 */
export const DIRS = {
  root: '',
  data: '',
  games: '',
  log: '',
  user: '',
  online: '',
  fcaspg: '',
  launcherDownload: ''
}

const join = (...parts) => parts.filter(Boolean).join('\\').replace(/\\+/g, '\\')

export function setRoot(root) {
  if (!root) return
  DIRS.root = root.replace(/[\\/]+$/, '')
  for (const key of ['data', 'games', 'log', 'user', 'online', 'fcaspg', 'launcherDownload']) {
    DIRS[key] = join(DIRS.root, key)
  }
}

export const TOP_DIRS = () => [
  DIRS.data,
  DIRS.games,
  DIRS.log,
  DIRS.user,
  DIRS.online,
  DIRS.fcaspg,
  DIRS.launcherDownload
]

export function safeName(value) {
  return String(value || 'untitled')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim() || 'untitled'
}

const idOf = (gameOrId) => typeof gameOrId === 'string' ? gameOrId : gameOrId?.id
export function gameDir(gameOrId) {
  const id = idOf(gameOrId)
  if (!id) throw new Error('game id is required')
  return join(DIRS.data, id)
}
export function gameAssetsDir(gameOrId) { return join(gameDir(gameOrId), 'assets') }
export function gameBackupDir(gameOrId) { return join(gameDir(gameOrId), 'backup') }
export function gameMetaFile(gameOrId) { return join(gameDir(gameOrId), 'meta.json') }
export function gameVersionsFile(gameOrId) { return join(gameDir(gameOrId), 'versions.json') }
export function gameHistoryFile(gameOrId) { return join(gameDir(gameOrId), 'history.json') }
export function gameVersionsDir(gameOrId) { return join(DIRS.games, idOf(gameOrId)) }
export function versionDataDir(gameOrId, versionOrId) {
  const versionId = typeof versionOrId === 'string' ? versionOrId : versionOrId?.id
  if (!versionId) throw new Error('version id is required')
  return join(gameDir(gameOrId), 'versions', versionId)
}
export function gameDirs(gameOrId) {
  return [gameDir(gameOrId), gameAssetsDir(gameOrId), gameBackupDir(gameOrId), gameVersionsDir(gameOrId)]
}
export function versionDirOf(gameOrId, versionOrId, label) {
  const gameId = idOf(gameOrId)
  const versionId = typeof versionOrId === 'string' ? versionOrId : versionOrId?.id
  const versionLabel = label ?? (typeof versionOrId === 'object' ? versionOrId?.label : '')
  if (!gameId || !versionId) throw new Error('game id and version id are required')
  return join(DIRS.games, gameId, `${safeName(versionLabel || 'version')}-${versionId}`)
}
export function backupSourceDir(gameOrId) { return gameBackupDir(gameOrId) }
