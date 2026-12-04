import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Image, PanResponder, Pressable, View } from "react-native";
import Svg, { Circle, G, Line, Path, Rect } from "react-native-svg";
import { assetLocalUri, subscribeAssetReady } from "./assets";
import {
  DEFAULT_BOARD_GRID,
  ResolvedZone,
  SplitHandle,
  UnitLayoutSpec,
  resolveSplitHandles,
  resolveUnitZones,
} from "./unitLayout";
import { C, T } from "./ui";

export type ZoneStat = {
  count: number;
  qty: number;
  hasExpiry: boolean;
  hasLow: boolean;
};

export type UnitDiagramProps = {
  layout: UnitLayoutSpec;
  aspectW: number;
  aspectH: number;
  width: number;
  maxHeight?: number;
  widthCm?: number;
  heightCm?: number;
  variant: "mini" | "browse" | "edit";
  selectedZoneId?: string;
  secondaryZoneId?: string;
  zoneStats?: Record<string, ZoneStat>;
  onSelectZone?: (zoneId: string) => void;
  onDragSplit?: (
    splitId: string,
    handleIndex: number,
    nextLocalFraction: number,
  ) => void;
  onDragSplitEnd?: () => void;
  onMoveBoardZone?: (zoneId: string, x: number, y: number) => void;
  onResizeBoardZone?: (zoneId: string, w: number, h: number) => void;
  onBoardTransformEnd?: () => void;
  onCreatePhotoZone?: (rect: {
    x: number;
    y: number;
    w: number;
    h: number;
  }) => void;
};

const boardFillByStyle: Record<string, string> = {
  shelf: "#f7eed2",
  hook: "#e7f0e4",
  bin: "#e4edf5",
  magnet: "#f6e4dc",
  plain: C.white,
};

export function computeDiagramSize(
  maxWidth: number,
  aspectW: number,
  aspectH: number,
  maxHeight?: number,
): { width: number; height: number } {
  const safeMaxW = Math.max(48, maxWidth);
  const ratio = Math.max(0.35, Math.min(3, aspectW / Math.max(1, aspectH)));
  let width = safeMaxW;
  let height = width / ratio;
  if (maxHeight && maxHeight > 40 && height > maxHeight) {
    height = maxHeight;
    width = height * ratio;
  }
  return {
    width: Math.max(40, Math.round(width)),
    height: Math.max(40, Math.round(height)),
  };
}

function ZoneStyleDecor({
  zone,
  x,
  y,
  w,
  h,
  mini,
}: {
  zone: ResolvedZone;
  x: number;
  y: number;
  w: number;
  h: number;
  mini: boolean;
}) {
  const stroke = C.line;
  const sw = mini ? 1.1 : 1.5;

  if (zone.style === "hang") {
    const rodY = y + Math.min(mini ? 7 : 14, h * 0.22);
    const padX = Math.max(3, Math.min(10, w * 0.14));
    const cx = x + w / 2;
    const hangerW = Math.min(mini ? 10 : 20, Math.max(6, w * 0.34));
    const hangerH = Math.min(mini ? 5 : 9, Math.max(3, h * 0.16));
    return (
      <G opacity={0.85}>
        <Line
          x1={x + padX}
          y1={rodY}
          x2={x + w - padX}
          y2={rodY}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinecap="round"
        />
        {w >= 20 && h >= 22 && (
          <Path
            d={`M ${cx} ${rodY} L ${cx} ${rodY + 3} L ${cx - hangerW / 2} ${rodY + 3 + hangerH} L ${cx + hangerW / 2} ${rodY + 3 + hangerH} Z`}
            fill="none"
            stroke={stroke}
            strokeWidth={mini ? 0.9 : 1.2}
            strokeLinejoin="round"
          />
        )}
      </G>
    );
  }

  if (zone.style === "drawer") {
    const pullW = Math.min(mini ? 10 : 24, Math.max(5, w * 0.3));
    const pullH = mini ? 2.5 : 4.5;
    const cx = x + w / 2;
    const cy = y + h * 0.5;
    const inset = mini ? 2.5 : 5;
    return (
      <G opacity={0.82}>
        {w > 18 && h > 16 && (
          <Rect
            x={x + inset}
            y={y + inset}
            width={Math.max(2, w - inset * 2)}
            height={Math.max(2, h - inset * 2)}
            rx={mini ? 2 : 4}
            fill="none"
            stroke="#9a9c8f"
            strokeWidth={mini ? 0.6 : 0.9}
          />
        )}
        <Rect
          x={cx - pullW / 2}
          y={cy - pullH / 2}
          width={pullW}
          height={pullH}
          rx={pullH / 2}
          fill={stroke}
        />
      </G>
    );
  }

  if (zone.style === "shelf") {
    const lineY = y + h - (mini ? 2 : 3.5);
    return (
      <Line
        x1={x + 1}
        y1={lineY}
        x2={x + w - 1}
        y2={lineY}
        stroke={stroke}
        strokeWidth={mini ? 1.8 : 3.2}
        strokeLinecap="round"
      />
    );
  }

  if (zone.style === "box" || zone.style === "bin") {
    const inset = mini ? 2.5 : 6;
    if (w <= inset * 2 + 4 || h <= inset * 2 + 4) return null;
    return (
      <G opacity={0.7}>
        <Rect
          x={x + inset}
          y={y + inset}
          width={w - inset * 2}
          height={h - inset * 2}
          rx={mini ? 2 : 5}
          fill="none"
          stroke="#7b7d72"
          strokeWidth={mini ? 0.8 : 1.1}
          strokeDasharray={mini ? undefined : "4,3"}
        />
        {zone.style === "bin" && !mini && (
          <Line
            x1={x + inset + 4}
            y1={y + inset + 5}
            x2={x + w - inset - 4}
            y2={y + inset + 5}
            stroke={stroke}
            strokeWidth={1.3}
            strokeLinecap="round"
          />
        )}
      </G>
    );
  }

  if (zone.style === "door") {
    const hx = x + w - (mini ? 4 : 9);
    const cy = y + h / 2;
    const hh = Math.min(mini ? 5 : 14, Math.max(3, h * 0.25));
    return (
      <Line
        x1={hx}
        y1={cy - hh / 2}
        x2={hx}
        y2={cy + hh / 2}
        stroke={stroke}
        strokeWidth={mini ? 1.3 : 2.2}
        strokeLinecap="round"
      />
    );
  }

  if (zone.style === "hook") {
    const count = w >= 75 ? 3 : 2;
    const hookY = y + (mini ? 4 : 8);
    const hooks = [];
    for (let i = 0; i < count; i++) {
      const hx = x + ((i + 1) / (count + 1)) * w;
      const r = mini ? 1.8 : 3.2;
      hooks.push(
        <Path
          key={i}
          d={`M ${hx} ${hookY - (mini ? 2 : 3)} L ${hx} ${hookY + r} A ${r} ${r} 0 1 1 ${hx - r} ${hookY + r}`}
          fill="none"
          stroke={stroke}
          strokeWidth={mini ? 0.9 : 1.4}
          strokeLinecap="round"
        />,
      );
    }
    return <G opacity={0.85}>{hooks}</G>;
  }

  if (zone.style === "magnet") {
    const r = mini ? 1.5 : 3;
    const insetX = mini ? 4 : 9;
    const cy = y + (mini ? 4 : 8);
    return (
      <G opacity={0.8}>
        <Circle cx={x + insetX} cy={cy} r={r} fill={stroke} />
        <Circle cx={x + w - insetX} cy={cy} r={r} fill={stroke} />
      </G>
    );
  }

  return null;
}

function SplitDragHandle({
  handle,
  innerW,
  innerH,
  active,
  onStart,
  onMove,
  onEnd,
}: {
  handle: SplitHandle;
  innerW: number;
  innerH: number;
  active: boolean;
  onStart: () => void;
  onMove: (localFraction: number) => void;
  onEnd: () => void;
}) {
  const latestRef = useRef({
    handle,
    innerW,
    innerH,
    onStart,
    onMove,
    onEnd,
    startOrigin: 0,
  });
  latestRef.current.handle = handle;
  latestRef.current.innerW = innerW;
  latestRef.current.innerH = innerH;
  latestRef.current.onStart = onStart;
  latestRef.current.onMove = onMove;
  latestRef.current.onEnd = onEnd;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const cur = latestRef.current;
        cur.startOrigin = cur.handle.dir === "v" ? cur.handle.x1 : cur.handle.y1;
        cur.onStart();
      },
      onPanResponderMove: (_e, g) => {
        const cur = latestRef.current;
        if (cur.handle.dir === "v") {
          const nextNorm = cur.startOrigin + g.dx / Math.max(1, cur.innerW);
          const localFrac =
            (nextNorm - cur.handle.containerX) /
            Math.max(0.01, cur.handle.containerW);
          cur.onMove(localFrac);
        } else {
          const nextNorm = cur.startOrigin + g.dy / Math.max(1, cur.innerH);
          const localFrac =
            (nextNorm - cur.handle.containerY) /
            Math.max(0.01, cur.handle.containerH);
          cur.onMove(localFrac);
        }
      },
      onPanResponderRelease: () => {
        latestRef.current.onEnd();
      },
      onPanResponderTerminate: () => {
        latestRef.current.onEnd();
      },
    }),
  ).current;

  const mx = ((handle.x1 + handle.x2) / 2) * innerW;
  const my = ((handle.y1 + handle.y2) / 2) * innerH;
  const size = 34;

  return (
    <View
      {...pan.panHandlers}
      accessibilityLabel={handle.dir === "h" ? "拖动调整上下比例" : "拖动调整左右比例"}
      style={{
        position: "absolute",
        left: mx - size / 2,
        top: my - size / 2,
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
        zIndex: 8,
      }}
    >
      <View
        style={{
          width: active ? 22 : 18,
          height: active ? 22 : 18,
          borderRadius: 11,
          backgroundColor: active ? C.yellow : C.white,
          borderWidth: 1.6,
          borderColor: C.ink,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: handle.dir === "h" ? 8 : 2,
            height: handle.dir === "h" ? 2 : 8,
            borderRadius: 1,
            backgroundColor: C.ink,
          }}
        />
      </View>
    </View>
  );
}

function FreeformZoneOverlay({
  zone,
  innerW,
  innerH,
  selected,
  secondary = false,
  editMode,
  isPhoto = false,
  stat,
  onSelect,
  onMove,
  onResize,
  onEnd,
}: {
  zone: ResolvedZone;
  innerW: number;
  innerH: number;
  selected: boolean;
  secondary?: boolean;
  editMode: boolean;
  isPhoto?: boolean;
  stat?: ZoneStat;
  onSelect?: () => void;
  onMove?: (x: number, y: number) => void;
  onResize?: (w: number, h: number) => void;
  onEnd?: () => void;
}) {
  const latestRef = useRef({
    zone,
    innerW,
    innerH,
    editMode,
    onSelect,
    onMove,
    onResize,
    onEnd,
    startX: 0,
    startY: 0,
    startW: 0,
    startH: 0,
  });
  latestRef.current.zone = zone;
  latestRef.current.innerW = innerW;
  latestRef.current.innerH = innerH;
  latestRef.current.editMode = editMode;
  latestRef.current.onSelect = onSelect;
  latestRef.current.onMove = onMove;
  latestRef.current.onResize = onResize;
  latestRef.current.onEnd = onEnd;

  const movePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) =>
        latestRef.current.editMode &&
        (Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const cur = latestRef.current;
        cur.startX = cur.zone.x;
        cur.startY = cur.zone.y;
        cur.onSelect?.();
      },
      onPanResponderMove: (_e, g) => {
        const cur = latestRef.current;
        cur.onMove?.(
          cur.startX + g.dx / Math.max(1, cur.innerW),
          cur.startY + g.dy / Math.max(1, cur.innerH),
        );
      },
      onPanResponderRelease: () => {
        latestRef.current.onEnd?.();
      },
      onPanResponderTerminate: () => {
        latestRef.current.onEnd?.();
      },
    }),
  ).current;

  const resizePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const cur = latestRef.current;
        cur.startW = cur.zone.w;
        cur.startH = cur.zone.h;
      },
      onPanResponderMove: (_e, g) => {
        const cur = latestRef.current;
        cur.onResize?.(
          cur.startW + g.dx / Math.max(1, cur.innerW),
          cur.startH + g.dy / Math.max(1, cur.innerH),
        );
      },
      onPanResponderRelease: () => {
        latestRef.current.onEnd?.();
      },
      onPanResponderTerminate: () => {
        latestRef.current.onEnd?.();
      },
    }),
  ).current;

  const left = zone.x * innerW;
  const top = zone.y * innerH;
  const width = zone.w * innerW;
  const height = zone.h * innerH;
  const compact = width < 58 || height < 38;
  const fontSize = compact ? 10 : 12;

  return (
    <View
      {...(editMode ? movePan.panHandlers : {})}
      style={{
        position: "absolute",
        left,
        top,
        width,
        height,
        zIndex: selected ? 6 : 2,
      }}
    >
      <Pressable
        accessibilityLabel={"区域 " + zone.name}
        onPress={onSelect}
        style={{
          flex: 1,
          paddingHorizontal: compact ? 3 : 6,
          paddingVertical: compact ? 2 : 5,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: !isPhoto && (selected || secondary) ? 2 : 0,
          borderColor: !isPhoto && (selected || secondary) ? C.ink : "transparent",
          borderRadius: 7,
        }}
      >
        <View
          style={
            isPhoto
              ? {
                  backgroundColor: selected
                    ? "rgba(255, 220, 105, 0.94)"
                    : secondary
                      ? "rgba(203, 223, 240, 0.94)"
                      : "rgba(255, 254, 250, 0.9)",
                  borderRadius: 8,
                  paddingHorizontal: compact ? 4 : 6,
                  paddingVertical: compact ? 1.5 : 2.5,
                  borderWidth: 1,
                  borderColor: "rgba(51, 55, 47, 0.25)",
                  maxWidth: "100%",
                  alignItems: "center",
                }
              : { alignItems: "center", maxWidth: "100%" }
          }
        >
          <T
            size={fontSize}
            w={selected || secondary ? "800" : "700"}
            lines={height < 30 ? 1 : 2}
            style={{ textAlign: "center", lineHeight: fontSize + 3 }}
          >
            {zone.name}
          </T>
          {!editMode && !!stat && stat.count > 0 && height >= 42 && (
            <T
              size={10}
              color={isPhoto ? C.ink : C.muted}
              lines={1}
              style={{ marginTop: 1 }}
            >
              {stat.count}种
            </T>
          )}
        </View>
      </Pressable>
      {!editMode && !!stat && (stat.hasExpiry || stat.hasLow) && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 4,
            right: 4,
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: stat.hasExpiry ? "#d86e55" : "#d6a83a",
            borderWidth: 1,
            borderColor: C.white,
          }}
        />
      )}
      {editMode && selected && (
        <View
          {...resizePan.panHandlers}
          accessibilityLabel="拖动调整区域大小"
          style={{
            position: "absolute",
            right: -10,
            bottom: -10,
            width: 26,
            height: 26,
            borderRadius: 13,
            backgroundColor: C.yellow,
            borderWidth: 1.6,
            borderColor: C.ink,
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10,
          }}
        >
          <View
            style={{
              width: 7,
              height: 7,
              borderRightWidth: 1.8,
              borderBottomWidth: 1.8,
              borderColor: C.ink,
            }}
          />
        </View>
      )}
    </View>
  );
}

export const UnitDiagram = memo(function UnitDiagram({
  layout,
  aspectW,
  aspectH,
  width,
  maxHeight,
  widthCm,
  heightCm,
  variant,
  selectedZoneId,
  secondaryZoneId,
  zoneStats,
  onSelectZone,
  onDragSplit,
  onDragSplitEnd,
  onMoveBoardZone,
  onResizeBoardZone,
  onBoardTransformEnd,
  onCreatePhotoZone,
}: UnitDiagramProps) {
  const [draggingSplit, setDraggingSplit] = useState<{
    splitId: string;
    index: number;
  } | null>(null);
  const [assetTick, setAssetTick] = useState(0);
  const [imgErr, setImgErr] = useState(false);
  const [loadedPhoto, setLoadedPhoto] = useState<{
    assetId: string;
    aspectRatio: number;
  } | null>(null);
  const [drawDraft, setDrawDraft] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  const dims = useMemo(
    () => computeDiagramSize(width, aspectW, aspectH, maxHeight),
    [width, aspectW, aspectH, maxHeight],
  );
  const zones = useMemo(() => resolveUnitZones(layout), [layout]);
  const handles = useMemo(() => resolveSplitHandles(layout), [layout]);

  const mini = variant === "mini";
  const borderW = mini ? 1.3 : 1.7;
  const bottomBorderW = mini ? 2 : 3;
  const radius = mini ? 9 : 13;
  const frameInnerW = Math.max(20, dims.width - borderW * 2);
  const frameInnerH = Math.max(20, dims.height - borderW - bottomBorderW);
  const photoLayout = layout.mode === "photo" ? layout : undefined;
  const photoAssetId = photoLayout?.imageAssetId ?? "";
  const photoUri = photoAssetId ? assetLocalUri(photoAssetId) : "";
  const recordedPhotoRatio =
    photoLayout?.imageWidth && photoLayout.imageHeight
      ? photoLayout.imageWidth / photoLayout.imageHeight
      : undefined;
  const photoRatio =
    recordedPhotoRatio ??
    (loadedPhoto?.assetId === photoAssetId
      ? loadedPhoto.aspectRatio
      : Math.max(1, aspectW) / Math.max(1, aspectH));
  const innerW = photoLayout
    ? Math.min(frameInnerW, frameInnerH * photoRatio)
    : frameInnerW;
  const innerH = photoLayout
    ? Math.min(frameInnerH, frameInnerW / photoRatio)
    : frameInnerH;
  const photoBounds = {
    position: "absolute" as const,
    left: (frameInnerW - innerW) / 2,
    top: (frameInnerH - innerH) / 2,
    width: innerW,
    height: innerH,
  };

  useEffect(() => {
    setImgErr(false);
    if (!photoAssetId) return;
    return subscribeAssetReady((readyId) => {
      if (readyId === photoAssetId) {
        setImgErr(false);
        setAssetTick((t) => t + 1);
      }
    });
  }, [photoAssetId]);

  const drawLatestRef = useRef({
    enabled: variant === "edit" && layout.mode === "photo",
    innerW,
    innerH,
    onCreatePhotoZone,
    startX: 0,
    startY: 0,
  });
  drawLatestRef.current.enabled = variant === "edit" && layout.mode === "photo";
  drawLatestRef.current.innerW = innerW;
  drawLatestRef.current.innerH = innerH;
  drawLatestRef.current.onCreatePhotoZone = onCreatePhotoZone;

  const drawPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => drawLatestRef.current.enabled,
      onMoveShouldSetPanResponder: (_e, g) =>
        drawLatestRef.current.enabled &&
        (Math.abs(g.dx) > 10 || Math.abs(g.dy) > 10),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const cur = drawLatestRef.current;
        const lx = e.nativeEvent.locationX ?? 0;
        const ly = e.nativeEvent.locationY ?? 0;
        cur.startX = Math.max(0, Math.min(1, lx / Math.max(1, cur.innerW)));
        cur.startY = Math.max(0, Math.min(1, ly / Math.max(1, cur.innerH)));
      },
      onPanResponderMove: (_e, g) => {
        const cur = drawLatestRef.current;
        if (!cur.enabled) return;
        if (Math.abs(g.dx) <= 10 && Math.abs(g.dy) <= 10) return;
        const endX = Math.max(
          0,
          Math.min(1, cur.startX + g.dx / Math.max(1, cur.innerW)),
        );
        const endY = Math.max(
          0,
          Math.min(1, cur.startY + g.dy / Math.max(1, cur.innerH)),
        );
        setDrawDraft({
          x: Math.min(cur.startX, endX),
          y: Math.min(cur.startY, endY),
          w: Math.abs(endX - cur.startX),
          h: Math.abs(endY - cur.startY),
        });
      },
      onPanResponderRelease: (_e, g) => {
        const cur = drawLatestRef.current;
        setDrawDraft(null);
        if (!cur.enabled) return;
        if (Math.abs(g.dx) <= 10 && Math.abs(g.dy) <= 10) return;
        const endX = Math.max(
          0,
          Math.min(1, cur.startX + g.dx / Math.max(1, cur.innerW)),
        );
        const endY = Math.max(
          0,
          Math.min(1, cur.startY + g.dy / Math.max(1, cur.innerH)),
        );
        const w = Math.abs(endX - cur.startX);
        const h = Math.abs(endY - cur.startY);
        if (w >= 0.06 && h >= 0.06) {
          cur.onCreatePhotoZone?.({
            x: Math.min(cur.startX, endX),
            y: Math.min(cur.startY, endY),
            w,
            h,
          });
        }
      },
      onPanResponderTerminate: () => {
        setDrawDraft(null);
      },
    }),
  ).current;

  const activeHandle = draggingSplit
    ? handles.find(
        (h) =>
          h.splitId === draggingSplit.splitId && h.index === draggingSplit.index,
      )
    : undefined;

  let dragPillText = "";
  if (activeHandle) {
    const p1 = Math.round(activeHandle.beforeRatio * 100);
    const p2 = 100 - p1;
    const totalCm =
      activeHandle.dir === "v"
        ? widthCm
          ? Math.round(widthCm * activeHandle.containerW)
          : undefined
        : heightCm
          ? Math.round(heightCm * activeHandle.containerH)
          : undefined;
    if (totalCm) {
      const c1 = Math.round(totalCm * activeHandle.beforeRatio);
      const c2 = Math.max(1, totalCm - c1);
      dragPillText = `${p1}% (${c1}cm) ｜ ${p2}% (${c2}cm)`;
    } else {
      dragPillText = `${p1}% ｜ ${p2}%`;
    }
  }

  const gridCols =
    layout.mode === "board" ? layout.gridCols || DEFAULT_BOARD_GRID : 0;
  const gridRows =
    layout.mode === "board" ? layout.gridRows || DEFAULT_BOARD_GRID : 0;
  const dotCols = mini ? Math.min(6, gridCols) : gridCols;
  const dotRows = mini ? Math.min(6, gridRows) : gridRows;

  return (
    <View style={{ alignItems: "center" }}>
      <View
        style={{
          width: dims.width,
          height: dims.height,
          borderWidth: borderW,
          borderBottomWidth: bottomBorderW,
          borderColor: C.line,
          borderRadius: radius,
          backgroundColor:
            layout.mode === "board"
              ? "#f5f3ea"
              : layout.mode === "photo"
                ? "#EFECE0"
                : C.white,
          overflow:
            variant === "edit" &&
            (layout.mode === "board" || layout.mode === "photo")
              ? "visible"
              : "hidden",
          position: "relative",
        }}
      >
        {layout.mode === "photo" && (
          <View
            pointerEvents="none"
            style={{
              ...photoBounds,
              borderRadius: Math.max(4, radius - 2),
              overflow: "hidden",
              backgroundColor: "#EFECE0",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {photoUri && !imgErr ? (
              <Image
                key={`${photoAssetId}:${assetTick}`}
                source={{ uri: photoUri }}
                resizeMode="contain"
                onLoad={({ nativeEvent: { source } }) => {
                  if (!recordedPhotoRatio && source.width > 0 && source.height > 0) {
                    setLoadedPhoto({
                      assetId: photoAssetId,
                      aspectRatio: source.width / source.height,
                    });
                  }
                }}
                onError={() => setImgErr(true)}
                style={{ width: innerW, height: innerH }}
              />
            ) : !mini ? (
              <T size={11} color={C.muted}>
                底图待同步
              </T>
            ) : null}
          </View>
        )}
        <Svg
          pointerEvents="none"
          width={innerW}
          height={innerH}
          viewBox={`0 0 ${innerW} ${innerH}`}
          style={[
            photoLayout && photoBounds,
            { borderRadius: Math.max(4, radius - 2) },
          ]}
        >
          {layout.mode === "board" &&
            Array.from({ length: dotRows }, (_, r) =>
              Array.from({ length: dotCols }, (_, c) => (
                <Circle
                  key={`${r}-${c}`}
                  cx={((c + 0.5) / dotCols) * innerW}
                  cy={((r + 0.5) / dotRows) * innerH}
                  r={mini ? 1 : 1.5}
                  fill="#c7c8bc"
                />
              )),
            )}

          {zones.map((z) => {
            const x = z.x * innerW;
            const y = z.y * innerH;
            const w = z.w * innerW;
            const h = z.h * innerH;
            const isSelected = z.id === selectedZoneId;
            const isSecondary =
              !isSelected &&
              Boolean(secondaryZoneId) &&
              z.id === secondaryZoneId;
            const stat = zoneStats?.[z.id];
            const occupied = stat ? stat.count > 0 : true;
            const fill = isSelected
              ? C.yellow
              : isSecondary
                ? C.blue
                : layout.mode === "board"
                  ? boardFillByStyle[z.style] || C.white
                  : variant === "browse" && !occupied
                    ? "#f4f3eb"
                    : C.white;

            if (layout.mode === "photo") {
              const pad = mini ? 1 : 1.5;
              const rx = mini ? 3 : 7;
              const rectX = x + pad;
              const rectY = y + pad;
              const rectW = Math.max(4, w - pad * 2);
              const rectH = Math.max(4, h - pad * 2);
              const photoFill = isSelected
                ? "rgba(255, 220, 105, 0.36)"
                : isSecondary
                  ? "rgba(203, 223, 240, 0.42)"
                  : mini
                    ? "rgba(255, 254, 250, 0.22)"
                    : "rgba(255, 254, 250, 0.14)";
              return (
                <G key={z.id}>
                  <Rect
                    x={rectX}
                    y={rectY}
                    width={rectW}
                    height={rectH}
                    rx={rx}
                    fill="none"
                    stroke="rgba(255, 254, 250, 0.88)"
                    strokeWidth={mini ? 2 : 3.2}
                  />
                  <Rect
                    x={rectX}
                    y={rectY}
                    width={rectW}
                    height={rectH}
                    rx={rx}
                    fill={photoFill}
                    stroke={
                      isSelected || isSecondary
                        ? C.ink
                        : "rgba(51, 55, 47, 0.9)"
                    }
                    strokeWidth={
                      isSelected || isSecondary
                        ? mini
                          ? 1.5
                          : 2.1
                        : mini
                          ? 1
                          : 1.5
                    }
                  />
                  {mini && stat && (stat.hasExpiry || stat.hasLow) && (
                    <Circle
                      cx={x + w - 4}
                      cy={y + 4}
                      r={2.5}
                      fill={stat.hasExpiry ? "#d86e55" : "#d6a83a"}
                    />
                  )}
                </G>
              );
            }

            if (layout.mode === "board") {
              const pad = mini ? 1 : 1.5;
              const rx = mini ? 3 : 7;
              return (
                <G key={z.id}>
                  <Rect
                    x={x + pad}
                    y={y + pad}
                    width={Math.max(4, w - pad * 2)}
                    height={Math.max(4, h - pad * 2)}
                    rx={rx}
                    fill={fill}
                    stroke={C.line}
                    strokeWidth={
                      isSelected || isSecondary
                        ? mini
                          ? 1.5
                          : 2
                        : mini
                          ? 1
                          : 1.4
                    }
                  />
                  <ZoneStyleDecor
                    zone={z}
                    x={x + pad}
                    y={y + pad}
                    w={Math.max(4, w - pad * 2)}
                    h={Math.max(4, h - pad * 2)}
                    mini={mini}
                  />
                  {mini && stat && (stat.hasExpiry || stat.hasLow) && (
                    <Circle
                      cx={x + w - 4}
                      cy={y + 4}
                      r={2.5}
                      fill={stat.hasExpiry ? "#d86e55" : "#d6a83a"}
                    />
                  )}
                </G>
              );
            }

            return (
              <G key={z.id}>
                <Rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill={fill}
                  stroke={C.line}
                  strokeWidth={mini ? 1 : 1.3}
                />
                <ZoneStyleDecor zone={z} x={x} y={y} w={w} h={h} mini={mini} />
                {mini && stat && (stat.hasExpiry || stat.hasLow) && (
                  <Circle
                    cx={x + w - 4.5}
                    cy={y + 4.5}
                    r={2.6}
                    fill={stat.hasExpiry ? "#d86e55" : "#d6a83a"}
                  />
                )}
              </G>
            );
          })}

          {layout.mode === "partition" &&
            !mini &&
            zones
              .filter(
                (z) =>
                  z.id === selectedZoneId ||
                  (Boolean(secondaryZoneId) && z.id === secondaryZoneId),
              )
              .map((z) => (
                <Rect
                  key={"sel-" + z.id}
                  x={z.x * innerW + 1.5}
                  y={z.y * innerH + 1.5}
                  width={Math.max(2, z.w * innerW - 3)}
                  height={Math.max(2, z.h * innerH - 3)}
                  fill="none"
                  stroke={C.ink}
                  strokeWidth={2.2}
                />
              ))}
          {drawDraft && (
            <Rect
              x={drawDraft.x * innerW}
              y={drawDraft.y * innerH}
              width={Math.max(4, drawDraft.w * innerW)}
              height={Math.max(4, drawDraft.h * innerH)}
              rx={7}
              fill="rgba(255, 220, 105, 0.28)"
              stroke={C.ink}
              strokeWidth={2}
              strokeDasharray="6 4"
            />
          )}
        </Svg>

        {!mini && layout.mode === "partition" && (
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              left: borderW,
              top: borderW,
              width: innerW,
              height: innerH,
            }}
          >
            {zones.map((z) => {
              const x = z.x * innerW;
              const y = z.y * innerH;
              const w = z.w * innerW;
              const h = z.h * innerH;
              const selected = z.id === selectedZoneId;
              const secondary =
                !selected &&
                Boolean(secondaryZoneId) &&
                z.id === secondaryZoneId;
              const highlighted = selected || secondary;
              const stat = zoneStats?.[z.id];
              const compact = w < 64 || h < 42;
              const fontSize = compact ? 10 : 12;
              return (
                <Pressable
                  key={z.id}
                  accessibilityLabel={"区域 " + z.name}
                  onPress={() => onSelectZone?.(z.id)}
                  style={{
                    position: "absolute",
                    left: x,
                    top: y,
                    width: w,
                    height: h,
                    paddingHorizontal: compact ? 3 : 6,
                    paddingVertical: compact ? 2 : 5,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {w >= 26 && h >= 20 && (
                    <T
                      size={fontSize}
                      w={highlighted ? "800" : "700"}
                      color={
                        variant === "browse" &&
                        stat &&
                        stat.count === 0 &&
                        !highlighted
                          ? C.muted
                          : C.ink
                      }
                      lines={h < 34 ? 1 : 2}
                      style={{ textAlign: "center", lineHeight: fontSize + 3 }}
                    >
                      {z.name}
                    </T>
                  )}
                  {variant === "browse" &&
                    !!stat &&
                    stat.count > 0 &&
                    h >= 44 &&
                    w >= 42 && (
                      <T size={10} color={C.muted} lines={1} style={{ marginTop: 2 }}>
                        {stat.count}种 · {stat.qty}件
                      </T>
                    )}
                  {variant === "browse" &&
                    !!stat &&
                    (stat.hasExpiry || stat.hasLow) && (
                      <View
                        pointerEvents="none"
                        style={{
                          position: "absolute",
                          top: 4,
                          right: 4,
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: stat.hasExpiry ? "#d86e55" : "#d6a83a",
                          borderWidth: 1,
                          borderColor: C.white,
                        }}
                      />
                    )}
                </Pressable>
              );
            })}

            {variant === "edit" &&
              handles.map((h) => (
                <SplitDragHandle
                  key={`${h.splitId}-${h.index}`}
                  handle={h}
                  innerW={innerW}
                  innerH={innerH}
                  active={
                    draggingSplit?.splitId === h.splitId &&
                    draggingSplit?.index === h.index
                  }
                  onStart={() =>
                    setDraggingSplit({ splitId: h.splitId, index: h.index })
                  }
                  onMove={(frac) => onDragSplit?.(h.splitId, h.index, frac)}
                  onEnd={() => {
                    setDraggingSplit(null);
                    onDragSplitEnd?.();
                  }}
                />
              ))}
          </View>
        )}

        {!mini && (layout.mode === "board" || layout.mode === "photo") && (
          <View
            pointerEvents="box-none"
            style={
              photoLayout
                ? photoBounds
                : {
                    position: "absolute",
                    left: borderW,
                    top: borderW,
                    width: innerW,
                    height: innerH,
                  }
            }
          >
            {variant === "edit" && layout.mode === "photo" && (
              <View
                {...drawPan.panHandlers}
                accessibilityLabel="在照片上拖动框选新区域"
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: innerW,
                  height: innerH,
                  zIndex: 0,
                }}
              />
            )}
            {zones.map((z) => (
              <FreeformZoneOverlay
                key={z.id}
                zone={z}
                innerW={innerW}
                innerH={innerH}
                selected={z.id === selectedZoneId}
                secondary={
                  z.id !== selectedZoneId &&
                  Boolean(secondaryZoneId) &&
                  z.id === secondaryZoneId
                }
                editMode={variant === "edit"}
                isPhoto={layout.mode === "photo"}
                stat={zoneStats?.[z.id]}
                onSelect={() => onSelectZone?.(z.id)}
                onMove={(nx, ny) => onMoveBoardZone?.(z.id, nx, ny)}
                onResize={(nw, nh) => onResizeBoardZone?.(z.id, nw, nh)}
                onEnd={onBoardTransformEnd}
              />
            ))}
          </View>
        )}
      </View>

      {!!dragPillText && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 8,
            alignSelf: "center",
            backgroundColor: C.ink,
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 5,
            zIndex: 20,
          }}
        >
          <T size={11} w="700" color={C.white}>
            {dragPillText}
          </T>
        </View>
      )}
    </View>
  );
});
