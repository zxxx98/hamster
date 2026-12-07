import * as SQLite from "expo-sqlite";
import {
  AssetRecord,
  Item,
  PresetTagRecord,
  SpaceRecord,
  TagOp,
  UnitRenameOp,
  applyTagOps,
  defaultPresetTags,
  defaultSpacePlaces,
  getItemNote,
  getItemTags,
  normalizePlaces,
  normalizeOriginalLocation,
  normalizeTags,
  sameTags,
} from "./model";
import {
  UnitLayoutRecord,
  collectZoneMap,
  resolveMergedZoneId,
  sanitizeUnitLayoutRecord,
  sanitizeUnitLayoutSpec,
  unitKey,
} from "./unitLayout";
import { planBackupLayoutMerge } from "./backupLayoutMerge";

export type SqlBindValue = string | number | null;
export type SqlQueryRunner = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: SqlBindValue[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, params?: SqlBindValue[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params?: SqlBindValue[]): Promise<T[]>;
};
export type SqliteAdapter = SqlQueryRunner & {
  withTransactionAsync(fn: (tx: SqlQueryRunner) => Promise<void>): Promise<void>;
};

const schemaSql = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  room TEXT NOT NULL,
  place TEXT NOT NULL DEFAULT '',
  zone_id TEXT NOT NULL DEFAULT '',
  zone_name TEXT NOT NULL DEFAULT '',
  pending_location_json TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT '件',
  min INTEGER NOT NULL DEFAULT 0,
  expiry TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'box',
  tags_json TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '',
  image_asset_id TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  barcode TEXT NOT NULL DEFAULT '',
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  server_seq INTEGER NOT NULL DEFAULT 0,
  dirty INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_items_live_updated
  ON items(deleted, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_dirty
  ON items(dirty) WHERE dirty = 1;
CREATE INDEX IF NOT EXISTS idx_items_barcode
  ON items(barcode) WHERE barcode != '' AND deleted = 0;
CREATE INDEX IF NOT EXISTS idx_items_room
  ON items(room) WHERE deleted = 0;

CREATE TABLE IF NOT EXISTS spaces (
  name TEXT PRIMARY KEY NOT NULL,
  places_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  server_seq INTEGER NOT NULL DEFAULT 0,
  dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS preset_tags (
  name TEXT PRIMARY KEY NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  server_seq INTEGER NOT NULL DEFAULT 0,
  dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS assets (
  asset_id TEXT PRIMARY KEY NOT NULL,
  mime TEXT NOT NULL DEFAULT 'image/jpeg',
  byte_size INTEGER NOT NULL DEFAULT 0,
  local_uri TEXT NOT NULL DEFAULT '',
  uploaded INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assets_pending
  ON assets(uploaded) WHERE uploaded = 0;

CREATE TABLE IF NOT EXISTS unit_layouts (
  id TEXT PRIMARY KEY NOT NULL,
  room TEXT NOT NULL,
  name TEXT NOT NULL,
  aspect_w INTEGER NOT NULL DEFAULT 3,
  aspect_h INTEGER NOT NULL DEFAULT 4,
  width_cm INTEGER,
  height_cm INTEGER,
  template_id TEXT NOT NULL DEFAULT '',
  layout_json TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  server_seq INTEGER NOT NULL DEFAULT 0,
  dirty INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_unit_layouts_room_name
  ON unit_layouts(room, name) WHERE deleted = 0;

CREATE TABLE IF NOT EXISTS sync_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

type RawItemRow = {
  id: string;
  name: string;
  room: string;
  place: string;
  zone_id?: string;
  zone_name?: string;
  pending_location_json?: string;
  quantity: number;
  unit: string;
  min: number;
  expiry: string;
  kind: string;
  tags_json: string;
  note: string;
  icon: string;
  image_asset_id: string;
  image_url: string;
  barcode: string;
  deleted: number;
  updated_at: number;
  server_seq: number;
  dirty: number;
};

type RawSpaceRow = {
  name: string;
  places_json: string;
  sort_order: number;
  deleted: number;
  updated_at: number;
  server_seq: number;
  dirty: number;
};

type RawPresetTagRow = {
  name: string;
  sort_order: number;
  deleted: number;
  updated_at: number;
  server_seq: number;
  dirty: number;
};

type RawAssetRow = {
  asset_id: string;
  mime: string;
  byte_size: number;
  local_uri: string;
  uploaded: number;
  created_at: number;
};

type RawUnitLayoutRow = {
  id: string;
  room: string;
  name: string;
  aspect_w: number;
  aspect_h: number;
  width_cm: number | null;
  height_cm: number | null;
  template_id: string;
  layout_json: string;
  deleted: number;
  updated_at: number;
  server_seq: number;
  dirty: number;
};

function parseJsonArray(raw: string): unknown[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function rowToItem(r: RawItemRow): Item {
  let pendingLocation: Item["pendingLocation"];
  if (r.pending_location_json) {
    try {
      pendingLocation = normalizeOriginalLocation(JSON.parse(r.pending_location_json));
    } catch {
      pendingLocation = undefined;
    }
  }
  return {
    id: r.id,
    name: r.name,
    room: r.room,
    place: r.place,
    zoneId: r.zone_id || "",
    zoneName: r.zone_name || "",
    pendingLocation,
    quantity: r.quantity,
    unit: r.unit,
    min: r.min,
    expiry: r.expiry,
    kind: r.kind,
    tags: normalizeTags(parseJsonArray(r.tags_json)),
    note: r.note,
    icon: r.icon,
    imageAssetId: r.image_asset_id,
    imageUrl: r.image_url,
    barcode: r.barcode,
    updated: r.updated_at,
    deleted: Boolean(r.deleted),
    serverSeq: r.server_seq,
    dirty: Boolean(r.dirty),
  };
}

function rowToSpace(r: RawSpaceRow): SpaceRecord {
  return {
    name: r.name,
    places: normalizePlaces(parseJsonArray(r.places_json)),
    sortOrder: r.sort_order,
    updated: r.updated_at,
    deleted: Boolean(r.deleted),
    serverSeq: r.server_seq,
    dirty: Boolean(r.dirty),
  };
}

function rowToPresetTag(r: RawPresetTagRow): PresetTagRecord {
  return {
    name: r.name,
    sortOrder: r.sort_order,
    updated: r.updated_at,
    deleted: Boolean(r.deleted),
    serverSeq: r.server_seq,
    dirty: Boolean(r.dirty),
  };
}

function rowToAsset(r: RawAssetRow): AssetRecord {
  return {
    assetId: r.asset_id,
    mime: r.mime,
    byteSize: r.byte_size,
    localUri: r.local_uri,
    uploaded: Boolean(r.uploaded),
    createdAt: r.created_at,
  };
}

function rowToUnitLayout(r: RawUnitLayoutRow): UnitLayoutRecord | null {
  let parsedLayout: unknown = null;
  try {
    parsedLayout = JSON.parse(r.layout_json);
  } catch {
    return null;
  }
  return sanitizeUnitLayoutRecord({
    id: r.id,
    room: r.room,
    name: r.name,
    aspectW: r.aspect_w,
    aspectH: r.aspect_h,
    widthCm: r.width_cm ?? undefined,
    heightCm: r.height_cm ?? undefined,
    templateId: r.template_id || undefined,
    layout: parsedLayout,
    updated: r.updated_at,
    deleted: Boolean(r.deleted),
    serverSeq: r.server_seq,
    dirty: Boolean(r.dirty),
  });
}

function samePlaces(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

async function writeItemRow(
  db: SqlQueryRunner,
  item: Item,
  dirty: boolean,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO items (
      id, name, room, place, zone_id, zone_name, pending_location_json, quantity, unit, min, expiry, kind,
      tags_json, note, icon, image_asset_id, image_url, barcode,
      deleted, updated_at, server_seq, dirty
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      room = excluded.room,
      place = excluded.place,
      zone_id = excluded.zone_id,
      zone_name = excluded.zone_name,
      pending_location_json = excluded.pending_location_json,
      quantity = excluded.quantity,
      unit = excluded.unit,
      min = excluded.min,
      expiry = excluded.expiry,
      kind = excluded.kind,
      tags_json = excluded.tags_json,
      note = excluded.note,
      icon = excluded.icon,
      image_asset_id = excluded.image_asset_id,
      image_url = excluded.image_url,
      barcode = excluded.barcode,
      deleted = excluded.deleted,
      updated_at = excluded.updated_at,
      server_seq = MAX(items.server_seq, excluded.server_seq),
      dirty = excluded.dirty`,
    [
      item.id,
      item.name,
      item.room,
      item.place,
      item.zoneId || "",
      item.zoneName || "",
      item.pendingLocation ? JSON.stringify(item.pendingLocation) : "",
      item.quantity,
      item.unit,
      item.min,
      item.expiry,
      item.kind,
      JSON.stringify(getItemTags(item)),
      getItemNote(item),
      item.icon || "",
      item.imageAssetId || "",
      item.imageUrl || "",
      item.barcode || "",
      item.deleted ? 1 : 0,
      item.updated,
      item.serverSeq ?? 0,
      dirty ? 1 : 0,
    ],
  );
}

async function writeSpaceRow(
  db: SqlQueryRunner,
  space: SpaceRecord,
  dirty: boolean,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO spaces (
      name, places_json, sort_order, deleted, updated_at, server_seq, dirty
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET
      places_json = excluded.places_json,
      sort_order = excluded.sort_order,
      deleted = excluded.deleted,
      updated_at = excluded.updated_at,
      server_seq = MAX(spaces.server_seq, excluded.server_seq),
      dirty = excluded.dirty`,
    [
      space.name,
      JSON.stringify(normalizePlaces(space.places)),
      space.sortOrder,
      space.deleted ? 1 : 0,
      space.updated,
      space.serverSeq ?? 0,
      dirty ? 1 : 0,
    ],
  );
}

async function writePresetTagRow(
  db: SqlQueryRunner,
  tag: PresetTagRecord,
  dirty: boolean,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO preset_tags (
      name, sort_order, deleted, updated_at, server_seq, dirty
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET
      sort_order = excluded.sort_order,
      deleted = excluded.deleted,
      updated_at = excluded.updated_at,
      server_seq = MAX(preset_tags.server_seq, excluded.server_seq),
      dirty = excluded.dirty`,
    [
      tag.name,
      tag.sortOrder,
      tag.deleted ? 1 : 0,
      tag.updated,
      tag.serverSeq ?? 0,
      dirty ? 1 : 0,
    ],
  );
}

async function writeUnitLayoutRow(
  db: SqlQueryRunner,
  record: UnitLayoutRecord,
  dirty: boolean,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO unit_layouts (
      id, room, name, aspect_w, aspect_h, width_cm, height_cm,
      template_id, layout_json, deleted, updated_at, server_seq, dirty
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      room = excluded.room,
      name = excluded.name,
      aspect_w = excluded.aspect_w,
      aspect_h = excluded.aspect_h,
      width_cm = excluded.width_cm,
      height_cm = excluded.height_cm,
      template_id = excluded.template_id,
      layout_json = excluded.layout_json,
      deleted = excluded.deleted,
      updated_at = excluded.updated_at,
      server_seq = MAX(unit_layouts.server_seq, excluded.server_seq),
      dirty = excluded.dirty`,
    [
      record.id,
      record.room,
      record.name,
      record.aspectW,
      record.aspectH,
      record.widthCm ?? null,
      record.heightCm ?? null,
      record.templateId || "",
      JSON.stringify(record.layout),
      record.deleted ? 1 : 0,
      record.updated,
      record.serverSeq ?? 0,
      dirty ? 1 : 0,
    ],
  );
}

async function fetchAllItems(db: SqlQueryRunner): Promise<Item[]> {
  const rows = await db.getAllAsync<RawItemRow>(
    "SELECT * FROM items ORDER BY updated_at DESC",
  );
  return rows.map(rowToItem);
}

async function fetchAllSpaces(db: SqlQueryRunner): Promise<SpaceRecord[]> {
  const rows = await db.getAllAsync<RawSpaceRow>(
    "SELECT * FROM spaces ORDER BY sort_order ASC, name ASC",
  );
  return rows.map(rowToSpace);
}

async function fetchAllPresetTags(
  db: SqlQueryRunner,
): Promise<PresetTagRecord[]> {
  const rows = await db.getAllAsync<RawPresetTagRow>(
    "SELECT * FROM preset_tags ORDER BY sort_order ASC, name ASC",
  );
  return rows.map(rowToPresetTag);
}

async function fetchAllAssets(db: SqlQueryRunner): Promise<AssetRecord[]> {
  const rows = await db.getAllAsync<RawAssetRow>("SELECT * FROM assets");
  return rows.map(rowToAsset);
}

async function fetchAllUnitLayouts(
  db: SqlQueryRunner,
): Promise<UnitLayoutRecord[]> {
  const rows = await db.getAllAsync<RawUnitLayoutRow>(
    "SELECT * FROM unit_layouts ORDER BY updated_at DESC, id ASC",
  );
  return rows
    .map(rowToUnitLayout)
    .filter((x): x is UnitLayoutRecord => x !== null);
}

async function ensureColumnsMigrated(adapter: SqliteAdapter): Promise<void> {
  const cols = await adapter.getAllAsync<{ name: string }>(
    "PRAGMA table_info(items)",
  );
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has("zone_id")) {
    await adapter.execAsync(
      "ALTER TABLE items ADD COLUMN zone_id TEXT NOT NULL DEFAULT '';",
    );
  }
  if (!colNames.has("zone_name")) {
    await adapter.execAsync(
      "ALTER TABLE items ADD COLUMN zone_name TEXT NOT NULL DEFAULT '';",
    );
  }
  if (!colNames.has("pending_location_json")) {
    await adapter.execAsync(
      "ALTER TABLE items ADD COLUMN pending_location_json TEXT NOT NULL DEFAULT '';",
    );
  }
}

export function createDbRepo(openAdapter: () => Promise<SqliteAdapter>) {
  let adapterPromise: Promise<SqliteAdapter> | null = null;

  async function init(): Promise<SqliteAdapter> {
    const adapter = await openAdapter();
    await adapter.execAsync(schemaSql);
    await ensureColumnsMigrated(adapter);
    const initialized = await adapter.getFirstAsync<{ value: string }>(
      "SELECT value FROM sync_meta WHERE key = ?",
      ["initialized"],
    );
    if (!initialized) {
      await adapter.withTransactionAsync(async (tx) => {
        const again = await tx.getFirstAsync<{ value: string }>(
          "SELECT value FROM sync_meta WHERE key = ?",
          ["initialized"],
        );
        if (again) return;
        const spaceEntries = Object.entries(defaultSpacePlaces);
        for (let i = 0; i < spaceEntries.length; i++) {
          const [name, places] = spaceEntries[i];
          await writeSpaceRow(
            tx,
            {
              name,
              places,
              sortOrder: i,
              updated: 0,
              deleted: false,
              serverSeq: 0,
            },
            false,
          );
        }
        for (let i = 0; i < defaultPresetTags.length; i++) {
          await writePresetTagRow(
            tx,
            {
              name: defaultPresetTags[i],
              sortOrder: i,
              updated: 0,
              deleted: false,
              serverSeq: 0,
            },
            false,
          );
        }
        await tx.runAsync(
          "INSERT OR IGNORE INTO sync_meta (key, value) VALUES (?, ?)",
          ["schema_version", "1"],
        );
        await tx.runAsync(
          "INSERT OR IGNORE INTO sync_meta (key, value) VALUES (?, ?)",
          ["last_seq", "0"],
        );
        await tx.runAsync(
          "INSERT OR IGNORE INTO sync_meta (key, value) VALUES (?, ?)",
          ["initialized", "1"],
        );
      });
    }
    return adapter;
  }

  function getDb(): Promise<SqliteAdapter> {
    if (!adapterPromise) {
      adapterPromise = init().catch((err) => {
        adapterPromise = null;
        throw err;
      });
    }
    return adapterPromise;
  }

  return {
    async loadAllData(): Promise<{
      items: Item[];
      spaces: SpaceRecord[];
      presetTags: PresetTagRecord[];
      assets: AssetRecord[];
      unitLayouts: UnitLayoutRecord[];
    }> {
      const db = await getDb();
      const [items, spaces, presetTags, assets, unitLayouts] = await Promise.all([
        fetchAllItems(db),
        fetchAllSpaces(db),
        fetchAllPresetTags(db),
        fetchAllAssets(db),
        fetchAllUnitLayouts(db),
      ]);
      return { items, spaces, presetTags, assets, unitLayouts };
    },

    async loadBackupSnapshot() {
      const db = await getDb();
      let snapshot!: {
        items: Item[];
        spaces: SpaceRecord[];
        presetTags: PresetTagRecord[];
        unitLayouts: UnitLayoutRecord[];
      };
      await db.withTransactionAsync(async (tx) => {
        const items = await fetchAllItems(tx);
        const spaces = await fetchAllSpaces(tx);
        const presetTags = await fetchAllPresetTags(tx);
        const unitLayouts = await fetchAllUnitLayouts(tx);
        snapshot = { items, spaces, presetTags, unitLayouts };
      });
      return snapshot;
    },

    async upsertItem(item: Item): Promise<void> {
      const db = await getDb();
      await writeItemRow(db, { ...item, dirty: true }, true);
    },

    async saveSpacesWithRenames(
      nextSpacePlaces: Record<string, string[]>,
      renames: [string, string][],
      unitRenames: UnitRenameOp[] = [],
      now = Date.now(),
    ): Promise<{
      items: Item[];
      spaces: SpaceRecord[];
      unitLayouts: UnitLayoutRecord[];
    }> {
      const db = await getDb();
      const cleaned: Record<string, string[]> = Object.create(null);
      for (const [rawName, rawPlaces] of Object.entries(nextSpacePlaces)) {
        const name = rawName.trim();
        if (!name) continue;
        cleaned[name] = normalizePlaces(rawPlaces);
      }
      const resolveRoom = (r: string) => {
        let cur = r;
        for (const [from, to] of renames) {
          if (cur === from) cur = to;
        }
        return cur;
      };
      const resolveUnit = (resolvedRoom: string, place: string) => {
        let cur = place;
        for (const op of unitRenames) {
          if (op.room === resolvedRoom && cur === op.from) cur = op.to;
        }
        return cur;
      };

      await db.withTransactionAsync(async (tx) => {
        const existingSpaces = new Map(
          (await fetchAllSpaces(tx)).map((s) => [s.name, s]),
        );
        const removedUnits = new Set<string>();
        for (const space of existingSpaces.values()) {
          if (space.deleted) continue;
          const nextRoom = resolveRoom(space.name);
          for (const place of space.places) {
            const nextPlace = resolveUnit(nextRoom, place);
            if (!cleaned[nextRoom]?.includes(nextPlace)) {
              removedUnits.add(unitKey(nextRoom, nextPlace));
            }
          }
        }

        if (renames.length || unitRenames.length || removedUnits.size) {
          const liveItems = (await fetchAllItems(tx)).filter((i) => !i.deleted);
          const unitsWithItems = new Set<string>();
          for (const it of liveItems) {
            if (it.pendingLocation) continue;
            const nextRoom = resolveRoom(it.room);
            const nextPlace = resolveUnit(nextRoom, it.place);
            unitsWithItems.add(unitKey(nextRoom, nextPlace));
            if (nextRoom !== it.room || nextPlace !== it.place) {
              await writeItemRow(
                tx,
                {
                  ...it,
                  room: nextRoom,
                  place: nextPlace,
                  updated: now,
                  dirty: true,
                },
                true,
              );
            }
          }

          const liveLayouts = (await fetchAllUnitLayouts(tx)).filter(
            (l) => !l.deleted,
          );
          const occupiedKeys = new Set<string>();
          for (const l of liveLayouts) {
            const nextRoom = resolveRoom(l.room);
            const nextName = resolveUnit(nextRoom, l.name);
            const key = unitKey(nextRoom, nextName);
            const changed = nextRoom !== l.room || nextName !== l.name;
            if (
              occupiedKeys.has(key) ||
              (removedUnits.has(key) && !unitsWithItems.has(key))
            ) {
              await writeUnitLayoutRow(
                tx,
                { ...l, deleted: true, updated: now },
                true,
              );
              continue;
            }
            occupiedKeys.add(key);
            if (changed) {
              await writeUnitLayoutRow(
                tx,
                { ...l, room: nextRoom, name: nextName, updated: now },
                true,
              );
            }
          }
        }
        const nextEntries = Object.entries(cleaned);
        for (let i = 0; i < nextEntries.length; i++) {
          const [name, places] = nextEntries[i];
          const prev = existingSpaces.get(name);
          const changed =
            !prev ||
            prev.deleted ||
            prev.sortOrder !== i ||
            !samePlaces(prev.places, places);
          await writeSpaceRow(
            tx,
            {
              name,
              places,
              sortOrder: i,
              deleted: false,
              updated: changed ? now : prev.updated,
              serverSeq: prev?.serverSeq ?? 0,
            },
            changed ? true : Boolean(prev?.dirty),
          );
        }
        for (const prev of existingSpaces.values()) {
          if (!prev.deleted && !(prev.name in cleaned)) {
            await writeSpaceRow(
              tx,
              {
                ...prev,
                deleted: true,
                updated: now,
              },
              true,
            );
          }
        }
      });

      const [items, spaces, unitLayouts] = await Promise.all([
        fetchAllItems(db),
        fetchAllSpaces(db),
        fetchAllUnitLayouts(db),
      ]);
      return { items, spaces, unitLayouts };
    },

    async addUnitToSpace(
      room: string,
      unitName: string,
      now = Date.now(),
    ): Promise<{
      items: Item[];
      spaces: SpaceRecord[];
      unitLayouts: UnitLayoutRecord[];
    }> {
      const db = await getDb();
      const cleanRoom = room.trim();
      const cleanUnit = unitName.trim();
      if (cleanRoom && cleanUnit) {
        await db.withTransactionAsync(async (tx) => {
          const allSpaces = await fetchAllSpaces(tx);
          const existing = allSpaces.find((s) => s.name === cleanRoom);
          if (existing) {
            const nextPlaces = normalizePlaces([...existing.places, cleanUnit]);
            if (existing.deleted || !samePlaces(existing.places, nextPlaces)) {
              await writeSpaceRow(
                tx,
                {
                  ...existing,
                  places: nextPlaces,
                  deleted: false,
                  updated: now,
                },
                true,
              );
            }
          } else {
            const maxOrder = allSpaces
              .filter((s) => !s.deleted)
              .reduce((max, s) => Math.max(max, s.sortOrder), -1);
            await writeSpaceRow(
              tx,
              {
                name: cleanRoom,
                places: [cleanUnit],
                sortOrder: maxOrder + 1,
                deleted: false,
                updated: now,
                serverSeq: 0,
              },
              true,
            );
          }
        });
      }
      const [items, spaces, unitLayouts] = await Promise.all([
        fetchAllItems(db),
        fetchAllSpaces(db),
        fetchAllUnitLayouts(db),
      ]);
      return { items, spaces, unitLayouts };
    },

    async renameUnitInSpace(
      room: string,
      fromName: string,
      toName: string,
      now = Date.now(),
    ): Promise<{
      items: Item[];
      spaces: SpaceRecord[];
      unitLayouts: UnitLayoutRecord[];
    }> {
      const db = await getDb();
      const cleanRoom = room.trim();
      const cleanFrom = fromName.trim();
      const cleanTo = toName.trim();
      if (cleanRoom && cleanFrom && cleanTo && cleanFrom !== cleanTo) {
        await db.withTransactionAsync(async (tx) => {
          const allSpaces = await fetchAllSpaces(tx);
          const existing = allSpaces.find((s) => s.name === cleanRoom);
          if (existing && !existing.deleted) {
            const replaced = existing.places.map((p) =>
              p === cleanFrom ? cleanTo : p,
            );
            if (!replaced.includes(cleanTo)) replaced.push(cleanTo);
            const nextPlaces = normalizePlaces(replaced);
            if (!samePlaces(existing.places, nextPlaces)) {
              await writeSpaceRow(
                tx,
                { ...existing, places: nextPlaces, updated: now },
                true,
              );
            }
          } else {
            const maxOrder = allSpaces
              .filter((s) => !s.deleted)
              .reduce((max, s) => Math.max(max, s.sortOrder), -1);
            await writeSpaceRow(
              tx,
              {
                name: cleanRoom,
                places: [cleanTo],
                sortOrder: existing ? existing.sortOrder : maxOrder + 1,
                deleted: false,
                updated: now,
                serverSeq: existing?.serverSeq ?? 0,
              },
              true,
            );
          }

          const liveItems = (await fetchAllItems(tx)).filter((i) => !i.deleted);
          for (const it of liveItems) {
            if (it.room === cleanRoom && it.place === cleanFrom) {
              await writeItemRow(
                tx,
                { ...it, place: cleanTo, updated: now, dirty: true },
                true,
              );
            }
          }

          const liveLayouts = (await fetchAllUnitLayouts(tx)).filter(
            (l) => !l.deleted,
          );
          const existingTarget = liveLayouts.find(
            (l) => l.room === cleanRoom && l.name === cleanTo,
          );
          for (const l of liveLayouts) {
            if (l.room === cleanRoom && l.name === cleanFrom) {
              if (existingTarget && existingTarget.id !== l.id) {
                await writeUnitLayoutRow(
                  tx,
                  { ...existingTarget, deleted: true, updated: now },
                  true,
                );
              }
              await writeUnitLayoutRow(
                tx,
                { ...l, name: cleanTo, updated: now },
                true,
              );
            }
          }
        });
      }
      const [items, spaces, unitLayouts] = await Promise.all([
        fetchAllItems(db),
        fetchAllSpaces(db),
        fetchAllUnitLayouts(db),
      ]);
      return { items, spaces, unitLayouts };
    },

    async saveUnitLayout(
      record: UnitLayoutRecord,
      mergeMap: Record<string, string> = {},
      now = Date.now(),
    ): Promise<{
      items: Item[];
      spaces: SpaceRecord[];
      unitLayouts: UnitLayoutRecord[];
    }> {
      const db = await getDb();
      const cleanRoom = record.room.trim();
      const cleanName = record.name.trim();
      const cleanLayout = sanitizeUnitLayoutSpec(record.layout);
      if (!cleanRoom || !cleanName || !cleanLayout) {
        throw Error("单元布局数据无效");
      }

      const normalizedRecord: UnitLayoutRecord = {
        ...record,
        room: cleanRoom,
        name: cleanName,
        layout: cleanLayout,
        updated: now,
        deleted: false,
        dirty: true,
      };

      await db.withTransactionAsync(async (tx) => {
        const allSpaces = await fetchAllSpaces(tx);
        const existingSpace = allSpaces.find((s) => s.name === cleanRoom);
        if (existingSpace) {
          const nextPlaces = normalizePlaces([...existingSpace.places, cleanName]);
          if (
            existingSpace.deleted ||
            !samePlaces(existingSpace.places, nextPlaces)
          ) {
            await writeSpaceRow(
              tx,
              {
                ...existingSpace,
                places: nextPlaces,
                deleted: false,
                updated: now,
              },
              true,
            );
          }
        } else {
          const maxOrder = allSpaces
            .filter((s) => !s.deleted)
            .reduce((max, s) => Math.max(max, s.sortOrder), -1);
          await writeSpaceRow(
            tx,
            {
              name: cleanRoom,
              places: [cleanName],
              sortOrder: maxOrder + 1,
              deleted: false,
              updated: now,
              serverSeq: 0,
            },
            true,
          );
        }

        const allLayouts = await fetchAllUnitLayouts(tx);
        for (const prev of allLayouts) {
          if (
            !prev.deleted &&
            prev.id !== normalizedRecord.id &&
            prev.room === cleanRoom &&
            prev.name === cleanName
          ) {
            await writeUnitLayoutRow(
              tx,
              { ...prev, deleted: true, updated: now },
              true,
            );
          }
        }

        await writeUnitLayoutRow(tx, normalizedRecord, true);

        const zoneMap = collectZoneMap(cleanLayout);
        const liveItems = (await fetchAllItems(tx)).filter((i) => !i.deleted);
        for (const it of liveItems) {
          if (it.room !== cleanRoom || it.place !== cleanName) continue;
          const curId = (it.zoneId || "").trim();
          if (!curId) {
            if (it.zoneName) {
              await writeItemRow(
                tx,
                { ...it, zoneId: "", zoneName: "", updated: now, dirty: true },
                true,
              );
            }
            continue;
          }
          const resolvedId = resolveMergedZoneId(curId, mergeMap);
          const nextZoneName = zoneMap.get(resolvedId);
          if (nextZoneName) {
            if (resolvedId !== curId || (it.zoneName || "") !== nextZoneName) {
              await writeItemRow(
                tx,
                {
                  ...it,
                  zoneId: resolvedId,
                  zoneName: nextZoneName,
                  updated: now,
                  dirty: true,
                },
                true,
              );
            }
          } else {
            await writeItemRow(
              tx,
              { ...it, zoneId: "", zoneName: "", updated: now, dirty: true },
              true,
            );
          }
        }
      });

      const [items, spaces, unitLayouts] = await Promise.all([
        fetchAllItems(db),
        fetchAllSpaces(db),
        fetchAllUnitLayouts(db),
      ]);
      return { items, spaces, unitLayouts };
    },

    async deleteUnitLayout(
      layoutId: string,
      now = Date.now(),
    ): Promise<{ items: Item[]; unitLayouts: UnitLayoutRecord[] }> {
      const db = await getDb();
      await db.withTransactionAsync(async (tx) => {
        const allLayouts = await fetchAllUnitLayouts(tx);
        const target = allLayouts.find((l) => l.id === layoutId);
        if (!target || target.deleted) return;
        await writeUnitLayoutRow(
          tx,
          { ...target, deleted: true, updated: now },
          true,
        );
        const liveItems = (await fetchAllItems(tx)).filter((i) => !i.deleted);
        for (const it of liveItems) {
          if (
            it.room === target.room &&
            it.place === target.name &&
            (it.zoneId || it.zoneName)
          ) {
            await writeItemRow(
              tx,
              { ...it, zoneId: "", zoneName: "", updated: now, dirty: true },
              true,
            );
          }
        }
      });

      const [items, unitLayouts] = await Promise.all([
        fetchAllItems(db),
        fetchAllUnitLayouts(db),
      ]);
      return { items, unitLayouts };
    },

    async swapZoneItems(
      room: string,
      unitName: string,
      zoneA: { id: string; name: string },
      zoneB: { id: string; name: string },
      now = Date.now(),
    ): Promise<{ items: Item[]; movedAtoB: number; movedBtoA: number }> {
      const db = await getDb();
      const cleanRoom = room.trim();
      const cleanUnit = unitName.trim();
      const idA = zoneA.id.trim();
      const nameA = zoneA.name.trim();
      const idB = zoneB.id.trim();
      const nameB = zoneB.name.trim();
      let movedAtoB = 0;
      let movedBtoA = 0;

      if (cleanRoom && cleanUnit && idA && idB && idA !== idB) {
        await db.withTransactionAsync(async (tx) => {
          const liveItems = (await fetchAllItems(tx)).filter(
            (i) =>
              !i.deleted &&
              !i.pendingLocation &&
              i.room === cleanRoom &&
              i.place === cleanUnit,
          );
          for (const it of liveItems) {
            if (it.zoneId === idA) {
              await writeItemRow(
                tx,
                {
                  ...it,
                  zoneId: idB,
                  zoneName: nameB,
                  updated: now,
                  dirty: true,
                },
                true,
              );
              movedAtoB++;
            } else if (it.zoneId === idB) {
              await writeItemRow(
                tx,
                {
                  ...it,
                  zoneId: idA,
                  zoneName: nameA,
                  updated: now,
                  dirty: true,
                },
                true,
              );
              movedBtoA++;
            }
          }
        });
      }

      const items = await fetchAllItems(db);
      return { items, movedAtoB, movedBtoA };
    },

    async moveGroupItems(
      source: { room: string; place: string; zoneId?: string },
      target: {
        room: string;
        place: string;
        zoneId?: string;
        zoneName?: string;
      },
      now = Date.now(),
    ): Promise<{
      items: Item[];
      spaces: SpaceRecord[];
      movedCount: number;
    }> {
      const db = await getDb();
      const srcRoom = source.room.trim();
      const srcPlace = source.place.trim();
      const srcZoneId = (source.zoneId || "").trim();
      const dstRoom = target.room.trim();
      const dstPlace = target.place.trim();
      const dstZoneId = (target.zoneId || "").trim();
      const dstZoneName = dstZoneId ? (target.zoneName || "").trim() : "";
      let movedCount = 0;

      const sameTarget =
        srcRoom === dstRoom &&
        srcPlace === dstPlace &&
        srcZoneId === dstZoneId;

      if (srcRoom && dstRoom && !sameTarget) {
        await db.withTransactionAsync(async (tx) => {
          const allSpaces = await fetchAllSpaces(tx);
          const existingSpace = allSpaces.find((s) => s.name === dstRoom);
          if (existingSpace) {
            const nextPlaces = dstPlace
              ? normalizePlaces([...existingSpace.places, dstPlace])
              : existingSpace.places;
            if (
              existingSpace.deleted ||
              !samePlaces(existingSpace.places, nextPlaces)
            ) {
              await writeSpaceRow(
                tx,
                {
                  ...existingSpace,
                  places: nextPlaces,
                  deleted: false,
                  updated: now,
                },
                true,
              );
            }
          } else {
            const maxOrder = allSpaces
              .filter((s) => !s.deleted)
              .reduce((max, s) => Math.max(max, s.sortOrder), -1);
            await writeSpaceRow(
              tx,
              {
                name: dstRoom,
                places: dstPlace ? [dstPlace] : [],
                sortOrder: maxOrder + 1,
                deleted: false,
                updated: now,
                serverSeq: 0,
              },
              true,
            );
          }

          const liveItems = (await fetchAllItems(tx)).filter(
            (i) =>
              !i.deleted &&
              !i.pendingLocation &&
              i.room === srcRoom &&
              i.place === srcPlace &&
              (!srcZoneId || i.zoneId === srcZoneId),
          );
          for (const it of liveItems) {
            await writeItemRow(
              tx,
              {
                ...it,
                room: dstRoom,
                place: dstPlace,
                zoneId: dstZoneId,
                zoneName: dstZoneName,
                updated: now,
                dirty: true,
              },
              true,
            );
            movedCount++;
          }
        });
      }

      const [items, spaces] = await Promise.all([
        fetchAllItems(db),
        fetchAllSpaces(db),
      ]);
      return { items, spaces, movedCount };
    },

    async savePresetTagsWithOps(
      nextPresetTags: string[],
      ops: TagOp[],
      now = Date.now(),
    ): Promise<{ items: Item[]; presetTags: PresetTagRecord[] }> {
      const db = await getDb();
      const normalized = normalizeTags(nextPresetTags);
      const nextSet = new Set(normalized);

      await db.withTransactionAsync(async (tx) => {
        if (ops.length) {
          const liveItems = (await fetchAllItems(tx)).filter((i) => !i.deleted);
          for (const it of liveItems) {
            const nextTags = applyTagOps(it.tags, ops);
            if (!sameTags(it.tags, nextTags)) {
              await writeItemRow(
                tx,
                { ...it, tags: nextTags, updated: now, dirty: true },
                true,
              );
            }
          }
        }
        const existingTags = new Map(
          (await fetchAllPresetTags(tx)).map((t) => [t.name, t]),
        );
        for (let i = 0; i < normalized.length; i++) {
          const name = normalized[i];
          const prev = existingTags.get(name);
          const changed = !prev || prev.deleted || prev.sortOrder !== i;
          await writePresetTagRow(
            tx,
            {
              name,
              sortOrder: i,
              deleted: false,
              updated: changed ? now : prev.updated,
              serverSeq: prev?.serverSeq ?? 0,
            },
            changed ? true : Boolean(prev?.dirty),
          );
        }
        for (const prev of existingTags.values()) {
          if (!prev.deleted && !nextSet.has(prev.name)) {
            await writePresetTagRow(
              tx,
              {
                ...prev,
                deleted: true,
                updated: now,
              },
              true,
            );
          }
        }
      });

      const [items, presetTags] = await Promise.all([
        fetchAllItems(db),
        fetchAllPresetTags(db),
      ]);
      return { items, presetTags };
    },

    async importBackupData(
      backup: {
        items: Item[];
        spaces: SpaceRecord[];
        presetTags: PresetTagRecord[];
        unitLayouts?: UnitLayoutRecord[];
      },
      mode: "merge" | "replace",
      now = Date.now(),
      layoutConfirmation?: string,
    ): Promise<{
      items: Item[];
      spaces: SpaceRecord[];
      presetTags: PresetTagRecord[];
      unitLayouts: UnitLayoutRecord[];
      stats: {
        addedItems: number;
        updatedItems: number;
        keptItems: number;
        removedItems: number;
        stagedItems: number;
      };
    }> {
      const db = await getDb();
      let addedItems = 0;
      let updatedItems = 0;
      let keptItems = 0;
      let removedItems = 0;
      let stagedItems = 0;
      const incomingLayouts = backup.unitLayouts || [];

      await db.withTransactionAsync(async (tx) => {
        const [allItems, allSpaces, allTags, allLayouts] = await Promise.all([
          fetchAllItems(tx),
          fetchAllSpaces(tx),
          fetchAllPresetTags(tx),
          fetchAllUnitLayouts(tx),
        ]);

        const layoutMerge = planBackupLayoutMerge(
          allLayouts,
          incomingLayouts,
          allItems,
          backup.items,
        );
        if (
          layoutConfirmation !== layoutMerge.confirmation ||
          (mode === "replace" && layoutMerge.confirmation)
        ) {
          throw Error("请在导入预览中确认采用备份布局并暂存物品");
        }

        const liveItemMap = new Map(
          allItems.filter((i) => !i.deleted).map((i) => [i.id, i]),
        );
        const allItemMap = new Map(allItems.map((i) => [i.id, i]));

        if (mode === "merge") {
          for (const b of backup.items) {
            const liveCur = liveItemMap.get(b.id);
            const anyCur = allItemMap.get(b.id);
            if (!liveCur) {
              const written: Item = {
                ...b,
                deleted: false,
                serverSeq: anyCur?.serverSeq ?? 0,
                dirty: true,
              };
              await writeItemRow(tx, written, true);
              liveItemMap.set(b.id, written);
              allItemMap.set(b.id, written);
              addedItems++;
            } else if (b.updated > liveCur.updated) {
              const written: Item = {
                ...b,
                deleted: false,
                serverSeq: liveCur.serverSeq ?? 0,
                dirty: true,
              };
              await writeItemRow(tx, written, true);
              liveItemMap.set(b.id, written);
              allItemMap.set(b.id, written);
              updatedItems++;
            }
          }
          keptItems = liveItemMap.size - addedItems - updatedItems;
          removedItems = 0;
        } else {
          const backupIdSet = new Set(backup.items.map((i) => i.id));
          for (const cur of liveItemMap.values()) {
            if (!backupIdSet.has(cur.id)) {
              await writeItemRow(
                tx,
                { ...cur, deleted: true, updated: now, dirty: true },
                true,
              );
              removedItems++;
            }
          }
          for (const b of backup.items) {
            const liveCur = liveItemMap.get(b.id);
            const anyCur = allItemMap.get(b.id);
            await writeItemRow(
              tx,
              {
                ...b,
                deleted: false,
                serverSeq: anyCur?.serverSeq ?? 0,
                dirty: true,
              },
              true,
            );
            if (liveCur) {
              updatedItems++;
            } else {
              addedItems++;
            }
          }
          keptItems = 0;
        }

        const existingSpaces = new Map(allSpaces.map((s) => [s.name, s]));
        if (mode === "merge") {
          const liveSpaces = allSpaces.filter((s) => !s.deleted);
          let nextOrder = liveSpaces.length;
          for (const bs of backup.spaces) {
            const prev = existingSpaces.get(bs.name);
            if (prev && !prev.deleted) {
              const mergedPlaces = normalizePlaces([
                ...prev.places,
                ...bs.places,
              ]);
              if (!samePlaces(prev.places, mergedPlaces)) {
                const updatedSpace: SpaceRecord = {
                  ...prev,
                  places: mergedPlaces,
                  deleted: false,
                  updated: now,
                };
                await writeSpaceRow(tx, updatedSpace, true);
                existingSpaces.set(bs.name, { ...updatedSpace, dirty: true });
              }
            } else {
              const newSpace: SpaceRecord = {
                name: bs.name,
                places: normalizePlaces(bs.places),
                sortOrder: nextOrder++,
                deleted: false,
                updated: now,
                serverSeq: prev?.serverSeq ?? 0,
              };
              await writeSpaceRow(tx, newSpace, true);
              existingSpaces.set(bs.name, { ...newSpace, dirty: true });
            }
          }
        } else {
          let effectiveSpaces: { name: string; places: string[] }[];
          if (backup.spaces.length > 0) {
            effectiveSpaces = backup.spaces.map((s) => ({
              name: s.name,
              places: normalizePlaces(s.places),
            }));
          } else {
            const derivedRooms = [
              ...new Set(
                backup.items
                  .filter((i) => !i.pendingLocation)
                  .map((i) => i.room.trim())
                  .filter(Boolean),
              ),
            ];
            if (derivedRooms.length > 0) {
              effectiveSpaces = derivedRooms.map((name) => ({
                name,
                places: [],
              }));
            } else {
              effectiveSpaces = Object.entries(defaultSpacePlaces).map(
                ([name, places]) => ({ name, places }),
              );
            }
          }

          const nextNames = new Set(effectiveSpaces.map((s) => s.name));
          for (const prev of existingSpaces.values()) {
            if (!prev.deleted && !nextNames.has(prev.name)) {
              await writeSpaceRow(
                tx,
                { ...prev, deleted: true, updated: now },
                true,
              );
            }
          }
          for (let i = 0; i < effectiveSpaces.length; i++) {
            const s = effectiveSpaces[i];
            const prev = existingSpaces.get(s.name);
            await writeSpaceRow(
              tx,
              {
                name: s.name,
                places: s.places,
                sortOrder: i,
                deleted: false,
                updated: now,
                serverSeq: prev?.serverSeq ?? 0,
              },
              true,
            );
          }
        }

        const existingTags = new Map(allTags.map((t) => [t.name, t]));
        if (mode === "merge") {
          const liveTags = allTags.filter((t) => !t.deleted);
          const seenLower = new Set(liveTags.map((t) => t.name.toLowerCase()));
          let nextOrder = liveTags.length;
          for (const bt of backup.presetTags) {
            const key = bt.name.toLowerCase();
            if (seenLower.has(key)) continue;
            seenLower.add(key);
            const prev = existingTags.get(bt.name);
            const newTag: PresetTagRecord = {
              name: bt.name,
              sortOrder: nextOrder++,
              deleted: false,
              updated: now,
              serverSeq: prev?.serverSeq ?? 0,
            };
            await writePresetTagRow(tx, newTag, true);
            existingTags.set(bt.name, { ...newTag, dirty: true });
          }
        } else {
          const nextTagNames = new Set(backup.presetTags.map((t) => t.name));
          for (const prev of existingTags.values()) {
            if (!prev.deleted && !nextTagNames.has(prev.name)) {
              await writePresetTagRow(
                tx,
                { ...prev, deleted: true, updated: now },
                true,
              );
            }
          }
          for (let i = 0; i < backup.presetTags.length; i++) {
            const t = backup.presetTags[i];
            const prev = existingTags.get(t.name);
            await writePresetTagRow(
              tx,
              {
                name: t.name,
                sortOrder: i,
                deleted: false,
                updated: now,
                serverSeq: prev?.serverSeq ?? 0,
              },
              true,
            );
          }
        }

        if (mode === "merge") {
          for (const { layout, replaced } of layoutMerge.writes) {
            if (replaced) {
              await writeUnitLayoutRow(
                tx,
                { ...replaced, deleted: true, updated: now },
                true,
              );
            }
            await writeUnitLayoutRow(tx, layout, true);
          }
          for (const [id, placement] of layoutMerge.placements) {
            const item = liveItemMap.get(id);
            if (!item) continue;
            await writeItemRow(
              tx,
              { ...item, ...placement, updated: Math.max(now, item.updated), dirty: true },
              true,
            );
          }
          stagedItems = layoutMerge.stagedItems;
        } else {
          const layoutById = new Map(allLayouts.map((l) => [l.id, l]));
          const incomingIds = new Set(incomingLayouts.map((l) => l.id));
          for (const prev of allLayouts) {
            if (!prev.deleted && !incomingIds.has(prev.id)) {
              await writeUnitLayoutRow(
                tx,
                { ...prev, deleted: true, updated: now },
                true,
              );
            }
          }
          for (const bl of incomingLayouts) {
            const cur = layoutById.get(bl.id);
            await writeUnitLayoutRow(
              tx,
              {
                ...bl,
                deleted: false,
                serverSeq: cur?.serverSeq ?? 0,
                dirty: true,
              },
              true,
            );
          }
        }
      });

      const [items, spaces, presetTags, unitLayouts] = await Promise.all([
        fetchAllItems(db),
        fetchAllSpaces(db),
        fetchAllPresetTags(db),
        fetchAllUnitLayouts(db),
      ]);
      return {
        items,
        spaces,
        presetTags,
        unitLayouts,
        stats: { addedItems, updatedItems, keptItems, removedItems, stagedItems },
      };
    },

    async upsertAsset(asset: AssetRecord): Promise<void> {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO assets (
          asset_id, mime, byte_size, local_uri, uploaded, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(asset_id) DO UPDATE SET
          mime = excluded.mime,
          byte_size = excluded.byte_size,
          local_uri = excluded.local_uri,
          uploaded = MAX(assets.uploaded, excluded.uploaded)`,
        [
          asset.assetId,
          asset.mime,
          asset.byteSize,
          asset.localUri,
          asset.uploaded ? 1 : 0,
          asset.createdAt,
        ],
      );
    },

    async markAssetUploaded(assetId: string): Promise<void> {
      const db = await getDb();
      await db.runAsync("UPDATE assets SET uploaded = 1 WHERE asset_id = ?", [
        assetId,
      ]);
    },

    async getAsset(assetId: string): Promise<AssetRecord | null> {
      const db = await getDb();
      const row = await db.getFirstAsync<RawAssetRow>(
        "SELECT * FROM assets WHERE asset_id = ?",
        [assetId],
      );
      return row ? rowToAsset(row) : null;
    },

    async listPendingAssets(): Promise<AssetRecord[]> {
      const db = await getDb();
      const rows = await db.getAllAsync<RawAssetRow>(
        "SELECT * FROM assets WHERE uploaded = 0",
      );
      return rows.map(rowToAsset);
    },

    async getMeta(key: string): Promise<string | null> {
      const db = await getDb();
      const row = await db.getFirstAsync<{ value: string }>(
        "SELECT value FROM sync_meta WHERE key = ?",
        [key],
      );
      return row ? row.value : null;
    },

    async setMeta(key: string, value: string): Promise<void> {
      const db = await getDb();
      await db.runAsync(
        `INSERT INTO sync_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [key, value],
      );
    },
  };
}

async function openExpoAdapter(): Promise<SqliteAdapter> {
  const db = await SQLite.openDatabaseAsync("wubu.db");
  const wrap = (
    conn: Pick<
      SQLite.SQLiteDatabase,
      "execAsync" | "runAsync" | "getFirstAsync" | "getAllAsync"
    >,
  ): SqlQueryRunner => ({
    execAsync: (sql: string) => conn.execAsync(sql),
    runAsync: (sql: string, params: SqlBindValue[] = []) =>
      conn.runAsync(sql, params),
    getFirstAsync: <T>(sql: string, params: SqlBindValue[] = []) =>
      conn.getFirstAsync<T>(sql, params),
    getAllAsync: <T>(sql: string, params: SqlBindValue[] = []) =>
      conn.getAllAsync<T>(sql, params),
  });
  return {
    ...wrap(db),
    withTransactionAsync: (fn) =>
      db.withExclusiveTransactionAsync((txn) => fn(wrap(txn))),
  };
}

const defaultRepo = createDbRepo(openExpoAdapter);

export const loadAllData = defaultRepo.loadAllData;
export const loadBackupSnapshot = defaultRepo.loadBackupSnapshot;
export const upsertItem = defaultRepo.upsertItem;
export const saveSpacesWithRenames = defaultRepo.saveSpacesWithRenames;
export const addUnitToSpace = defaultRepo.addUnitToSpace;
export const renameUnitInSpace = defaultRepo.renameUnitInSpace;
export const saveUnitLayout = defaultRepo.saveUnitLayout;
export const deleteUnitLayout = defaultRepo.deleteUnitLayout;
export const swapZoneItems = defaultRepo.swapZoneItems;
export const moveGroupItems = defaultRepo.moveGroupItems;
export const savePresetTagsWithOps = defaultRepo.savePresetTagsWithOps;
export const importBackupData = defaultRepo.importBackupData;
export const upsertAsset = defaultRepo.upsertAsset;
export const markAssetUploaded = defaultRepo.markAssetUploaded;
export const getAsset = defaultRepo.getAsset;
export const listPendingAssets = defaultRepo.listPendingAssets;
export const getMeta = defaultRepo.getMeta;
export const setMeta = defaultRepo.setMeta;
