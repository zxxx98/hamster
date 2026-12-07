export type DayPeriod = "morning" | "noon" | "evening";
export function dayPeriod(d = new Date()): DayPeriod {
  const h = d.getHours();
  if (h >= 5 && h < 11) return "morning";
  if (h >= 11 && h < 18) return "noon";
  return "evening";
}
export const periodLabel: Record<DayPeriod, string> = {
  morning: "早",
  noon: "中",
  evening: "晚",
};
export const PENDING_PLACEMENT_ROOM = "待归位";
export type OriginalLocation = {
  room: string;
  place: string;
  zoneName: string;
};

export type Item = {
  id: string;
  name: string;
  room: string;
  place: string;
  zoneId?: string;
  zoneName?: string;
  pendingLocation?: OriginalLocation;
  quantity: number;
  unit: string;
  min: number;
  expiry: string;
  kind: string;
  tags?: string[];
  note?: string;
  icon?: string;
  imageAssetId: string;
  imageUrl: string;
  barcode: string;
  updated: number;
  deleted?: boolean;
  serverSeq?: number;
  dirty?: boolean;
};
export type UnitRenameOp = {
  room: string;
  from: string;
  to: string;
};
export type SpaceRecord = {
  name: string;
  places: string[];
  sortOrder: number;
  updated: number;
  deleted?: boolean;
  serverSeq?: number;
  dirty?: boolean;
};
export type PresetTagRecord = {
  name: string;
  sortOrder: number;
  updated: number;
  deleted?: boolean;
  serverSeq?: number;
  dirty?: boolean;
};
export type AssetRecord = {
  assetId: string;
  mime: string;
  byteSize: number;
  localUri: string;
  uploaded: boolean;
  createdAt: number;
};
export type BarcodeProvider = "open" | "mxnzp" | "custom";
export const barcodeProviderLabel: Record<BarcodeProvider, string> = {
  open: "开源商品库（免配置）",
  mxnzp: "MXNZP（国内免费）",
  custom: "自定义接口",
};
export type Settings = {
  notify: boolean;
  days: number;
  aiUrl: string;
  aiKey: string;
  model: string;
  barcodeProvider: BarcodeProvider;
  barcodeAppId: string;
  barcodeKey: string;
  barcodeUrl: string;
  autoUpdate: boolean;
  updateMirror: string;
  skippedVersion: string;
};
export const defaultSpacePlaces: Record<string, string[]> = {
  厨房: ["冰箱冷藏层", "调味品柜", "水槽下柜"],
  卫生间: ["洗手台下", "洗衣机旁"],
  客厅: ["电视柜下层", "电视柜抽屉"],
  卧室: ["床头柜", "药箱"],
  储藏室: ["置物架上层"],
  玄关: ["鞋柜抽屉"],
};
export function normalizePlaces(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [
    ...new Set(
      raw
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
}
export const defaults: Settings = {
  notify: false,
  days: 7,
  aiUrl: "https://api.openai.com/v1",
  aiKey: "",
  model: "gpt-4o-mini",
  barcodeProvider: "open",
  barcodeAppId: "",
  barcodeKey: "",
  barcodeUrl: "",
  autoUpdate: true,
  updateMirror: "",
  skippedVersion: "",
};
const validBarcodeProviders: BarcodeProvider[] = ["open", "mxnzp", "custom"];
export function hasDomesticBarcodeConfig(
  s: Pick<
    Settings,
    "barcodeProvider" | "barcodeAppId" | "barcodeKey" | "barcodeUrl"
  >,
): boolean {
  if (s.barcodeProvider === "mxnzp") {
    return Boolean(s.barcodeAppId.trim() && s.barcodeKey.trim());
  }
  if (s.barcodeProvider === "custom") {
    return s.barcodeUrl.trim().startsWith("https://");
  }
  return false;
}
export function sanitizeBarcodeSettings(s: Settings): Settings {
  const barcodeProvider: BarcodeProvider = validBarcodeProviders.includes(
    s.barcodeProvider,
  )
    ? s.barcodeProvider
    : "open";
  const barcodeAppId =
    typeof s.barcodeAppId === "string" ? s.barcodeAppId.trim() : "";
  const barcodeKey =
    typeof s.barcodeKey === "string" ? s.barcodeKey.trim() : "";
  const barcodeUrl =
    typeof s.barcodeUrl === "string" ? s.barcodeUrl.trim() : "";
  if (barcodeProvider === "open") {
    return {
      ...s,
      barcodeProvider,
      barcodeAppId: "",
      barcodeKey: "",
      barcodeUrl: "",
    };
  }
  return {
    ...s,
    barcodeProvider,
    barcodeAppId: barcodeProvider === "mxnzp" ? barcodeAppId : "",
    barcodeKey,
    barcodeUrl: barcodeProvider === "custom" ? barcodeUrl : "",
  };
}
export function sanitizeUpdateSettings(s: Settings): Settings {
  const updateMirror =
    typeof s.updateMirror === "string" ? s.updateMirror.trim() : "";
  return {
    ...s,
    autoUpdate: typeof s.autoUpdate === "boolean" ? s.autoUpdate : true,
    updateMirror: updateMirror.startsWith("https://") ? updateMirror : "",
    skippedVersion:
      typeof s.skippedVersion === "string" ? s.skippedVersion.trim() : "",
  };
}
export function sanitizeSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...defaults };
  }
  const r = raw as Record<string, unknown>;
  const days =
    typeof r.days === "number" &&
    Number.isSafeInteger(r.days) &&
    r.days >= 1 &&
    r.days <= 365
      ? r.days
      : defaults.days;
  const aiUrlRaw = typeof r.aiUrl === "string" ? r.aiUrl.trim() : "";
  const base: Settings = {
    notify: typeof r.notify === "boolean" ? r.notify : defaults.notify,
    days,
    aiUrl: aiUrlRaw.startsWith("https://") ? aiUrlRaw : defaults.aiUrl,
    aiKey: typeof r.aiKey === "string" ? r.aiKey.trim() : defaults.aiKey,
    model:
      typeof r.model === "string" && r.model.trim()
        ? r.model.trim()
        : defaults.model,
    barcodeProvider:
      typeof r.barcodeProvider === "string"
        ? (r.barcodeProvider as BarcodeProvider)
        : defaults.barcodeProvider,
    barcodeAppId: typeof r.barcodeAppId === "string" ? r.barcodeAppId : "",
    barcodeKey: typeof r.barcodeKey === "string" ? r.barcodeKey : "",
    barcodeUrl: typeof r.barcodeUrl === "string" ? r.barcodeUrl : "",
    autoUpdate:
      typeof r.autoUpdate === "boolean" ? r.autoUpdate : defaults.autoUpdate,
    updateMirror: typeof r.updateMirror === "string" ? r.updateMirror : "",
    skippedVersion:
      typeof r.skippedVersion === "string" ? r.skippedVersion : "",
  };
  return sanitizeUpdateSettings(sanitizeBarcodeSettings(base));
}
export type ServiceId = "barcode" | "configAI";
export function hasAIConfig(
  s: Pick<Settings, "aiKey" | "model" | "aiUrl">,
): boolean {
  return Boolean(
    s.aiKey?.trim() && s.model?.trim() && s.aiUrl?.trim().startsWith("https://"),
  );
}
export function getServiceSummary(s: Settings) {
  const barcodeReady = hasDomesticBarcodeConfig(s);
  const aiReady = hasAIConfig(s);
  const parts: string[] = [];
  if (barcodeReady) {
    parts.push(s.barcodeProvider === "mxnzp" ? "国内条码库" : "自定义条码库");
  }
  if (aiReady) parts.push("AI 识别");
  const configuredCount = Number(barcodeReady) + Number(aiReady);
  return {
    barcode: {
      ready: barcodeReady,
      status: barcodeReady
        ? s.barcodeProvider === "mxnzp"
          ? "MXNZP"
          : "自定义"
        : "开源库",
      detail: barcodeReady
        ? barcodeProviderLabel[s.barcodeProvider]
        : "开源商品库（免配置）· 可配国内 69 码",
    },
    ai: {
      ready: aiReady,
      status: aiReady ? "已配置" : "未配置",
      detail: aiReady ? s.model.trim() : "配置视觉模型与密钥",
    },
    configuredCount,
    summary: configuredCount
      ? "已配置 " + parts.join(" · ")
      : "条码库与 AI 识别 · 默认基础模式",
  };
}
export const rooms = ["厨房", "卫生间", "客厅", "卧室", "储藏室", "玄关"];
export const MAX_TAG_LENGTH = 16;
export const MAX_ITEM_TAGS = 8;
export const defaultPresetTags = [
  "食品",
  "日用",
  "清洁",
  "药品",
  "个护",
  "常备",
  "囤货",
  "应急",
];
export type TagOp =
  | { type: "rename"; from: string; to: string }
  | { type: "delete"; name: string };
export function normalizeTag(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().replace(/^[#＃]+/, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return Array.from(cleaned).slice(0, MAX_TAG_LENGTH).join("").trim();
}
export function normalizeTags(raw: unknown, limit = Infinity): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const clean = normalizeTag(entry);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= limit) break;
  }
  return out;
}
export function getItemTags(item: Pick<Item, "tags">): string[] {
  return normalizeTags(item.tags, MAX_ITEM_TAGS);
}
export function sameTags(a?: string[], b?: string[]): boolean {
  const left = normalizeTags(a, MAX_ITEM_TAGS);
  const right = normalizeTags(b, MAX_ITEM_TAGS);
  return left.length === right.length && left.every((t, i) => t === right[i]);
}
export function applyTagOps(tags: string[] | undefined, ops: TagOp[]): string[] {
  let cur = getItemTags({ tags });
  for (const op of ops) {
    if (op.type === "rename") {
      cur = normalizeTags(
        cur.map((t) => (t === op.from ? op.to : t)),
        MAX_ITEM_TAGS,
      );
    } else {
      cur = cur.filter((t) => t !== op.name);
    }
  }
  return cur;
}
export const MAX_NOTE_LENGTH = 300;
export function normalizeNote(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!cleaned) return "";
  return Array.from(cleaned).slice(0, MAX_NOTE_LENGTH).join("").trim();
}
export function getItemNote(item: Pick<Item, "note">): string {
  return normalizeNote(item.note);
}
export function isMedicineItem(item: Pick<Item, "tags" | "kind">): boolean {
  return (
    getItemTags(item).some((t) =>
      /^(药品|药物|医药|常备药|急救药)$/.test(t),
    ) || item.kind === "med"
  );
}
export const localDate = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export function daysLeft(expiry: string) {
  return expiry
    ? Math.round(
        (Date.parse(expiry + "T12:00:00Z") -
          Date.parse(localDate() + "T12:00:00Z")) /
          86400000,
      )
    : Infinity;
}
export function dueSoon(item: Item, days: number) {
  return item.quantity > 0 && daysLeft(item.expiry) <= days;
}
export function needsStock(item: Item) {
  return item.quantity <= item.min;
}
export const expText = (d: number) =>
  d < 0 ? "已过期 " + -d + " 天" : d === 0 ? "今天到期" : d + " 天后到期";
export function formatItemLocation(
  item: Pick<Item, "room" | "place" | "zoneName">,
): string {
  const room = item.room.trim();
  const place = item.place.trim();
  const zoneName = (item.zoneName || "").trim();
  if (!place) return room;
  if (!zoneName) return `${room} / ${place}`;
  return `${room} / ${place} · ${zoneName}`;
}

export function normalizeOriginalLocation(raw: unknown): OriginalLocation | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const location = raw as Partial<Record<keyof OriginalLocation, unknown>>;
  if (typeof location.room !== "string" || !location.room.trim()) return undefined;
  return {
    room: location.room.trim(),
    place: typeof location.place === "string" ? location.place.trim() : "",
    zoneName: typeof location.zoneName === "string" ? location.zoneName.trim() : "",
  };
}
export const newItem = (
  defaultRoom = "厨房",
  preset?: { place?: string; zoneId?: string; zoneName?: string },
): Item => ({
  id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
  name: "",
  room: defaultRoom,
  place: preset?.place || "",
  zoneId: preset?.zoneId || "",
  zoneName: preset?.zoneName || "",
  quantity: 1,
  unit: "件",
  min: 0,
  expiry: "",
  kind: "box",
  tags: [],
  note: "",
  icon: "",
  imageAssetId: "",
  imageUrl: "",
  barcode: "",
  updated: Date.now(),
  serverSeq: 0,
  dirty: true,
});
export function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(s + "T12:00:00Z");
  return !isNaN(+date) && date.toISOString().slice(0, 10) === s;
}
export function isValidAssetId(x: unknown): x is string {
  return typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
}
export function isValidHttpsUrl(x: unknown): x is string {
  return typeof x === "string" && x.startsWith("https://");
}
export function validateItem(x: unknown): x is Item {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const r = x as Record<string, unknown>;
  return (
    [
      "id",
      "name",
      "room",
      "place",
      "unit",
      "expiry",
      "kind",
      "barcode",
      "imageAssetId",
      "imageUrl",
    ].every((k) => typeof r[k] === "string") &&
    Number.isSafeInteger(r.quantity) &&
    (r.quantity as number) >= 0 &&
    Number.isSafeInteger(r.min) &&
    (r.min as number) >= 0 &&
    Number.isFinite(r.updated) &&
    (!r.expiry || validDate(r.expiry as string)) &&
    (!r.imageAssetId || isValidAssetId(r.imageAssetId)) &&
    (!r.imageUrl || isValidHttpsUrl(r.imageUrl)) &&
    (!("icon" in r) || r.icon === undefined || typeof r.icon === "string") &&
    (!("zoneId" in r) || r.zoneId === undefined || typeof r.zoneId === "string") &&
    (!("zoneName" in r) ||
      r.zoneName === undefined ||
      typeof r.zoneName === "string") &&
    (!("note" in r) || r.note === undefined || typeof r.note === "string") &&
    (!("tags" in r) ||
      r.tags === undefined ||
      (Array.isArray(r.tags) &&
        r.tags.every((t: unknown) => typeof t === "string"))) &&
    (!("deleted" in r) || typeof r.deleted === "boolean") &&
    (!("serverSeq" in r) ||
      r.serverSeq === undefined ||
      (Number.isSafeInteger(r.serverSeq) && (r.serverSeq as number) >= 0)) &&
    (!("dirty" in r) || typeof r.dirty === "boolean")
  );
}
export function validateSpaceRecord(x: unknown): x is SpaceRecord {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.name === "string" &&
    r.name.trim().length > 0 &&
    Array.isArray(r.places) &&
    r.places.every((p: unknown) => typeof p === "string") &&
    Number.isSafeInteger(r.sortOrder) &&
    (r.sortOrder as number) >= 0 &&
    Number.isFinite(r.updated) &&
    (!("deleted" in r) || typeof r.deleted === "boolean") &&
    (!("serverSeq" in r) ||
      r.serverSeq === undefined ||
      (Number.isSafeInteger(r.serverSeq) && (r.serverSeq as number) >= 0)) &&
    (!("dirty" in r) || typeof r.dirty === "boolean")
  );
}
export function validatePresetTagRecord(x: unknown): x is PresetTagRecord {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.name === "string" &&
    r.name.trim().length > 0 &&
    Number.isSafeInteger(r.sortOrder) &&
    (r.sortOrder as number) >= 0 &&
    Number.isFinite(r.updated) &&
    (!("deleted" in r) || typeof r.deleted === "boolean") &&
    (!("serverSeq" in r) ||
      r.serverSeq === undefined ||
      (Number.isSafeInteger(r.serverSeq) && (r.serverSeq as number) >= 0)) &&
    (!("dirty" in r) || typeof r.dirty === "boolean")
  );
}
export function spacesToMap(spaces: SpaceRecord[]): Record<string, string[]> {
  const sorted = [...spaces]
    .filter((s) => !s.deleted)
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN"),
    );
  const out: Record<string, string[]> = {};
  for (const s of sorted) {
    out[s.name] = [...s.places];
  }
  return out;
}
export function presetTagsToList(tags: PresetTagRecord[]): string[] {
  const sorted = [...tags]
    .filter((t) => !t.deleted)
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN"),
    );
  return normalizeTags(sorted.map((t) => t.name));
}
