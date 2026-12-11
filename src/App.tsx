import { useEffect, useState, type ReactNode } from "react";
import {
  AppWindow, LayoutDashboard, FolderKanban, Lightbulb, Wrench, Settings,
  Search, Plus, Sparkles, Clock3, StickyNote, Monitor, X,
  ChevronRight, ExternalLink, Minus, Maximize2, Minimize2,
  Trash2, Pencil, Save, Command, Pin, PinOff, Palette, FolderOpen, ExternalLink as ExternalIcon, FileText, FileImage, FileAudio, FileVideo, File, Globe, MessageCircle, Sun, Moon, Droplets
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getAllWebviewWindows } from "@tauri-apps/api/webviewWindow";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { check, type Update } from "@tauri-apps/plugin-updater";

type Note = { id: string; content: string; updated_at: string };
type Project = { id: string; name: string; description: string; updated_at: string };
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
  const [clock, setClock] = useState(new Date());
  const [maximized, setMaximized] = useState(false);
  const [stickyNotes, setStickyNotes] = useState<StickyNoteData[]>([]);
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>([]);
  const [theme, setTheme] = useState(() => localStorage.getItem("lifedock-accent") || "#9b8cff");
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem("lifedock-mode") || "dark");
  const [websites, setWebsites] = useState<WebsiteItem[]>([]);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [updateMessage, setUpdateMessage] = useState("尚未检查更新");
  const [updateBusy, setUpdateBusy] = useState(false);
  const label = currentLabel;

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty("--accent", theme);
    localStorage.setItem("lifedock-accent", theme);
  }, [theme]);

  useEffect(() => {
    const resolved = themeMode === "system" ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : themeMode;
    document.documentElement.dataset.themeMode = resolved;
    localStorage.setItem("lifedock-mode", themeMode);
  }, [themeMode]);

  useEffect(() => {
    const syncTheme = (event: StorageEvent) => {
      if (event.key === "lifedock-accent" && event.newValue) setTheme(event.newValue);
    };
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  useEffect(() => {
    if (label !== "main" || !isTauri) return;
    const refreshNotes = () => invoke<Note[]>("list_notes").then(setNotes).catch(() => setStatus("数据库连接失败"));
    const refreshProjects = () => invoke<Project[]>("list_projects").then(setProjects).catch(() => setStatus("项目数据读取失败"));
    const refreshSticky = () => invoke<StickyNoteData[]>("list_sticky_notes").then(setStickyNotes).catch(() => {});
    const refreshShortcuts = () => invoke<ShortcutItem[]>("list_shortcuts").then(setShortcuts).catch(() => {});
    const refreshWebsites = () => invoke<WebsiteItem[]>("list_websites").then(setWebsites).catch(() => {});
    refreshNotes(); refreshProjects(); refreshShortcuts(); refreshWebsites();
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
    let unlistenDrop: (() => void) | undefined;
    listen("notes-updated", refreshNotes).then(fn => { unlistenNotes = fn; });
    listen("projects-updated", refreshProjects).then(fn => { unlistenProjects = fn; });
    listen("sticky-notes-updated", refreshSticky).then(fn => { unlistenSticky = fn; });
    listen("shortcuts-updated", refreshShortcuts).then(fn => { unlistenShortcuts = fn; });
    listen("websites-updated", refreshWebsites).then(fn => { unlistenWebsites = fn; });
    getCurrentWebview().onDragDropEvent(event => {
      if (event.payload.type === "drop") {
        const paths = event.payload.paths || [];
        void Promise.all(paths.map(path => {
          const name = path.split(/[\\/]/).pop()?.replace(/\.(lnk|url|exe)$/i, "") || "快捷入口";
          return invoke<ShortcutItem>("add_shortcut", { path, name }).catch(err => { setStatus(`无法添加：${String(err)}`); return null; });
        })).then(items => { const added = items.filter(Boolean) as ShortcutItem[]; if (added.length) { refreshShortcuts(); setStatus(`已添加 ${added.length} 个快捷入口`); } });
      }
    }).then(fn => { unlistenDrop = fn; });
    const win = getCurrentWindow();
    win.isMaximized().then(setMaximized).catch(() => {});
    win.onResized(() => win.isMaximized().then(setMaximized).catch(() => {})).then(fn => { unlistenResize = fn; });
    return () => { unlistenNotes?.(); unlistenProjects?.(); unlistenResize?.(); unlistenSticky?.(); unlistenShortcuts?.(); unlistenWebsites?.(); unlistenDrop?.(); };
  }, [label]);

  if (label === "clock-widget") return <ClockWidget clock={clock} />;
  if (label === "note-widget") return <NoteWidget />;
  if (label.startsWith("sticky-")) return <StickyNoteWindow id={label.slice(7)} />;

  async function showWidget(name: string) {
    if (!isTauri) { setStatus("桌面组件需要在 LifeDock.exe 中运行"); return; }
    try {
      const windows = await getAllWebviewWindows();
      const target = windows.find(w => w.label === name);
      if (target) { await target.show(); await target.setFocus(); }
    } catch (e) { setStatus(String(e)); }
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
      setStatus("项目已删除");
    } catch (e) { setStatus(`删除失败：${String(e)}`); }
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
        else if (event.event === "Finished") setUpdateMessage("下载完成，正在启动安装程序……");
      });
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
        {section === "home" && <>
          <div className="welcome-row"><div><div className="eyebrow">YOUR PERSONAL DIGITAL SPACE</div><h1>欢迎回来<span className="accent">.</span></h1><p>这里是你的数字空间。随时开始，随心探索。</p></div><div className="date-chip"><Clock3 size={16}/><span>{clock.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" })}</span></div></div>
          <section className="hero-card"><div className="hero-glow"></div><div className="hero-content"><div className="hero-tag"><Sparkles size={13}/> YOUR SPACE, YOUR RULES</div><h2>让灵感自由生长。</h2><p>不必规划一切。把想法、项目和工具放在触手可及的地方。</p><button className="primary-btn" onClick={() => setSection("ideas")}><Plus size={16}/> 记录一个灵感</button></div><div className="hero-orbit orbit-one"></div><div className="hero-orbit orbit-two"></div><div className="hero-orb"><Sparkles size={34}/></div></section>
          <div className="section-heading"><div><h3>桌面组件</h3><p>把常用功能放到 Windows 桌面上</p></div><span className="subtle-pill"><Monitor size={13}/> {isTauri ? "桌面模式" : "预览模式"}</span></div>
          <div className="widget-grid">
            <div className="widget-card"><div className="widget-icon purple"><Clock3 size={19}/></div><div className="widget-info"><b>时钟组件</b><span>轻量悬浮 · 可拖动与调整大小</span></div><button className="launch-btn" onClick={() => showWidget("clock-widget")}>打开 <ExternalLink size={13}/></button></div>
            <div className="widget-card"><div className="widget-icon blue"><StickyNote size={19}/></div><div className="widget-info"><b>灵感便签</b><span>快速记录 · 自动同步本地</span></div><button className="launch-btn" onClick={() => showWidget("note-widget")}>打开 <ExternalLink size={13}/></button></div>
          </div>
          <div className="section-heading"><div><h3>最近项目</h3><p>把正在探索的东西放在这里</p></div><button className="text-btn" onClick={() => setSection("projects")}>管理项目 <ChevronRight size={14}/></button></div>
          <div className="project-grid compact">{filteredProjects.slice(0,3).map(p => <ProjectCard key={p.id} project={p} onOpen={() => setSection("projects")}/>)}{projects.length === 0 && <div className="empty-card"><FolderKanban size={20}/><span>还没有项目。创建一个空间，收纳你的探索与成果。</span></div>}</div>
          <div className="section-heading"><div><h3>最近灵感</h3><p>你的想法都保存在本地</p></div><button className="text-btn" onClick={() => setSection("ideas")}>查看全部 <ChevronRight size={14}/></button></div>
          <div className="notes-grid">{filteredNotes.slice(0,4).map(n => <article className="note-card" key={n.id}><div className="note-dot"></div><p>{n.content}</p><small>{new Date(n.updated_at).toLocaleString("zh-CN")}</small></article>)}{notes.length === 0 && <div className="empty-card"><Lightbulb size={21}/><span>还没有灵感记录。想到什么，就记下来吧。</span></div>}</div>
          <div className="quiet-tip"><Droplets size={12}/><span>{["记得喝点水，照顾好自己。","眼睛离开屏幕一会儿，看看远处吧。","不必一次完成所有事，慢慢来也很好。","伸个懒腰，让灵感透透气。","今天也给自己留一点自由时间。"][Math.floor(Date.now()/60000)%5]}</span></div>
        </>}

        {section === "projects" && <ProjectsPage projects={filteredProjects} onSave={saveProject} onDelete={deleteProject} />}
        {section === "ideas" && <div className="simple-page"><div className="page-title-row"><div><div className="eyebrow">CAPTURE YOUR THOUGHTS</div><h1>灵感收藏<span className="accent">.</span></h1><p className="page-desc">先把想法留下来，也可以把它们贴到桌面上。</p></div><button className="primary-btn" onClick={() => void createSticky("在这里写下一个想法……")}><Plus size={15}/> 新建桌面便签</button></div><div className="composer"><textarea value={draft} onChange={e => setDraft(e.target.value)} placeholder="此刻有什么想法？写下来……"/><div className="composer-bottom"><span>{status}</span><button className="primary-btn" onClick={saveIdea}><Plus size={15}/> 保存灵感</button></div></div><div className="section-heading"><div><h3>灵感记录</h3><p>每条灵感都可以单独贴到桌面</p></div></div><div className="notes-grid">{filteredNotes.map(n => <article className="note-card idea-card" key={n.id}><div className="note-dot"></div><p>{n.content}</p><small>{new Date(n.updated_at).toLocaleString("zh-CN")}</small><button className="launch-btn pin-idea" onClick={() => void createSticky(n.content, "violet", n.id)}><Pin size={13}/> 贴到桌面</button></article>)}{filteredNotes.length === 0 && <div className="empty-card"><Lightbulb size={20}/><span>{search ? "没有找到匹配的灵感。" : "还没有灵感记录。"}</span></div>}</div><div className="section-heading sticky-list-heading"><div><h3>桌面便签</h3><p>可同时打开多张，独立拖动、置顶和调整大小</p></div><span className="subtle-pill">{stickyNotes.length} 张便签</span></div><div className="sticky-list">{stickyNotes.map(item => <div className="sticky-list-item" key={item.id}><span className={`sticky-color-dot ${item.color}`}/><div className="sticky-list-text"><b>{item.content.slice(0,42) || "空白便签"}</b><small>{item.always_on_top ? "置顶" : "普通窗口"} · {new Date(item.updated_at).toLocaleString("zh-CN")}</small></div>{item.is_open ? <button className="launch-btn" onClick={() => void closeSticky(item.id)}>关闭 <X size={13}/></button> : <button className="launch-btn" onClick={() => void openSticky(item.id)}>打开 <ExternalLink size={13}/></button>}<button className="icon-btn danger-btn" title="永久删除便签" onClick={() => void removeSticky(item.id)}><Trash2 size={14}/></button></div>)}{stickyNotes.length === 0 && <div className="empty-card"><StickyNote size={20}/><span>还没有桌面便签。你可以把任意一条灵感贴到桌面。</span></div>}</div></div>}
        {section === "toolbox" && <ToolboxPage shortcuts={shortcuts} onLaunch={launchShortcut} onRemove={removeShortcut} onOpenFolder={openFolder} onCreateSticky={() => void createSticky("在这里写下一个想法……")}/>}
        {section === "websites" && <WebsitesPage websites={websites} onSave={saveWebsite} onOpen={openWebsite} onRemove={removeWebsite}/>}
        {section === "settings" && <ThemeSettings theme={theme} onChange={setTheme} mode={themeMode} onModeChange={setThemeMode} updateMessage={updateMessage} updateBusy={updateBusy} hasUpdate={!!availableUpdate} onCheckUpdates={checkForUpdates} onInstallUpdate={installAvailableUpdate}/>}
      </div>
      <footer className="statusbar"><span><i className="status-dot"></i>{status}</span><span>LifeDock · v0.4.3</span></footer>
    </main>
  </div>;
}

const themePresets = [
  { name: "紫雾", color: "#9b8cff" }, { name: "海盐蓝", color: "#68a9ff" },
  { name: "薄荷", color: "#58c7a5" }, { name: "琥珀", color: "#e6a64e" },
  { name: "玫瑰", color: "#e879a8" }, { name: "冰川青", color: "#55c5d8" },
];

function ThemeSettings({ theme, onChange, mode, onModeChange, updateMessage, updateBusy, hasUpdate, onCheckUpdates, onInstallUpdate }: { theme: string; onChange: (v: string) => void; mode: string; onModeChange: (v: string) => void; updateMessage: string; updateBusy: boolean; hasUpdate: boolean; onCheckUpdates: () => void; onInstallUpdate: () => void }) {
  return <div className="simple-page"><div className="eyebrow">MAKE IT YOURS</div><h1>外观与主题<span className="accent">.</span></h1><p className="page-desc">全局主题控制主界面；桌面便签仍可单独选择自己的颜色。</p><div className="settings-panel"><div className="settings-panel-heading"><Sparkles size={17}/><b>软件更新</b><span>安全签名验证</span></div><p className="page-desc">{updateMessage}</p><div className="mode-switch"><button onClick={onCheckUpdates} disabled={updateBusy}>{updateBusy ? "请稍候……" : "检查更新"}</button>{hasUpdate && <button className="selected" onClick={onInstallUpdate} disabled={updateBusy}>下载并安装</button>}</div><p className="page-desc">更新包会先验证发布签名，再交由 Windows 安装。请只安装来自 LifeDock 官方仓库的版本。</p></div><div className="settings-panel"><div className="settings-panel-heading"><Palette size={17}/><b>界面模式</b><span>全局外观</span></div><div className="mode-switch"><button className={mode === "dark" ? "selected" : ""} onClick={() => onModeChange("dark")}><Moon size={16}/> 深色模式</button><button className={mode === "light" ? "selected" : ""} onClick={() => onModeChange("light")}><Sun size={16}/> 浅色模式</button><button className={mode === "system" ? "selected" : ""} onClick={() => onModeChange("system")}><Monitor size={16}/> 跟随系统</button></div></div><div className="settings-panel"><div className="settings-panel-heading"><Palette size={17}/><b>强调色</b><span>当前颜色</span><i className="theme-preview-dot" style={{ background: theme }}/></div><div className="theme-swatches">{themePresets.map(p => <button key={p.color} className={`theme-swatch ${theme.toLowerCase() === p.color ? "selected" : ""}`} onClick={() => onChange(p.color)} title={p.name}><i style={{ background: p.color }}/><span>{p.name}</span></button>)}</div><label className="custom-color-row"><span>自定义颜色</span><input type="color" value={theme} onChange={e => onChange(e.target.value)}/><code>{theme.toUpperCase()}</code></label></div><div className="settings-panel"><b>便签独立配色</b><p className="page-desc">打开任意桌面便签，点击便签顶部的调色按钮即可单独调整颜色，不影响全局主题。</p></div></div>;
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
  return <div className="simple-page"><div className="eyebrow">YOUR QUICK ACCESS</div><h1>文件与快捷入口<span className="accent">.</span></h1><p className="page-desc">把程序、快捷方式、文件和文件夹拖进 LifeDock。这里保存的是原始路径，不会复制或移动文件。</p><div className="drop-zone"><div className="drop-zone-icon"><FolderOpen size={25}/></div><b>把文件、程序或文件夹拖到这里</b><span>支持 .lnk、.url、.exe，以及常见文档、图片、音频和视频</span><small>拖入后会以图标卡片展示，点击即可使用。</small></div><div className="section-heading"><div><h3>我的文件与应用</h3><p>搜索名称或路径，点击卡片打开</p></div><span className="subtle-pill">{shortcuts.length} 个入口</span></div><div className="search-box file-search"><Search size={15}/><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="搜索文件、应用或文件夹..."/></div><div className="shortcut-grid">{visible.map(item => <div className="shortcut-card file-card" key={item.id}><button className="shortcut-open" onClick={() => onLaunch(item)}><div className="shortcut-icon">{fileGlyph(item.path)}</div><span><b>{item.name}</b><small>{item.path}</small></span></button><button className="icon-btn" title="打开所在文件夹" onClick={() => onOpenFolder(item.path)}><FolderOpen size={14}/></button><button className="icon-btn danger-btn" title="移除" onClick={() => onRemove(item.id)}><Trash2 size={14}/></button></div>)}{visible.length === 0 && <div className="empty-card"><FolderOpen size={20}/><span>{filter ? "没有找到匹配的文件。" : "还没有文件或快捷入口。试着拖入一个文件。"}</span></div>}</div><div className="section-heading sticky-list-heading"><div><h3>快速便签</h3><p>随时在桌面创建一张便签</p></div><button className="launch-btn" onClick={onCreateSticky}><Plus size={13}/> 新建便签</button></div></div>;
}

function WebsitesPage({ websites, onSave, onOpen, onRemove }: { websites: WebsiteItem[]; onSave: (name: string, url: string) => Promise<void>; onOpen: (item: WebsiteItem) => void; onRemove: (id: string) => void }) {
  const [name, setName] = useState(""); const [url, setUrl] = useState("");
  async function add() { if (!url.trim()) return; await onSave(name.trim(), url.trim()); setName(""); setUrl(""); }
  return <div className="simple-page"><div className="eyebrow">YOUR WEB CORNER</div><h1>网站收藏<span className="accent">.</span></h1><p className="page-desc">把常用网站放在这里，点击后会在 LifeDock 的独立网页窗口中打开。</p><div className="website-form"><input value={name} onChange={e=>setName(e.target.value)} placeholder="网站名称，例如：ChatGPT"/><input value={url} onChange={e=>setUrl(e.target.value)} placeholder="网址，例如：https://chatgpt.com"/><button className="primary-btn" onClick={add}><Plus size={14}/> 收藏网站</button></div><div className="website-presets"><button className="website-card featured" onClick={() => { if (!websites.some(w=>w.url.includes("chatgpt.com"))) void onSave("ChatGPT", "https://chatgpt.com"); else { const item=websites.find(w=>w.url.includes("chatgpt.com")); if(item) onOpen(item); } }}><div className="website-icon chatgpt"><MessageCircle size={22}/></div><b>ChatGPT</b><small>添加或打开聊天界面</small></button></div><div className="section-heading"><div><h3>我的收藏</h3><p>网站会在独立窗口中打开，登录状态由网站自身管理</p></div><span className="subtle-pill">{websites.length} 个网站</span></div><div className="website-grid">{websites.map(item=><div className="website-card" key={item.id}><button className="website-open" onClick={()=>onOpen(item)}><div className="website-icon"><Globe size={21}/></div><b>{item.name}</b><small>{item.url}</small></button><button className="icon-btn danger-btn" onClick={()=>onRemove(item.id)} title="移除收藏"><Trash2 size={14}/></button></div>)}{websites.length===0&&<div className="empty-card"><Globe size={20}/><span>还没有收藏网站。可以先添加 ChatGPT 或你常用的网站。</span></div>}</div></div>;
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

function ProjectsPage({ projects, onSave, onDelete }: { projects: Project[]; onSave: (name: string, description: string, id?: string) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | undefined>();
  const [showForm, setShowForm] = useState(false);
  function edit(project: Project) { setEditingId(project.id); setName(project.name); setDescription(project.description); setShowForm(true); }
  async function submit() { if (!name.trim()) return; await onSave(name.trim(), description.trim(), editingId); setName(""); setDescription(""); setEditingId(undefined); setShowForm(false); }
  return <div className="simple-page"><div className="eyebrow">YOUR PROJECTS</div><div className="page-title-row"><div><h1>项目空间<span className="accent">.</span></h1><p className="page-desc">每个项目都拥有自己的名字、简介和独立空间。先把正在探索的事情收纳起来。</p></div><button className="primary-btn" onClick={() => { setEditingId(undefined); setName(""); setDescription(""); setShowForm(v => !v); }}><Plus size={15}/> 新建项目</button></div>
    {showForm && <div className="project-form"><div className="form-heading"><b>{editingId ? "编辑项目" : "创建一个项目"}</b><button className="icon-btn" onClick={() => setShowForm(false)}><X size={15}/></button></div><input value={name} onChange={e => setName(e.target.value)} placeholder="项目名称，例如：LifeDock" maxLength={80}/><textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="简单描述这个项目，想做什么、正在探索什么……" rows={3}/><div className="form-actions"><button className="secondary-btn" onClick={() => setShowForm(false)}>取消</button><button className="primary-btn" onClick={submit}><Save size={14}/> 保存项目</button></div></div>}
    <div className="project-grid">{projects.map(p => <div className="project-card" key={p.id}><div className="project-card-icon"><FolderKanban size={19}/></div><div className="project-card-main"><b>{p.name}</b><p>{p.description || "还没有项目描述。"}</p><small>更新于 {new Date(p.updated_at).toLocaleString("zh-CN")}</small></div><div className="project-actions"><button className="icon-btn" title="编辑" onClick={() => edit(p)}><Pencil size={14}/></button><button className="icon-btn danger-btn" title="删除" onClick={() => { if (window.confirm(`确定删除项目「${p.name}」吗？`)) void onDelete(p.id); }}><Trash2 size={14}/></button></div></div>)}{projects.length === 0 && <div className="empty-card"><FolderKanban size={21}/><span>这里还空着。创建第一个项目，把你的探索放进来。</span></div>}</div>
  </div>;
}

function ProjectCard({ project, onOpen }: { project: Project; onOpen: () => void }) { return <button className="project-card home-project" onClick={onOpen}><div className="project-card-icon"><FolderKanban size={18}/></div><div className="project-card-main"><b>{project.name}</b><p>{project.description || "尚未添加描述"}</p></div><ChevronRight size={15}/></button>; }

function PagePlaceholder({ icon, title, desc, chips }: { icon: ReactNode; title: string; desc: string; chips: string[] }) {
  return <div className="simple-page"><div className="placeholder-icon">{icon}</div><div className="eyebrow">LIFEDOCK MODULE</div><h1>{title}<span className="accent">.</span></h1><p className="page-desc">{desc}</p><div className="placeholder-panel"><b>模块框架已预留</b><p>当前版本优先完善窗口系统、桌面组件和项目管理。后续根据你的试用反馈继续扩展。</p><div className="chip-row">{chips.map(c => <span className="feature-chip" key={c}>{c}</span>)}</div></div></div>;
}

function WidgetHeader({ icon, title }: { icon: ReactNode; title: string }) {
  return <div className="widget-top" onMouseDown={drag} data-tauri-drag-region><span>{icon}{title}</span><button className="widget-close" onClick={() => getCurrentWindow().hide()} title="隐藏组件"><X size={14}/></button></div>;
}

function ClockWidget({ clock }: { clock: Date }) {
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
