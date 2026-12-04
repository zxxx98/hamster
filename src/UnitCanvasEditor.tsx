import { useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  Combine,
  Copy,
  Grid2x2,
  LayoutTemplate,
  Plus,
  Redo2,
  Rows2,
  Ruler,
  Trash2,
  Undo2,
  X,
} from "lucide-react-native";
import { Item } from "./model";
import {
  ASPECT_PRESETS,
  BOARD_STYLE_LABELS,
  BoardLayout,
  BoardStyle,
  MAX_ZONE_NAME_LENGTH,
  PARTITION_STYLE_LABELS,
  PartitionLayout,
  PartitionStyle,
  UNIT_TEMPLATES,
  UnitLayoutRecord,
  UnitLayoutSpec,
  addBoardZone,
  canMergePartitionZone,
  computeLayoutItemReconciliation,
  countPartitionZones,
  deleteBoardZone,
  deletePartitionZone,
  duplicateBoardZone,
  formatAspectLabel,
  formatCmSummary,
  instantiateTemplate,
  makeLayoutId,
  mergePartitionZone,
  moveBoardZone,
  normalizeZoneName,
  parseCmInput,
  renameZone,
  resizeBoardZone,
  resizePartitionSplit,
  resolveUnitZones,
  splitPartitionZone,
  updateZoneStyle,
  MAX_BOARD_ZONES,
  MAX_PARTITION_ZONES,
} from "./unitLayout";
import { UnitDiagram } from "./UnitDiagram";
import { KeyboardLift } from "./KeyboardAvoid";
import { Btn, C, Chip, Circle, Field, Primary, T, between, box, font, row } from "./ui";

type DraftState = {
  layout: UnitLayoutSpec;
  aspectW: number;
  aspectH: number;
  widthCm?: number;
  heightCm?: number;
  templateId?: string;
  selectedZoneId: string;
  mergeMap: Record<string, string>;
};

type ActiveSheet =
  | null
  | "templates"
  | "size"
  | "divide"
  | "confirmOrphans"
  | "confirmDeleteLayout";

const MAX_UNDO = 30;
const TEMPLATE_PREVIEWS: Record<string, UnitLayoutSpec> = Object.fromEntries(
  UNIT_TEMPLATES.map((t) => [t.id, t.build()]),
);

function cloneDraft(d: DraftState): DraftState {
  return {
    layout: JSON.parse(JSON.stringify(d.layout)) as UnitLayoutSpec,
    aspectW: d.aspectW,
    aspectH: d.aspectH,
    widthCm: d.widthCm,
    heightCm: d.heightCm,
    templateId: d.templateId,
    selectedZoneId: d.selectedZoneId,
    mergeMap: { ...d.mergeMap },
  };
}

function initialDraft(existing?: UnitLayoutRecord): DraftState {
  if (existing) {
    const zones = resolveUnitZones(existing.layout);
    return {
      layout: JSON.parse(JSON.stringify(existing.layout)) as UnitLayoutSpec,
      aspectW: existing.aspectW,
      aspectH: existing.aspectH,
      widthCm: existing.widthCm,
      heightCm: existing.heightCm,
      templateId: existing.templateId,
      selectedZoneId: zones[0]?.id || "",
      mergeMap: {},
    };
  }
  const { template, layout } = instantiateTemplate("wardrobe-2");
  const zones = resolveUnitZones(layout);
  return {
    layout,
    aspectW: template.aspectW,
    aspectH: template.aspectH,
    templateId: template.id,
    selectedZoneId: zones[0]?.id || "",
    mergeMap: {},
  };
}

export function UnitCanvasEditor({
  room,
  unitName,
  existing,
  unitItems,
  initialOpenTemplates = false,
  onCancel,
  onSave,
  onDeleteLayout,
}: {
  room: string;
  unitName: string;
  existing?: UnitLayoutRecord;
  unitItems: Item[];
  initialOpenTemplates?: boolean;
  onCancel: () => void;
  onSave: (
    record: UnitLayoutRecord,
    mergeMap: Record<string, string>,
  ) => void;
  onDeleteLayout?: (layoutId: string) => void;
}) {
  const { width: winWidth } = useWindowDimensions();
  const frameWidth = Math.min(winWidth, 496);

  const [draft, setDraft] = useState<DraftState>(() => initialDraft(existing));
  const [past, setPast] = useState<DraftState[]>([]);
  const [future, setFuture] = useState<DraftState[]>([]);
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(() =>
    initialOpenTemplates && !existing ? "templates" : null,
  );
  const [error, setError] = useState("");
  const [stageSize, setStageSize] = useState({ width: frameWidth, height: 320 });

  const [nameInput, setNameInput] = useState("");
  const renameBaseRef = useRef<DraftState | null>(null);
  const dragSnapshotRef = useRef<DraftState | null>(null);

  // Template picker state
  const [tplMode, setTplMode] = useState<"partition" | "board">(() =>
    draft.layout.mode,
  );
  const [tplSelectedId, setTplSelectedId] = useState<string>(
    () => draft.templateId || "wardrobe-2",
  );
  const [tplAspectW, setTplAspectW] = useState(draft.aspectW);
  const [tplAspectH, setTplAspectH] = useState(draft.aspectH);
  const [tplShowCm, setTplShowCm] = useState(
    Boolean(draft.widthCm || draft.heightCm),
  );
  const [tplWidthCm, setTplWidthCm] = useState(
    draft.widthCm ? String(draft.widthCm) : "",
  );
  const [tplHeightCm, setTplHeightCm] = useState(
    draft.heightCm ? String(draft.heightCm) : "",
  );

  // Size sheet state
  const [sizeAspectW, setSizeAspectW] = useState(draft.aspectW);
  const [sizeAspectH, setSizeAspectH] = useState(draft.aspectH);
  const [sizeWidthCm, setSizeWidthCm] = useState(
    draft.widthCm ? String(draft.widthCm) : "",
  );
  const [sizeHeightCm, setSizeHeightCm] = useState(
    draft.heightCm ? String(draft.heightCm) : "",
  );

  const zones = useMemo(() => resolveUnitZones(draft.layout), [draft.layout]);
  const selectedZone = useMemo(
    () => zones.find((z) => z.id === draft.selectedZoneId) || zones[0] || null,
    [zones, draft.selectedZoneId],
  );

  useEffect(() => {
    renameBaseRef.current = null;
    setNameInput(selectedZone?.name || "");
  }, [selectedZone?.id]);

  // Keep nameInput aligned after undo/redo or template replacement
  useEffect(() => {
    if (!renameBaseRef.current) {
      setNameInput(selectedZone?.name || "");
    }
  }, [selectedZone?.name]);

  const draftRef = useRef(draft);
  draftRef.current = draft;

  function pushUndo(snapshot: DraftState) {
    setPast((prev) => [...prev.slice(-(MAX_UNDO - 1)), cloneDraft(snapshot)]);
    setFuture([]);
  }

  function commitDraft(next: DraftState, snapshot: DraftState = draftRef.current) {
    pushUndo(snapshot);
    setDraft(next);
    setError("");
  }

  function commitPendingRename(target = draftRef.current): DraftState {
    const sel = resolveUnitZones(target.layout).find(
      (z) => z.id === target.selectedZoneId,
    );
    if (!sel) {
      renameBaseRef.current = null;
      return target;
    }
    const clean = normalizeZoneName(nameInput, sel.name);
    if (clean !== sel.name || renameBaseRef.current) {
      const nextLayout = renameZone(target.layout, sel.id, clean);
      const nextDraft = { ...target, layout: nextLayout };
      if (renameBaseRef.current) {
        pushUndo(renameBaseRef.current);
        renameBaseRef.current = null;
      }
      setDraft(nextDraft);
      setNameInput(clean);
      return nextDraft;
    }
    return target;
  }

  function undo() {
    Keyboard.dismiss();
    renameBaseRef.current = null;
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [cloneDraft(draftRef.current), ...f.slice(0, MAX_UNDO - 1)]);
      setDraft(previous);
      setError("");
      return prev.slice(0, -1);
    });
  }

  function redo() {
    Keyboard.dismiss();
    renameBaseRef.current = null;
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const [next, ...rest] = prev;
      setPast((p) => [...p.slice(-(MAX_UNDO - 1)), cloneDraft(draftRef.current)]);
      setDraft(next);
      setError("");
      return rest;
    });
  }

  function handleSelectZone(zoneId: string) {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (settled.selectedZoneId === zoneId) return;
    setDraft({ ...settled, selectedZoneId: zoneId });
    setError("");
  }

  function handleNameChange(text: string) {
    if (!selectedZone) return;
    if (!renameBaseRef.current) {
      renameBaseRef.current = cloneDraft(draft);
    }
    setNameInput(text);
    const trimmed = text.replace(/\s+/g, " ").trim();
    if (trimmed) {
      setDraft((cur) => ({
        ...cur,
        layout: renameZone(cur.layout, selectedZone.id, trimmed),
      }));
    }
  }

  function handleSplit(dir: "h" | "v", parts: 2 | 3 | 4) {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (settled.layout.mode !== "partition" || !selectedZone) return;
    const total = countPartitionZones(settled.layout.root);
    if (total + parts - 1 > MAX_PARTITION_ZONES) {
      setError(`单个单元最多划分 ${MAX_PARTITION_ZONES} 个区域`);
      return;
    }
    const nextLayout = splitPartitionZone(
      settled.layout,
      selectedZone.id,
      dir,
      parts,
    );
    if (nextLayout === settled.layout) {
      setError("这个方向空间不足或已达到划分层数上限");
      return;
    }
    commitDraft({ ...settled, layout: nextLayout }, settled);
    setActiveSheet(null);
  }

  function handleMerge() {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (settled.layout.mode !== "partition" || !selectedZone) return;
    const merged = mergePartitionZone(settled.layout, selectedZone.id);
    if (!merged) return;
    const nextMergeMap = {
      ...settled.mergeMap,
      [merged.removedId]: merged.keptId,
    };
    commitDraft(
      {
        ...settled,
        layout: merged.layout,
        selectedZoneId: merged.keptId,
        mergeMap: nextMergeMap,
      },
      settled,
    );
  }

  function handleDeletePartitionZone() {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (settled.layout.mode !== "partition" || !selectedZone) return;
    const deleted = deletePartitionZone(settled.layout, selectedZone.id);
    if (!deleted) {
      setError("至少保留一个区域");
      return;
    }
    commitDraft(
      {
        ...settled,
        layout: deleted.layout,
        selectedZoneId: deleted.nextSelectedId,
      },
      settled,
    );
  }

  function handleStyleChange(style: PartitionStyle | BoardStyle) {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (!selectedZone || selectedZone.style === style) return;
    const nextLayout = updateZoneStyle(settled.layout, selectedZone.id, style);
    commitDraft({ ...settled, layout: nextLayout }, settled);
  }

  function handleAddBoardZone(style: BoardStyle) {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (settled.layout.mode !== "board") return;
    const res = addBoardZone(settled.layout, style);
    if (!res.addedId) {
      setError(`洞洞板最多添加 ${MAX_BOARD_ZONES} 个区域`);
      return;
    }
    commitDraft(
      { ...settled, layout: res.layout, selectedZoneId: res.addedId },
      settled,
    );
  }

  function handleDuplicateBoardZone() {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (settled.layout.mode !== "board" || !selectedZone) return;
    const res = duplicateBoardZone(settled.layout, selectedZone.id);
    if (!res.addedId) {
      setError(`洞洞板最多添加 ${MAX_BOARD_ZONES} 个区域`);
      return;
    }
    commitDraft(
      { ...settled, layout: res.layout, selectedZoneId: res.addedId },
      settled,
    );
  }

  function handleDeleteBoardZone() {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (settled.layout.mode !== "board" || !selectedZone) return;
    const nextLayout = deleteBoardZone(settled.layout, selectedZone.id);
    const nextSelected = nextLayout.zones[0]?.id || "";
    commitDraft(
      { ...settled, layout: nextLayout, selectedZoneId: nextSelected },
      settled,
    );
  }

  function handleDragSplit(
    splitId: string,
    handleIndex: number,
    localFrac: number,
  ) {
    setDraft((cur) => {
      if (cur.layout.mode !== "partition") return cur;
      if (!dragSnapshotRef.current) {
        dragSnapshotRef.current = cloneDraft(cur);
      }
      const nextLayout = resizePartitionSplit(
        cur.layout,
        splitId,
        handleIndex,
        localFrac,
      );
      return nextLayout === cur.layout ? cur : { ...cur, layout: nextLayout };
    });
  }

  function handleMoveBoardZone(zoneId: string, x: number, y: number) {
    setDraft((cur) => {
      if (cur.layout.mode !== "board") return cur;
      if (!dragSnapshotRef.current) {
        dragSnapshotRef.current = cloneDraft(cur);
      }
      const nextLayout = moveBoardZone(cur.layout, zoneId, x, y);
      return { ...cur, layout: nextLayout, selectedZoneId: zoneId };
    });
  }

  function handleResizeBoardZone(zoneId: string, w: number, h: number) {
    setDraft((cur) => {
      if (cur.layout.mode !== "board") return cur;
      if (!dragSnapshotRef.current) {
        dragSnapshotRef.current = cloneDraft(cur);
      }
      const nextLayout = resizeBoardZone(cur.layout, zoneId, w, h);
      return { ...cur, layout: nextLayout, selectedZoneId: zoneId };
    });
  }

  function finishDragTransform() {
    const snap = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    if (!snap) return;
    if (JSON.stringify(snap.layout) !== JSON.stringify(draftRef.current.layout)) {
      pushUndo(snap);
    }
  }

  function openTemplatePicker() {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    setTplMode(settled.layout.mode);
    const matched = UNIT_TEMPLATES.find((t) => t.id === settled.templateId);
    const fallback =
      UNIT_TEMPLATES.find((t) => t.mode === settled.layout.mode) ||
      UNIT_TEMPLATES[0];
    setTplSelectedId(matched?.id || fallback.id);
    setTplAspectW(settled.aspectW);
    setTplAspectH(settled.aspectH);
    setTplWidthCm(settled.widthCm ? String(settled.widthCm) : "");
    setTplHeightCm(settled.heightCm ? String(settled.heightCm) : "");
    setTplShowCm(Boolean(settled.widthCm || settled.heightCm));
    setActiveSheet("templates");
  }

  function openSizeSheet() {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    setSizeAspectW(settled.aspectW);
    setSizeAspectH(settled.aspectH);
    setSizeWidthCm(settled.widthCm ? String(settled.widthCm) : "");
    setSizeHeightCm(settled.heightCm ? String(settled.heightCm) : "");
    setActiveSheet("size");
  }

  function applyTemplateChoice() {
    const { template, layout } = instantiateTemplate(tplSelectedId);
    const nextZones = resolveUnitZones(layout);
    const widthCm = parseCmInput(tplWidthCm);
    const heightCm = parseCmInput(tplHeightCm);
    commitDraft({
      layout,
      aspectW: tplAspectW,
      aspectH: tplAspectH,
      widthCm,
      heightCm,
      templateId: template.id,
      selectedZoneId: nextZones[0]?.id || "",
      mergeMap: {},
    });
    setActiveSheet(null);
  }

  function applySizeChoice() {
    const widthCm = parseCmInput(sizeWidthCm);
    const heightCm = parseCmInput(sizeHeightCm);
    commitDraft({
      ...draftRef.current,
      aspectW: sizeAspectW,
      aspectH: sizeAspectH,
      widthCm,
      heightCm,
    });
    setActiveSheet(null);
  }

  function finalizeSave(settled: DraftState) {
    const record: UnitLayoutRecord = {
      id: existing?.id || makeLayoutId(),
      room,
      name: unitName,
      aspectW: settled.aspectW,
      aspectH: settled.aspectH,
      ...(settled.widthCm !== undefined ? { widthCm: settled.widthCm } : {}),
      ...(settled.heightCm !== undefined ? { heightCm: settled.heightCm } : {}),
      ...(settled.templateId ? { templateId: settled.templateId } : {}),
      layout: settled.layout,
      updated: Date.now(),
      serverSeq: existing?.serverSeq ?? 0,
      dirty: true,
    };
    onSave(record, settled.mergeMap);
  }

  function handleFinishPress() {
    Keyboard.dismiss();
    const settled = commitPendingRename();
    if (settled.layout.mode === "board" && settled.layout.zones.length === 0) {
      setError("请至少保留一个区域，或点击「移除布局」恢复为普通单元");
      return;
    }
    const reconciliation = computeLayoutItemReconciliation(
      settled.layout,
      settled.mergeMap,
      unitItems,
    );
    if (reconciliation.orphanedCount > 0) {
      setActiveSheet("confirmOrphans");
      return;
    }
    finalizeSave(settled);
  }

  const mergeTarget =
    draft.layout.mode === "partition" && selectedZone
      ? canMergePartitionZone(draft.layout, selectedZone.id)
      : null;
  const cmSummary = formatCmSummary(draft.widthCm, draft.heightCm);
  const sizeBadge =
    formatAspectLabel(draft.aspectW, draft.aspectH) +
    (cmSummary ? ` · ${cmSummary}` : "");

  const modeTemplates = useMemo(
    () => UNIT_TEMPLATES.filter((t) => t.mode === tplMode),
    [tplMode],
  );
  const activeTemplateObj = useMemo(
    () => UNIT_TEMPLATES.find((t) => t.id === tplSelectedId) || modeTemplates[0],
    [tplSelectedId, modeTemplates],
  );
  const orphanStats = useMemo(
    () =>
      computeLayoutItemReconciliation(draft.layout, draft.mergeMap, unitItems),
    [draft.layout, draft.mergeMap, unitItems],
  );

  const stageMaxW = Math.min(stageSize.width - 36, 400);
  const stageMaxH = Math.max(160, stageSize.height - 26);

  return (
    <KeyboardLift
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 25,
        backgroundColor: C.paper,
      }}
    >
      <View
        accessibilityViewIsModal
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 496,
          alignSelf: "center",
          backgroundColor: C.paper,
        }}
      >
        {/* Top bar */}
        <View
          style={[
            between,
            {
              paddingHorizontal: 16,
              paddingTop: 10,
              paddingBottom: 8,
              gap: 8,
            },
          ]}
        >
          <Btn
            label="取消编辑"
            onPress={() => {
              Keyboard.dismiss();
              onCancel();
            }}
            style={{ paddingVertical: 6, paddingHorizontal: 4 }}
          >
            <T size={14} color={C.muted} w="600">
              取消
            </T>
          </Btn>
          <T
            size={16}
            w="800"
            lines={1}
            style={{ flex: 1, minWidth: 0, textAlign: "center" }}
          >
            编辑「{unitName}」
          </T>
          <View style={[row, { gap: 6, flexShrink: 0 }]}>
            <Circle
              label="撤销"
              size={32}
              disabled={past.length === 0}
              onPress={undo}
            >
              <Undo2 size={15} color={C.ink} />
            </Circle>
            <Circle
              label="重做"
              size={32}
              disabled={future.length === 0}
              onPress={redo}
            >
              <Redo2 size={15} color={C.ink} />
            </Circle>
            <Btn
              label="完成布局"
              onPress={handleFinishPress}
              style={{
                ...box,
                borderRadius: 11,
                backgroundColor: C.yellow,
                paddingHorizontal: 13,
                paddingVertical: 6,
              }}
            >
              <T size={13} w="800">
                完成
              </T>
            </Btn>
          </View>
        </View>

        {/* Sub-bar */}
        <View
          style={[
            row,
            {
              paddingHorizontal: 16,
              paddingBottom: 8,
              gap: 8,
              flexWrap: "wrap",
              borderBottomWidth: 1,
              borderBottomColor: "#e6e5da",
            },
          ]}
        >
          <Btn
            label="打开模板库"
            onPress={openTemplatePicker}
            style={{
              ...box,
              borderRadius: 16,
              borderColor: "#d1d3c7",
              backgroundColor: C.white,
              paddingHorizontal: 10,
              paddingVertical: 5,
              ...row,
              gap: 5,
            }}
          >
            <LayoutTemplate size={13} color={C.ink} />
            <T size={12} w="700">
              模板库
            </T>
          </Btn>
          <Btn
            label="调整比例与尺寸"
            onPress={openSizeSheet}
            style={{
              ...box,
              borderRadius: 16,
              borderColor: "#d1d3c7",
              backgroundColor: C.white,
              paddingHorizontal: 10,
              paddingVertical: 5,
              ...row,
              gap: 5,
            }}
          >
            <Ruler size={13} color={C.ink} />
            <T size={12} w="600">
              {sizeBadge}
            </T>
          </Btn>
          {!!existing && !!onDeleteLayout && (
            <Btn
              label="移除布局"
              onPress={() => {
                Keyboard.dismiss();
                setActiveSheet("confirmDeleteLayout");
              }}
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "#e5c3bd",
                backgroundColor: "#fdf3f1",
                paddingHorizontal: 10,
                paddingVertical: 5,
                marginLeft: "auto",
              }}
            >
              <T size={11} w="600" color={C.red}>
                移除布局
              </T>
            </Btn>
          )}
        </View>

        {/* Main Canvas Stage */}
        <View
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setStageSize({ width, height });
            }
          }}
          style={{
            flex: 1,
            minHeight: 170,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 16,
            paddingVertical: 10,
            gap: 8,
          }}
        >
          <UnitDiagram
            layout={draft.layout}
            aspectW={draft.aspectW}
            aspectH={draft.aspectH}
            width={stageMaxW}
            maxHeight={stageMaxH}
            widthCm={draft.widthCm}
            heightCm={draft.heightCm}
            variant="edit"
            selectedZoneId={selectedZone?.id}
            onSelectZone={handleSelectZone}
            onDragSplit={handleDragSplit}
            onDragSplitEnd={finishDragTransform}
            onMoveBoardZone={handleMoveBoardZone}
            onResizeBoardZone={handleResizeBoardZone}
            onBoardTransformEnd={finishDragTransform}
          />
          <T size={11} color={C.muted} lines={1}>
            {draft.layout.mode === "partition"
              ? "点选格子可切分或改名，拖动圆点可调比例"
              : "点选区域可改名，拖动移位，拖右下角圆点调大小"}
          </T>
        </View>

        {/* Divide popover bar */}
        {activeSheet === "divide" && draft.layout.mode === "partition" && selectedZone && (
          <View
            style={{
              backgroundColor: C.white,
              borderTopWidth: 1.4,
              borderColor: C.line,
              paddingHorizontal: 16,
              paddingVertical: 10,
              gap: 8,
            }}
          >
            <View style={between}>
              <T size={12} w="700">
                均分「{selectedZone.name}」
              </T>
              <Btn label="收起均分" onPress={() => setActiveSheet(null)}>
                <X size={15} color={C.muted} />
              </Btn>
            </View>
            <View style={[row, { gap: 8, flexWrap: "wrap" }]}>
              <T size={12} color={C.muted}>
                上下均分：
              </T>
              {([2, 3, 4] as const).map((n) => (
                <Chip
                  key={"h" + n}
                  title={`${n} 等份`}
                  active={false}
                  onPress={() => handleSplit("h", n)}
                />
              ))}
            </View>
            <View style={[row, { gap: 8, flexWrap: "wrap" }]}>
              <T size={12} color={C.muted}>
                左右均分：
              </T>
              {([2, 3, 4] as const).map((n) => (
                <Chip
                  key={"v" + n}
                  title={`${n} 等份`}
                  active={false}
                  onPress={() => handleSplit("v", n)}
                />
              ))}
            </View>
          </View>
        )}

        {/* Bottom Contextual Inspector */}
        <View
          style={{
            backgroundColor: C.white,
            borderTopWidth: 1.4,
            borderColor: C.line,
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: 12,
            gap: 10,
          }}
        >
          {!!error && (
            <T size={12} color={C.red}>
              {error}
            </T>
          )}

          {selectedZone ? (
            <>
              <View style={[row, { gap: 8, alignItems: "center" }]}>
                <T size={12} w="700" color={C.muted} style={{ flexShrink: 0 }}>
                  区域名
                </T>
                <TextInput
                  accessibilityLabel="区域名称"
                  value={nameInput}
                  maxLength={MAX_ZONE_NAME_LENGTH}
                  onChangeText={handleNameChange}
                  onBlur={() => {
                    commitPendingRename();
                  }}
                  placeholder="输入区域名称"
                  placeholderTextColor="#93958b"
                  style={{
                    ...box,
                    flex: 1,
                    minWidth: 0,
                    minHeight: 44,
                    borderColor: "#c1c4b6",
                    backgroundColor: C.paper,
                    paddingHorizontal: 10,
                    paddingVertical: 9,
                    fontFamily: font,
                    fontSize: 14,
                    color: C.ink,
                  }}
                />
                {draft.layout.mode === "board" && (
                  <>
                    <Btn
                      label="复制区域"
                      onPress={handleDuplicateBoardZone}
                      style={{
                        ...box,
                        borderColor: "#d1d3c7",
                        backgroundColor: C.paper,
                        paddingHorizontal: 9,
                        paddingVertical: 8,
                        ...row,
                        gap: 4,
                      }}
                    >
                      <Copy size={13} color={C.ink} />
                      <T size={12} w="600">
                        复制
                      </T>
                    </Btn>
                    <Btn
                      label="删除区域"
                      onPress={handleDeleteBoardZone}
                      style={{
                        ...box,
                        borderColor: "#e5c3bd",
                        backgroundColor: "#fdf3f1",
                        paddingHorizontal: 9,
                        paddingVertical: 8,
                      }}
                    >
                      <Trash2 size={14} color={C.red} />
                    </Btn>
                  </>
                )}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 6, paddingRight: 4 }}
              >
                {(draft.layout.mode === "partition"
                  ? (Object.entries(PARTITION_STYLE_LABELS) as [
                      PartitionStyle,
                      string,
                    ][])
                  : (Object.entries(BOARD_STYLE_LABELS) as [
                      BoardStyle,
                      string,
                    ][])
                ).map(([styleKey, styleLabel]) => {
                  const active = selectedZone.style === styleKey;
                  return (
                    <Btn
                      key={styleKey}
                      label={"样式 " + styleLabel}
                      onPress={() => handleStyleChange(styleKey)}
                      style={{
                        borderRadius: 14,
                        borderWidth: 1.2,
                        borderColor: active ? C.ink : "#d1d3c7",
                        backgroundColor: active ? "#fff2bf" : C.paper,
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                      }}
                    >
                      <T size={12} w={active ? "700" : "600"} color={C.ink}>
                        {styleLabel}
                      </T>
                    </Btn>
                  );
                })}
              </ScrollView>
            </>
          ) : (
            <T size={12} color={C.muted}>
              画布暂无区域，请点击下方按钮添加搁板、挂钩或收纳盒
            </T>
          )}

          {draft.layout.mode === "partition" ? (
            <View style={[row, { gap: 6 }]}>
              <Btn
                label="横切分两格"
                disabled={!selectedZone}
                onPress={() => handleSplit("h", 2)}
                style={{
                  ...box,
                  flex: 1,
                  borderColor: "#d1d3c7",
                  backgroundColor: C.paper,
                  paddingVertical: 9,
                  ...row,
                  justifyContent: "center",
                  gap: 4,
                }}
              >
                <Rows2 size={14} color={C.ink} />
                <T size={12} w="700">
                  横切
                </T>
              </Btn>
              <Btn
                label="竖切分两格"
                disabled={!selectedZone}
                onPress={() => handleSplit("v", 2)}
                style={{
                  ...box,
                  flex: 1,
                  borderColor: "#d1d3c7",
                  backgroundColor: C.paper,
                  paddingVertical: 9,
                  ...row,
                  justifyContent: "center",
                  gap: 4,
                }}
              >
                <Columns2 size={14} color={C.ink} />
                <T size={12} w="700">
                  竖切
                </T>
              </Btn>
              <Btn
                label="多等份均分"
                disabled={!selectedZone}
                onPress={() =>
                  setActiveSheet((s) => (s === "divide" ? null : "divide"))
                }
                style={{
                  ...box,
                  flex: 1,
                  borderColor: activeSheet === "divide" ? C.ink : "#d1d3c7",
                  backgroundColor:
                    activeSheet === "divide" ? "#fff2bf" : C.paper,
                  paddingVertical: 9,
                  ...row,
                  justifyContent: "center",
                  gap: 4,
                }}
              >
                <Grid2x2 size={14} color={C.ink} />
                <T size={12} w="700">
                  均分
                </T>
              </Btn>
              <Btn
                label={
                  mergeTarget
                    ? `与「${mergeTarget.targetName}」合并`
                    : "合并相邻格"
                }
                disabled={!mergeTarget}
                onPress={handleMerge}
                style={{
                  ...box,
                  flex: 1,
                  borderColor: "#d1d3c7",
                  backgroundColor: C.paper,
                  paddingVertical: 9,
                  ...row,
                  justifyContent: "center",
                  gap: 4,
                }}
              >
                <Combine size={14} color={C.ink} />
                <T size={12} w="700">
                  合并
                </T>
              </Btn>
              <Btn
                label="删除当前格"
                disabled={zones.length <= 1 || !selectedZone}
                onPress={handleDeletePartitionZone}
                style={{
                  ...box,
                  borderColor: "#e5c3bd",
                  backgroundColor: "#fdf3f1",
                  paddingHorizontal: 11,
                  paddingVertical: 9,
                  ...row,
                  justifyContent: "center",
                }}
              >
                <Trash2 size={14} color={C.red} />
              </Btn>
            </View>
          ) : (
            <View style={[row, { gap: 6 }]}>
              {(
                [
                  ["shelf", "搁板", "#f7eed2"],
                  ["hook", "挂钩区", "#e7f0e4"],
                  ["bin", "收纳盒", "#e4edf5"],
                  ["magnet", "磁吸区", "#f6e4dc"],
                ] as [BoardStyle, string, string][]
              ).map(([st, label, bg]) => (
                <Btn
                  key={st}
                  label={"添加" + label}
                  onPress={() => handleAddBoardZone(st)}
                  style={{
                    ...box,
                    flex: 1,
                    borderColor: "#c8cabd",
                    backgroundColor: bg,
                    paddingVertical: 9,
                    ...row,
                    justifyContent: "center",
                    gap: 3,
                  }}
                >
                  <Plus size={13} color={C.ink} />
                  <T size={12} w="700">
                    {label}
                  </T>
                </Btn>
              ))}
            </View>
          )}
        </View>
      </View>

      {/* Template Picker Sheet */}
      {activeSheet === "templates" && (
        <View
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "rgba(30,34,27,0.42)",
            justifyContent: "flex-end",
            zIndex: 30,
          }}
        >
          <Pressable
            accessibilityLabel="关闭模板选择"
            onPress={() => setActiveSheet(null)}
            style={{ flex: 1 }}
          />
          <View
            style={{
              maxHeight: "88%",
              width: "100%",
              maxWidth: 496,
              alignSelf: "center",
              backgroundColor: C.paper,
              borderTopLeftRadius: 23,
              borderTopRightRadius: 23,
              borderTopWidth: 1.5,
              borderColor: C.ink,
              paddingBottom: 18,
            }}
          >
            <View
              style={[
                between,
                { paddingHorizontal: 20, paddingVertical: 14, gap: 10 },
              ]}
            >
              <T size={20} w="800">
                选择布局模板
              </T>
              <Circle
                label="关闭"
                size={31}
                onPress={() => setActiveSheet(null)}
              >
                <X size={16} color={C.ink} />
              </Circle>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: 20,
                paddingBottom: 14,
                gap: 14,
              }}
            >
              <View
                style={{
                  ...box,
                  borderRadius: 12,
                  borderColor: "#d1d3c7",
                  backgroundColor: C.white,
                  padding: 3,
                  ...row,
                  gap: 4,
                }}
              >
                {(
                  [
                    ["partition", "隔间柜体（衣柜/书柜）"],
                    ["board", "开放洞洞板"],
                  ] as const
                ).map(([m, label]) => {
                  const active = tplMode === m;
                  return (
                    <Btn
                      key={m}
                      label={label}
                      onPress={() => {
                        setTplMode(m);
                        const first = UNIT_TEMPLATES.find((t) => t.mode === m);
                        if (first) {
                          setTplSelectedId(first.id);
                          setTplAspectW(first.aspectW);
                          setTplAspectH(first.aspectH);
                        }
                      }}
                      style={{
                        flex: 1,
                        borderRadius: 9,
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

              <View style={{ gap: 10 }}>
                {Array.from(
                  { length: Math.ceil(modeTemplates.length / 3) },
                  (_, rIdx) => {
                    const chunk = modeTemplates.slice(rIdx * 3, rIdx * 3 + 3);
                    const cardW = Math.floor((frameWidth - 40 - 16) / 3);
                    return (
                      <View key={rIdx} style={{ flexDirection: "row", gap: 8 }}>
                        {chunk.map((tpl) => {
                          const selected = tplSelectedId === tpl.id;
                          const previewLayout = TEMPLATE_PREVIEWS[tpl.id];
                          return (
                            <Btn
                              key={tpl.id}
                              label={"模板 " + tpl.name}
                              onPress={() => {
                                setTplSelectedId(tpl.id);
                                setTplAspectW(tpl.aspectW);
                                setTplAspectH(tpl.aspectH);
                              }}
                              style={{
                                ...box,
                                flex: 1,
                                minWidth: 0,
                                borderColor: selected ? C.ink : "#d1d3c7",
                                backgroundColor: selected ? "#fff4cb" : C.white,
                                padding: 8,
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              <View
                                style={{
                                  height: 68,
                                  justifyContent: "center",
                                  alignItems: "center",
                                }}
                              >
                                <UnitDiagram
                                  layout={previewLayout}
                                  aspectW={tpl.aspectW}
                                  aspectH={tpl.aspectH}
                                  width={Math.max(48, cardW - 20)}
                                  maxHeight={64}
                                  variant="mini"
                                />
                              </View>
                              <T size={12} w="700" lines={1}>
                                {tpl.name}
                              </T>
                            </Btn>
                          );
                        })}
                        {chunk.length < 3 &&
                          Array.from({ length: 3 - chunk.length }, (_, k) => (
                            <View key={k} style={{ flex: 1 }} />
                          ))}
                      </View>
                    );
                  },
                )}
              </View>

              {!!activeTemplateObj && (
                <T size={12} color={C.muted}>
                  {activeTemplateObj.hint}
                </T>
              )}

              <View style={{ gap: 8 }}>
                <T size={13} w="700">
                  画布形态（按大致比例，不必量尺）
                </T>
                <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
                  {ASPECT_PRESETS.map((p) => (
                    <Chip
                      key={p.id}
                      title={p.label}
                      active={
                        tplAspectW === p.aspectW && tplAspectH === p.aspectH
                      }
                      onPress={() => {
                        setTplAspectW(p.aspectW);
                        setTplAspectH(p.aspectH);
                      }}
                    />
                  ))}
                </View>
              </View>

              <View style={{ ...box, borderColor: "#d1d3c7", backgroundColor: C.white }}>
                <Btn
                  expanded={tplShowCm}
                  onPress={() => setTplShowCm((v) => !v)}
                  style={[between, { padding: 12 }]}
                >
                  <T size={13} w="700">
                    实际尺寸备注（选填，用于买收纳盒参考）
                  </T>
                  {tplShowCm ? (
                    <ChevronUp size={16} color={C.muted} />
                  ) : (
                    <ChevronDown size={16} color={C.muted} />
                  )}
                </Btn>
                {tplShowCm && (
                  <View
                    style={[
                      row,
                      {
                        gap: 10,
                        paddingHorizontal: 12,
                        paddingBottom: 12,
                      },
                    ]}
                  >
                    <Field
                      flex
                      label="宽 (cm)"
                      numeric
                      placeholder="例如 200"
                      value={tplWidthCm}
                      onChange={setTplWidthCm}
                    />
                    <Field
                      flex
                      label="高 (cm)"
                      numeric
                      placeholder="例如 240"
                      value={tplHeightCm}
                      onChange={setTplHeightCm}
                    />
                  </View>
                )}
              </View>

              <Primary label="套用并进入画布" onPress={applyTemplateChoice} />
            </ScrollView>
          </View>
        </View>
      )}

      {/* Size & Aspect Sheet */}
      {activeSheet === "size" && (
        <View
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "rgba(30,34,27,0.42)",
            justifyContent: "flex-end",
            zIndex: 30,
          }}
        >
          <Pressable
            accessibilityLabel="关闭尺寸设置"
            onPress={() => setActiveSheet(null)}
            style={{ flex: 1 }}
          />
          <View
            style={{
              width: "100%",
              maxWidth: 496,
              alignSelf: "center",
              backgroundColor: C.paper,
              borderTopLeftRadius: 23,
              borderTopRightRadius: 23,
              borderTopWidth: 1.5,
              borderColor: C.ink,
              padding: 20,
              gap: 14,
            }}
          >
            <View style={between}>
              <T size={18} w="800">
                画布比例与尺寸
              </T>
              <Circle
                label="关闭"
                size={31}
                onPress={() => setActiveSheet(null)}
              >
                <X size={16} color={C.ink} />
              </Circle>
            </View>
            <View style={{ gap: 8 }}>
              <T size={13} w="700">
                画面比例
              </T>
              <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
                {ASPECT_PRESETS.map((p) => (
                  <Chip
                    key={p.id}
                    title={p.label}
                    active={
                      sizeAspectW === p.aspectW && sizeAspectH === p.aspectH
                    }
                    onPress={() => {
                      setSizeAspectW(p.aspectW);
                      setSizeAspectH(p.aspectH);
                    }}
                  />
                ))}
              </View>
            </View>
            <View style={[row, { gap: 10 }]}>
              <Field
                flex
                label="实际宽 (cm，选填)"
                numeric
                placeholder="例如 200"
                value={sizeWidthCm}
                onChange={setSizeWidthCm}
              />
              <Field
                flex
                label="实际高 (cm，选填)"
                numeric
                placeholder="例如 240"
                value={sizeHeightCm}
                onChange={setSizeHeightCm}
              />
            </View>
            {(sizeWidthCm || sizeHeightCm) && (
              <Btn
                onPress={() => {
                  setSizeWidthCm("");
                  setSizeHeightCm("");
                }}
                style={{ alignSelf: "flex-start" }}
              >
                <T size={12} color={C.muted}>
                  清空尺寸备注
                </T>
              </Btn>
            )}
            <Primary label="应用比例与尺寸" onPress={applySizeChoice} />
          </View>
        </View>
      )}

      {/* Orphan Item Confirmation */}
      {activeSheet === "confirmOrphans" && (
        <View
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "rgba(30,34,27,0.42)",
            justifyContent: "flex-end",
            zIndex: 30,
          }}
        >
          <Pressable
            accessibilityLabel="返回继续调整"
            onPress={() => setActiveSheet(null)}
            style={{ flex: 1 }}
          />
          <View
            style={{
              width: "100%",
              maxWidth: 496,
              alignSelf: "center",
              backgroundColor: C.paper,
              borderTopLeftRadius: 23,
              borderTopRightRadius: 23,
              borderTopWidth: 1.5,
              borderColor: C.ink,
              padding: 20,
              gap: 14,
            }}
          >
            <T size={18} w="800">
              部分物品将回到未分区
            </T>
            <T size={14} color={C.muted} style={{ lineHeight: 22 }}>
              有 {orphanStats.orphanedCount} 种物品原本所在的区域已被删除或替换。保存后这些物品仍会安全保留在「{unitName}」中，归入「未分区物品」，随时可以重新点格分配。
            </T>
            <Primary
              label="确认保存布局"
              onPress={() => {
                setActiveSheet(null);
                finalizeSave(draftRef.current);
              }}
            />
            <Btn
              onPress={() => setActiveSheet(null)}
              style={{ alignItems: "center", paddingVertical: 8 }}
            >
              <T size={14} color={C.muted} w="600">
                返回继续调整
              </T>
            </Btn>
          </View>
        </View>
      )}

      {/* Remove Layout Confirmation */}
      {activeSheet === "confirmDeleteLayout" && existing && onDeleteLayout && (
        <View
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "rgba(30,34,27,0.42)",
            justifyContent: "flex-end",
            zIndex: 30,
          }}
        >
          <Pressable
            accessibilityLabel="保留布局"
            onPress={() => setActiveSheet(null)}
            style={{ flex: 1 }}
          />
          <View
            style={{
              width: "100%",
              maxWidth: 496,
              alignSelf: "center",
              backgroundColor: C.paper,
              borderTopLeftRadius: 23,
              borderTopRightRadius: 23,
              borderTopWidth: 1.5,
              borderColor: C.ink,
              padding: 20,
              gap: 14,
            }}
          >
            <T size={18} w="800">
              移除「{unitName}」的内部布局？
            </T>
            <T size={14} color={C.muted} style={{ lineHeight: 22 }}>
              移除后「{unitName}」将恢复为普通收纳单元，单元内的所有物品都会保留，仅清除内部分区标注。
            </T>
            <Btn
              label="确认移除布局"
              onPress={() => {
                setActiveSheet(null);
                onDeleteLayout(existing.id);
              }}
              style={{
                ...box,
                borderColor: C.red,
                backgroundColor: "#faefec",
                padding: 13,
                alignItems: "center",
              }}
            >
              <T size={15} w="800" color={C.red}>
                确认移除布局
              </T>
            </Btn>
            <Btn
              onPress={() => setActiveSheet(null)}
              style={{ alignItems: "center", paddingVertical: 8 }}
            >
              <T size={14} color={C.muted} w="600">
                保留当前布局
              </T>
            </Btn>
          </View>
        </View>
      )}
    </KeyboardLift>
  );
}
