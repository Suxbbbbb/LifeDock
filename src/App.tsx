import { useEffect, useState, useRef, useMemo, type ReactNode, type PointerEvent as ReactPointerEvent } from "react";
import {
  AppWindow, LayoutDashboard, FolderKanban, Lightbulb, Wrench, Settings,
  Search, Plus, Sparkles, Clock3, StickyNote, Monitor, X, Folder, Grip, Eye, EyeOff, Image, SlidersHorizontal,
  ChevronRight, ExternalLink, Minus, Maximize2, Minimize2,
  Trash2, Pencil, Save, Command, Pin, PinOff, Palette, FolderOpen, ExternalLink as ExternalIcon, FileText, FileImage, FileAudio, FileVideo, File, Globe, MessageCircle, Sun, Moon, Droplets, FileCode2, FolderTree, RefreshCw, Code2
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getAllWebviewWindows } from "@tauri-apps/api/webviewWindow";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { defaultCanvas, normalizeCanvasLayout, serializeCanvasLayout, getNextCanvasZ, type CanvasCard } from "./features/canvas/canvasModel";
import { getCanvasCardTitle } from "./features/canvas/canvasRegistry";
import { compressCanvasImage } from "./features/canvas/imageImport";

type Note = { id: string; content: string; updated_at: string };
type Project = { id: string; name: string; description: string; updated_at: string; folder_path?: string | null; project_type?: string };
type ProjectFile = { path: string; name: string; is_dir: boolean; size: number; extension: string };
type CanvasWidgetData = { id: string; x: number; y: number; width: number; height: number; is_open: boolean };
type StickyNoteData = { id: string; content: string; color: string; source_note_id?: string | null; x: number; y: number; width: number; height: number; always_on_top: boolean; is_open: boolean; updated_at: string };
type ShortcutItem = { id: string; name: string; path: string; added_at: string };
type WebsiteItem = { id: string; name: string; url: string; added_at: string };
type Section = "home" | "projects" | "ideas" | "toolbox" | "websites" | "settings";

const isTauri = "__TAURI_INTERNALS__" in window;
const currentLabel = isTauri ? getCurrentWindow().label : "browser-preview";

export default function App() {
  const [section, setSection] = useState<Section>("home");
  const [notes, setNotes] = useState<Note[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("本地工作空间已就绪");
  const [search, setSearch] = useState("");
  const [maximized, setMaximized] = useState(false);
  const [stickyNotes, setStickyNotes] = useState<StickyNoteData[]>([]);
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>([]);
  const [theme, setTheme] = useState(() => localStorage.getItem("lifedock-accent") || "#9b8cff");
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem("lifedock-mode") || "dark");
  const [wallpaper, setWallpaper] = useState(() => localStorage.getItem("lifedock-wallpaper") || "");
  const [surfaceOpacity, setSurfaceOpacity] = useState(() => Number(localStorage.getItem("lifedock-opacity") || "92"));
  const [cornerRadius, setCornerRadius] = useState(() => Number(localStorage.getItem("lifedock-radius") || "20"));
  const [shadowStrength, setShadowStrength] = useState(() => Number(localStorage.getItem("lifedock-shadow") || "55"));
  const [websites, setWebsites] = useState<WebsiteItem[]>([]);
  const [detachedWidgets, setDetachedWidgets] = useState<string[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const sectionRef = useRef(section);
  const selectedProjectRef = useRef(selectedProjectId);
  useEffect(() => { sectionRef.current = section; }, [section]);
  useEffect(() => { selectedProjectRef.current = selectedProjectId; }, [selectedProjectId]);
  useEffect(() => { if (section !== "projects") setSelectedProjectId(null); }, [section]);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [updateMessage, setUpdateMessage] = useState("尚未检查更新");
  const [updateBusy, setUpdateBusy] = useState(false);
  const label = currentLabel;

  useEffect(() => {
    document.documentElement.style.setProperty("--accent", theme);
    localStorage.setItem("lifedock-accent", theme);
  }, [theme]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const resolved = themeMode === "system" ? (media.matches ? "light" : "dark") : themeMode;
      document.documentElement.dataset.themeMode = resolved;
    };
    apply();
    localStorage.setItem("lifedock-mode", themeMode);
    if (themeMode !== "system") return;
    media.addEventListener?.("change", apply);
    return () => media.removeEventListener?.("change", apply);
  }, [themeMode]);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--surface-opacity", String(surfaceOpacity / 100));
    root.style.setProperty("--surface-radius", `${cornerRadius}px`);
    root.style.setProperty("--shadow-strength", String(shadowStrength / 100));
    root.style.setProperty("--wallpaper-image", wallpaper ? `url("${wallpaper.replace(/["\\\\]/g, "")}")` : "none");
    try { localStorage.setItem("lifedock-wallpaper", wallpaper); } catch { window.alert("本地存储空间不足，壁纸仅在当前运行期间生效。请移除部分桌面图片后重试。"); }
    localStorage.setItem("lifedock-opacity", String(surfaceOpacity));
    localStorage.setItem("lifedock-radius", String(cornerRadius));
    localStorage.setItem("lifedock-shadow", String(shadowStrength));
  }, [wallpaper, surfaceOpacity, cornerRadius, shadowStrength]);

  useEffect(() => {
    const syncSettings = (event: StorageEvent) => {
      if (event.key === "lifedock-accent" && event.newValue) setTheme(event.newValue);
      if (event.key === "lifedock-mode" && event.newValue) setThemeMode(event.newValue);
      if (event.key === "lifedock-wallpaper") setWallpaper(event.newValue || "");
      if (event.key === "lifedock-opacity" && event.newValue) setSurfaceOpacity(Number(event.newValue));
      if (event.key === "lifedock-radius" && event.newValue) setCornerRadius(Number(event.newValue));
      if (event.key === "lifedock-shadow" && event.newValue) setShadowStrength(Number(event.newValue));
    };
    window.addEventListener("storage", syncSettings);
    return () => window.removeEventListener("storage", syncSettings);
  }, []);

  useEffect(() => {
    if (label !== "main" || !isTauri) return;
    const refreshNotes = () => invoke<Note[]>("list_notes").then(setNotes).catch(() => setStatus("数据库连接失败"));
    const refreshProjects = () => invoke<Project[]>("list_projects").then(setProjects).catch(() => setStatus("项目数据读取失败"));
    const refreshSticky = () => invoke<StickyNoteData[]>("list_sticky_notes").then(setStickyNotes).catch(() => {});
    const refreshShortcuts = () => invoke<ShortcutItem[]>("list_shortcuts").then(setShortcuts).catch(() => {});
    const refreshWebsites = () => invoke<WebsiteItem[]>("list_websites").then(setWebsites).catch(() => {});
    const refreshCanvasWidgets = () => invoke<CanvasWidgetData[]>("list_canvas_widgets").then(items => setDetachedWidgets(items.filter(item => item.is_open).map(item => item.id))).catch(() => {});
    refreshNotes(); refreshProjects(); refreshShortcuts(); refreshWebsites();
    invoke<CanvasWidgetData[]>("list_canvas_widgets").then(items => {
      setDetachedWidgets(items.filter(item => item.is_open).map(item => item.id));
      items.filter(item => item.is_open).forEach(item => { void invoke("open_canvas_widget", { id: item.id }).catch(() => {}); });
    }).catch(() => {});
    void checkForUpdates();
    invoke<StickyNoteData[]>("list_sticky_notes").then(items => {
      setStickyNotes(items);
      items.filter(item => item.is_open).forEach(item => { void invoke("open_sticky_window", { id: item.id }).catch(() => {}); });
    }).catch(() => {});
    let unlistenNotes: (() => void) | undefined;
    let unlistenProjects: (() => void) | undefined;
    let unlistenResize: (() => void) | undefined;
    let unlistenSticky: (() => void) | undefined;
    let unlistenShortcuts: (() => void) | undefined;
    let unlistenWebsites: (() => void) | undefined;
    let unlistenCanvasWidgets: (() => void) | undefined;
    let unlistenDrop: (() => void) | undefined;
    let disposed = false;
    const register = (pending: Promise<() => void>, assign: (fn: () => void) => void) => {
      void pending.then(fn => { if (disposed) fn(); else assign(fn); }).catch(() => {});
    };
    register(listen("notes-updated", refreshNotes), fn => { unlistenNotes = fn; });
    register(listen("projects-updated", refreshProjects), fn => { unlistenProjects = fn; });
    register(listen("sticky-notes-updated", refreshSticky), fn => { unlistenSticky = fn; });
    register(listen("shortcuts-updated", refreshShortcuts), fn => { unlistenShortcuts = fn; });
    register(listen("websites-updated", refreshWebsites), fn => { unlistenWebsites = fn; });
    register(listen("canvas-widgets-updated", refreshCanvasWidgets), fn => { unlistenCanvasWidgets = fn; });
    register(getCurrentWebview().onDragDropEvent(event => {
      if (event.payload.type === "drop") {
        const paths = event.payload.paths || [];
        if (sectionRef.current === "projects") {
          const targetId = selectedProjectRef.current;
          if (!targetId || paths.length !== 1) { setStatus("请先选中一个项目，再将单个项目文件夹拖入 LifeDock。"); return; }
          void invoke<Project>("attach_project_folder", { id: targetId, folderPath: paths[0] })
            .then(project => { setProjects(prev => prev.map(item => item.id === project.id ? project : item)); setStatus("项目文件夹已关联"); })
            .catch(err => setStatus(`项目文件夹关联失败：${String(err)}`));
          return;
        }
        void Promise.all(paths.map(path => {
          const name = path.split(/[\\/]/).pop()?.replace(/\.(lnk|url|exe)$/i, "") || "快捷入口";
          return invoke<ShortcutItem>("add_shortcut", { path, name }).catch(err => { setStatus(`无法添加：${String(err)}`); return null; });
        })).then(items => { const added = items.filter(Boolean) as ShortcutItem[]; if (added.length) { refreshShortcuts(); setStatus(`已添加 ${added.length} 个快捷入口`); } });
      }
    }), fn => { unlistenDrop = fn; });
    const win = getCurrentWindow();
    win.isMaximized().then(value => { if (!disposed) setMaximized(value); }).catch(() => {});
    register(win.onResized(() => { if (!disposed) win.isMaximized().then(value => { if (!disposed) setMaximized(value); }).catch(() => {}); }), fn => { unlistenResize = fn; });
    return () => { disposed = true; unlistenNotes?.(); unlistenProjects?.(); unlistenResize?.(); unlistenSticky?.(); unlistenShortcuts?.(); unlistenWebsites?.(); unlistenCanvasWidgets?.(); unlistenDrop?.(); };
  }, [label]);

  if (label === "clock-widget") return <ClockWidget />;
  if (label === "note-widget") return <NoteWidget />;
  if (label.startsWith("sticky-")) return <StickyNoteWindow id={label.slice(7)} />;
  if (label.startsWith("canvas-")) return <DetachedCanvasWidget id={label.slice(7)} />;

  async function showWidget(name: string) {
    if (!isTauri) { setStatus("桌面组件需要在 LifeDock.exe 中运行"); return; }
    try {
      const windows = await getAllWebviewWindows();
      const target = windows.find(w => w.label === name);
      if (target) { await target.show(); await target.setFocus(); }
    } catch (e) { setStatus(String(e)); }
  }

  async function detachCanvasWidget(id: string) {
    if (!isTauri) { setStatus("独立桌面组件需要在 LifeDock.exe 中运行"); return; }
    try {
      await invoke("open_canvas_widget", { id });
      setDetachedWidgets(prev => prev.includes(id) ? prev : [...prev, id]);
      setStatus("组件已拆分为独立窗口");
    } catch (e) { setStatus(`拆分组件失败：${String(e)}`); }
  }

  async function reattachCanvasWidget(id: string) {
    try {
      await invoke("close_canvas_widget", { id });
      setDetachedWidgets(prev => prev.filter(value => value !== id));
      setStatus("组件已放回主桌面");
    } catch (e) { setStatus(`恢复组件失败：${String(e)}`); }
  }

  async function saveIdea() {
    const content = draft.trim();
    if (!content) return;
    if (!isTauri) { setStatus("请在桌面版中保存到本地数据库"); return; }
    try {
      const note = await invoke<Note>("save_note", { content });
      setNotes(prev => [note, ...prev]);
      setDraft("");
      setStatus("灵感已保存到本地");
    } catch (e) { setStatus(`保存失败：${String(e)}`); }
  }

  async function saveProject(name: string, description: string, id?: string) {
    if (!isTauri) { setStatus("请在桌面版中创建本地项目"); return; }
    try {
      const project = await invoke<Project>("save_project", { id: id ?? null, name, description });
      setProjects(prev => [project, ...prev.filter(p => p.id !== project.id)].sort((a,b) => b.updated_at.localeCompare(a.updated_at)));
      setStatus(id ? "项目已更新" : "项目已创建");
    } catch (e) { setStatus(`项目保存失败：${String(e)}`); }
  }

  async function deleteProject(id: string) {
    if (!isTauri) return;
    try {
      await invoke("delete_project", { id });
      setProjects(prev => prev.filter(p => p.id !== id));
      setSelectedProjectId(prev => prev === id ? null : prev);
      setStatus("项目已删除");
    } catch (e) { setStatus(`删除失败：${String(e)}`); }
  }

  async function attachProjectFolder(id: string, path: string) {
    if (!isTauri) throw new Error("关联本地文件夹需要在 LifeDock 桌面版中操作");
    const updated = await invoke<Project>("attach_project_folder", { id, folderPath: path });
    setProjects(prev => prev.map(p => p.id === id ? updated : p));
    setStatus("项目文件夹已关联");
  }

  async function createSticky(content: string, color = "violet", sourceNoteId: string | null = null) {
    if (!isTauri) { setStatus("桌面便签需要在 LifeDock.exe 中运行"); return; }
    if (sourceNoteId) {
      const existing = stickyNotes.find(item => item.source_note_id === sourceNoteId);
      if (existing) { await openSticky(existing.id); return; }
    }
    try {
      const sticky = await invoke<StickyNoteData>("save_sticky_note", { id: null, content: content.trim() || "在这里写下一个想法……", color, sourceNoteId });
      await invoke("open_sticky_window", { id: sticky.id });
      setStickyNotes(prev => [sticky, ...prev.filter(item => item.id !== sticky.id)]);
      setStatus("已创建桌面便签");
    } catch (e) { setStatus(`创建便签失败：${String(e)}`); }
  }

  async function openSticky(id: string) {
    try { await invoke("open_sticky_window", { id }); }
    catch (e) { setStatus(`打开便签失败：${String(e)}`); }
  }

  async function removeSticky(id: string) {
    const target = stickyNotes.find(item => item.id === id);
    if (!window.confirm(`确定永久删除这张便签吗？${target?.content ? `\n\n${target.content.slice(0, 80)}` : ""}\n\n此操作无法撤销。`)) return;
    try { await invoke("delete_sticky_note", { id }); setStickyNotes(prev => prev.filter(item => item.id !== id)); setStatus("便签已删除"); }
    catch (e) { setStatus(`删除便签失败：${String(e)}`); }
  }

  async function closeSticky(id: string) {
    try { await invoke("close_sticky_window", { id }); setStickyNotes(prev => prev.map(item => item.id === id ? { ...item, is_open: false } : item)); setStatus("便签已关闭，内容仍然保留"); }
    catch (e) { setStatus(`关闭便签失败：${String(e)}`); }
  }

  async function launchShortcut(item: ShortcutItem) {
    try { await invoke("launch_shortcut", { path: item.path }); setStatus(`正在打开：${item.name}`); }
    catch (e) { setStatus(`打开失败：${String(e)}`); }
  }

  async function removeShortcut(id: string) {
    try { await invoke("delete_shortcut", { id }); setShortcuts(prev => prev.filter(item => item.id !== id)); }
    catch (e) { setStatus(`移除失败：${String(e)}`); }
  }

  async function openFolder(path: string) {
    try { await invoke("open_parent_folder", { path }); }
    catch (e) { setStatus(`打开文件夹失败：${String(e)}`); }
  }

  async function saveWebsite(name: string, url: string) {
    try { const item = await invoke<WebsiteItem>("save_website", { name, url }); setWebsites(prev => [item, ...prev]); setStatus("网站已收藏"); }
    catch (e) { setStatus(`收藏失败：${String(e)}`); }
  }
  async function openWebsite(item: WebsiteItem) {
    try { const message = await invoke<string>("open_website", { id: item.id }); setStatus(`${item.name}：${message}`); }
    catch (e) { setStatus(`网站打开失败：${String(e)}`); }
  }
  async function removeWebsite(id: string) {
    try { await invoke("delete_website", { id }); setWebsites(prev => prev.filter(item => item.id !== id)); }
    catch (e) { setStatus(`移除网站失败：${String(e)}`); }
  }

  async function checkForUpdates() {
    if (!isTauri) { setUpdateMessage("请在 LifeDock 桌面版中检查更新"); return; }
    setUpdateBusy(true);
    setUpdateMessage("正在连接 GitHub 检查更新……");
    try {
      const update = await check();
      setAvailableUpdate(update);
      setUpdateMessage(update ? `发现新版本 ${update.version}（当前版本 ${update.currentVersion}）` : "当前已经是最新版本");
      if (update) setStatus(`发现 LifeDock 新版本 ${update.version}，可在设置中更新`);
      if (!update) setAvailableUpdate(null);
    } catch (e) {
      setUpdateMessage(`检查失败：${String(e)}`);
    } finally { setUpdateBusy(false); }
  }

  async function installAvailableUpdate() {
    if (!availableUpdate) return;
    setUpdateBusy(true);
    setUpdateMessage(`正在下载 LifeDock ${availableUpdate.version}……`);
    try {
      await availableUpdate.downloadAndInstall(event => {
        if (event.event === "Started") setUpdateMessage("已连接更新服务器，开始下载……");
        else if (event.event === "Progress") setUpdateMessage("正在下载更新文件……");
        else if (event.event === "Finished") setUpdateMessage("下载完成，正在重启 LifeDock……");
      });
      await invoke("restart_app");
    } catch (e) {
      setUpdateMessage(`更新安装失败：${String(e)}`);
      setUpdateBusy(false);
    }
  }

  async function toggleMaximize() {
    if (!isTauri) return;
    const win = getCurrentWindow();
    try {
      if (await win.isMaximized()) await win.unmaximize();
      else await win.maximize();
      setMaximized(await win.isMaximized());
    } catch (e) { setStatus(`窗口操作失败：${String(e)}`); }
  }

  function startWindowDrag() {
    if (isTauri) void getCurrentWindow().startDragging();
  }

  const nav = [
    { id: "home", label: "个人空间", icon: LayoutDashboard },
    { id: "projects", label: "项目空间", icon: FolderKanban },
    { id: "ideas", label: "灵感收藏", icon: Lightbulb },
    { id: "toolbox", label: "文件与快捷入口", icon: Wrench },
    { id: "websites", label: "网站收藏", icon: Globe },
    { id: "settings", label: "设置", icon: Settings }
  ] as const;

  const filteredNotes = notes.filter(n => !search || n.content.toLowerCase().includes(search.toLowerCase()));
  const filteredProjects = projects.filter(p => !search || `${p.name} ${p.description}`.toLowerCase().includes(search.toLowerCase()));

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Sparkles size={19}/></div><div><b>LifeDock</b><small>PERSONAL SPACE</small></div></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map(item => <button key={item.id} className={`nav-item ${section === item.id ? "active" : ""}`} onClick={() => setSection(item.id)}><item.icon size={17}/><span>{item.label}</span>{section === item.id && <ChevronRight size={15} className="nav-chevron"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="avatar">L</div><div className="profile"><b>本地用户</b><small>数据仅保存在此设备</small></div><button className="icon-btn" onClick={() => setSection("settings")}><Settings size={16}/></button></div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <div className="titlebar-drag" onMouseDown={startWindowDrag} onDoubleClick={toggleMaximize} data-tauri-drag-region>
          <div className="breadcrumb">LifeDock <span>/</span> {nav.find(n => n.id === section)?.label}</div>
        </div>
        <div className="top-actions">
          <div className="search-box"><Search size={15}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="搜索项目与灵感..." /><kbd><Command size={10}/> K</kbd></div>
          <button className="window-btn" title="最小化" onClick={() => isTauri && getCurrentWindow().minimize()}><Minus size={15}/></button>
          <button className="window-btn" title={maximized ? "还原窗口" : "最大化窗口"} onClick={toggleMaximize}>{maximized ? <Minimize2 size={14}/> : <Maximize2 size={14}/>}</button>
          <button className="window-btn close-btn" title="隐藏窗口" onClick={() => isTauri && getCurrentWindow().hide()}><X size={15}/></button>
        </div>
      </header>

      <div className="content">
        {section === "home" && <HomeCanvas notes={filteredNotes} projects={filteredProjects} shortcuts={shortcuts} onLaunch={launchShortcut} onSection={setSection} onShowWidget={showWidget} onCreateSticky={() => void createSticky("在这里写下一个想法……")} draft={draft} setDraft={setDraft} onSaveIdea={saveIdea} detachedIds={detachedWidgets} onDetachWidget={detachCanvasWidget} onReattachWidget={reattachCanvasWidget}/>}
        {section === "projects" && <ProjectsPage projects={filteredProjects} onSave={saveProject} onDelete={deleteProject} onAttachFolder={attachProjectFolder} onSelectProject={setSelectedProjectId} />}
        {section === "ideas" && <div className="simple-page"><div className="page-title-row"><div><div className="eyebrow">CAPTURE YOUR THOUGHTS</div><h1>灵感收藏<span className="accent">.</span></h1><p className="page-desc">先把想法留下来，也可以把它们贴到桌面上。</p></div><button className="primary-btn" onClick={() => void createSticky("在这里写下一个想法……")}><Plus size={15}/> 新建桌面便签</button></div><div className="composer"><textarea value={draft} onChange={e => setDraft(e.target.value)} placeholder="此刻有什么想法？写下来……"/><div className="composer-bottom"><span>{status}</span><button className="primary-btn" onClick={saveIdea}><Plus size={15}/> 保存灵感</button></div></div><div className="section-heading"><div><h3>灵感记录</h3><p>每条灵感都可以单独贴到桌面</p></div></div><div className="notes-grid">{filteredNotes.map(n => <article className="note-card idea-card" key={n.id}><div className="note-dot"></div><p>{n.content}</p><small>{new Date(n.updated_at).toLocaleString("zh-CN")}</small><button className="launch-btn pin-idea" onClick={() => void createSticky(n.content, "violet", n.id)}><Pin size={13}/> 贴到桌面</button></article>)}{filteredNotes.length === 0 && <div className="empty-card"><Lightbulb size={20}/><span>{search ? "没有找到匹配的灵感。" : "还没有灵感记录。"}</span></div>}</div><div className="section-heading sticky-list-heading"><div><h3>桌面便签</h3><p>可同时打开多张，独立拖动、置顶和调整大小</p></div><span className="subtle-pill">{stickyNotes.length} 张便签</span></div><div className="sticky-list">{stickyNotes.map(item => <div className="sticky-list-item" key={item.id}><span className={`sticky-color-dot ${item.color}`}/><div className="sticky-list-text"><b>{item.content.slice(0,42) || "空白便签"}</b><small>{item.always_on_top ? "置顶" : "普通窗口"} · {new Date(item.updated_at).toLocaleString("zh-CN")}</small></div>{item.is_open ? <button className="launch-btn" onClick={() => void closeSticky(item.id)}>关闭 <X size={13}/></button> : <button className="launch-btn" onClick={() => void openSticky(item.id)}>打开 <ExternalLink size={13}/></button>}<button className="icon-btn danger-btn" title="永久删除便签" onClick={() => void removeSticky(item.id)}><Trash2 size={14}/></button></div>)}{stickyNotes.length === 0 && <div className="empty-card"><StickyNote size={20}/><span>还没有桌面便签。你可以把任意一条灵感贴到桌面。</span></div>}</div></div>}
        {section === "toolbox" && <ToolboxPage shortcuts={shortcuts} onLaunch={launchShortcut} onRemove={removeShortcut} onOpenFolder={openFolder} onCreateSticky={() => void createSticky("在这里写下一个想法……")}/>}
        {section === "websites" && <WebsitesPage websites={websites} onSave={saveWebsite} onOpen={openWebsite} onRemove={removeWebsite}/>}
        {section === "settings" && <ThemeSettings theme={theme} onChange={setTheme} mode={themeMode} onModeChange={setThemeMode} wallpaper={wallpaper} onWallpaperChange={setWallpaper} opacity={surfaceOpacity} onOpacityChange={setSurfaceOpacity} radius={cornerRadius} onRadiusChange={setCornerRadius} shadow={shadowStrength} onShadowChange={setShadowStrength} updateMessage={updateMessage} updateBusy={updateBusy} hasUpdate={!!availableUpdate} onCheckUpdates={checkForUpdates} onInstallUpdate={installAvailableUpdate}/>}
      </div>
      <footer className="statusbar"><span><i className="status-dot"></i>{status}</span><span>LifeDock · v0.5.3</span></footer>
    </main>
  </div>;
}


function HomeCanvas({ notes, projects, shortcuts, onLaunch, onSection, onShowWidget, onCreateSticky, draft, setDraft, onSaveIdea, detachedIds, onDetachWidget, onReattachWidget }: {
  notes: Note[]; projects: Project[]; shortcuts: ShortcutItem[]; onLaunch: (item: ShortcutItem) => void; detachedIds: string[]; onDetachWidget: (id: string) => Promise<void>; onReattachWidget: (id: string) => Promise<void>;
  onSection: (section: Section) => void; onShowWidget: (name: string) => Promise<void>; onCreateSticky: () => void; draft: string; setDraft: (v: string) => void; onSaveIdea: () => Promise<void>;
}) {
  const [cards, setCards] = useState<CanvasCard[]>(() => {
    try {
      const saved = localStorage.getItem("lifedock-canvas-v1");
      if (!saved) return defaultCanvas;
      return normalizeCanvasLayout(JSON.parse(saved));
    } catch { return defaultCanvas; }
  });
  const [manage, setManage] = useState(false);
  const [canvasTint, setCanvasTint] = useState(() => localStorage.getItem("lifedock-canvas-tint") || "#9b8cff");
  const [canvasBackground, setCanvasBackground] = useState(() => localStorage.getItem("lifedock-canvas-background") || "transparent");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [layoutName, setLayoutName] = useState("默认布局");
  const [savedLayouts, setSavedLayouts] = useState<Record<string, CanvasCard[]>>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("lifedock-layouts-v1") || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      return Object.fromEntries(Object.entries(parsed).filter(([name, value]) => name.trim() && (Array.isArray(value) || (!!value && typeof value === "object" && Array.isArray((value as { cards?: unknown }).cards)))).map(([name, value]) => [name, normalizeCanvasLayout(value)]));
    } catch { return {}; }
  });
  const dragState = useRef<{ id: string; pointerId: number; px: number; py: number; x: number; y: number } | null>(null);
  const resizeState = useRef<{ id: string; pointerId: number; px: number; py: number; w: number; h: number } | null>(null);
  const dragFrame = useRef<number | null>(null);
  const pendingDrag = useRef<{ id: string; x: number; y: number } | null>(null);
  const detachTimer = useRef<number | null>(null);
  const storageWarningShown = useRef(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const persistCanvasValue = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      storageWarningShown.current = false;
      return true;
    } catch {
      if (!storageWarningShown.current) {
        storageWarningShown.current = true;
        window.alert("本地空间不足，桌面数据未能保存。请移除部分图片或不再使用的布局后重试。");
      }
      return false;
    }
  };
  useEffect(() => () => {
    if (detachTimer.current !== null) window.clearTimeout(detachTimer.current);
    if (dragFrame.current !== null) window.cancelAnimationFrame(dragFrame.current);
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => { persistCanvasValue("lifedock-canvas-v1", serializeCanvasLayout(cards)); }, 300);
    return () => window.clearTimeout(timer);
  }, [cards]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const serialized = Object.fromEntries(Object.entries(savedLayouts).map(([name, layout]) => [name, serializeCanvasLayout(layout)]));
      persistCanvasValue("lifedock-layouts-v1", serialized);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [savedLayouts]);
  async function addImageCard(file: File) {
    try {
      const imageSrc = await compressCanvasImage(file);
      setCards(prev => {
        if (prev.filter(card => card.kind === "image").length >= 12) { window.alert("桌面最多添加 12 张图片，请先移除部分图片。"); return prev; }
        const { cards: normalized, nextZ } = getNextCanvasZ(prev);
        const id = `image-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const next = [...normalized, { id, kind: "image" as const, imageSrc, title: file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "桌面图片", x: 80 + normalized.length * 22, y: 80 + normalized.length * 22, w: 320, h: 260, visible: true, z: nextZ }];
        if (JSON.stringify(next).length > 3_000_000) { window.alert("桌面图片总容量已接近本地存储上限，请先移除部分图片。"); return prev; }
        return next;
      });
    } catch (error) { window.alert(error instanceof Error ? error.message : "添加图片失败。"); }
  }
  function removeImageCard(id: string) {
    if (!window.confirm("从桌面移除这张图片？原始图片文件不会被删除。")) return;
    setCards(prev => prev.filter(card => card.id !== id));
  }
  function saveLayout() {
    const name = window.prompt("给这套桌面布局起个名字：", `布局 ${Object.keys(savedLayouts).length}`);
    const cleanName = name?.trim().slice(0, 32);
    if (!cleanName || cleanName === "默认布局") return;
    const nextLayouts = { ...savedLayouts, [cleanName]: normalizeCanvasLayout(cards) };
    if (Object.keys(nextLayouts).length > 10) {
      window.alert("最多保存 10 套自定义布局，请先删除不再使用的布局。");
      return;
    }
    const serialized = JSON.stringify(Object.fromEntries(Object.entries(nextLayouts).map(([key, value]) => [key, serializeCanvasLayout(value)])));
    if (serialized.length > 4_000_000) {
      window.alert("自定义布局占用空间过大。请减少重复保存的图片，或先删除旧布局。");
      return;
    }
    setSavedLayouts(nextLayouts);
    setLayoutName(cleanName);
  }
  function loadLayout(name: string) {
    setLayoutName(name);
    if (name === "默认布局") setCards(defaultCanvas);
    else if (savedLayouts[name]) setCards(normalizeCanvasLayout(savedLayouts[name]));
  }
  function deleteLayout() {
    if (layoutName === "默认布局" || !savedLayouts[layoutName]) return;
    if (!window.confirm(`删除布局「${layoutName}」？不会影响当前桌面。`)) return;
    setSavedLayouts(prev => { const next = { ...prev }; delete next[layoutName]; return next; });
    setLayoutName("默认布局");
  }
  function startDrag(id: string, e: ReactPointerEvent<HTMLDivElement>) {
    const item = cards.find(c => c.id === id); if (!item) return;
    const target = e.target as HTMLElement;
    if (target.closest("button")) return;
    if (item.kind !== "image" && !target.closest(".canvas-card-grip")) return;
    setCards(prev => {
      const { cards: normalized, nextZ } = getNextCanvasZ(prev);
      return normalized.map(card => card.id === id ? { ...card, z: nextZ } : card);
    });
    if (detachTimer.current !== null) window.clearTimeout(detachTimer.current);
    detachTimer.current = null;
    pendingDrag.current = null;
    dragState.current = { id, pointerId: e.pointerId, px: e.clientX, py: e.clientY, x: item.x, y: item.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function startImageResize(id: string, e: ReactPointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    const item = cards.find(c => c.id === id); if (!item) return;
    resizeState.current = { id, pointerId: e.pointerId, px: e.clientX, py: e.clientY, w: item.w, h: item.h };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveDrag(e: ReactPointerEvent<HTMLDivElement>) {
    const resizing = resizeState.current;
    if (resizing && resizing.pointerId === e.pointerId) {
      const w = Math.max(60, Math.min(1400, resizing.w + e.clientX - resizing.px));
      const h = Math.max(60, Math.min(1200, resizing.h + e.clientY - resizing.py));
      setCards(prev => prev.map(c => c.id === resizing.id ? { ...c, w, h } : c));
      return;
    }
    const d = dragState.current; if (!d || d.pointerId !== e.pointerId) return;
    const outside = e.clientX < 0 || e.clientY < 0 || e.clientX > window.innerWidth || e.clientY > window.innerHeight;
    if (outside && detachTimer.current === null) {
      detachTimer.current = window.setTimeout(() => {
        if (dragState.current?.id === d.id) {
          dragState.current = null;
          void onDetachWidget(d.id);
        }
        detachTimer.current = null;
      }, 750);
    } else if (!outside && detachTimer.current !== null) {
      window.clearTimeout(detachTimer.current); detachTimer.current = null;
    }
    pendingDrag.current = { id: d.id, x: Math.max(0, d.x + e.clientX - d.px), y: Math.max(0, d.y + e.clientY - d.py) };
    if (dragFrame.current === null) {
      dragFrame.current = window.requestAnimationFrame(() => {
        const pending = pendingDrag.current;
        dragFrame.current = null;
        pendingDrag.current = null;
        if (pending) setCards(prev => prev.map(c => c.id === pending.id ? { ...c, x: pending.x, y: pending.y } : c));
      });
    }
  }
  function stopDrag(e: ReactPointerEvent<HTMLDivElement>) {
    if (resizeState.current) {
      if (resizeState.current.pointerId !== e.pointerId) return;
      resizeState.current = null;
      return;
    }
    if (dragState.current && dragState.current.pointerId !== e.pointerId) return;
    if (detachTimer.current !== null) window.clearTimeout(detachTimer.current);
    detachTimer.current = null;
    const d = dragState.current;
    const id = d?.id;
    const rect = e.currentTarget.getBoundingClientRect();
    if (dragFrame.current !== null) { window.cancelAnimationFrame(dragFrame.current); dragFrame.current = null; }
    const pending = pendingDrag.current;
    pendingDrag.current = null;
    if (id) setCards(prev => prev.map(c => c.id === id ? { ...c, ...(pending?.id === id ? { x: pending.x, y: pending.y } : {}), w: Math.max(220, Math.round(rect.width)), h: Math.max(140, Math.round(rect.height)) } : c));
    dragState.current = null;
  }
  function toggleCard(id: string) { setCards(prev => prev.map(c => c.id === id ? { ...c, visible: !c.visible } : c)); }
  const visible = (id: string) => cards.find(c => c.id === id)?.visible !== false && !detachedIds.includes(id);
  const styleFor = (id: string) => { const c = cards.find(v => v.id === id) || defaultCanvas.find(v => v.id === id)!; return { left: c.x, top: c.y, width: c.w, minHeight: c.h, ...(c.kind === "image" ? { height: c.h } : {}), zIndex: c.z || 1 }; };
  function changeCanvasTint(value: string) {
    if (!/^#[0-9a-f]{6}$/i.test(value)) return;
    setCanvasTint(value);
    try { localStorage.setItem("lifedock-canvas-tint", value); } catch { /* The live color still applies for this session. */ }
  }
  function changeCanvasBackground(value: string) {
    if (value !== "transparent" && !/^#[0-9a-f]{6}$/i.test(value)) return;
    setCanvasBackground(value);
    try { localStorage.setItem("lifedock-canvas-background", value); } catch { /* The live background still applies for this session. */ }
  }
  const cardProps = (id: string) => ({ "data-canvas-card": id, onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => startDrag(id, e), onPointerMove: moveDrag, onPointerUp: stopDrag, onPointerCancel: stopDrag, style: styleFor(id) });
  return <div className="home-canvas-page">
    <div className="canvas-toolbar"><div><div className="eyebrow">YOUR PERSONAL DIGITAL SPACE</div><h1>我的空间<span className="accent">.</span></h1><p>自由摆放你的工具、项目与灵感。拖动标题栏可重新布局；将卡片拖出窗口并停留片刻，可拆成独立桌面组件。</p></div><div className="canvas-tools"><label className="canvas-tint-control" title="桌面底色"><Palette size={14}/><input type="color" value={canvasBackground === "transparent" ? "#24283a" : canvasBackground} onChange={e => changeCanvasBackground(e.target.value)}/></label><button className={`secondary-btn ${canvasBackground === "transparent" ? "selected" : ""}`} title="不显示桌面底色" onClick={() => changeCanvasBackground("transparent")}>无底色</button><button className="secondary-btn" onClick={() => imageInputRef.current?.click()}><Image size={14}/> 添加图片</button><input ref={imageInputRef} type="file" accept="image/*" hidden onChange={e => { const file = e.target.files?.[0]; if (file) addImageCard(file); e.currentTarget.value = ""; }}/><select className="layout-select" value={layoutName} onChange={e => loadLayout(e.target.value)}><option value="默认布局">默认布局</option>{Object.keys(savedLayouts).filter(n => n !== "默认布局").map(n => <option key={n} value={n}>{n}</option>)}</select><button className="secondary-btn" onClick={saveLayout}>保存布局</button>{layoutName !== "默认布局" && <button className="secondary-btn" onClick={deleteLayout}><Trash2 size={13}/> 删除布局</button>}<button className={`secondary-btn ${manage ? "selected" : ""}`} onClick={() => setManage(v => !v)}><SlidersHorizontal size={14}/> 管理组件</button><button className="secondary-btn" onClick={() => loadLayout("默认布局")}>恢复默认</button></div></div>
    {manage && <div className="canvas-manager"><b>桌面组件</b>{cards.map(c => <button key={c.id} onClick={() => toggleCard(c.id)}>{c.visible ? <Eye size={14}/> : <EyeOff size={14}/>} {c.kind === "image" ? (c.title || "桌面图片") : getCanvasCardTitle(c.id)}</button>)}{detachedIds.map(id => <button key={`return-${id}`} onClick={() => void onReattachWidget(id)}><ExternalLink size={13}/> 恢复{getCanvasCardTitle(id)}</button>)}</div>}
    <div className={`home-canvas ${canvasBackground === "transparent" ? "canvas-no-background" : "canvas-has-background"}`} ref={canvasRef} style={{ "--canvas-tint": canvasTint, "--canvas-background": canvasBackground === "transparent" ? "transparent" : canvasBackground } as React.CSSProperties}>
      {cards.filter(card => card.kind === "image" && card.visible).map(card => <div key={card.id} className="canvas-card canvas-image-card" {...cardProps(card.id)} title="拖动图片可调整位置"><img src={card.imageSrc} alt={card.title || "桌面图片"} draggable={false}/><div className="canvas-image-actions"><span>{card.title || "桌面图片"}</span><button className="canvas-image-remove" title="移除图片" onClick={() => removeImageCard(card.id)}><X size={13}/></button></div><div className="canvas-image-resize" role="button" aria-label="调整图片大小" title="拖动以调整图片大小" onPointerDown={e => startImageResize(card.id, e)} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag}/></div>)}
      {visible("welcome") && <div className="canvas-card canvas-welcome" {...cardProps("welcome")}><div className="canvas-card-grip"><Grip size={13}/> PERSONAL SPACE</div><div className="canvas-welcome-body"><Sparkles size={25}/><h2>让灵感自由生长。</h2><p>不必规划一切。把想法、项目和工具放在触手可及的地方。</p><button className="primary-btn" onClick={() => onSection("ideas")}><Plus size={14}/> 记录一个灵感</button></div></div>}
      {visible("clock") && <div className="canvas-card canvas-clock" {...cardProps("clock")}><div className="canvas-card-grip"><Grip size={13}/> LOCAL TIME</div><CanvasClock /><div className="canvas-clock-actions"><button className="text-btn" onClick={() => onShowWidget("clock-widget")}>弹出时钟 <ExternalLink size={12}/></button><button className="text-btn" onClick={() => onShowWidget("note-widget")}>快速便签 <ExternalLink size={12}/></button></div></div>}
      {visible("projects") && <div className="canvas-card" {...cardProps("projects")}><div className="canvas-card-grip"><Grip size={13}/> PROJECTS <button onClick={() => onSection("projects")}>管理 <ChevronRight size={12}/></button></div><div className="canvas-card-title">项目空间</div>{projects.slice(0,4).map(p => <button className="canvas-mini-row" key={p.id} onClick={() => onSection("projects")}><FolderKanban size={15}/><span>{p.name}</span><ChevronRight size={13}/></button>)}{projects.length===0 && <p className="canvas-empty">还没有项目，创建一个空间开始探索。</p>}<button className="canvas-add-link" onClick={() => onSection("projects")}><Plus size={13}/> 新建项目</button></div>}
      {visible("idea") && <div className="canvas-card" {...cardProps("idea")}><div className="canvas-card-grip"><Grip size={13}/> QUICK CAPTURE</div><div className="canvas-card-title">捕捉一个想法</div><textarea className="canvas-idea-input" value={draft} onChange={e => setDraft(e.target.value)} placeholder="写下此刻的灵感……"/><div className="canvas-card-actions"><button className="primary-btn" onClick={() => void onSaveIdea()}><Save size={13}/> 保存灵感</button><button className="secondary-btn" onClick={onCreateSticky}><StickyNote size={13}/> 桌面便签</button></div></div>}
      {visible("apps") && <div className="canvas-card" {...cardProps("apps")}><div className="canvas-card-grip"><Grip size={13}/> QUICK LAUNCH <button onClick={() => onSection("toolbox")}>全部 <ChevronRight size={12}/></button></div><div className="canvas-app-grid">{shortcuts.slice(0,12).map((item,i) => <button key={item.id} className="canvas-app" onClick={() => onLaunch(item)} title={item.path}><span className={`canvas-app-avatar app-avatar-${i%6}`}>{fileGlyph(item.path)}</span><small>{item.name}</small></button>)}</div>{shortcuts.length===0 && <p className="canvas-empty">把常用应用拖进「应用与文件夹」，这里会显示快捷启动图标。</p>}</div>}
      {visible("notes") && <div className="canvas-card" {...cardProps("notes")}><div className="canvas-card-grip"><Grip size={13}/> RECENT IDEAS <button onClick={() => onSection("ideas")}>全部 <ChevronRight size={12}/></button></div><div className="canvas-card-title">最近灵感</div>{notes.slice(0,4).map(n => <div className="canvas-note-row" key={n.id}><span/>{n.content}</div>)}{notes.length===0 && <p className="canvas-empty">你的灵感会在这里出现。</p>}</div>}
    </div>
  </div>;
}

const themePresets = [
  { name: "紫雾", color: "#9b8cff" }, { name: "海盐蓝", color: "#68a9ff" },
  { name: "薄荷", color: "#58c7a5" }, { name: "琥珀", color: "#e6a64e" },
  { name: "玫瑰", color: "#e879a8" }, { name: "冰川青", color: "#55c5d8" },
];

function ThemeSettings({ theme, onChange, mode, onModeChange, wallpaper, onWallpaperChange, opacity, onOpacityChange, radius, onRadiusChange, shadow, onShadowChange, updateMessage, updateBusy, hasUpdate, onCheckUpdates, onInstallUpdate }: { theme: string; onChange: (v: string) => void; mode: string; onModeChange: (v: string) => void; wallpaper: string; onWallpaperChange: (v: string) => void; opacity: number; onOpacityChange: (v: number) => void; radius: number; onRadiusChange: (v: number) => void; shadow: number; onShadowChange: (v: number) => void; updateMessage: string; updateBusy: boolean; hasUpdate: boolean; onCheckUpdates: () => void; onInstallUpdate: () => void }) {
  return <div className="simple-page"><div className="eyebrow">MAKE IT YOURS</div><h1>外观与主题<span className="accent">.</span></h1><p className="page-desc">全局主题控制主界面；桌面便签仍可单独选择自己的颜色。</p><div className="settings-panel"><div className="settings-panel-heading"><Sparkles size={17}/><b>软件更新</b><span>安全签名验证</span></div><p className="page-desc">{updateMessage}</p><div className="mode-switch"><button onClick={onCheckUpdates} disabled={updateBusy}>{updateBusy ? "请稍候……" : "检查更新"}</button>{hasUpdate && <button className="selected" onClick={onInstallUpdate} disabled={updateBusy}>下载并安装</button>}</div><p className="page-desc">更新包会先验证发布签名，再交由 Windows 安装。请只安装来自 LifeDock 官方仓库的版本。</p></div><div className="settings-panel"><div className="settings-panel-heading"><Palette size={17}/><b>界面模式</b><span>全局外观</span></div><div className="mode-switch"><button className={mode === "dark" ? "selected" : ""} onClick={() => onModeChange("dark")}><Moon size={16}/> 深色模式</button><button className={mode === "light" ? "selected" : ""} onClick={() => onModeChange("light")}><Sun size={16}/> 浅色模式</button><button className={mode === "system" ? "selected" : ""} onClick={() => onModeChange("system")}><Monitor size={16}/> 跟随系统</button></div></div><div className="settings-panel"><div className="settings-panel-heading"><Palette size={17}/><b>强调色</b><span>当前颜色</span><i className="theme-preview-dot" style={{ background: theme }}/></div><div className="theme-swatches">{themePresets.map(p => <button key={p.color} className={`theme-swatch ${theme.toLowerCase() === p.color ? "selected" : ""}`} onClick={() => onChange(p.color)} title={p.name}><i style={{ background: p.color }}/><span>{p.name}</span></button>)}</div><label className="custom-color-row"><span>自定义颜色</span><input type="color" value={theme} onChange={e => onChange(e.target.value)}/><code>{theme.toUpperCase()}</code></label></div><div className="settings-panel"><div className="settings-panel-heading"><Image size={17}/><b>桌面背景与材质</b><span>个性化</span></div><label className="wallpaper-input"><span>壁纸图片 URL</span><input value={wallpaper.startsWith("data:image/") ? "" : wallpaper} onChange={e => onWallpaperChange(e.target.value)} placeholder="粘贴图片地址，留空恢复默认背景"/></label><div className="wallpaper-upload-row"><label className="secondary-btn"><Image size={14}/> 上传本地壁纸<input type="file" accept="image/*" hidden onChange={async e => { const file = e.target.files?.[0]; if (file) { try { onWallpaperChange(await compressCanvasImage(file)); } catch (error) { window.alert(error instanceof Error ? error.message : "壁纸导入失败"); } } e.currentTarget.value = ""; }}/></label>{wallpaper.startsWith("data:image/") && <button className="secondary-btn" onClick={() => onWallpaperChange("")}>移除本地壁纸</button>}</div><div className="range-setting"><span>面板透明度 <b>{opacity}%</b></span><input type="range" min="65" max="100" value={opacity} onChange={e => onOpacityChange(Number(e.target.value))}/></div><div className="range-setting"><span>圆角大小 <b>{radius}px</b></span><input type="range" min="8" max="32" value={radius} onChange={e => onRadiusChange(Number(e.target.value))}/></div><div className="range-setting"><span>阴影强度 <b>{shadow}%</b></span><input type="range" min="0" max="100" value={shadow} onChange={e => onShadowChange(Number(e.target.value))}/></div></div><div className="settings-panel"><b>便签独立配色</b><p className="page-desc">打开任意桌面便签，点击便签顶部的调色按钮即可单独调整颜色，不影响全局主题。</p></div></div>;
}

function fileGlyph(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  if (["png","jpg","jpeg","gif","webp","svg"].includes(ext)) return <FileImage size={20}/>;
  if (["mp3","wav","flac","m4a"].includes(ext)) return <FileAudio size={20}/>;
  if (["mp4","mov","mkv","avi"].includes(ext)) return <FileVideo size={20}/>;
  if (["txt","md","pdf","doc","docx","rtf"].includes(ext)) return <FileText size={20}/>;
  if (ext === "exe" || ext === "lnk") return <AppWindow size={20}/>;
  return <File size={20}/>;
}
function ToolboxPage({ shortcuts, onLaunch, onRemove, onOpenFolder, onCreateSticky }: { shortcuts: ShortcutItem[]; onLaunch: (item: ShortcutItem) => void; onRemove: (id: string) => void; onOpenFolder: (path: string) => void; onCreateSticky: () => void }) {
  const [filter, setFilter] = useState("");
  const visible = shortcuts.filter(item => `${item.name} ${item.path}`.toLowerCase().includes(filter.toLowerCase()));
  const groups = new Map<string, ShortcutItem[]>();
  visible.forEach(item => {
    const parts = item.path.replace(/\\/g, "/").split("/");
    const group = parts.length > 1 ? parts[parts.length - 2] : "快速访问";
    groups.set(group || "快速访问", [...(groups.get(group || "快速访问") || []), item]);
  });
  const iconFor = (item: ShortcutItem) => {
    const ext = item.path.split(".").pop()?.toLowerCase() || "";
    if (["exe","lnk"].includes(ext)) return <AppWindow size={22}/>;
    if (["png","jpg","jpeg","gif","webp","svg"].includes(ext)) return <FileImage size={22}/>;
    if (["pdf","doc","docx","txt","md"].includes(ext)) return <FileText size={22}/>;
    if (["mp3","wav","flac","m4a"].includes(ext)) return <FileAudio size={22}/>;
    if (["mp4","mov","mkv","avi"].includes(ext)) return <FileVideo size={22}/>;
    return <File size={22}/>;
  };
  return <div className="simple-page launcher-page">
    <div className="eyebrow">YOUR PERSONAL LAUNCHER</div><h1>应用与文件夹<span className="accent">.</span></h1>
    <p className="page-desc">像手机桌面一样收纳常用应用。点击应用头像即可直接启动，不必打开详情页。</p>
    <div className="launcher-toolbar"><div className="search-box file-search"><Search size={15}/><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="搜索应用、文件或文件夹..."/></div><span className="subtle-pill">{shortcuts.length} 个入口</span></div>
    <div className="drop-zone launcher-drop"><div className="drop-zone-icon"><Folder size={25}/></div><b>把应用、快捷方式或文件拖到这里</b><span>LifeDock 会按所在文件夹自动分组</span></div>
    <div className="launcher-folders">{Array.from(groups.entries()).map(([group, items], index) => <section className="launcher-folder" key={group}><div className="launcher-folder-head"><div className="launcher-folder-icon"><Folder size={18}/></div><div><b>{group}</b><small>{items.length} 个项目</small></div></div><div className="launcher-app-grid">{items.map((item, i) => <div className="launcher-app" key={item.id}><button className={`app-avatar app-avatar-${(i + index) % 6}`} title={`打开 ${item.name}`} onClick={() => onLaunch(item)}>{iconFor(item)}</button><b title={item.name}>{item.name}</b><div className="launcher-app-actions"><button title="打开所在文件夹" onClick={() => onOpenFolder(item.path)}><FolderOpen size={12}/></button><button title="移除入口" onClick={() => onRemove(item.id)}><Trash2 size={12}/></button></div></div>)}</div></section>)}
      {visible.length === 0 && <div className="empty-card"><FolderOpen size={20}/><span>{filter ? "没有找到匹配的项目。" : "还没有应用或文件。把常用程序拖进上方区域，开始建立你的桌面文件夹。"}</span></div>}
    </div>
    <div className="section-heading sticky-list-heading"><div><h3>快速便签</h3><p>随时在桌面创建一张便签</p></div><button className="launch-btn" onClick={onCreateSticky}><Plus size={13}/> 新建便签</button></div>
  </div>;
}

function WebsitesPage({ websites, onSave, onOpen, onRemove }: { websites: WebsiteItem[]; onSave: (name: string, url: string) => Promise<void>; onOpen: (item: WebsiteItem) => void; onRemove: (id: string) => void }) {
  const [name, setName] = useState(""); const [url, setUrl] = useState("");
  async function add() { if (!url.trim()) return; await onSave(name.trim(), url.trim()); setName(""); setUrl(""); }
  return <div className="simple-page"><div className="eyebrow">YOUR WEB CORNER</div><h1>网站收藏<span className="accent">.</span></h1><p className="page-desc">把常用网站放在这里，点击后会交给 Windows 默认浏览器打开，沿用浏览器现有登录状态。</p><div className="website-form"><input value={name} onChange={e=>setName(e.target.value)} placeholder="网站名称，例如：ChatGPT"/><input value={url} onChange={e=>setUrl(e.target.value)} placeholder="网址，例如：https://chatgpt.com"/><button className="primary-btn" onClick={add}><Plus size={14}/> 收藏网站</button></div><div className="website-presets"><button className="website-card featured" onClick={() => { if (!websites.some(w=>w.url.includes("chatgpt.com"))) void onSave("ChatGPT", "https://chatgpt.com"); else { const item=websites.find(w=>w.url.includes("chatgpt.com")); if(item) onOpen(item); } }}><div className="website-icon chatgpt"><MessageCircle size={22}/></div><b>ChatGPT</b><small>添加或打开聊天界面</small></button></div><div className="section-heading"><div><h3>我的收藏</h3><p>网站会在系统默认浏览器中打开，沿用浏览器原有登录状态</p></div><span className="subtle-pill">{websites.length} 个网站</span></div><div className="website-grid">{websites.map(item=><div className="website-card" key={item.id}><button className="website-open" onClick={()=>onOpen(item)}><div className="website-icon"><Globe size={21}/></div><b>{item.name}</b><small>{item.url}</small></button><button className="icon-btn danger-btn" onClick={()=>onRemove(item.id)} title="移除收藏"><Trash2 size={14}/></button></div>)}{websites.length===0&&<div className="empty-card"><Globe size={20}/><span>还没有收藏网站。可以先添加 ChatGPT 或你常用的网站。</span></div>}</div></div>;
}

function DetachedClock() {
  const clock = useClock();
  return <div className="detached-clock"><strong>{clock.toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit",hour12:false})}</strong><span>{clock.toLocaleDateString("zh-CN",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</span></div>;
}

function DetachedCanvasWidget({ id }: { id: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>([]);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (id === "projects") invoke<Project[]>("list_projects").then(setProjects).catch(e => setMessage(String(e)));
    if (id === "notes") invoke<Note[]>("list_notes").then(setNotes).catch(e => setMessage(String(e)));
    if (id === "apps") invoke<ShortcutItem[]>("list_shortcuts").then(setShortcuts).catch(e => setMessage(String(e)));
  }, [id]);
  useEffect(() => {
    let moved: (() => void) | undefined;
    let resized: (() => void) | undefined;
    let timer: number | undefined;
    const persist = async () => {
      try {
        const win = getCurrentWindow();
        const [pos, size, scale] = await Promise.all([win.outerPosition(), win.outerSize(), win.scaleFactor()]);
        await invoke("update_canvas_widget_window", { id, x: Math.round(pos.x / scale), y: Math.round(pos.y / scale), width: Math.round(size.width / scale), height: Math.round(size.height / scale) });
      } catch { /* The window may be closing. */ }
    };
    const schedule = () => { if (timer) window.clearTimeout(timer); timer = window.setTimeout(() => void persist(), 350); };
    getCurrentWindow().onMoved(schedule).then(fn => { moved = fn; });
    getCurrentWindow().onResized(schedule).then(fn => { resized = fn; });
    return () => { moved?.(); resized?.(); if (timer) window.clearTimeout(timer); };
  }, [id]);
  const titles: Record<string,string> = { welcome:"欢迎来到 LifeDock", clock:"本地时钟", projects:"项目空间", idea:"快速灵感", apps:"常用应用", notes:"最近灵感" };
  async function close() {
    try { await invoke("close_canvas_widget", { id }); await getCurrentWindow().hide(); }
    catch (e) { setMessage(String(e)); }
  }
  async function saveIdea() {
    if (!draft.trim()) return;
    try { await invoke("save_note", { content: draft.trim() }); setDraft(""); setMessage("已保存到灵感收藏"); }
    catch (e) { setMessage(String(e)); }
  }
  return <div className="detached-widget-shell">
    <div className="detached-widget-header" data-tauri-drag-region><span>{titles[id] || "LifeDock 组件"}</span><button onClick={() => void close()} title="放回主桌面"><X size={14}/></button></div>
    <div className="detached-widget-content">
      {id === "welcome" && <div className="detached-welcome"><Sparkles size={28}/><h2>让灵感自由生长。</h2><p>这是从 LifeDock 主桌面拆分出来的独立组件。你可以移动、缩放它，也可以随时放回主桌面。</p></div>}
      {id === "clock" && <DetachedClock />}
      {id === "projects" && <div className="detached-list">{projects.slice(0,8).map(project => <div key={project.id}><FolderKanban size={15}/><span>{project.name}</span><small>{project.project_type || "项目"}</small></div>)}{projects.length===0 && <p>还没有项目记录。</p>}</div>}
      {id === "idea" && <div className="detached-idea"><p>把此刻的想法先放在这里</p><textarea value={draft} onChange={e => setDraft(e.target.value)} placeholder="写下一个想法……"/><button className="primary-btn" onClick={() => void saveIdea()}><Save size={13}/> 保存灵感</button></div>}
      {id === "apps" && <div className="detached-apps">{shortcuts.slice(0,12).map((item,index) => <button key={item.id} onClick={() => void invoke("launch_shortcut",{path:item.path}).catch(e=>setMessage(String(e)))}><span className={`canvas-app-avatar app-avatar-${index%6}`}>{fileGlyph(item.path)}</span><small>{item.name}</small></button>)}{shortcuts.length===0 && <p>还没有快捷入口。</p>}</div>}
      {id === "notes" && <div className="detached-list">{notes.slice(0,8).map(note => <div key={note.id}><StickyNote size={14}/><span>{note.content}</span></div>)}{notes.length===0 && <p>还没有保存的灵感。</p>}</div>}
    </div>
    {message && <div className="detached-widget-message">{message}</div>}
  </div>;
}

function StickyNoteWindow({ id }: { id: string }) {
  const [item, setItem] = useState<StickyNoteData | null>(null);
  const [content, setContent] = useState("");
  const [pinned, setPinned] = useState(true);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    invoke<StickyNoteData>("get_sticky_note", { id }).then(data => { setItem(data); setContent(data.content); setPinned(data.always_on_top); }).catch(e => setError(String(e)));
  }, [id]);
  useEffect(() => {
    if (!item) return;
    const timer = window.setTimeout(() => {
      invoke("save_sticky_note", { id, content, color: item.color, sourceNoteId: item.source_note_id ?? null }).then(() => { setSaved(true); window.setTimeout(() => setSaved(false), 1200); }).catch(e => setError(String(e)));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [content, item?.color, id]);
  useEffect(() => {
    if (!item) return;
    let moved: (() => void) | undefined;
    let resized: (() => void) | undefined;
    let timer: number | undefined;
    const persist = async () => {
      try {
        const win = getCurrentWindow();
        const [pos, size, scale] = await Promise.all([win.outerPosition(), win.outerSize(), win.scaleFactor()]);
        await invoke("update_sticky_window", { id, x: Math.round(pos.x / scale), y: Math.round(pos.y / scale), width: Math.round(size.width / scale), height: Math.round(size.height / scale), alwaysOnTop: pinned });
      } catch { /* Window may be closing. */ }
    };
    const schedule = () => { if (timer) window.clearTimeout(timer); timer = window.setTimeout(() => void persist(), 350); };
    getCurrentWindow().onMoved(schedule).then(fn => { moved = fn; });
    getCurrentWindow().onResized(schedule).then(fn => { resized = fn; });
    return () => { moved?.(); resized?.(); if (timer) window.clearTimeout(timer); };
  }, [item?.id, pinned]);
  async function togglePin() {
    const next = !pinned; setPinned(next);
    try {
      const win = getCurrentWindow();
      await win.setAlwaysOnTop(next);
      const [pos, size, scale] = await Promise.all([win.outerPosition(), win.outerSize(), win.scaleFactor()]);
      await invoke("update_sticky_window", { id, x: Math.round(pos.x / scale), y: Math.round(pos.y / scale), width: Math.round(size.width / scale), height: Math.round(size.height / scale), alwaysOnTop: next });
    } catch (e) { setError(String(e)); setPinned(!next); }
  }
  if (!item) return <div className="sticky-window-loading">{error || "正在打开便签……"}</div>;
  return <div className={`sticky-window sticky-${item.color}`}>
    <div className="sticky-window-header" data-tauri-drag-region><span><StickyNote size={14}/> LIFEDOCK NOTE</span><div><button className={`sticky-window-action ${pinned ? "is-pinned" : ""}`} onClick={togglePin} title={pinned ? "取消置顶" : "置顶便签"}>{pinned ? <Pin size={13}/> : <PinOff size={13}/>}</button><button className="sticky-window-action" onClick={async () => { try { await invoke("close_sticky_window", { id }); await getCurrentWindow().hide(); } catch (e) { setError(`关闭失败：${String(e)}`); } }} title="关闭便签（保留记录）"><X size={14}/></button><button className="sticky-window-action sticky-delete-action" onClick={async () => { if (!window.confirm("确定永久删除这张便签吗？此操作无法撤销。")) return; try { await invoke("delete_sticky_note", { id }); await getCurrentWindow().destroy(); } catch (e) { setError(`删除失败：${String(e)}`); } }} title="永久删除便签"><Trash2 size={13}/></button></div></div>
    <div className="sticky-palette">{[{id:"violet",c:"#a18fff"},{id:"blue",c:"#78aaff"},{id:"mint",c:"#64d0ad"},{id:"amber",c:"#efbd68"},{id:"rose",c:"#ef91b6"}].map(p=><button key={p.id} title="更换便签颜色" className={item.color===p.id?"active":""} style={{background:p.c}} onClick={()=>{setItem({...item,color:p.id}); void invoke("save_sticky_note",{id,content,color:p.id,sourceNoteId:item.source_note_id??null});}}/> )}</div>
    <textarea value={content} onChange={e => setContent(e.target.value)} placeholder="写下一个想法……" autoFocus/>
    <div className="sticky-window-footer"><span>{error || (saved ? "已自动保存" : pinned ? "已置顶 · 自动保存" : "自动保存")}</span><span>可拖动 · 可调整大小</span></div>
  </div>;
}

function ProjectsPage({ projects, onSave, onDelete, onAttachFolder, onSelectProject }: {
  projects: Project[];
  onSave: (name: string, description: string, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAttachFolder: (id: string, path: string) => Promise<void>;
  onSelectProject: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | undefined>();
  const [showForm, setShowForm] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState("");
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [fileFilter, setFileFilter] = useState("");
  const [fileListScrollTop, setFileListScrollTop] = useState(0);
  const [collapsedDirs, setCollapsedDirs] = useState<string[]>([]);
  const [activeFile, setActiveFile] = useState("");
  const [fileContent, setFileContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [fileBusy, setFileBusy] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [fileError, setFileError] = useState("");
  const scanRequestRef = useRef(0);
  const fileRequestRef = useRef(0);
  const saveRequestRef = useRef(0);
  const activeProject = projects.find(p => p.id === activeProjectId) || null;
  const dirty = fileContent !== savedContent;

  async function refreshProjectFiles(projectId: string) {
    const requestId = ++scanRequestRef.current;
    setScanBusy(true);
    setFileError("");
    try {
      const result = await invoke<ProjectFile[]>("list_project_files", { projectId });
      if (requestId !== scanRequestRef.current) return;
      setFiles(result);
    } catch (e) {
      if (requestId === scanRequestRef.current) setFileError(String(e));
    } finally {
      if (requestId === scanRequestRef.current) setScanBusy(false);
    }
  }

  useEffect(() => {
    const requestId = ++scanRequestRef.current;
    ++fileRequestRef.current;
    ++saveRequestRef.current;
    setCollapsedDirs([]);
    setActiveFile(""); setFileContent(""); setSavedContent("");
    setFileListScrollTop(0);
    if (!activeProject?.folder_path) {
      setFiles([]);
      setScanBusy(false);
      setFileError("");
      return () => { if (scanRequestRef.current === requestId) ++scanRequestRef.current; };
    }
    setScanBusy(true); setFileError("");
    invoke<ProjectFile[]>("list_project_files", { projectId: activeProject.id })
      .then(result => { if (requestId === scanRequestRef.current) setFiles(result); })
      .catch(e => { if (requestId === scanRequestRef.current) setFileError(String(e)); })
      .finally(() => { if (requestId === scanRequestRef.current) setScanBusy(false); });
    return () => { if (scanRequestRef.current === requestId) ++scanRequestRef.current; };
  }, [activeProject?.id, activeProject?.folder_path]);

  function edit(project: Project) {
    setEditingId(project.id); setName(project.name); setDescription(project.description); setShowForm(true);
  }
  async function submit() {
    if (!name.trim()) return;
    await onSave(name.trim(), description.trim(), editingId);
    setName(""); setDescription(""); setEditingId(undefined); setShowForm(false);
  }
  async function attachFolder(project: Project) {
    if (dirty && !window.confirm("当前文件有未保存的修改，更换项目目录会放弃修改。继续吗？")) return;
    const path = folderPath.trim();
    if (!path) { setFileError("请先粘贴项目文件夹的完整路径，或选中项目后直接拖入文件夹。"); return; }
    try {
      await onAttachFolder(project.id, path);
      setFolderPath("");
      setShowFolderPicker(false);
      setActiveProjectId(project.id);
      setFileError("");
    } catch (e) { setFileError(String(e)); }
  }
  async function openFile(file: ProjectFile) {
    if (file.is_dir) return;
    if (dirty && !window.confirm("当前文件有未保存的修改，放弃修改并打开其他文件吗？")) return;
    const requestId = ++fileRequestRef.current;
    setFileBusy(true); setFileError("");
    try {
      const text = await invoke<string>("read_project_file", { projectId: activeProject!.id, relativePath: file.path });
      if (requestId !== fileRequestRef.current) return;
      setActiveFile(file.path); setFileContent(text); setSavedContent(text);
    } catch (e) { if (requestId === fileRequestRef.current) setFileError(String(e)); }
    finally { if (requestId === fileRequestRef.current) setFileBusy(false); }
  }
  async function saveFile() {
    if (!activeProject || !activeFile || !dirty || fileBusy) return;
    const projectId = activeProject.id;
    const relativePath = activeFile;
    const content = fileContent;
    const requestId = ++saveRequestRef.current;
    setFileBusy(true); setFileError("");
    try {
      await invoke("write_project_file", { projectId, relativePath, content });
      if (requestId === saveRequestRef.current && activeProjectId === projectId && activeFile === relativePath) {
        setSavedContent(content);
      }
    } catch (e) {
      if (requestId === saveRequestRef.current) setFileError(String(e));
    } finally {
      if (requestId === saveRequestRef.current) setFileBusy(false);
    }
  }
  const visibleFiles = useMemo(() => {
    const query = fileFilter.trim().toLocaleLowerCase();
    const collapsed = new Set(collapsedDirs);
    return files.filter(file => {
      if (query && !file.path.toLocaleLowerCase().includes(query)) return false;
      let parent = file.path.lastIndexOf("/");
      while (parent > 0) {
        if (collapsed.has(file.path.slice(0, parent))) return false;
        parent = file.path.lastIndexOf("/", parent - 1);
      }
      return true;
    });
  }, [files, fileFilter, collapsedDirs]);
  const fileRowHeight = 30;
  const fileViewportHeight = 420;
  const firstVisibleFile = Math.max(0, Math.floor(fileListScrollTop / fileRowHeight) - 5);
  const lastVisibleFile = Math.min(visibleFiles.length, Math.ceil((fileListScrollTop + fileViewportHeight) / fileRowHeight) + 5);
  const renderedFiles = visibleFiles.slice(firstVisibleFile, lastVisibleFile);
  const formatSize = (n: number) => n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

  return <div className="simple-page projects-workspace">
    <div className="eyebrow">YOUR PROJECTS</div>
    <div className="page-title-row"><div><h1>项目空间<span className="accent">.</span></h1><p className="page-desc">关联真实项目文件夹，浏览文件结构，并在 LifeDock 中直接查看和编辑代码。</p></div><button className="primary-btn" onClick={() => { setEditingId(undefined); setName(""); setDescription(""); setShowForm(v => !v); }}><Plus size={15}/> 新建项目</button></div>
    {showForm && <div className="project-form"><div className="form-heading"><b>{editingId ? "编辑项目" : "创建一个项目"}</b><button className="icon-btn" onClick={() => setShowForm(false)}><X size={15}/></button></div><input value={name} onChange={e => setName(e.target.value)} placeholder="项目名称，例如：LifeDock" maxLength={80}/><textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="简单描述这个项目，想做什么、正在探索什么……" rows={3}/><div className="form-actions"><button className="secondary-btn" onClick={() => setShowForm(false)}>取消</button><button className="primary-btn" onClick={submit}><Save size={14}/> 保存项目</button></div></div>}
    <div className="project-grid">{projects.map(p => <div className={`project-card ${activeProjectId === p.id ? "project-card-active" : ""}`} key={p.id}>
      <button className="project-select" onClick={() => { if (dirty && !window.confirm("当前文件有未保存的修改，切换项目会放弃修改。继续吗？")) return; setActiveProjectId(p.id); onSelectProject(p.id); setActiveFile(""); setFileContent(""); setSavedContent(""); setFileError(""); }}><div className="project-card-icon"><FolderKanban size={19}/></div><div className="project-card-main"><b>{p.name}</b><p>{p.description || "还没有项目描述。"}</p><small>{p.folder_path ? `${p.project_type || "项目"} · ${p.folder_path}` : "尚未关联本地文件夹"}</small></div></button>
      <div className="project-actions"><button className="icon-btn" title="编辑项目" onClick={() => edit(p)}><Pencil size={14}/></button><button className="icon-btn danger-btn" title="删除项目记录（不会删除磁盘文件）" onClick={() => { const unsaved = dirty && activeProjectId === p.id ? "当前文件有未保存修改。\n\n" : ""; if (window.confirm(`${unsaved}确定删除项目「${p.name}」吗？磁盘文件不会被删除。`)) void onDelete(p.id); }}><Trash2 size={14}/></button></div>
    </div>)}{projects.length === 0 && <div className="empty-card"><FolderKanban size={21}/><span>这里还空着。创建第一个项目，把你的探索放进来。</span></div>}</div>
    {activeProject && <section className="project-ide">
      <div className="project-ide-head"><div><div className="eyebrow">PROJECT EXPLORER</div><h2>{activeProject.name}</h2><p>{activeProject.folder_path || "还没有关联本地项目文件夹"}</p></div><div className="project-ide-head-actions"><span className="project-type-pill">{activeProject.project_type || "普通项目"}</span><button className="secondary-btn" onClick={() => setShowFolderPicker(v => !v)}>{activeProject.folder_path ? "更换目录" : "关联目录"}</button></div></div>
      {(!activeProject.folder_path || showFolderPicker) && <div className="project-link-folder"><div><b>关联本地项目文件夹</b><p>不会移动或复制文件。请粘贴项目目录的完整路径，例如 D:\Projects\MyApp。</p></div><div className="project-path-row"><input value={folderPath} onChange={e => setFolderPath(e.target.value)} placeholder="D:\Projects\MyProject"/><button className="primary-btn" onClick={() => void attachFolder(activeProject)}><FolderOpen size={14}/> 关联文件夹</button></div></div>}
      {activeProject.folder_path && <div className="project-editor-layout">
        <aside className="project-file-sidebar"><div className="project-file-toolbar"><b><FolderTree size={14}/> 文件</b><button className="icon-btn" title="刷新文件树" disabled={scanBusy} onClick={() => void refreshProjectFiles(activeProject.id)}><RefreshCw size={13}/></button></div><div className="search-box project-file-search"><Search size={13}/><input value={fileFilter} onChange={e => setFileFilter(e.target.value)} placeholder="筛选文件..."/></div><div className="project-file-list" onScroll={event => setFileListScrollTop(event.currentTarget.scrollTop)}><div style={{ height: `${visibleFiles.length * fileRowHeight}px`, position: "relative" }}>{renderedFiles.map((file, index) => <button key={file.path} className={`project-file-row ${activeFile === file.path ? "active" : ""} ${file.is_dir ? "is-dir" : ""}`} style={{ position: "absolute", top: `${(firstVisibleFile + index) * fileRowHeight}px`, left: 0, right: 0, height: `${fileRowHeight}px`, paddingLeft: `${10 + (file.path.split("/").length - 1) * 13}px` }} onClick={() => file.is_dir ? setCollapsedDirs(prev => prev.includes(file.path) ? prev.filter(v => v !== file.path) : [...prev, file.path]) : void openFile(file)} title={file.path}>{file.is_dir ? <Folder size={14}/> : file.extension ? <FileCode2 size={14}/> : <File size={14}/>}<span>{file.name}</span>{!file.is_dir && <small>{formatSize(file.size)}</small>}</button>)}</div>{visibleFiles.length === 0 && <p className="project-file-empty">{scanBusy ? "正在扫描……" : "没有匹配的文件"}</p>}</div><div className="project-file-foot">{files.length} 个文件与文件夹 · 已排除依赖和构建目录</div></aside>
        <div className="project-code-panel"><div className="project-code-toolbar"><div><Code2 size={14}/><span>{activeFile || "选择一个文本文件开始编辑"}</span>{dirty && <i>未保存</i>}</div><button className="primary-btn" disabled={!dirty || fileBusy} onClick={() => void saveFile()}><Save size={13}/> 保存文件</button></div>{activeFile ? <textarea className="project-code-editor" spellCheck={false} value={fileContent} onChange={e => setFileContent(e.target.value)} /> : <div className="project-code-empty"><FileCode2 size={30}/><b>项目文件编辑器</b><span>从左侧选择代码或文本文件。二进制文件、超大文件会自动拒绝编辑。</span></div>}</div>
      </div>}
      {fileError && <div className="project-file-error">{fileError}</div>}
    </section>}
  </div>;
}
function ProjectCard({ project, onOpen }: { project: Project; onOpen: () => void }) { return <button className="project-card home-project" onClick={onOpen}><div className="project-card-icon"><FolderKanban size={18}/></div><div className="project-card-main"><b>{project.name}</b><p>{project.description || "尚未添加描述"}</p></div><ChevronRight size={15}/></button>; }

function PagePlaceholder({ icon, title, desc, chips }: { icon: ReactNode; title: string; desc: string; chips: string[] }) {
  return <div className="simple-page"><div className="placeholder-icon">{icon}</div><div className="eyebrow">LIFEDOCK MODULE</div><h1>{title}<span className="accent">.</span></h1><p className="page-desc">{desc}</p><div className="placeholder-panel"><b>模块框架已预留</b><p>当前版本优先完善窗口系统、桌面组件和项目管理。后续根据你的试用反馈继续扩展。</p><div className="chip-row">{chips.map(c => <span className="feature-chip" key={c}>{c}</span>)}</div></div></div>;
}

function WidgetHeader({ icon, title }: { icon: ReactNode; title: string }) {
  return <div className="widget-top"  data-tauri-drag-region><span>{icon}{title}</span><button className="widget-close" onClick={() => getCurrentWindow().hide()} title="隐藏组件"><X size={14}/></button></div>;
}

function useClock() {
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return clock;
}

function CanvasClock() {
  const clock = useClock();
  return <><div className="canvas-clock-time">{clock.toLocaleTimeString("zh-CN", { hour:"2-digit", minute:"2-digit", hour12:false })}</div><div className="canvas-clock-date">{clock.toLocaleDateString("zh-CN", { weekday:"long", month:"long", day:"numeric" })}</div></>;
}

function ClockWidget() {
  const clock = useClock();
  return <div className="widget-shell clock-widget"><WidgetHeader icon={<Clock3 size={15}/>} title="LIFEDOCK CLOCK"/><div className="clock-main"><div className="clock-time">{clock.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}</div><div className="clock-seconds">{clock.toLocaleTimeString("zh-CN", { second: "2-digit" })}</div></div><div className="clock-date">{clock.toLocaleDateString("zh-CN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</div><div className="clock-footer"><span className="live-dot"/> LOCAL TIME</div></div>;
}

function NoteWidget() {
  const [content, setContent] = useState("");
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => { invoke<Note[]>("list_notes").then(items => { if (items[0]) setContent(items[0].content); }).catch(() => {}).finally(() => setLoading(false)); }, []);
  async function save() {
    if (!content.trim()) return;
    try { await invoke("save_note", { content }); setSaved(true); window.setTimeout(() => setSaved(false), 1800); }
    catch { setSaved(false); }
  }
  return <div className="widget-shell note-widget"><WidgetHeader icon={<StickyNote size={15}/>} title="QUICK IDEA"/><div className="note-widget-label">把此刻的想法先放在这里</div><textarea value={content} onChange={e => setContent(e.target.value)} placeholder={loading ? "正在读取最近灵感……" : "快速记下一个想法……"}/><div className="note-widget-footer"><span>{saved ? "已保存到 LifeDock" : "内容将保存为一条新灵感"}</span><button className="mini-save" onClick={save}><Save size={12}/> 保存</button></div></div>;
}
