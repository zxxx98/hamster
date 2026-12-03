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
  Platform,
  useWindowDimensions,
  BackHandler,
  AppState,
  Image,
  Keyboard,
  ViewStyle,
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
  seed,
  Item,
  newItem,
  dueSoon,
  needsStock,
  localDate,
  dayPeriod,
  Settings,
  defaults,
  defaultPresetTags,
  normalizeSpacePlaces,
  normalizeNote,
  normalizeTags,
  getItemNote,
  getItemTags,
  sameTags,
  applyTagOps,
  type TagOp,
  type ServiceId,
  hasSyncConfig,
  sanitizeSyncSettings,
  hasDomesticBarcodeConfig,
  sanitizeBarcodeSettings,
  hasAIConfig,
  sanitizeUpdateSettings,
  validateList,
  merge,
  validDate,
} from "./model";
import { Detail, Editor } from "./Editor";
import { PurchaseList, type PurchaseStep } from "./PurchaseList";
import {
  SettingsPage,
  ConfigForm,
  SpaceConfig,
  TagConfig,
  ServiceConfig,
  BarcodeConfig,
  UpdateModal,
} from "./Settings";
import {
  readData,
  writeData,
  pickPhoto,
  askNotifications,
  schedule,
} from "./device";
import { KeyboardLift, KeyboardAwareScrollView } from "./KeyboardAvoid";
import { syncItems, identify, suggestItemNote } from "./sync";
import { matchesItemQuery, noteSnippet, quickSymptoms } from "./search";
import { lookupBarcode } from "./barcode";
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
  | "sync"
  | "configAI"
  | "days"
  | "spaces"
  | "tags"
  | "services"
  | "barcode"
  | "update"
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
  sync: "远端同步",
  configAI: "AI 识别服务",
  days: "到期提醒时间",
  spaces: "空间与位置",
  tags: "标签管理",
  services: "云端与识别服务",
  barcode: "商品条码库",
  update: "应用更新",
};
const roomIcons = [Milk, Bath, Sofa, BedDouble, Archive, DoorOpen];
const mainTabs: MainTab[] = ["home", "items", "spaces", "settings"];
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
  availableTags,
  room,
  tag,
  query,
  onRoom,
  onTag,
  onQuery,
  onItem,
  searchInputRef,
  scrollRef,
}: {
  items: Item[];
  days: number;
  allRooms: string[];
  availableTags: string[];
  room: string;
  tag: string;
  query: string;
  onRoom: (r: string) => void;
  onTag: (t: string) => void;
  onQuery: (q: string) => void;
  onItem: (i: Item) => void;
  searchInputRef: RefObject<TextInput | null>;
  scrollRef: RefObject<ScrollView | null>;
}) {
  const { filtered, noteHints } = useMemo(() => {
    const list: Item[] = [];
    const hints: Record<string, string> = {};
    const hasQuery = Boolean(query.trim());
    for (const i of items) {
      if (room !== "全部" && i.room !== room) continue;
      const tags = getItemTags(i);
      if (tag !== "全部" && !tags.includes(tag)) continue;
      const { matched, noteHit } = matchesItemQuery(i, query);
      if (!matched) continue;
      list.push(i);
      if (hasQuery && noteHit) {
        const note = getItemNote(i);
        if (note) hints[i.id] = noteSnippet(note, query);
      }
    }
    return { filtered: list, noteHints: hints };
  }, [items, room, tag, query]);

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
            {["全部", ...allRooms].map((r) => (
              <Chip
                key={r}
                title={r}
                active={room === r}
                onPress={() => onRoom(r)}
              />
            ))}
          </View>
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
          {tag === "药品" && (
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
function itemsChanged(a: Item[], b: Item[]): boolean {
  if (a.length !== b.length) return true;
  const map = new Map(a.map((x) => [x.id, x]));
  for (const y of b) {
    const x = map.get(y.id);
    if (
      !x ||
      x.updated !== y.updated ||
      Boolean(x.deleted) !== Boolean(y.deleted) ||
      x.quantity !== y.quantity ||
      x.name !== y.name ||
      x.room !== y.room ||
      x.place !== y.place ||
      x.icon !== y.icon ||
      x.image !== y.image ||
      x.expiry !== y.expiry ||
      x.min !== y.min ||
      x.unit !== y.unit ||
      x.barcode !== y.barcode ||
      !sameTags(x.tags, y.tags) ||
      normalizeNote(x.note) !== normalizeNote(y.note)
    ) {
      return true;
    }
  }
  return false;
}
export default function App({
  onStartupLayout,
}: {
  onStartupLayout?: () => void;
}) {
  const { width, height } = useWindowDimensions(),
    desktop = Platform.OS === "web" && width >= 640 && height >= 520,
    framedMid = Platform.OS === "web" && !desktop && width > 496,
    frame = Math.min(width, 496);
  const [items, setItems] = useState<Item[]>([]),
    [s, setS] = useState<Settings>(defaults),
    [presetTags, setPresetTags] = useState<string[]>(defaultPresetTags),
    [ready, setReady] = useState(false),
    [initError, setInitError] = useState(""),
    [retry, setRetry] = useState(0);
  const [tab, tabTo] = useState<Tab>("home"),
    [mainIndex, setMainIndex] = useState(0),
    [shownAlerts, setShownAlerts] = useState(false),
    [purchaseStep, setPurchaseStep] = useState<PurchaseStep | null>(null),
    [modal, setModal] = useState<Modal>(null),
    [draft, setDraft] = useState<Item>(() => newItem()),
    [selected, select] = useState(""),
    [query, setQuery] = useState(""),
    [room, setRoom] = useState("全部"),
    [tag, setTag] = useState("全部"),
    [spaceMode, setSpaceMode] = useState<"rooms" | "tags">("rooms"),
    [alertType, setAlert] = useState("all"),
    [notice, toast] = useState(""),
    [barcode, setBarcode] = useState(""),
    [scanError, scanErr] = useState(""),
    [scanBusy, setScanBusy] = useState(false),
    [photo, setPhoto] = useState<{ base64: string; mime: string } | null>(null),
    [working, busy] = useState(false),
    [aiErr, aiError] = useState(""),
    [returnAI, backAI] = useState(false),
    [returnScan, backScan] = useState(false),
    [returnServices, backServices] = useState(false),
    [availableUpdate, setAvailableUpdate] = useState<ReleaseInfo | null>(null),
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
    autoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null),
    autoCheckRanRef = useRef(false),
    writes = useRef(Promise.resolve()),
    notifs = useRef(Promise.resolve()),
    aiSession = useRef(0),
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
    settingsRef = useRef(s),
    readyRef = useRef(ready),
    tabRef = useRef(tab),
    mainTabRef = useRef<MainTab>("home"),
    shownAlertsRef = useRef(shownAlerts),
    purchaseStepRef = useRef(purchaseStep),
    modalRef = useRef(modal),
    noticeRef = useRef(notice),
    frameRef = useRef(frame),
    syncBusyRef = useRef(false),
    pendingPushRef = useRef(false),
    lastPullAtRef = useRef(0);
  itemsRef.current = items;
  settingsRef.current = s;
  readyRef.current = ready;
  tabRef.current = tab;
  shownAlertsRef.current = shownAlerts;
  purchaseStepRef.current = purchaseStep;
  modalRef.current = modal;
  noticeRef.current = notice;
  frameRef.current = frame;
  const [timeTick, setTimeTick] = useState(() => localDate() + ":" + dayPeriod());
  async function runAutoSync(_mode: "pull" | "push") {
    const curS = settingsRef.current;
    if (!readyRef.current || !curS.autoSync || !hasSyncConfig(curS)) return;
    if (syncBusyRef.current) {
      if (_mode === "push") pendingPushRef.current = true;
      return;
    }
    syncBusyRef.current = true;
    lastPullAtRef.current = Date.now();
    try {
      const merged = await syncItems(itemsRef.current, curS);
      if (itemsChanged(itemsRef.current, merged)) {
        setItems(merged);
      }
      const syncedAt = new Date().toLocaleString("zh-CN");
      setS((prev) =>
        hasSyncConfig(prev) && prev.autoSync
          ? { ...prev, lastSync: syncedAt }
          : prev,
      );
    } catch {
      // Quietly ignore transient network failures during background auto-sync.
    } finally {
      syncBusyRef.current = false;
      if (pendingPushRef.current) {
        pendingPushRef.current = false;
        scheduleAutoPush();
      }
    }
  }
  function scheduleAutoPush() {
    if (autoSyncTimerRef.current) clearTimeout(autoSyncTimerRef.current);
    const curS = settingsRef.current;
    if (!readyRef.current || !curS.autoSync || !hasSyncConfig(curS)) return;
    autoSyncTimerRef.current = setTimeout(() => {
      void runAutoSync("push");
    }, 1200);
  }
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
    function onForeground() {
      refresh();
      if (
        readyRef.current &&
        settingsRef.current.autoSync &&
        hasSyncConfig(settingsRef.current) &&
        Date.now() - lastPullAtRef.current > 30000
      ) {
        void runAutoSync("pull");
      }
    }
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") onForeground();
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") onForeground();
    };
    if (Platform.OS === "web") {
      document.addEventListener("visibilitychange", onVisible);
    }
    return () => {
      sub.remove();
      if (Platform.OS === "web") {
        document.removeEventListener("visibilitychange", onVisible);
      }
      clearTimeout(timer);
      if (autoSyncTimerRef.current) clearTimeout(autoSyncTimerRef.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (searchFocusTimerRef.current) clearTimeout(searchFocusTimerRef.current);
    };
  }, []);
  const message = useCallback((msg: string) => {
    toast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => toast(""), 3600);
  }, []);
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const [list, settings, rawTags] = await Promise.all([
          readData("items"),
          readData("settings"),
          readData("tags"),
        ]);
        const data =
          list === null
            ? Platform.OS === "web"
              ? seed()
              : []
            : JSON.parse(list);
        if (!validateList(data)) throw Error("本机物品簿格式异常");
        if (live) {
          setItems(data);
          if (settings) {
            const parsed = JSON.parse(settings);
            setS(
              sanitizeUpdateSettings(
                sanitizeBarcodeSettings(
                  sanitizeSyncSettings({
                    ...defaults,
                    ...parsed,
                    spacePlaces: normalizeSpacePlaces(parsed.spacePlaces),
                  }),
                ),
              ),
            );
          }
          if (rawTags === null) {
            setPresetTags([...defaultPresetTags]);
          } else {
            try {
              const parsedTags = JSON.parse(rawTags);
              setPresetTags(
                Array.isArray(parsedTags)
                  ? normalizeTags(parsedTags)
                  : [...defaultPresetTags],
              );
            } catch {
              setPresetTags([...defaultPresetTags]);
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
    if (ready && settingsRef.current.autoSync && hasSyncConfig(settingsRef.current)) {
      void runAutoSync("pull");
    }
  }, [ready]);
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
      .then(() => writeData("items", JSON.stringify(items)))
      .catch(() => message("本机保存失败，请检查设备存储空间"));
  }, [items, ready]);
  useEffect(() => {
    if (!ready) return;
    writes.current = writes.current
      .then(() => writeData("settings", JSON.stringify(s)))
      .catch(() => message("配置保存失败，请检查设备存储空间"));
  }, [s, ready]);
  useEffect(() => {
    if (!ready) return;
    writes.current = writes.current
      .then(() => writeData("tags", JSON.stringify(presetTags)))
      .catch(() => message("标签保存失败，请检查设备存储空间"));
  }, [presetTags, ready]);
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
          useNativeDriver: Platform.OS !== "web",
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
        useNativeDriver: Platform.OS !== "web",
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
        useNativeDriver: Platform.OS !== "web",
      }).start();
    } else if (shownNotice) {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.quad),
        useNativeDriver: Platform.OS !== "web",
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
        useNativeDriver: Platform.OS !== "web",
      }).start();
    } else if (shownAlertsRef.current) {
      // Slide out from current offset so swipe dismissal finishes smoothly without snapping back.
      Animated.timing(alertsX, {
        toValue: frameRef.current,
        duration: 190,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: Platform.OS !== "web",
      }).start(({ finished }) => {
        if (finished && tabRef.current !== "alerts") {
          setShownAlerts(false);
        }
      });
    }
  }, [tab]);
  const close = useCallback(() => {
    aiSession.current++;
    scanSession.current++;
    scanBusyRef.current = false;
    setScanBusy(false);
    void cancelActiveDownload();
    if (Platform.OS !== "web") Keyboard.dismiss();
    backAI(false);
    backScan(false);
    backServices(false);
    setModalKbInset(0);
    setModal(null);
    busy(false);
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
      close();
      setPurchaseStep(null);
      if (searchFocusTimerRef.current) {
        clearTimeout(searchFocusTimerRef.current);
        searchFocusTimerRef.current = null;
      }
      if (t !== "items" && Platform.OS !== "web") {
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
            useNativeDriver: Platform.OS !== "web",
          }).start();
        }
      }
      if (t === "items" && !opts?.keepFilter) {
        setRoom("全部");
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
    if (next !== "items" && Platform.OS !== "web") {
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
    (shownModal === "sync" ||
      shownModal === "configAI" ||
      shownModal === "barcode") &&
    returnServices
  ) {
    modalBack = () => {
      if (Platform.OS !== "web") Keyboard.dismiss();
      backServices(false);
      setModal("services");
    };
    modalBackLabel = "返回云端与识别服务";
  } else if (shownModal === "configAI" && returnAI) {
    modalBack = () => {
      if (Platform.OS !== "web") Keyboard.dismiss();
      backAI(false);
      setModal("ai");
    };
    modalBackLabel = "返回 AI 识物";
  } else if (shownModal === "barcode" && returnScan) {
    modalBack = () => {
      if (Platform.OS !== "web") Keyboard.dismiss();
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
        g.dy > 6 &&
        Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        sheetDragY.setValue(Math.max(0, g.dy));
      },
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 68 || (g.dy > 28 && g.vy > 0.4)) {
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
      if (modal) {
        if (modalBackRef.current) modalBackRef.current();
        else close();
        return true;
      }
      if (purchaseStep) {
        backPurchase();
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
    if (Platform.OS === "web") {
      const key = (e: KeyboardEvent) => {
        if (e.key === "Escape") back();
      };
      window.addEventListener("keydown", key);
      return () => window.removeEventListener("keydown", key);
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  }, [modal, purchaseStep, tab, close, go, backPurchase]);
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
  const configuredRooms = useMemo(
    () => Object.keys(s.spacePlaces),
    [s.spacePlaces],
  );
  const defaultRoom = configuredRooms[0] || "厨房";
  const allRooms = useMemo(
    () => [...new Set([...configuredRooms, ...liveItems.map((i) => i.room)])],
    [configuredRooms, liveItems],
  );
  const roomCounts = useMemo(
    () =>
      liveItems.reduce<Record<string, number>>((acc, item) => {
        acc[item.room] = (acc[item.room] || 0) + 1;
        return acc;
      }, {}),
    [liveItems],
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
  const allTags = useMemo(
    () => normalizeTags([...usedTags, ...presetTags]),
    [usedTags, presetTags],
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
    setItems((prev) => [...prev.filter((i) => i.id !== item.id), item]);
    scheduleAutoPush();
  }
  const detail = useCallback((item: Item) => {
    select(item.id);
    setModal("detail");
  }, []);
  function action(type: Action) {
    if (type === "edit") {
      setDraft(newItem(defaultRoom));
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
    const found = itemsRef.current.find((x) => !x.deleted && x.barcode === code);
    if (found) {
      detail(found);
      message("已找到此商品，可直接增加库存");
      return;
    }
    const isProductCode =
      /^\d{8,14}$/.test(code) || /^[A-Za-z0-9\-]{6,32}$/.test(code);
    if (!isProductCode) {
      setDraft({ ...newItem(defaultRoom), barcode: code });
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
        setDraft({
          ...newItem(defaultRoom),
          barcode: code,
          name: product.name,
          unit: product.unit,
          image: product.image || "",
        });
        setModal("edit");
        message(`已从${product.source}匹配商品，请补充保质期`);
      } else {
        setDraft({ ...newItem(defaultRoom), barcode: code });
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
  const openRoomItems = useCallback(
    (r: string) => {
      setRoom(r);
      setTag("全部");
      setQuery("");
      scrollTop("items", false);
      go("items", { keepFilter: true });
    },
    [go, scrollTop],
  );
  const openTagItems = useCallback(
    (t: string) => {
      setRoom("全部");
      setTag(t);
      setQuery("");
      scrollTop("items", false);
      go("items", { keepFilter: true });
    },
    [go, scrollTop],
  );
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
    const token = aiSession.current;
    try {
      aiError("");
      const p = await pickPhoto(camera);
      if (p && token === aiSession.current) setPhoto(p);
    } catch (e) {
      aiError(e instanceof Error ? e.message : "读取图片失败");
    }
  }
  async function recognize() {
    if (!photo) return;
    const token = aiSession.current;
    busy(true);
    aiError("");
    try {
      const o = await identify(photo, s, allTags);
      if (token === aiSession.current) {
        setDraft({
          ...newItem(defaultRoom),
          name: o.name,
          unit: o.unit,
          expiry: validDate(o.expiry) ? o.expiry : "",
          tags: o.tags,
          note: o.note,
        });
        setModal("edit");
        message("识别完成，请核对后保存");
      }
    } catch (e) {
      if (token === aiSession.current)
        aiError(e instanceof Error ? e.message : "识别失败，请检查服务连接");
    } finally {
      if (token === aiSession.current) busy(false);
    }
  }
  const openConfig = useCallback(
    (m: "days" | "spaces" | "tags" | "services" | "update") => {
      backAI(false);
      backScan(false);
      backServices(false);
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
  const frameStyle: ViewStyle = {
    flex: 1,
    width: "100%",
    maxWidth: 496,
    alignSelf: "center",
    height: desktop ? "96%" : "100%",
    maxHeight: desktop ? Math.min(height - 30, 960) : undefined,
    backgroundColor: C.paper,
    borderWidth: desktop ? 1.3 : 0,
    borderColor: desktop ? "#989e8c" : "#c9ccbf",
    ...(framedMid ? { borderLeftWidth: 1, borderRightWidth: 1 } : {}),
    borderRadius: desktop ? 24 : 0,
    overflow: "hidden",
    ...(desktop ? { boxShadow: "5px 6px 0px #cdd1c3" } : {}),
  };
  if (!ready) {
    if (!initError) {
      return Platform.OS === "web" ? <View style={frameStyle} /> : null;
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
      if (Platform.OS !== "web") Keyboard.dismiss();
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
            paddingTop: desktop
              ? 17
              : Platform.OS === "web"
                ? ("calc(13px + env(safe-area-inset-top, 0px))" as unknown as number)
                : 13,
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
            scrollEnabled={!modal && tab !== "alerts"}
            onPageSelected={handlePageSelected}
          >
          <ScrollView
            ref={homeScrollRef}
            onContentSizeChange={onStartupLayout}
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
            availableTags={usedTags}
            room={room}
            tag={tag}
            query={query}
            onRoom={setRoom}
            onTag={setTag}
            onQuery={setQuery}
            onItem={detail}
            searchInputRef={searchInputRef}
            scrollRef={itemsScrollRef}
          />
          <SpacesTab
            allRooms={allRooms}
            items={liveItems}
            frame={frame}
            mode={spaceMode}
            onMode={setSpaceMode}
            usedTags={usedTags}
            tagStats={tagStats}
            onOpenRoom={openRoomItems}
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
              count={liveItems.length}
              tagCount={allTags.length}
              taggedItemCount={taggedItemCount}
              open={openConfig}
              availableUpdate={availableUpdate}
              toggle={toggleNotify}
            />
          </ScrollView>
        </TabPager>
        </Animated.View>
        {shownAlerts && (
          <Animated.View
            {...(Platform.OS !== "web" ? alertsSwipe.panHandlers : {})}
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
          paddingBottom: desktop
            ? 8
            : Platform.OS === "web"
              ? ("calc(9px + env(safe-area-inset-bottom, 0px))" as unknown as number)
              : 9,
          justifyContent: "space-around",
        }}
      >
        {navs.map((n) => {
          const active = n.id === tab,
            Icon = n.icon;
          return n.id === "add" ? (
            <Btn
              key={n.id}
              onPress={() => setModal("add")}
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
              desktop={desktop}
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
            zIndex: 10,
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
              paddingBottom: desktop
                ? 8
                : Platform.OS === "web"
                  ? ("calc(8px + env(safe-area-inset-bottom, 0px))" as unknown as number)
                  : 8,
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
            <View {...(Platform.OS !== "web" ? nativeSheetPan.panHandlers : {})}>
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
                    {labels[shownModal]}
                  </T>
                </View>
                <Circle label="关闭" size={31} onPress={close}>
                  <X size={16} />
                </Circle>
              </View>
            </View>
            <KeyboardAwareScrollView
              key={shownModal}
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
                  spacePlaces={s.spacePlaces}
                  availableTags={allTags}
                  onSuggestNote={
                    aiConfigured
                      ? (name, isMed, signal) =>
                          suggestItemNote(name, s, { isMedicine: isMed, signal })
                      : undefined
                  }
                  onSave={(i) => {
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
                  onEdit={() => {
                    setDraft(current);
                    setModal("edit");
                  }}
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
                      拍下包装正面，识别名称、单位、标签、适应症备注和可见的到期日。保存前可以逐项修改。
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
                    <Primary
                      label={working ? "正在识别…" : "发送照片并识别"}
                      disabled={!photo || working}
                      onPress={recognize}
                    />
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
              {(shownModal === "sync" || shownModal === "configAI") && (
                <ConfigForm
                  s={s}
                  type={shownModal}
                  onSave={(v) => {
                    if (shownModal === "sync") {
                      const cleaned = sanitizeSyncSettings(v);
                      setS(cleaned);
                      finishServiceEdit();
                      if (!hasSyncConfig(cleaned)) {
                        message("已清空远端同步配置");
                      } else {
                        message(
                          cleaned.autoSync
                            ? "同步配置已保存，已开启自动同步"
                            : "同步配置已保存",
                        );
                        if (cleaned.autoSync) {
                          setTimeout(() => void runAutoSync("pull"), 100);
                        }
                      }
                      return;
                    }
                    setS(v);
                    if (returnAI) {
                      backAI(false);
                      setModal("ai");
                    } else {
                      finishServiceEdit();
                    }
                    message("配置已保存");
                  }}
                  onSync={async (v) => {
                    const cleaned = sanitizeSyncSettings(v);
                    const result = await syncItems(items, cleaned);
                    setItems((prev) => merge(prev, result));
                    setS({
                      ...cleaned,
                      lastSync: new Date().toLocaleString("zh-CN"),
                    });
                    finishServiceEdit();
                    message("同步完成，已合并两端物品");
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
                  spacePlaces={s.spacePlaces}
                  itemCounts={roomCounts}
                  onSave={(nextSpacePlaces, renames) => {
                    const resolveRoom = (r: string) => {
                      let cur = r;
                      for (const [from, to] of renames) {
                        if (cur === from) cur = to;
                      }
                      return cur;
                    };
                    if (renames.length) {
                      setItems((prev) =>
                        prev.map((it) => {
                          const nextRoom = resolveRoom(it.room);
                          return nextRoom !== it.room
                            ? { ...it, room: nextRoom, updated: Date.now() }
                            : it;
                        }),
                      );
                      if (room !== "全部") setRoom(resolveRoom(room));
                      scheduleAutoPush();
                    }
                    setS((prev) => ({
                      ...prev,
                      spacePlaces: normalizeSpacePlaces(nextSpacePlaces),
                    }));
                    close();
                    message("空间与位置已保存");
                  }}
                />
              )}
              {shownModal === "tags" && (
                <TagConfig
                  tags={allTags}
                  itemTagSets={itemTagSets}
                  onSave={(nextPresetTags, ops: TagOp[]) => {
                    if (ops.length) {
                      const now = Date.now();
                      setItems((prev) =>
                        prev.map((it) => {
                          if (it.deleted) return it;
                          const nextTags = applyTagOps(it.tags, ops);
                          return !sameTags(it.tags, nextTags)
                            ? { ...it, tags: nextTags, updated: now }
                            : it;
                        }),
                      );
                      if (tag !== "全部") {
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
                      scheduleAutoPush();
                    }
                    setPresetTags(normalizeTags(nextPresetTags));
                    close();
                    message("标签配置已保存");
                  }}
                />
              )}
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
                  initialInfo={availableUpdate}
                  onChecked={setAvailableUpdate}
                  onUpdateSettings={(next) => setS(sanitizeUpdateSettings(next))}
                  onNotice={message}
                />
              )}
            </KeyboardAwareScrollView>
          </Animated.View>
        </KeyboardLift>
      )}
      {!!shownNotice && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            zIndex: 20,
            ...(shownModal
              ? {
                  top: desktop
                    ? 16
                    : Platform.OS === "web"
                      ? ("calc(12px + env(safe-area-inset-top, 0px))" as unknown as number)
                      : 12,
                }
              : {
                  bottom: desktop
                    ? 74
                    : Platform.OS === "web"
                      ? ("calc(74px + env(safe-area-inset-bottom, 0px))" as unknown as number)
                      : 74,
                }),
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
            ...(Platform.OS === "web"
              ? { boxShadow: "0 4px 12px rgba(0,0,0,0.18)" }
              : {}),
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
