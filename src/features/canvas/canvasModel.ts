/** Pure canvas domain model. Keep persistence compatibility here, outside React. */
export const CANVAS_SCHEMA_VERSION = 3;

export type CanvasItem = { id: string; name: string; target: string };
export type CanvasCard = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
  z?: number;
  kind?: "widget" | "image" | "folder" | "websites";
  items?: CanvasItem[];
  imageSrc?: string;
  title?: string;
  color?: string;
};
export type CanvasLayoutEnvelope = {
  schemaVersion: number;
  cards: CanvasCard[];
  savedAt?: string;
};

type PartialCard = Partial<CanvasCard> & { id?: unknown; kind?: unknown };

export const defaultCanvas: CanvasCard[] = [
  { id: "welcome", x: 20, y: 20, w: 380, h: 205, visible: true, z: 1 },
  { id: "clock", x: 420, y: 20, w: 220, h: 205, visible: true, z: 2 },
  { id: "projects", x: 660, y: 20, w: 220, h: 290, visible: true, z: 3 },
  { id: "idea", x: 20, y: 245, w: 340, h: 260, visible: true, z: 4 },
  { id: "apps", x: 380, y: 245, w: 260, h: 340, visible: true, z: 5 },
  { id: "notes", x: 660, y: 330, w: 220, h: 320, visible: true, z: 6 },
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
const finite = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
const safeColor = (value: unknown) => isHexColor(value) ? value : undefined;
const safeTitle = (value: unknown, fallback: string, max = 60) =>
  typeof value === "string" ? value.slice(0, max) : fallback;

function normalizeItems(value: unknown): CanvasItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is Record<string, unknown> =>
    isRecord(entry) && typeof entry.id === "string" &&
    typeof entry.name === "string" && typeof entry.target === "string",
  ).slice(0, 100).map(entry => ({
    id: (entry.id as string).slice(0, 80),
    name: (entry.name as string).slice(0, 80),
    target: (entry.target as string).slice(0, 2048),
  }));
}

function normalizePosition(item: PartialCard, fallback: { x: number; y: number; w: number; h: number; z: number }): Pick<CanvasCard, "x" | "y" | "w" | "h" | "z" | "visible" | "color"> {
  return {
    x: finite(item.x, fallback.x, 0, 100000),
    y: finite(item.y, fallback.y, 0, 100000),
    w: finite(item.w, fallback.w, 180, 2400),
    h: finite(item.h, fallback.h, 120, 2400),
    z: finite(item.z, fallback.z, 1, 10000),
    visible: typeof item.visible === "boolean" ? item.visible : true,
    color: safeColor(item.color),
  };
}

/** Accept legacy arrays and versioned envelopes; reject malformed or duplicate custom IDs. */
export function normalizeCanvasLayout(value: unknown): CanvasCard[] {
  const candidate = isRecord(value) ? value.cards : value;
  const source: PartialCard[] = Array.isArray(candidate) ? candidate.filter(isRecord) as PartialCard[] : [];
  const byId = new Map<string, PartialCard>();
  for (const item of source) if (typeof item.id === "string" && !byId.has(item.id)) byId.set(item.id, item);

  const builtIns = defaultCanvas.map(base => {
    const saved = byId.get(base.id);
    if (!saved) return { ...base };
    return {
      ...base,
      ...normalizePosition(saved, { x: base.x, y: base.y, w: base.w, h: base.h, z: base.z || 1 }),
      visible: typeof saved.visible === "boolean" ? saved.visible : base.visible,
    };
  });

  const custom: CanvasCard[] = [];
  const imageIds = new Set<string>();
  for (const item of source) {
    if (typeof item.id !== "string") continue;
    const index = custom.length;
    if (item.kind === "folder" || item.kind === "websites") {
      if (!/^custom-(folder|websites)-[\w-]{1,100}$/.test(item.id) || byId.get(item.id) !== item) continue;
      custom.push({
        id: item.id, kind: item.kind,
        title: safeTitle(item.title, item.kind === "folder" ? "文件夹" : "网站收藏"),
        items: normalizeItems(item.items),
        ...normalizePosition(item, { x: 100 + index * 28, y: 100 + index * 28, w: 280, h: 250, z: 30 + index }),
      });
      continue;
    }
    if (item.kind !== "image" || !/^image-[\w-]{1,100}$/.test(item.id) || imageIds.has(item.id)) continue;
    if (typeof item.imageSrc !== "string" || !/^data:image\/(?:webp|png|jpeg|gif|bmp);base64,/i.test(item.imageSrc) || item.imageSrc.length > 1_200_000) continue;
    imageIds.add(item.id);
    custom.push({
      id: item.id, kind: "image", imageSrc: item.imageSrc,
      title: safeTitle(item.title, "桌面图片", 80),
      ...normalizePosition(item, { x: 80 + index * 24, y: 80 + index * 24, w: 300, h: 220, z: 20 + index }),
    });
  }
  return compactCanvasZ([...builtIns, ...custom]);
}

export function compactCanvasZ(cards: CanvasCard[]): CanvasCard[] {
  return [...cards]
    .sort((a, b) => (a.z || 0) - (b.z || 0))
    .map((card, index) => ({ ...card, z: index + 1 }));
}

export function serializeCanvasLayout(cards: CanvasCard[]): CanvasLayoutEnvelope {
  return { schemaVersion: CANVAS_SCHEMA_VERSION, cards: normalizeCanvasLayout(cards), savedAt: new Date().toISOString() };
}

export function getNextCanvasZ(cards: CanvasCard[]): { cards: CanvasCard[]; nextZ: number } {
  const highest = Math.max(1, ...cards.map(card => card.z || 0));
  const normalized = highest >= 9000 ? compactCanvasZ(cards) : cards;
  return { cards: normalized, nextZ: Math.max(1, ...normalized.map(card => card.z || 0)) + 1 };
}
