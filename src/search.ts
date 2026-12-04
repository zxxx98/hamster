import { Item, getItemNote, getItemTags } from "./model";

export const quickSymptoms = [
  "发烧",
  "感冒",
  "咳嗽",
  "拉肚子",
  "嗓子疼",
  "过敏",
  "胃疼",
  "外伤",
];

const symptomGroups: string[][] = [
  ["发烧", "发热", "退烧", "退热", "解热", "高烧", "低烧"],
  ["头疼", "头痛", "偏头痛", "止痛", "镇痛"],
  ["牙疼", "牙痛", "牙龈肿痛", "止痛", "镇痛"],
  ["痛经", "经痛", "止痛", "镇痛"],
  ["肌肉酸痛", "关节痛", "跌打损伤", "扭伤", "拉伤", "活血化瘀", "消肿止痛"],
  ["感冒", "伤风", "风寒", "风热", "流感", "流行性感冒", "鼻塞", "流涕", "流鼻涕", "打喷嚏"],
  ["流鼻涕", "流涕", "鼻塞", "打喷嚏", "鼻炎", "通鼻"],
  ["咳嗽", "止咳", "化痰", "咳痰", "有痰", "干咳", "支气管"],
  ["嗓子疼", "嗓子痛", "喉咙痛", "喉咙疼", "咽痛", "咽喉痛", "咽喉肿痛", "咽炎", "扁桃体", "声音嘶哑"],
  ["拉肚子", "腹泻", "止泻", "肠胃炎", "急性腹泻", "慢性腹泻", "水样便", "肠炎"],
  ["胃疼", "胃痛", "胃酸", "反酸", "烧心", "胃胀", "胀气", "消化不良", "积食", "胃炎", "胃部不适"],
  ["恶心", "呕吐", "晕车", "晕船", "晕机", "止吐"],
  ["便秘", "排便困难", "通便", "润肠"],
  ["过敏", "抗过敏", "荨麻疹", "湿疹", "皮炎", "瘙痒", "起疹子", "皮疹", "过敏性鼻炎", "红肿痒"],
  ["蚊子咬", "蚊虫叮咬", "虫咬", "止痒", "花露水", "红肿痒", "瘙痒"],
  ["外伤", "擦伤", "割伤", "划伤", "破皮", "伤口", "创面", "止血", "消毒", "消炎", "创可贴", "敷贴"],
  ["烫伤", "烧伤", "晒伤", "起泡"],
  ["口腔溃疡", "口疮", "烂嘴角", "牙龈出血", "口腔炎"],
  ["脚气", "足癣", "真菌", "脱皮", "脚痒"],
  ["眼睛干", "眼干", "干眼", "眼疲劳", "眼涩", "结膜炎", "红眼", "眼红", "滴眼", "眼药水"],
  ["失眠", "助眠", "安神", "睡不着"],
  ["上火", "清热", "解毒", "去火", "降火", "口干舌燥"],
  ["中暑", "防暑", "解暑", "头晕"],
  ["补维", "维生素", "免疫力", "营养补充"],
];

export function expandQueryTerms(rawQuery: string): string[][] {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return tokens.map((tok) => {
    const alts = new Set<string>([tok]);
    if (tok.length >= 2) {
      for (const group of symptomGroups) {
        if (
          group.some(
            (w) => w === tok || w.includes(tok) || (w.length >= 2 && tok.includes(w)),
          )
        ) {
          for (const w of group) alts.add(w);
        }
      }
    }
    return [...alts];
  });
}

export function matchesItemQuery(
  item: Pick<
    Item,
    "name" | "room" | "place" | "zoneName" | "pendingLocation" | "barcode" | "tags" | "note"
  >,
  rawQuery: string,
): { matched: boolean; noteHit: boolean } {
  const termGroups = expandQueryTerms(rawQuery);
  if (!termGroups.length) return { matched: true, noteHit: false };
  const primary = [
    item.name,
    item.room,
    item.place,
    item.zoneName || "",
    item.pendingLocation?.room || "",
    item.pendingLocation?.place || "",
    item.pendingLocation?.zoneName || "",
    item.barcode,
    ...getItemTags(item),
  ].map((s) => s.toLowerCase());
  const note = getItemNote(item).toLowerCase();
  let noteHit = false;
  for (const alts of termGroups) {
    const inPrimary = alts.some((alt) =>
      primary.some((field) => field.includes(alt)),
    );
    const inNote = Boolean(note) && alts.some((alt) => note.includes(alt));
    if (!inPrimary && !inNote) {
      return { matched: false, noteHit: false };
    }
    if (inNote) noteHit = true;
  }
  return { matched: true, noteHit };
}

export function noteSnippet(note: string, rawQuery: string): string {
  const flat = note
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" · ");
  if (!flat) return "";
  const lower = flat.toLowerCase();
  const alts = expandQueryTerms(rawQuery).flat();
  let earliest = Infinity;
  for (const alt of alts) {
    const idx = lower.indexOf(alt);
    if (idx !== -1 && idx < earliest) {
      earliest = idx;
    }
  }
  if (earliest !== Infinity && earliest > 16) {
    const prefix = Array.from(flat.slice(0, earliest));
    const startChars = Math.max(0, prefix.length - 8);
    return "…" + Array.from(flat).slice(startChars).join("");
  }
  return flat;
}
