/** Central registry for built-in canvas widgets. UI and layout management share these IDs. */
export type CanvasWidgetDefinition = {
  id: string;
  title: string;
  description: string;
  detachable: boolean;
};

export const canvasWidgetRegistry: readonly CanvasWidgetDefinition[] = [
  { id: "welcome", title: "欢迎卡片", description: "个人空间介绍与灵感入口", detachable: true },
  { id: "clock", title: "时钟", description: "本地时间与快捷窗口", detachable: true },
  { id: "projects", title: "项目空间", description: "最近项目与项目管理入口", detachable: true },
  { id: "idea", title: "快速灵感", description: "快速记录想法", detachable: true },
  { id: "apps", title: "常用应用", description: "应用和文件快捷启动", detachable: true },
  { id: "notes", title: "最近灵感", description: "最近保存的灵感记录", detachable: true },
];

export function getCanvasCardTitle(id: string, fallback = "桌面组件"): string {
  return canvasWidgetRegistry.find(widget => widget.id === id)?.title || fallback;
}
