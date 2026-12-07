export type PartitionStyle =
  | "plain"
  | "hang"
  | "drawer"
  | "shelf"
  | "box"
  | "door";

export type BoardStyle = "shelf" | "hook" | "bin" | "magnet" | "plain";

export type ZoneStyle = PartitionStyle | BoardStyle;

export type PartitionZoneNode = {
  type: "zone";
  id: string;
  name: string;
  style: PartitionStyle;
};

export type PartitionSplitNode = {
  type: "split";
  id: string;
  dir: "h" | "v";
  ratios: number[];
  children: PartitionNode[];
};

export type PartitionNode = PartitionZoneNode | PartitionSplitNode;

export type PartitionLayout = {
  mode: "partition";
  root: PartitionNode;
};

export type BoardZone = {
  id: string;
  name: string;
  style: BoardStyle;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type BoardLayout = {
  mode: "board";
  gridCols: number;
  gridRows: number;
  zones: BoardZone[];
};

export type PhotoZone = {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type PhotoLayout = {
  mode: "photo";
  imageAssetId: string;
  imageWidth?: number;
  imageHeight?: number;
  zones: PhotoZone[];
};

export type UnitLayoutSpec = PartitionLayout | BoardLayout | PhotoLayout;

export type UnitLayoutRecord = {
  id: string;
  room: string;
  name: string;
  aspectW: number;
  aspectH: number;
  widthCm?: number;
  heightCm?: number;
  templateId?: string;
  layout: UnitLayoutSpec;
  updated: number;
  deleted?: boolean;
  serverSeq?: number;
  dirty?: boolean;
};

export type ResolvedZone = {
  id: string;
  name: string;
  style: ZoneStyle;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type SplitHandle = {
  splitId: string;
  index: number;
  dir: "h" | "v";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  containerX: number;
  containerY: number;
  containerW: number;
  containerH: number;
  beforeRatio: number;
  afterRatio: number;
};

export type AspectPreset = {
  id: "tall" | "square" | "wide" | "slim";
  label: string;
  aspectW: number;
  aspectH: number;
};

export type UnitTemplate = {
  id: string;
  name: string;
  mode: "partition" | "board";
  aspectW: number;
  aspectH: number;
  hint: string;
  build: () => UnitLayoutSpec;
};

export const MAX_ZONE_NAME_LENGTH = 24;
export const MIN_PARTITION_RATIO = 0.12;
const MIN_SPLIT_ZONE_SPAN = 0.04;
export const MAX_PARTITION_ZONES = 36;
export const MAX_PARTITION_DEPTH = 10;
export const MAX_BOARD_ZONES = 32;
export const DEFAULT_BOARD_GRID = 12;
export const MAX_PHOTO_ZONES = 32;
export const MIN_PHOTO_ZONE_SIZE = 0.08;
const PHOTO_ASSET_ID_RE = /^[a-f0-9]{64}$/;

export function isValidLayoutAssetId(id: unknown): id is string {
  return typeof id === "string" && PHOTO_ASSET_ID_RE.test(id);
}

export function getLayoutAssetId(
  layout: UnitLayoutSpec | null | undefined,
): string {
  if (!layout || layout.mode !== "photo") return "";
  return isValidLayoutAssetId(layout.imageAssetId) ? layout.imageAssetId : "";
}

export function aspectFromImageDimensions(
  width: number,
  height: number,
): { aspectW: number; aspectH: number } {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return { aspectW: 3, aspectH: 4 };
  }
  const target = width / height;
  let bestW = 1;
  let bestH = 1;
  let bestErr = Number.POSITIVE_INFINITY;
  for (let h = 1; h <= 20; h++) {
    const w = Math.max(1, Math.min(20, Math.round(target * h)));
    const err = Math.abs(w / h - target) / target;
    if (err < bestErr - 1e-6) {
      bestErr = err;
      bestW = w;
      bestH = h;
    }
  }
  return { aspectW: bestW, aspectH: bestH };
}

export const ASPECT_PRESETS: AspectPreset[] = [
  { id: "tall", label: "竖高 3:4", aspectW: 3, aspectH: 4 },
  { id: "square", label: "方正 1:1", aspectW: 1, aspectH: 1 },
  { id: "wide", label: "横宽 4:3", aspectW: 4, aspectH: 3 },
  { id: "slim", label: "窄长 2:3", aspectW: 2, aspectH: 3 },
];

export const PARTITION_STYLE_LABELS: Record<PartitionStyle, string> = {
  plain: "普通格",
  hang: "挂衣区",
  drawer: "抽屉",
  shelf: "层板",
  box: "收纳箱",
  door: "柜门",
};

export const BOARD_STYLE_LABELS: Record<BoardStyle, string> = {
  shelf: "搁板",
  hook: "挂钩区",
  bin: "收纳盒",
  magnet: "磁吸区",
  plain: "自由区",
};

const PARTITION_STYLES = new Set<PartitionStyle>([
  "plain",
  "hang",
  "drawer",
  "shelf",
  "box",
  "door",
]);

const BOARD_STYLES = new Set<BoardStyle>([
  "shelf",
  "hook",
  "bin",
  "magnet",
  "plain",
]);

function randomSuffix(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function makeLayoutId(): string {
  return "ul_" + randomSuffix();
}

export function makeZoneId(): string {
  return "z_" + randomSuffix();
}

export function unitKey(room: string, name: string): string {
  return `${room.trim()}\u0000${name.trim()}`;
}

export function normalizeZoneName(raw: unknown, fallback = "未命名区域"): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;
  return Array.from(cleaned).slice(0, MAX_ZONE_NAME_LENGTH).join("").trim() || fallback;
}

export function normalizeCm(raw: unknown): number | undefined {
  if (typeof raw !== "number" || !Number.isSafeInteger(raw)) return undefined;
  if (raw < 1 || raw > 2000) return undefined;
  return raw;
}

export function parseCmInput(raw: string): number | undefined {
  const cleaned = raw.trim();
  if (!/^\d{1,4}$/.test(cleaned)) return undefined;
  return normalizeCm(Number(cleaned));
}

export function formatAspectLabel(aspectW: number, aspectH: number): string {
  const matched = ASPECT_PRESETS.find(
    (p) => p.aspectW === aspectW && p.aspectH === aspectH,
  );
  return matched ? matched.label : `比例 ${aspectW}:${aspectH}`;
}

export function formatCmSummary(widthCm?: number, heightCm?: number): string {
  if (widthCm && heightCm) return `${widthCm}×${heightCm}cm`;
  if (widthCm) return `宽 ${widthCm}cm`;
  if (heightCm) return `高 ${heightCm}cm`;
  return "";
}

function isPlainObject(x: unknown): x is Record<string, unknown> {
  return Boolean(x) && typeof x === "object" && !Array.isArray(x);
}

function normalizeRatios(rawRatios: unknown, count: number): number[] {
  const weights: number[] = [];
  for (let i = 0; i < count; i++) {
    const val = Array.isArray(rawRatios) ? rawRatios[i] : undefined;
    weights.push(
      typeof val === "number" && Number.isFinite(val) && val > 0
        ? val
        : 1 / count,
    );
  }
  const largest = Math.max(...weights);
  const scaled = weights.map((w) => w / largest);
  const sum = scaled.reduce((a, b) => a + b, 0);
  return scaled.map((w) => w / sum);
}

function sanitizePartitionNode(
  raw: unknown,
  depth: number,
  state: {
    zoneCount: number;
    usedZoneIds: Set<string>;
    usedSplitIds: Set<string>;
  },
): PartitionNode | null {
  if (!isPlainObject(raw)) return null;
  if (raw.type === "zone") {
    if (state.zoneCount >= MAX_PARTITION_ZONES) return null;
    state.zoneCount++;
    const rawId = typeof raw.id === "string" ? raw.id.trim().slice(0, 64) : "";
    let id = rawId && !state.usedZoneIds.has(rawId) ? rawId : makeZoneId();
    while (state.usedZoneIds.has(id)) id = makeZoneId();
    state.usedZoneIds.add(id);

    const style: PartitionStyle =
      typeof raw.style === "string" &&
      PARTITION_STYLES.has(raw.style as PartitionStyle)
        ? (raw.style as PartitionStyle)
        : "plain";
    return {
      type: "zone",
      id,
      name: normalizeZoneName(raw.name, `区域 ${state.zoneCount}`),
      style,
    };
  }

  if (raw.type === "split") {
    if (depth >= MAX_PARTITION_DEPTH) return null;
    const dir = raw.dir === "h" || raw.dir === "v" ? raw.dir : null;
    if (!dir || !Array.isArray(raw.children) || raw.children.length === 0) {
      return null;
    }
    const children: PartitionNode[] = [];
    const childWeights: number[] = [];
    for (let i = 0; i < raw.children.length; i++) {
      const child = sanitizePartitionNode(raw.children[i], depth + 1, state);
      if (!child) continue;
      children.push(child);
      const rawWeight = Array.isArray(raw.ratios) ? raw.ratios[i] : undefined;
      childWeights.push(
        typeof rawWeight === "number" &&
          Number.isFinite(rawWeight) &&
          rawWeight > 0
          ? rawWeight
          : 1,
      );
    }
    if (children.length === 0) return null;
    if (children.length === 1) return children[0];

    const rawSplitId =
      typeof raw.id === "string" ? raw.id.trim().slice(0, 64) : "";
    let splitId =
      rawSplitId && !state.usedSplitIds.has(rawSplitId)
        ? rawSplitId
        : "sp_" + randomSuffix();
    while (state.usedSplitIds.has(splitId)) splitId = "sp_" + randomSuffix();
    state.usedSplitIds.add(splitId);

    return {
      type: "split",
      id: splitId,
      dir,
      ratios: normalizeRatios(childWeights, children.length),
      children,
    };
  }

  return null;
}

function clampNumber(
  n: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof n !== "number" || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function allocateUniqueZoneId(rawId: unknown, usedIds: Set<string>): string {
  const clean = typeof rawId === "string" ? rawId.trim().slice(0, 64) : "";
  let id = clean && !usedIds.has(clean) ? clean : makeZoneId();
  while (usedIds.has(id)) id = makeZoneId();
  usedIds.add(id);
  return id;
}

export function sanitizeUnitLayoutSpec(raw: unknown): UnitLayoutSpec | null {
  if (!isPlainObject(raw)) return null;
  if (raw.mode === "partition") {
    const state = {
      zoneCount: 0,
      usedZoneIds: new Set<string>(),
      usedSplitIds: new Set<string>(),
    };
    const root = sanitizePartitionNode(raw.root, 0, state);
    if (!root) return null;
    return { mode: "partition", root };
  }

  if (raw.mode === "board") {
    if (!Array.isArray(raw.zones)) return null;
    const gridCols =
      typeof raw.gridCols === "number" &&
      Number.isSafeInteger(raw.gridCols) &&
      raw.gridCols >= 4 &&
      raw.gridCols <= 24
        ? raw.gridCols
        : DEFAULT_BOARD_GRID;
    const gridRows =
      typeof raw.gridRows === "number" &&
      Number.isSafeInteger(raw.gridRows) &&
      raw.gridRows >= 4 &&
      raw.gridRows <= 24
        ? raw.gridRows
        : DEFAULT_BOARD_GRID;

    const minW = 1 / gridCols;
    const minH = 1 / gridRows;
    const usedIds = new Set<string>();
    const zones: BoardZone[] = [];

    for (let i = 0; i < raw.zones.length && zones.length < MAX_BOARD_ZONES; i++) {
      const z = raw.zones[i];
      if (!isPlainObject(z)) continue;
      const id = allocateUniqueZoneId(z.id, usedIds);

      const style: BoardStyle =
        typeof z.style === "string" && BOARD_STYLES.has(z.style as BoardStyle)
          ? (z.style as BoardStyle)
          : "plain";

      const x = clampNumber(z.x, 0, 1 - minW, 0);
      const y = clampNumber(z.y, 0, 1 - minH, 0);
      const w = clampNumber(z.w, minW, 1 - x, Math.min(4 / gridCols, 1 - x));
      const h = clampNumber(z.h, minH, 1 - y, Math.min(3 / gridRows, 1 - y));

      zones.push({
        id,
        name: normalizeZoneName(z.name, `${BOARD_STYLE_LABELS[style]} ${zones.length + 1}`),
        style,
        x,
        y,
        w,
        h,
      });
    }

    return { mode: "board", gridCols, gridRows, zones };
  }

  if (raw.mode === "photo") {
    if (!isValidLayoutAssetId(raw.imageAssetId) || !Array.isArray(raw.zones)) {
      return null;
    }
    const usedIds = new Set<string>();
    const zones: PhotoZone[] = [];

    for (let i = 0; i < raw.zones.length && zones.length < MAX_PHOTO_ZONES; i++) {
      const z = raw.zones[i];
      if (!isPlainObject(z)) continue;
      const id = allocateUniqueZoneId(z.id, usedIds);
      const x = clampNumber(z.x, 0, 1 - MIN_PHOTO_ZONE_SIZE, 0);
      const y = clampNumber(z.y, 0, 1 - MIN_PHOTO_ZONE_SIZE, 0);
      const w = clampNumber(
        z.w,
        MIN_PHOTO_ZONE_SIZE,
        1 - x,
        Math.min(0.28, 1 - x),
      );
      const h = clampNumber(
        z.h,
        MIN_PHOTO_ZONE_SIZE,
        1 - y,
        Math.min(0.22, 1 - y),
      );
      zones.push({
        id,
        name: normalizeZoneName(z.name, `区域 ${zones.length + 1}`),
        x,
        y,
        w,
        h,
      });
    }

    const imageWidth =
      typeof raw.imageWidth === "number" &&
      Number.isFinite(raw.imageWidth) &&
      raw.imageWidth > 0 &&
      raw.imageWidth <= 10000
        ? Math.round(raw.imageWidth)
        : undefined;
    const imageHeight =
      typeof raw.imageHeight === "number" &&
      Number.isFinite(raw.imageHeight) &&
      raw.imageHeight > 0 &&
      raw.imageHeight <= 10000
        ? Math.round(raw.imageHeight)
        : undefined;

    return {
      mode: "photo",
      imageAssetId: raw.imageAssetId,
      ...(imageWidth !== undefined ? { imageWidth } : {}),
      ...(imageHeight !== undefined ? { imageHeight } : {}),
      zones,
    };
  }

  return null;
}

export function sanitizeUnitLayoutRecord(raw: unknown): UnitLayoutRecord | null {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const room = typeof raw.room === "string" ? raw.room.trim() : "";
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!id || id.length > 128 || !room || room.length > 100 || !name || name.length > 200) {
    return null;
  }
  const layout = sanitizeUnitLayoutSpec(raw.layout);
  if (!layout) return null;

  const aspectW =
    typeof raw.aspectW === "number" &&
    Number.isFinite(raw.aspectW) &&
    raw.aspectW >= 1 &&
    raw.aspectW <= 20
      ? Math.round(raw.aspectW)
      : 3;
  const aspectH =
    typeof raw.aspectH === "number" &&
    Number.isFinite(raw.aspectH) &&
    raw.aspectH >= 1 &&
    raw.aspectH <= 20
      ? Math.round(raw.aspectH)
      : 4;
  const widthCm = normalizeCm(raw.widthCm);
  const heightCm = normalizeCm(raw.heightCm);
  const templateId =
    typeof raw.templateId === "string" ? raw.templateId.trim().slice(0, 64) : "";
  const updated =
    typeof raw.updated === "number" && Number.isFinite(raw.updated) && raw.updated >= 0
      ? raw.updated
      : 0;

  return {
    id,
    room,
    name,
    aspectW,
    aspectH,
    ...(widthCm !== undefined ? { widthCm } : {}),
    ...(heightCm !== undefined ? { heightCm } : {}),
    ...(templateId ? { templateId } : {}),
    layout,
    updated,
    ...(typeof raw.deleted === "boolean" ? { deleted: raw.deleted } : {}),
    ...(typeof raw.serverSeq === "number" &&
    Number.isSafeInteger(raw.serverSeq) &&
    raw.serverSeq >= 0
      ? { serverSeq: raw.serverSeq }
      : {}),
    ...(typeof raw.dirty === "boolean" ? { dirty: raw.dirty } : {}),
  };
}

export function resolveUnitZones(layout: UnitLayoutSpec): ResolvedZone[] {
  if (layout.mode === "board") {
    return layout.zones.map((z) => ({
      id: z.id,
      name: z.name,
      style: z.style,
      x: z.x,
      y: z.y,
      w: z.w,
      h: z.h,
    }));
  }
  if (layout.mode === "photo") {
    return layout.zones.map((z) => ({
      id: z.id,
      name: z.name,
      style: "plain",
      x: z.x,
      y: z.y,
      w: z.w,
      h: z.h,
    }));
  }

  const out: ResolvedZone[] = [];
  function walk(node: PartitionNode, x: number, y: number, w: number, h: number) {
    if (node.type === "zone") {
      out.push({ id: node.id, name: node.name, style: node.style, x, y, w, h });
      return;
    }
    const ratios = normalizeRatios(node.ratios, node.children.length);
    let cursor = 0;
    for (let i = 0; i < node.children.length; i++) {
      const r = ratios[i];
      if (node.dir === "h") {
        walk(node.children[i], x, y + h * cursor, w, h * r);
      } else {
        walk(node.children[i], x + w * cursor, y, w * r, h);
      }
      cursor += r;
    }
  }
  walk(layout.root, 0, 0, 1, 1);
  return out;
}

export function resolveSplitHandles(layout: UnitLayoutSpec): SplitHandle[] {
  if (layout.mode !== "partition") return [];
  const handles: SplitHandle[] = [];

  function walk(node: PartitionNode, x: number, y: number, w: number, h: number) {
    if (node.type === "zone") return;
    const ratios = normalizeRatios(node.ratios, node.children.length);
    let cursor = 0;
    for (let i = 0; i < node.children.length; i++) {
      const r = ratios[i];
      if (node.dir === "h") {
        walk(node.children[i], x, y + h * cursor, w, h * r);
      } else {
        walk(node.children[i], x + w * cursor, y, w * r, h);
      }
      cursor += r;
      if (i < node.children.length - 1) {
        if (node.dir === "h") {
          const lineY = y + h * cursor;
          handles.push({
            splitId: node.id,
            index: i,
            dir: "h",
            x1: x,
            y1: lineY,
            x2: x + w,
            y2: lineY,
            containerX: x,
            containerY: y,
            containerW: w,
            containerH: h,
            beforeRatio: r,
            afterRatio: ratios[i + 1],
          });
        } else {
          const lineX = x + w * cursor;
          handles.push({
            splitId: node.id,
            index: i,
            dir: "v",
            x1: lineX,
            y1: y,
            x2: lineX,
            y2: y + h,
            containerX: x,
            containerY: y,
            containerW: w,
            containerH: h,
            beforeRatio: r,
            afterRatio: ratios[i + 1],
          });
        }
      }
    }
  }

  walk(layout.root, 0, 0, 1, 1);
  return handles;
}

export function collectZoneMap(layout: UnitLayoutSpec): Map<string, string> {
  const map = new Map<string, string>();
  for (const z of resolveUnitZones(layout)) {
    map.set(z.id, z.name);
  }
  return map;
}

export function countPartitionZones(node: PartitionNode): number {
  if (node.type === "zone") return 1;
  return node.children.reduce((sum, ch) => sum + countPartitionZones(ch), 0);
}

function makeSplitPartNames(
  baseName: string,
  dir: "h" | "v",
  parts: 2 | 3 | 4,
): string[] {
  const clean = normalizeZoneName(baseName, "区域");
  const isGeneric = /^(主区域|区域(\s*\d+)?)$/.test(clean);
  if (isGeneric) {
    if (parts === 2) {
      return dir === "h" ? ["上格", "下格"] : ["左格", "右格"];
    }
    return Array.from({ length: parts }, (_, i) => `区域 ${i + 1}`);
  }

  const labels2 = dir === "h" ? ["上", "下"] : ["左", "右"];
  return Array.from({ length: parts }, (_, i) => {
    const suffix = parts === 2 ? `·${labels2[i]}` : `·${i + 1}`;
    const maxBase = Math.max(1, MAX_ZONE_NAME_LENGTH - suffix.length);
    const trimmedBase = Array.from(clean).slice(0, maxBase).join("");
    return trimmedBase + suffix;
  });
}

function flattenPartitionNode(node: PartitionNode): PartitionNode {
  if (node.type === "zone") return node;
  const children = node.children.map(flattenPartitionNode);
  const ratios = normalizeRatios(node.ratios, children.length);
  if (children.length === 1) return children[0];
  return { ...node, ratios, children };
}

export function splitPartitionZone(
  layout: PartitionLayout,
  zoneId: string,
  dir: "h" | "v",
  parts: 2 | 3 | 4 = 2,
): PartitionLayout {
  const currentTotal = countPartitionZones(layout.root);
  if (currentTotal + parts - 1 > MAX_PARTITION_ZONES) {
    return layout;
  }
  const target = resolveUnitZones(layout).find((zone) => zone.id === zoneId);
  if (
    !target ||
    (dir === "h" ? target.h : target.w) / parts < MIN_SPLIT_ZONE_SPAN
  ) {
    return layout;
  }

  let changed = false;

  function visit(node: PartitionNode, depth: number): PartitionNode {
    if (node.type === "zone") {
      if (node.id !== zoneId) return node;
      if (depth + 1 > MAX_PARTITION_DEPTH) return node;
      changed = true;
      const names = makeSplitPartNames(node.name, dir, parts);
      const children: PartitionZoneNode[] = names.map((partName, idx) => ({
        type: "zone",
        id: idx === 0 ? node.id : makeZoneId(),
        name: partName,
        style: idx === 0 ? node.style : "plain",
      }));
      return {
        type: "split",
        id: "sp_" + randomSuffix(),
        dir,
        ratios: Array.from({ length: parts }, () => 1 / parts),
        children,
      };
    }

    // If an immediate child is the target leaf and this split already shares `dir`,
    // splice the divided parts directly as siblings to keep the tree shallow.
    if (node.dir === dir) {
      const targetIdx = node.children.findIndex(
        (ch) => ch.type === "zone" && ch.id === zoneId,
      );
      if (targetIdx !== -1) {
        const target = node.children[targetIdx] as PartitionZoneNode;
        const ratios = normalizeRatios(node.ratios, node.children.length);
        const targetRatio = ratios[targetIdx];
        const partRatio = targetRatio / parts;
        const names = makeSplitPartNames(target.name, dir, parts);
        const newChildren: PartitionZoneNode[] = names.map((partName, idx) => ({
          type: "zone",
          id: idx === 0 ? target.id : makeZoneId(),
          name: partName,
          style: idx === 0 ? target.style : "plain",
        }));
        changed = true;
        return {
          ...node,
          ratios: [
            ...ratios.slice(0, targetIdx),
            ...Array.from({ length: parts }, () => partRatio),
            ...ratios.slice(targetIdx + 1),
          ],
          children: [
            ...node.children.slice(0, targetIdx),
            ...newChildren,
            ...node.children.slice(targetIdx + 1),
          ],
        };
      }
    }

    const nextChildren = node.children.map((ch) => visit(ch, depth + 1));
    return changed ? { ...node, children: nextChildren } : node;
  }

  const root = visit(layout.root, 0);
  return changed ? { mode: "partition", root: flattenPartitionNode(root) } : layout;
}

export function resizePartitionSplit(
  layout: PartitionLayout,
  splitId: string,
  handleIndex: number,
  nextLocalPos: number,
  snap = 0.05,
): PartitionLayout {
  let changed = false;

  function visit(node: PartitionNode): PartitionNode {
    if (node.type === "zone") return node;
    if (node.id === splitId) {
      if (handleIndex < 0 || handleIndex >= node.children.length - 1) return node;
      const ratios = normalizeRatios(node.ratios, node.children.length);
      const prefix = ratios
        .slice(0, handleIndex)
        .reduce((sum, r) => sum + r, 0);
      const pairSum = ratios[handleIndex] + ratios[handleIndex + 1];
      const minSide = Math.min(MIN_PARTITION_RATIO, pairSum * 0.35);

      const snappedLocal =
        snap > 0 ? Math.round(nextLocalPos / snap) * snap : nextLocalPos;
      const rawBefore = snappedLocal - prefix;
      const clampedBefore = Math.max(minSide, Math.min(pairSum - minSide, rawBefore));
      const clampedAfter = pairSum - clampedBefore;

      const nextRatios = [...ratios];
      nextRatios[handleIndex] = clampedBefore;
      nextRatios[handleIndex + 1] = clampedAfter;
      changed = true;
      return { ...node, ratios: normalizeRatios(nextRatios, node.children.length) };
    }
    const nextChildren = node.children.map(visit);
    return changed ? { ...node, children: nextChildren } : node;
  }

  const root = visit(layout.root);
  return changed ? { mode: "partition", root } : layout;
}

export function canMergePartitionZone(
  layout: PartitionLayout,
  zoneId: string,
): { targetId: string; targetName: string } | null {
  function findInNode(
    node: PartitionNode,
  ): { targetId: string; targetName: string } | null {
    if (node.type === "zone") return null;
    const idx = node.children.findIndex(
      (ch) => ch.type === "zone" && ch.id === zoneId,
    );
    if (idx !== -1) {
      const next = node.children[idx + 1];
      if (next && next.type === "zone") {
        return { targetId: next.id, targetName: next.name };
      }
      const prev = node.children[idx - 1];
      if (prev && prev.type === "zone") {
        return { targetId: prev.id, targetName: prev.name };
      }
      return null;
    }
    for (const child of node.children) {
      const found = findInNode(child);
      if (found) return found;
    }
    return null;
  }

  return findInNode(layout.root);
}

export function mergePartitionZone(
  layout: PartitionLayout,
  zoneId: string,
): { layout: PartitionLayout; keptId: string; removedId: string } | null {
  let keptId = "";
  let removedId = "";

  function visit(node: PartitionNode): PartitionNode {
    if (node.type === "zone" || removedId) return node;
    const idx = node.children.findIndex(
      (ch) => ch.type === "zone" && ch.id === zoneId,
    );
    if (idx !== -1) {
      const next = node.children[idx + 1];
      const prev = node.children[idx - 1];
      const removeIdx =
        next && next.type === "zone"
          ? idx + 1
          : prev && prev.type === "zone"
            ? idx - 1
            : -1;
      if (removeIdx === -1) return node;
      const removed = node.children[removeIdx] as PartitionZoneNode;
      const ratios = normalizeRatios(node.ratios, node.children.length);
      const nextRatios = ratios
        .map((r, i) => (i === idx ? r + ratios[removeIdx] : r))
        .filter((_, i) => i !== removeIdx);
      const nextChildren = node.children.filter((_, i) => i !== removeIdx);
      keptId = zoneId;
      removedId = removed.id;
      return flattenPartitionNode({
        ...node,
        ratios: normalizeRatios(nextRatios, nextChildren.length),
        children: nextChildren,
      });
    }
    return { ...node, children: node.children.map(visit) };
  }

  const root = flattenPartitionNode(visit(layout.root));
  if (!removedId) return null;
  return { layout: { mode: "partition", root }, keptId, removedId };
}

function firstLeafId(node: PartitionNode): string {
  if (node.type === "zone") return node.id;
  return firstLeafId(node.children[0]);
}

export function deletePartitionZone(
  layout: PartitionLayout,
  zoneId: string,
): { layout: PartitionLayout; nextSelectedId: string; removedId: string } | null {
  if (layout.root.type === "zone") return null;

  let nextSelectedId = "";
  let removedId = "";

  function visit(node: PartitionNode): PartitionNode {
    if (node.type === "zone" || removedId) return node;
    const idx = node.children.findIndex(
      (ch) => ch.type === "zone" && ch.id === zoneId,
    );
    if (idx !== -1) {
      const recipientIdx = idx + 1 < node.children.length ? idx + 1 : idx - 1;
      if (recipientIdx < 0) return node;
      const ratios = normalizeRatios(node.ratios, node.children.length);
      const nextRatios = ratios
        .map((r, i) => (i === recipientIdx ? r + ratios[idx] : r))
        .filter((_, i) => i !== idx);
      const nextChildren = node.children.filter((_, i) => i !== idx);
      const adjustedRecipient = recipientIdx > idx ? recipientIdx - 1 : recipientIdx;
      removedId = zoneId;
      nextSelectedId = firstLeafId(nextChildren[adjustedRecipient]);
      return flattenPartitionNode({
        ...node,
        ratios: normalizeRatios(nextRatios, nextChildren.length),
        children: nextChildren,
      });
    }
    return { ...node, children: node.children.map(visit) };
  }

  const root = flattenPartitionNode(visit(layout.root));
  if (!removedId) return null;
  return { layout: { mode: "partition", root }, nextSelectedId, removedId };
}

export function renameZone<T extends UnitLayoutSpec>(
  layout: T,
  zoneId: string,
  name: string,
): T {
  const clean = normalizeZoneName(name, "未命名区域");
  if (layout.mode === "board") {
    return {
      ...layout,
      zones: layout.zones.map((z) => (z.id === zoneId ? { ...z, name: clean } : z)),
    };
  }
  if (layout.mode === "photo") {
    return {
      ...layout,
      zones: layout.zones.map((z) => (z.id === zoneId ? { ...z, name: clean } : z)),
    };
  }
  function visit(node: PartitionNode): PartitionNode {
    if (node.type === "zone") {
      return node.id === zoneId ? { ...node, name: clean } : node;
    }
    return { ...node, children: node.children.map(visit) };
  }
  return { ...layout, root: visit(layout.root) };
}

export function updateZoneStyle<T extends UnitLayoutSpec>(
  layout: T,
  zoneId: string,
  style: ZoneStyle,
): T {
  if (layout.mode === "photo") return layout;
  if (layout.mode === "board") {
    if (!BOARD_STYLES.has(style as BoardStyle)) return layout;
    return {
      ...layout,
      zones: layout.zones.map((z) =>
        z.id === zoneId ? { ...z, style: style as BoardStyle } : z,
      ),
    };
  }
  if (!PARTITION_STYLES.has(style as PartitionStyle)) return layout;
  function visit(node: PartitionNode): PartitionNode {
    if (node.type === "zone") {
      return node.id === zoneId
        ? { ...node, style: style as PartitionStyle }
        : node;
    }
    return { ...node, children: node.children.map(visit) };
  }
  return { ...layout, root: visit(layout.root) };
}

function snapGrid(value: number, steps: number): number {
  return Math.round(value * steps) / steps;
}

function boxesOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  const eps = 1e-4;
  return (
    a.x < b.x + b.w - eps &&
    a.x + a.w > b.x + eps &&
    a.y < b.y + b.h - eps &&
    a.y + a.h > b.y + eps
  );
}

export function addBoardZone(
  layout: BoardLayout,
  style: BoardStyle,
): { layout: BoardLayout; addedId: string | null } {
  if (layout.zones.length >= MAX_BOARD_ZONES) {
    return { layout, addedId: null };
  }
  const cols = layout.gridCols || DEFAULT_BOARD_GRID;
  const rows = layout.gridRows || DEFAULT_BOARD_GRID;
  const sizeMap: Record<BoardStyle, [number, number]> = {
    shelf: [6, 2],
    hook: [4, 3],
    bin: [4, 3],
    magnet: [5, 2],
    plain: [4, 3],
  };
  const [cw, ch] = sizeMap[style];
  const w = Math.min(1, cw / cols);
  const h = Math.min(1, ch / rows);

  let placedX = ((layout.zones.length * 1) % Math.max(1, cols - cw + 1)) / cols;
  let placedY = ((layout.zones.length * 1) % Math.max(1, rows - ch + 1)) / rows;
  outer: for (let gy = 0; gy <= rows - ch; gy++) {
    for (let gx = 0; gx <= cols - cw; gx++) {
      const candidate = { x: gx / cols, y: gy / rows, w, h };
      if (!layout.zones.some((z) => boxesOverlap(candidate, z))) {
        placedX = candidate.x;
        placedY = candidate.y;
        break outer;
      }
    }
  }

  const sameStyleCount = layout.zones.filter((z) => z.style === style).length;
  const addedId = makeZoneId();
  const nextZone: BoardZone = {
    id: addedId,
    name: `${BOARD_STYLE_LABELS[style]} ${sameStyleCount + 1}`,
    style,
    x: placedX,
    y: placedY,
    w,
    h,
  };
  return {
    layout: { ...layout, zones: [...layout.zones, nextZone] },
    addedId,
  };
}

export function moveBoardZone(
  layout: BoardLayout,
  zoneId: string,
  rawX: number,
  rawY: number,
): BoardLayout {
  const cols = layout.gridCols || DEFAULT_BOARD_GRID;
  const rows = layout.gridRows || DEFAULT_BOARD_GRID;
  return {
    ...layout,
    zones: layout.zones.map((z) => {
      if (z.id !== zoneId) return z;
      const x = Math.max(0, Math.min(1 - z.w, snapGrid(rawX, cols)));
      const y = Math.max(0, Math.min(1 - z.h, snapGrid(rawY, rows)));
      return { ...z, x, y };
    }),
  };
}

export function resizeBoardZone(
  layout: BoardLayout,
  zoneId: string,
  rawW: number,
  rawH: number,
): BoardLayout {
  const cols = layout.gridCols || DEFAULT_BOARD_GRID;
  const rows = layout.gridRows || DEFAULT_BOARD_GRID;
  return {
    ...layout,
    zones: layout.zones.map((z) => {
      if (z.id !== zoneId) return z;
      const minW = Math.min(1 - z.x, 2 / cols);
      const minRows = z.style === "shelf" || z.style === "magnet" ? 1 : 2;
      const minH = Math.min(1 - z.y, minRows / rows);
      const w = Math.max(minW, Math.min(1 - z.x, snapGrid(rawW, cols)));
      const h = Math.max(minH, Math.min(1 - z.y, snapGrid(rawH, rows)));
      return { ...z, w, h };
    }),
  };
}

export function duplicateBoardZone(
  layout: BoardLayout,
  zoneId: string,
): { layout: BoardLayout; addedId: string | null } {
  if (layout.zones.length >= MAX_BOARD_ZONES) {
    return { layout, addedId: null };
  }
  const source = layout.zones.find((z) => z.id === zoneId);
  if (!source) return { layout, addedId: null };
  const cols = layout.gridCols || DEFAULT_BOARD_GRID;
  const rows = layout.gridRows || DEFAULT_BOARD_GRID;
  const addedId = makeZoneId();
  const nextX = Math.max(0, Math.min(1 - source.w, source.x + 1 / cols));
  const nextY = Math.max(0, Math.min(1 - source.h, source.y + 1 / rows));
  const copy: BoardZone = {
    ...source,
    id: addedId,
    name: normalizeZoneName(`${source.name} 副本`, source.name),
    x: nextX,
    y: nextY,
  };
  return {
    layout: { ...layout, zones: [...layout.zones, copy] },
    addedId,
  };
}

export function deleteBoardZone(layout: BoardLayout, zoneId: string): BoardLayout {
  return {
    ...layout,
    zones: layout.zones.filter((z) => z.id !== zoneId),
  };
}

function roundCoord(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function createPhotoLayout(
  imageAssetId: string,
  imageWidth?: number,
  imageHeight?: number,
): PhotoLayout {
  if (!isValidLayoutAssetId(imageAssetId)) {
    throw Error("无效的底图资源标识");
  }
  return {
    mode: "photo",
    imageAssetId,
    ...(typeof imageWidth === "number" && Number.isFinite(imageWidth) && imageWidth > 0
      ? { imageWidth: Math.round(imageWidth) }
      : {}),
    ...(typeof imageHeight === "number" && Number.isFinite(imageHeight) && imageHeight > 0
      ? { imageHeight: Math.round(imageHeight) }
      : {}),
    zones: [],
  };
}

export function replacePhotoBackground(
  layout: PhotoLayout,
  imageAssetId: string,
  imageWidth?: number,
  imageHeight?: number,
): PhotoLayout {
  if (!isValidLayoutAssetId(imageAssetId)) return layout;
  return {
    mode: "photo",
    imageAssetId,
    ...(typeof imageWidth === "number" && Number.isFinite(imageWidth) && imageWidth > 0
      ? { imageWidth: Math.round(imageWidth) }
      : {}),
    ...(typeof imageHeight === "number" && Number.isFinite(imageHeight) && imageHeight > 0
      ? { imageHeight: Math.round(imageHeight) }
      : {}),
    zones: layout.zones,
  };
}

export function addPhotoZone(
  layout: PhotoLayout,
  rect?: { x: number; y: number; w: number; h: number },
  name?: string,
): { layout: PhotoLayout; addedId: string | null } {
  if (layout.zones.length >= MAX_PHOTO_ZONES) {
    return { layout, addedId: null };
  }

  let x: number;
  let y: number;
  let w: number;
  let h: number;

  if (rect) {
    x = roundCoord(clampNumber(rect.x, 0, 1 - MIN_PHOTO_ZONE_SIZE, 0));
    y = roundCoord(clampNumber(rect.y, 0, 1 - MIN_PHOTO_ZONE_SIZE, 0));
    const maxW = Math.max(0, 1 - x);
    const maxH = Math.max(0, 1 - y);
    w = Math.min(maxW, roundCoord(Math.max(Math.min(maxW, MIN_PHOTO_ZONE_SIZE), rect.w)));
    h = Math.min(maxH, roundCoord(Math.max(Math.min(maxH, MIN_PHOTO_ZONE_SIZE), rect.h)));
  } else {
    w = 0.28;
    h = 0.22;
    x = roundCoord((layout.zones.length * 0.08) % (1 - w));
    y = roundCoord((layout.zones.length * 0.08) % (1 - h));
    outer: for (let gy = 0.06; gy <= 1 - h - 0.02; gy += 0.06) {
      for (let gx = 0.06; gx <= 1 - w - 0.02; gx += 0.06) {
        const candidate = { x: roundCoord(gx), y: roundCoord(gy), w, h };
        if (!layout.zones.some((z) => boxesOverlap(candidate, z))) {
          x = candidate.x;
          y = candidate.y;
          break outer;
        }
      }
    }
  }

  const addedId = makeZoneId();
  const nextZone: PhotoZone = {
    id: addedId,
    name: normalizeZoneName(name, `区域 ${layout.zones.length + 1}`),
    x,
    y,
    w,
    h,
  };
  return {
    layout: { ...layout, zones: [...layout.zones, nextZone] },
    addedId,
  };
}

export function movePhotoZone(
  layout: PhotoLayout,
  zoneId: string,
  rawX: number,
  rawY: number,
): PhotoLayout {
  return {
    ...layout,
    zones: layout.zones.map((z) => {
      if (z.id !== zoneId) return z;
      const x = roundCoord(Math.max(0, Math.min(1 - z.w, rawX)));
      const y = roundCoord(Math.max(0, Math.min(1 - z.h, rawY)));
      return { ...z, x, y };
    }),
  };
}

export function resizePhotoZone(
  layout: PhotoLayout,
  zoneId: string,
  rawW: number,
  rawH: number,
): PhotoLayout {
  return {
    ...layout,
    zones: layout.zones.map((z) => {
      if (z.id !== zoneId) return z;
      const maxW = Math.max(0, 1 - z.x);
      const maxH = Math.max(0, 1 - z.y);
      const minW = Math.min(maxW, MIN_PHOTO_ZONE_SIZE);
      const minH = Math.min(maxH, MIN_PHOTO_ZONE_SIZE);
      const w = Math.min(maxW, roundCoord(Math.max(minW, rawW)));
      const h = Math.min(maxH, roundCoord(Math.max(minH, rawH)));
      return { ...z, w, h };
    }),
  };
}

export function duplicatePhotoZone(
  layout: PhotoLayout,
  zoneId: string,
): { layout: PhotoLayout; addedId: string | null } {
  if (layout.zones.length >= MAX_PHOTO_ZONES) {
    return { layout, addedId: null };
  }
  const source = layout.zones.find((z) => z.id === zoneId);
  if (!source) return { layout, addedId: null };
  const addedId = makeZoneId();
  const candidateX =
    source.x + 0.05 <= 1 - source.w + 1e-4
      ? source.x + 0.05
      : Math.max(0, source.x - 0.05);
  const candidateY =
    source.y + 0.05 <= 1 - source.h + 1e-4
      ? source.y + 0.05
      : Math.max(0, source.y - 0.05);
  const copy: PhotoZone = {
    ...source,
    id: addedId,
    name: normalizeZoneName(`${source.name} 副本`, source.name),
    x: roundCoord(Math.max(0, Math.min(1 - source.w, candidateX))),
    y: roundCoord(Math.max(0, Math.min(1 - source.h, candidateY))),
  };
  return {
    layout: { ...layout, zones: [...layout.zones, copy] },
    addedId,
  };
}

export function deletePhotoZone(layout: PhotoLayout, zoneId: string): PhotoLayout {
  return {
    ...layout,
    zones: layout.zones.filter((z) => z.id !== zoneId),
  };
}

function pz(name: string, style: PartitionStyle = "plain"): PartitionZoneNode {
  return { type: "zone", id: makeZoneId(), name, style };
}

function ps(
  dir: "h" | "v",
  ratios: number[],
  children: PartitionNode[],
): PartitionSplitNode {
  return {
    type: "split",
    id: "sp_" + randomSuffix(),
    dir,
    ratios: normalizeRatios(ratios, children.length),
    children,
  };
}

function bz(
  name: string,
  style: BoardStyle,
  gx: number,
  gy: number,
  gw: number,
  gh: number,
): BoardZone {
  return {
    id: makeZoneId(),
    name,
    style,
    x: gx / DEFAULT_BOARD_GRID,
    y: gy / DEFAULT_BOARD_GRID,
    w: gw / DEFAULT_BOARD_GRID,
    h: gh / DEFAULT_BOARD_GRID,
  };
}

export const UNIT_TEMPLATES: UnitTemplate[] = [
  {
    id: "wardrobe-2",
    name: "双门衣柜",
    mode: "partition",
    aspectW: 3,
    aspectH: 4,
    hint: "顶格放换季被褥，左右分挂衣与叠衣抽屉",
    build: () => ({
      mode: "partition",
      root: ps(
        "h",
        [0.2, 0.8],
        [
          ps("v", [0.5, 0.5], [pz("顶格左", "box"), pz("顶格右", "box")]),
          ps(
            "v",
            [0.5, 0.5],
            [
              ps("h", [0.72, 0.28], [pz("左挂衣区", "hang"), pz("底部大件", "box")]),
              ps(
                "h",
                [0.34, 0.34, 0.32],
                [pz("叠衣上层", "shelf"), pz("叠衣下层", "shelf"), pz("内衣抽屉", "drawer")],
              ),
            ],
          ),
        ],
      ),
    }),
  },
  {
    id: "wardrobe-3",
    name: "三门通顶衣柜",
    mode: "partition",
    aspectW: 4,
    aspectH: 3,
    hint: "适合大衣柜，长短挂衣与三层叠放分区明确",
    build: () => ({
      mode: "partition",
      root: ps(
        "h",
        [0.2, 0.8],
        [
          ps(
            "v",
            [1, 1, 1],
            [pz("顶格左", "box"), pz("顶格中", "box"), pz("顶格右", "box")],
          ),
          ps(
            "v",
            [1, 1, 1],
            [
              ps("h", [0.78, 0.22], [pz("长衣区", "hang"), pz("左底格", "box")]),
              ps(
                "h",
                [0.54, 0.23, 0.23],
                [pz("短衣区", "hang"), pz("上抽屉", "drawer"), pz("下抽屉", "drawer")],
              ),
              ps(
                "h",
                [1, 1, 1],
                [pz("叠衣 1 层", "shelf"), pz("叠衣 2 层", "shelf"), pz("叠衣 3 层", "shelf")],
              ),
            ],
          ),
        ],
      ),
    }),
  },
  {
    id: "bookshelf-3x4",
    name: "十二格书柜",
    mode: "partition",
    aspectW: 3,
    aspectH: 4,
    hint: "3 列 × 4 层经典方格柜",
    build: () => ({
      mode: "partition",
      root: ps(
        "h",
        [1, 1, 1, 1],
        [1, 2, 3, 4].map((rowIdx) =>
          ps(
            "v",
            [1, 1, 1],
            ["左", "中", "右"].map((colLabel) =>
              pz(`${rowIdx}层${colLabel}`, "shelf"),
            ),
          ),
        ),
      ),
    }),
  },
  {
    id: "rack-5",
    name: "五层置物架",
    mode: "partition",
    aspectW: 2,
    aspectH: 3,
    hint: "厨房货架、阳台南北置物架通用",
    build: () => ({
      mode: "partition",
      root: ps(
        "h",
        [1, 1, 1, 1, 1],
        [1, 2, 3, 4, 5].map((i) => pz(`第 ${i} 层`, "shelf")),
      ),
    }),
  },
  {
    id: "fridge-2",
    name: "双门冰箱",
    mode: "partition",
    aspectW: 2,
    aspectH: 3,
    hint: "上冷藏三层带抽屉，下冷冻双抽屉",
    build: () => ({
      mode: "partition",
      root: ps(
        "h",
        [0.64, 0.36],
        [
          ps(
            "h",
            [0.32, 0.34, 0.34],
            [pz("冷藏上层", "shelf"), pz("冷藏中层", "shelf"), pz("果蔬抽屉", "drawer")],
          ),
          ps("h", [0.5, 0.5], [pz("冷冻上格", "drawer"), pz("冷冻下格", "drawer")]),
        ],
      ),
    }),
  },
  {
    id: "fridge-4",
    name: "十字多门冰箱",
    mode: "partition",
    aspectW: 3,
    aspectH: 4,
    hint: "上对开冷藏，下四格独立冷冻变温",
    build: () => ({
      mode: "partition",
      root: ps(
        "h",
        [0.58, 0.42],
        [
          ps(
            "h",
            [0.34, 0.34, 0.32],
            [
              pz("冷藏上层", "shelf"),
              pz("冷藏中层", "shelf"),
              ps("v", [0.5, 0.5], [pz("保鲜左抽", "drawer"), pz("保鲜右抽", "drawer")]),
            ],
          ),
          ps(
            "h",
            [0.5, 0.5],
            [
              ps("v", [0.5, 0.5], [pz("冷冻左上", "drawer"), pz("冷冻右上", "drawer")]),
              ps("v", [0.5, 0.5], [pz("冷冻左下", "drawer"), pz("冷冻右下", "drawer")]),
            ],
          ),
        ],
      ),
    }),
  },
  {
    id: "chest-5",
    name: "五斗柜",
    mode: "partition",
    aspectW: 3,
    aspectH: 4,
    hint: "顶部双小抽屉配下方三层大抽屉",
    build: () => ({
      mode: "partition",
      root: ps(
        "h",
        [0.2, 0.25, 0.27, 0.28],
        [
          ps("v", [0.5, 0.5], [pz("左小抽屉", "drawer"), pz("右小抽屉", "drawer")]),
          pz("二层抽屉", "drawer"),
          pz("三层抽屉", "drawer"),
          pz("底层大抽屉", "drawer"),
        ],
      ),
    }),
  },
  {
    id: "medbox-6",
    name: "多格药箱",
    mode: "partition",
    aspectW: 4,
    aspectH: 3,
    hint: "按症状与用途分区，找药一眼定位",
    build: () => ({
      mode: "partition",
      root: ps(
        "h",
        [0.44, 0.56],
        [
          ps(
            "v",
            [1, 1, 1],
            [pz("退烧止痛", "box"), pz("感冒咽喉", "box"), pz("外伤消毒", "box")],
          ),
          ps(
            "v",
            [1, 1, 1],
            [pz("肠胃用药", "box"), pz("过敏外用", "box"), pz("体温计器具", "box")],
          ),
        ],
      ),
    }),
  },
  {
    id: "blank-partition",
    name: "空白隔间",
    mode: "partition",
    aspectW: 1,
    aspectH: 1,
    hint: "从整块空白开始自由横切竖分",
    build: () => ({
      mode: "partition",
      root: pz("主区域", "plain"),
    }),
  },
  {
    id: "pegboard-desk",
    name: "书桌洞洞板",
    mode: "board",
    aspectW: 4,
    aspectH: 3,
    hint: "上层置物搁板 + 耳机挂钩 + 文具盒与磁吸区",
    build: () => ({
      mode: "board",
      gridCols: DEFAULT_BOARD_GRID,
      gridRows: DEFAULT_BOARD_GRID,
      zones: [
        bz("上层搁板", "shelf", 1, 1, 7, 2),
        bz("耳机挂钩", "hook", 9, 1, 2, 4),
        bz("数据线挂钩", "hook", 1, 5, 4, 4),
        bz("文具挂篮", "bin", 6, 5, 5, 3),
        bz("便签磁吸", "magnet", 6, 9, 5, 2),
      ],
    }),
  },
  {
    id: "pegboard-entry",
    name: "玄关洞洞板",
    mode: "board",
    aspectW: 1,
    aspectH: 1,
    hint: "钥匙挂钩、太阳镜搁板、口罩盒一板收齐",
    build: () => ({
      mode: "board",
      gridCols: DEFAULT_BOARD_GRID,
      gridRows: DEFAULT_BOARD_GRID,
      zones: [
        bz("出门托盘搁板", "shelf", 1, 1, 10, 2),
        bz("钥匙挂钩", "hook", 1, 4, 5, 3),
        bz("口罩收纳盒", "bin", 7, 4, 4, 3),
        bz("雨伞/环保袋", "hook", 1, 8, 5, 3),
        bz("备忘磁吸", "magnet", 7, 8, 4, 3),
      ],
    }),
  },
  {
    id: "blank-board",
    name: "空白洞洞板",
    mode: "board",
    aspectW: 4,
    aspectH: 3,
    hint: "自由放置搁板、挂钩与挂篮，支持留白",
    build: () => ({
      mode: "board",
      gridCols: DEFAULT_BOARD_GRID,
      gridRows: DEFAULT_BOARD_GRID,
      zones: [],
    }),
  },
];

export function instantiateTemplate(templateId: string): {
  template: UnitTemplate;
  layout: UnitLayoutSpec;
} {
  const found =
    UNIT_TEMPLATES.find((t) => t.id === templateId) || UNIT_TEMPLATES[0];
  return { template: found, layout: found.build() };
}

export function resolveMergedZoneId(
  zoneId: string,
  mergeMap: Record<string, string>,
): string {
  let cur = zoneId;
  const visited = new Set<string>();
  while (cur && mergeMap[cur] && !visited.has(cur)) {
    visited.add(cur);
    cur = mergeMap[cur];
  }
  return cur;
}

export function computeLayoutItemReconciliation(
  nextLayout: UnitLayoutSpec,
  mergeMap: Record<string, string>,
  unitItems: { id: string; zoneId?: string; zoneName?: string }[],
): {
  migratedCount: number;
  renamedCount: number;
  orphanedIds: string[];
  orphanedCount: number;
} {
  const zoneMap = collectZoneMap(nextLayout);
  let migratedCount = 0;
  let renamedCount = 0;
  const orphanedIds: string[] = [];

  for (const item of unitItems) {
    const curId = (item.zoneId || "").trim();
    if (!curId) continue;
    const resolvedId = resolveMergedZoneId(curId, mergeMap);
    const nextName = zoneMap.get(resolvedId);
    if (!nextName) {
      orphanedIds.push(item.id);
    } else if (resolvedId !== curId) {
      migratedCount++;
    } else if ((item.zoneName || "") !== nextName) {
      renamedCount++;
    }
  }

  return {
    migratedCount,
    renamedCount,
    orphanedIds,
    orphanedCount: orphanedIds.length,
  };
}

function extractOuterJsonObject(rawText: string): unknown {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;

  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  const slice = end !== -1 ? cleaned.slice(start, end + 1) : cleaned.slice(start);
  try {
    return JSON.parse(slice);
  } catch {
    return null;
  }
}

function normalizeAiSplitDir(rawDir: unknown): "h" | "v" {
  if (typeof rawDir === "string") {
    const d = rawDir.trim().toLowerCase();
    if (d === "v" || d === "vertical" || d === "col" || d === "cols" || d === "column" || d === "columns") {
      return "v";
    }
    if (d === "h" || d === "horizontal" || d === "row" || d === "rows") {
      return "h";
    }
  }
  return "h";
}

function normalizeAiPartitionStyle(rawStyle: unknown): PartitionStyle {
  if (typeof rawStyle !== "string") return "plain";
  const s = rawStyle.trim().toLowerCase();
  if (PARTITION_STYLES.has(s as PartitionStyle)) return s as PartitionStyle;
  if (s === "hanging" || s === "hanger") return "hang";
  if (s === "drawers") return "drawer";
  if (s === "shelves") return "shelf";
  if (s === "bin" || s === "basket" || s === "crate") return "box";
  if (s === "cabinet") return "door";
  return "plain";
}

function normalizeAiBoardStyle(rawStyle: unknown): BoardStyle {
  if (typeof rawStyle !== "string") return "plain";
  const s = rawStyle.trim().toLowerCase();
  if (BOARD_STYLES.has(s as BoardStyle)) return s as BoardStyle;
  if (s === "hooks" || s === "peg") return "hook";
  if (s === "box" || s === "basket" || s === "container") return "bin";
  if (s === "magnetic") return "magnet";
  if (s === "shelves") return "shelf";
  return "plain";
}

function normalizeAiPartitionNode(
  rawNode: unknown,
  depth: number,
  counter: { n: number },
): PartitionNode | null {
  if (!isPlainObject(rawNode) || depth > MAX_PARTITION_DEPTH) return null;
  if (Array.isArray(rawNode.children) && rawNode.children.length > 0) {
    const dir = normalizeAiSplitDir(rawNode.dir ?? rawNode.direction ?? rawNode.axis);
    const children: PartitionNode[] = [];
    const rawRatios = Array.isArray(rawNode.ratios) ? rawNode.ratios : [];
    const weights: number[] = [];

    for (let i = 0; i < rawNode.children.length; i++) {
      const child = normalizeAiPartitionNode(rawNode.children[i], depth + 1, counter);
      if (!child) continue;
      children.push(child);
      const w = rawRatios[i];
      weights.push(typeof w === "number" && Number.isFinite(w) && w > 0 ? w : 1);
    }

    if (children.length === 0) return null;
    if (children.length === 1) return children[0];

    return {
      type: "split",
      id: "sp_" + randomSuffix(),
      dir,
      ratios: normalizeRatios(weights, children.length),
      children,
    };
  }

  counter.n++;
  return {
    type: "zone",
    id: makeZoneId(),
    name: normalizeZoneName(
      rawNode.name ?? rawNode.label ?? rawNode.title,
      `区域 ${counter.n}`,
    ),
    style: normalizeAiPartitionStyle(rawNode.style ?? rawNode.kind),
  };
}

export function parseAiLayoutResponse(rawText: string): {
  layout: UnitLayoutSpec;
  aspectW: number;
  aspectH: number;
  summary: string;
} {
  if (typeof rawText !== "string" || !rawText.trim()) {
    throw Error("未能识别出收纳结构，请尽量正对柜体或洞洞板重拍");
  }
  const parsed = extractOuterJsonObject(rawText);
  if (!isPlainObject(parsed)) {
    throw Error("未能识别出收纳结构，请尽量正对柜体或洞洞板重拍");
  }

  let mode: "partition" | "board" | null = null;
  if (parsed.mode === "partition" || parsed.mode === "board") {
    mode = parsed.mode;
  } else if (isPlainObject(parsed.root)) {
    mode = "partition";
  } else if (Array.isArray(parsed.zones)) {
    mode = "board";
  }

  if (!mode) {
    throw Error("未能识别出收纳结构，请尽量正对柜体或洞洞板重拍");
  }

  let aspectW = mode === "board" ? 4 : 3;
  let aspectH = mode === "board" ? 3 : 4;
  if (typeof parsed.aspect === "string") {
    const preset = ASPECT_PRESETS.find(
      (p) => p.id === parsed.aspect?.toString().trim().toLowerCase(),
    );
    if (preset) {
      aspectW = preset.aspectW;
      aspectH = preset.aspectH;
    }
  } else if (
    typeof parsed.aspectW === "number" &&
    Number.isSafeInteger(parsed.aspectW) &&
    parsed.aspectW >= 1 &&
    parsed.aspectW <= 20 &&
    typeof parsed.aspectH === "number" &&
    Number.isSafeInteger(parsed.aspectH) &&
    parsed.aspectH >= 1 &&
    parsed.aspectH <= 20
  ) {
    aspectW = parsed.aspectW;
    aspectH = parsed.aspectH;
  }

  let candidate: UnitLayoutSpec | null = null;

  if (mode === "partition") {
    const root = normalizeAiPartitionNode(parsed.root, 0, { n: 0 });
    if (!root) {
      throw Error("未能识别出有效隔间区域，请尽量拍全柜体正面再试");
    }
    candidate = { mode: "partition", root };
  } else {
    if (!Array.isArray(parsed.zones) || parsed.zones.length === 0) {
      throw Error("未能识别出洞洞板上的搁板或挂钩区域，请重拍再试");
    }
    const gridCols =
      typeof parsed.gridCols === "number" &&
      Number.isSafeInteger(parsed.gridCols) &&
      parsed.gridCols >= 4 &&
      parsed.gridCols <= 24
        ? parsed.gridCols
        : DEFAULT_BOARD_GRID;
    const gridRows =
      typeof parsed.gridRows === "number" &&
      Number.isSafeInteger(parsed.gridRows) &&
      parsed.gridRows >= 4 &&
      parsed.gridRows <= 24
        ? parsed.gridRows
        : DEFAULT_BOARD_GRID;

    let maxCoord = 0;
    for (const z of parsed.zones) {
      if (!isPlainObject(z)) continue;
      for (const k of ["x", "y", "w", "h"] as const) {
        const val = z[k];
        if (typeof val === "number" && Number.isFinite(val)) {
          maxCoord = Math.max(maxCoord, val);
        }
      }
    }

    let scaleX = 1;
    let scaleY = 1;
    if (maxCoord > 1.01) {
      if (maxCoord <= Math.max(gridCols, gridRows) + 0.01) {
        scaleX = gridCols;
        scaleY = gridRows;
      } else if (maxCoord <= 100.01) {
        scaleX = 100;
        scaleY = 100;
      }
    }

    const zones: BoardZone[] = [];
    for (let i = 0; i < parsed.zones.length && zones.length < MAX_BOARD_ZONES; i++) {
      const z = parsed.zones[i];
      if (!isPlainObject(z)) continue;
      const style = normalizeAiBoardStyle(z.style ?? z.kind);
      const rawX = typeof z.x === "number" && Number.isFinite(z.x) ? z.x / scaleX : 0;
      const rawY = typeof z.y === "number" && Number.isFinite(z.y) ? z.y / scaleY : 0;
      const rawW =
        typeof z.w === "number" && Number.isFinite(z.w) && z.w > 0
          ? z.w / scaleX
          : 4 / gridCols;
      const rawH =
        typeof z.h === "number" && Number.isFinite(z.h) && z.h > 0
          ? z.h / scaleY
          : 3 / gridRows;

      const x = Math.max(0, Math.min(1 - 1 / gridCols, rawX));
      const y = Math.max(0, Math.min(1 - 1 / gridRows, rawY));
      const w = Math.max(1 / gridCols, Math.min(1 - x, rawW));
      const h = Math.max(1 / gridRows, Math.min(1 - y, rawH));

      zones.push({
        id: makeZoneId(),
        name: normalizeZoneName(
          z.name ?? z.label ?? z.title,
          `${BOARD_STYLE_LABELS[style]} ${zones.length + 1}`,
        ),
        style,
        x,
        y,
        w,
        h,
      });
    }

    if (zones.length === 0) {
      throw Error("未能识别出洞洞板上的有效区域，请重拍再试");
    }
    candidate = { mode: "board", gridCols, gridRows, zones };
  }

  const sanitized = sanitizeUnitLayoutSpec(candidate);
  if (!sanitized || resolveUnitZones(sanitized).length < 1) {
    throw Error("未能识别出收纳结构，请尽量正对柜体或洞洞板重拍");
  }

  const summary =
    typeof parsed.summary === "string"
      ? parsed.summary.replace(/\s+/g, " ").trim().slice(0, 80)
      : "";

  return {
    layout: sanitized,
    aspectW,
    aspectH,
    summary,
  };
}
