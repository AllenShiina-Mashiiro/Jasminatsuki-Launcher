/**
 * 版本隔离
 *
 * 约定：每个版本一个独立根目录
 *   <LAUNCHER_HOME>\versions\<versionId>\
 *     ├─ saves\        存档
 *     ├─ config\       配置
 *     ├─ screenshots\  截图
 *     └─ logs\         游戏日志
 *
 * 启动时把 root 通过 JASMINATSUKI_DATA_DIR 交给游戏侧；
 * 对不认这个变量的游戏，再用目录联接把游戏自己的 saves 指过来（后续实现）。
 */

import { DIRS } from './paths'

export const getLauncherHome = () => DIRS.data

export const SUBDIRS = ['saves', 'config', 'screenshots', 'logs']

export function versionRoot(id) {
  return `${getLauncherHome()}\\versions\\${id}`
}

export function dirsOf(id) {
  const root = versionRoot(id)
  const out = { root }
  for (const s of SUBDIRS) out[s] = `${root}\\${s}`
  return out
}

/** 建隔离目录时要创建的完整路径列表 */
export function planDirs(id) {
  const d = dirsOf(id)
  return [d.root, ...SUBDIRS.map((s) => d[s])]
}

/** 人读的隔离状态 */
export function isolationLabel(version) {
  if (!version) return '未知'
  if (version.isolationReady) return '已建立'
  return '待创建'
}