use chrono::Utc;
use rusqlite::{params, Connection};
use serde::Serialize;
use std::{path::Path, process::Command, sync::Mutex};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder,
};

struct AppState { db: Mutex<Connection> }

#[derive(Serialize)]
struct Project { id: String, name: String, description: String, updated_at: String }
#[derive(Serialize)]
struct Note { id: String, content: String, updated_at: String }
#[derive(Serialize)]
struct StickyNote {
    id: String, content: String, color: String, source_note_id: Option<String>, x: i32, y: i32,
    width: u32, height: u32, always_on_top: bool, is_open: bool, updated_at: String,
}
#[derive(Serialize)]
struct Shortcut { id: String, name: String, path: String, added_at: String }
#[derive(Serialize)]
struct Website { id: String, name: String, url: String, added_at: String }

#[tauri::command]
fn list_notes(state: State<'_, AppState>) -> Result<Vec<Note>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id, content, updated_at FROM notes ORDER BY updated_at DESC").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| Ok(Note { id: row.get(0)?, content: row.get(1)?, updated_at: row.get(2)? })).map_err(|e| e.to_string())?;
    rows.map(|r| r.map_err(|e| e.to_string())).collect()
}

#[tauri::command]
fn save_note(content: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Note, String> {
    let clean = content.trim();
    if clean.is_empty() { return Err("内容不能为空".into()); }
    let id = uuid::Uuid::new_v4().to_string();
    let updated_at = Utc::now().to_rfc3339();
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("INSERT INTO notes (id, content, updated_at) VALUES (?1, ?2, ?3)", params![id, clean, updated_at]).map_err(|e| e.to_string())?;
    let note = Note { id, content: clean.to_string(), updated_at };
    let _ = app.emit("notes-updated", ());
    Ok(note)
}

#[tauri::command]
fn list_projects(state: State<'_, AppState>) -> Result<Vec<Project>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id, name, description, updated_at FROM projects ORDER BY updated_at DESC").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| Ok(Project { id: row.get(0)?, name: row.get(1)?, description: row.get(2)?, updated_at: row.get(3)? })).map_err(|e| e.to_string())?;
    rows.map(|r| r.map_err(|e| e.to_string())).collect()
}

#[tauri::command]
fn save_project(id: Option<String>, name: String, description: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Project, String> {
    let clean_name = name.trim();
    if clean_name.is_empty() { return Err("项目名称不能为空".into()); }
    let project_id = id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let updated_at = Utc::now().to_rfc3339();
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("INSERT INTO projects (id, name, description, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, updated_at=excluded.updated_at", params![project_id, clean_name, description.trim(), updated_at]).map_err(|e| e.to_string())?;
    let project = Project { id: project_id, name: clean_name.to_string(), description: description.trim().to_string(), updated_at };
    let _ = app.emit("projects-updated", ());
    Ok(project)
}

#[tauri::command]
fn delete_project(id: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM projects WHERE id = ?1", params![id]).map_err(|e| e.to_string())?;
    let _ = app.emit("projects-updated", ());
    Ok(())
}

fn row_to_sticky(row: &rusqlite::Row<'_>) -> rusqlite::Result<StickyNote> {
    Ok(StickyNote { id: row.get(0)?, content: row.get(1)?, color: row.get(2)?, source_note_id: row.get(3)?, x: row.get(4)?, y: row.get(5)?, width: row.get(6)?, height: row.get(7)?, always_on_top: row.get::<_, i32>(8)? != 0, is_open: row.get::<_, i32>(9)? != 0, updated_at: row.get(10)? })
}

#[tauri::command]
fn list_sticky_notes(state: State<'_, AppState>) -> Result<Vec<StickyNote>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id, content, color, source_note_id, x, y, width, height, always_on_top, is_open, updated_at FROM sticky_notes ORDER BY updated_at DESC").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], row_to_sticky).map_err(|e| e.to_string())?;
    rows.map(|r| r.map_err(|e| e.to_string())).collect()
}

#[tauri::command]
fn get_sticky_note(id: String, state: State<'_, AppState>) -> Result<StickyNote, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.query_row("SELECT id, content, color, source_note_id, x, y, width, height, always_on_top, is_open, updated_at FROM sticky_notes WHERE id=?1", params![id], row_to_sticky).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_sticky_note(id: Option<String>, content: String, color: String, source_note_id: Option<String>, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<StickyNote, String> {
    let clean = content.trim();
    let sticky_id = id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let updated_at = Utc::now().to_rfc3339();
    let safe_color = if ["violet", "blue", "mint", "amber", "rose"].contains(&color.as_str()) { color } else { "violet".to_string() };
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("INSERT INTO sticky_notes (id, content, color, source_note_id, x, y, width, height, always_on_top, is_open, updated_at) VALUES (?1, ?2, ?3, ?4, 120, 120, 300, 260, 1, 1, ?5) ON CONFLICT(id) DO UPDATE SET content=excluded.content, color=excluded.color, source_note_id=COALESCE(excluded.source_note_id, sticky_notes.source_note_id), updated_at=excluded.updated_at", params![sticky_id, clean, safe_color, source_note_id, updated_at]).map_err(|e| e.to_string())?;
    let sticky = conn.query_row("SELECT id, content, color, source_note_id, x, y, width, height, always_on_top, is_open, updated_at FROM sticky_notes WHERE id=?1", params![sticky_id], row_to_sticky).map_err(|e| e.to_string())?;
    if let Some(source_id) = &sticky.source_note_id { conn.execute("UPDATE notes SET content=?2, updated_at=?3 WHERE id=?1", params![source_id, clean, updated_at]).map_err(|e| e.to_string())?; }
    let _ = app.emit("notes-updated", ());
    let _ = app.emit("sticky-notes-updated", ());
    Ok(sticky)
}

#[tauri::command]
fn update_sticky_window(id: String, x: i32, y: i32, width: u32, height: u32, always_on_top: bool, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("UPDATE sticky_notes SET x=?2, y=?3, width=?4, height=?5, always_on_top=?6 WHERE id=?1", params![id, x, y, width.max(220), height.max(160), if always_on_top { 1 } else { 0 }]).map_err(|e| e.to_string())?;
    let _ = app.emit("sticky-notes-updated", ());
    Ok(())
}

#[tauri::command]
fn close_sticky_window(id: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        conn.execute("UPDATE sticky_notes SET is_open=0 WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
    }
    if let Some(window) = app.get_webview_window(&format!("sticky-{id}")) {
        // Hide instead of destroying: reopening the same note is reliable and does not
        // trigger WebView teardown while its own command is still resolving.
        let _ = window.hide();
    }
    let _ = app.emit("sticky-notes-updated", ());
    Ok(())
}

#[tauri::command]
fn delete_sticky_note(id: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM sticky_notes WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
    }
    if let Some(window) = app.get_webview_window(&format!("sticky-{id}")) {
        // The database deletion is authoritative. A window teardown failure must not
        // roll the UI back into believing the note still exists.
        let _ = window.destroy();
    }
    let _ = app.emit("sticky-notes-updated", ());
    Ok(())
}

#[tauri::command]
async fn open_sticky_window(id: String, app: tauri::AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let sticky = {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        conn.query_row("SELECT id, content, color, source_note_id, x, y, width, height, always_on_top, is_open, updated_at FROM sticky_notes WHERE id=?1", params![id], row_to_sticky).map_err(|e| e.to_string())?
    };
    let label = format!("sticky-{}", sticky.id);
    {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        conn.execute("UPDATE sticky_notes SET is_open=1 WHERE id=?1", params![sticky.id]).map_err(|e| e.to_string())?;
    }
    let _ = app.emit("sticky-notes-updated", ());
    if let Some(window) = app.get_webview_window(&label) {
        window.show().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }
    let window = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
        .title("LifeDock Sticky Note")
        .inner_size(sticky.width as f64, sticky.height as f64)
        .position(sticky.x as f64, sticky.y as f64)
        .min_inner_size(220.0, 160.0)
        .decorations(false)
        .transparent(true)
        .always_on_top(sticky.always_on_top)
        .skip_taskbar(true)
        .resizable(true)
        .visible(true)
        .build().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn list_shortcuts(state: State<'_, AppState>) -> Result<Vec<Shortcut>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id, name, path, added_at FROM shortcuts ORDER BY added_at DESC").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| Ok(Shortcut { id: row.get(0)?, name: row.get(1)?, path: row.get(2)?, added_at: row.get(3)? })).map_err(|e| e.to_string())?;
    rows.map(|r| r.map_err(|e| e.to_string())).collect()
}

#[tauri::command]
fn add_shortcut(path: String, name: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Shortcut, String> {
    let p = Path::new(&path);
    if !p.exists() { return Err("找不到这个文件或文件夹".into()); }
    let allowed = p.is_dir() || p.is_file();
    if !allowed { return Err("请选择存在的文件或文件夹".into()); }
    let id = uuid::Uuid::new_v4().to_string();
    let clean_name = if name.trim().is_empty() { p.file_stem().and_then(|v| v.to_str()).unwrap_or("快捷入口").to_string() } else { name.trim().to_string() };
    let added_at = Utc::now().to_rfc3339();
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("INSERT OR IGNORE INTO shortcuts (id, name, path, added_at) VALUES (?1, ?2, ?3, ?4)", params![id, clean_name, path, added_at]).map_err(|e| e.to_string())?;
    let item = Shortcut { id, name: clean_name, path, added_at };
    let _ = app.emit("shortcuts-updated", ());
    Ok(item)
}

#[tauri::command]
fn delete_shortcut(id: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM shortcuts WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
    let _ = app.emit("shortcuts-updated", ());
    Ok(())
}

#[tauri::command]
fn launch_shortcut(path: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !p.exists() { return Err("这个快捷入口指向的文件已不存在".into()); }
    if p.is_dir() {
        Command::new("explorer.exe").arg(p).spawn().map_err(|e| e.to_string())?;
        return Ok(());
    }
    let ext = p.extension().and_then(|v| v.to_str()).unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "exe" => { Command::new(p).spawn().map_err(|e| e.to_string())?; }
        "lnk" | "url" => { Command::new("explorer.exe").arg(p).spawn().map_err(|e| e.to_string())?; }
        _ => { Command::new("explorer.exe").arg(p).spawn().map_err(|e| e.to_string())?; }
    }
    Ok(())
}

#[tauri::command]
fn open_parent_folder(path: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !p.exists() { return Err("路径不存在".into()); }
    if p.is_dir() { Command::new("explorer.exe").arg(p).spawn().map_err(|e| e.to_string())?; }
    else { Command::new("explorer.exe").arg("/select,").arg(p).spawn().map_err(|e| e.to_string())?; }
    Ok(())
}

#[tauri::command]
fn list_websites(state: State<'_, AppState>) -> Result<Vec<Website>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id, name, url, added_at FROM websites ORDER BY added_at DESC").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| Ok(Website { id: row.get(0)?, name: row.get(1)?, url: row.get(2)?, added_at: row.get(3)? })).map_err(|e| e.to_string())?;
    rows.map(|r| r.map_err(|e| e.to_string())).collect()
}

#[tauri::command]
fn save_website(name: String, url: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Website, String> {
    let mut clean_url = url.trim().to_string();
    if !clean_url.starts_with("https://") && !clean_url.starts_with("http://") { clean_url = format!("https://{clean_url}"); }
    let parsed = url::Url::parse(&clean_url).map_err(|_| "网址格式不正确".to_string())?;
    if !["http", "https"].contains(&parsed.scheme()) { return Err("只允许 HTTP/HTTPS 网站".into()); }
    let id = uuid::Uuid::new_v4().to_string();
    let clean_name = if name.trim().is_empty() { parsed.host_str().unwrap_or("网站").to_string() } else { name.trim().to_string() };
    let added_at = Utc::now().to_rfc3339();
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("INSERT INTO websites (id, name, url, added_at) VALUES (?1, ?2, ?3, ?4)", params![id, clean_name, clean_url, added_at]).map_err(|e| e.to_string())?;
    let item = Website { id, name: clean_name, url: clean_url, added_at };
    let _ = app.emit("websites-updated", ());
    Ok(item)
}

#[tauri::command]
fn delete_website(id: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM websites WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
    let _ = app.emit("websites-updated", ());
    Ok(())
}

#[tauri::command]
fn open_website(id: String, state: State<'_, AppState>) -> Result<String, String> {
    let website = {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        conn.query_row("SELECT id, name, url, added_at FROM websites WHERE id=?1", params![id], |row| Ok(Website { id: row.get(0)?, name: row.get(1)?, url: row.get(2)?, added_at: row.get(3)? })).map_err(|e| e.to_string())?
    };
    let parsed = url::Url::parse(&website.url).map_err(|e| e.to_string())?;
    if !["http", "https"].contains(&parsed.scheme()) { return Err("只允许 HTTP/HTTPS 网站".into()); }
    // Open via Windows shell association. This avoids the blank remote WebView issue
    // and preserves the user's normal browser profile, cookies and extensions.
    Command::new("cmd.exe")
        .args(["/C", "start", "", parsed.as_str()])
        .spawn()
        .map_err(|e| format!("无法启动系统默认浏览器：{e}"))?;
    Ok("已交给系统默认浏览器打开（使用浏览器原有登录状态）".into())
}

#[tauri::command]
fn show_widget(label: String, app: tauri::AppHandle) -> Result<(), String> {
    let window = app.get_webview_window(&label).ok_or_else(|| format!("找不到窗口：{label}"))?;
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let app_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&app_dir)?;
            let db_path = app_dir.join("lifedock.db");
            let conn = Connection::open(db_path)?;
            conn.execute_batch(
                "CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, content TEXT NOT NULL, updated_at TEXT NOT NULL);
                 CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
                 CREATE TABLE IF NOT EXISTS sticky_notes (id TEXT PRIMARY KEY, content TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT 'violet', source_note_id TEXT, x INTEGER NOT NULL DEFAULT 120, y INTEGER NOT NULL DEFAULT 120, width INTEGER NOT NULL DEFAULT 300, height INTEGER NOT NULL DEFAULT 260, always_on_top INTEGER NOT NULL DEFAULT 1, is_open INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
                 CREATE TABLE IF NOT EXISTS shortcuts (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE, added_at TEXT NOT NULL);
                 CREATE TABLE IF NOT EXISTS websites (id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, added_at TEXT NOT NULL);"
            )?;
            // Migrate databases created by LifeDock 0.3/0.4 without losing existing notes.
            let has_is_open: bool = conn.query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('sticky_notes') WHERE name='is_open')",
                [], |row| row.get(0)
            )?;
            if !has_is_open {
                conn.execute("ALTER TABLE sticky_notes ADD COLUMN is_open INTEGER NOT NULL DEFAULT 1", [])?;
            }
            app.manage(AppState { db: Mutex::new(conn) });
            let show = MenuItem::with_id(app, "show", "显示 LifeDock", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "退出 LifeDock", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            let mut tray = TrayIconBuilder::new().menu(&menu);
            if let Some(icon) = app.default_window_icon() { tray = tray.icon(icon.clone()); }
            tray.on_menu_event(|app, event| match event.id.as_ref() {
                "show" => if let Some(window) = app.get_webview_window("main") { let _ = window.show(); let _ = window.set_focus(); },
                "quit" => app.exit(0), _ => {}
            }).build(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_notes, save_note, list_projects, save_project, delete_project, show_widget,
            list_sticky_notes, get_sticky_note, save_sticky_note, update_sticky_window, close_sticky_window, delete_sticky_note, open_sticky_window,
            list_shortcuts, add_shortcut, delete_shortcut, launch_shortcut, open_parent_folder,
            list_websites, save_website, delete_website, open_website
        ])
        .run(tauri::generate_context!())
        .expect("error while running LifeDock");
}
