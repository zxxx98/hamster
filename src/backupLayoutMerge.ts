import { Item, PENDING_PLACEMENT_ROOM } from "./model";
import { UnitLayoutRecord, collectZoneMap, unitKey } from "./unitLayout";

type ItemPlacement = Pick<Item, "room" | "place" | "zoneId" | "zoneName" | "pendingLocation">;

export type LayoutConflictSummary = {
  room: string;
  unit: string;
  stagedItems: number;
};

export function planBackupLayoutMerge(
  localLayouts: UnitLayoutRecord[],
  backupLayouts: UnitLayoutRecord[],
  localItems: Item[],
  backupItems: Item[],
) {
  const byId = new Map(localLayouts.map((layout) => [layout.id, layout]));
  const byUnit = new Map(
    localLayouts
      .filter((layout) => !layout.deleted)
      .map((layout) => [unitKey(layout.room, layout.name), layout]),
  );
  const accepted = backupLayouts.filter((layout) => {
    const current = byId.get(layout.id);
    return !current || current.deleted || layout.updated > current.updated;
  });

  // Release names vacated by stable IDs before considering new occupants.
  for (const layout of accepted) {
    const current = byId.get(layout.id);
    if (!current || current.deleted) continue;
    const oldKey = unitKey(current.room, current.name);
    if (
      oldKey !== unitKey(layout.room, layout.name) &&
      byUnit.get(oldKey)?.id === layout.id
    ) {
      byUnit.delete(oldKey);
    }
  }

  const writes: { layout: UnitLayoutRecord; replaced?: UnitLayoutRecord }[] = [];
  const conflicts = new Map<string, {
    local: UnitLayoutRecord;
    backup: UnitLayoutRecord;
    stagedIds: string[];
  }>();
  const renamed = new Map<string, { old: UnitLayoutRecord; next: UnitLayoutRecord }>();
  for (const incoming of accepted) {
    const key = unitKey(incoming.room, incoming.name);
    const occupant = byUnit.get(key);
    const replaced = occupant?.id !== incoming.id ? occupant : undefined;
    const current = byId.get(incoming.id);
    const layout = {
      ...incoming,
      deleted: false,
      dirty: true,
      serverSeq: current?.serverSeq ?? 0,
    };
    if (replaced) {
      conflicts.set(key, { local: replaced, backup: layout, stagedIds: [] });
    }
    writes.push({ layout, replaced });
    byUnit.set(key, layout);
    if (current && !current.deleted) {
      const oldKey = unitKey(current.room, current.name);
      if (oldKey !== key) renamed.set(oldKey, { old: current, next: layout });
    }
  }

  const placements = new Map<string, ItemPlacement>();
  const summaries: LayoutConflictSummary[] = [];
  if (!conflicts.size && !renamed.size) {
    return { writes, placements, conflicts: summaries, stagedItems: 0 };
  }

  const currentItems = new Map(
    localItems.filter((item) => !item.deleted).map((item) => [item.id, item]),
  );
  const incomingItems = new Map(
    backupItems.filter((item) => !item.deleted).map((item) => [item.id, item]),
  );
  const zonesByLayout = new Map<UnitLayoutRecord, Map<string, string>>();
  function zones(layout: UnitLayoutRecord) {
    let result = zonesByLayout.get(layout);
    if (!result) {
      result = collectZoneMap(layout.layout);
      zonesByLayout.set(layout, result);
    }
    return result;
  }

  function validPlacement(item?: Item): ItemPlacement | undefined {
    if (!item || item.pendingLocation || !item.room.trim()) return;
    const layout = byUnit.get(unitKey(item.room, item.place));
    const zoneName = item.zoneId && layout ? zones(layout).get(item.zoneId) : "";
    if (item.zoneId && !zoneName) return;
    return {
      room: item.room,
      place: item.place,
      zoneId: item.zoneId || "",
      zoneName: zoneName || "",
      pendingLocation: undefined,
    };
  }

  for (const id of new Set([...currentItems.keys(), ...incomingItems.keys()])) {
    const local = currentItems.get(id);
    const incoming = incomingItems.get(id);
    const item = incoming && (!local || incoming.updated > local.updated) ? incoming : local;
    if (!item || item.pendingLocation || !item.zoneId) continue;
    const key = unitKey(item.room, item.place);
    const move = item === local ? renamed.get(key) : undefined;
    if (move && zones(move.old).has(item.zoneId)) {
      const zoneName = zones(move.next).get(item.zoneId);
      if (zoneName) {
        placements.set(id, {
          room: move.next.room,
          place: move.next.name,
          zoneId: item.zoneId,
          zoneName,
        });
        continue;
      }
    }

    const conflict = conflicts.get(key);
    if (!conflict) continue;
    const valid = validPlacement(item) || validPlacement(incoming) || validPlacement(local);
    if (valid) {
      if (
        valid.room !== item.room || valid.place !== item.place ||
        valid.zoneId !== item.zoneId || valid.zoneName !== item.zoneName
      ) {
        placements.set(id, valid);
      }
      continue;
    }

    const original = local && !local.pendingLocation &&
      unitKey(local.room, local.place) === key && local.zoneId ? local : item;
    placements.set(id, {
      room: PENDING_PLACEMENT_ROOM,
      place: "",
      zoneId: "",
      zoneName: "",
      pendingLocation: {
        room: original.room,
        place: original.place,
        zoneName: (original.zoneId && zones(conflict.local).get(original.zoneId)) ||
          original.zoneName || "",
      },
    });
    conflict.stagedIds.push(id);
  }

  let stagedItems = 0;
  for (const { backup, stagedIds } of conflicts.values()) {
    stagedItems += stagedIds.length;
    summaries.push({ room: backup.room, unit: backup.name, stagedItems: stagedIds.length });
  }

  const confirmation = conflicts.size > 0 ? JSON.stringify(
    [...conflicts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, conflict]) => [
      key,
      conflict.local.id,
      conflict.local.updated,
      conflict.backup.id,
      conflict.backup.updated,
      conflict.stagedIds.sort(),
    ]),
  ) : undefined;
  return { writes, placements, conflicts: summaries, stagedItems, confirmation };
}
