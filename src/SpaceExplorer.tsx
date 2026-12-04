import { useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, ScrollView, View } from "react-native";
import {
  Archive,
  ArrowLeft,
  ChevronRight,
  LayoutGrid,
  Pencil,
  Plus,
  X,
} from "lucide-react-native";
import { Item, dueSoon, formatItemLocation, needsStock } from "./model";
import { ItemList } from "./Home";
import { ItemVisual } from "./Art";
import {
  UnitLayoutRecord,
  formatCmSummary,
  resolveUnitZones,
  unitKey,
} from "./unitLayout";
import { UnitDiagram, ZoneStat } from "./UnitDiagram";
import { Btn, C, Circle, Empty, Field, Primary, T, between, box, row } from "./ui";

export function PendingPlacementView({
  items,
  days,
  onBack,
  onPlaceItem,
}: {
  items: Item[];
  days: number;
  onBack: () => void;
  onPlaceItem: (item: Item) => void;
}) {
  const grouped = useMemo(() => {
    const groups = new Map<string, { name: string; items: Item[] }>();
    for (const item of items) {
      const location = item.pendingLocation;
      if (!location) continue;
      const key = unitKey(location.room, location.place);
      const group = groups.get(key);
      if (group) group.items.push(item);
      else groups.set(key, {
        name: formatItemLocation({ room: location.room, place: location.place }),
        items: [item],
      });
    }
    return groups;
  }, [items]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.paper }}
      contentContainerStyle={{ padding: 20, gap: 16 }}
    >
      <View style={[row, { gap: 10 }]}>
        <Circle label="返回收纳空间" size={34} onPress={onBack}>
          <ArrowLeft size={17} color={C.ink} />
        </Circle>
        <T size={27} w="900">待归位</T>
      </View>
      {grouped.size > 0 ? (
        <>
          <T size={13} color={C.muted}>还有 {items.length} 种物品。点选物品可设置新的存放位置。</T>
          {[...grouped].map(([key, group]) => (
            <View key={key} style={{ gap: 8 }}>
              <T size={16} w="800">{group.name}</T>
              <ItemList items={group.items} days={days} onItem={onPlaceItem} />
            </View>
          ))}
        </>
      ) : <Empty>所有物品已归位</Empty>}
    </ScrollView>
  );
}

function buildZoneStats(
  unitItems: Item[],
  days: number,
): Record<string, ZoneStat> {
  const stats: Record<string, ZoneStat> = {};
  for (const it of unitItems) {
    const zid = (it.zoneId || "").trim();
    if (!zid) continue;
    const cur = stats[zid] || {
      count: 0,
      qty: 0,
      hasExpiry: false,
      hasLow: false,
    };
    cur.count += 1;
    cur.qty += it.quantity;
    if (dueSoon(it, days)) cur.hasExpiry = true;
    if (needsStock(it)) cur.hasLow = true;
    stats[zid] = cur;
  }
  return stats;
}

export function RoomUnitsView({
  room,
  units,
  items,
  unitLayouts,
  days,
  frame,
  onBack,
  onOpenAllRoomItems,
  onOpenUnit,
  onOpenUnitEditor,
  onAddUnit,
}: {
  room: string;
  units: string[];
  items: Item[];
  unitLayouts: UnitLayoutRecord[];
  days: number;
  frame: number;
  onBack: () => void;
  onOpenAllRoomItems: () => void;
  onOpenUnit: (unitName: string) => void;
  onOpenUnitEditor: (unitName: string, openTemplates?: boolean) => void;
  onAddUnit: (unitName: string, openLayout: boolean) => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [newUnitName, setNewUnitName] = useState("");
  const [addError, setAddError] = useState("");
  const [savingUnit, setSavingUnit] = useState(false);
  const savingUnitRef = useRef(false);

  const roomItems = useMemo(
    () => items.filter((i) => i.room === room),
    [items, room],
  );
  const totalQty = useMemo(
    () => roomItems.reduce((sum, i) => sum + i.quantity, 0),
    [roomItems],
  );
  const layoutByUnit = useMemo(() => {
    const map = new Map<string, UnitLayoutRecord>();
    for (const l of unitLayouts) {
      if (!l.deleted && l.room === room) {
        map.set(l.name, l);
      }
    }
    return map;
  }, [unitLayouts, room]);

  const itemsByUnit = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const it of roomItems) {
      const key = it.place || "";
      const list = map.get(key) || [];
      list.push(it);
      map.set(key, list);
    }
    return map;
  }, [roomItems]);

  const unplacedItems = itemsByUnit.get("") || [];
  const cardW = Math.floor((frame - 40 - 12) / 2);

  type CardEntry =
    | { kind: "unit"; name: string }
    | { kind: "unplaced" }
    | { kind: "add" };

  const cards: CardEntry[] = [
    ...units.map((name) => ({ kind: "unit" as const, name })),
    ...(unplacedItems.length > 0 ? [{ kind: "unplaced" as const }] : []),
    { kind: "add" as const },
  ];

  async function submitAdd(openLayout: boolean) {
    if (savingUnitRef.current) return;
    const clean = newUnitName.trim();
    if (!clean) {
      setAddError("请输入单元名称");
      return;
    }
    if (units.includes(clean)) {
      setAddError("该单元已存在于当前空间");
      return;
    }
    setAddError("");
    savingUnitRef.current = true;
    setSavingUnit(true);
    Keyboard.dismiss();
    try {
      await onAddUnit(clean, openLayout);
      setNewUnitName("");
      setAdding(false);
    } catch {
      setAddError("单元保存失败，请重试");
    } finally {
      savingUnitRef.current = false;
      setSavingUnit(false);
    }
  }

  return (
    <ScrollView
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={{ flex: 1, backgroundColor: C.paper }}
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 24,
        gap: 16,
      }}
    >
      <View style={[between, { gap: 10 }]}>
        <View style={[row, { gap: 10, flex: 1, minWidth: 0 }]}>
          <Circle label="返回空间列表" size={34} onPress={onBack}>
            <ArrowLeft size={17} color={C.ink} />
          </Circle>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={24} w="900" lines={1}>
              {room}
            </T>
            <T size={12} color={C.muted} lines={1}>
              {units.length} 个单元 · {roomItems.length} 种 · {totalQty} 件物品
            </T>
          </View>
        </View>
        <Btn
          label={"查看" + room + "全部物品"}
          onPress={onOpenAllRoomItems}
          style={{
            ...box,
            borderColor: "#d1d3c7",
            backgroundColor: C.white,
            paddingHorizontal: 11,
            paddingVertical: 7,
            ...row,
            gap: 4,
            flexShrink: 0,
          }}
        >
          <T size={12} w="700">
            全部物品
          </T>
          <ChevronRight size={13} color={C.muted} />
        </Btn>
      </View>

      {adding && (
        <View
          pointerEvents={savingUnit ? "none" : "auto"}
          style={{
            ...box,
            backgroundColor: C.white,
            padding: 14,
            gap: 12,
          }}
        >
          <View style={between}>
            <T size={15} w="800">
              新增「{room}」收纳单元
            </T>
            <Btn
              label="取消新增单元"
              onPress={() => {
                setAdding(false);
                setAddError("");
              }}
            >
              <X size={16} color={C.muted} />
            </Btn>
          </View>
          <Field
            label="单元名称"
            placeholder="例如 衣柜、书桌洞洞板、床头柜"
            value={newUnitName}
            onChange={(t) => {
              setNewUnitName(t);
              if (addError) setAddError("");
            }}
          />
          {!!addError && (
            <T size={12} color={C.red}>
              {addError}
            </T>
          )}
          <View style={[row, { gap: 8 }]}>
            <Btn
              label="仅添加单元"
              disabled={savingUnit}
              onPress={() => void submitAdd(false)}
              style={{
                ...box,
                flex: 1,
                borderColor: "#d1d3c7",
                backgroundColor: C.paper,
                paddingVertical: 11,
                alignItems: "center",
              }}
            >
              <T size={13} w="700">
                仅添加
              </T>
            </Btn>
            <Btn
              label="添加并设置内部布局"
              disabled={savingUnit}
              onPress={() => void submitAdd(true)}
              style={{
                ...box,
                flex: 1.4,
                backgroundColor: C.yellow,
                paddingVertical: 11,
                alignItems: "center",
              }}
            >
              <T size={13} w="800">
                添加并设布局
              </T>
            </Btn>
          </View>
        </View>
      )}

      <View style={{ gap: 12 }}>
        {Array.from(
          { length: Math.ceil(cards.length / 2) },
          (_, rowIdx) => {
            const pair = cards.slice(rowIdx * 2, rowIdx * 2 + 2);
            return (
              <View key={rowIdx} style={{ flexDirection: "row", gap: 12 }}>
                {pair.map((card, idx) => {
                  if (card.kind === "add") {
                    return (
                      <Btn
                        key="add-unit"
                        label="新增收纳单元"
                        onPress={() => {
                          setAdding(true);
                          setAddError("");
                        }}
                        style={{
                          ...box,
                          flex: 1,
                          minWidth: 0,
                          minHeight: 146,
                          borderColor: "#c5c7ba",
                          backgroundColor: "#f5f4ec",
                          padding: 13,
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 8,
                        }}
                      >
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 18,
                            borderWidth: 1.4,
                            borderColor: C.line,
                            backgroundColor: C.yellow,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Plus size={18} color={C.ink} />
                        </View>
                        <T size={14} w="700">
                          新增单元
                        </T>
                      </Btn>
                    );
                  }

                  if (card.kind === "unplaced") {
                    const qty = unplacedItems.reduce(
                      (sum, i) => sum + i.quantity,
                      0,
                    );
                    return (
                      <Btn
                        key="unplaced"
                        label="查看未指定单元物品"
                        onPress={() => onOpenUnit("")}
                        style={{
                          ...box,
                          flex: 1,
                          minWidth: 0,
                          minHeight: 146,
                          backgroundColor: "#f6f4ec",
                          padding: 13,
                          justifyContent: "space-between",
                          borderBottomWidth: 3,
                        }}
                      >
                        <View style={between}>
                          <Archive size={22} color={C.muted} />
                          <ChevronRight size={15} color={C.muted} />
                        </View>
                        <View style={{ gap: 4 }}>
                          <T size={15} w="800" color={C.muted}>
                            未指定单元
                          </T>
                          <T size={12} color={C.muted}>
                            {unplacedItems.length} 种 · {qty} 件物品
                          </T>
                        </View>
                      </Btn>
                    );
                  }

                  const unitName = card.name;
                  const layoutRec = layoutByUnit.get(unitName);
                  const unitItems = itemsByUnit.get(unitName) || [];
                  const qty = unitItems.reduce((sum, i) => sum + i.quantity, 0);

                  if (layoutRec) {
                    const zones = resolveUnitZones(layoutRec.layout);
                    const zoneStats = buildZoneStats(unitItems, days);
                    return (
                      <Btn
                        key={unitName}
                        label={"打开单元 " + unitName}
                        onPress={() => onOpenUnit(unitName)}
                        style={{
                          ...box,
                          flex: 1,
                          minWidth: 0,
                          minHeight: 146,
                          backgroundColor: C.white,
                          padding: 12,
                          gap: 8,
                          borderBottomWidth: 3,
                        }}
                      >
                        <View
                          style={{
                            height: 86,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <UnitDiagram
                            layout={layoutRec.layout}
                            aspectW={layoutRec.aspectW}
                            aspectH={layoutRec.aspectH}
                            width={Math.max(56, cardW - 28)}
                            maxHeight={82}
                            variant="mini"
                            zoneStats={zoneStats}
                          />
                        </View>
                        <View style={{ gap: 2 }}>
                          <T size={16} w="800" lines={1}>
                            {unitName}
                          </T>
                          <T size={11} color={C.muted} lines={1}>
                            {zones.length} 区域 · {unitItems.length} 种 {qty} 件
                          </T>
                        </View>
                      </Btn>
                    );
                  }

                  return (
                    <View
                      key={unitName + "-" + idx}
                      style={{
                        ...box,
                        flex: 1,
                        minWidth: 0,
                        minHeight: 146,
                        backgroundColor: C.white,
                        padding: 12,
                        justifyContent: "space-between",
                        borderBottomWidth: 3,
                      }}
                    >
                      <View style={between}>
                        <View
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 9,
                            backgroundColor: "#f4f3eb",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <LayoutGrid size={18} color={C.ink} />
                        </View>
                        <Btn
                          label={"为" + unitName + "设置布局"}
                          onPress={() => onOpenUnitEditor(unitName, true)}
                          style={{
                            borderRadius: 12,
                            borderWidth: 1.2,
                            borderColor: C.line,
                            backgroundColor: "#fff2bf",
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                          }}
                        >
                          <T size={11} w="700">
                            设布局
                          </T>
                        </Btn>
                      </View>
                      <Btn
                        label={"打开单元 " + unitName}
                        onPress={() => onOpenUnit(unitName)}
                        style={{ gap: 3, paddingTop: 10 }}
                      >
                        <View style={between}>
                          <T
                            size={16}
                            w="800"
                            lines={1}
                            style={{ flex: 1, minWidth: 0 }}
                          >
                            {unitName}
                          </T>
                          <ChevronRight size={15} color={C.muted} />
                        </View>
                        <T size={11} color={C.muted} lines={1}>
                          {unitItems.length} 种 · {qty} 件物品
                        </T>
                      </Btn>
                    </View>
                  );
                })}
                {pair.length === 1 && <View style={{ flex: 1 }} />}
              </View>
            );
          },
        )}
      </View>
    </ScrollView>
  );
}

export function UnitDetailView({
  room,
  unitName,
  existingNames,
  layoutRecord,
  items,
  days,
  frame,
  initialZoneId,
  onBack,
  onOpenEditor,
  onRenameUnit,
  onQuickAdd,
  onAssignZone,
  onItem,
}: {
  room: string;
  unitName: string;
  existingNames: string[];
  layoutRecord?: UnitLayoutRecord;
  items: Item[];
  days: number;
  frame: number;
  initialZoneId?: string;
  onBack: () => void;
  onOpenEditor: (openTemplates?: boolean) => void;
  onRenameUnit: (nextName: string) => void;
  onQuickAdd: (zone?: { zoneId: string; zoneName: string }) => void;
  onAssignZone: (item: Item, zoneId: string, zoneName: string) => void;
  onItem: (item: Item) => void;
}) {
  const [selectedZoneId, setSelectedZoneId] = useState(initialZoneId || "");
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState(unitName);
  const [renameError, setRenameError] = useState("");

  const zones = useMemo(
    () => (layoutRecord ? resolveUnitZones(layoutRecord.layout) : []),
    [layoutRecord],
  );

  useEffect(() => {
    if (initialZoneId && zones.some((z) => z.id === initialZoneId)) {
      setSelectedZoneId(initialZoneId);
    } else if (
      selectedZoneId &&
      !zones.some((z) => z.id === selectedZoneId)
    ) {
      setSelectedZoneId("");
    }
  }, [initialZoneId, zones]);

  useEffect(() => {
    setRenameVal(unitName);
    setRenaming(false);
    setRenameError("");
  }, [unitName]);

  const unitItems = useMemo(
    () =>
      items.filter(
        (i) => i.room === room && (i.place || "") === unitName,
      ),
    [items, room, unitName],
  );
  const totalQty = useMemo(
    () => unitItems.reduce((sum, i) => sum + i.quantity, 0),
    [unitItems],
  );
  const zoneStats = useMemo(
    () => buildZoneStats(unitItems, days),
    [unitItems, days],
  );
  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId),
    [zones, selectedZoneId],
  );

  const validZoneIds = useMemo(() => new Set(zones.map((z) => z.id)), [zones]);
  const unzonedItems = useMemo(
    () =>
      layoutRecord
        ? unitItems.filter(
            (i) => !i.zoneId || !validZoneIds.has(i.zoneId),
          )
        : [],
    [layoutRecord, unitItems, validZoneIds],
  );

  const visibleItems = useMemo(() => {
    if (!layoutRecord || !selectedZone) return unitItems;
    return unitItems.filter((i) => i.zoneId === selectedZone.id);
  }, [layoutRecord, selectedZone, unitItems]);

  const visibleQty = useMemo(
    () => visibleItems.reduce((sum, i) => sum + i.quantity, 0),
    [visibleItems],
  );

  const cmSummary = layoutRecord
    ? formatCmSummary(layoutRecord.widthCm, layoutRecord.heightCm)
    : "";

  function submitRename() {
    const clean = renameVal.trim();
    if (!clean) {
      setRenameError("请输入单元名称");
      return;
    }
    if (clean === unitName) {
      setRenaming(false);
      setRenameError("");
      return;
    }
    if (existingNames.includes(clean)) {
      setRenameError("单元「" + clean + "」已存在");
      return;
    }
    setRenameError("");
    setRenaming(false);
    onRenameUnit(clean);
  }

  return (
    <ScrollView
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={{ flex: 1, backgroundColor: C.paper }}
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 24,
        gap: 16,
      }}
    >
      <View style={[between, { gap: 8 }]}>
        <View style={[row, { gap: 10, flex: 1, minWidth: 0 }]}>
          <Circle label={"返回" + room} size={34} onPress={onBack}>
            <ArrowLeft size={17} color={C.ink} />
          </Circle>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={20} w="900" lines={1}>
              {room} · {unitName || "未指定单元"}
            </T>
            <T size={12} color={C.muted} lines={1}>
              {layoutRecord
                ? `${zones.length} 个区域 · ${unitItems.length} 种物品${cmSummary ? " · " + cmSummary : ""}`
                : `${unitItems.length} 种 · ${totalQty} 件物品`}
            </T>
          </View>
        </View>
        {!!unitName && (
          <View style={[row, { gap: 6, flexShrink: 0 }]}>
            <Circle
              label="重命名单元"
              size={32}
              onPress={() => {
                setRenameVal(unitName);
                setRenaming((x) => !x);
                setRenameError("");
              }}
            >
              <Pencil size={14} color={C.ink} />
            </Circle>
            <Btn
              label={layoutRecord ? "编辑内部布局" : "设置内部布局"}
              onPress={() => onOpenEditor(!layoutRecord)}
              style={{
                ...box,
                borderRadius: 12,
                backgroundColor: C.yellow,
                paddingHorizontal: 11,
                paddingVertical: 6,
              }}
            >
              <T size={12} w="800">
                {layoutRecord ? "编布局" : "设布局"}
              </T>
            </Btn>
          </View>
        )}
      </View>

      {renaming && (
        <View
          style={{
            ...box,
            backgroundColor: C.white,
            padding: 13,
            gap: 10,
          }}
        >
          <View style={[row, { gap: 8, alignItems: "flex-end" }]}>
            <Field
              flex
              label="新单元名称"
              value={renameVal}
              onChange={(t) => {
                setRenameVal(t);
                if (renameError) setRenameError("");
              }}
              onSubmit={submitRename}
            />
            <Btn
              label="确定重命名单元"
              onPress={submitRename}
              style={{
                ...box,
                minHeight: 44,
                paddingHorizontal: 14,
                backgroundColor: C.yellow,
                justifyContent: "center",
              }}
            >
              <T size={13} w="800">
                确定
              </T>
            </Btn>
          </View>
          {!!renameError && (
            <T size={12} color={C.red}>
              {renameError}
            </T>
          )}
        </View>
      )}

      {layoutRecord ? (
        <View style={{ gap: 14 }}>
          <UnitDiagram
            layout={layoutRecord.layout}
            aspectW={layoutRecord.aspectW}
            aspectH={layoutRecord.aspectH}
            width={frame - 40}
            maxHeight={300}
            widthCm={layoutRecord.widthCm}
            heightCm={layoutRecord.heightCm}
            variant="browse"
            selectedZoneId={selectedZoneId}
            zoneStats={zoneStats}
            onSelectZone={(zid) =>
              setSelectedZoneId((cur) => (cur === zid ? "" : zid))
            }
          />

          <View style={[between, { gap: 8 }]}>
            <View style={[row, { gap: 8, flex: 1, minWidth: 0 }]}>
              <T size={15} w="800" lines={1} style={{ flexShrink: 1 }}>
                {selectedZone
                  ? `${selectedZone.name} · ${visibleItems.length} 种 ${visibleQty} 件`
                  : `全部区域 · ${unitItems.length} 种 ${totalQty} 件`}
              </T>
              {!!selectedZone && (
                <Btn
                  label="显示全部区域"
                  onPress={() => setSelectedZoneId("")}
                  style={{
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: "#d1d3c7",
                    backgroundColor: C.white,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                  }}
                >
                  <T size={11} color={C.muted} w="600">
                    全部
                  </T>
                </Btn>
              )}
            </View>
            <Btn
              label={selectedZone ? "放入本格" : "放入单元"}
              onPress={() =>
                onQuickAdd(
                  selectedZone
                    ? { zoneId: selectedZone.id, zoneName: selectedZone.name }
                    : undefined,
                )
              }
              style={{
                ...box,
                borderRadius: 12,
                backgroundColor: C.yellow,
                paddingHorizontal: 11,
                paddingVertical: 7,
                ...row,
                gap: 4,
                flexShrink: 0,
              }}
            >
              <Plus size={14} color={C.ink} />
              <T size={12} w="800">
                {selectedZone ? "放入本格" : "放入单元"}
              </T>
            </Btn>
          </View>

          <ItemList
            items={visibleItems}
            days={days}
            onItem={onItem}
            empty={
              selectedZone
                ? `「${selectedZone.name}」还没有存放物品`
                : `「${unitName}」还没有存放物品`
            }
          />

          {unzonedItems.length > 0 && (
            <View style={{ gap: 8 }}>
              <T size={13} w="700" color={C.muted}>
                未分区物品 · {unzonedItems.length}
                {selectedZone
                  ? `（点右侧可直接归入「${selectedZone.name}」）`
                  : "（在上方点选格子后可一键归位）"}
              </T>
              <View
                style={{
                  ...box,
                  backgroundColor: C.white,
                  paddingHorizontal: 12,
                }}
              >
                {unzonedItems.map((it, idx) => (
                  <View
                    key={it.id}
                    style={[
                      between,
                      {
                        gap: 10,
                        paddingVertical: 10,
                        borderTopWidth: idx ? 1 : 0,
                        borderTopColor: "#dddcd1",
                      },
                    ]}
                  >
                    <Btn
                      onPress={() => onItem(it)}
                      style={[row, { gap: 10, flex: 1, minWidth: 0 }]}
                    >
                      <ItemVisual item={it} size={38} radius={8} />
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <T size={14} w="700" lines={1}>
                          {it.name}
                        </T>
                        <T size={11} color={C.muted}>
                          {it.quantity} {it.unit}
                        </T>
                      </View>
                    </Btn>
                    {selectedZone && (
                      <Btn
                        label={`将${it.name}放入${selectedZone.name}`}
                        onPress={() =>
                          onAssignZone(it, selectedZone.id, selectedZone.name)
                        }
                        style={{
                          borderRadius: 12,
                          borderWidth: 1.2,
                          borderColor: C.line,
                          backgroundColor: "#fff2bf",
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          flexShrink: 0,
                        }}
                      >
                        <T size={11} w="700">
                          放入本格
                        </T>
                      </Btn>
                    )}
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          {!!unitName && (
            <View
              style={{
                ...box,
                borderColor: "#d4d5c8",
                backgroundColor: "#f7f5ec",
                padding: 15,
                gap: 12,
              }}
            >
              <T size={13} color={C.muted} style={{ lineHeight: 20 }}>
                为「{unitName}」画一张内部区域图（如衣柜顶格、书柜分层或洞洞板搁板），找物和换季盘点时一眼定位。
              </T>
              <View style={[row, { gap: 8 }]}>
                <View style={{ flex: 1.3 }}>
                  <Primary
                    label="设置内部区域图"
                    onPress={() => onOpenEditor(true)}
                  />
                </View>
                <Btn
                  label="直接放入物品"
                  onPress={() => onQuickAdd()}
                  style={{
                    ...box,
                    flex: 1,
                    backgroundColor: C.white,
                    paddingVertical: 13,
                    alignItems: "center",
                    justifyContent: "center",
                    ...row,
                    gap: 4,
                  }}
                >
                  <Plus size={15} color={C.ink} />
                  <T size={14} w="700">
                    放入物品
                  </T>
                </Btn>
              </View>
            </View>
          )}

          {unitItems.length > 0 ? (
            <ItemList items={unitItems} days={days} onItem={onItem} />
          ) : (
            <Empty>这个单元还没有物品</Empty>
          )}
        </View>
      )}
    </ScrollView>
  );
}
