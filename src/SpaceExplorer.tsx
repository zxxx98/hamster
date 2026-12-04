import { useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, ScrollView, View } from "react-native";
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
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
import { Btn, C, Chip, Circle, Empty, Field, Primary, T, between, box, row } from "./ui";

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

function CrossUnitTargetPicker({
  allRooms,
  dstRoom,
  dstRoomUnits,
  dstPlace,
  dstLayout,
  dstLayoutZones,
  dstZoneId,
  dstZoneName,
  frame,
  sourceName,
  itemCount,
  transferError,
  transferBusy,
  onSelectRoom,
  onChangePlace,
  onToggleZone,
  onConfirm,
}: {
  allRooms: string[];
  dstRoom: string;
  dstRoomUnits: string[];
  dstPlace: string;
  dstLayout?: UnitLayoutRecord;
  dstLayoutZones: ReturnType<typeof resolveUnitZones>;
  dstZoneId: string;
  dstZoneName: string;
  frame: number;
  sourceName: string;
  itemCount: number;
  transferError: string;
  transferBusy: boolean;
  onSelectRoom: (r: string) => void;
  onChangePlace: (p: string) => void;
  onToggleZone: (zoneId: string, zoneName: string) => void;
  onConfirm: () => void;
}) {
  const cleanDstPlace = dstPlace.trim();
  return (
    <>
      <View style={{ gap: 7 }}>
        <T size={12} w="700">
          目标空间
        </T>
        <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
          {allRooms.map((r) => (
            <Chip
              key={r}
              title={r}
              active={dstRoom === r}
              onPress={() => onSelectRoom(r)}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: 7 }}>
        {dstRoomUnits.length > 0 && (
          <>
            <T size={12} w="700">
              目标单元
            </T>
            <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
              {dstRoomUnits.map((u) => (
                <Chip
                  key={u}
                  title={u}
                  active={cleanDstPlace === u}
                  onPress={() => onChangePlace(u)}
                />
              ))}
            </View>
          </>
        )}
        <Field
          label={dstRoomUnits.length > 0 ? "或输入新单元名称" : "目标单元"}
          placeholder="例如 储物柜、真空压缩袋"
          value={dstPlace}
          onChange={onChangePlace}
        />
      </View>

      {dstLayout && dstLayoutZones.length > 0 && (
        <View style={{ gap: 7 }}>
          <T size={12} w="700">
            点选目标内部区域（选填）
          </T>
          <UnitDiagram
            layout={dstLayout.layout}
            aspectW={dstLayout.aspectW}
            aspectH={dstLayout.aspectH}
            width={Math.max(180, frame - 68)}
            maxHeight={180}
            variant="browse"
            selectedZoneId={dstZoneId}
            onSelectZone={(zid) => {
              const z = dstLayoutZones.find((item) => item.id === zid);
              if (z) onToggleZone(z.id, z.name);
            }}
          />
          {!!dstZoneName && (
            <T size={12} color={C.muted}>
              已选目标区域：{dstZoneName}
            </T>
          )}
        </View>
      )}

      {!!transferError && (
        <T size={12} color={C.red}>
          {transferError}
        </T>
      )}
      <View style={{ gap: 6 }}>
        <T size={12} color={C.muted}>
          将从「{sourceName}」搬出 {itemCount} 种物品
        </T>
        <Primary label="确认搬移" loading={transferBusy} onPress={onConfirm} />
      </View>
    </>
  );
}

export function UnitDetailView({
  room,
  unitName,
  existingNames,
  allRooms,
  spacePlaces,
  allUnitLayouts,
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
  onSwapZones,
  onMoveItems,
  onItem,
}: {
  room: string;
  unitName: string;
  existingNames: string[];
  allRooms: string[];
  spacePlaces: Record<string, string[]>;
  allUnitLayouts: UnitLayoutRecord[];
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
  onSwapZones: (
    zoneA: { id: string; name: string },
    zoneB: { id: string; name: string },
  ) => Promise<void>;
  onMoveItems: (
    source: { zoneId?: string; zoneName?: string },
    target: {
      room: string;
      place: string;
      zoneId?: string;
      zoneName?: string;
    },
  ) => Promise<void>;
  onItem: (item: Item) => void;
}) {
  const [selectedZoneId, setSelectedZoneId] = useState(initialZoneId || "");
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState(unitName);
  const [renameError, setRenameError] = useState("");
  const [transfer, setTransfer] = useState<{
    mode: "swap" | "moveSameUnit" | "moveCrossUnit";
    sourceZoneId: string;
  } | null>(null);
  const [targetZoneId, setTargetZoneId] = useState("");
  const [dstRoom, setDstRoom] = useState(room);
  const [dstPlace, setDstPlace] = useState("");
  const [dstZoneId, setDstZoneId] = useState("");
  const [dstZoneName, setDstZoneName] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState("");
  const transferBusyRef = useRef(false);
  const transferMode = transfer?.mode;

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

  useEffect(() => {
    setTransfer(null);
    setTargetZoneId("");
    setDstRoom(room);
    setDstPlace("");
    setDstZoneId("");
    setDstZoneName("");
    setTransferError("");
  }, [room, unitName, layoutRecord?.id]);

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
  const activeZoneId = transfer?.sourceZoneId ?? selectedZoneId;
  const selectedZone = useMemo(
    () => zones.find((z) => z.id === activeZoneId),
    [zones, activeZoneId],
  );

  useEffect(() => {
    if (transfer?.sourceZoneId && !selectedZone) setTransfer(null);
  }, [transfer?.sourceZoneId, selectedZone]);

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

  const swapOrMoveTargetZone = useMemo(
    () => zones.find((z) => z.id === targetZoneId),
    [zones, targetZoneId],
  );

  const dstRoomUnits = useMemo(
    () => [
      ...new Set([
        ...(spacePlaces[dstRoom] || []),
        ...allUnitLayouts
          .filter((l) => !l.deleted && l.room === dstRoom)
          .map((l) => l.name),
        ...items
          .filter((i) => i.room === dstRoom && i.place.trim())
          .map((i) => i.place.trim()),
      ]),
    ],
    [spacePlaces, allUnitLayouts, items, dstRoom],
  );

  const cleanDstPlace = dstPlace.trim();
  const dstLayout = useMemo(
    () =>
      dstRoom && cleanDstPlace
        ? allUnitLayouts.find(
            (l) => !l.deleted && l.room === dstRoom && l.name === cleanDstPlace,
          )
        : undefined,
    [allUnitLayouts, dstRoom, cleanDstPlace],
  );
  const dstLayoutZones = useMemo(
    () => (dstLayout ? resolveUnitZones(dstLayout.layout) : []),
    [dstLayout],
  );

  function closeTransfer() {
    if (transferBusyRef.current) return;
    setTransfer(null);
    setTargetZoneId("");
    setTransferError("");
  }

  function startSwapMode() {
    if (!selectedZone || zones.length < 2) return;
    setTransferError("");
    setTargetZoneId("");
    setTransfer({ mode: "swap", sourceZoneId: selectedZone.id });
  }

  function startMoveMode() {
    setTransferError("");
    setTargetZoneId("");
    const defaultDstRoom =
      layoutRecord && zones.length >= 2
        ? room
        : allRooms.find((r) => r !== room) || room;
    setDstRoom(defaultDstRoom);
    setDstPlace("");
    setDstZoneId("");
    setDstZoneName("");
    setTransfer({
      mode: selectedZone && zones.length >= 2 ? "moveSameUnit" : "moveCrossUnit",
      sourceZoneId: selectedZone?.id ?? "",
    });
  }

  async function confirmSwap() {
    if (!selectedZone || !swapOrMoveTargetZone || transferBusyRef.current) return;
    transferBusyRef.current = true;
    setTransferBusy(true);
    setTransferError("");
    try {
      await onSwapZones(
        { id: selectedZone.id, name: selectedZone.name },
        { id: swapOrMoveTargetZone.id, name: swapOrMoveTargetZone.name },
      );
      setSelectedZoneId(swapOrMoveTargetZone.id);
      setTransfer(null);
      setTargetZoneId("");
    } catch (e) {
      setTransferError(
        e instanceof Error ? e.message : "互换失败，请稍后重试",
      );
    } finally {
      transferBusyRef.current = false;
      setTransferBusy(false);
    }
  }

  async function confirmSameUnitMove() {
    if (!selectedZone || !swapOrMoveTargetZone || transferBusyRef.current) return;
    transferBusyRef.current = true;
    setTransferBusy(true);
    setTransferError("");
    try {
      await onMoveItems(
        { zoneId: selectedZone.id, zoneName: selectedZone.name },
        {
          room,
          place: unitName,
          zoneId: swapOrMoveTargetZone.id,
          zoneName: swapOrMoveTargetZone.name,
        },
      );
      setSelectedZoneId(swapOrMoveTargetZone.id);
      setTransfer(null);
      setTargetZoneId("");
    } catch (e) {
      setTransferError(
        e instanceof Error ? e.message : "搬移失败，请稍后重试",
      );
    } finally {
      transferBusyRef.current = false;
      setTransferBusy(false);
    }
  }

  async function confirmCrossUnitMove() {
    if (!transfer || transferBusyRef.current) return;
    const sourceZoneId = transfer.sourceZoneId;
    if (sourceZoneId && !selectedZone) return;
    const targetPlace = dstPlace.trim();
    if (!dstRoom.trim()) {
      setTransferError("请选择目标空间");
      return;
    }
    if (!targetPlace) {
      setTransferError("请选择或输入目标单元名称");
      return;
    }
    if (
      dstRoom.trim() === room &&
      targetPlace === unitName &&
      dstZoneId === sourceZoneId
    ) {
      setTransferError("目标位置与当前位置相同");
      return;
    }
    transferBusyRef.current = true;
    setTransferBusy(true);
    setTransferError("");
    try {
      await onMoveItems(
        selectedZone
          ? { zoneId: selectedZone.id, zoneName: selectedZone.name }
          : {},
        {
          room: dstRoom.trim(),
          place: targetPlace,
          zoneId: dstZoneId,
          zoneName: dstZoneName,
        },
      );
      setTransfer(null);
      setTargetZoneId("");
    } catch (e) {
      setTransferError(
        e instanceof Error ? e.message : "搬移失败，请稍后重试",
      );
    } finally {
      transferBusyRef.current = false;
      setTransferBusy(false);
    }
  }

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
          {(transferMode === "swap" || transferMode === "moveSameUnit") &&
            selectedZone && (
              <View
                style={{
                  ...box,
                  borderColor: "#d6c57a",
                  backgroundColor: "#fff4cb",
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  ...between,
                  gap: 8,
                }}
              >
                <T size={12} w="700" style={{ flex: 1, minWidth: 0 }}>
                  {transferMode === "swap"
                    ? `点击图中另一格，与「${selectedZone.name}」互换物品`
                    : `点击图中目标格，移入「${selectedZone.name}」的 ${visibleItems.length} 种物品`}
                </T>
                <Btn label="退出选择" onPress={closeTransfer}>
                  <T size={12} w="700" color={C.muted}>
                    取消
                  </T>
                </Btn>
              </View>
            )}

          <UnitDiagram
            layout={layoutRecord.layout}
            aspectW={layoutRecord.aspectW}
            aspectH={layoutRecord.aspectH}
            width={frame - 40}
            maxHeight={300}
            widthCm={layoutRecord.widthCm}
            heightCm={layoutRecord.heightCm}
            variant="browse"
            selectedZoneId={activeZoneId}
            secondaryZoneId={
              transferMode === "swap" || transferMode === "moveSameUnit"
                ? targetZoneId
                : undefined
            }
            zoneStats={zoneStats}
            onSelectZone={(zid) => {
              if (transferMode === "moveCrossUnit" || transferBusyRef.current) {
                return;
              }
              if (transferMode === "swap" || transferMode === "moveSameUnit") {
                if (zid === activeZoneId) return;
                setTargetZoneId((cur) => (cur === zid ? "" : zid));
                setTransferError("");
                return;
              }
              setSelectedZoneId((cur) => (cur === zid ? "" : zid));
            }}
          />

          {transferMode === "swap" && selectedZone ? (
            <View
              style={{
                ...box,
                backgroundColor: C.white,
                padding: 14,
                gap: 12,
              }}
            >
              <View style={between}>
                <T size={15} w="800">
                  两格互换物品
                </T>
                <Btn label="取消互换" onPress={closeTransfer}>
                  <X size={16} color={C.muted} />
                </Btn>
              </View>
              <View
                style={{
                  ...box,
                  borderColor: "#d9dbd0",
                  backgroundColor: C.paper,
                  padding: 11,
                  gap: 6,
                }}
              >
                <T size={13} w="700">
                  {selectedZone.name}（{zoneStats[selectedZone.id]?.count || 0} 种）
                  {"  ⇄  "}
                  {swapOrMoveTargetZone
                    ? `${swapOrMoveTargetZone.name}（${zoneStats[swapOrMoveTargetZone.id]?.count || 0} 种）`
                    : "请在上方点击另一格"}
                </T>
                <T size={12} color={C.muted}>
                  互换后两格内的全部物品会自动对调位置，名称与数量保持不变。
                </T>
              </View>
              {!!swapOrMoveTargetZone &&
                (zoneStats[selectedZone.id]?.count || 0) === 0 &&
                (zoneStats[swapOrMoveTargetZone.id]?.count || 0) === 0 && (
                  <T size={12} color={C.muted}>
                    这两个区域目前都没有物品，无需互换
                  </T>
                )}
              {!!transferError && (
                <T size={12} color={C.red}>
                  {transferError}
                </T>
              )}
              <Primary
                label={
                  swapOrMoveTargetZone
                    ? `确认互换「${selectedZone.name}」与「${swapOrMoveTargetZone.name}」`
                    : "请先在上方选择目标区域"
                }
                disabled={
                  !swapOrMoveTargetZone ||
                  ((zoneStats[selectedZone.id]?.count || 0) === 0 &&
                    (zoneStats[swapOrMoveTargetZone.id]?.count || 0) === 0)
                }
                loading={transferBusy}
                onPress={() => void confirmSwap()}
              />
            </View>
          ) : (transferMode === "moveSameUnit" ||
              transferMode === "moveCrossUnit") &&
            selectedZone ? (
            <View
              style={{
                ...box,
                backgroundColor: C.white,
                padding: 14,
                gap: 12,
              }}
            >
              <View style={between}>
                <T size={15} w="800" style={{ flex: 1, minWidth: 0 }}>
                  整格搬家 · 「{selectedZone.name}」（{visibleItems.length} 种）
                </T>
                <Btn label="取消搬家" onPress={closeTransfer}>
                  <X size={16} color={C.muted} />
                </Btn>
              </View>

              {zones.length >= 2 && (
                <View
                  style={{
                    ...box,
                    borderRadius: 11,
                    borderColor: "#d1d3c7",
                    backgroundColor: C.paper,
                    padding: 3,
                    ...row,
                    gap: 4,
                  }}
                >
                  {(
                    [
                      ["moveSameUnit", "移到本单元其他格"],
                      ["moveCrossUnit", "移到其他空间/单元"],
                    ] as const
                  ).map(([modeKey, label]) => {
                    const active = transferMode === modeKey;
                    return (
                      <Btn
                        key={modeKey}
                        label={label}
                        disabled={transferBusy}
                        onPress={() => {
                          setTransfer((current) =>
                            current ? { ...current, mode: modeKey } : current,
                          );
                          setTransferError("");
                        }}
                        style={{
                          flex: 1,
                          borderRadius: 8,
                          paddingVertical: 7,
                          alignItems: "center",
                          backgroundColor: active ? C.ink : "transparent",
                        }}
                      >
                        <T
                          size={12}
                          w={active ? "700" : "600"}
                          color={active ? C.white : C.muted}
                        >
                          {label}
                        </T>
                      </Btn>
                    );
                  })}
                </View>
              )}

              {transferMode === "moveSameUnit" ? (
                <>
                  <T size={12} color={C.muted}>
                    {swapOrMoveTargetZone
                      ? `目标：${swapOrMoveTargetZone.name}（当前 ${zoneStats[swapOrMoveTargetZone.id]?.count || 0} 种）`
                      : "请点击上方结构图中的目标区域"}
                  </T>
                  {!!transferError && (
                    <T size={12} color={C.red}>
                      {transferError}
                    </T>
                  )}
                  <Primary
                    label={
                      swapOrMoveTargetZone
                        ? `确认移入「${swapOrMoveTargetZone.name}」`
                        : "请先在上方选择目标区域"
                    }
                    disabled={!swapOrMoveTargetZone}
                    loading={transferBusy}
                    onPress={() => void confirmSameUnitMove()}
                  />
                </>
              ) : (
                <CrossUnitTargetPicker
                  allRooms={allRooms}
                  dstRoom={dstRoom}
                  dstRoomUnits={dstRoomUnits}
                  dstPlace={dstPlace}
                  dstLayout={dstLayout}
                  dstLayoutZones={dstLayoutZones}
                  dstZoneId={dstZoneId}
                  dstZoneName={dstZoneName}
                  frame={frame}
                  sourceName={selectedZone.name}
                  itemCount={visibleItems.length}
                  transferError={transferError}
                  transferBusy={transferBusy}
                  onSelectRoom={(r) => {
                    setDstRoom(r);
                    setDstPlace("");
                    setDstZoneId("");
                    setDstZoneName("");
                    setTransferError("");
                  }}
                  onChangePlace={(p) => {
                    setDstPlace(p);
                    setDstZoneId("");
                    setDstZoneName("");
                    if (transferError) setTransferError("");
                  }}
                  onToggleZone={(zid, zname) => {
                    if (dstZoneId === zid) {
                      setDstZoneId("");
                      setDstZoneName("");
                    } else {
                      setDstZoneId(zid);
                      setDstZoneName(zname);
                    }
                  }}
                  onConfirm={() => void confirmCrossUnitMove()}
                />
              )}
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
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
                    disabled={transferBusy}
                    onPress={() => {
                      closeTransfer();
                      setSelectedZoneId("");
                    }}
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

            {selectedZone && !transferMode && (zones.length >= 2 || visibleItems.length > 0) && (
              <View style={[row, { gap: 8 }]}>
                {zones.length >= 2 && (
                  <Btn
                    label="与其他区域互换物品"
                    onPress={startSwapMode}
                    style={{
                      ...box,
                      borderColor: "#d1d3c7",
                      backgroundColor: C.white,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      ...row,
                      gap: 5,
                    }}
                  >
                    <ArrowLeftRight size={13} color={C.ink} />
                    <T size={12} w="700">
                      两格互换
                    </T>
                  </Btn>
                )}
                <Btn
                  label="整格搬家"
                  disabled={visibleItems.length === 0}
                  onPress={startMoveMode}
                  style={{
                    ...box,
                    borderColor: "#d1d3c7",
                    backgroundColor: C.white,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    ...row,
                    gap: 5,
                  }}
                >
                  <ArrowUpRight size={13} color={C.ink} />
                  <T size={12} w="700">
                    整格搬家
                  </T>
                </Btn>
              </View>
            )}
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

          {!!unitName && unitItems.length > 0 && (
            <View style={[between, { gap: 8 }]}>
              <T size={14} w="800">
                单元内物品 · {unitItems.length} 种
              </T>
              {transferMode !== "moveCrossUnit" && (
                <Btn
                  label="整单元搬家"
                  onPress={startMoveMode}
                  style={{
                    ...box,
                    borderColor: "#d1d3c7",
                    backgroundColor: C.white,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    ...row,
                    gap: 5,
                  }}
                >
                  <ArrowUpRight size={13} color={C.ink} />
                  <T size={12} w="700">
                    整单元搬家
                  </T>
                </Btn>
              )}
            </View>
          )}

          {transferMode === "moveCrossUnit" && (
            <View
              style={{
                ...box,
                backgroundColor: C.white,
                padding: 14,
                gap: 12,
              }}
            >
              <View style={between}>
                <T size={15} w="800" style={{ flex: 1, minWidth: 0 }}>
                  整单元搬家（{unitItems.length} 种物品）
                </T>
                <Btn label="取消搬家" onPress={closeTransfer}>
                  <X size={16} color={C.muted} />
                </Btn>
              </View>
              <CrossUnitTargetPicker
                allRooms={allRooms}
                dstRoom={dstRoom}
                dstRoomUnits={dstRoomUnits}
                dstPlace={dstPlace}
                dstLayout={dstLayout}
                dstLayoutZones={dstLayoutZones}
                dstZoneId={dstZoneId}
                dstZoneName={dstZoneName}
                frame={frame}
                sourceName={unitName}
                itemCount={unitItems.length}
                transferError={transferError}
                transferBusy={transferBusy}
                onSelectRoom={(r) => {
                  setDstRoom(r);
                  setDstPlace("");
                  setDstZoneId("");
                  setDstZoneName("");
                  setTransferError("");
                }}
                onChangePlace={(p) => {
                  setDstPlace(p);
                  setDstZoneId("");
                  setDstZoneName("");
                  if (transferError) setTransferError("");
                }}
                onToggleZone={(zid, zname) => {
                  if (dstZoneId === zid) {
                    setDstZoneId("");
                    setDstZoneName("");
                  } else {
                    setDstZoneId(zid);
                    setDstZoneName(zname);
                  }
                }}
                onConfirm={() => void confirmCrossUnitMove()}
              />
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
