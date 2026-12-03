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
export type Item = {
  id: string;
  name: string;
  room: string;
  place: string;
  quantity: number;
  unit: string;
  min: number;
  expiry: string;
  kind: string;
  tags?: string[];
  note?: string;
  icon?: string;
  image?: string;
  barcode: string;
  updated: number;
  deleted?: boolean;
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
  syncType: "WebDAV" | "R2";
  url: string;
  username: string;
  password: string;
  access: string;
  secret: string;
  aiUrl: string;
  aiKey: string;
  model: string;
  lastSync: string;
  autoSync: boolean;
  spacePlaces: Record<string, string[]>;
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
export function normalizeSpacePlaces(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return Object.fromEntries(
      Object.entries(defaultSpacePlaces).map(([k, v]) => [k, [...v]]),
    );
  }
  const out: Record<string, string[]> = {};
  for (const [rawKey, rawVal] of Object.entries(raw)) {
    const key = rawKey.trim();
    if (!key) continue;
    const list = Array.isArray(rawVal)
      ? [
          ...new Set(
            rawVal
              .filter((x): x is string => typeof x === "string")
              .map((x) => x.trim())
              .filter(Boolean),
          ),
        ]
      : [];
    out[key] = list;
  }
  if (!Object.keys(out).length) {
    return Object.fromEntries(
      Object.entries(defaultSpacePlaces).map(([k, v]) => [k, [...v]]),
    );
  }
  return out;
}
export const defaults: Settings = {
  notify: false,
  days: 7,
  syncType: "WebDAV",
  url: "",
  username: "",
  password: "",
  access: "",
  secret: "",
  aiUrl: "https://api.openai.com/v1",
  aiKey: "",
  model: "gpt-4o-mini",
  lastSync: "",
  autoSync: false,
  spacePlaces: defaultSpacePlaces,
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
export function hasSyncConfig(
  s: Pick<Settings, "syncType" | "url" | "access" | "secret">,
): boolean {
  if (!s.url.trim().startsWith("https://")) return false;
  return s.syncType === "R2"
    ? Boolean(s.access.trim() && s.secret.trim())
    : true;
}
export function sanitizeSyncSettings(s: Settings): Settings {
  const cleaned: Settings =
    s.syncType === "WebDAV"
      ? {
          ...s,
          url: s.url.trim(),
          username: s.username.trim(),
          access: "",
          secret: "",
        }
      : {
          ...s,
          url: s.url.trim(),
          access: s.access.trim(),
          username: "",
          password: "",
        };
  if (!hasSyncConfig(cleaned)) {
    return { ...cleaned, autoSync: false };
  }
  return cleaned;
}
export type ServiceId = "sync" | "barcode" | "configAI";
export function hasAIConfig(
  s: Pick<Settings, "aiKey" | "model" | "aiUrl">,
): boolean {
  return Boolean(
    s.aiKey?.trim() && s.model?.trim() && s.aiUrl?.trim().startsWith("https://"),
  );
}
export function getServiceSummary(s: Settings) {
  const syncReady = hasSyncConfig(s);
  const barcodeReady = hasDomesticBarcodeConfig(s);
  const aiReady = hasAIConfig(s);
  const parts: string[] = [];
  if (syncReady) parts.push(s.autoSync ? "自动同步" : "手动同步");
  if (barcodeReady) {
    parts.push(s.barcodeProvider === "mxnzp" ? "国内条码库" : "自定义条码库");
  }
  if (aiReady) parts.push("AI 识别");
  const configuredCount =
    Number(syncReady) + Number(barcodeReady) + Number(aiReady);
  return {
    sync: {
      ready: syncReady,
      status: syncReady
        ? `${s.syncType} · ${s.autoSync ? "自动" : "手动"}`
        : "未开启",
      detail: syncReady
        ? `${s.syncType} · ${s.autoSync ? "已开启自动同步" : "手动同步"}${s.lastSync ? " · " + s.lastSync : ""}`
        : "WebDAV 或 Cloudflare R2",
    },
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
      : "同步、条码库与 AI 识别 · 默认基础模式",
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
export const newItem = (defaultRoom = "厨房"): Item => ({
  id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
  name: "",
  room: defaultRoom,
  place: "",
  quantity: 1,
  unit: "件",
  min: 0,
  expiry: "",
  kind: "box",
  tags: [],
  note: "",
  icon: "",
  image: "",
  barcode: "",
  updated: Date.now(),
});
export function seed(): Item[] {
  const rows: [
    string,
    string,
    string,
    number,
    string,
    number,
    number,
    string,
    string[],
    string,
  ][] = [
    ["每日鲜牛奶", "厨房", "冰箱冷藏层", 2, "盒", 0, 3, "milk", ["食品", "常备"], "开封后需冷藏并尽快饮用"],
    ["原木抽纸", "客厅", "电视柜下层", 1, "包", 2, 0, "tissue", ["日用", "常备", "囤货"], ""],
    ["特级初榨橄榄油", "厨房", "调味品柜", 1, "瓶", 0, 120, "oil", ["食品"], ""],
    ["燕麦酸奶", "厨房", "冰箱冷藏层", 4, "杯", 0, 5, "milk", ["食品"], ""],
    ["氨基酸洗手液", "卫生间", "洗手台下", 1, "瓶", 1, 0, "soap", ["日用", "清洁"], ""],
    [
      "维生素 C",
      "卧室",
      "床头柜",
      1,
      "瓶",
      0,
      7,
      "med",
      ["药品", "常备"],
      "补充维生素C，辅助缓解感冒期免疫力下降、口腔溃疡；成人每日1片，温水送服",
    ],
    ["厨房纸巾", "厨房", "水槽下柜", 3, "卷", 1, 0, "tissue", ["日用", "清洁"], ""],
    ["换季收纳袋", "储藏室", "置物架上层", 5, "个", 1, 0, "box", ["日用", "换季"], ""],
    ["备用口罩", "玄关", "鞋柜抽屉", 10, "只", 3, 0, "box", ["日用", "应急"], ""],
    ["洗衣液", "卫生间", "洗衣机旁", 2, "瓶", 0, 180, "soap", ["清洁", "囤货"], ""],
    ["碱性电池", "客厅", "电视柜抽屉", 8, "节", 2, 0, "box", ["日用", "应急"], "5号 AA，适用于遥控器、挂钟"],
    [
      "急救敷贴",
      "卧室",
      "药箱",
      9,
      "片",
      2,
      280,
      "med",
      ["药品", "应急"],
      "用于小面积擦伤、割伤、破皮等轻微外伤止血与创面保护；清洁伤口后贴敷，每日更换",
    ],
  ];
  return rows.map(([name, room, place, quantity, unit, min, days, kind, tags, note], i) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return {
      ...newItem(),
      id: "wubu-sample-" + i,
      name,
      room,
      place,
      quantity,
      unit,
      min,
      expiry: days ? localDate(d) : "",
      kind,
      tags,
      note,
      updated: Date.now() - i * 60000,
    };
  });
}
export function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(s + "T12:00:00Z");
  return !isNaN(+date) && date.toISOString().slice(0, 10) === s;
}
export function validateList(x: unknown): x is Item[] {
  return (
    Array.isArray(x) &&
    x.every(
      (r) =>
        r &&
        [
          "id",
          "name",
          "room",
          "place",
          "unit",
          "expiry",
          "kind",
          "barcode",
        ].every((k) => typeof r[k] === "string") &&
        Number.isSafeInteger(r.quantity) &&
        r.quantity >= 0 &&
        Number.isSafeInteger(r.min) &&
        r.min >= 0 &&
        Number.isFinite(r.updated) &&
        (!r.expiry || validDate(r.expiry)) &&
        (!("icon" in r) || typeof r.icon === "string") &&
        (!("note" in r) || r.note === undefined || typeof r.note === "string") &&
        (!("tags" in r) ||
          r.tags === undefined ||
          (Array.isArray(r.tags) &&
            r.tags.every((t: unknown) => typeof t === "string"))) &&
        (!("image" in r) ||
          (typeof r.image === "string" &&
            (!r.image ||
              r.image.startsWith("data:image/") ||
              r.image.startsWith("https://")))) &&
        (!("deleted" in r) || typeof r.deleted === "boolean"),
    )
  );
}
export function merge(local: Item[], remote: Item[]) {
  const byId = new Map(local.map((x) => [x.id, x]));
  for (const r of remote) {
    const l = byId.get(r.id);
    if (!l || r.updated > l.updated) byId.set(r.id, r);
  }
  return [...byId.values()];
}
