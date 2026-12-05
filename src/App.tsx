import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  View,
  ScrollView,
  Pressable,
  TextInput,
  useWindowDimensions,
  BackHandler,
  AppState,
  Image,
  Keyboard,
  Animated,
  Easing,
  PanResponder,
} from "react-native";
import {
  House,
  Boxes,
  SlidersHorizontal,
  Plus,
  Search,
  Bell,
  X,
  ArrowLeft,
  ChevronRight,
  Milk,
  Bath,
  Sofa,
  BedDouble,
  Archive,
  DoorOpen,
  Camera,
  ImagePlus,
  LayoutGrid,
  Check,
  Tag,
} from "lucide-react-native";
import { BrandMark } from "./Art";
import {
  C,
  T,
  Btn,
  H,
  Primary,
  Chip,
  TagPill,
  Circle,
  Field,
  Empty,
  row,
  between,
  box,
  ss,
  font,
} from "./ui";
import Home, { Action, ItemList, QuickActions } from "./Home";
import {
  Item,
  PENDING_PLACEMENT_ROOM,
  SpaceRecord,
  PresetTagRecord,
  newItem,
  dueSoon,
  needsStock,
  localDate,
  dayPeriod,
  Settings,
  defaults,
  spacesToMap,
  presetTagsToList,
  normalizeTags,
  getItemNote,
  getItemTags,
  formatItemLocation,
  type TagOp,
  type ServiceId,
  hasDomesticBarcodeConfig,
  sanitizeBarcodeSettings,
  sanitizeSettings,
  hasAIConfig,
  sanitizeUpdateSettings,
  validDate,
} from "./model";
import { UnitLayoutRecord, UnitLayoutSpec, unitKey } from "./unitLayout";
import { PendingPlacementView, RoomUnitsView, UnitDetailView } from "./SpaceExplorer";
import { UnitCanvasEditor } from "./UnitCanvasEditor";
import { Detail, Editor } from "./Editor";
import { PurchaseList, type PurchaseStep } from "./PurchaseList";
import {
  SettingsPage,
  AIConfig,
  SpaceConfig,
  TagConfig,
  SymptomMappingConfig,
  type SettingsPanel,
  ServiceConfig,
  BarcodeConfig,
  UpdateModal,
  DataTransferModal,
} from "./Settings";
import {
  applyBackupImport,
  prepareBackupZip,
  saveBackupZipToDirectory,
  shareBackupZip,
} from "./backup";
import {
  readSettings,
  writeSettings,
  pickPhoto,
  askNotifications,
  schedule,
} from "./device";
import {
  loadAllData,
  loadBackupSnapshot,
  upsertItem,
  saveSpacesWithRenames,
  savePresetTagsWithOps,
  addUnitToSpace,
  renameUnitInSpace,
  saveUnitLayout,
  deleteUnitLayout,
  swapZoneItems,
  moveGroupItems,
  getMeta,
  setMeta,
} from "./db";
import { getRemoteBackupStatus, requestRemoteBackup } from "./remoteBackup";
import {
  defaultRemoteBackupConfig,
  readRemoteBackupConfig,
} from "./remoteBackupConfig";
import { KeyboardLift, KeyboardAwareScrollView } from "./KeyboardAvoid";
import {
  identify,
  recognizeUnitLayout,
  suggestItemNote,
  suggestItemPlacement,
} from "./sync";
import { PlacementSuggestion, buildPlacementCatalog } from "./placement";
import {
  defaultSymptomMappings,
  expandQueryTerms,
  matchesItemQuery,
  noteSnippet,
  parseSymptomMappings,
  type SymptomMapping,
} from "./search";
import { findBarcodeStock, lookupBarcode } from "./barcode";
import {
  ReleaseInfo,
  cancelActiveDownload,
  checkForUpdate,
  cleanupOldApks,
} from "./updater";
import Scanner from "./Scanner";
import TabPager, { TabPagerHandle } from "./TabPager";
type MainTab = "home" | "items" | "spaces" | "settings";
type Tab = MainTab | "alerts";
type Modal =
  | "add"
  | "scan"
  | "ai"
  | "edit"
  | "detail"
  | "configAI"
  | SettingsPanel
  | "barcode"
  | null;
const titleMap = {
  home: "总览",
  items: "物品清单",
  spaces: "收纳空间",
  settings: "设置",
  alerts: "待办提醒",
};
const labels = {
  add: "添加物品",
  scan: "扫描条形码",
  ai: "AI 识物",
  edit: "物品信息",
  detail: "物品详情",
  configAI: "AI 识别服务",
  days: "到期提醒时间",
  spaces: "空间与单元",
  tags: "标签管理",
  symptomMappings: "药品搜索映射",
  services: "云端与识别服务",
  barcode: "商品条码库",
  backup: "导入与导出数据",
  update: "应用更新",
};
const roomIcons = [Milk, Bath, Sofa, BedDouble, Archive, DoorOpen];
const mainTabs: MainTab[] = ["home", "items", "spaces", "settings"];
const symptomMappingsKey = "symptom_mappings";
type ItemLocationFilter = { room: string | null; unit: string | null };
const allItemLocations: ItemLocationFilter = { room: null, unit: null };
const tabScrollStyle = { flex: 1 } as const;
const tabScrollContent = {
  paddingHorizontal: 20,
  paddingTop: 3,
  paddingBottom: 22,
} as const;
const ItemsTab = memo(function ItemsTab({
  items,
  days,
  allRooms,
  units,
  availableTags,
  room,
  unit,
  tag,
  query,
  symptomMappings,
  onRoom,
  onUnit,
  onTag,
  onQuery,
  onItem,
  searchInputRef,
  scrollRef,
}: {
  items: Item[];
  days: number;
  allRooms: string[];
  units: string[];
  availableTags: string[];
  room: string | null;
  unit: string | null;
  tag: string;
  query: string;
  symptomMappings: SymptomMapping[];
  onRoom: (room: string | null) => void;
  onUnit: (unit: string | null) => void;
  onTag: (t: string) => void;
  onQuery: (q: string) => void;
  onItem: (i: Item) => void;
  searchInputRef: RefObject<TextInput | null>;
  scrollRef: RefObject<ScrollView | null>;
}) {
  const termGroups = useMemo(
    () => expandQueryTerms(query, symptomMappings),
    [query, symptomMappings],
  );
  const quickSymptoms = useMemo(
    () => symptomMappings.filter(({ shortcut }) => shortcut).map(({ terms }) => terms[0]),
    [symptomMappings],
  );
  const { filtered, noteHints } = useMemo(() => {
    const list: Item[] = [];
    const hints: Record<string, string> = {};
    for (const i of items) {
      if (room !== null && (i.room !== room || i.pendingLocation)) continue;
      if (unit !== null && i.place.trim() !== unit) continue;
      const tags = getItemTags(i);
      if (tag !== "全部" && !tags.includes(tag)) continue;
      const { matched, noteHit } = matchesItemQuery(i, termGroups);
      if (!matched) continue;
      list.push(i);
      if (noteHit) {
        const note = getItemNote(i);
        if (note) hints[i.id] = noteSnippet(note, termGroups);
      }
    }
    return { filtered: list, noteHints: hints };
  }, [items, room, unit, tag, termGroups]);

  const filterTags = useMemo(
    () =>
      tag !== "全部" && !availableTags.includes(tag)
        ? [tag, ...availableTags]
        : availableTags,
    [availableTags, tag],
  );

  return (
    <ScrollView
      ref={scrollRef}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={tabScrollStyle}
      contentContainerStyle={tabScrollContent}
    >
      <View style={[between, { marginVertical: 12, marginBottom: 20 }]}>
        <T size={27} w="900">
          {titleMap.items}
        </T>
      </View>
      <View style={{ gap: 16 }}>
        <View
          style={{
            ...box,
            ...row,
            paddingHorizontal: 12,
            gap: 8,
            backgroundColor: C.white,
          }}
        >
          <View style={{ flexShrink: 0 }}>
            <Search size={17} color={C.muted} />
          </View>
          <TextInput
            ref={searchInputRef}
            accessibilityLabel="搜索物品、症状、位置或标签"
            value={query}
            onChangeText={onQuery}
            placeholder={
              tag === "药品"
                ? "搜索药名、症状（如发烧、拉肚子）或位置"
                : "搜索物品、症状、位置、标签或条码"
            }
            placeholderTextColor={C.muted}
            style={{
              flex: 1,
              minWidth: 0,
              color: C.ink,
              fontFamily: font,
              fontSize: 14,
              paddingVertical: 13,
            }}
          />
          {!!query && (
            <Btn onPress={() => onQuery("")} label="清除搜索">
              <X size={16} />
            </Btn>
          )}
        </View>
        <View style={{ gap: 10 }}>
          <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
            <Chip title="全部空间" active={room === null} onPress={() => onRoom(null)} />
            {allRooms.map((r) => (
              <Chip
                key={r}
                title={r}
                active={room === r}
                onPress={() => onRoom(r)}
              />
            ))}
          </View>
          {room !== null && units.length > 0 && (
            <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
              <Chip title="全部单元" active={unit === null} onPress={() => onUnit(null)} />
              {units.map((name) => (
                <Chip
                  key={name}
                  title={name || "未指定单元"}
                  active={unit === name}
                  onPress={() => onUnit(name)}
                />
              ))}
            </View>
          )}
          {filterTags.length > 0 && (
            <ScrollView
              horizontal
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{
                flexDirection: "row",
                alignItems: "center",
                gap: 7,
                paddingRight: 4,
              }}
            >
              <TagPill
                title="全部标签"
                active={tag === "全部"}
                onPress={() => onTag("全部")}
              />
              {filterTags.map((t) => (
                <TagPill
                  key={t}
                  title={t}
                  prefix="#"
                  active={tag === t}
                  onPress={() => onTag(tag === t ? "全部" : t)}
                />
              ))}
            </ScrollView>
          )}
          {tag === "药品" && quickSymptoms.length > 0 && (
            <ScrollView
              horizontal
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingRight: 4,
              }}
            >
              <T size={11} w="700" color={C.muted}>
                按症状
              </T>
              {quickSymptoms.map((sym) => (
                <TagPill
                  key={sym}
                  title={sym}
                  active={query.trim() === sym}
                  label={"按症状搜索 " + sym}
                  onPress={() => onQuery(query.trim() === sym ? "" : sym)}
                />
              ))}
            </ScrollView>
          )}
        </View>
        <ItemList
          items={filtered}
          days={days}
          onItem={onItem}
          noteHints={query.trim() ? noteHints : undefined}
          empty="没有找到匹配的物品"
        />
      </View>
    </ScrollView>
  );
});
const SpacesTab = memo(function SpacesTab({
  allRooms,
  items,
  frame,
  mode,
  onMode,
  usedTags,
  tagStats,
  onOpenRoom,
  pendingCount,
  onOpenPendingPlacement,
  onOpenTag,
  onManageTags,
  scrollRef,
}: {
  allRooms: string[];
  items: Item[];
  frame: number;
  mode: "rooms" | "tags";
  onMode: (m: "rooms" | "tags") => void;
  usedTags: string[];
  tagStats: Map<string, { count: number; qty: number }>;
  onOpenRoom: (r: string) => void;
  pendingCount: number;
  onOpenPendingPlacement: () => void;
  onOpenTag: (t: string) => void;
  onManageTags: () => void;
  scrollRef: RefObject<ScrollView | null>;
}) {
  const grouped = useMemo(() => {
    const map = new Map<string, { count: number; qty: number }>();
    for (const item of items) {
      const cur = map.get(item.room) || { count: 0, qty: 0 };
      cur.count += 1;
      cur.qty += item.quantity;
      map.set(item.room, cur);
    }
    return map;
  }, [items]);

  return (
    <ScrollView
      ref={scrollRef}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      style={tabScrollStyle}
      contentContainerStyle={tabScrollContent}
    >
      <View style={[between, { marginVertical: 12, marginBottom: 20, gap: 10 }]}>
        <T size={27} w="900">
          {mode === "rooms" ? titleMap.spaces : "标签分类"}
        </T>
        <View
          style={{
            ...box,
            borderRadius: 12,
            borderColor: "#d1d3c7",
            backgroundColor: C.white,
            padding: 3,
            ...row,
            gap: 2,
          }}
        >
          {[
            ["rooms", "按空间"],
            ["tags", "按标签"],
          ].map(([id, label]) => {
            const active = mode === id;
            return (
              <Btn
                key={id}
                label={label}
                onPress={() => onMode(id as "rooms" | "tags")}
                style={{
                  borderRadius: 9,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  backgroundColor: active ? C.ink : "transparent",
                }}
              >
                <T
                  size={12}
                  w={active ? "700" : "600"}
                  color={active ? "#fff" : C.muted}
                >
                  {label}
                </T>
              </Btn>
            );
          })}
        </View>
      </View>
      {pendingCount > 0 && (
        <Btn
          label="查看待归位物品"
          onPress={onOpenPendingPlacement}
          style={[
            box,
            between,
            { backgroundColor: C.yellow, padding: 14, marginBottom: 12, minHeight: 44 },
          ]}
        >
          <View style={[row, { gap: 8 }]}>
            <Archive size={19} color={C.ink} />
            <T size={15} w="800">{pendingCount} 种物品待归位</T>
          </View>
          <ChevronRight size={16} color={C.ink} />
        </Btn>
      )}
      {mode === "rooms" ? (
        <View style={{ gap: 12 }}>
          {Array.from(
            { length: Math.ceil(allRooms.length / 2) },
            (_, rowIdx) => {
              const pair = allRooms.slice(rowIdx * 2, rowIdx * 2 + 2);
              return (
                <View key={rowIdx} style={{ flexDirection: "row", gap: 12 }}>
                  {pair.map((r, offset) => {
                    const i = rowIdx * 2 + offset,
                      Icon = roomIcons[i] || Archive,
                      stat = grouped.get(r) || { count: 0, qty: 0 };
                    return (
                      <Btn
                        key={r}
                        onPress={() => onOpenRoom(r)}
                        style={{
                          ...box,
                          flex: 1,
                          minWidth: 0,
                          backgroundColor: [
                            C.peach,
                            C.blue,
                            C.green,
                            "#f2dcd1",
                            "#eee4c7",
                            "#e2e5d8",
                          ][i % 6],
                          padding: frame < 350 ? 12 : 15,
                          gap: 9,
                          borderBottomWidth: 3,
                        }}
                      >
                        <View style={between}>
                          <Icon size={28} color={C.ink} />
                          <ChevronRight size={16} />
                        </View>
                        <T size={18} w="800">
                          {r}
                        </T>
                        <T color={C.muted} size={12}>
                          {stat.count} 种 · {stat.qty} 件物品
                        </T>
                      </Btn>
                    );
                  })}
                  {pair.length === 1 && <View style={{ flex: 1 }} />}
                </View>
              );
            },
          )}
        </View>
      ) : usedTags.length ? (
        <View style={{ gap: 12 }}>
          {Array.from(
            { length: Math.ceil(usedTags.length / 2) },
            (_, rowIdx) => {
              const pair = usedTags.slice(rowIdx * 2, rowIdx * 2 + 2);
              return (
                <View key={rowIdx} style={{ flexDirection: "row", gap: 12 }}>
                  {pair.map((t) => {
                    const stat = tagStats.get(t) || { count: 0, qty: 0 };
                    return (
                      <Btn
                        key={t}
                        label={"查看标签 " + t}
                        onPress={() => onOpenTag(t)}
                        style={{
                          ...box,
                          flex: 1,
                          minWidth: 0,
                          backgroundColor: C.tagBg,
                          padding: frame < 350 ? 12 : 15,
                          gap: 9,
                          borderBottomWidth: 3,
                        }}
                      >
                        <View style={between}>
                          <Tag size={24} color={C.ink} />
                          <ChevronRight size={16} color={C.ink} />
                        </View>
                        <T size={17} w="800" lines={1}>
                          #{t}
                        </T>
                        <T color={C.muted} size={12}>
                          {stat.count} 种 · {stat.qty} 件物品
                        </T>
                      </Btn>
                    );
                  })}
                  {pair.length === 1 && <View style={{ flex: 1 }} />}
                </View>
              );
            },
          )}
        </View>
      ) : (
        <View style={{ alignItems: "center", gap: 6 }}>
          <Empty>还没有给物品添加标签</Empty>
          <Btn
            label="管理常用标签"
            onPress={onManageTags}
            style={{
              ...box,
              borderColor: "#d1d3c7",
              backgroundColor: C.white,
              paddingHorizontal: 16,
              paddingVertical: 10,
            }}
          >
            <T size={13} w="700">
              管理常用标签
            </T>
          </Btn>
        </View>
      )}
    </ScrollView>
  );
});
export default function App({
  onStartupLayout,
}: {
  onStartupLayout?: () => void;
}) {
  const { width } = useWindowDimensions(),
    frame = Math.min(width, 496);
  const [items, setItems] = useState<Item[]>([]),
    [spaces, setSpaces] = useState<SpaceRecord[]>([]),
    [presetTags, setPresetTags] = useState<PresetTagRecord[]>([]),
    [unitLayouts, setUnitLayouts] = useState<UnitLayoutRecord[]>([]),
    [s, setS] = useState<Settings>(defaults),
    [symptomMappings, setSymptomMappings] = useState(defaultSymptomMappings),
    [symptomMappingSession, setSymptomMappingSession] = useState(0),
    [savingMappingSession, setSavingMappingSession] = useState<number | null>(null),
    [remoteBackup, setRemoteBackup] = useState(defaultRemoteBackupConfig),
    [ready, setReady] = useState(false),
    [initError, setInitError] = useState(""),
    [retry, setRetry] = useState(0);
  const [tab, tabTo] = useState<Tab>("home"),
    [mainIndex, setMainIndex] = useState(0),
    [shownAlerts, setShownAlerts] = useState(false),
    [purchaseStep, setPurchaseStep] = useState<PurchaseStep | null>(null),
    [modal, setModal] = useState<Modal>(null),
    [draft, setDraft] = useState<Item>(() => newItem()),
    [draftPlacement, setDraftPlacement] = useState<{
      suggestions: PlacementSuggestion[];
      fallbackRoom?: string;
    } | null>(null),
    [savingPlacementId, setSavingPlacementId] = useState(""),
    [selected, select] = useState(""),
    [spaceDrill, setSpaceDrill] = useState<{
      room: string;
      unit?: string;
      zoneId?: string;
      pending?: true;
    } | null>(null),
    [canvasTarget, setCanvasTarget] = useState<{
      room: string;
      unit: string;
      openTemplates?: boolean;
      onLayoutChanged?: (
        layout: UnitLayoutSpec | null,
        mergeMap?: Record<string, string>,
      ) => void;
    } | null>(null),
    [returnToCanvas, setReturnToCanvas] = useState(false),
    [entryPreset, setEntryPreset] = useState<{
      room: string;
      place: string;
      zoneId: string;
      zoneName: string;
    } | null>(null),
    [query, setQuery] = useState(""),
    [locationFilter, setLocationFilter] = useState(allItemLocations),
    [tag, setTag] = useState("全部"),
    [spaceMode, setSpaceMode] = useState<"rooms" | "tags">("rooms"),
    [alertType, setAlert] = useState("all"),
    [notice, toast] = useState(""),
    [barcode, setBarcode] = useState(""),
    [scanError, scanErr] = useState(""),
    [scanBusy, setScanBusy] = useState(false),
    [photo, setPhoto] = useState<{ base64: string; mime: string } | null>(null),
    [recognizing, setRecognizing] = useState(false),
    [aiErr, aiError] = useState(""),
    [returnAI, backAI] = useState(false),
    [returnScan, backScan] = useState(false),
    [returnServices, backServices] = useState(false),
    [availableUpdate, setAvailableUpdate] = useState<ReleaseInfo | null>(null),
    [startupUpdate, setStartupUpdate] = useState(false),
    [shownModal, setShownModal] = useState<Modal>(null),
    [modalKbInset, setModalKbInset] = useState(0),
    [shownNotice, setShownNotice] = useState("");
  const pagerRef = useRef<TabPagerHandle>(null),
    homeScrollRef = useRef<ScrollView>(null),
    itemsScrollRef = useRef<ScrollView>(null),
    spacesScrollRef = useRef<ScrollView>(null),
    settingsScrollRef = useRef<ScrollView>(null),
    alertsScrollRef = useRef<ScrollView>(null),
    searchInputRef = useRef<TextInput>(null),
    searchFocusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    autoCheckRanRef = useRef(false),
    symptomMappingSessionRef = useRef(0),
    writes = useRef(Promise.resolve()),
    notifs = useRef(Promise.resolve()),
    aiSession = useRef(0),
    recognizingRef = useRef(false),
    scanSession = useRef(0),
    scanBusyRef = useRef(false),
    closeRef = useRef<() => void>(() => {}),
    modalBackRef = useRef<(() => void) | null>(null),
    goRef = useRef<
      (t: Tab, opts?: { keepFilter?: boolean; focusSearch?: boolean }) => void
    >(() => {});
  const alertsX = useRef(new Animated.Value(0)).current,
    pagerOpacity = useRef(new Animated.Value(1)).current,
    modalAnim = useRef(new Animated.Value(0)).current,
    sheetDragY = useRef(new Animated.Value(0)).current,
    toastAnim = useRef(new Animated.Value(0)).current;
  const itemsRef = useRef(items),
    draftRef = useRef(draft),
    settingsRef = useRef(s),
    remoteBackupRef = useRef(remoteBackup),
    tabRef = useRef(tab),
    mainTabRef = useRef<MainTab>("home"),
    shownAlertsRef = useRef(shownAlerts),
    purchaseStepRef = useRef(purchaseStep),
    modalRef = useRef(modal),
    spaceDrillRef = useRef(spaceDrill),
    canvasTargetRef = useRef(canvasTarget),
    entryPresetRef = useRef(entryPreset),
    noticeRef = useRef(notice),
    frameRef = useRef(frame);
  itemsRef.current = items;
  draftRef.current = draft;
  settingsRef.current = s;
  remoteBackupRef.current = remoteBackup;
  tabRef.current = tab;
  shownAlertsRef.current = shownAlerts;
  purchaseStepRef.current = purchaseStep;
  modalRef.current = modal;
  spaceDrillRef.current = spaceDrill;
  canvasTargetRef.current = canvasTarget;
  entryPresetRef.current = entryPreset;
  noticeRef.current = notice;
  frameRef.current = frame;
  const [timeTick, setTimeTick] = useState(() => localDate() + ":" + dayPeriod());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setTimeTick(localDate(now) + ":" + dayPeriod(now));
      const nextHour = [5, 11, 18, 24].find((h) => now.getHours() < h) ?? 24;
      const boundary = new Date(now);
      boundary.setHours(nextHour, 0, 0, 0);
      timer = setTimeout(refresh, Math.max(1000, +boundary - Date.now() + 200));
    }
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      sub.remove();
      clearTimeout(timer);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (searchFocusTimerRef.current) clearTimeout(searchFocusTimerRef.current);
    };
  }, []);
  const message = useCallback((msg: string) => {
    toast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => toast(""), 3600);
  }, []);
  const runSerialized = useCallback(
    <T,>(fn: () => Promise<T>): Promise<T> => {
      const task = writes.current.then(fn);
      writes.current = task.then(
        () => undefined,
        () => undefined,
      );
      return task;
    },
    [],
  );
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const [dbData, settings, backupConfig, storedSymptomMappings] = await Promise.all([
          loadAllData(),
          readSettings(),
          readRemoteBackupConfig().catch(() => defaultRemoteBackupConfig),
          getMeta(symptomMappingsKey),
        ]);
        if (live) {
          setItems(dbData.items);
          setSpaces(dbData.spaces);
          setPresetTags(dbData.presetTags);
          setUnitLayouts(dbData.unitLayouts);
          setRemoteBackup(backupConfig);
          setSymptomMappings(parseSymptomMappings(storedSymptomMappings));
          if (settings) {
            try {
              setS(sanitizeSettings(JSON.parse(settings)));
            } catch {
              setS(defaults);
            }
          }
          setReady(true);
        }
      } catch (e) {
        if (live) {
          setInitError(
            e instanceof Error && e.message ? e.message : "读取本机数据失败",
          );
        }
      }
    }
    load();
    return () => {
      live = false;
    };
  }, [retry]);
  useEffect(() => {
    if (!ready) return;
    void getRemoteBackupStatus().catch(() => {});
    function backupOnOpen() {
      void requestRemoteBackup(remoteBackupRef.current, true, () =>
        runSerialized(loadBackupSnapshot),
      ).catch(() => {});
    }
    if (AppState.currentState === "active") backupOnOpen();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") backupOnOpen();
    });
    return () => listener.remove();
  }, [ready, runSerialized]);
  useEffect(() => {
    if (!ready || autoCheckRanRef.current) return;
    autoCheckRanRef.current = true;
    void cleanupOldApks();
    if (!settingsRef.current.autoUpdate) return;
    let alive = true;
    const timer = setTimeout(() => {
      void checkForUpdate()
        .then((info) => {
          if (!alive) return;
          setAvailableUpdate(info);
          const curS = settingsRef.current;
          if (
            info.hasUpdate &&
            curS.autoUpdate &&
            curS.skippedVersion !== info.latestVersion &&
            !modalRef.current &&
            !purchaseStepRef.current
          ) {
            setStartupUpdate(true);
            setModal("update");
          }
        })
        .catch(() => {
          // Silent background update check ignores network errors.
        });
    }, 1500);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [ready]);
  useEffect(() => {
    if (!ready) return;
    writes.current = writes.current
      .then(() => writeSettings(JSON.stringify(s)))
      .catch(() => message("配置保存失败，请检查设备存储空间"));
  }, [s, ready]);
  useEffect(() => {
    if (!ready) return;
    notifs.current = notifs.current
      .then(() => schedule(items, s.days, s.notify))
      .catch(() => message("系统提醒登记失败，请检查通知权限"));
  }, [items, s.days, s.notify, ready]);
  useEffect(() => {
    if (modal) {
      const wasClosed = !shownModal;
      setShownModal(modal);
      sheetDragY.setValue(0);
      if (wasClosed) {
        modalAnim.setValue(0);
        Animated.timing(modalAnim, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      } else {
        modalAnim.setValue(1);
      }
    } else if (shownModal) {
      const isScanner = shownModal === "scan";
      Animated.timing(modalAnim, {
        toValue: 0,
        duration: isScanner ? 180 : 100,
        easing: isScanner ? Easing.in(Easing.quad) : Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && !modalRef.current) {
          setShownModal(null);
          setModalKbInset(0);
          sheetDragY.setValue(0);
        }
      });
    }
  }, [modal]);
  useEffect(() => {
    if (notice) {
      setShownNotice(notice);
      toastAnim.setValue(0);
      Animated.timing(toastAnim, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (shownNotice) {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && !noticeRef.current) setShownNotice("");
      });
    }
  }, [notice]);
  useEffect(() => {
    if (tab === "alerts") {
      const wasHidden = !shownAlertsRef.current;
      setShownAlerts(true);
      if (wasHidden) {
        alertsX.setValue(frameRef.current);
      }
      Animated.timing(alertsX, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (shownAlertsRef.current) {
      // Slide out from current offset so swipe dismissal finishes smoothly without snapping back.
      Animated.timing(alertsX, {
        toValue: frameRef.current,
        duration: 190,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && tabRef.current !== "alerts") {
          setShownAlerts(false);
        }
      });
    }
  }, [tab]);
  const close = useCallback(() => {
    if (recognizingRef.current) return;
    aiSession.current++;
    scanSession.current++;
    scanBusyRef.current = false;
    setScanBusy(false);
    void cancelActiveDownload();
    Keyboard.dismiss();
    backAI(false);
    backScan(false);
    backServices(false);
    setReturnToCanvas(false);
    setModalKbInset(0);
    setModal(null);
    setDraftPlacement(null);
    setEntryPreset(null);
    aiError("");
  }, []);
  const scrollTop = useCallback((t: MainTab, animated = false) => {
    const map: Record<MainTab, RefObject<ScrollView | null>> = {
      home: homeScrollRef,
      items: itemsScrollRef,
      spaces: spacesScrollRef,
      settings: settingsScrollRef,
    };
    map[t].current?.scrollTo({ y: 0, animated });
  }, []);
  const go = useCallback(
    (t: Tab, opts?: { keepFilter?: boolean; focusSearch?: boolean }) => {
      if (recognizingRef.current) return;
      close();
      setPurchaseStep(null);
      if (t !== "alerts") {
        setSpaceDrill(null);
      }
      if (searchFocusTimerRef.current) {
        clearTimeout(searchFocusTimerRef.current);
        searchFocusTimerRef.current = null;
      }
      if (t !== "items") {
        Keyboard.dismiss();
      }
      if (t === "alerts") {
        tabRef.current = "alerts";
        tabTo("alerts");
        alertsScrollRef.current?.scrollTo({ y: 0, animated: false });
        return;
      }
      const idx = mainTabs.indexOf(t);
      if (idx === -1) return;
      const prevTab = tabRef.current;
      const wasAlerts = prevTab === "alerts";
      if (!wasAlerts && prevTab === t && !opts?.focusSearch) {
        scrollTop(t, true);
      } else {
        tabRef.current = t;
        mainTabRef.current = t;
        setMainIndex(idx);
        tabTo(t);
        pagerRef.current?.setPageWithoutAnimation(idx);
        if (!wasAlerts && prevTab !== t) {
          pagerOpacity.stopAnimation();
          pagerOpacity.setValue(0.84);
          Animated.timing(pagerOpacity, {
            toValue: 1,
            duration: 120,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }).start();
        }
      }
      if (t === "items" && !opts?.keepFilter) {
        setLocationFilter(allItemLocations);
        setTag("全部");
        setQuery("");
        scrollTop("items", false);
      }
      if (opts?.focusSearch) {
        searchFocusTimerRef.current = setTimeout(() => {
          searchFocusTimerRef.current = null;
          searchInputRef.current?.focus();
        }, 60);
      }
    },
    [close, scrollTop],
  );
  const handlePageSelected = useCallback((index: number) => {
    const next = mainTabs[index];
    if (!next) return;
    if (next !== "items") {
      Keyboard.dismiss();
    }
    mainTabRef.current = next;
    setMainIndex(index);
    if (tabRef.current === "alerts" || tabRef.current === next) return;
    tabRef.current = next;
    tabTo(next);
  }, []);
  let modalBack: (() => void) | undefined;
  let modalBackLabel = "";
  if (
    (shownModal === "configAI" || shownModal === "barcode") &&
    returnServices
  ) {
    modalBack = () => {
      Keyboard.dismiss();
      backServices(false);
      setModal("services");
    };
    modalBackLabel = "返回云端与识别服务";
  } else if (shownModal === "configAI" && returnAI) {
    modalBack = () => {
      Keyboard.dismiss();
      backAI(false);
      setModal("ai");
    };
    modalBackLabel = "返回 AI 识物";
  } else if (shownModal === "configAI" && returnToCanvas) {
    modalBack = close;
    modalBackLabel = "返回布局编辑";
  } else if (shownModal === "barcode" && returnScan) {
    modalBack = () => {
      Keyboard.dismiss();
      backScan(false);
      setModal("scan");
    };
    modalBackLabel = "返回扫描条形码";
  }
  closeRef.current = close;
  modalBackRef.current = modalBack || null;
  goRef.current = go;
  const resetAlertsSwipe = () => {
    Animated.spring(alertsX, {
      toValue: 0,
      tension: 210,
      friction: 24,
      useNativeDriver: true,
    }).start();
  };
  const resetSheet = () => {
    Animated.spring(sheetDragY, {
      toValue: 0,
      tension: 220,
      friction: 22,
      useNativeDriver: true,
    }).start();
  };
  const alertsSwipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) =>
        !modalRef.current &&
        tabRef.current === "alerts" &&
        g.dx > 12 &&
        g.dx > Math.abs(g.dy) * 1.35,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        alertsX.setValue(Math.max(0, g.dx));
      },
      onPanResponderRelease: (_e, g) => {
        const thresh = Math.min(84, frameRef.current * 0.25);
        if (g.dx >= thresh || (g.dx > 24 && g.vx > 0.4)) {
          goRef.current(mainTabRef.current);
        } else {
          resetAlertsSwipe();
        }
      },
      onPanResponderTerminate: () => {
        resetAlertsSwipe();
      },
    }),
  ).current;
  const nativeSheetPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) =>
        Boolean(modalRef.current) &&
        !recognizingRef.current &&
        g.dy > 6 &&
        Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        sheetDragY.setValue(Math.max(0, g.dy));
      },
      onPanResponderRelease: (_e, g) => {
        if (
          !recognizingRef.current &&
          (g.dy > 68 || (g.dy > 28 && g.vy > 0.4))
        ) {
          closeRef.current();
        } else {
          resetSheet();
        }
      },
      onPanResponderTerminate: () => {
        resetSheet();
      },
    }),
  ).current;
  const backPurchase = useCallback(() => {
    Keyboard.dismiss();
    setPurchaseStep((step) => step === "edit" ? null : "edit");
  }, []);
  useEffect(() => {
    const back = () => {
      if (canvasTargetRef.current && !returnToCanvas) {
        Keyboard.dismiss();
        setCanvasTarget(null);
        return true;
      }
      if (modal) {
        if (recognizingRef.current) return true;
        if (modalBackRef.current) modalBackRef.current();
        else close();
        return true;
      }
      if (purchaseStep) {
        backPurchase();
        return true;
      }
      if (tab === "spaces" && spaceDrillRef.current) {
        const cur = spaceDrillRef.current;
        if (cur.unit !== undefined) {
          setSpaceDrill({ room: cur.room });
        } else {
          setSpaceDrill(null);
        }
        return true;
      }
      if (tab === "alerts") {
        go(mainTabRef.current);
        return true;
      }
      if (tab !== "home") {
        go("home");
        return true;
      }
      return false;
    };
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  }, [modal, purchaseStep, tab, close, go, backPurchase, returnToCanvas]);
  const liveItems = useMemo(
      () => items.filter((i) => !i.deleted).sort((a, b) => b.updated - a.updated),
      [items],
    ),
    current = useMemo(
      () => items.find((i) => i.id === selected),
      [items, selected],
    );
  const expiry = useMemo(
      () =>
        liveItems
          .filter((i) => dueSoon(i, s.days))
          .sort((a, b) => a.expiry.localeCompare(b.expiry)),
      [liveItems, s.days],
    ),
    low = useMemo(() => liveItems.filter(needsStock), [liveItems]);
  const liveLayouts = useMemo(
    () => unitLayouts.filter((l) => !l.deleted),
    [unitLayouts],
  );
  const pendingPlacementItems = useMemo(
    () => liveItems.filter((item) => item.pendingLocation),
    [liveItems],
  );
  const placedItems = useMemo(
    () => liveItems.filter((item) => !item.pendingLocation),
    [liveItems],
  );
  const layoutByUnitKey = useMemo(
    () => new Map(liveLayouts.map((l) => [unitKey(l.room, l.name), l])),
    [liveLayouts],
  );
  const spacePlaces = useMemo(() => spacesToMap(spaces), [spaces]);
  const configuredRooms = useMemo(
    () => Object.keys(spacePlaces),
    [spacePlaces],
  );
  const defaultRoom = configuredRooms[0] || "厨房";
  const unitsByRoom = useMemo(() => {
    const units = new Map(
      Object.entries(spacePlaces).map(([room, places]) => [room, new Set(places)]),
    );
    function addUnit(room: string, unit: string) {
      const existing = units.get(room);
      if (existing) existing.add(unit);
      else units.set(room, new Set([unit]));
    }
    for (const layout of liveLayouts) addUnit(layout.room, layout.name);
    for (const item of placedItems) addUnit(item.room, item.place.trim());
    return units;
  }, [spacePlaces, liveLayouts, placedItems]);
  const allRooms = useMemo(() => [...unitsByRoom.keys()], [unitsByRoom]);
  const placementCatalog = useMemo(
    () => buildPlacementCatalog(unitsByRoom, liveLayouts, placedItems),
    [unitsByRoom, liveLayouts, placedItems],
  );
  const recognitionPlacementCatalog =
    !entryPreset && placementCatalog.entries.length ? placementCatalog : undefined;
  const filterRoom = locationFilter.room;
  const filterUnit = locationFilter.unit;
  const filterUnits = useMemo(() => {
    const available = filterRoom === null ? undefined : unitsByRoom.get(filterRoom);
    if (!available) return [];
    const units = [...available].filter(Boolean);
    if (available.has("") || filterUnit === "") units.push("");
    return units;
  }, [unitsByRoom, filterRoom, filterUnit]);
  useEffect(() => {
    setLocationFilter((current) => {
      if (current.room === null) return current;
      const units = unitsByRoom.get(current.room);
      if (!units) return allItemLocations;
      if (current.unit && !units.has(current.unit)) return { ...current, unit: null };
      return current;
    });
  }, [unitsByRoom]);
  const roomCounts = useMemo(
    () =>
      placedItems.reduce<Record<string, number>>((acc, item) => {
        acc[item.room] = (acc[item.room] || 0) + 1;
        return acc;
      }, {}),
    [placedItems],
  );
  const tagStats = useMemo(() => {
    const map = new Map<string, { count: number; qty: number }>();
    for (const item of liveItems) {
      for (const t of getItemTags(item)) {
        const cur = map.get(t) || { count: 0, qty: 0 };
        cur.count += 1;
        cur.qty += item.quantity;
        map.set(t, cur);
      }
    }
    return map;
  }, [liveItems]);
  const usedTags = useMemo(
    () =>
      [...tagStats.entries()]
        .sort(
          (a, b) =>
            b[1].count - a[1].count ||
            b[1].qty - a[1].qty ||
            a[0].localeCompare(b[0], "zh-CN"),
        )
        .map(([t]) => t),
    [tagStats],
  );
  const presetTagList = useMemo(
    () => presetTagsToList(presetTags),
    [presetTags],
  );
  const allTags = useMemo(
    () => normalizeTags([...usedTags, ...presetTagList]),
    [usedTags, presetTagList],
  );
  const taggedItemCount = useMemo(
    () => liveItems.filter((i) => getItemTags(i).length > 0).length,
    [liveItems],
  );
  const itemTagSets = useMemo(
    () => liveItems.map((i) => getItemTags(i)),
    [liveItems],
  );
  const period = useMemo(() => dayPeriod(), [timeTick]);
  function save(item: Item) {
    const dirtyItem: Item = { ...item, dirty: true };
    setItems((prev) => [
      ...prev.filter((i) => i.id !== dirtyItem.id),
      dirtyItem,
    ]);
    writes.current = writes.current
      .then(() => upsertItem(dirtyItem))
      .catch(() => message("本机保存失败，请检查设备存储空间"));
  }
  const detail = useCallback((item: Item) => {
    if (recognizingRef.current) return;
    select(item.id);
    setModal("detail");
  }, []);
  const editItem = useCallback((item: Item) => {
    if (recognizingRef.current) return;
    const origin = item.pendingLocation;
    setDraftPlacement(null);
    setDraft(
      origin
        ? { ...item, room: origin.room, place: origin.place, zoneId: "", zoneName: "" }
        : item,
    );
    setModal("edit");
  }, []);
  function action(type: Action) {
    if (recognizingRef.current) return;
    const preset = entryPresetRef.current;
    if (type === "edit") {
      setDraftPlacement(null);
      setDraft(
        preset ? newItem(preset.room, preset) : newItem(defaultRoom),
      );
      setModal("edit");
    } else if (type === "scan") {
      scanSession.current++;
      scanBusyRef.current = false;
      setScanBusy(false);
      setBarcode("");
      scanErr("");
      backScan(false);
      setModal("scan");
    } else {
      setPhoto(null);
      aiError("");
      setModal("ai");
    }
  }
  async function onCode(raw: string) {
    const code = raw.trim();
    if (!code || code.length > 512) {
      scanErr("请输入包装上的完整条码或二维码内容");
      return;
    }
    if (scanBusyRef.current || modalRef.current !== "scan") return;
    const preset = entryPresetRef.current;
    const { existing, elsewhere } = findBarcodeStock(
      itemsRef.current,
      code,
      preset,
    );
    if (existing) {
      detail(existing);
      message("已找到此商品，可直接增加库存");
      return;
    }
    const baseDraft = preset
      ? newItem(preset.room, preset)
      : newItem(defaultRoom);
    if (elsewhere) {
      setDraftPlacement(null);
      setDraft({
        ...baseDraft,
        barcode: code,
        name: elsewhere.name,
        unit: elsewhere.unit,
        kind: elsewhere.kind,
        icon: elsewhere.icon,
        imageAssetId: elsewhere.imageAssetId,
        imageUrl: elsewhere.imageUrl,
      });
      setModal("edit");
      message("已填入商品信息，请核对存放位置和数量");
      return;
    }
    const isProductCode =
      /^\d{8,14}$/.test(code) || /^[A-Za-z0-9\-]{6,32}$/.test(code);
    if (!isProductCode) {
      setDraftPlacement(null);
      setDraft({ ...baseDraft, barcode: code });
      setModal("edit");
      message("已识别二维码，请补充物品信息");
      return;
    }
    const token = ++scanSession.current;
    scanBusyRef.current = true;
    setScanBusy(true);
    setBarcode(code);
    scanErr("");
    try {
      const { product, warning } = await lookupBarcode(
        code,
        settingsRef.current,
      );
      if (token !== scanSession.current) return;
      if (product) {
        setDraftPlacement(null);
        setDraft({
          ...baseDraft,
          barcode: code,
          name: product.name,
          unit: product.unit,
          imageUrl: product.image || "",
          imageAssetId: "",
        });
        setModal("edit");
        message(`已从${product.source}匹配商品，请补充保质期`);
      } else {
        setDraftPlacement(null);
        setDraft({ ...baseDraft, barcode: code });
        setModal("edit");
        message(
          warning
            ? `${warning}，请手动补充物品信息`
            : "未在通用库查到此条码，请手动补充",
        );
      }
    } finally {
      if (token === scanSession.current) {
        scanBusyRef.current = false;
        setScanBusy(false);
      }
    }
  }
  const alertPage = useCallback(
    (f: string) => {
      go("alerts");
      setAlert(f);
    },
    [go],
  );
  const goHome = useCallback(() => go("home"), [go]);
  const goItems = useCallback(() => go("items"), [go]);
  const goSpaces = useCallback(() => {
    setSpaceMode("rooms");
    go("spaces");
  }, [go]);
  const openRoomUnits = useCallback((r: string) => {
    setSpaceDrill({ room: r });
  }, []);
  const openPendingPlacement = useCallback(() => {
    setSpaceMode("rooms");
    go("spaces");
    setSpaceDrill({ room: PENDING_PLACEMENT_ROOM, pending: true });
  }, [go]);
  const openUnitFromDetail = useCallback(
    (r: string, unitName: string, zoneId?: string) => {
      close();
      go("spaces");
      setSpaceDrill({ room: r, unit: unitName, zoneId });
    },
    [close, go],
  );
  const startEntryInUnit = useCallback(
    (
      r: string,
      unitName: string,
      zone?: { zoneId: string; zoneName: string },
    ) => {
      setEntryPreset({
        room: r,
        place: unitName,
        zoneId: zone?.zoneId || "",
        zoneName: zone?.zoneName || "",
      });
      setModal("add");
    },
    [],
  );
  const openRoomItems = useCallback(
    (r: string) => {
      setLocationFilter({ room: r, unit: null });
      setTag("全部");
      setQuery("");
      scrollTop("items", false);
      go("items", { keepFilter: true });
    },
    [go, scrollTop],
  );
  const openTagItems = useCallback(
    (t: string) => {
      setLocationFilter(allItemLocations);
      setTag(t);
      setQuery("");
      scrollTop("items", false);
      go("items", { keepFilter: true });
    },
    [go, scrollTop],
  );
  const selectFilterRoom = useCallback((room: string | null) => {
    setLocationFilter((current) =>
      current.room === room ? current : { room, unit: null },
    );
  }, []);
  const selectFilterUnit = useCallback((unit: string | null) => {
    setLocationFilter((current) => ({ ...current, unit }));
  }, []);
  const toggleNotify = useCallback(async () => {
    const curS = settingsRef.current;
    if (curS.notify) {
      setS((prev) => ({ ...prev, notify: false }));
      return;
    }
    try {
      await askNotifications();
      setS((prev) => ({ ...prev, notify: true }));
      message("已开启本地通知");
    } catch (e) {
      message(e instanceof Error ? e.message : "无法启用通知");
    }
  }, [message]);
  async function choosePhoto(camera: boolean) {
    if (recognizingRef.current) return;
    const token = aiSession.current;
    try {
      aiError("");
      const p = await pickPhoto(camera);
      if (p && token === aiSession.current && !recognizingRef.current) {
        setPhoto(p);
      }
    } catch (e) {
      if (token === aiSession.current && !recognizingRef.current) {
        aiError(e instanceof Error ? e.message : "读取图片失败");
      }
    }
  }
  async function recognize() {
    if (!photo || recognizingRef.current || modalRef.current !== "ai") return;
    recognizingRef.current = true;
    setRecognizing(true);
    aiError("");
    try {
      const preset = entryPreset;
      const o = await identify(photo, s, allTags, {
        placementCatalog: recognitionPlacementCatalog,
      });
      const baseDraft = preset
        ? newItem(preset.room, preset)
        : newItem(defaultRoom);
      const topExisting = !preset
        ? o.placements.find((p) => !p.isNewPlace)
        : undefined;
      setDraft({
        ...baseDraft,
        ...(topExisting
          ? {
              room: topExisting.room,
              place: topExisting.place,
              zoneId: topExisting.place ? topExisting.zoneId : "",
              zoneName: topExisting.place ? topExisting.zoneName : "",
            }
          : {}),
        name: o.name,
        unit: o.unit,
        expiry: validDate(o.expiry) ? o.expiry : "",
        tags: o.tags,
        note: o.note,
      });
      setDraftPlacement(
        o.placements.length
          ? {
              suggestions: o.placements,
              fallbackRoom: topExisting ? defaultRoom : undefined,
            }
          : null,
      );
      setModal("edit");
      message(
        topExisting
          ? "识别完成，已按推荐填入位置，请核对后保存"
          : "识别完成，请核对后保存",
      );
    } catch (e) {
      aiError(e instanceof Error ? e.message : "识别失败，请检查服务连接");
    } finally {
      recognizingRef.current = false;
      setRecognizing(false);
    }
  }
  const openConfig = useCallback(
    (m: SettingsPanel) => {
      if (recognizingRef.current) return;
      backAI(false);
      backScan(false);
      backServices(false);
      setReturnToCanvas(false);
      if (m === "update") setStartupUpdate(false);
      if (m === "symptomMappings") {
        setSymptomMappingSession(++symptomMappingSessionRef.current);
      }
      setModal(m);
    },
    [],
  );
  const navs = [
    { id: "home", label: "总览", icon: House },
    { id: "items", label: "物品", icon: Boxes },
    { id: "add", label: "添加物品", icon: Plus },
    { id: "spaces", label: "空间", icon: LayoutGrid },
    { id: "settings", label: "设置", icon: SlidersHorizontal },
  ];
  const frameStyle = {
    flex: 1,
    width: "100%" as const,
    maxWidth: 496,
    alignSelf: "center" as const,
    backgroundColor: C.paper,
    overflow: "hidden" as const,
  };
  if (!ready) {
    if (!initError) {
      return null;
    }

    return (
      <View style={frameStyle} onLayout={onStartupLayout}>
        <View style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
          <T color={C.red}>{initError}</T>
          <Primary
            label="重新读取"
            onPress={() => {
              setInitError("");
              setRetry((x) => x + 1);
            }}
          />
        </View>
      </View>
    );
  }

  const aiConfigured = hasAIConfig(s);
  const finishServiceEdit = () => {
    if (returnServices) {
      Keyboard.dismiss();
      backServices(false);
      setModal("services");
    } else {
      close();
    }
  };

  return (
    <View style={frameStyle}>
      <View
        aria-hidden={!!purchaseStep}
        importantForAccessibility={purchaseStep ? "no-hide-descendants" : "auto"}
        style={[
          between,
          {
            paddingHorizontal: 20,
            paddingTop: 13,
            paddingBottom: 12,
            backgroundColor: C.paper,
          },
        ]}
      >
        <Btn
          label="屋簿首页"
          onPress={goHome}
          style={[row, { gap: 9 }]}
        >
          <BrandMark />
          <T size={28} w="900" style={{ letterSpacing: -1.6 }}>
            屋簿
          </T>
          <View
            style={{
              height: 15,
              width: 1,
              backgroundColor: "#b5b9ab",
              marginHorizontal: 1,
            }}
          />
          <T size={12} w="800" style={{ letterSpacing: 1.3 }}>
            WUBU
          </T>
        </Btn>
        <View style={[row, { gap: 8 }]}>
          <Circle
            label="搜索物品"
            onPress={() => go("items", { focusSearch: true })}
          >
            <Search size={18} color={C.ink} />
          </Circle>
          <View>
            <Circle label="查看提醒" onPress={() => alertPage("all")}>
              <Bell size={18} color={C.ink} />
            </Circle>
            {expiry.length + low.length > 0 && (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: 4,
                  right: 6,
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: "#d57557",
                  borderWidth: 1,
                  borderColor: C.paper,
                }}
              />
            )}
          </View>
        </View>
      </View>
      <View
        aria-hidden={!!purchaseStep}
        importantForAccessibility={purchaseStep ? "no-hide-descendants" : "auto"}
        style={{ flex: 1, overflow: "hidden" }}
      >
        <Animated.View style={{ flex: 1, opacity: pagerOpacity }}>
          <TabPager
            ref={pagerRef}
            page={mainIndex}
            scrollEnabled={
              !modal && tab !== "alerts" && !spaceDrill && !canvasTarget
            }
            onPageSelected={handlePageSelected}
          >
          <ScrollView
            ref={homeScrollRef}
            onContentSizeChange={(width, height) => {
              if (width > 0 && height > 0) onStartupLayout?.();
            }}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={tabScrollStyle}
            contentContainerStyle={tabScrollContent}
          >
            <Home
              items={liveItems}
              days={s.days}
              width={frame}
              period={period}
              onAlert={alertPage}
              onItem={detail}
              allItems={goItems}
              allRooms={goSpaces}
            />
          </ScrollView>
          <ItemsTab
            items={liveItems}
            days={s.days}
            allRooms={allRooms}
            units={filterUnits}
            availableTags={usedTags}
            room={filterRoom}
            unit={filterUnit}
            tag={tag}
            query={query}
            symptomMappings={symptomMappings}
            onRoom={selectFilterRoom}
            onUnit={selectFilterUnit}
            onTag={setTag}
            onQuery={setQuery}
            onItem={detail}
            searchInputRef={searchInputRef}
            scrollRef={itemsScrollRef}
          />
          <SpacesTab
            allRooms={allRooms}
            items={placedItems}
            frame={frame}
            mode={spaceMode}
            onMode={setSpaceMode}
            usedTags={usedTags}
            tagStats={tagStats}
            onOpenRoom={openRoomUnits}
            pendingCount={pendingPlacementItems.length}
            onOpenPendingPlacement={openPendingPlacement}
            onOpenTag={openTagItems}
            onManageTags={() => openConfig("tags")}
            scrollRef={spacesScrollRef}
          />
          <ScrollView
            ref={settingsScrollRef}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={tabScrollStyle}
            contentContainerStyle={tabScrollContent}
          >
            <View style={[between, { marginVertical: 12, marginBottom: 20 }]}>
              <T size={27} w="900">
                {titleMap.settings}
              </T>
            </View>
            <SettingsPage
              s={s}
              spacePlaces={spacePlaces}
              unitLayoutCount={liveLayouts.length}
              count={liveItems.length}
              tagCount={allTags.length}
              taggedItemCount={taggedItemCount}
              symptomMappingCount={symptomMappings.length}
              open={openConfig}
              availableUpdate={availableUpdate}
              toggle={toggleNotify}
            />
          </ScrollView>
        </TabPager>
        </Animated.View>
        {tab === "spaces" && spaceDrill && (() => {
          const drillRoom = spaceDrill.room;
          const roomUnits = Array.from(unitsByRoom.get(drillRoom) ?? []).filter(Boolean);
          return (
            <View
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: C.paper,
              }}
            >
              {spaceDrill.pending ? (
                <PendingPlacementView
                  items={pendingPlacementItems}
                  days={s.days}
                  onBack={() => setSpaceDrill(null)}
                  onPlaceItem={editItem}
                />
              ) : spaceDrill.unit === undefined ? (
                <RoomUnitsView
                  room={drillRoom}
                  units={roomUnits}
                  items={placedItems}
                  unitLayouts={liveLayouts}
                  days={s.days}
                  frame={frame}
                  onBack={() => setSpaceDrill(null)}
                  onOpenAllRoomItems={() => openRoomItems(drillRoom)}
                  onOpenUnit={(unitName) =>
                    setSpaceDrill({ room: drillRoom, unit: unitName })
                  }
                  onOpenUnitEditor={(unitName, openTemplates) =>
                    setCanvasTarget({
                      room: drillRoom,
                      unit: unitName,
                      openTemplates,
                    })
                  }
                  onAddUnit={async (unitName, openLayout) => {
                    const res = await runSerialized(() =>
                      addUnitToSpace(drillRoom, unitName),
                    );
                    setItems(res.items);
                    setSpaces(res.spaces);
                    setUnitLayouts(res.unitLayouts);
                    const currentRoom = spaceDrillRef.current;
                    if (
                      openLayout &&
                      tabRef.current === "spaces" &&
                      currentRoom?.room === drillRoom &&
                      currentRoom.unit === undefined &&
                      !currentRoom.pending
                    ) {
                      setCanvasTarget({
                        room: drillRoom,
                        unit: unitName,
                        openTemplates: true,
                      });
                    } else {
                      message("单元已添加");
                    }
                  }}
                />
              ) : (
                <UnitDetailView
                  room={drillRoom}
                  unitName={spaceDrill.unit}
                  existingNames={roomUnits}
                  allRooms={allRooms}
                  spacePlaces={spacePlaces}
                  allUnitLayouts={liveLayouts}
                  layoutRecord={layoutByUnitKey.get(
                    unitKey(drillRoom, spaceDrill.unit),
                  )}
                  items={placedItems}
                  days={s.days}
                  frame={frame}
                  initialZoneId={spaceDrill.zoneId}
                  onBack={() => setSpaceDrill({ room: drillRoom })}
                  onOpenEditor={(openTemplates) =>
                    setCanvasTarget({
                      room: drillRoom,
                      unit: spaceDrill.unit || "",
                      openTemplates,
                    })
                  }
                  onRenameUnit={(nextName) => {
                    const oldName = spaceDrill.unit || "";
                    writes.current = writes.current
                      .then(() =>
                        renameUnitInSpace(drillRoom, oldName, nextName),
                      )
                      .then((res) => {
                        setItems(res.items);
                        setSpaces(res.spaces);
                        setUnitLayouts(res.unitLayouts);
                        setLocationFilter((current) =>
                          current.room === drillRoom && current.unit === oldName
                            ? { ...current, unit: nextName }
                            : current,
                        );
                        setSpaceDrill((cur) =>
                          cur && cur.room === drillRoom && cur.unit === oldName
                            ? { ...cur, unit: nextName }
                            : cur,
                        );
                        message("单元已重命名");
                      })
                      .catch(() => message("重命名失败，请检查设备存储空间"));
                  }}
                  onQuickAdd={(zone) =>
                    startEntryInUnit(drillRoom, spaceDrill.unit || "", zone)
                  }
                  onAssignZone={(it, zoneId, zoneName) => {
                    save({
                      ...it,
                      zoneId,
                      zoneName,
                      updated: Date.now(),
                    });
                    message(`已归入「${zoneName}」`);
                  }}
                  onSwapZones={async (zoneA, zoneB) => {
                    const unit = spaceDrill.unit || "";
                    const res = await runSerialized(() =>
                      swapZoneItems(drillRoom, unit, zoneA, zoneB),
                    );
                    setItems(res.items);
                    message(`已互换「${zoneA.name}」与「${zoneB.name}」的物品`);
                  }}
                  onMoveItems={async (source, target) => {
                    const unit = spaceDrill.unit || "";
                    const res = await runSerialized(() =>
                      moveGroupItems(
                        {
                          room: drillRoom,
                          place: unit,
                          zoneId: source.zoneId,
                        },
                        target,
                      ),
                    );
                    setItems(res.items);
                    setSpaces(res.spaces);
                    const loc = formatItemLocation({
                      room: target.room,
                      place: target.place,
                      zoneName: target.zoneName,
                    });
                    message(
                      res.movedCount > 0
                        ? `已将 ${res.movedCount} 种物品移至「${loc}」`
                        : "没有可搬移的物品",
                    );
                  }}
                  onItem={detail}
                />
              )}
            </View>
          );
        })()}
        {shownAlerts && (
          <Animated.View
            {...alertsSwipe.panHandlers}
            pointerEvents={tab === "alerts" ? "auto" : "none"}
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: C.paper,
              transform: [{ translateX: alertsX }],
            }}
          >
            <ScrollView
              ref={alertsScrollRef}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={tabScrollStyle}
              contentContainerStyle={tabScrollContent}
            >
              <View
                style={[between, { marginVertical: 12, marginBottom: 20 }]}
              >
                <T size={27} w="900">
                  {titleMap.alerts}
                </T>
                <Circle
                  label="返回首页"
                  onPress={() => go(mainTabRef.current)}
                >
                  <ArrowLeft size={17} />
                </Circle>
              </View>
              <View style={{ gap: 18 }}>
                <Primary label="生成采购清单" onPress={() => setPurchaseStep("edit")} />
                <View style={[row, { gap: 7 }]}>
                  {[
                    ["all", "全部"],
                    ["expiry", "即将到期"],
                    ["stock", "需要补货"],
                  ].map(([id, label]) => (
                    <Chip
                      key={id}
                      title={label}
                      active={alertType === id}
                      onPress={() => setAlert(id)}
                    />
                  ))}
                </View>
                {alertType !== "stock" && (
                  <View>
                    <H title={"即将到期 · " + expiry.length} />
                    <ItemList
                      items={expiry}
                      days={s.days}
                      onItem={detail}
                      empty={"未来 " + s.days + " 天没有到期物品"}
                    />
                  </View>
                )}
                {alertType !== "expiry" && (
                  <View>
                    <H title={"需要补货 · " + low.length} />
                    <ItemList
                      items={low}
                      days={s.days}
                      onItem={detail}
                      empty="所有物品的库存都高于补货线"
                    />
                  </View>
                )}
              </View>
            </ScrollView>
          </Animated.View>
        )}
      </View>
      <View
        aria-hidden={!!purchaseStep}
        importantForAccessibility={purchaseStep ? "no-hide-descendants" : "auto"}
        style={{
          ...row,
          backgroundColor: "#fbfaf5",
          borderTopWidth: 1.3,
          borderTopColor: C.line,
          paddingTop: 7,
          paddingBottom: 9,
          justifyContent: "space-around",
        }}
      >
        {navs.map((n) => {
          const active = n.id === tab,
            Icon = n.icon;
          return n.id === "add" ? (
            <Btn
              key={n.id}
              onPress={() => {
                if (!recognizingRef.current) setModal("add");
              }}
              label="添加物品"
              style={{
                ...box,
                width: 48,
                height: 43,
                borderRadius: 14,
                backgroundColor: C.yellow,
                borderBottomWidth: 3,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Plus size={27} strokeWidth={2.3} color={C.ink} />
            </Btn>
          ) : (
            <Btn
              key={n.id}
              onPress={() => go(n.id as Tab)}
              style={{
                width: "16%",
                gap: 2,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  width: 33,
                  height: 23,
                  justifyContent: "center",
                  alignItems: "center",
                  backgroundColor: active ? "#ffe693" : "transparent",
                  borderRadius: 8,
                }}
              >
                <Icon
                  size={20}
                  strokeWidth={active ? 2.3 : 1.7}
                  color={active ? C.ink : "#777c71"}
                />
              </View>
              <T
                size={10}
                w={active ? "800" : "500"}
                color={active ? C.ink : "#74796f"}
              >
                {n.label}
              </T>
            </Btn>
          );
        })}
      </View>
      {purchaseStep && (
        <PurchaseList
          inventory={liveItems}
          expiry={expiry}
          low={low}
          symptomMappings={symptomMappings}
          step={purchaseStep}
          onStep={setPurchaseStep}
          onBack={backPurchase}
        />
      )}
      {shownModal === "scan" && (
        <Animated.View
          accessibilityViewIsModal
          pointerEvents={modal === "scan" ? "auto" : "none"}
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 15,
            backgroundColor: "#0e100e",
            opacity: modalAnim,
          }}
        >
          <KeyboardLift style={{ flex: 1 }}>
            <Scanner
              onCode={(code) => void onCode(code)}
              onClose={close}
              busy={scanBusy}
              error={scanError}
              barcode={barcode}
              onBarcodeChange={(val) => {
                setBarcode(val);
                if (scanError) scanErr("");
              }}
              onSubmitManual={() => void onCode(barcode)}
              onOpenProvider={
                hasDomesticBarcodeConfig(s)
                  ? undefined
                  : () => {
                      scanSession.current++;
                      scanBusyRef.current = false;
                      setScanBusy(false);
                      backAI(false);
                      backServices(false);
                      backScan(true);
                      setModal("barcode");
                    }
              }
            />
          </KeyboardLift>
        </Animated.View>
      )}
      {!!shownModal && shownModal !== "scan" && (
        <KeyboardLift
          pointerEvents={modal ? "auto" : "none"}
          onKeyboardChange={setModalKbInset}
          style={{
            position: "absolute",
            inset: 0,
            zIndex: returnToCanvas && shownModal === "configAI" ? 30 : 10,
          }}
          contentStyle={{ justifyContent: "flex-end" }}
          backdrop={
            <Animated.View
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: "rgba(30,34,27,.4)",
                opacity: modalAnim,
              }}
            >
              <Pressable
                accessibilityLabel="关闭弹层"
                disabled={recognizing}
                onPress={close}
                style={{ flex: 1 }}
              />
            </Animated.View>
          }
        >
          <Animated.View
            accessibilityViewIsModal
            style={{
              maxHeight: modalKbInset > 0 ? "96%" : "90%",
              backgroundColor: C.paper,
              borderTopLeftRadius: 23,
              borderTopRightRadius: 23,
              borderTopWidth: 1.5,
              borderColor: C.ink,
              paddingBottom: 8,
              opacity: modalAnim,
              transform: [
                {
                  translateY: Animated.add(
                    modalAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [56, 0],
                    }),
                    sheetDragY,
                  ),
                },
              ],
            }}
          >
            <View {...nativeSheetPan.panHandlers}>
              <View
                style={{
                  height: 4,
                  width: 35,
                  backgroundColor: "#c4c6ba",
                  borderRadius: 2,
                  alignSelf: "center",
                  marginTop: 8,
                }}
              />
              <View
                style={[
                  between,
                  { paddingHorizontal: 20, paddingVertical: 13, gap: 10 },
                ]}
              >
                <View style={[row, { gap: 10, flex: 1, minWidth: 0 }]}>
                  {modalBack && (
                    <Circle label={modalBackLabel} size={31} onPress={modalBack}>
                      <ArrowLeft size={16} color={C.ink} />
                    </Circle>
                  )}
                  <T size={22} w="800" lines={1} style={{ flex: 1, minWidth: 0 }}>
                    {shownModal === "edit" && draft.pendingLocation
                      ? "物品归位"
                      : labels[shownModal]}
                  </T>
                </View>
                <Circle
                  label="关闭"
                  size={31}
                  onPress={close}
                  disabled={recognizing}
                >
                  <X size={16} />
                </Circle>
              </View>
            </View>
            <KeyboardAwareScrollView
              key={shownModal === "symptomMappings" ? symptomMappingSession : shownModal}
              keyboardInset={modalKbInset}
              extraScrollSpace={28}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, flexShrink: 1 }}
              contentContainerStyle={{
                paddingHorizontal: 20,
                paddingBottom: 24,
              }}
            >
              {shownModal === "add" && <QuickActions onAction={action} />}
              {shownModal === "edit" && (
                <Editor
                  key={draft.id}
                  item={draft}
                  availableRooms={allRooms}
                  spacePlaces={spacePlaces}
                  unitLayouts={liveLayouts}
                  availableTags={allTags}
                  placedItems={placedItems}
                  placementCatalog={placementCatalog}
                  initialPlacementSuggestions={draftPlacement?.suggestions}
                  initialPlacementFallbackRoom={draftPlacement?.fallbackRoom}
                  saving={savingPlacementId === draft.id}
                  onSuggestNote={
                    aiConfigured
                      ? (name, isMed, signal) =>
                          suggestItemNote(name, s, { isMedicine: isMed, signal })
                      : undefined
                  }
                  onSuggestPlacement={
                    aiConfigured
                      ? (input, signal) =>
                          suggestItemPlacement(input, placementCatalog, s, {
                            signal,
                          })
                      : undefined
                  }
                  onEditUnitLayout={(
                    targetRoom,
                    targetUnit,
                    openTemplates,
                    onLayoutChanged,
                  ) => {
                    Keyboard.dismiss();
                    setCanvasTarget({
                      room: targetRoom,
                      unit: targetUnit,
                      openTemplates,
                      onLayoutChanged,
                    });
                  }}
                  onSave={(i) => {
                    if (draft.pendingLocation) {
                      if (savingPlacementId) return;
                      setSavingPlacementId(i.id);
                      const placed = {
                        ...i,
                        updated: Math.max(i.updated, draft.updated + 1),
                        dirty: true,
                      };
                      void runSerialized(() => upsertItem(placed))
                        .then(() => {
                          setItems((prev) =>
                            prev.map((item) => item.id === placed.id ? placed : item),
                          );
                          if (modalRef.current === "edit" && draftRef.current.id === placed.id) {
                            close();
                          }
                          message("物品已归位");
                        })
                        .catch(() => message("归位保存失败，请重试"))
                        .finally(() => setSavingPlacementId(""));
                      return;
                    }
                    save(i);
                    close();
                    message("物品已保存");
                  }}
                />
              )}
              {shownModal === "detail" && current && (
                <Detail
                  item={current}
                  days={s.days}
                  unitLayout={
                    current.room && current.place
                      ? layoutByUnitKey.get(
                          unitKey(current.room, current.place),
                        )
                      : undefined
                  }
                  onOpenUnit={openUnitFromDetail}
                  onEdit={() => editItem(current)}
                  onSave={save}
                  onTag={openTagItems}
                  onDelete={() => {
                    save({ ...current, deleted: true, updated: Date.now() });
                    close();
                    message("物品已删除");
                  }}
                />
              )}
              {shownModal === "ai" && (
                <View style={{ gap: 14 }}>
                  {!aiConfigured && (
                    <T style={ss.hint}>
                      拍下包装正面，识别名称、单位、标签、适应症备注和可见的到期日。
                    </T>
                  )}
                  {photo && (
                    <Image
                      source={{
                        uri: "data:" + photo.mime + ";base64," + photo.base64,
                      }}
                      resizeMode="contain"
                      style={{
                        height: 135,
                        backgroundColor: "#e8ebde",
                        borderRadius: 12,
                      }}
                    />
                  )}
                  <View style={[row, { gap: 10 }]}>
                    {[
                      [Camera, "拍照", true],
                      [ImagePlus, "从相册选择", false],
                    ].map(([I, l, c]) => {
                      const Icon = I as typeof Camera;
                      return (
                        <Btn
                          key={String(l)}
                          disabled={recognizing}
                          onPress={() => choosePhoto(Boolean(c))}
                          style={{
                            ...box,
                            flex: 1,
                            alignItems: "center",
                            padding: 14,
                            gap: 7,
                            backgroundColor: C.green,
                          }}
                        >
                          <Icon size={24} />
                          <T w="700">{String(l)}</T>
                        </Btn>
                      );
                    })}
                  </View>
                  {!!aiErr && <T color={C.red}>{aiErr}</T>}
                  {aiConfigured ? (
                    <>
                      <T style={ss.hint}>
                        {recognitionPlacementCatalog
                          ? "照片、已有标签和家庭收纳目录（空间、单元、区域及其常用标签）会发给你配置的 AI 服务。"
                          : "照片和已有标签会发给你配置的 AI 服务。"}
                      </T>
                      <Primary
                        label={
                          recognizing
                            ? "正在识别…"
                            : recognitionPlacementCatalog
                              ? "识别并推荐位置"
                              : "发送照片并识别"
                        }
                        disabled={!photo}
                        loading={recognizing}
                        onPress={recognize}
                      />
                    </>
                  ) : (
                    <Primary
                      label="配置 AI 识别服务"
                      onPress={() => {
                        backScan(false);
                        backServices(false);
                        backAI(true);
                        setModal("configAI");
                      }}
                    />
                  )}
                </View>
              )}
              {shownModal === "services" && (
                <ServiceConfig
                  s={s}
                  onSelect={(target: ServiceId) => {
                    backAI(false);
                    backScan(false);
                    backServices(true);
                    setModal(target);
                  }}
                />
              )}
              {shownModal === "configAI" && (
                <AIConfig
                  s={s}
                  onSave={(v) => {
                    setS(v);
                    if (returnAI) {
                      backAI(false);
                      setModal("ai");
                    } else if (returnToCanvas) {
                      close();
                    } else {
                      finishServiceEdit();
                    }
                    message("配置已保存");
                  }}
                />
              )}
              {shownModal === "days" && (
                <View style={{ gap: 10 }}>
                  {[1, 3, 7, 14, 30].map((d) => (
                    <Btn
                      key={d}
                      onPress={() => {
                        setS({ ...s, days: d });
                        close();
                      }}
                      style={[
                        between,
                        {
                          ...box,
                          padding: 13,
                          backgroundColor: d === s.days ? C.green : C.white,
                        },
                      ]}
                    >
                      <T>提前 {d} 天</T>
                      {d === s.days && <Check size={18} />}
                    </Btn>
                  ))}
                </View>
              )}
              {shownModal === "spaces" && (
                <SpaceConfig
                  spacePlaces={spacePlaces}
                  itemCounts={roomCounts}
                  unitLayouts={liveLayouts}
                  onEditUnitLayout={(targetRoom, targetUnit, openTemplates) => {
                    Keyboard.dismiss();
                    setCanvasTarget({
                      room: targetRoom,
                      unit: targetUnit,
                      openTemplates,
                    });
                  }}
                  onSave={async (nextSpacePlaces, renames, unitRenames, layoutTarget) => {
                    Keyboard.dismiss();
                    const res = await runSerialized(() =>
                      saveSpacesWithRenames(nextSpacePlaces, renames, unitRenames),
                    );
                    setItems(res.items);
                    setSpaces(res.spaces);
                    setUnitLayouts(res.unitLayouts);
                    if (renames.length || unitRenames.length) {
                      setLocationFilter((current) => {
                        if (current.room === null) return current;
                        const room = renames.reduce(
                          (name, [from, to]) => (name === from ? to : name),
                          current.room,
                        );
                        const unit = unitRenames.reduce(
                          (name, op) => (op.room === room && name === op.from ? op.to : name),
                          current.unit,
                        );
                        return { room, unit };
                      });
                    }
                    if (modalRef.current !== "spaces") return;
                    if (layoutTarget) {
                      setCanvasTarget({ ...layoutTarget, openTemplates: true });
                    } else {
                      close();
                      message("空间与单元已保存");
                    }
                  }}
                />
              )}
              {shownModal === "tags" && (
                <TagConfig
                  tags={allTags}
                  itemTagSets={itemTagSets}
                  onSave={(nextPresetTags, ops: TagOp[]) => {
                    if (ops.length && tag !== "全部") {
                      let nextFilter = tag;
                      for (const op of ops) {
                        if (op.type === "rename" && nextFilter === op.from) {
                          nextFilter = op.to;
                        } else if (
                          op.type === "delete" &&
                          nextFilter === op.name
                        ) {
                          nextFilter = "全部";
                        }
                      }
                      setTag(nextFilter);
                    }
                    writes.current = writes.current
                      .then(() => savePresetTagsWithOps(nextPresetTags, ops))
                      .then((res) => {
                        setItems(res.items);
                        setPresetTags(res.presetTags);
                        close();
                        message("标签配置已保存");
                      })
                      .catch(() => message("标签保存失败，请检查设备存储空间"));
                  }}
                />
              )}
              {shownModal === "symptomMappings" &&
                (savingMappingSession !== null && savingMappingSession !== symptomMappingSession ? (
                  <T style={ss.hint}>正在保存药品搜索映射…</T>
                ) : (
                  <SymptomMappingConfig
                    mappings={symptomMappings}
                    onSave={async (next) => {
                      const isCurrentSession = () =>
                        modalRef.current === "symptomMappings" &&
                        symptomMappingSessionRef.current === symptomMappingSession;
                      Keyboard.dismiss();
                      setSavingMappingSession(symptomMappingSession);
                      try {
                        await runSerialized(() =>
                          setMeta(symptomMappingsKey, JSON.stringify(next)),
                        );
                        setSymptomMappings(next);
                        if (isCurrentSession()) close();
                        message("药品搜索映射已保存");
                      } catch (error) {
                        if (!isCurrentSession()) message("药品搜索映射保存失败，请重试");
                        throw error;
                      } finally {
                        setSavingMappingSession(null);
                      }
                    }}
                  />
                ))}
              {shownModal === "barcode" && (
                <BarcodeConfig
                  s={s}
                  onSave={(v) => {
                    const cleaned = sanitizeBarcodeSettings(v);
                    setS(cleaned);
                    if (returnScan) {
                      backScan(false);
                      setModal("scan");
                    } else {
                      finishServiceEdit();
                    }
                    message("条码库配置已保存");
                  }}
                />
              )}
              {shownModal === "update" && (
                <UpdateModal
                  s={s}
                  initialInfo={startupUpdate ? availableUpdate : null}
                  onChecked={setAvailableUpdate}
                  onUpdateSettings={(next) => setS(sanitizeUpdateSettings(next))}
                  onNotice={message}
                />
              )}
              {shownModal === "backup" && (
                <DataTransferModal
                  items={items}
                  spaces={spaces}
                  presetTags={presetTags}
                  unitLayouts={unitLayouts}
                  remoteBackup={remoteBackup}
                  onRemoteBackupChange={setRemoteBackup}
                  onRunRemoteBackup={() =>
                    requestRemoteBackup(remoteBackup, false, () =>
                      runSerialized(loadBackupSnapshot),
                    )
                  }
                  onExportZip={async () => {
                    const prepared = await runSerialized(() =>
                      prepareBackupZip(),
                    );
                    await shareBackupZip(prepared.filename, prepared.bytes);
                    return {
                      itemCount: prepared.itemCount,
                      assetCount: prepared.assetCount,
                    };
                  }}
                  onSaveZipToFolder={async () => {
                    const prepared = await runSerialized(() =>
                      prepareBackupZip(),
                    );
                    return saveBackupZipToDirectory(
                      prepared.filename,
                      prepared.bytes,
                    );
                  }}
                  onImportBackup={async (backup, mode, layoutConfirmation) => {
                    const res = await runSerialized(() =>
                      applyBackupImport(backup, mode, layoutConfirmation),
                    );
                    setItems(res.items);
                    setSpaces(res.spaces);
                    setPresetTags(res.presetTags);
                    setUnitLayouts(res.unitLayouts);
                    setSpaceDrill(null);
                    setCanvasTarget(null);
                    setLocationFilter(allItemLocations);
                    setTag("全部");
                    setQuery("");
                    select("");
                    return res.stats;
                  }}
                  onOpenPendingPlacement={openPendingPlacement}
                  onNotice={message}
                />
              )}
            </KeyboardAwareScrollView>
          </Animated.View>
        </KeyboardLift>
      )}
      {canvasTarget && (
        <UnitCanvasEditor
          room={canvasTarget.room}
          unitName={canvasTarget.unit}
          existing={layoutByUnitKey.get(
            unitKey(canvasTarget.room, canvasTarget.unit),
          )}
          unitItems={placedItems.filter(
            (i) =>
              i.room === canvasTarget.room && i.place === canvasTarget.unit,
          )}
          initialOpenTemplates={canvasTarget.openTemplates}
          aiConfigured={aiConfigured}
          onRecognizeLayout={(photoData, modeHint, signal) =>
            recognizeUnitLayout(photoData, s, {
              room: canvasTarget.room,
              unitName: canvasTarget.unit,
              modeHint,
              signal,
            })
          }
          onOpenAIConfig={() => {
            Keyboard.dismiss();
            setReturnToCanvas(true);
            backAI(false);
            backScan(false);
            backServices(false);
            setModal("configAI");
          }}
          onCancel={() => setCanvasTarget(null)}
          onSave={(record, mergeMap) => {
            writes.current = writes.current
              .then(() => saveUnitLayout(record, mergeMap))
              .then((res) => {
                const saved = res.unitLayouts.find(
                  (layout) => layout.id === record.id && !layout.deleted,
                );
                canvasTarget.onLayoutChanged?.(saved?.layout ?? null, mergeMap);
                setItems(res.items);
                setSpaces(res.spaces);
                setUnitLayouts(res.unitLayouts);
                setCanvasTarget(null);
                message("布局已保存");
              })
              .catch(() => message("布局保存失败，请检查设备存储空间"));
          }}
          onDeleteLayout={(layoutId) => {
            writes.current = writes.current
              .then(() => deleteUnitLayout(layoutId))
              .then((res) => {
                canvasTarget.onLayoutChanged?.(null);
                setItems(res.items);
                setUnitLayouts(res.unitLayouts);
                setCanvasTarget(null);
                message("已移除布局");
              })
              .catch(() => message("移除布局失败，请检查设备存储空间"));
          }}
        />
      )}
      {!!shownNotice && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            zIndex: 35,
            ...(shownModal
              ? { top: 12 }
              : { bottom: 74 }),
            alignSelf: "center",
            maxWidth: "91%",
            borderRadius: 12,
            backgroundColor: C.ink,
            paddingHorizontal: 16,
            paddingVertical: 11,
            opacity: toastAnim,
            transform: [
              {
                translateY: toastAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [shownModal ? -8 : 8, 0],
                }),
              },
            ],
          }}
        >
          <T size={13} color="#fff">
            {shownNotice}
          </T>
        </Animated.View>
      )}
    </View>
  );
}
