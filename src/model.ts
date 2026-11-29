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
export const rooms = ["厨房", "卫生间", "客厅", "卧室", "储藏室", "玄关"];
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
  ][] = [
    ["每日鲜牛奶", "厨房", "冰箱冷藏层", 2, "盒", 0, 3, "milk"],
    ["原木抽纸", "客厅", "电视柜下层", 1, "包", 2, 0, "tissue"],
    ["特级初榨橄榄油", "厨房", "调味品柜", 1, "瓶", 0, 120, "oil"],
    ["燕麦酸奶", "厨房", "冰箱冷藏层", 4, "杯", 0, 5, "milk"],
    ["氨基酸洗手液", "卫生间", "洗手台下", 1, "瓶", 1, 0, "soap"],
    ["维生素 C", "卧室", "床头柜", 1, "瓶", 0, 7, "med"],
    ["厨房纸巾", "厨房", "水槽下柜", 3, "卷", 1, 0, "tissue"],
    ["换季收纳袋", "储藏室", "置物架上层", 5, "个", 1, 0, "box"],
    ["备用口罩", "玄关", "鞋柜抽屉", 10, "只", 3, 0, "box"],
    ["洗衣液", "卫生间", "洗衣机旁", 2, "瓶", 0, 180, "soap"],
    ["碱性电池", "客厅", "电视柜抽屉", 8, "节", 2, 0, "box"],
    ["急救敷贴", "卧室", "药箱", 9, "片", 2, 280, "med"],
  ];
  return rows.map(([name, room, place, quantity, unit, min, days, kind], i) => {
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
