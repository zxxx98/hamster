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
  barcode: string;
  updated: number;
  deleted?: boolean;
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
};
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
};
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
export const newItem = (): Item => ({
  id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
  name: "",
  room: "厨房",
  place: "",
  quantity: 1,
  unit: "件",
  min: 0,
  expiry: "",
  kind: "box",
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
