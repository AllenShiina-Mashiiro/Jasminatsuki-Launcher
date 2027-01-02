// Jasminatsuki 茉莉花启动器 —— Tauri 2 原生侧
//
// 职责边界：
//   1. 状态持久化（%APPDATA%\<identifier>\state.json）
//   2. 文件夹选择 / 打开目录 / 打开外链
//   3. 启动游戏进程（含版本隔离目录、DX 参数、内存参数、日语转区）
//   4. 无边框窗口控制 + 托盘 + 单实例

use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State, WebviewWindow};

/// 游戏子进程句柄，用于「强制退出游戏」与运行态判断
struct GameProcess(Mutex<Option<Child>>);

fn state_file(_app: &AppHandle) -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let root = exe.parent()?;
    let dir = root.join("user");
    std::fs::create_dir_all(&dir).ok()?;
    Some(dir.join("state.json"))
}

fn legacy_state_file(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_config_dir().ok()?;
    Some(dir.join("state.json"))
}

/* ============================ 状态 ============================ */

#[tauri::command]
fn load_state(app: AppHandle) -> Option<Value> {
    let path = state_file(&app)?;
    match std::fs::read_to_string(&path) {
        Ok(raw) => return serde_json::from_str(&raw).ok(),
        Err(err) if err.kind() != std::io::ErrorKind::NotFound => return None,
        Err(_) => {}
    }

    // 仅在新位置不存在时读取旧 AppConfigDir 状态，并尽力复制迁移。
    // 旧文件始终保留，迁移失败也不影响本次读取。
    let legacy = legacy_state_file(&app)?;
    let raw = std::fs::read_to_string(legacy).ok()?;
    let data: Value = serde_json::from_str(&raw).ok()?;
    if let Ok(serialized) = serde_json::to_string_pretty(&data) {
        let temp = path.with_extension("json.migrate.tmp");
        if std::fs::write(&temp, serialized).is_ok() {
            let _ = std::fs::rename(&temp, &path);
        }
    }
    Some(data)
}

#[tauri::command]
fn save_state(app: AppHandle, data: Value) -> bool {
    let Some(path) = state_file(&app) else {
        return false;
    };
    let Ok(raw) = serde_json::to_string_pretty(&data) else {
        return false;
    };
    let temp = path.with_extension("json.tmp");
    if std::fs::write(&temp, raw).is_err() { return false; }
    std::fs::rename(&temp, &path).is_ok()
}

#[tauri::command]
fn append_log(line: String) -> bool {
    let Some(exe_dir) = std::env::current_exe().ok().and_then(|p| p.parent().map(|p| p.to_path_buf())) else {
        return false;
    };
    let dir = exe_dir.join("log");
    if std::fs::create_dir_all(&dir).is_err() { return false; }
    let path = dir.join(format!("{}.log", chrono_free_date()));
    use std::io::Write;
    let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(path) else {
        return false;
    };
    writeln!(file, "{}", line).is_ok()
}

fn chrono_free_date() -> String {
    // UTC date is stable and does not require an additional time dependency.
    let seconds = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_secs();
    let days = (seconds / 86400) as i64;
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if m <= 2 { 1 } else { 0 };
    format!("{:04}-{:02}-{:02}", year, m, d)
}

/* ============================ 系统 ============================ */

#[tauri::command]
fn app_root() -> Option<String> {
    let exe = std::env::current_exe().ok()?;
    let dir = exe.parent()?;
    Some(dir.to_string_lossy().to_string())
}


#[tauri::command]
async fn pick_folder(title: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        rfd::FileDialog::new()
            .set_title(&title)
            .pick_folder()
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
fn pick_file(title: String, extensions: Vec<String>) -> Option<String> {
    let mut dlg = rfd::FileDialog::new().set_title(&title);
    if !extensions.is_empty() {
        let exts: Vec<&str> = extensions.iter().map(|s| s.as_str()).collect();
        dlg = dlg.add_filter("支持的文件", &exts);
    }
    dlg.pick_file().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn remove_file(path: String) -> bool {
    let p = std::path::Path::new(&path);
    if !p.exists() {
        return true;
    }
    std::fs::remove_file(p).is_ok()
}

#[tauri::command]
fn open_path(path: String) -> bool {
    open::that(path).is_ok()
}

#[tauri::command]
fn open_external(url: String) -> bool {
    open::that(url).is_ok()
}

/* ============================ 启动 ============================ */

#[tauri::command]
fn launch_game(proc: State<'_, GameProcess>, payload: Value) -> Value {
    let exe = payload
        .get("exe")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();

    if exe.is_empty() || !std::path::Path::new(&exe).exists() {
        return json!({ "ok": false, "error": format!("找不到可执行文件：{exe}") });
    }

    let program = payload.get("program").and_then(Value::as_str).filter(|s| !s.is_empty()).unwrap_or(&exe);
    if !std::path::Path::new(program).exists() {
        return json!({ "ok": false, "error": format!("找不到启动程序：{program}") });
    }

    let cwd = payload.get("cwd").and_then(Value::as_str).unwrap_or_default();
    let data_dir = payload.get("dataDir").and_then(Value::as_str).unwrap_or_default();
    let label = payload.get("label").and_then(Value::as_str).unwrap_or_default();

    let mut cmd = Command::new(program);
    if let Some(args) = payload.get("args").and_then(Value::as_array) {
        for arg in args.iter().filter_map(Value::as_str) {
            cmd.arg(arg);
        }
    }

    if !cwd.is_empty() {
        cmd.current_dir(cwd);
    }

    // 版本隔离：把隔离目录交给游戏侧，存档 / 配置各版本互不覆盖
    if !data_dir.is_empty() {
        let _ = std::fs::create_dir_all(data_dir);
        cmd.env("JASMINATSUKI_DATA_DIR", data_dir);
    }
    cmd.env("JASMINATSUKI_VERSION", label);


    if payload.get("jaLocale").and_then(Value::as_bool).unwrap_or(false) {
        cmd.env("LANG", "ja_JP.UTF-8");
        cmd.env("LC_ALL", "ja_JP.UTF-8");
    }

    match cmd.spawn() {
        Ok(child) => {
            let pid = child.id();
            *proc.0.lock().unwrap() = Some(child);
            json!({ "ok": true, "pid": pid })
        }
        Err(err) => json!({ "ok": false, "error": err.to_string() }),
    }
}

#[tauri::command]
fn game_running(proc: State<'_, GameProcess>) -> bool {
    let mut guard = proc.0.lock().unwrap();
    match guard.as_mut() {
        Some(child) => match child.try_wait() {
            Ok(None) => true,
            _ => {
                *guard = None;
                false
            }
        },
        None => false,
    }
}

#[tauri::command]
fn kill_game(proc: State<'_, GameProcess>) -> bool {
    let mut guard = proc.0.lock().unwrap();
    if let Some(mut child) = guard.take() {
        let _ = child.kill();
        return true;
    }
    false
}

/* ============================ 文件系统 ============================ */

#[tauri::command]
fn ensure_dirs(paths: Vec<String>) -> bool {
    paths.iter().all(|p| std::fs::create_dir_all(p).is_ok())
}

fn is_safe_relative_path(raw: &str) -> bool {
    use std::path::Component;
    let path = std::path::Path::new(raw);
    !raw.is_empty() && path.components().all(|part| matches!(part, Component::Normal(_)))
}

#[tauri::command]
fn stat_files(root: String, files: Vec<Value>) -> Vec<Value> {
    let base = std::path::Path::new(&root);
    files
        .iter()
        .map(|f| {
            let rel = f.get("path").and_then(Value::as_str).unwrap_or_default();
            if !is_safe_relative_path(rel) {
                return json!({ "path": rel, "exists": false, "size": 0 });
            }
            match std::fs::metadata(base.join(rel)) {
                Ok(m) => json!({ "path": rel, "exists": m.is_file(), "size": m.len() }),
                Err(_) => json!({ "path": rel, "exists": false, "size": 0 }),
            }
        })
        .collect()
}

fn copy_dir_impl(src: &std::path::Path, dst: &std::path::Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dst)?;
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let to = dst.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir_impl(&entry.path(), &to)?;
        } else {
            std::fs::copy(entry.path(), &to)?;
        }
    }
    Ok(())
}

#[tauri::command]
fn copy_file(from: String, to: String) -> bool {
    let src = std::path::Path::new(&from);
    if !src.is_file() {
        return false;
    }
    if let Some(parent) = std::path::Path::new(&to).parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::copy(src, to).is_ok()
}

#[tauri::command]
async fn copy_dir(from: String, to: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        let src = std::path::PathBuf::from(&from);
        let dst = std::path::PathBuf::from(&to);
        // 目标在源内部会导致无限嵌套，直接拒绝
        if dst.starts_with(&src) && dst != src {
            return false;
        }
        copy_dir_impl(&src, &dst).is_ok()
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
fn remove_dir(path: String) -> bool {
    if !std::path::Path::new(&path).exists() {
        return true;
    }
    std::fs::remove_dir_all(path).is_ok()
}

#[tauri::command]
fn fetch_json(url: String) -> Option<Value> {
    match ureq::get(&url)
        .timeout(std::time::Duration::from_secs(10))
        .call()
    {
        Ok(resp) => resp.into_json::<Value>().ok(),
        Err(_) => None,
    }
}

/* ============================ 开机自启 ============================ */

#[cfg(target_os = "windows")]
#[tauri::command]
fn set_autostart(enabled: bool) -> bool {
    use winreg::enums::{HKEY_CURRENT_USER, KEY_ALL_ACCESS};
    use winreg::RegKey;

    let Ok(exe) = std::env::current_exe() else {
        return false;
    };
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let path = r"Software\Microsoft\Windows\CurrentVersion\Run";
    let Ok(key) = hkcu.open_subkey_with_flags(path, KEY_ALL_ACCESS) else {
        return false;
    };

    if enabled {
        key.set_value("Jasminatsuki", &format!("\"{}\"", exe.display()))
            .is_ok()
    } else {
        let _ = key.delete_value("Jasminatsuki");
        true
    }
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
fn set_autostart(_enabled: bool) -> bool {
    false
}

/* ============================ 目录与文件 ============================ */

fn rd_u16(b: &[u8], o: usize) -> u16 {
    u16::from_le_bytes([b[o], b[o + 1]])
}

fn rd_u32(b: &[u8], o: usize) -> u32 {
    u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]])
}

#[tauri::command]
fn list_files(root: String, limit: usize) -> Vec<Value> {
    let base = std::path::PathBuf::from(&root);
    let mut out = Vec::new();
    let mut stack = vec![base.clone()];
    while let Some(dir) = stack.pop() {
        if out.len() >= limit {
            break;
        }
        let Ok(entries) = std::fs::read_dir(&dir) else { continue };
        for entry in entries.flatten() {
            let p = entry.path();
            let Ok(md) = entry.metadata() else { continue };
            if md.is_dir() {
                stack.push(p);
            } else {
                let rel = p
                    .strip_prefix(&base)
                    .unwrap_or(&p)
                    .to_string_lossy()
                    .replace('/', "\\");
                out.push(json!({ "path": rel, "size": md.len() }));
                if out.len() >= limit {
                    break;
                }
            }
        }
    }
    out
}

fn sha256_stream(path: &std::path::Path) -> Option<String> {
    use sha2::{Digest, Sha256};
    use std::io::Read;

    let mut file = std::fs::File::open(path).ok()?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 128 * 1024];
    loop {
        let read = file.read(&mut buffer).ok()?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Some(format!("{:x}", hasher.finalize()))
}

#[tauri::command]
async fn hash_files(root: String, paths: Vec<String>) -> Vec<String> {
    tauri::async_runtime::spawn_blocking(move || {
        let base = std::path::PathBuf::from(&root);
        paths
            .iter()
            .map(|rel| {
                if !is_safe_relative_path(rel) {
                    String::new()
                } else {
                    sha256_stream(&base.join(rel)).unwrap_or_default()
                }
            })
            .collect()
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
fn list_exes(dir: String) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut stack = vec![(std::path::PathBuf::from(&dir), 0usize)];
    while let Some((d, depth)) = stack.pop() {
        if depth > 1 {
            continue;
        }
        let Ok(entries) = std::fs::read_dir(&d) else { continue };
        for e in entries.flatten() {
            let p = e.path();
            let is_dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
            if is_dir {
                stack.push((p, depth + 1));
            } else if p
                .extension()
                .map(|x| x.eq_ignore_ascii_case("exe"))
                .unwrap_or(false)
            {
                if let Some(n) = p.file_name() {
                    out.push(n.to_string_lossy().to_string());
                }
            }
        }
    }
    out.sort();
    out.dedup();
    out
}

#[tauri::command]
fn list_dirs(dir: String) -> Vec<Value> {
    let mut out = Vec::new();
    let Ok(entries) = std::fs::read_dir(&dir) else { return out };
    for e in entries.flatten() {
        if e.file_type().map(|t| t.is_dir()).unwrap_or(false) {
            out.push(json!({
                "name": e.file_name().to_string_lossy(),
                "path": e.path().to_string_lossy()
            }));
        }
    }
    out.sort_by(|a, b| a["name"].as_str().cmp(&b["name"].as_str()));
    out
}

#[tauri::command]
async fn move_dir_contents(from: String, to: String) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        move_dir_inner(from, to)
    })
    .await
    .unwrap_or(false)
}

fn move_dir_inner(from: String, to: String) -> bool {
    let src = std::path::PathBuf::from(&from);
    let dst = std::path::PathBuf::from(&to);
    if !src.exists() || src == dst {
        return false;
    }
    if std::fs::create_dir_all(&dst).is_err() {
        return false;
    }
    let Ok(entries) = std::fs::read_dir(&src) else { return false };
    let items: Vec<_> = entries.flatten().map(|e| e.path()).collect();
    for p in items {
        // 跳过 dst 本身、dst 的后代，以及 dst 的祖先（updata 就是祖先，否则会自己搬进自己）
        if p == dst || p.starts_with(&dst) || dst.starts_with(&p) {
            continue;
        }
        let Some(name) = p.file_name() else { continue };
        let target = dst.join(name);
        if p.is_dir() {
            if copy_dir_impl(&p, &target).is_err() {
                return false;
            }
            let _ = std::fs::remove_dir_all(&p);
        } else if std::fs::rename(&p, &target).is_err() {
            if std::fs::copy(&p, &target).is_err() {
                return false;
            }
            let _ = std::fs::remove_file(&p);
        }
    }
    true
}

/* ============================ 图标提取 ============================ */

fn b64(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0];
        let b1 = *chunk.get(1).unwrap_or(&0);
        let b2 = *chunk.get(2).unwrap_or(&0);
        out.push(T[(b0 >> 2) as usize] as char);
        out.push(T[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        out.push(if chunk.len() > 1 {
            T[(((b1 & 0x0f) << 2) | (b2 >> 6)) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            T[(b2 & 0x3f) as usize] as char
        } else {
            '='
        });
    }
    out
}

fn ico_from_exe(path: &std::path::Path) -> Option<Vec<u8>> {
    let data = std::fs::read(path).ok()?;
    if data.len() < 0x40 || &data[0..2] != b"MZ" {
        return None;
    }
    let pe = rd_u32(&data, 0x3c) as usize;
    if pe + 24 > data.len() || &data[pe..pe + 4] != b"PE\0\0" {
        return None;
    }
    let coff = pe + 4;
    let nsec = rd_u16(&data, coff + 2) as usize;
    let opt_size = rd_u16(&data, coff + 16) as usize;
    let opt = coff + 20;
    if opt + 4 > data.len() {
        return None;
    }
    let magic = rd_u16(&data, opt);
    let dd = if magic == 0x20b { opt + 112 } else { opt + 96 };
    if dd + 24 > data.len() {
        return None;
    }
    let res_rva = rd_u32(&data, dd + 16);
    let res_size = rd_u32(&data, dd + 20);
    if res_rva == 0 || res_size == 0 {
        return None;
    }

    let sec_off = opt + opt_size;
    let mut sections = Vec::new();
    for i in 0..nsec {
        let s = sec_off + i * 40;
        if s + 40 > data.len() {
            return None;
        }
        sections.push((
            rd_u32(&data, s + 12),
            rd_u32(&data, s + 8),
            rd_u32(&data, s + 20),
            rd_u32(&data, s + 16),
        ));
    }
    let rva2off = |rva: u32| -> Option<usize> {
        for &(va, vs, ptr, rs) in &sections {
            if rva >= va && rva < va + vs.max(rs) {
                return Some((ptr + (rva - va)) as usize);
            }
        }
        None
    };

    let res_off = rva2off(res_rva)?;
    let entries = |off: usize| -> Vec<(u32, u32)> {
        let mut v = Vec::new();
        if off + 16 > data.len() {
            return v;
        }
        let named = rd_u16(&data, off + 12) as usize;
        let ids = rd_u16(&data, off + 14) as usize;
        for i in 0..(named + ids) {
            let e = off + 16 + i * 8;
            if e + 8 > data.len() {
                break;
            }
            v.push((rd_u32(&data, e), rd_u32(&data, e + 4)));
        }
        v
    };

    let mut group = None;
    let mut icons: Vec<(u32, u32)> = Vec::new();
    for (ty, off) in entries(res_off) {
        if off & 0x8000_0000 == 0 {
            continue;
        }
        let lvl1 = res_off + (off & 0x7fff_ffff) as usize;
        for (id, o2) in entries(lvl1) {
            if o2 & 0x8000_0000 == 0 {
                continue;
            }
            let lvl2 = res_off + (o2 & 0x7fff_ffff) as usize;
            for (_, o3) in entries(lvl2) {
                if o3 & 0x8000_0000 != 0 {
                    continue;
                }
                let de = res_off + o3 as usize;
                if de + 16 > data.len() {
                    continue;
                }
                let rva = rd_u32(&data, de);
                if ty == 14 && group.is_none() {
                    group = Some(rva);
                } else if ty == 3 {
                    icons.push((id, rva));
                }
            }
        }
    }

    let g_off = rva2off(group?)?;
    if g_off + 6 > data.len() {
        return None;
    }
    let count = rd_u16(&data, g_off + 4) as usize;
    if count == 0 || count > 64 {
        return None;
    }

    struct Entry {
        w: u8,
        h: u8,
        cc: u8,
        res: u8,
        planes: u16,
        bit: u16,
        data: Vec<u8>,
    }

    let mut list: Vec<Entry> = Vec::new();
    for i in 0..count {
        let e = g_off + 6 + i * 14;
        if e + 14 > data.len() {
            return None;
        }
        let id = rd_u16(&data, e + 12) as u32;
        let bytes = rd_u32(&data, e + 8) as usize;
        let Some((_, irva)) = icons.iter().find(|(k, _)| *k == id) else {
            continue;
        };
        let Some(ioff) = rva2off(*irva) else { continue };
        if ioff + bytes > data.len() {
            continue;
        }
        list.push(Entry {
            w: data[e],
            h: data[e + 1],
            cc: data[e + 2],
            res: data[e + 3],
            planes: rd_u16(&data, e + 4),
            bit: rd_u16(&data, e + 6),
            data: data[ioff..ioff + bytes].to_vec(),
        });
    }
    if list.is_empty() {
        return None;
    }

    let mut out = Vec::new();
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&(list.len() as u16).to_le_bytes());
    let mut offset = 6 + list.len() * 16;
    for e in &list {
        out.push(e.w);
        out.push(e.h);
        out.push(e.cc);
        out.push(e.res);
        out.extend_from_slice(&e.planes.to_le_bytes());
        out.extend_from_slice(&e.bit.to_le_bytes());
        out.extend_from_slice(&(e.data.len() as u32).to_le_bytes());
        out.extend_from_slice(&(offset as u32).to_le_bytes());
        offset += e.data.len();
    }
    for e in &list {
        out.extend_from_slice(&e.data);
    }
    Some(out)
}

#[tauri::command]
fn extract_icon(exe: String) -> Option<String> {
    let ico = ico_from_exe(std::path::Path::new(&exe))?;
    Some(format!("data:image/x-icon;base64,{}", b64(&ico)))
}

/* ============================ 系统监视 ============================ */

static GPU_CACHE: std::sync::OnceLock<std::sync::Mutex<(std::time::Instant, Value)>> =
    std::sync::OnceLock::new();

fn gpu_info() -> Value {
    let cache = GPU_CACHE.get_or_init(|| {
        std::sync::Mutex::new((
            std::time::Instant::now() - std::time::Duration::from_secs(60),
            Value::Null,
        ))
    });

    if let Ok(guard) = cache.lock() {
        if guard.0.elapsed() < std::time::Duration::from_secs(10) {
            return guard.1.clone();
        }
    }

    let v = gpu_probe();
    if let Ok(mut guard) = cache.lock() {
        *guard = (std::time::Instant::now(), v.clone());
    }
    v
}

fn gpu_probe() -> Value {
    let mut smi = std::process::Command::new("nvidia-smi");
    smi.args([
        "--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total",
        "--format=csv,noheader,nounits",
    ]);
    no_window(&mut smi);
    let out = smi.output();

    if let Ok(o) = out {
        if o.status.success() {
            let text = String::from_utf8_lossy(&o.stdout);
            if let Some(line) = text.lines().next() {
                let p: Vec<&str> = line.split(',').map(|x| x.trim()).collect();
                if p.len() >= 5 {
                    return json!({
                        "name": p[0],
                        "util": p[1].parse::<f32>().unwrap_or(0.0),
                        "temp": p[2].parse::<f32>().unwrap_or(0.0),
                        "memUsed": p[3].parse::<f32>().unwrap_or(0.0),
                        "memTotal": p[4].parse::<f32>().unwrap_or(0.0)
                    });
                }
            }
        }
    }
    // 非 N 卡：走 PDH 计数器，任意厂商都有效
    let ps = r#"(Get-Counter '\GPU Engine(*engtype_3D)\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples | Measure-Object -Property CookedValue -Sum | Select-Object -ExpandProperty Sum"#;
    let mut fb = std::process::Command::new("powershell");
    fb.args(["-NoProfile", "-NonInteractive", "-Command", ps]);
    no_window(&mut fb);
    let fallback = fb.output();

    if let Ok(o) = fallback {
        if o.status.success() {
            let text = String::from_utf8_lossy(&o.stdout);
            if let Ok(v) = text.trim().parse::<f64>() {
                return json!({
                    "name": "GPU",
                    "util": v.min(100.0),
                    "temp": 0.0,
                    "memUsed": 0.0,
                    "memTotal": 0.0
                });
            }
        }
    }

    Value::Null
}

#[tauri::command]
async fn system_stats() -> Value {
    tauri::async_runtime::spawn_blocking(collect_stats)
        .await
        .unwrap_or(Value::Null)
}

fn collect_stats() -> Value {
    use sysinfo::{Disks, Networks, System};
    use std::time::Instant;

    // System 必须复用实例，CPU 使用率依赖前后两次采样差值。
    static SYSTEM: std::sync::OnceLock<Mutex<System>> = std::sync::OnceLock::new();
    let (cpu, mem_used, mem_total) = {
        let system = SYSTEM.get_or_init(|| Mutex::new(System::new()));
        match system.lock() {
            Ok(mut sys) => {
                sys.refresh_cpu_usage();
                sys.refresh_memory();
                (
                    sys.global_cpu_usage() as f64,
                    sys.used_memory() / 1024 / 1024,
                    sys.total_memory() / 1024 / 1024,
                )
            }
            Err(_) => (0.0, 0, 0),
        }
    };

    static DISKS: std::sync::OnceLock<Mutex<Disks>> = std::sync::OnceLock::new();
    let disk_json: Vec<Value> = {
        let disks = DISKS.get_or_init(|| Mutex::new(Disks::new_with_refreshed_list()));
        match disks.lock() {
            Ok(mut list) => {
                list.refresh(true);
                list.iter()
                    .map(|d| {
                        json!({
                            "name": d.name().to_string_lossy(),
                            "used": (d.total_space().saturating_sub(d.available_space())) / 1024 / 1024 / 1024,
                            "total": d.total_space() / 1024 / 1024 / 1024
                        })
                    })
                    .collect()
            }
            Err(_) => Vec::new(),
        }
    };

    // 网络采样返回每秒 KB；每次刷新使用 sysinfo 提供的增量字节数。
    static NETWORKS: std::sync::OnceLock<Mutex<Networks>> = std::sync::OnceLock::new();
    static LAST_NETWORK_SAMPLE: std::sync::OnceLock<Mutex<Instant>> = std::sync::OnceLock::new();
    let (received, transmitted) = {
        let networks = NETWORKS.get_or_init(|| Mutex::new(Networks::new_with_refreshed_list()));
        match networks.lock() {
            Ok(mut list) => {
                list.refresh(true);
                list.iter().fold((0u64, 0u64), |(rx, tx), (_, data)| {
                    (rx.saturating_add(data.received()), tx.saturating_add(data.transmitted()))
                })
            }
            Err(_) => (0, 0),
        }
    };
    let now = Instant::now();
    let elapsed = {
        let last = LAST_NETWORK_SAMPLE.get_or_init(|| Mutex::new(now));
        match last.lock() {
            Ok(mut previous) => {
                let seconds = now.duration_since(*previous).as_secs_f64().max(0.25);
                *previous = now;
                seconds
            }
            Err(_) => 1.5,
        }
    };
    let net = json!({
        "up": transmitted as f64 / 1024.0 / elapsed,
        "down": received as f64 / 1024.0 / elapsed
    });

    json!({
        "cpu": cpu,
        "memUsedMB": mem_used,
        "memTotalMB": mem_total,
        "disks": disk_json,
        "net": net,
        "gpu": gpu_info()
    })
}
}

/* ============================ 管理员 ============================ */

#[tauri::command]
fn is_admin() -> bool {
    // 能对 hosts 打开写句柄 ≈ 具备管理员权限（不实际写入）
    std::fs::OpenOptions::new()
        .write(true)
        .open("C:\\Windows\\System32\\drivers\\etc\\hosts")
        .is_ok()
}

#[tauri::command]
fn relaunch_as_admin(app: AppHandle) -> bool {
    let Ok(exe) = std::env::current_exe() else {
        return false;
    };
    let script = format!(
        "Start-Process -FilePath '{}' -Verb RunAs",
        exe.display()
    );
    let mut ps = std::process::Command::new("powershell");
    ps.args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script]);
    no_window(&mut ps);
    let ok = ps.spawn().is_ok();
    if ok {
        app.exit(0);
    }
    ok
}

/* ============================ 资源落盘 ============================ */

fn b64_decode(s: &str) -> Option<Vec<u8>> {
    let mut out: Vec<u8> = Vec::with_capacity(s.len() / 4 * 3);
    let mut buf: u32 = 0;
    let mut bits: u32 = 0;
    for c in s.bytes() {
        let v = match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' => break,
            _ => continue,
        } as u32;
        buf = (buf << 6) | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xff) as u8);
        }
    }
    Some(out)
}

#[tauri::command]
fn write_data_url(path: String, data_url: String, skip_if_exists: bool) -> bool {
    if skip_if_exists && std::path::Path::new(&path).exists() {
        return true;
    }
    let Some(idx) = data_url.find(";base64,") else {
        return false;
    };
    let Some(bytes) = b64_decode(&data_url[idx + 8..]) else {
        return false;
    };
    if let Some(parent) = std::path::Path::new(&path).parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(path, bytes).is_ok()
}

#[tauri::command]
fn write_text(path: String, text: String) -> bool {
    if let Some(parent) = std::path::Path::new(&path).parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(path, text).is_ok()
}

/* ============================ 隐藏子进程控制台 ============================ */

#[cfg(windows)]
fn no_window(cmd: &mut std::process::Command) -> &mut std::process::Command {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW)
}

#[cfg(not(windows))]
fn no_window(cmd: &mut std::process::Command) -> &mut std::process::Command {
    cmd
}

/* ============================ 内存释放（RAMMap 等价） ============================ */

#[cfg(target_os = "windows")]
mod mempurge {
    use std::ffi::c_void;

    #[repr(C)]
    pub struct Luid {
        pub low: u32,
        pub high: i32,
    }

    #[repr(C)]
    pub struct LuidAndAttributes {
        pub luid: Luid,
        pub attributes: u32,
    }

    #[repr(C)]
    pub struct TokenPrivileges {
        pub count: u32,
        pub privileges: [LuidAndAttributes; 1],
    }

    #[repr(C)]
    pub struct MemoryStatusEx {
        pub length: u32,
        pub memory_load: u32,
        pub total_phys: u64,
        pub avail_phys: u64,
        pub total_page_file: u64,
        pub avail_page_file: u64,
        pub total_virtual: u64,
        pub avail_virtual: u64,
        pub avail_extended_virtual: u64,
    }

    #[link(name = "ntdll")]
    extern "system" {
        fn NtSetSystemInformation(class: u32, info: *mut c_void, len: u32) -> i32;
    }

    #[link(name = "advapi32")]
    extern "system" {
        fn OpenProcessToken(process: *mut c_void, access: u32, token: *mut *mut c_void) -> i32;
        fn LookupPrivilegeValueW(system: *const u16, name: *const u16, luid: *mut Luid) -> i32;
        fn AdjustTokenPrivileges(
            token: *mut c_void,
            disable_all: i32,
            new_state: *const TokenPrivileges,
            len: u32,
            prev: *mut c_void,
            ret_len: *mut u32,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> *mut c_void;
        fn CloseHandle(h: *mut c_void) -> i32;
        fn GlobalMemoryStatusEx(buf: *mut MemoryStatusEx) -> i32;
    }

    const SYSTEM_MEMORY_LIST_INFORMATION: u32 = 80;

    pub const EMPTY_WORKING_SETS: u32 = 2;
    pub const PURGE_STANDBY_LIST: u32 = 4;

    /// SeProfileSingleProcessPrivilege —— 清内存列表必需，管理员才有
    pub fn enable_privilege() -> bool {
        unsafe {
            let mut token: *mut c_void = std::ptr::null_mut();
            if OpenProcessToken(GetCurrentProcess(), 0x28, &mut token) == 0 {
                return false;
            }
            let name: Vec<u16> = "SeProfileSingleProcessPrivilege\0".encode_utf16().collect();
            let mut luid = Luid { low: 0, high: 0 };
            if LookupPrivilegeValueW(std::ptr::null(), name.as_ptr(), &mut luid) == 0 {
                CloseHandle(token);
                return false;
            }
            let tp = TokenPrivileges {
                count: 1,
                privileges: [LuidAndAttributes { luid, attributes: 2 }],
            };
            let mut ret: u32 = 0;
            let ok = AdjustTokenPrivileges(
                token,
                0,
                &tp,
                std::mem::size_of::<TokenPrivileges>() as u32,
                std::ptr::null_mut(),
                &mut ret,
            );
            CloseHandle(token);
            ok != 0
        }
    }

    pub fn avail_mb() -> u64 {
        unsafe {
            let mut m = MemoryStatusEx {
                length: std::mem::size_of::<MemoryStatusEx>() as u32,
                memory_load: 0,
                total_phys: 0,
                avail_phys: 0,
                total_page_file: 0,
                avail_page_file: 0,
                total_virtual: 0,
                avail_virtual: 0,
                avail_extended_virtual: 0,
            };
            if GlobalMemoryStatusEx(&mut m) != 0 {
                m.avail_phys / 1024 / 1024
            } else {
                0
            }
        }
    }

    pub fn run(command: u32) -> bool {
        unsafe {
            let mut cmd = command;
            NtSetSystemInformation(
                SYSTEM_MEMORY_LIST_INFORMATION,
                &mut cmd as *mut u32 as *mut c_void,
                std::mem::size_of::<u32>() as u32,
            ) == 0
        }
    }
}

#[tauri::command]
fn purge_memory(working_sets: bool, standby: bool) -> Value {
    #[cfg(target_os = "windows")]
    {
        let before = mempurge::avail_mb();
        let privilege = mempurge::enable_privilege();

        let mut ok = true;
        if working_sets {
            ok &= mempurge::run(mempurge::EMPTY_WORKING_SETS);
        }
        if standby {
            ok &= mempurge::run(mempurge::PURGE_STANDBY_LIST);
        }

        std::thread::sleep(std::time::Duration::from_millis(250));
        let after = mempurge::avail_mb();

        return json!({
            "ok": ok,
            "privilege": privilege,
            "beforeMB": before,
            "afterMB": after,
            "freedMB": after.saturating_sub(before)
        });
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = (working_sets, standby);
        json!({ "ok": false, "freedMB": 0 })
    }
}

/* ============================ 管理员自提权 ============================ */

#[cfg(windows)]
#[link(name = "shell32")]
extern "system" {
    fn ShellExecuteW(
        hwnd: *mut std::ffi::c_void,
        op: *const u16,
        file: *const u16,
        params: *const u16,
        dir: *const u16,
        show: i32,
    ) -> *mut std::ffi::c_void;
}

/// release 构建强制以管理员身份运行：不是管理员就用 runas 重启自己并退出。
/// dev 构建跳过，否则 cargo 会以为程序立刻退出。
#[cfg(all(windows, not(debug_assertions)))]
fn ensure_admin() {
    if is_admin() {
        return;
    }
    unsafe {
        let Ok(exe) = std::env::current_exe() else {
            return;
        };
        let file: Vec<u16> = exe
            .to_string_lossy()
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let verb: Vec<u16> = "runas\0".encode_utf16().collect();
        ShellExecuteW(
            std::ptr::null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        );
    }
    std::process::exit(0);
}

#[cfg(not(all(windows, not(debug_assertions))))]
fn ensure_admin() {}

/* ============================ 窗口 ============================ */

#[tauri::command]
fn win_minimize(window: WebviewWindow) {
    let _ = window.minimize();
}

#[tauri::command]
fn win_toggle_maximize(window: WebviewWindow) {
    match window.is_maximized() {
        Ok(true) => {
            let _ = window.unmaximize();
        }
        _ => {
            let _ = window.maximize();
        }
    }
}

#[tauri::command]
fn win_close(window: WebviewWindow) {
    let _ = window.close();
}

#[tauri::command]
fn win_hide_to_tray(window: WebviewWindow) {
    let _ = window.hide();
}

#[tauri::command]
fn app_exit(app: AppHandle) {
    app.exit(0);
}

/* ============================ 入口 ============================ */

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    ensure_admin();

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(GameProcess(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_state,
            app_root,
            append_log,
            pick_folder,
            pick_file,
            remove_file,
            purge_memory,
            open_path,
            open_external,
            ensure_dirs,
            stat_files,
            copy_dir,
            copy_file,
            remove_dir,
            fetch_json,
            set_autostart,
            list_files,
            hash_files,
            list_exes,
            list_dirs,
            move_dir_contents,
            extract_icon,
            system_stats,
            is_admin,
            relaunch_as_admin,
            launch_game,
            game_running,
            kill_game,
            win_minimize,
            win_toggle_maximize,
            win_close,
            win_hide_to_tray,
            app_exit,
            write_data_url,
            write_text
        ])
        .setup(|app| {
            use tauri::menu::{Menu, MenuItem};
            use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

            let show = MenuItem::with_id(app, "show", "显示主窗口", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "退出启动器", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;

            if let Some(icon) = app.default_window_icon().cloned() {
                let built = TrayIconBuilder::with_id("main")
                    .icon(icon)
                    .tooltip("Jasminatsuki 茉莉花启动器")
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "show" => {
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.unminimize();
                                let _ = w.set_focus();
                            }
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(w) = app.get_webview_window("main") {
                                let _ = w.show();
                                let _ = w.unminimize();
                                let _ = w.set_focus();
                            }
                        }
                    })
                    .build(app);

                if built.is_err() {
                    eprintln!("[tray] 托盘图标创建失败：{:?}", built.err());
                }
            } else {
                eprintln!("[tray] 没有默认窗口图标，托盘已跳过");
            }
            Ok(())
        })

        .run(tauri::generate_context!())
        .expect("启动 Jasminatsuki 失败");
}
