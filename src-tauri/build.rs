fn main() {
    // 不使用自定义 app_manifest：
    // tauri-build 的默认清单里带有 Common-Controls v6 依赖，
    // 去掉它会导致 TaskDialogIndirect 无法解析（exe 直接起不来）。
    // 管理员权限改为运行时自提权（见 lib.rs 的 ensure_admin）。
    tauri_build::build()
}