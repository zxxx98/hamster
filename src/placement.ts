import {
  Item,
  OriginalLocation,
  PENDING_PLACEMENT_ROOM,
  formatItemLocation,
  getItemTags,
} from "./model";
import {
  BOARD_STYLE_LABELS,
  BoardStyle,
  PARTITION_STYLE_LABELS,
  PartitionStyle,
  UnitLayoutRecord,
  resolveUnitZones,
  unitKey,
} from "./unitLayout";

export type PlacementMatchLevel = "zone" | "place" | "room" | "suggested";
export type PlacementSource = "ai" | "local";

export type PlacementSuggestion = {
  room: string;
  place: string;
  zoneId: string;
  zoneName: string;
  reason: string;
  source: PlacementSource;
  matchLevel: PlacementMatchLevel;
  isNewPlace?: boolean;
  fromHistory?: boolean;
};

export type PlacementCatalogEntry = {
  ref: number;
  room: string;
  place: string;
  zoneId: string;
  zoneName: string;
  zoneStyleLabel?: string;
  topTags: string[];
  itemCount: number;
};

export type PlacementCatalog = {
  entries: PlacementCatalogEntry[];
  byRef: Map<number, PlacementCatalogEntry>;
  rooms: string[];
  unitsByRoom: Map<string, string[]>;
  zonesByUnitKey: Map<string, { id: string; name: string }[]>;
};

export type LocalPlacementInput = {
  itemId?: string;
  name: string;
  tags?: readonly string[];
  note?: string;
  barcode?: string;
  pendingLocation?: OriginalLocation;
};

type TallyBucket = {
  itemCount: number;
  tagCounts: Map<string, number>;
};

type DraftCatalogEntry = Omit<PlacementCatalogEntry, "ref">;

const MAX_REASON_CHARS = 28;
const MAX_LOCAL_REASON_CHARS = 26;

const GENERIC_TAGS = new Set(["常备", "囤货", "应急"]);

const GENERIC_CJK_SUFFIXES = new Set([
  "套装",
  "礼盒",
  "用品",
  "系列",
  "新款",
  "家庭",
  "组合",
  "便携",
  "补充",
]);

const SPEC_TOKEN_RE =
  /\d+(?:\.\d+)?\s*(?:ml|l|g|kg|mg|cm|mm|毫升装|毫升|千克|克装|克|升|片装|粒装|袋装|包装|瓶装|盒装|支装|抽装|张装|卷装|只装|条装|片|粒|袋|包|瓶|盒|支|抽|张|卷|个|件|只|条)(?![a-z0-9])/gi;

const HOUSEHOLD_PLACEMENT_HINTS: {
  itemKeywords: string[];
  locationKeywords: string[];
}[] = [
  {
    itemKeywords: [
      "药品",
      "药物",
      "常备药",
      "药片",
      "药膏",
      "创可贴",
      "体温计",
      "碘伏",
      "布洛芬",
      "对乙酰氨基酚",
      "氯雷他定",
      "感冒",
      "止咳",
      "退烧",
      "眼药水",
    ],
    locationKeywords: ["药箱", "医药"],
  },
  {
    itemKeywords: ["零食", "薯片", "饼干"],
    locationKeywords: ["零食", "食品柜"],
  },
  {
    itemKeywords: [
      "牛奶",
      "鲜奶",
      "酸奶",
      "鸡蛋",
      "黄油",
      "芝士",
      "冷饮",
      "水果",
      "蔬菜",
      "肉",
      "豆腐",
      "果汁",
      "饮料",
    ],
    locationKeywords: ["冰箱", "冷藏", "冷冻"],
  },
  {
    itemKeywords: [
      "酱油",
      "生抽",
      "老抽",
      "醋",
      "盐",
      "糖",
      "味精",
      "蚝油",
      "料酒",
      "食用油",
      "调料",
      "香料",
      "胡椒",
      "辣椒油",
    ],
    locationKeywords: ["调味", "调料", "厨房"],
  },
  {
    itemKeywords: [
      "洗发",
      "护发",
      "沐浴",
      "牙膏",
      "牙刷",
      "洗面奶",
      "洗手液",
      "香皂",
      "毛巾",
      "漱口水",
      "剃须",
    ],
    locationKeywords: ["洗手台", "卫生间", "洗漱", "浴室"],
  },
  {
    itemKeywords: [
      "洗衣液",
      "洗衣凝珠",
      "洗衣粉",
      "柔顺剂",
      "留香珠",
      "漂白",
    ],
    locationKeywords: ["洗衣机", "阳台"],
  },
  {
    itemKeywords: ["鞋", "拖鞋", "鞋垫", "雨伞", "钥匙", "门禁"],
    locationKeywords: ["鞋柜", "玄关"],
  },
];

function truncateChars(raw: string, maxChars: number): string {
  const chars = Array.from(raw);
  if (chars.length <= maxChars) return raw;
  return chars.slice(0, maxChars).join("").trim();
}

function sanitizeReason(raw: unknown, maxChars = MAX_REASON_CHARS): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return truncateChars(cleaned, maxChars);
}

function addTally(
  map: Map<string, TallyBucket>,
  key: string,
  tags: readonly string[],
) {
  let bucket = map.get(key);
  if (!bucket) {
    bucket = { itemCount: 0, tagCounts: new Map() };
    map.set(key, bucket);
  }
  bucket.itemCount += 1;
  for (const t of tags) {
    bucket.tagCounts.set(t, (bucket.tagCounts.get(t) || 0) + 1);
  }
}

function getTopTags(bucket: TallyBucket | undefined, limit = 3): string[] {
  if (!bucket || bucket.tagCounts.size === 0) return [];
  return [...bucket.tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
    .slice(0, limit)
    .map(([t]) => t);
}

function zoneLocationKey(room: string, place: string, zoneId: string): string {
  return `${room}\u0000${place}\u0000${zoneId}`;
}

export function buildPlacementCatalog(
  unitsByRoom: ReadonlyMap<string, ReadonlySet<string> | readonly string[]>,
  unitLayouts: readonly UnitLayoutRecord[],
  placedItems: readonly Item[],
  maxEntries = 64,
): PlacementCatalog {
  const cap = Math.max(0, Math.floor(maxEntries));
  const cleanUnitsByRoom = new Map<string, string[]>();
  const seenUnitsByRoom = new Map<string, Set<string>>();

  function ensureUnit(rawRoom: string, rawUnit: string) {
    const room = rawRoom.trim();
    if (!room || room === PENDING_PLACEMENT_ROOM) return;
    let list = cleanUnitsByRoom.get(room);
    let seen = seenUnitsByRoom.get(room);
    if (!list || !seen) {
      list = [];
      seen = new Set<string>();
      cleanUnitsByRoom.set(room, list);
      seenUnitsByRoom.set(room, seen);
    }
    const unit = rawUnit.trim();
    if (unit && !seen.has(unit)) {
      seen.add(unit);
      list.push(unit);
    }
  }

  for (const [room, rawUnits] of unitsByRoom.entries()) {
    const cleanRoom = room.trim();
    if (!cleanRoom || cleanRoom === PENDING_PLACEMENT_ROOM) continue;
    ensureUnit(cleanRoom, "");
    for (const unit of rawUnits) {
      ensureUnit(cleanRoom, unit);
    }
  }

  const zonesByUnitKey = new Map<string, { id: string; name: string }[]>();
  const zoneMetaByUnitKey = new Map<
    string,
    { id: string; name: string; styleLabel?: string }[]
  >();

  for (const record of unitLayouts) {
    if (record.deleted) continue;
    const room = record.room.trim();
    const place = record.name.trim();
    if (!room || !place || room === PENDING_PLACEMENT_ROOM) continue;
    ensureUnit(room, place);
    const key = unitKey(room, place);
    const resolved = resolveUnitZones(record.layout);
    const mode = record.layout.mode;
    zonesByUnitKey.set(
      key,
      resolved.map((z) => ({ id: z.id, name: z.name })),
    );
    zoneMetaByUnitKey.set(
      key,
      resolved.map((z) => {
        let styleLabel: string | undefined;
        if (z.style !== "plain") {
          const rawLabel =
            mode === "board"
              ? BOARD_STYLE_LABELS[z.style as BoardStyle]
              : mode === "partition"
                ? PARTITION_STYLE_LABELS[z.style as PartitionStyle]
                : undefined;
          if (rawLabel && !z.name.includes(rawLabel)) {
            styleLabel = rawLabel;
          }
        }
        return { id: z.id, name: z.name, styleLabel };
      }),
    );
  }

  const roomTallies = new Map<string, TallyBucket>();
  const unitTallies = new Map<string, TallyBucket>();
  const zoneTallies = new Map<string, TallyBucket>();

  for (const item of placedItems) {
    if (item.deleted || item.pendingLocation) continue;
    const room = item.room.trim();
    if (!room || room === PENDING_PLACEMENT_ROOM) continue;
    const place = item.place.trim();
    const tags = getItemTags(item);
    addTally(roomTallies, room, tags);
    if (place) {
      const uKey = unitKey(room, place);
      addTally(unitTallies, uKey, tags);
      const zid = (item.zoneId || "").trim();
      if (zid && zonesByUnitKey.get(uKey)?.some((z) => z.id === zid)) {
        addTally(zoneTallies, zoneLocationKey(room, place, zid), tags);
      }
    }
  }

  const rooms = [...cleanUnitsByRoom.keys()];
  const baseRows: { room: string; place: string }[] = [];

  if (cap > 0) {
    const roomQueues = rooms.map((room) => {
      const units = cleanUnitsByRoom.get(room) || [];
      return {
        room,
        units: units.length ? [...units] : [""],
      };
    });

    // Guarantee each room receives at least one entry before adding secondary units.
    for (const q of roomQueues) {
      if (baseRows.length >= cap) break;
      const firstPlace = q.units.shift() ?? "";
      baseRows.push({ room: q.room, place: firstPlace });
    }

    const perRoomBuckets = new Map<string, { room: string; place: string }[]>();
    for (const row of baseRows) {
      perRoomBuckets.set(row.room, [row]);
    }

    let added = true;
    while (baseRows.length < cap && added) {
      added = false;
      for (const q of roomQueues) {
        if (baseRows.length >= cap) break;
        const nextPlace = q.units.shift();
        if (nextPlace !== undefined) {
          const item = { room: q.room, place: nextPlace };
          baseRows.push(item);
          perRoomBuckets.get(q.room)?.push(item);
          added = true;
        }
      }
    }

    // Reorder grouped by room while preserving room/unit ordering.
    baseRows.length = 0;
    for (const room of rooms) {
      const group = perRoomBuckets.get(room);
      if (group) baseRows.push(...group);
    }
  }

  let expandBudget = Math.max(0, cap - baseRows.length);
  const draftEntries: DraftCatalogEntry[] = [];

  for (const base of baseRows) {
    if (!base.place) {
      const tally = roomTallies.get(base.room);
      draftEntries.push({
        room: base.room,
        place: "",
        zoneId: "",
        zoneName: "",
        topTags: getTopTags(tally),
        itemCount: tally?.itemCount || 0,
      });
      continue;
    }

    const uKey = unitKey(base.room, base.place);
    const zones = zoneMetaByUnitKey.get(uKey) || [];
    if (zones.length > 0 && expandBudget >= zones.length - 1) {
      expandBudget -= zones.length - 1;
      for (const z of zones) {
        const tally = zoneTallies.get(
          zoneLocationKey(base.room, base.place, z.id),
        );
        draftEntries.push({
          room: base.room,
          place: base.place,
          zoneId: z.id,
          zoneName: z.name,
          ...(z.styleLabel ? { zoneStyleLabel: z.styleLabel } : {}),
          topTags: getTopTags(tally),
          itemCount: tally?.itemCount || 0,
        });
      }
    } else {
      const tally = unitTallies.get(uKey);
      draftEntries.push({
        room: base.room,
        place: base.place,
        zoneId: "",
        zoneName: "",
        topTags: getTopTags(tally),
        itemCount: tally?.itemCount || 0,
      });
    }
  }

  const entries: PlacementCatalogEntry[] = draftEntries
    .slice(0, cap)
    .map((entry, idx) => ({
      ref: idx + 1,
      ...entry,
    }));

  const byRef = new Map<number, PlacementCatalogEntry>();
  for (const entry of entries) {
    byRef.set(entry.ref, entry);
  }

  return {
    entries,
    byRef,
    rooms,
    unitsByRoom: cleanUnitsByRoom,
    zonesByUnitKey,
  };
}

export function refreshPlacementSuggestion(
  suggestion: PlacementSuggestion,
  catalog: PlacementCatalog,
): PlacementSuggestion | undefined {
  if (suggestion.isNewPlace) return suggestion;
  const { room, place, zoneId } = suggestion;
  const units = catalog.unitsByRoom.get(room);
  if (!units || (place && !units.includes(place))) return undefined;
  if (!zoneId) return suggestion;
  const zone = catalog.zonesByUnitKey.get(unitKey(room, place))
    ?.find((entry) => entry.id === zoneId);
  if (!zone) return undefined;
  return zone.name === suggestion.zoneName
    ? suggestion
    : { ...suggestion, zoneName: zone.name };
}

export function formatCatalogForPrompt(catalog: PlacementCatalog): string {
  return catalog.entries
    .map((entry) => {
      const zoneText = entry.zoneName
        ? entry.zoneStyleLabel
          ? `${entry.zoneName}(${entry.zoneStyleLabel})`
          : entry.zoneName
        : "";
      const locText = formatItemLocation({
        room: entry.room,
        place: entry.place,
        zoneName: zoneText,
      });
      const tagSuffix = entry.topTags.length
        ? ` [${entry.topTags.join(",")}]`
        : "";
      return `${entry.ref}: ${locText}${tagSuffix}`;
    })
    .join("\n");
}

function* scanBalancedJson(text: string): Generator<string> {
  for (let start = 0; start < text.length; start++) {
    const ch = text[start];
    if (ch !== "{" && ch !== "[") continue;
    const stack = [ch === "{" ? "}" : "]"];
    let inString = false;
    let escaped = false;
    for (let i = start + 1; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (c === "\\") {
          escaped = true;
        } else if (c === '"') {
          inString = false;
        }
        continue;
      }
      if (c === '"') {
        inString = true;
      } else if (c === "{") {
        stack.push("}");
      } else if (c === "[") {
        stack.push("]");
      } else if (c === "}" || c === "]") {
        if (stack[stack.length - 1] !== c) break;
        stack.pop();
        if (stack.length === 0) {
          yield text.slice(start, i + 1);
          break;
        }
      }
    }
  }
}

export function extractJsonValue(
  rawText: string,
  matches: (value: unknown) => boolean,
): unknown {
  for (const candidate of scanBalancedJson(rawText)) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (matches(parsed)) return parsed;
    } catch {
      // Model responses can include bracketed prose before the JSON.
    }
  }
  return null;
}

function parseRefNumber(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw === "string") {
    const m = raw.trim().match(/^#?(\d+)$/);
    if (!m) return null;
    const num = Number(m[1]);
    return Number.isSafeInteger(num) && num > 0 ? num : null;
  }
  return null;
}

export function resolvePlacementSuggestions(
  raw: unknown,
  catalog: PlacementCatalog,
  maxResults = 3,
): PlacementSuggestion[] {
  const cap = Math.max(0, Math.floor(maxResults));
  if (cap === 0) return [];

  let candidates: unknown[] | null = null;
  if (Array.isArray(raw)) {
    candidates = raw;
  } else if (raw && typeof raw === "object" && "placements" in raw) {
    const p = (raw as { placements?: unknown }).placements;
    if (Array.isArray(p)) candidates = p;
  }
  if (!candidates || candidates.length === 0) return [];

  const roomByLower = new Map<string, string>();
  const unitsByRoomLower = new Map<string, Map<string, string>>();
  for (const room of catalog.rooms) {
    roomByLower.set(room.toLowerCase(), room);
    const unitMap = new Map<string, string>();
    for (const unit of catalog.unitsByRoom.get(room) || []) {
      unitMap.set(unit.toLowerCase(), unit);
    }
    unitsByRoomLower.set(room, unitMap);
  }

  const zonesByUnitLower = new Map<
    string,
    Map<string, { id: string; name: string }>
  >();
  for (const [uKey, zones] of catalog.zonesByUnitKey.entries()) {
    const zMap = new Map<string, { id: string; name: string }>();
    for (const z of zones) {
      zMap.set(z.name.toLowerCase(), z);
    }
    zonesByUnitLower.set(uKey, zMap);
  }

  const results: PlacementSuggestion[] = [];
  const seenKeys = new Set<string>();
  let usedNewPlace = false;

  const pushUnique = (suggestion: PlacementSuggestion) => {
    const dedupKey = zoneLocationKey(
      suggestion.room,
      suggestion.place,
      suggestion.zoneId,
    );
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    results.push(suggestion);
  };

  for (const item of candidates) {
    if (results.length >= cap) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const reason = sanitizeReason(obj.reason);

    const refNum = parseRefNumber(obj.ref);
    if (refNum !== null) {
      const entry = catalog.byRef.get(refNum);
      if (entry) {
        const matchLevel: PlacementMatchLevel = entry.zoneId
          ? "zone"
          : entry.place
            ? "place"
            : "room";
        pushUnique({
          room: entry.room,
          place: entry.place,
          zoneId: entry.zoneId,
          zoneName: entry.zoneName,
          reason,
          source: "ai",
          matchLevel,
          isNewPlace: false,
        });
        continue;
      }
    }

    const rawRoom =
      typeof obj.room === "string"
        ? obj.room.replace(/\s+/g, " ").trim()
        : "";
    if (!rawRoom || rawRoom === PENDING_PLACEMENT_ROOM) continue;

    let rawPlace =
      typeof obj.place === "string"
        ? obj.place.replace(/\s+/g, " ").trim()
        : "";
    let rawZone =
      typeof obj.zoneName === "string"
        ? obj.zoneName.replace(/\s+/g, " ").trim()
        : "";

    const matchedRoom = roomByLower.get(rawRoom.toLowerCase());
    if (matchedRoom) {
      const unitMap = unitsByRoomLower.get(matchedRoom);
      let candidatePlace = rawPlace;
      let candidateZone = rawZone;

      if (
        candidatePlace &&
        !unitMap?.has(candidatePlace.toLowerCase()) &&
        !candidateZone
      ) {
        const sepMatch = candidatePlace.match(/^(.+?)\s*[·/]\s*(.+)$/);
        if (sepMatch) {
          const p1 = sepMatch[1].trim();
          const p2 = sepMatch[2].trim();
          if (unitMap?.has(p1.toLowerCase())) {
            candidatePlace = p1;
            candidateZone = p2;
          }
        }
      }

      const matchedPlace = candidatePlace
        ? unitMap?.get(candidatePlace.toLowerCase())
        : undefined;

      if (matchedPlace) {
        const zoneMap = zonesByUnitLower.get(unitKey(matchedRoom, matchedPlace));
        const matchedZone = candidateZone
          ? zoneMap?.get(candidateZone.toLowerCase())
          : undefined;
        if (matchedZone) {
          pushUnique({
            room: matchedRoom,
            place: matchedPlace,
            zoneId: matchedZone.id,
            zoneName: matchedZone.name,
            reason,
            source: "ai",
            matchLevel: "zone",
            isNewPlace: false,
          });
        } else {
          pushUnique({
            room: matchedRoom,
            place: matchedPlace,
            zoneId: "",
            zoneName: "",
            reason,
            source: "ai",
            matchLevel: "place",
            isNewPlace: false,
          });
        }
        continue;
      }

      if (!candidatePlace) {
        pushUnique({
          room: matchedRoom,
          place: "",
          zoneId: "",
          zoneName: "",
          reason,
          source: "ai",
          matchLevel: "room",
          isNewPlace: false,
        });
        continue;
      }
    }

    if (usedNewPlace) continue;
    const cleanRoom =
      matchedRoom || truncateChars(rawRoom, 20);
    if (!cleanRoom || cleanRoom === PENDING_PLACEMENT_ROOM) continue;
    const cleanPlace = truncateChars(rawPlace, 24);
    usedNewPlace = true;
    pushUnique({
      room: cleanRoom,
      place: cleanPlace,
      zoneId: "",
      zoneName: "",
      reason,
      source: "ai",
      matchLevel: "suggested",
      isNewPlace: true,
    });
  }

  return results;
}

type NormalizedTokens = {
  compact: string;
  cjkOnly: string;
  tokens: Set<string>;
  wordTokens: Set<string>;
};

function normalizeAndTokenize(raw: string): NormalizedTokens {
  const nfkc = raw.normalize("NFKC").toLowerCase();
  const withoutSpecs = nfkc.replace(SPEC_TOKEN_RE, " ");
  const spaced = withoutSpecs.replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();
  const compact = spaced.replace(/\s+/g, "");
  const cjkOnly = compact.replace(/[a-z0-9]/g, "");

  const tokens = new Set<string>();
  const wordTokens = new Set<string>();

  if (spaced) {
    for (const part of spaced.split(" ")) {
      if (!part) continue;
      if (/^[a-z0-9]+$/.test(part)) {
        if (part.length >= 2 && !/^\d+$/.test(part)) {
          tokens.add(part);
          wordTokens.add(part);
        }
      } else {
        const subWords = part.match(/[a-z0-9]{2,}/g) || [];
        for (const w of subWords) {
          if (!/^\d+$/.test(w)) {
            tokens.add(w);
            wordTokens.add(w);
          }
        }
        const cjkRuns = part.match(/[\u4e00-\u9fff]{2,}/g) || [];
        for (const run of cjkRuns) {
          const chars = Array.from(run);
          for (let i = 0; i < chars.length - 1; i++) {
            tokens.add(chars[i] + chars[i + 1]);
          }
        }
      }
    }
  }

  return { compact, cjkOnly, tokens, wordTokens };
}

function getMeaningfulCjkSuffix(cjkOnly: string): string {
  const chars = Array.from(cjkOnly);
  if (chars.length < 2) return "";
  const suf = chars.slice(-2).join("");
  if (GENERIC_CJK_SUFFIXES.has(suf) || /[装版款]$/.test(suf)) return "";
  return suf;
}

function matchLevelRank(level: PlacementMatchLevel): number {
  switch (level) {
    case "zone":
      return 3;
    case "place":
      return 2;
    case "room":
      return 1;
    default:
      return 0;
  }
}

export function recommendLocalPlacements(
  input: LocalPlacementInput,
  placedItems: readonly Item[],
  catalog: PlacementCatalog,
  opts?: { maxResults?: number },
): PlacementSuggestion[] {
  const maxResults = Math.max(0, Math.floor(opts?.maxResults ?? 3));
  if (maxResults === 0) return [];

  const inputNameRaw = input.name.trim();
  const inputTags = getItemTags({ tags: input.tags ? [...input.tags] : [] });
  const inputBarcode = (input.barcode || "").trim();
  const inputNorm = normalizeAndTokenize(inputNameRaw);

  if (!inputNorm.compact && inputTags.length === 0 && !inputBarcode) {
    return [];
  }

  const inputTagLowers = new Map<string, string>();
  for (const t of inputTags) {
    inputTagLowers.set(t.toLowerCase(), t);
  }

  const tagRoomSpread = new Map<string, Set<string>>();
  for (const item of placedItems) {
    if (item.deleted || item.pendingLocation) continue;
    const room = item.room.trim();
    if (!room || room === PENDING_PLACEMENT_ROOM) continue;
    for (const t of getItemTags(item)) {
      const lower = t.toLowerCase();
      let set = tagRoomSpread.get(lower);
      if (!set) {
        set = new Set<string>();
        tagRoomSpread.set(lower, set);
      }
      set.add(room);
    }
  }

  type HistoryBucket = {
    room: string;
    place: string;
    zoneId: string;
    zoneName: string;
    bestBarcode: boolean;
    bestNameScore: number;
    bestNameSample: string;
    nameMatchCount: number;
    bestTagMatchScore: number;
    tagMatchCount: number;
    tagMatchHits: Map<string, number>;
  };

  const buckets = new Map<string, HistoryBucket>();
  const inputSuffix = getMeaningfulCjkSuffix(inputNorm.cjkOnly);

  for (const item of placedItems) {
    if (input.itemId && item.id === input.itemId) continue;
    if (item.deleted || item.pendingLocation) continue;
    const room = item.room.trim();
    if (!room || room === PENDING_PLACEMENT_ROOM) continue;
    const place = item.place.trim();

    let zoneId = "";
    let zoneName = "";
    if (place && item.zoneId) {
      const zones = catalog.zonesByUnitKey.get(unitKey(room, place));
      const found = zones?.find((z) => z.id === item.zoneId);
      if (found) {
        zoneId = found.id;
        zoneName = found.name;
      }
    }

    let barcodeHit = false;
    if (inputBarcode && item.barcode.trim() === inputBarcode) {
      barcodeHit = true;
    }

    let itemNameScore = 0;
    const itemNameRaw = item.name.trim();
    if (inputNorm.compact && itemNameRaw) {
      const itemNorm = normalizeAndTokenize(itemNameRaw);
      if (itemNorm.compact) {
        if (itemNorm.compact === inputNorm.compact) {
          itemNameScore = 100;
        } else if (
          inputNorm.compact.length >= 2 &&
          itemNorm.compact.length >= 2 &&
          (inputNorm.compact.includes(itemNorm.compact) ||
            itemNorm.compact.includes(inputNorm.compact))
        ) {
          itemNameScore = 60;
        } else {
          const itemSuffix = getMeaningfulCjkSuffix(itemNorm.cjkOnly);
          if (inputSuffix && itemSuffix && inputSuffix === itemSuffix) {
            itemNameScore += 35;
          }
          if (inputNorm.tokens.size > 0 && itemNorm.tokens.size > 0) {
            let overlap = 0;
            let hasWordOverlap = false;
            for (const tok of inputNorm.tokens) {
              if (itemNorm.tokens.has(tok)) {
                overlap += 1;
                if (inputNorm.wordTokens.has(tok)) hasWordOverlap = true;
              }
            }
            if (overlap >= 2) {
              itemNameScore += Math.min(30, overlap * 12);
            } else if (overlap === 1) {
              const dice =
                (2 * overlap) / (inputNorm.tokens.size + itemNorm.tokens.size);
              if (dice >= 0.25 || hasWordOverlap) {
                itemNameScore += 16;
              }
            }
          }
        }
      }
    }
    if (barcodeHit) {
      itemNameScore = Math.max(itemNameScore, 120);
    }

    let itemTagScore = 0;
    const matchedTagDisplayNames: string[] = [];
    if (inputTagLowers.size > 0) {
      const itemTags = getItemTags(item);
      for (const itTag of itemTags) {
        const lower = itTag.toLowerCase();
        const display = inputTagLowers.get(lower);
        if (!display) continue;
        matchedTagDisplayNames.push(display);
        const isGeneric =
          GENERIC_TAGS.has(display) ||
          (tagRoomSpread.get(lower)?.size ?? 0) >= 4;
        itemTagScore += isGeneric ? 14 : 28;
      }
      if (itemTagScore > 44) itemTagScore = 44;
    }

    if (itemNameScore === 0 && itemTagScore === 0) continue;

    const bKey = zoneLocationKey(room, place, zoneId);
    let bucket = buckets.get(bKey);
    if (!bucket) {
      bucket = {
        room,
        place,
        zoneId,
        zoneName,
        bestBarcode: false,
        bestNameScore: 0,
        bestNameSample: "",
        nameMatchCount: 0,
        bestTagMatchScore: 0,
        tagMatchCount: 0,
        tagMatchHits: new Map(),
      };
      buckets.set(bKey, bucket);
    }

    if (barcodeHit) bucket.bestBarcode = true;
    if (itemNameScore > 0) {
      bucket.nameMatchCount += 1;
      if (itemNameScore > bucket.bestNameScore) {
        bucket.bestNameScore = itemNameScore;
        bucket.bestNameSample = itemNameRaw;
      }
    }
    if (itemTagScore > 0) {
      bucket.tagMatchCount += 1;
      if (itemTagScore > bucket.bestTagMatchScore) {
        bucket.bestTagMatchScore = itemTagScore;
      }
      for (const tagName of matchedTagDisplayNames) {
        bucket.tagMatchHits.set(
          tagName,
          (bucket.tagMatchHits.get(tagName) || 0) + 1,
        );
      }
    }
  }

  type ScoredCandidate = {
    suggestion: PlacementSuggestion;
    score: number;
    tieBreaker: number;
  };

  const candidates: ScoredCandidate[] = [];
  const historyKeys = new Set<string>();

  for (const [bKey, bucket] of buckets.entries()) {
    const nameScore =
      bucket.bestNameScore > 0
        ? bucket.bestNameScore +
          Math.min(12, Math.max(0, bucket.nameMatchCount - 1) * 4)
        : 0;
    const tagScore =
      bucket.bestTagMatchScore > 0
        ? bucket.bestTagMatchScore +
          Math.min(16, Math.log2(bucket.tagMatchCount) * 6)
        : 0;
    const totalScore = nameScore + tagScore;
    if (totalScore < 18) continue;

    let reason = "";
    if (bucket.bestBarcode) {
      reason = "同条码物品放此处";
    } else if (bucket.bestNameScore >= 100) {
      const shortName = truncateChars(bucket.bestNameSample, 8);
      reason = truncateChars(
        `同名物品「${shortName}」放此处`,
        MAX_LOCAL_REASON_CHARS,
      );
    } else if (bucket.bestNameScore > 0) {
      const shortName = truncateChars(bucket.bestNameSample, 8);
      reason = truncateChars(
        `相似物品「${shortName}」放此处`,
        MAX_LOCAL_REASON_CHARS,
      );
    } else {
      const topTag = [...bucket.tagMatchHits.entries()].sort(
        (a, b) =>
          b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"),
      )[0]?.[0];
      reason = topTag
        ? truncateChars(
            `已有 ${bucket.tagMatchCount} 件 #${topTag} 放此处`,
            MAX_LOCAL_REASON_CHARS,
          )
        : `已有 ${bucket.tagMatchCount} 件同类放此处`;
    }

    const matchLevel: PlacementMatchLevel = bucket.zoneId
      ? "zone"
      : bucket.place
        ? "place"
        : "room";

    historyKeys.add(bKey);
    candidates.push({
      suggestion: {
        room: bucket.room,
        place: bucket.place,
        zoneId: bucket.zoneId,
        zoneName: bucket.zoneName,
        reason,
        source: "local",
        matchLevel,
        isNewPlace: false,
        fromHistory: true,
      },
      score: totalScore,
      tieBreaker: 0,
    });
  }

  // Offline location-name and domain keyword fallback against existing catalog entries.
  const queryTerms: string[] = [];
  if (inputNorm.compact.length >= 2) queryTerms.push(inputNorm.compact);
  for (const t of inputTags) {
    const cleanT = normalizeAndTokenize(t).compact;
    if (cleanT.length >= 2) queryTerms.push(cleanT);
  }
  const combinedInputLower = [inputNameRaw, ...inputTags]
    .join(" ")
    .normalize("NFKC")
    .toLowerCase();

  if (queryTerms.length > 0 || combinedInputLower.trim()) {
    for (const entry of catalog.entries) {
      const eKey = zoneLocationKey(entry.room, entry.place, entry.zoneId);
      if (historyKeys.has(eKey)) continue;

      const unitOrZoneTexts = [entry.zoneName, entry.place]
        .map((x) => normalizeAndTokenize(x).compact)
        .filter((x) => x.length >= 2);
      const roomText = normalizeAndTokenize(entry.room).compact;
      const allLocText = [entry.room, entry.place, entry.zoneName]
        .join(" ")
        .normalize("NFKC")
        .toLowerCase();

      let matchedQuality = 0;

      // Direct substring overlap between input name/tags and unit/zone name.
      for (const term of queryTerms) {
        for (const target of unitOrZoneTexts) {
          if (target.includes(term) || term.includes(target)) {
            matchedQuality = Math.max(
              matchedQuality,
              entry.zoneName && normalizeAndTokenize(entry.zoneName).compact === target
                ? 3
                : 2,
            );
          }
        }
      }

      // Curated household category-to-location hints.
      for (const hint of HOUSEHOLD_PLACEMENT_HINTS) {
        const hitsItem = hint.itemKeywords.some((kw) =>
          combinedInputLower.includes(kw),
        );
        if (!hitsItem) continue;
        for (const locKw of hint.locationKeywords) {
          if (entry.zoneName.toLowerCase().includes(locKw)) {
            matchedQuality = Math.max(matchedQuality, 3);
          } else if (entry.place.toLowerCase().includes(locKw)) {
            matchedQuality = Math.max(matchedQuality, 2);
          } else if (
            entry.room.toLowerCase().includes(locKw) ||
            allLocText.includes(locKw) ||
            (roomText.length >= 2 && roomText.includes(locKw))
          ) {
            matchedQuality = Math.max(matchedQuality, 1);
          }
        }
      }

      if (matchedQuality > 0) {
        const displayTarget = truncateChars(
          entry.zoneName || entry.place || entry.room,
          12,
        );
        const matchLevel: PlacementMatchLevel = entry.zoneId
          ? "zone"
          : entry.place
            ? "place"
            : "room";
        candidates.push({
          suggestion: {
            room: entry.room,
            place: entry.place,
            zoneId: entry.zoneId,
            zoneName: entry.zoneName,
            reason: truncateChars(
              `匹配已有位置「${displayTarget}」`,
              MAX_LOCAL_REASON_CHARS,
            ),
            source: "local",
            matchLevel,
            isNewPlace: false,
            fromHistory: false,
          },
          score: 22,
          tieBreaker: matchedQuality,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aHist = a.suggestion.fromHistory ? 1 : 0;
    const bHist = b.suggestion.fromHistory ? 1 : 0;
    if (bHist !== aHist) return bHist - aHist;
    if (b.tieBreaker !== a.tieBreaker) return b.tieBreaker - a.tieBreaker;
    return (
      matchLevelRank(b.suggestion.matchLevel) -
      matchLevelRank(a.suggestion.matchLevel)
    );
  });

  const out: PlacementSuggestion[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (out.length >= maxResults) break;
    const key = zoneLocationKey(
      c.suggestion.room,
      c.suggestion.place,
      c.suggestion.zoneId,
    );
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c.suggestion);
  }
  return out;
}
