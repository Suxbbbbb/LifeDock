/** Domain model for the Home canvas. Kept independent from React and Tauri. */
export const CANVAS_SCHEMA_VERSION = 3;

export type CanvasCard = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  visible: boolean;
  z?: number;
  kind?: "widget" | "image";
  imageSrc?: string;
  title?: string;
};

export type CanvasLayoutEnvelope = {
  schemaVersion: number;
  cards: CanvasCard[];
  savedAt?: string;
};

export const defaultCanvas: CanvasCard[] = [
  { id: "welcome", x: 20, y: 20, w: 380, h: 205, visible: true, z: 1 },
  { id: "clock", x: 420, y: 20, w: 220, h: 205, visible: true, z: 2 },
  { id: "projects", x: 660, y: 20, w: 220, h: 290, visible: true, z: 3 },
  { id: "idea", x: 20, y: 245, w: 340, h: 260, visible: true, z: 4 },
  { id: "apps", x: 380, y: 245, w: 260, h: 340, visible: true, z: 5 },
  { id: "notes", x: 660, y: 330, w: 220, h: 320, visible: true, z: 6 },
];

const finite = (candidate: unknown, fallback: number, min: number, max: number) =>
  typeof candidate === "number" && Number.isFinite(candidate)
    ? Math.min(max, Math.max(min, candidate))
    : fallback;

/** Accepts legacy arrays and the current versioned envelope. Unknown card IDs are ignored. */
export function normalizeCanvasLayout(value: unknown): CanvasCard[] {
  const candidate = value && typeof value === "object" && !Array.isArray(value)
    ? (value as Partial<CanvasLayoutEnvelope>).cards
    : value;
  const source = Array.isArray(candidate) ? candidate : [];
  const cards = defaultCanvas.map(base => {
    const saved = source.find((item): item is Partial<CanvasCard> =>
      !!item && typeof item === "object" && (item as { id?: unknown }).id === base.id,
    );
    if (!saved) return { ...base };
    return {
      ...base,
      x: finite(saved.x, base.x, 0, 100000),
      y: finite(saved.y, base.y, 0, 100000),
      w: finite(saved.w, base.w, 220, 2400),
      h: finite(saved.h, base.h, 140, 2400),
      visible: typeof saved.visible === "boolean" ? saved.visible : base.visible,
      z: finite(saved.z, base.z || 1, 1, 10000),
    };
  });
  const seenImageIds = new Set<string>();
  const customImages = source
    .filter((item): item is Partial<CanvasCard> => !!item && typeof item === "object" && (item as { kind?: unknown }).kind === "image")
    .filter(item => {
      if (typeof item.id !== "string" || !/^image-[a-zA-Z0-9_-]{1,100}$/.test(item.id) || seenImageIds.has(item.id)) return false;
      if (typeof item.imageSrc !== "string" || !/^data:image\/(?:webp|png|jpeg|gif|bmp);base64,/i.test(item.imageSrc) || item.imageSrc.length > 1_200_000) return false;
      seenImageIds.add(item.id);
      return true;
    })
    .slice(0, 12)
    .map((item, index): CanvasCard => ({
      id: item.id!, kind: "image", imageSrc: item.imageSrc!, title: typeof item.title === "string" ? item.title.slice(0, 80) : "桌面图片",
      x: finite(item.x, 80 + index * 24, 0, 100000), y: finite(item.y, 80 + index * 24, 0, 100000),
      w: finite(item.w, 300, 180, 1600), h: finite(item.h, 220, 120, 1200),
      visible: typeof item.visible === "boolean" ? item.visible : true, z: finite(item.z, 20 + index, 1, 10000),
    }));
  return compactCanvasZ([...cards, ...customImages]);
}

export function compactCanvasZ(cards: CanvasCard[]): CanvasCard[] {
  const ordered = [...cards].sort((a, b) => (a.z || 0) - (b.z || 0));
  return ordered.map((card, index) => ({ ...card, z: index + 1 }));
}

export function serializeCanvasLayout(cards: CanvasCard[]): CanvasLayoutEnvelope {
  return {
    schemaVersion: CANVAS_SCHEMA_VERSION,
    cards: normalizeCanvasLayout(cards),
    savedAt: new Date().toISOString(),
  };
}

export function getNextCanvasZ(cards: CanvasCard[]): { cards: CanvasCard[]; nextZ: number } {
  const highest = Math.max(1, ...cards.map(card => card.z || 0));
  const normalized = highest >= 9000 ? compactCanvasZ(cards) : cards;
  return { cards: normalized, nextZ: Math.max(1, ...normalized.map(card => card.z || 0)) + 1 };
}
