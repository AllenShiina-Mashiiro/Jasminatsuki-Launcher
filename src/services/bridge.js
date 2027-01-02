/**
 * bridge —— 前端与「壳」之间的唯一通道。
 *
 * 设计要点：
 *  - 在 Tauri 里走 invoke，在浏览器里自动降级到 localStorage / window.open。
 *  - 因此整套 UI 可以脱离 Rust 直接跑（开发、预览、截图都用这条路）。
 *  - 以后换 Electron 只需要改这一个文件。
 */

const isTauri = typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__

const RAW_INVOKE = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args)

async function safeInvoke(cmd, args) {
  if (!isTauri) return null
  try {
    return await RAW_INVOKE(cmd, args)
  } catch (err) {
    console.warn(`[bridge] ${cmd} 失败：`, err)
    return null
  }
}

const LS_KEY = 'jasminatsuki.state.v1'

export const bridge = {
  isTauri,

  /** 追加一条持久化运行日志。 */
  async appendLog(line) {
    if (isTauri) return (await safeInvoke('append_log', { line })) ?? false
    return false
  },

  /** 获取当前启动器安装目录。 */
  async appRoot() {
    if (isTauri) return await safeInvoke('app_root')
    return null
  },

  /** 读取持久化状态。Tauri 以 Rust 文件为唯一主存储；localStorage 仅用于一次性旧数据迁移。 */
  async load() {
    if (isTauri) {
      const data = await safeInvoke('load_state')
      if (data) return data

      try {
        const raw = localStorage.getItem(LS_KEY)
        if (!raw) return null
        const legacy = JSON.parse(raw)
        const migrated = await safeInvoke('save_state', { data: legacy })
        if (migrated === true) localStorage.removeItem(LS_KEY)
        else console.warn('[bridge] 旧 localStorage 数据暂未迁移成功，保留原副本')
        return legacy
      } catch (err) {
        console.warn('[bridge] 读取旧 localStorage 数据失败：', err)
        return null
      }
    }

    try {
      const raw = localStorage.getItem(LS_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  },

  /** 写入状态。Tauri 写入失败时不再静默切换到另一套 localStorage 数据源。 */
  async save(data) {
    if (isTauri) {
      const ok = await safeInvoke('save_state', { data })
      if (ok === true) return true
      console.error('[bridge] Rust 状态文件写入失败；未回退到 localStorage，以避免数据源分叉')
      return false
    }
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(data))
      return true
    } catch (err) {
      console.warn('[bridge] 本地存储写入失败：', err)
      return false
    }
  },

  /** 选择文件夹，返回绝对路径或 null */
  async pickFolder(title = '选择文件夹') {
    if (isTauri) return await safeInvoke('pick_folder', { title })
    return null
  },

  /** 在资源管理器中打开路径 */
  async openPath(path) {
    if (isTauri) return await safeInvoke('open_path', { path })
    console.info('[bridge] 模拟打开目录：', path)
    return true
  },

  /** 打开外部链接 */
  async openExternal(url) {
    if (isTauri) return await safeInvoke('open_external', { url })
    window.open(url, '_blank', 'noopener')
    return true
  },

  /** 启动游戏。payload 由 store 组装（含版本隔离目录、DX、内存参数） */
  async launch(payload) {
    if (isTauri) {
      return await safeInvoke('launch_game', { payload })
    }
    console.info('[bridge] 模拟启动：', payload)
    return { ok: true, pid: 0, mock: true }
  },

  /** 检查游戏进程是否在运行 */
  async isRunning() {
    if (isTauri) return await safeInvoke('game_running')
    return false
  },

  /** 结束游戏进程 */
  async killGame() {
    if (isTauri) return await safeInvoke('kill_game')
    return true
  },

  /* ---------- 文件系统 ---------- */

  /** 批量创建目录 */
  async ensureDirs(paths) {
    if (isTauri) return (await safeInvoke('ensure_dirs', { paths })) ?? false
    return true
  },

  /** 批量探查文件：返回 [{ path, exists, size }]，浏览器返回 null 表示不支持 */
  async statFiles(root, files) {
    if (!isTauri) return null
    return await safeInvoke('stat_files', { root, files })
  },

  /** 递归复制目录（用于版本迁移） */
  async copyDir(from, to) {
    if (isTauri) return (await safeInvoke('copy_dir', { from, to })) ?? false
    return true
  },

  async removeDir(path) {
    if (isTauri) return (await safeInvoke('remove_dir', { path })) ?? false
    return true
  },

  /** 拉取远程清单（浏览器里也可用，需对方允许 CORS） */
  async fetchJson(url, timeoutMs = 8000) {
    if (isTauri) {
      const r = await safeInvoke('fetch_json', { url })
      if (r) return r
    }
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      console.warn('[bridge] 拉取清单失败：', err.message)
      return null
    } finally {
      clearTimeout(timer)
    }
  },

  /** 开机自启 */
  async setAutostart(enabled) {
    if (isTauri) return (await safeInvoke('set_autostart', { enabled })) ?? false
    return false
  },

  /* ---------- 目录与文件 ---------- */

  /** 枚举目录下的文件（相对路径 + 大小） */
  async listFiles(root, limit = 20000) {
    if (isTauri) return (await safeInvoke('list_files', { root, limit })) ?? null
    return null
  },

  /** 批量文件 SHA-256 指纹（64 位十六进制） */
  async hashFiles(root, paths) {
    if (isTauri) return (await safeInvoke('hash_files', { root, paths })) ?? null
    return null
  },

  async listExes(dir) {
    if (isTauri) return (await safeInvoke('list_exes', { dir })) ?? []
    return []
  },

  async listDirs(dir) {
    if (isTauri) return (await safeInvoke('list_dirs', { dir })) ?? []
    return []
  },

  async pickFile(title, extensions) {
    if (isTauri) return (await safeInvoke('pick_file', { title, extensions })) ?? null
    return null
  },

  async removeFile(path) {
    if (isTauri) return (await safeInvoke('remove_file', { path })) ?? false
    return false
  },

  /** 本地路径 → webview 可加载的 URL */
  assetUrl(p) {
    if (!p) return ''
    if (p.startsWith('data:') || p.startsWith('http')) return p
    const internals = isTauri ? window.__TAURI_INTERNALS__ : null
    if (internals?.convertFileSrc) return internals.convertFileSrc(p)
    if (isTauri) return `http://asset.localhost/${encodeURIComponent(p.replace(/\\/g, '/'))}`
    return p
  },

  async writeDataUrl(path, dataUrl, skipIfExists = true) {
    if (isTauri) return (await safeInvoke('write_data_url', { path, dataUrl, skipIfExists })) ?? false
    return false
  },

  async writeText(path, text) {
    if (isTauri) return (await safeInvoke('write_text', { path, text })) ?? false
    return false
  },

  async copyFile(from, to) {
    if (isTauri) return (await safeInvoke('copy_file', { from, to })) ?? false
    return false
  },

  /** 把 from 目录里的内容搬进 to（用于 updata 整理与版本导入） */
  async moveDirContents(from, to, onProgress) {
    if (isTauri) return (await safeInvoke('move_dir_contents', { from, to })) ?? false
    return false
  },

  /** 从 exe 提取图标到 png */
  async extractIcon(exe, outPng) {
    if (isTauri) return (await safeInvoke('extract_icon', { exe, outPng })) ?? false
    return false
  },

  async isAdmin() {
    if (isTauri) return (await safeInvoke('is_admin')) ?? false
    return false
  },

  async relaunchAsAdmin() {
    if (isTauri) return (await safeInvoke('relaunch_as_admin')) ?? false
    return false
  },

  /** RAMMap 等价的待机列表 / 工作集释放 */
  async purgeMemory(workingSets = true, standby = true) {
    if (isTauri) return (await safeInvoke('purge_memory', { workingSets, standby })) ?? null
    return null
  },

  /** 系统监视 */
  async systemStats() {
    if (isTauri) return (await safeInvoke('system_stats')) ?? null
    return null
  },

  async appExit() {
    if (isTauri) return await safeInvoke('app_exit')
    return true
  },

  /** 窗口控制 */
  window: {
    minimize: () => safeInvoke('win_minimize'),
    toggleMaximize: () => safeInvoke('win_toggle_maximize'),
    close: () => safeInvoke('win_close'),
    hideToTray: () => safeInvoke('win_hide_to_tray'),
    exit: () => safeInvoke('app_exit')
  }
}


