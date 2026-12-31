/// Paints the desktop title bar the same black as the app under it.
#[cfg(desktop)]
fn black_title_bar(window: &tauri::WebviewWindow) {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        use windows_sys::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_CAPTION_COLOR};
        // A COLORREF. Ignored before Windows 11, which keeps its own dark bar.
        let black: u32 = 0;
        unsafe {
            DwmSetWindowAttribute(hwnd.0 as _, DWMWA_CAPTION_COLOR as u32, (&black as *const u32).cast(), 4);
        }
    }
    #[cfg(target_os = "macos")]
    {
        let _ = window.set_title_bar_style(tauri::TitleBarStyle::Transparent);
        let _ = window.set_background_color(Some(tauri::window::Color(0, 0, 0, 255)));
    }
    let _ = window;
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|_app| {
            #[cfg(desktop)]
            {
                use tauri::Manager;
                if let Some(window) = _app.get_webview_window("main") {
                    black_title_bar(&window);
                }
            }
            Ok(())
        })
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_http::init())
        // Keeps access to a folder you picked, across restarts.
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("failed to start Binder");
}
