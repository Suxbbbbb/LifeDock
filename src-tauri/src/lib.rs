use chrono::Utc;
use rusqlite::{params, Connection};
use serde::Serialize;
use std::{fs, path::{Path, PathBuf}, process::Command, sync::Mutex};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder,
};

struct AppState { db: Mutex<Connection> }

#[derive(Serialize)]
struct Project { id: String, name: String, description: String, updated_at: String, folder_path: Option<String>, project_type: String }
#[derive(Serialize)]
struct ProjectFile { path: String, name: String, is_dir: bool, size: u64, extension: String }
#[derive(Serialize)]
struct CanvasWidget { id: String, x: i32, y: i32, width: u32, height: u32, is_open: bool }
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
    // Keep filesystem probing outside the database lock: detecting project types
    // touches disk and should not block unrelated note/project operations.
    let raw_projects = {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        let mut stmt = conn.prepare("SELECT id, name, description, updated_at, folder_path FROM projects ORDER BY updated_at DESC").map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |row| Ok((
            row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?,
            row.get::<_, String>(3)?, row.get::<_, Option<String>>(4)?,
        ))).map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?
    };
    Ok(raw_projects.into_iter().map(|(id, name, description, updated_at, folder_path)| {
        let project_type = folder_path.as_deref().map(detect_project_type).unwrap_or_else(|| "普通项目".to_string());
        Project { id, name, description, updated_at, folder_path, project_type }
    }).collect())
}

#[tauri::command]
fn save_project(id: Option<String>, name: String, description: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Project, String> {
    let clean_name = name.trim();
    if clean_name.is_empty() { return Err("项目名称不能为空".into()); }
    let project_id = id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let updated_at = Utc::now().to_rfc3339();
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("INSERT INTO projects (id, name, description, updated_at, folder_path) VALUES (?1, ?2, ?3, ?4, NULL) ON CONFLICT(id) DO UPDATE SET name=excluded.name, description=excluded.description, updated_at=excluded.updated_at", params![project_id, clean_name, description.trim(), updated_at]).map_err(|e| e.to_string())?;
    let folder_path: Option<String> = conn.query_row("SELECT folder_path FROM projects WHERE id=?1", params![project_id], |row| row.get(0)).map_err(|e| e.to_string())?;
    drop(conn);
    let project_type = folder_path.as_deref().map(detect_project_type).unwrap_or_else(|| "普通项目".to_string());
    let project = Project { id: project_id, name: clean_name.to_string(), description: description.trim().to_string(), updated_at, project_type, folder_path };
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

fn detect_project_type(folder: &str) -> String {
    let root = Path::new(folder);
    for (marker, kind) in [
        ("package.json", "Node.js / Web"),
        ("Cargo.toml", "Rust"),
        ("pyproject.toml", "Python"),
        ("requirements.txt", "Python"),
        ("CMakeLists.txt", "C / C++"),
        ("go.mod", "Go"),
    ] {
        if root.join(marker).is_file() { return kind.to_string(); }
    }
    if let Ok(entries) = fs::read_dir(root) {
        for entry in entries.flatten() {
            let path = entry.path();
            match path.extension().and_then(|v| v.to_str()).map(|v| v.to_ascii_lowercase()) {
                Some(ext) if ext == "sln" => return ".NET / Visual Studio".to_string(),
                Some(ext) if ext == "csproj" => return ".NET / C#".to_string(),
                _ => {}
            }
        }
    }
    "通用项目".to_string()
}

fn project_root(project_id: &str, state: &State<'_, AppState>) -> Result<PathBuf, String> {
    let raw: Option<String> = {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        conn.query_row("SELECT folder_path FROM projects WHERE id=?1", params![project_id], |row| row.get(0))
            .map_err(|_| "项目不存在".to_string())?
    };
    let raw = raw.ok_or_else(|| "请先为项目关联本地文件夹".to_string())?;
    // Canonicalization and directory checks are filesystem work; do them after
    // releasing the SQLite mutex so other commands remain responsive.
    let root = PathBuf::from(raw).canonicalize().map_err(|e| format!("项目文件夹不可访问：{e}"))?;
    if !root.is_dir() { return Err("项目路径不是文件夹".into()); }
    Ok(root)
}

#[tauri::command]
fn attach_project_folder(id: String, folder_path: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Project, String> {
    let root = PathBuf::from(folder_path.trim()).canonicalize().map_err(|e| format!("无法读取文件夹：{e}"))?;
    if !root.is_dir() { return Err("请选择一个文件夹".into()); }
    let folder = root.to_string_lossy().to_string();
    let updated_at = Utc::now().to_rfc3339();
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("UPDATE projects SET folder_path=?2, updated_at=?3 WHERE id=?1", params![id, folder, updated_at]).map_err(|e| e.to_string())?;
    let (project_id, name, description, updated_at, folder_path) = conn.query_row("SELECT id, name, description, updated_at, folder_path FROM projects WHERE id=?1", params![id], |row| Ok((
        row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, String>(2)?,
        row.get::<_, String>(3)?, row.get::<_, Option<String>>(4)?,
    ))).map_err(|e| e.to_string())?;
    drop(conn);
    let project_type = folder_path.as_deref().map(detect_project_type).unwrap_or_else(|| "普通项目".to_string());
    let project = Project { id: project_id, name, description, updated_at, folder_path, project_type };
    let _ = app.emit("projects-updated", ());
    Ok(project)
}

fn walk_project(root: &Path, dir: &Path, out: &mut Vec<ProjectFile>, depth: usize) -> Result<(), String> {
    if depth > 12 || out.len() > 5000 { return Ok(()); }
    // An unreadable nested directory or a file disappearing during a scan should
    // not abort the entire project tree. The root itself is still validated by
    // project_root before this function is entered.
    let mut entries = fs::read_dir(dir).map_err(|e| format!("无法读取项目目录：{e}"))?
        .filter_map(Result::ok).collect::<Vec<_>>();
    entries.sort_unstable_by(|a, b| {
        a.file_name().to_string_lossy().to_lowercase()
            .cmp(&b.file_name().to_string_lossy().to_lowercase())
    });
    for entry in entries {
        if out.len() >= 5000 { break; }
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        // Files can be removed or become inaccessible while the user is browsing.
        let meta = match fs::symlink_metadata(&path) { Ok(meta) => meta, Err(_) => continue };
        if meta.file_type().is_symlink() { continue; }
        let is_dir = meta.is_dir();
        if is_dir && [".git", "node_modules", "target", "dist", "build", ".next", ".venv", "venv", "__pycache__", ".idea", ".vscode"].contains(&name.as_str()) { continue; }
        let relative = path.strip_prefix(root).map_err(|_| "检测到越界路径".to_string())?.to_string_lossy().replace('\\', "/");
        let extension = path.extension().and_then(|v| v.to_str()).unwrap_or("").to_ascii_lowercase();
        out.push(ProjectFile { path: relative, name, is_dir, size: meta.len(), extension });
        if is_dir {
            // A permission-denied child should not hide accessible siblings.
            let _ = walk_project(root, &path, out, depth + 1);
        }
    }
    Ok(())
}

#[tauri::command]
fn list_project_files(project_id: String, state: State<'_, AppState>) -> Result<Vec<ProjectFile>, String> {
    let root = project_root(&project_id, &state)?;
    let mut files = Vec::new();
    walk_project(&root, &root, &mut files, 0)?;
    Ok(files)
}

fn safe_project_file(root: &Path, relative_path: &str) -> Result<PathBuf, String> {
    let rel = Path::new(relative_path);
    if rel.is_absolute() || rel.components().any(|c| matches!(c, std::path::Component::ParentDir | std::path::Component::RootDir | std::path::Component::Prefix(_))) {
        return Err("文件路径无效".into());
    }
    let candidate = root.join(rel).canonicalize().map_err(|e| format!("文件不可访问：{e}"))?;
    if !candidate.starts_with(root) || !candidate.is_file() { return Err("文件路径超出项目范围或不是普通文件".into()); }
    let metadata = fs::metadata(&candidate).map_err(|e| e.to_string())?;
    if metadata.len() > 2 * 1024 * 1024 { return Err("文件超过 2 MB，暂不支持在内置编辑器中打开".into()); }
    Ok(candidate)
}

fn is_text_project_file(path: &Path) -> bool {
    let name = path.file_name().and_then(|v| v.to_str()).unwrap_or("").to_ascii_lowercase();
    if [".gitignore", ".gitattributes", ".editorconfig", ".env", "dockerfile", "makefile", "justfile", "license", "readme"].contains(&name.as_str()) { return true; }
    let ext = path.extension().and_then(|v| v.to_str()).unwrap_or("").to_ascii_lowercase();
    ["txt","md","mdx","json","jsonc","js","jsx","ts","tsx","css","scss","html","htm","xml","yaml","yml","toml","rs","py","java","kt","go","c","h","cpp","hpp","cs","sln","csproj","vue","svelte","sh","ps1","bat","sql","env","gitignore","lock","ini","cfg","conf","properties","gradle","dart","swift","rb","php","ipynb"].contains(&ext.as_str())
}

#[tauri::command]
fn read_project_file(project_id: String, relative_path: String, state: State<'_, AppState>) -> Result<String, String> {
    let root = project_root(&project_id, &state)?;
    let path = safe_project_file(&root, &relative_path)?;
    if !is_text_project_file(&path) { return Err("该文件类型暂不支持文本编辑".into()); }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    String::from_utf8(bytes).map_err(|_| "文件不是有效 UTF-8 文本，已按二进制文件处理".into())
}

#[tauri::command]
fn write_project_file(project_id: String, relative_path: String, content: String, state: State<'_, AppState>) -> Result<(), String> {
    if content.len() > 2 * 1024 * 1024 { return Err("文件内容超过 2 MB，无法保存".into()); }
    let root = project_root(&project_id, &state)?;
    let path = safe_project_file(&root, &relative_path)?;
    if !is_text_project_file(&path) { return Err("该文件类型不允许文本写入".into()); }
    fs::write(path, content.as_bytes()).map_err(|e| format!("保存失败：{e}"))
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
fn list_canvas_widgets(state: State<'_, AppState>) -> Result<Vec<CanvasWidget>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id, x, y, width, height, is_open FROM canvas_widgets").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| Ok(CanvasWidget { id: row.get(0)?, x: row.get(1)?, y: row.get(2)?, width: row.get(3)?, height: row.get(4)?, is_open: row.get::<_, i32>(5)? != 0 })).map_err(|e| e.to_string())?;
    rows.map(|r| r.map_err(|e| e.to_string())).collect()
}

#[tauri::command]
async fn open_canvas_widget(id: String, app: tauri::AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    if !["welcome", "clock", "projects", "idea", "apps", "notes"].contains(&id.as_str()) {
        return Err("未知的桌面组件".into());
    }
    let widget = {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        conn.execute("INSERT OR IGNORE INTO canvas_widgets (id, x, y, width, height, is_open) VALUES (?1, 160, 120, 360, 300, 0)", params![id]).map_err(|e| e.to_string())?;
        conn.execute("UPDATE canvas_widgets SET is_open=1 WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
        conn.query_row("SELECT id, x, y, width, height, is_open FROM canvas_widgets WHERE id=?1", params![id], |row| Ok(CanvasWidget { id: row.get(0)?, x: row.get(1)?, y: row.get(2)?, width: row.get(3)?, height: row.get(4)?, is_open: row.get::<_, i32>(5)? != 0 })).map_err(|e| e.to_string())?
    };
    let _ = app.emit("canvas-widgets-updated", ());
    let label = format!("canvas-{}", widget.id);
    if let Some(window) = app.get_webview_window(&label) {
        window.show().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }
    WebviewWindowBuilder::new(&app, &label, WebviewUrl::App("index.html".into()))
        .title("LifeDock · 桌面组件")
        .inner_size(widget.width as f64, widget.height as f64)
        .position(widget.x as f64, widget.y as f64)
        .min_inner_size(240.0, 180.0)
        .decorations(false)
        .transparent(false)
        .always_on_top(false)
        .skip_taskbar(false)
        .resizable(true)
        .visible(true)
        .build().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn close_canvas_widget(id: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<(), String> {
    {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        conn.execute("UPDATE canvas_widgets SET is_open=0 WHERE id=?1", params![id]).map_err(|e| e.to_string())?;
    }
    if let Some(window) = app.get_webview_window(&format!("canvas-{id}")) { let _ = window.hide(); }
    let _ = app.emit("canvas-widgets-updated", ());
    Ok(())
}

#[tauri::command]
fn update_canvas_widget_window(id: String, x: i32, y: i32, width: u32, height: u32, state: State<'_, AppState>) -> Result<(), String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.execute("UPDATE canvas_widgets SET x=?2, y=?3, width=?4, height=?5 WHERE id=?1", params![id, x, y, width.max(240), height.max(180)]).map_err(|e| e.to_string())?;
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

fn spawn_without_console(mut command: Command) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    command.spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn launch_shortcut(path: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !p.exists() { return Err("这个快捷入口指向的文件已不存在".into()); }
    if p.is_dir() {
        let mut command = Command::new("explorer.exe");
        command.arg(p);
        spawn_without_console(command)?;
        return Ok(());
    }
    let ext = p.extension().and_then(|v| v.to_str()).unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "exe" => { spawn_without_console(Command::new(p))?; }
        "lnk" | "url" => {
            let mut command = Command::new("explorer.exe");
            command.arg(p);
            spawn_without_console(command)?;
        }
        _ => {
            let mut command = Command::new("explorer.exe");
            command.arg(p);
            spawn_without_console(command)?;
        }
    }
    Ok(())
}

#[tauri::command]
fn open_parent_folder(path: String) -> Result<(), String> {
    let p = Path::new(&path);
    if !p.exists() { return Err("路径不存在".into()); }
    if p.is_dir() {
        let mut command = Command::new("explorer.exe");
        command.arg(p);
        spawn_without_console(command)?;
    } else {
        let mut command = Command::new("explorer.exe");
        command.arg("/select,").arg(p);
        spawn_without_console(command)?;
    }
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
    let mut command = Command::new("cmd.exe");
    command.args(["/C", "start", "", parsed.as_str()]);
    spawn_without_console(command)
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

#[tauri::command]
fn restart_app(app: tauri::AppHandle) { app.restart(); }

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
                 CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, folder_path TEXT);
                 CREATE TABLE IF NOT EXISTS sticky_notes (id TEXT PRIMARY KEY, content TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT 'violet', source_note_id TEXT, x INTEGER NOT NULL DEFAULT 120, y INTEGER NOT NULL DEFAULT 120, width INTEGER NOT NULL DEFAULT 300, height INTEGER NOT NULL DEFAULT 260, always_on_top INTEGER NOT NULL DEFAULT 1, is_open INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
                 CREATE TABLE IF NOT EXISTS shortcuts (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE, added_at TEXT NOT NULL);
                 CREATE TABLE IF NOT EXISTS websites (id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, added_at TEXT NOT NULL);
                 CREATE TABLE IF NOT EXISTS canvas_widgets (id TEXT PRIMARY KEY, x INTEGER NOT NULL DEFAULT 160, y INTEGER NOT NULL DEFAULT 120, width INTEGER NOT NULL DEFAULT 360, height INTEGER NOT NULL DEFAULT 300, is_open INTEGER NOT NULL DEFAULT 0);"
            )?;
            // Migrate databases created by LifeDock 0.3/0.4 without losing existing notes.
            let has_is_open: bool = conn.query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('sticky_notes') WHERE name='is_open')",
                [], |row| row.get(0)
            )?;
            if !has_is_open {
                conn.execute("ALTER TABLE sticky_notes ADD COLUMN is_open INTEGER NOT NULL DEFAULT 1", [])?;
            }
            let has_project_folder: bool = conn.query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_table_info('projects') WHERE name='folder_path')",
                [], |row| row.get(0)
            )?;
            if !has_project_folder {
                conn.execute("ALTER TABLE projects ADD COLUMN folder_path TEXT", [])?;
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
            list_notes, save_note, list_projects, save_project, delete_project, attach_project_folder, list_project_files, read_project_file, write_project_file, show_widget,
            list_sticky_notes, get_sticky_note, save_sticky_note, update_sticky_window, close_sticky_window, delete_sticky_note, open_sticky_window,
            list_canvas_widgets, open_canvas_widget, close_canvas_widget, update_canvas_widget_window, list_shortcuts, add_shortcut, delete_shortcut, launch_shortcut, open_parent_folder,
            list_websites, save_website, delete_website, open_website, restart_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running LifeDock");
}
