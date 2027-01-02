import { reactive, computed, watch } from 'vue'
import { bridge } from './services/bridge'
import { logger } from './services/logger'
import { uuid } from './services/uuid'
import { DIRS, TOP_DIRS, setRoot, gameDir, gameDirs, backupSourceDir, versionDirOf, versionDataDir } from './services/paths'
import { DEFAULT_LAUNCH, makeGame, makeVersion } from './services/games'
import { takeSnapshot, verifyVersion as verifySnap, hasBackup, repairMissing } from './services/snapshot'
import { presentationOf } from './services/games'
import { syncGameAssets } from './services/assets'
import { planDirs } from './services/isolation'
import { setLocale, t } from './i18n'
import { buildLocaleCommand } from './services/locale'
import { startMonitor, stopMonitor } from './services/monitor'

const clone = (o) => JSON.parse(JSON.stringify(o))
const today = () => new Date().toISOString().slice(5, 10)

const DEFAULT_SETTINGS = {
  language: 'zh-CN',
  autoStart: false,
  closeAction: 'tray',
  rememberClose: false,
  reopenAfterGame: true,
  download: { unlimited: true, limitMBps: 1 },
  remoteManifest: '',
  rootDir: '',
  social: { github: '', telegram: '', qq: '', email: '' },
  localeEmulator: { path: '', guid: '' },
  monitor: true
}

/* ============================================================
   状态
   ============================================================ */

export const state = reactive({
  booted: false,
  profile: null,
  accounts: [],
  activeAccountId: null,
  settings: clone(DEFAULT_SETTINGS),
  games: [],
  activeGameId: null
})

export const ui = reactive({
  modal: null,
  settingsTab: 'account',
  gameTab: 'info',
  tab: '简介',
  cover: 0,
  popover: null,
  importing: null,
  repairing: null,
  task: null,
  updating: null,
  addStep: 1,
  editScope: 'game',
  toast: ''
})

/* ============================================================
   工具
   ============================================================ */

export const fmt = {
  duration(sec = 0) {
    if (!sec) return '—'
    const total = Math.floor(sec)
    if (total < 60) return `${total} 秒`
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    if (h >= 100) return `${h} 小时`
    return h ? `${h} 小时 ${m} 分` : `${m} 分钟`
  },
  size(bytes = 0) {
    if (!bytes) return '—'
    if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`
    if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`
    return `${Math.round(bytes / 1e3)} KB`
  },
  date(iso) {
    if (!iso) return '从未启动'
    const d = new Date(iso)
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
  },
  ago(iso) {
    if (!iso) return '从未启动'
    const diff = Date.now() - new Date(iso).getTime()
    const d = Math.floor(diff / 864e5)
    if (d <= 0) return '今天'
    if (d === 1) return '昨天'
    if (d < 30) return `${d} 天前`
    return `${Math.floor(d / 30)} 个月前`
  }
}

export const dataDirOf = (id) => activeGame.value ? versionDataDir(activeGame.value.id, id) : ''

/* ============================================================
   派生
   ============================================================ */

export const activeGame = computed(
  () => state.games.find((g) => g.id === state.activeGameId) || state.games[0] || null
)

export const activeVersion = computed(() => {
  const g = activeGame.value
  if (!g) return null
  return g.versions.find((v) => v.id === g.activeVersionId) || g.versions[g.versions.length - 1] || null
})

export const launchOptions = computed(() => activeVersion.value?.launch ?? DEFAULT_LAUNCH)

export const stats = computed(() => {
  const g = activeGame.value
  const v = activeVersion.value
  const all = g?.versions ?? []
  return {
    version: v?.label ?? '未安装',
    isLatest: !!v?.isLatest,
    lastPlayedAt: v?.lastPlayedAt ?? null,
    totalSeconds: all.reduce((s, x) => s + (x.playSeconds || 0), 0),
    count: all.length,
    isolated: all.length > 0 && all.every((x) => x.isolationReady !== false),
    size: all.reduce((s, x) => s + (x.sizeBytes || 0), 0)
  }
})

/* ============================================================
   持久化
   ============================================================ */

// 当前游戏会话：按真实经过时间累计，避免启动成功后固定增加 60 秒。
let playSession = null
let playPollTimer = null

function stopPlayTracking() {
  if (playPollTimer) clearInterval(playPollTimer)
  playPollTimer = null
  playSession = null
}

function creditPlayTime(now = Date.now()) {
  if (!playSession) return
  const elapsed = Math.max(0, Math.floor((now - playSession.startedAt) / 1000))
  const delta = elapsed - playSession.creditedSeconds
  if (delta <= 0) return
  const game = state.games.find((item) => item.id === playSession.gameId)
  const version = game?.versions?.find((item) => item.id === playSession.versionId)
  if (version) {
    version.playSeconds = (version.playSeconds || 0) + delta
    playSession.creditedSeconds = elapsed
  }
}

function startPlayTracking(gameId, versionId) {
  stopPlayTracking()
  playSession = { gameId, versionId, startedAt: Date.now(), creditedSeconds: 0 }
  playPollTimer = setInterval(async () => {
    if (!playSession) return
    try {
      const running = await bridge.isRunning()
      if (running === true) {
        creditPlayTime()
      } else if (running === false) {
        creditPlayTime()
        logger.info('游戏进程已退出，已结算本次游玩时长')
        stopPlayTracking()
      } else {
        logger.warn('游戏进程状态暂时不可用，保留计时会话并稍后重试')
      }
    } catch (error) {
      logger.warn('检查游戏进程失败：' + (error?.message || error))
    }
  }, 2000)
}

let saveTimer = null
function persist() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    bridge.save({
      profile: state.profile,
      accounts: state.accounts,
      activeAccountId: state.activeAccountId,
      settings: state.settings,
      games: state.games,
      activeGameId: state.activeGameId
    })
  }, 150)
}

watch(
  () => [state.profile, state.accounts, state.settings, state.games, state.activeGameId],
  persist,
  { deep: true }
)

/* ============================================================
   种子（仅 #demo）
   ============================================================ */

function seedGames() {
  const online = makeGame({
    name: '鸣潮',
    path: 'D:\\Games\\Wuthering Waves\\Wuthering Waves Game',
    exec: 'Wuthering Waves.exe',
    mode: 'online'
  })
  online.en = 'Wuthering Waves'
  online.tagline = '开放世界动作 RPG'
  online.description =
    '在被「悲鸣」撕裂的索拉里斯，你将以「漂泊者」的身份醒来。在线游戏只负责启动，更新由官方启动器负责。'
  online.covers = [
    { type: 'gradient', value: 'violet', name: '归梦凋零的百合', meta: '1.0 版本' },
    { type: 'gradient', value: 'teal', name: '花信风起', meta: '版本回顾' },
    { type: 'gradient', value: 'rose', name: '白露微光', meta: '限定寻访' }
  ]
  const v1 = makeVersion({ label: '1.0.3', path: online.path, channel: 'online', root: online.path })
  v1.isLatest = true
  v1.isolationReady = true
  v1.playSeconds = 21600
  v1.lastPlayedAt = '2026-11-17T21:04:00+08:00'
  online.versions = [v1]
  online.activeVersionId = v1.id
  online.history = [{ t: '添加在线游戏', d: '11-17' }]

  const offline = makeGame({
    name: '白露之诗',
    path: 'D:\\Games\\白露之诗',
    exec: 'game.exe',
    mode: 'offline'
  })
  offline.tagline = '视觉小说 · 全年龄'
  offline.description =
    '一款离线单机作品，用于演示本地版本管理与 updata 迁移。每个版本独立成 updata\\<版本>\\ 子目录。'
  offline.covers = [
    { type: 'gradient', value: 'deep', name: '白露之诗', meta: '1.2' },
    { type: 'gradient', value: 'rose', name: '白露之诗', meta: '1.0' }
  ]
  const a = makeVersion({ label: '1.0.0', path: offline.path, channel: 'local', root: offline.path })
  const b = makeVersion({ label: '1.2.0', path: offline.path, channel: 'local', root: offline.path })
  a.isolationReady = true
  b.isolationReady = true
  b.isLatest = true
  a.playSeconds = 3600
  b.playSeconds = 7200
  a.lastPlayedAt = '2026-10-02T21:12:00+08:00'
  b.lastPlayedAt = '2026-11-10T20:30:00+08:00'
  offline.versions = [a, b]
  offline.activeVersionId = b.id
  offline.history = [
    { t: '添加离线游戏', d: '09-12' },
    { t: '导入版本 1.2.0', d: '11-10', badge: '新' }
  ]

  return [offline, online]
}

/* ============================================================
   账号
   ============================================================ */

function makeAccount({ nickname, avatar }) {
  return { id: uuid(), nickname, avatar, createdAt: new Date().toISOString() }
}

function syncProfile() {
  const acc = state.accounts.find((a) => a.id === state.profile?.id)
  if (acc) {
    acc.nickname = state.profile.nickname
    acc.avatar = state.profile.avatar
  }
}

/* ============================================================
   动作
   ============================================================ */

export const actions = {
  async boot() {
    const saved = await bridge.load()

    if (saved) {
      state.accounts = saved.accounts ?? []
      state.activeAccountId = saved.activeAccountId ?? null
      state.profile =
        state.accounts.find((a) => a.id === state.activeAccountId) ?? saved.profile ?? null
      state.settings = { ...clone(DEFAULT_SETTINGS), ...(saved.settings ?? {}) }

      // 兼容旧版单游戏结构
      if (Array.isArray(saved.games)) {
        state.games = saved.games
        state.activeGameId = saved.activeGameId ?? saved.games[0]?.id ?? null
      } else if (saved.game) {
        const legacy = saved.game
        if (legacy.mode === undefined) legacy.mode = 'online'
        if (!Array.isArray(legacy.covers)) legacy.covers = []
        state.games = [legacy]
        state.activeGameId = legacy.id
        logger.warn('检测到旧版单游戏数据，已迁移为多游戏结构')
      }
      logger.info(`配置已载入：${state.accounts.length} 账号 / ${state.games.length} 游戏`)
    } else {
      logger.info('首次启动，未找到配置')
    }

    if (typeof location !== 'undefined' && location.hash === '#demo' && !state.profile) {
      const acc = makeAccount({ nickname: 'AllenShiina', avatar: 'av-2' })
      state.accounts = [acc]
      state.profile = acc
      state.activeAccountId = acc.id
      state.games = seedGames()
      state.activeGameId = state.games[0].id
      logger.info('注入演示档案')
    }

    setLocale(state.settings.language || 'zh-CN')
    const installRoot = await bridge.appRoot()
    const legacyRoot = state.settings.rootDir || installRoot || ''
    const root = installRoot || (bridge.isTauri ? '' : state.settings.rootDir || 'Jasminatsuki')
    if (!root) throw new Error('无法确定启动器数据目录，请检查安装位置')
    state.settings.rootDir = root
    setRoot(root)
    await bridge.ensureDirs(TOP_DIRS())
    for (const g of state.games) {
      await bridge.ensureDirs(gameDirs(g.id))
      for (const v of g.versions || []) {
        const ready = await bridge.ensureDirs(planDirs(g.id, v.id))
        v.isolationReady = ready === true
      }
      // 只迁移旧版元数据、封面资源和备份；无论新旧根目录是否相同，都检查名称目录并复制到 UUID 目录。
      // 游戏本体不自动搬动，避免大文件迁移中断或覆盖。
      if (legacyRoot) {
        const oldData = legacyRoot.replace(/[\\/]+$/, '') + '\\data\\' + g.name.replace(/[\\/:*?"<>|]/g, '_')
        const oldBackup = legacyRoot.replace(/[\\/]+$/, '') + '\\backup\\' + g.name.replace(/[\\/:*?"<>|]/g, '_')
        const newDataFiles = await bridge.listFiles(gameDir(g.id), 1)
        const oldDataFiles = await bridge.listFiles(oldData, 1)
        if ((!newDataFiles || !newDataFiles.length) && oldDataFiles?.length) {
          const copied = await bridge.copyDir(oldData, gameDir(g.id))
          logger[copied ? 'ok' : 'warn'](copied ? `已迁移 ${g.name} 的旧元数据与资源` : `旧元数据迁移失败：${g.name}`)
        }
        const newBackupFiles = await bridge.listFiles(backupSourceDir(g.id), 1)
        const oldBackupFiles = await bridge.listFiles(oldBackup, 1)
        if ((!newBackupFiles || !newBackupFiles.length) && oldBackupFiles?.length) {
          const copied = await bridge.copyDir(oldBackup, backupSourceDir(g.id))
          logger[copied ? 'ok' : 'warn'](copied ? `已迁移 ${g.name} 的旧备份` : `旧备份迁移失败：${g.name}`)
        }
      }
    }

    if (state.settings.monitor) startMonitor()

    state.booted = true
  },

  /* ---------- 账号 ---------- */

  createProfile({ nickname, avatar }) {
    const acc = makeAccount({ nickname, avatar })
    state.accounts.push(acc)
    state.profile = acc
    state.activeAccountId = acc.id
    logger.ok(`创建离线账号 ${nickname}`)
    actions.toast('账号已创建')
  },

  addAccount({ nickname, avatar }) {
    const acc = makeAccount({ nickname, avatar: avatar || 'av-3' })
    state.accounts.push(acc)
    logger.ok(`新增账号 ${nickname}`)
    actions.toast(`已新增账号 ${nickname}`)
    return acc.id
  },

  switchAccount(id) {
    const acc = state.accounts.find((a) => a.id === id)
    if (!acc) return
    state.profile = acc
    state.activeAccountId = id
    logger.info(`切换账号 -> ${acc.nickname}`)
    actions.toast(`已切换到 ${acc.nickname}`)
  },

  removeAccount(id) {
    if (state.accounts.length <= 1) return actions.toast('至少保留一个账号')
    const t = state.accounts.find((a) => a.id === id)
    state.accounts = state.accounts.filter((a) => a.id !== id)
    if (state.activeAccountId === id) {
      state.profile = state.accounts[0]
      state.activeAccountId = state.accounts[0].id
    }
    logger.warn(`删除账号 ${t?.nickname ?? id}`)
    actions.toast('账号已删除')
  },

  updateProfile(patch) {
    if (!state.profile) return
    Object.assign(state.profile, patch)
    syncProfile()
    actions.toast('资料已更新')
  },

  /* ---------- 设置 ---------- */

  async requestClose() {
    if (state.settings.rememberClose) {
      return actions.applyClose(state.settings.closeAction)
    }
    ui.modal = 'close'
  },

  async applyClose(action) {
    ui.modal = null
    if (action === 'quit') {
      logger.info('退出启动器')
      await bridge.appExit()
    } else {
      logger.info('最小化到托盘')
      await bridge.window.hideToTray()
    }
  },

  async setSetting(key, value) {
    if (key === 'rootDir') {
      actions.toast('数据根目录固定为启动器安装目录')
      return
    }
    state.settings[key] = value
    if (key === 'autoStart') {
      await bridge.setAutostart(value)
      logger.info(`开机自启 -> ${value ? '开' : '关'}`)
    }
    if (key === 'monitor') value ? startMonitor() : stopMonitor()
    if (key === 'language') {
      setLocale(value)
      logger.info('界面语言 -> ' + value)
    }
  },

  setDownload(key, value) {
    state.settings.download[key] = value
  },

  /* ---------- 游戏 ---------- */

  switchGame(id) {
    state.activeGameId = id
    ui.cover = 0
    ui.tab = '简介'
    ui.popover = null
  },

  updateGame(patch) {
    const g = activeGame.value
    if (!g) return
    Object.assign(g, patch)
    syncGameAssets(g).catch(() => {})
    actions.toast('已保存')
  },

  async setVersionPresentation(presentation) {
    const v = activeVersion.value
    if (!v) return
    v.presentation = presentation
    await syncGameAssets(activeGame.value)
    actions.toast('已保存到当前版本')
  },

  async addGame({ name, path, exec, mode, organize, existingVersions, activeLabel }) {
    const g = makeGame({ name, path, exec, mode })
    await bridge.ensureDirs(gameDirs(g.id))

    const imported = Array.isArray(existingVersions) && existingVersions.length
    let firstVersion = null

    if (imported) {
      for (const it of existingVersions) {
        const nv = makeVersion({ label: it.label, path: it.path, channel: 'local', root: path })
        const target = versionDirOf(g.id, nv.id, nv.label)
        const moved = await bridge.moveDirContents(it.path, target)
        if (moved) nv.path = target
        nv.isolationReady = await bridge.ensureDirs(planDirs(g.id, nv.id)) === true
        if (!moved) logger.warn(`版本 ${it.label} 未能迁移，继续引用原目录 ${it.path}`)
        nv.isLatest = false
        g.versions.push(nv)
        if (!firstVersion) firstVersion = nv
      }
      const last = g.versions[g.versions.length - 1]
      last.isLatest = true
      const active = g.versions.find((x) => x.label === activeLabel) || last
      g.activeVersionId = active.id
      g.history.unshift({ t: `添加游戏（导入 ${g.versions.length} 个 updata 版本）`, d: today() })
      logger.ok(`添加游戏 ${name}：识别到 updata 结构，导入 ${g.versions.length} 个版本`)
    } else {
      const label = mode === 'online' ? '当前版本' : '1.0.0'
      const v = makeVersion({
        label,
        path,
        channel: mode === 'online' ? 'online' : 'local',
        root: path
      })
      if (mode === 'offline' && organize) v.path = versionDirOf(g.id, v.id, label)
      v.isolationReady = await bridge.ensureDirs(planDirs(g.id, v.id)) === true
      v.isLatest = true
      g.versions.push(v)
      g.activeVersionId = v.id
      firstVersion = v
      g.history.unshift({ t: `添加游戏（${mode === 'online' ? '在线' : '离线'}）`, d: today() })
      logger.ok(`添加游戏 ${name} -> ${path}（${mode}）`)
    }

    state.games.push(g)
    state.activeGameId = g.id

    if (!imported && mode === 'offline' && organize) {
      await actions.organizeUpdata(g, firstVersion)
    }

    await syncGameAssets(g).catch(() => {})
    actions.toast(`已添加 ${name}${imported ? `（${g.versions.length} 个版本）` : ''}`)
    return g.id
  },
  /** 把游戏根目录的文件搬进 updata\<版本号>\ */
  async organizeUpdata(g, v) {
    const target = versionDirOf(g.id, v.id, v.label)
    logger.info(`整理为 updata 结构：${g.path} -> ${target}`)
    const ok = await bridge.moveDirContents(g.path, target, (p) => {
      ui.updating = { stage: '整理版本目录', percent: p }
    })
    ui.updating = null

    if (ok) {
      v.path = target
      logger.ok(`updata 整理完成 ${target}`)
    } else {
      logger.warn('updata 整理失败或环境不支持，保持原路径')
      actions.toast('当前环境无法整理目录，已保持原路径')
    }
    return ok
  },

  async removeGame({ mode = 'remove' } = {}) {
    const g = activeGame.value
    if (!g) return

    if (mode === 'purge') {
      if (g.mode === 'online') {
        await bridge.removeDir(g.path)
      } else {
        const managedRoot = DIRS.games + '\\' + g.id
        await bridge.removeDir(managedRoot)
        const managedPrefix = (managedRoot + '\\').replace(/\\/g, '/').toLowerCase()
        const externalPaths = new Set((g.versions || [])
          .map((version) => version.path)
          .filter((path) => path && !String(path).replace(/\\/g, '/').toLowerCase().startsWith(managedPrefix)))
        if (g.path && !String(g.path).replace(/\\/g, '/').toLowerCase().startsWith(managedPrefix)) externalPaths.add(g.path)
        for (const path of externalPaths) await bridge.removeDir(path)
      }
      await bridge.removeDir(gameDir(g.id))
      logger.warn(`彻底卸载 ${g.name}，已删除其托管与外部游戏目录`)
    } else {
      await bridge.removeDir(gameDir(g.id))
      logger.warn(`移除记录 ${g.name}（游戏文件保留）`)
    }

    state.games = state.games.filter((x) => x.id !== g.id)
    state.activeGameId = state.games[0]?.id ?? null
    ui.modal = null
    actions.toast(mode === 'purge' ? '已彻底卸载' : '已移除记录')
  },

  /* ---------- 版本 ---------- */

  switchVersion(id) {
    const g = activeGame.value
    if (!g) return
    g.activeVersionId = id
    ui.popover = null
    const v = g.versions.find((x) => x.id === id)
    logger.info(`切换版本 -> ${v?.label ?? id}`)
    actions.toast(`已切换到 ${v?.label ?? id}`)
  },

  async addLocalVersion({ label, srcPath }) {
    const g = activeGame.value
    if (!g) return

    const v = makeVersion({ label, path: g.path, channel: 'local', root: g.path })
    v.isolationReady = false

    g.versions.forEach((x) => (x.isLatest = false))
    v.isLatest = true
    v.isolationReady = await bridge.ensureDirs(planDirs(g.id, v.id)) === true
    g.versions.push(v)
    g.activeVersionId = v.id
    g.history.unshift({ t: `导入版本 ${label}`, d: today(), badge: '新' })

    // 把新版本文件搬进 updata\<label>
    if (srcPath) {
      const target = versionDirOf(g.id, v.id, label)
      const ok = await bridge.moveDirContents(srcPath, target, (p) => {
        ui.updating = { stage: `导入 ${label}`, percent: p }
      })
      ui.updating = null
      // 迁移失败时继续引用源目录，绝不把版本指向一个未成功导入的空目标。
      v.path = ok ? target : srcPath
      logger[ok ? 'ok' : 'warn'](`版本 ${label} 迁移 -> ${v.path}${ok ? '' : '（失败，继续使用源目录）'}`)
    } else {
      v.path = versionDirOf(g.id, v.id, label)
      await bridge.ensureDirs([v.path])
    }

    actions.toast(`已导入 ${label}`)
    return v.id
  },

  /** 检查更新：只做比对提示，绝不创建版本 */
  async checkUpdate() {
    const g = activeGame.value
    if (!g) return actions.toast('请先添加游戏')
    if (g.mode === 'online') return actions.toast('在线游戏请使用官方启动器更新')
    if (!state.settings.remoteManifest) {
      return actions.toast('未配置远程清单，离线游戏请用「版本管理 → 本地导入」添加新版本')
    }
    ui.task = { kind: 'check', title: '检查更新', percent: 0, stage: '读取远程清单…' }
    const data = await bridge.fetchJson(state.settings.remoteManifest)
    ui.task = null
    if (!data) return actions.toast('远程清单读取失败')
    const latest = String(data.latest || data.version || '')
    if (!latest) return actions.toast('清单里没有版本号')
    const cur = activeVersion.value?.label
    actions.toast(latest === cur ? `已是最新（${cur}）` : `发现新版本 ${latest}`)
  },

  async addRemoteVersion() {
    const g = activeGame.value
    if (!g) return

    // 在线游戏：更新交给官方启动器
    if (g.mode === 'online') {
      ui.modal = null
      return actions.toast('在线游戏的更新请使用官方启动器')
    }

    ui.importing = { progress: 0, stage: '解析清单…' }
    ui.importing = null
    return actions.toast('远程下载更新尚未接入：当前不会创建空版本或伪装更新成功。请通过本地导入添加新版本。')
  },

  async removeVersion(id, { purge = false } = {}) {
    const g = activeGame.value
    if (!g || g.versions.length <= 1) return actions.toast('至少保留一个版本')
    const v = g.versions.find((x) => x.id === id)
    g.versions = g.versions.filter((x) => x.id !== id)
    if (g.activeVersionId === id) g.activeVersionId = g.versions[g.versions.length - 1].id
    if (purge && v?.path) {
      const managedRoot = `${DIRS.games}\\${g.id}\\`
      const normalizedPath = String(v.path).replace(/\\/g, '/').toLowerCase()
      const normalizedRoot = managedRoot.replace(/\\/g, '/').toLowerCase()
      // 版本只有在启动器 games/<gameId>/ 下托管时才允许物理删除；
      // 外部原始安装目录只移除版本记录，避免误删用户原文件。
      if (normalizedPath.startsWith(normalizedRoot)) await bridge.removeDir(v.path)
      else logger.warn(`版本 ${v.label} 位于外部目录，跳过物理删除：${v.path}`)
    }
    logger.info(`移除版本 ${v?.label}`)
    actions.toast('版本已移除')
  },

  setLaunchOption(key, value) {
    if (!activeVersion.value) return
    activeVersion.value.launch[key] = value
  },

  /* ---------- 校验 / 修复 ---------- */

  cancelTask() {
    actions._cancel = true
    if (ui.task) ui.task = { ...ui.task, stage: t('task.cancelling') }
  },

  isCancelled() {
    return actions._cancel === true
  },

  async snapshotNow() {
    const g = activeGame.value
    const v = activeVersion.value
    if (!v) return null

    ui.modal = null
    actions._cancel = false
    ui.task = {
      kind: 'verify',
      title: t('task.snapshot'),
      stage: t('task.scanning'),
      percent: 0,
      done: 0,
      total: 0,
      finished: false,
      report: null
    }

    const snap = await takeSnapshot(g, v, { withHash: true, onProgress: (x) => { ui.task = { ...ui.task, percent: x.percent, done: x.done, total: x.total } }, isCancelled: actions.isCancelled })

    ui.task = {
      ...ui.task,
      finished: true,
      percent: 100,
      stage: actions.isCancelled() ? '已取消' : snap ? `已记录 ${snap.fileCount} 个文件` : '目录为空或不存在',
      done: snap?.fileCount || 0,
      total: snap?.fileCount || 0
    }
    actions.toast(actions.isCancelled() ? '快照已取消' : snap ? `快照完成：${snap.fileCount} 个文件` : '无法生成快照')
    return snap
  },

  async verifyGame() {
    const v = activeVersion.value
    if (!v) return null

    ui.modal = null
    actions._cancel = false

    ui.task = {
      kind: 'verify',
      title: t('task.verify'),
      stage: v.snapshot ? t('task.comparing') : t('task.noSnapshot'),
      percent: 0,
      done: 0,
      total: 0,
      finished: false,
      report: null
    }

    if (!v.snapshot) {
      const snap = await takeSnapshot(activeGame.value, v, { withHash: true })
      if (!snap) {
        ui.task = { ...ui.task, finished: true, percent: 100, stage: t('task.unreadable') }
        actions.toast('目录不存在或为空，无法校验')
        return null
      }
    }

    const report = await verifySnap(v, {
      onProgress: (x) => {
        ui.task = { ...ui.task, percent: x.percent, done: x.done, total: x.total, stage: '比对文件…' }
      },
      isCancelled: actions.isCancelled
    })

    ui.task = {
      ...ui.task,
      finished: true,
      percent: 100,
      done: report.total,
      total: report.total,
      stage: report.cancelled ? '已取消' : report.ok ? '文件完整' :
        report.reason === 'legacy-no-sha256' ? '旧快照缺少 SHA-256，请重新生成快照' :
        report.reason === 'hash-unavailable' ? '哈希读取失败，请检查日志' :
        report.reason === 'stat-unavailable' ? '文件状态读取失败，请检查目录权限' :
        `发现 ${report.missing.length + report.changed.length} 个问题`,
      report
    }
    return report
  },

  async repairGame() {
    const g = activeGame.value
    const v = activeVersion.value
    const report = ui.task?.report
    if (!report) return actions.toast('请先校验')
    if (report.ok) return actions.toast('文件完整，无需修复')
    if (!(report.missing?.length || report.changed?.length)) {
      if (report.reason === 'legacy-no-sha256' || report.unverifiable?.length) {
        return actions.toast('当前快照缺少 SHA-256，无法执行修复；请先重新生成完整快照')
      }
      if (report.reason) return actions.toast('当前报告没有可修复文件，请重新校验并检查日志')
    }

    const ready = await hasBackup(g)
    if (!ready) {
      return actions.toast(`请先把源文件放入 ${backupSourceDir(g.id)}`)
    }

    ui.modal = null
    actions._cancel = false
    ui.task = {
      kind: 'repair',
      title: t('task.repair'),
      stage: t('task.repairing'),
      percent: 0,
      done: 0,
      total: (report.missing.length || 0) + (report.changed.length || 0),
      finished: false,
      report
    }

    const res = await repairMissing(g, v, report, {
      onProgress: (x) => {
        ui.task = { ...ui.task, percent: x.percent, done: x.done, total: x.total }
      },
      isCancelled: actions.isCancelled
    })

    ui.task = {
      ...ui.task,
      finished: true,
      percent: 100,
      stage: actions.isCancelled() ? '已取消' : `补回 ${res.copied} 个文件`,
      report
    }
    actions.toast(res.cancelled ? '修复已取消' : res.failed ? `修复完成，${res.failed} 个失败` : '修复完成')
  },
  /* ---------- 启动 ---------- */

  async launchGame() {
    const g = activeGame.value
    const v = activeVersion.value
    if (!g || !v) return actions.toast('没有可启动的游戏')

    ui.popover = null

    if (v.launch.memoryOpt) {
      const r = await bridge.purgeMemory(true, true)
      if (r?.ok) logger.ok('内存释放：' + r.beforeMB + 'MB -> ' + r.afterMB + 'MB（+' + r.freedMB + 'MB）')
      else logger.warn('内存释放失败：需要管理员权限与 SeProfileSingleProcessPrivilege')
    }
    const exe = `${v.path}\\${g.exec}`
    // 兼容模式（galgame / 非主流引擎）：只启动 exe，不附加任何引擎参数
    const extra = []
    if (!g.compat) {
      if (v.launch.dx === 'dx11') extra.push('-dx11')
      if (v.launch.dx === 'dx12') extra.push('-dx12')

      if (g.dlssDisabled) extra.push('-nodlss')
    }

    let program = exe
    let args = extra
    const le = state.settings.localeEmulator

    if (v.launch.jaLocale) {
      if (!le?.path) return actions.toast('请先在设置里填写 Locale.Emulator 的 LEProc.exe')
      const cmd = buildLocaleCommand({ lePath: le.path, guid: le.guid, exe, extra })
      program = cmd.program
      args = cmd.args
    }

    const isolationReady = await bridge.ensureDirs(planDirs(g.id, v.id))
    if (!isolationReady) {
      v.isolationReady = false
      return actions.toast('无法创建当前版本的隔离数据目录，请检查启动器目录权限')
    }
    v.isolationReady = true

    const payload = {
      gameId: g.id,
      versionId: v.id,
      label: v.label,
      program,
      args,
      exe,
      cwd: v.path,
      dataDir: versionDataDir(g.id, v.id),
      jaLocale: v.launch.jaLocale
    }

    logger.info(`启动 ${g.name} ${v.label} · ${program} ${args.join(' ')}`)
    const res = await bridge.launch(payload)

    if (!res || res.ok !== true) {
      logger.error(`启动失败：${res?.error ?? '未收到有效的启动结果'}`)
      return actions.toast(`启动失败：${res?.error ?? '请检查安装目录或查看日志'}`)
    }

    v.lastPlayedAt = new Date().toISOString()
    if (!res.mock) startPlayTracking(g.id, v.id)

    // 首次成功启动 -> 生成快照
    if (!v.snapshot) {
      actions.toast('首次启动，正在生成文件快照…')
      takeSnapshot(g, v, { withHash: true }).catch(() => {})
    } else {
      actions.toast(`正在启动 ${g.name} ${v.label}`)
    }
  },

  async purgeMemoryNow() {
    const r = await bridge.purgeMemory(true, true)
    if (!r) return actions.toast('当前环境不支持')
    if (!r.ok) return actions.toast('释放失败：需要管理员权限')
    logger.ok('手动释放内存：' + r.beforeMB + 'MB -> ' + r.afterMB + 'MB（+' + r.freedMB + 'MB）')
    actions.toast('已释放 ' + r.freedMB + ' MB')
  },
  /* ---------- UI ---------- */

  openModal(name) {
    ui.modal = name
    ui.popover = null
  },

  closeModal() {
    ui.modal = null
  },

  toast(msg) {
    ui.toast = msg
    clearTimeout(actions._t)
    actions._t = setTimeout(() => (ui.toast = ''), 2400)
  }
}

export { DIRS, gameDir, versionDirOf, backupSourceDir, TOP_DIRS }