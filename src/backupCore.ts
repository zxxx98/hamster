import {
  strFromU8,
  strToU8,
  unzipSync,
  zipSync,
  type Zippable,
} from "fflate/browser";
import { isValidIconId, localKinds } from "./icons";
import {
  Item,
  MAX_ITEM_TAGS,
  PENDING_PLACEMENT_ROOM,
  PresetTagRecord,
  SpaceRecord,
  getItemNote,
  getItemTags,
  formatItemLocation,
  isValidAssetId,
  isValidHttpsUrl,
  normalizeNote,
  normalizeOriginalLocation,
  normalizePlaces,
  normalizeTag,
  normalizeTags,
  validDate,
} from "./model";
import {
  UnitLayoutRecord,
  getLayoutAssetId,
  sanitizeUnitLayoutRecord,
  unitKey,
} from "./unitLayout";
import { LayoutConflictSummary, planBackupLayoutMerge } from "./backupLayoutMerge";

export const BACKUP_FORMAT = "wubu-backup";
export const BACKUP_VERSION = 3;
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
export const MAX_BACKUP_ITEMS = 20000;
export const MAX_BACKUP_ASSETS = 2000;
export const MAX_ASSET_BYTES = 10 * 1024 * 1024;
export const MAX_JSON_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;
export const MAX_TOTAL_UNCOMPRESSED_BYTES = 120 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = MAX_BACKUP_ASSETS + 64;

export type BackupAssetBinary = {
  mime: string;
  bytes: Uint8Array;
};

export type BackupPayload = {
  format: typeof BACKUP_FORMAT;
  version: number;
  appVersion: string;
  exportedAt: string;
  items: Item[];
  spaces: SpaceRecord[];
  presetTags: PresetTagRecord[];
  unitLayouts?: UnitLayoutRecord[];
};

export type ImportMode = "merge" | "replace";

export type ParsedBackup = {
  exportedAt: string;
  appVersion: string;
  items: Item[];
  spaces: SpaceRecord[];
  presetTags: PresetTagRecord[];
  unitLayouts: UnitLayoutRecord[];
  assets: Record<string, BackupAssetBinary>;
  warnings: string[];
};

export type ImportPlanSummary = {
  mode: ImportMode;
  totalBackupItems: number;
  addedItems: number;
  updatedItems: number;
  keptItems: number;
  removedItems: number;
  spaceCount: number;
  tagCount: number;
  layoutCount: number;
  assetCount: number;
  layoutConflicts: LayoutConflictSummary[];
  stagedItems: number;
  layoutConfirmation?: string;
};

const VALID_KINDS = new Set(localKinds.map((k) => k.id));

function isPlainObject(x: unknown): x is Record<string, unknown> {
  return Boolean(x) && typeof x === "object" && !Array.isArray(x);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function buildBackupFilename(now = new Date()): string {
  const stamp = [
    now.getFullYear(),
    pad2(now.getMonth() + 1),
    pad2(now.getDate()),
  ].join("-") +
    "-" +
    [
      pad2(now.getHours()),
      pad2(now.getMinutes()),
      pad2(now.getSeconds()),
    ].join("");
  return `wubu-backup-${stamp}.zip`;
}

export function isZipBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  );
}

export function formatLocalDateTime(input: string | number): string {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input <= 0) return "";
  } else if (typeof input === "string") {
    if (!input.trim()) return "";
  } else {
    return "";
  }
  const d = new Date(input);
  if (Number.isNaN(d.getTime()) || d.getTime() <= 0) return "";
  return (
    [d.getFullYear(), pad2(d.getMonth() + 1), pad2(d.getDate())].join("-") +
    " " +
    [pad2(d.getHours()), pad2(d.getMinutes())].join(":")
  );
}

export function extractDisplayFilename(rawName: string): string {
  const fallback = "已选备份文件.zip";
  if (typeof rawName !== "string" || !rawName.trim()) return fallback;
  let decoded = rawName;
  try {
    decoded = decodeURIComponent(rawName);
  } catch {
    decoded = rawName;
  }
  const parts = decoded
    .split(/[/:\\]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts[parts.length - 1] || fallback;
}

export function buildBackupPayload(input: {
  items: Item[];
  spaces: SpaceRecord[];
  presetTags: PresetTagRecord[];
  unitLayouts?: UnitLayoutRecord[];
  appVersion: string;
  exportedAt?: string;
}): BackupPayload {
  const liveItems: Item[] = input.items
    .filter((i) => !i.deleted)
    .sort((a, b) => b.updated - a.updated || a.id.localeCompare(b.id))
    .map((i) => ({
      id: i.id,
      name: i.name,
      room: i.room,
      place: i.pendingLocation ? formatItemLocation(i.pendingLocation) : i.place,
      ...(i.zoneId ? { zoneId: i.zoneId } : {}),
      ...(i.zoneName ? { zoneName: i.zoneName } : {}),
      ...(i.pendingLocation ? { pendingLocation: i.pendingLocation } : {}),
      quantity: i.quantity,
      unit: i.unit,
      min: i.min,
      expiry: i.expiry,
      kind: i.kind,
      tags: getItemTags(i),
      note: getItemNote(i),
      icon: i.icon || "",
      imageAssetId: i.imageAssetId || "",
      imageUrl: i.imageUrl || "",
      barcode: i.barcode || "",
      updated: i.updated,
    }));

  const liveSpaces: SpaceRecord[] = input.spaces
    .filter((s) => !s.deleted)
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN"),
    )
    .map((s, idx) => ({
      name: s.name,
      places: normalizePlaces(s.places),
      sortOrder: idx,
      updated: s.updated,
    }));

  const liveTags: PresetTagRecord[] = input.presetTags
    .filter((t) => !t.deleted)
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN"),
    )
    .map((t, idx) => ({
      name: t.name,
      sortOrder: idx,
      updated: t.updated,
    }));

  const liveLayouts: UnitLayoutRecord[] = (input.unitLayouts || [])
    .filter((l) => !l.deleted)
    .sort(
      (a, b) =>
        a.room.localeCompare(b.room, "zh-CN") ||
        a.name.localeCompare(b.name, "zh-CN") ||
        a.id.localeCompare(b.id),
    )
    .map((l) => ({
      id: l.id,
      room: l.room,
      name: l.name,
      aspectW: l.aspectW,
      aspectH: l.aspectH,
      ...(l.widthCm !== undefined ? { widthCm: l.widthCm } : {}),
      ...(l.heightCm !== undefined ? { heightCm: l.heightCm } : {}),
      ...(l.templateId ? { templateId: l.templateId } : {}),
      layout: l.layout,
      updated: l.updated,
    }));

  return {
    format: BACKUP_FORMAT,
    version: liveLayouts.some((record) => record.layout.mode === "photo")
      ? BACKUP_VERSION
      : 2,
    appVersion: input.appVersion,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    items: liveItems,
    spaces: liveSpaces,
    presetTags: liveTags,
    unitLayouts: liveLayouts,
  };
}

function parseSpacesArray(rawSpaces: unknown): SpaceRecord[] {
  if (!Array.isArray(rawSpaces)) return [];
  const byName = new Map<
    string,
    { name: string; places: string[]; sortOrder: number; updated: number }
  >();
  for (let i = 0; i < rawSpaces.length; i++) {
    const entry = rawSpaces[i];
    if (!isPlainObject(entry)) continue;
    if (entry.deleted === true) continue;
    const rawName = typeof entry.name === "string" ? entry.name.trim() : "";
    if (!rawName || rawName.length > 100) continue;
    const places = normalizePlaces(entry.places);
    const sortOrder =
      typeof entry.sortOrder === "number" &&
      Number.isSafeInteger(entry.sortOrder) &&
      entry.sortOrder >= 0
        ? entry.sortOrder
        : i;
    const updated =
      typeof entry.updated === "number" &&
      Number.isFinite(entry.updated) &&
      entry.updated >= 0
        ? entry.updated
        : 0;
    const prev = byName.get(rawName);
    if (prev) {
      prev.places = normalizePlaces([...prev.places, ...places]);
      prev.updated = Math.max(prev.updated, updated);
      prev.sortOrder = Math.min(prev.sortOrder, sortOrder);
    } else {
      byName.set(rawName, { name: rawName, places, sortOrder, updated });
    }
  }
  return Array.from(byName.values())
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN"),
    )
    .map((s, idx) => ({
      name: s.name,
      places: s.places,
      sortOrder: idx,
      updated: s.updated,
    }));
}

function parsePresetTagsArray(rawTags: unknown): PresetTagRecord[] {
  if (!Array.isArray(rawTags)) return [];
  const collected: PresetTagRecord[] = [];
  const seenLower = new Set<string>();
  for (let i = 0; i < rawTags.length; i++) {
    const entry = rawTags[i];
    let rawName: unknown = "";
    let sortOrder = i;
    let updated = 0;
    if (typeof entry === "string") {
      rawName = entry;
    } else if (isPlainObject(entry)) {
      if (entry.deleted === true) continue;
      rawName = entry.name;
      if (
        typeof entry.sortOrder === "number" &&
        Number.isSafeInteger(entry.sortOrder) &&
        entry.sortOrder >= 0
      ) {
        sortOrder = entry.sortOrder;
      }
      if (
        typeof entry.updated === "number" &&
        Number.isFinite(entry.updated) &&
        entry.updated >= 0
      ) {
        updated = entry.updated;
      }
    } else {
      continue;
    }
    const clean = normalizeTag(rawName);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenLower.has(key)) continue;
    seenLower.add(key);
    collected.push({ name: clean, sortOrder, updated });
  }
  return collected
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN"),
    )
    .map((t, idx) => ({
      name: t.name,
      sortOrder: idx,
      updated: t.updated,
    }));
}

function parseUnitLayoutsArray(rawLayouts: unknown): {
  unitLayouts: UnitLayoutRecord[];
  skipped: number;
} {
  if (!Array.isArray(rawLayouts)) return { unitLayouts: [], skipped: 0 };
  let skipped = 0;
  const byId = new Map<string, UnitLayoutRecord>();
  const byUnitKey = new Map<string, UnitLayoutRecord>();

  for (const entry of rawLayouts) {
    if (!isPlainObject(entry)) {
      skipped++;
      continue;
    }
    if (entry.deleted === true) continue;
    const clean = sanitizeUnitLayoutRecord(entry);
    if (!clean) {
      skipped++;
      continue;
    }
    const cleanEntry: UnitLayoutRecord = {
      id: clean.id,
      room: clean.room,
      name: clean.name,
      aspectW: clean.aspectW,
      aspectH: clean.aspectH,
      ...(clean.widthCm !== undefined ? { widthCm: clean.widthCm } : {}),
      ...(clean.heightCm !== undefined ? { heightCm: clean.heightCm } : {}),
      ...(clean.templateId ? { templateId: clean.templateId } : {}),
      layout: clean.layout,
      updated: clean.updated,
    };
    const prevById = byId.get(cleanEntry.id);
    if (prevById && prevById.updated > cleanEntry.updated) continue;

    const key = unitKey(cleanEntry.room, cleanEntry.name);
    const prevByKey = byUnitKey.get(key);
    if (prevByKey && prevByKey.id !== cleanEntry.id) {
      if (prevByKey.updated > cleanEntry.updated) continue;
      byId.delete(prevByKey.id);
    }

    if (prevById) {
      const previousKey = unitKey(prevById.room, prevById.name);
      if (previousKey !== key && byUnitKey.get(previousKey)?.id === cleanEntry.id) {
        byUnitKey.delete(previousKey);
      }
    }
    byId.set(cleanEntry.id, cleanEntry);
    byUnitKey.set(key, cleanEntry);
  }

  return {
    unitLayouts: Array.from(byId.values()),
    skipped,
  };
}

export function parseBackupJson(rawText: string): ParsedBackup {
  if (typeof rawText !== "string") {
    throw Error("backup.json 不是有效的 JSON 格式，请选择屋簿导出的备份压缩包");
  }
  if (rawText.length > MAX_JSON_UNCOMPRESSED_BYTES) {
    throw Error("备份数据过大，无法导入");
  }
  const cleanText = rawText.replace(/^\uFEFF/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleanText);
  } catch {
    throw Error("backup.json 不是有效的 JSON 格式，请选择屋簿导出的备份压缩包");
  }
  if (!isPlainObject(parsed)) {
    throw Error("压缩包内的 backup.json 格式无效，请选择屋簿导出的备份压缩包");
  }
  if (parsed.format !== BACKUP_FORMAT) {
    throw Error("压缩包内的 backup.json 格式无效，请选择屋簿导出的备份压缩包");
  }
  if (
    typeof parsed.version !== "number" ||
    !Number.isSafeInteger(parsed.version) ||
    parsed.version < 1
  ) {
    throw Error("压缩包内的 backup.json 格式无效，请选择屋簿导出的备份压缩包");
  }
  if (parsed.version > BACKUP_VERSION) {
    throw Error(
      `该备份由更新版本的屋簿导出（格式 v${parsed.version}），请先更新应用后再导入`,
    );
  }
  if (!Array.isArray(parsed.items)) {
    throw Error("压缩包内 backup.json 缺少物品清单数据，无法导入");
  }
  if (parsed.items.length > MAX_BACKUP_ITEMS) {
    throw Error(`备份物品数量超过上限（最多 ${MAX_BACKUP_ITEMS} 条），无法导入`);
  }

  const warnings: string[] = [];
  const spaces = parseSpacesArray(parsed.spaces);
  const presetTags = parsePresetTagsArray(parsed.presetTags);
  const { unitLayouts, skipped: skippedLayouts } = parseUnitLayoutsArray(
    parsed.unitLayouts,
  );
  const fallbackRoom = spaces[0]?.name || "其他";

  let skippedItems = 0;
  let badExpiry = 0;
  let fallbackRoomCount = 0;
  const fallbackNow = Date.now();
  const itemById = new Map<string, Item>();

  for (const entry of parsed.items) {
    if (!isPlainObject(entry)) {
      skippedItems++;
      continue;
    }
    if (entry.deleted === true) continue;

    const id = typeof entry.id === "string" ? entry.id.trim() : "";
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    if (
      !id ||
      id.length > 128 ||
      !name ||
      name.length > 200 ||
      typeof entry.quantity !== "number" ||
      !Number.isSafeInteger(entry.quantity) ||
      entry.quantity < 0 ||
      entry.quantity > 9999999
    ) {
      skippedItems++;
      continue;
    }

    const rawRoom =
      typeof entry.room === "string"
        ? entry.room.trim().slice(0, 100).trim()
        : "";
    const room = rawRoom || fallbackRoom;
    if (!rawRoom) fallbackRoomCount++;

    const place =
      typeof entry.place === "string"
        ? entry.place.trim().slice(0, 200).trim()
        : "";
    const zoneId =
      typeof entry.zoneId === "string"
        ? entry.zoneId.trim().slice(0, 128).trim()
        : "";
    const zoneName =
      typeof entry.zoneName === "string"
        ? entry.zoneName.trim().slice(0, 64).trim()
        : "";
    const unit =
      typeof entry.unit === "string" && entry.unit.trim()
        ? entry.unit.trim().slice(0, 32).trim()
        : "件";
    const min =
      typeof entry.min === "number" &&
      Number.isSafeInteger(entry.min) &&
      entry.min >= 0 &&
      entry.min <= 9999999
        ? entry.min
        : 0;

    const expiryRaw =
      typeof entry.expiry === "string" ? entry.expiry.trim() : "";
    let expiry = "";
    if (expiryRaw) {
      if (validDate(expiryRaw)) {
        expiry = expiryRaw;
      } else {
        badExpiry++;
      }
    }

    const kind =
      typeof entry.kind === "string" && VALID_KINDS.has(entry.kind)
        ? entry.kind
        : "box";
    const tags = normalizeTags(entry.tags, MAX_ITEM_TAGS);
    const note = normalizeNote(entry.note);
    const icon =
      typeof entry.icon === "string" && isValidIconId(entry.icon.trim())
        ? entry.icon.trim()
        : "";
    const imageAssetId = isValidAssetId(entry.imageAssetId)
      ? entry.imageAssetId
      : "";
    const imageUrl = isValidHttpsUrl(entry.imageUrl) ? entry.imageUrl : "";
    const barcode =
      typeof entry.barcode === "string"
        ? entry.barcode.trim().slice(0, 512).trim()
        : "";
    const updated =
      typeof entry.updated === "number" &&
      Number.isFinite(entry.updated) &&
      entry.updated >= 0
        ? entry.updated
        : fallbackNow;

    const pendingLocation = normalizeOriginalLocation(entry.pendingLocation);
    const normalized: Item = {
      id,
      name,
      room: pendingLocation ? PENDING_PLACEMENT_ROOM : room,
      place: pendingLocation ? "" : place,
      zoneId: pendingLocation ? "" : zoneId,
      zoneName: pendingLocation ? "" : zoneName,
      pendingLocation,
      quantity: entry.quantity,
      unit,
      min,
      expiry,
      kind,
      tags,
      note,
      icon,
      imageAssetId,
      imageUrl,
      barcode,
      updated,
    };

    const existing = itemById.get(id);
    if (!existing || normalized.updated > existing.updated) {
      itemById.set(id, normalized);
    }
  }

  const items = Array.from(itemById.values());

  if (skippedItems > 0) {
    warnings.push(`已跳过 ${skippedItems} 条格式异常的物品记录`);
  }
  if (fallbackRoomCount > 0) {
    warnings.push(
      `已为 ${fallbackRoomCount} 条缺少空间的物品默认归入「${fallbackRoom}」`,
    );
  }
  if (badExpiry > 0) {
    warnings.push(`已清除 ${badExpiry} 条无效到期日期`);
  }
  if (skippedLayouts > 0) {
    warnings.push(`已跳过 ${skippedLayouts} 条格式异常的单元布局`);
  }

  if (
    items.length === 0 &&
    spaces.length === 0 &&
    presetTags.length === 0 &&
    unitLayouts.length === 0
  ) {
    throw Error("该备份压缩包中没有可导入的数据");
  }

  return {
    exportedAt:
      typeof parsed.exportedAt === "string" ? parsed.exportedAt.trim() : "",
    appVersion:
      typeof parsed.appVersion === "string" ? parsed.appVersion.trim() : "",
    items,
    spaces,
    presetTags,
    unitLayouts,
    assets: {},
    warnings,
  };
}

export function planImport(
  current: {
    items: Item[];
    spaces: SpaceRecord[];
    presetTags: PresetTagRecord[];
    unitLayouts?: UnitLayoutRecord[];
  },
  backup: ParsedBackup,
  mode: ImportMode,
): ImportPlanSummary {
  const liveItems = current.items.filter((i) => !i.deleted);
  const liveById = new Map(liveItems.map((i) => [i.id, i]));
  const layoutMerge = planBackupLayoutMerge(
    current.unitLayouts || [],
    backup.unitLayouts,
    liveItems,
    backup.items,
  );
  const effectiveMode = layoutMerge.confirmation ? "merge" : mode;

  let addedItems = 0;
  let updatedItems = 0;
  let keptItems = 0;
  let removedItems = 0;

  if (effectiveMode === "merge") {
    for (const b of backup.items) {
      const cur = liveById.get(b.id);
      if (!cur) {
        addedItems++;
      } else if (b.updated > cur.updated) {
        updatedItems++;
      }
    }
    keptItems = liveItems.length - updatedItems;
  } else {
    const backupIds = new Set(backup.items.map((i) => i.id));
    for (const b of backup.items) {
      if (liveById.has(b.id)) {
        updatedItems++;
      } else {
        addedItems++;
      }
    }
    for (const cur of liveItems) {
      if (!backupIds.has(cur.id)) {
        removedItems++;
      }
    }
  }

  return {
    mode: effectiveMode,
    totalBackupItems: backup.items.length,
    addedItems,
    updatedItems,
    keptItems,
    removedItems,
    spaceCount: backup.spaces.length,
    tagCount: backup.presetTags.length,
    layoutCount: backup.unitLayouts.length,
    assetCount: Object.keys(backup.assets).length,
    layoutConflicts: layoutMerge.conflicts,
    stagedItems: layoutMerge.stagedItems,
    layoutConfirmation: layoutMerge.confirmation,
  };
}

export function collectReferencedAssetIds(
  items: readonly Item[],
  unitLayouts: readonly UnitLayoutRecord[] = [],
): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (!item.deleted && isValidAssetId(item.imageAssetId)) {
      ids.add(item.imageAssetId);
    }
  }
  for (const record of unitLayouts) {
    if (record.deleted) continue;
    const assetId = getLayoutAssetId(record.layout);
    if (assetId) ids.add(assetId);
  }
  return ids;
}

export function validateBackupPayload(payload: BackupPayload, assetCount: number) {
  if (payload.items.length > MAX_BACKUP_ITEMS) {
    throw Error(`物品数量超过可恢复的备份上限（${MAX_BACKUP_ITEMS} 条）`);
  }
  if (assetCount > MAX_BACKUP_ASSETS) {
    throw Error(`图片数量超过可恢复的备份上限（${MAX_BACKUP_ASSETS} 张）`);
  }
  if (
    !payload.items.length && !payload.spaces.length &&
    !payload.presetTags.length && !payload.unitLayouts?.length
  ) {
    throw Error("当前没有可备份的数据");
  }
}

export function buildBackupZip(input: {
  items: Item[];
  spaces: SpaceRecord[];
  presetTags: PresetTagRecord[];
  unitLayouts?: UnitLayoutRecord[];
  assetFiles?: Record<string, Uint8Array>;
  appVersion: string;
  exportedAt?: string;
}): { bytes: Uint8Array; itemCount: number; assetCount: number } {
  const payload = buildBackupPayload({
    items: input.items,
    spaces: input.spaces,
    presetTags: input.presetTags,
    unitLayouts: input.unitLayouts,
    appVersion: input.appVersion,
    exportedAt: input.exportedAt,
  });
  const referencedIds = collectReferencedAssetIds(
    payload.items,
    payload.unitLayouts,
  );
  validateBackupPayload(payload, referencedIds.size);
  const jsonBytes = strToU8(JSON.stringify(payload));
  if (jsonBytes.byteLength > MAX_JSON_UNCOMPRESSED_BYTES) {
    throw Error("备份数据超过可恢复的大小上限");
  }
  const files: Zippable = { "backup.json": [jsonBytes, { level: 6 }] };
  let totalUncompressed = jsonBytes.byteLength;
  let imageBytes = 0;
  let assetCount = 0;
  for (const assetId of referencedIds) {
    const data = input.assetFiles?.[assetId];
    if (isValidAssetId(assetId) && data && data.byteLength > 0) {
      totalUncompressed += data.byteLength;
      imageBytes += data.byteLength;
      if (
        data.byteLength > MAX_ASSET_BYTES ||
        totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES ||
        imageBytes >= MAX_BACKUP_BYTES
      ) {
        throw Error("备份图片超过可恢复的大小上限");
      }
      files[`images/${assetId}.jpg`] = [data, { level: 0 }];
      assetCount++;
    }
  }

  const bytes = zipSync(files);
  if (bytes.byteLength > MAX_BACKUP_BYTES) {
    throw Error("备份压缩包超过可恢复的大小上限（50 MB）");
  }
  return {
    bytes,
    itemCount: payload.items.length,
    assetCount,
  };
}

const IMAGE_ENTRY_RE = /^(?:[^/]+\/)?images\/([a-f0-9]{64})\.(jpe?g|png|webp)$/i;

function normalizeZipPath(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const slashNorm = raw.replace(/\\/g, "/");
  if (!slashNorm || slashNorm.endsWith("/")) return null;
  let cleaned = slashNorm.replace(/^\/+/, "");
  while (cleaned.startsWith("./")) {
    cleaned = cleaned.slice(2);
  }
  if (!cleaned) return null;
  const parts = cleaned.split("/");
  if (parts.some((seg) => !seg || seg === "." || seg === "..")) {
    return null;
  }
  if (parts[0] === "__MACOSX" || parts[parts.length - 1] === ".DS_Store") {
    return null;
  }
  return parts.join("/");
}

export function parseBackupZip(zipBytes: Uint8Array): ParsedBackup {
  if (zipBytes.byteLength <= 0) {
    throw Error("所选备份文件为空");
  }
  if (zipBytes.byteLength > MAX_BACKUP_BYTES) {
    throw Error("备份文件过大（超过 50 MB），无法导入");
  }
  if (!isZipBytes(zipBytes)) {
    throw Error("请选择屋簿导出的 .zip 备份压缩包");
  }

  let acceptedEntries = 0;
  let totalUncompressed = 0;
  let limitExceeded = false;

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(zipBytes, {
      filter(info) {
        const norm = normalizeZipPath(info.name);
        if (!norm) return false;
        const parts = norm.split("/");
        const isBackupJson =
          parts.length <= 2 &&
          parts[parts.length - 1].toLowerCase() === "backup.json";
        const isImage = IMAGE_ENTRY_RE.test(norm);
        if (!isBackupJson && !isImage) return false;
        if (info.originalSize < 0) {
          limitExceeded = true;
          return false;
        }
        if (isBackupJson && info.originalSize > MAX_JSON_UNCOMPRESSED_BYTES) {
          limitExceeded = true;
          return false;
        }
        if (isImage && info.originalSize > MAX_ASSET_BYTES) {
          limitExceeded = true;
          return false;
        }
        if (
          acceptedEntries >= MAX_ZIP_ENTRIES ||
          totalUncompressed + info.originalSize > MAX_TOTAL_UNCOMPRESSED_BYTES
        ) {
          limitExceeded = true;
          return false;
        }
        acceptedEntries++;
        totalUncompressed += info.originalSize;
        return true;
      },
    });
  } catch {
    throw Error("压缩包已损坏或格式不受支持，请选择屋簿导出的 .zip 备份文件");
  }

  if (limitExceeded) {
    throw Error("备份压缩包解压后体积过大，无法导入");
  }

  const normalizedEntries = new Map<string, Uint8Array>();
  let actualTotalBytes = 0;
  for (const [rawKey, entryBytes] of Object.entries(unzipped)) {
    const norm = normalizeZipPath(rawKey);
    if (!norm) continue;
    actualTotalBytes += entryBytes.byteLength;
    if (actualTotalBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw Error("备份压缩包解压后体积过大，无法导入");
    }
    if (!normalizedEntries.has(norm)) {
      normalizedEntries.set(norm, entryBytes);
    }
  }

  let jsonEntryBytes: Uint8Array | null = null;
  let prefix = "";
  for (const [normPath, entryBytes] of normalizedEntries) {
    const parts = normPath.split("/");
    if (parts.length === 1 && parts[0].toLowerCase() === "backup.json") {
      jsonEntryBytes = entryBytes;
      prefix = "";
      break;
    }
  }
  if (!jsonEntryBytes) {
    for (const [normPath, entryBytes] of normalizedEntries) {
      const parts = normPath.split("/");
      if (parts.length === 2 && parts[1].toLowerCase() === "backup.json") {
        jsonEntryBytes = entryBytes;
        prefix = `${parts[0]}/`;
        break;
      }
    }
  }

  if (!jsonEntryBytes) {
    throw Error("压缩包内缺少 backup.json，请选择屋簿导出的 .zip 备份压缩包");
  }
  if (jsonEntryBytes.byteLength > MAX_JSON_UNCOMPRESSED_BYTES) {
    throw Error("备份压缩包解压后体积过大，无法导入");
  }

  const backup = parseBackupJson(strFromU8(jsonEntryBytes));
  const referencedAssetIds = collectReferencedAssetIds(
    backup.items,
    backup.unitLayouts,
  );

  const underPrefix = new Map<string, { ext: string; bytes: Uint8Array }>();
  const atRoot = new Map<string, { ext: string; bytes: Uint8Array }>();
  for (const [normPath, imgBytes] of normalizedEntries) {
    const m = normPath.match(IMAGE_ENTRY_RE);
    if (!m) continue;
    const assetId = m[1].toLowerCase();
    if (!referencedAssetIds.has(assetId)) continue;
    if (imgBytes.byteLength <= 0 || imgBytes.byteLength > MAX_ASSET_BYTES) {
      continue;
    }
    const ext = m[2].toLowerCase();
    const imagesIdx = normPath.toLowerCase().indexOf("images/");
    const entryPrefix = imagesIdx > 0 ? normPath.slice(0, imagesIdx) : "";
    if (entryPrefix === prefix) {
      if (!underPrefix.has(assetId)) underPrefix.set(assetId, { ext, bytes: imgBytes });
    } else if (entryPrefix === "") {
      if (!atRoot.has(assetId)) atRoot.set(assetId, { ext, bytes: imgBytes });
    }
  }

  for (const assetId of referencedAssetIds) {
    const match =
      underPrefix.get(assetId) ?? (prefix ? atRoot.get(assetId) : undefined);
    if (!match) continue;
    const mime =
      match.ext === "png"
        ? "image/png"
        : match.ext === "webp"
          ? "image/webp"
          : "image/jpeg";
    backup.assets[assetId] = { mime, bytes: match.bytes };
  }

  const missingCount = [...referencedAssetIds].filter(
    (id) => !backup.assets[id],
  ).length;
  if (missingCount > 0) {
    backup.warnings.push(
      `有 ${missingCount} 张物品图片未在压缩包中找到，将显示默认图标`,
    );
  }

  return backup;
}
