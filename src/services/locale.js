/**
 * 日语转区：通过 Locale.Emulator 启动
 *
 * LPLE 的 LEProc.exe 用法：
 *   LEProc.exe -run <exe>              使用默认配置
 *   LEProc.exe -runas <guid> <exe>     使用指定配置
 *   LEProc.exe -runas <guid> -runas     …
 *
 * 这里只做「拼参数」这一件事，真正的进程创建交给 Rust 的 launch_game。
 */

const LE_DEFAULT_ARGS = ['-run']

/**
 * @param {object} opts
 * @param {string} opts.lePath   LEProc.exe 的完整路径
 * @param {string} [opts.guid]   Locale Emulator 的配置 GUID
 * @param {string} opts.exe      游戏 exe
 * @param {string[]} [opts.extra] 额外参数
 */
export function buildLocaleCommand({ lePath, guid, exe, extra = [] }) {
  if (!lePath) return null

  const args = guid
    ? ['-runas', guid, exe, ...extra]
    : [...LE_DEFAULT_ARGS, exe, ...extra]

  return { program: lePath, args, cwd: exe.replace(/\\[^\\]+$/, '') }
}

/** 粗略判断路径像不像 LEProc */
export function looksLikeLE(p) {
  return /LEProc\.exe$/i.test(String(p || ''))
}
