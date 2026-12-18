import { useState } from "react";
import {
  AppWindow, Search, Plus, Sparkles, StickyNote, Monitor, Trash2, Palette,
  Folder, FolderOpen, FileText, FileImage, FileAudio, FileVideo, File, Globe,
  MessageCircle, Sun, Moon, Image as ImageIcon
} from "lucide-react";
import { compressCanvasImage } from "../canvas/imageImport";
import { fileGlyph } from "../files/fileIcons";

type ShortcutItem = { id: string; name: string; path: string; added_at: string };
type WebsiteItem = { id: string; name: string; url: string; added_at: string };

const themePresets = [
  { name: "紫雾", color: "#9b8cff" }, { name: "海盐蓝", color: "#68a9ff" },
  { name: "薄荷", color: "#58c7a5" }, { name: "琥珀", color: "#e6a64e" },
  { name: "玫瑰", color: "#e879a8" }, { name: "冰川青", color: "#55c5d8" },
];

export function ThemeSettings({ theme, onChange, mode, onModeChange, wallpaper, onWallpaperChange, opacity, onOpacityChange, radius, onRadiusChange, shadow, onShadowChange, updateMessage, updateBusy, hasUpdate, onCheckUpdates, onInstallUpdate }: { theme: string; onChange: (v: string) => void; mode: string; onModeChange: (v: string) => void; wallpaper: string; onWallpaperChange: (v: string) => void; opacity: number; onOpacityChange: (v: number) => void; radius: number; onRadiusChange: (v: number) => void; shadow: number; onShadowChange: (v: number) => void; updateMessage: string; updateBusy: boolean; hasUpdate: boolean; onCheckUpdates: () => void; onInstallUpdate: () => void }) {
  return <div className="simple-page"><div className="eyebrow">MAKE IT YOURS</div><h1>外观与主题<span className="accent">.</span></h1><p className="page-desc">全局主题控制主界面；桌面便签仍可单独选择自己的颜色。</p><div className="settings-panel"><div className="settings-panel-heading"><Sparkles size={17}/><b>软件更新</b><span>安全签名验证</span></div><p className="page-desc">{updateMessage}</p><div className="mode-switch"><button onClick={onCheckUpdates} disabled={updateBusy}>{updateBusy ? "请稍候……" : "检查更新"}</button>{hasUpdate && <button className="selected" onClick={onInstallUpdate} disabled={updateBusy}>下载并安装</button>}</div><p className="page-desc">更新包会先验证发布签名，再交由 Windows 安装。请只安装来自 LifeDock 官方仓库的版本。</p></div><div className="settings-panel"><div className="settings-panel-heading"><Palette size={17}/><b>界面模式</b><span>全局外观</span></div><div className="mode-switch"><button className={mode === "dark" ? "selected" : ""} onClick={() => onModeChange("dark")}><Moon size={16}/> 深色模式</button><button className={mode === "light" ? "selected" : ""} onClick={() => onModeChange("light")}><Sun size={16}/> 浅色模式</button><button className={mode === "system" ? "selected" : ""} onClick={() => onModeChange("system")}><Monitor size={16}/> 跟随系统</button></div></div><div className="settings-panel"><div className="settings-panel-heading"><Palette size={17}/><b>强调色</b><span>当前颜色</span><i className="theme-preview-dot" style={{ background: theme }}/></div><div className="theme-swatches">{themePresets.map(p => <button key={p.color} className={`theme-swatch ${theme.toLowerCase() === p.color ? "selected" : ""}`} onClick={() => onChange(p.color)} title={p.name}><i style={{ background: p.color }}/><span>{p.name}</span></button>)}</div><label className="custom-color-row"><span>自定义颜色</span><input type="color" value={theme} onChange={e => onChange(e.target.value)}/><code>{theme.toUpperCase()}</code></label></div><div className="settings-panel"><div className="settings-panel-heading"><ImageIcon size={17}/><b>桌面背景与材质</b><span>个性化</span></div><label className="wallpaper-input"><span>壁纸图片 URL</span><input value={wallpaper.startsWith("data:image/") ? "" : wallpaper} onChange={e => onWallpaperChange(e.target.value)} placeholder="粘贴图片地址，留空恢复默认背景"/></label><div className="wallpaper-upload-row"><label className="secondary-btn"><ImageIcon size={14}/> 上传本地壁纸<input type="file" accept="image/*" hidden onChange={async e => { const file = e.target.files?.[0]; if (file) { try { onWallpaperChange(await compressCanvasImage(file)); } catch (error) { window.alert(error instanceof Error ? error.message : "壁纸导入失败"); } } e.currentTarget.value = ""; }}/></label>{wallpaper.startsWith("data:image/") && <button className="secondary-btn" onClick={() => onWallpaperChange("")}>移除本地壁纸</button>}</div><div className="range-setting"><span>面板透明度 <b>{opacity}%</b></span><input type="range" min="65" max="100" value={opacity} onChange={e => onOpacityChange(Number(e.target.value))}/></div><div className="range-setting"><span>圆角大小 <b>{radius}px</b></span><input type="range" min="8" max="32" value={radius} onChange={e => onRadiusChange(Number(e.target.value))}/></div><div className="range-setting"><span>阴影强度 <b>{shadow}%</b></span><input type="range" min="0" max="100" value={shadow} onChange={e => onShadowChange(Number(e.target.value))}/></div></div><div className="settings-panel"><b>便签独立配色</b><p className="page-desc">打开任意桌面便签，点击便签顶部的调色按钮即可单独调整颜色，不影响全局主题。</p></div></div>;
}

export function ToolboxPage({ shortcuts, onLaunch, onRemove, onOpenFolder, onCreateSticky }: { shortcuts: ShortcutItem[]; onLaunch: (item: ShortcutItem) => void; onRemove: (id: string) => void; onOpenFolder: (path: string) => void; onCreateSticky: () => void }) {
  const [filter, setFilter] = useState("");
  const visible = shortcuts.filter(item => `${item.name} ${item.path}`.toLowerCase().includes(filter.toLowerCase()));
  const groups = new Map<string, ShortcutItem[]>();
  visible.forEach(item => {
    const parts = item.path.replace(/\\/g, "/").split("/");
    const group = parts.length > 1 ? parts[parts.length - 2] : "快速访问";
    groups.set(group || "快速访问", [...(groups.get(group || "快速访问") || []), item]);
  });
  return <div className="simple-page launcher-page">
    <div className="eyebrow">YOUR PERSONAL LAUNCHER</div><h1>应用与文件夹<span className="accent">.</span></h1>
    <p className="page-desc">像手机桌面一样收纳常用应用。点击应用头像即可直接启动，不必打开详情页。</p>
    <div className="launcher-toolbar"><div className="search-box file-search"><Search size={15}/><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="搜索应用、文件或文件夹..."/></div><span className="subtle-pill">{shortcuts.length} 个入口</span></div>
    <div className="drop-zone launcher-drop"><div className="drop-zone-icon"><Folder size={25}/></div><b>把应用、快捷方式或文件拖到这里</b><span>LifeDock 会按所在文件夹自动分组</span></div>
    <div className="launcher-folders">{Array.from(groups.entries()).map(([group, items], index) => <section className="launcher-folder" key={group}><div className="launcher-folder-head"><div className="launcher-folder-icon"><Folder size={18}/></div><div><b>{group}</b><small>{items.length} 个项目</small></div></div><div className="launcher-app-grid">{items.map((item, i) => <div className="launcher-app" key={item.id}><button className={`app-avatar app-avatar-${(i + index) % 6}`} title={`打开 ${item.name}`} onClick={() => onLaunch(item)}>{fileGlyph(item.path)}</button><b title={item.name}>{item.name}</b><div className="launcher-app-actions"><button title="打开所在文件夹" onClick={() => onOpenFolder(item.path)}><FolderOpen size={12}/></button><button title="移除入口" onClick={() => onRemove(item.id)}><Trash2 size={12}/></button></div></div>)}</div></section>)}
      {visible.length === 0 && <div className="empty-card"><FolderOpen size={20}/><span>{filter ? "没有找到匹配的项目。" : "还没有应用或文件。把常用程序拖进上方区域，开始建立你的桌面文件夹。"}</span></div>}
    </div>
    <div className="section-heading sticky-list-heading"><div><h3>快速便签</h3><p>随时在桌面创建一张便签</p></div><button className="launch-btn" onClick={onCreateSticky}><Plus size={13}/> 新建便签</button></div>
  </div>;
}

export function WebsitesPage({ websites, onSave, onOpen, onRemove }: { websites: WebsiteItem[]; onSave: (name: string, url: string) => Promise<void>; onOpen: (item: WebsiteItem) => void; onRemove: (id: string) => void }) {
  const [name, setName] = useState(""); const [url, setUrl] = useState("");
  async function add() { if (!url.trim()) return; await onSave(name.trim(), url.trim()); setName(""); setUrl(""); }
  return <div className="simple-page"><div className="eyebrow">YOUR WEB CORNER</div><h1>网站收藏<span className="accent">.</span></h1><p className="page-desc">把常用网站放在这里，点击后会交给 Windows 默认浏览器打开，沿用浏览器现有登录状态。</p><div className="website-form"><input value={name} onChange={e=>setName(e.target.value)} placeholder="网站名称，例如：ChatGPT"/><input value={url} onChange={e=>setUrl(e.target.value)} placeholder="网址，例如：https://chatgpt.com"/><button className="primary-btn" onClick={add}><Plus size={14}/> 收藏网站</button></div><div className="website-presets"><button className="website-card featured" onClick={() => { if (!websites.some(w=>w.url.includes("chatgpt.com"))) void onSave("ChatGPT", "https://chatgpt.com"); else { const item=websites.find(w=>w.url.includes("chatgpt.com")); if(item) onOpen(item); } }}><div className="website-icon chatgpt"><MessageCircle size={22}/></div><b>ChatGPT</b><small>添加或打开聊天界面</small></button></div><div className="section-heading"><div><h3>我的收藏</h3><p>网站会在系统默认浏览器中打开，沿用浏览器原有登录状态</p></div><span className="subtle-pill">{websites.length} 个网站</span></div><div className="website-grid">{websites.map(item=><div className="website-card" key={item.id}><button className="website-open" onClick={()=>onOpen(item)}><div className="website-icon"><Globe size={21}/></div><b>{item.name}</b><small>{item.url}</small></button><button className="icon-btn danger-btn" onClick={()=>onRemove(item.id)} title="移除收藏"><Trash2 size={14}/></button></div>)}{websites.length===0&&<div className="empty-card"><Globe size={20}/><span>还没有收藏网站。可以先添加 ChatGPT 或你常用的网站。</span></div>}</div></div>;
}

