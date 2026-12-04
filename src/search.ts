import { Item, getItemNote, getItemTags } from "./model";

const defaultQuickSymptoms = [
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

export type SymptomMapping = {
  terms: string[];
  shortcut: boolean;
};

export const defaultSymptomMappings: SymptomMapping[] = [
  ...defaultQuickSymptoms.map((name) => ({
    terms: symptomGroups.find(([first]) => first === name)!,
    shortcut: true,
  })),
  ...symptomGroups
    .filter(([name]) => !defaultQuickSymptoms.includes(name))
    .map((terms) => ({ terms, shortcut: false })),
];

export function normalizeSymptomTerms(terms: readonly unknown[]): string[] {
  const unique = new Map<string, string>();
  for (const term of terms) {
    if (typeof term !== "string") continue;
    const clean = term.trim().replace(/\s+/g, " ");
    const key = clean.toLowerCase();
    if (key && !unique.has(key)) unique.set(key, clean);
  }
  return [...unique.values()];
}

export function parseSymptomMappings(raw: string | null): SymptomMapping[] {
  if (raw === null) return defaultSymptomMappings;
  try {
    const stored: unknown = JSON.parse(raw);
    if (!Array.isArray(stored)) return defaultSymptomMappings;
    const mappings: SymptomMapping[] = [];
    for (const entry of stored) {
      if (!entry || !Array.isArray(entry.terms)) return defaultSymptomMappings;
      const terms = normalizeSymptomTerms(entry.terms);
      if (terms.length < 2) return defaultSymptomMappings;
      mappings.push({ terms, shortcut: entry.shortcut === true });
    }
    return mappings;
  } catch {
    return defaultSymptomMappings;
  }
}

export function expandQueryTerms(
  rawQuery: string,
  mappings: readonly SymptomMapping[] = defaultSymptomMappings,
): string[][] {
  const tokens = normalizeSearchText(rawQuery).split(" ").filter(Boolean);
  if (!tokens.length) return [];
  const groups = mappings.map(({ terms }) => terms.map(normalizeSearchText));
  const phrases = new Set(groups.flat().filter((term) => term.includes(" ")));
  const phraseLengths = [...new Set([...phrases].map((phrase) => phrase.split(" ").length))]
    .sort((a, b) => b - a);

  const queryTerms: string[] = [];
  for (let start = 0; start < tokens.length;) {
    const length = phraseLengths.find((size) =>
      size <= tokens.length - start && phrases.has(tokens.slice(start, start + size).join(" ")),
    ) ?? 1;
    queryTerms.push(tokens.slice(start, start + length).join(" "));
    start += length;
  }
  return queryTerms.map((tok) => {
    const alts = new Set<string>([tok]);
    const allowPartial = tok.length >= 2 && !phrases.has(tok);
    for (const group of groups) {
      const inGroup = group.some((word) =>
        word === tok ||
        (allowPartial && (word.includes(tok) || (word.length >= 2 && tok.includes(word)))),
      );
      if (inGroup) {
        for (const word of group) alts.add(word);
      }
    }
    return [...alts];
  });
}

function normalizeSearchText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

export function matchesItemQuery(
  item: Pick<
    Item,
    "name" | "room" | "place" | "zoneName" | "pendingLocation" | "barcode" | "tags" | "note"
  >,
  termGroups: readonly string[][],
): { matched: boolean; noteHit: boolean } {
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
  ].map(normalizeSearchText);
  const note = normalizeSearchText(getItemNote(item));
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

export function noteSnippet(note: string, termGroups: readonly string[][]): string {
  const flat = note
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .map((s) => s.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .join(" · ");
  if (!flat) return "";
  const lower = flat.toLowerCase();
  let earliest = Infinity;
  for (const group of termGroups) {
    for (const alt of group) {
      const idx = lower.indexOf(alt);
      if (idx !== -1 && idx < earliest) {
        earliest = idx;
      }
    }
  }
  if (earliest !== Infinity && earliest > 16) {
    const prefix = Array.from(flat.slice(0, earliest));
    const startChars = Math.max(0, prefix.length - 8);
    return "…" + Array.from(flat).slice(startChars).join("");
  }
  return flat;
}
