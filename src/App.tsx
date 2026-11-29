import { useState, useRef, useEffect } from "react";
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
  ActivityIndicator,
  KeyboardAvoidingView,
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
  CloudCheck,
} from "lucide-react-native";
import { BrandMark } from "./Art";
import {
  C,
  T,
  Btn,
  H,
  Primary,
  Chip,
  Circle,
  Field,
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
  rooms,
  Settings,
  defaults,
  validateList,
  merge,
  validDate,
} from "./model";
import { Detail, Editor } from "./Editor";
import { SettingsPage, ConfigForm } from "./Settings";
import {
  readData,
  writeData,
  pickPhoto,
  askNotifications,
  schedule,
} from "./device";
import { syncItems, identify } from "./sync";
import Scanner from "./Scanner";
type Tab = "home" | "items" | "spaces" | "settings" | "alerts";
type Modal =
  | "add"
  | "scan"
  | "ai"
  | "edit"
  | "detail"
  | "sync"
  | "configAI"
  | "days"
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
};
const roomIcons = [Milk, Bath, Sofa, BedDouble, Archive, DoorOpen];
export default function App() {
  const { width, height } = useWindowDimensions(),
    desktop = Platform.OS === "web" && width >= 640,
    frame = Math.min(width, 496);
  const [items, setItems] = useState<Item[]>([]),
    [s, setS] = useState<Settings>(defaults),
    [ready, setReady] = useState(false),
    [initError, setInitError] = useState(""),
    [retry, setRetry] = useState(0);
  const [tab, tabTo] = useState<Tab>("home"),
    [modal, setModal] = useState<Modal>(null),
    [draft, setDraft] = useState<Item>(newItem),
    [selected, select] = useState(""),
    [query, setQuery] = useState(""),
    [room, setRoom] = useState("全部"),
    [focusSearch, focus] = useState(false),
    [alertType, setAlert] = useState("all"),
    [notice, toast] = useState(""),
    [barcode, setBarcode] = useState(""),
    [scanError, scanErr] = useState(""),
    [photo, setPhoto] = useState<{ base64: string; mime: string } | null>(null),
    [working, busy] = useState(false),
    [aiErr, aiError] = useState(""),
    [returnAI, backAI] = useState(false);
  const scroller = useRef<ScrollView>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    writes = useRef(Promise.resolve()),
    notifs = useRef(Promise.resolve()),
    aiSession = useRef(0);
  const [saved, setSaved] = useState(true);
  const [, setToday] = useState(localDate);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      setToday(localDate());
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(refresh, +midnight - Date.now() + 100);
    }
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      sub.remove();
      clearTimeout(timer);
    };
  }, []);
  function message(msg: string) {
    toast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => toast(""), 3600);
  }
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const [list, settings] = await Promise.all([
          readData("items"),
          readData("settings"),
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
          if (settings) setS({ ...defaults, ...JSON.parse(settings) });
          setReady(true);
        }
      } catch (e) {
        if (live)
          setInitError(e instanceof Error ? e.message : "读取本机数据失败");
      }
    }
    load();
    return () => {
      live = false;
    };
  }, [retry]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    setSaved(false);
    writes.current = writes.current
      .then(() => writeData("items", JSON.stringify(items)))
      .then(() => {
        if (active) setSaved(true);
      })
      .catch(() => message("本机保存失败，请检查设备存储空间"));
    return () => {
      active = false;
    };
  }, [items, ready]);
  useEffect(() => {
    if (!ready) return;
    writes.current = writes.current
      .then(() => writeData("settings", JSON.stringify(s)))
      .catch(() => message("配置保存失败，请检查设备存储空间"));
  }, [s, ready]);
  useEffect(() => {
    if (!ready) return;
    notifs.current = notifs.current
      .then(() => schedule(items, s.days, s.notify))
      .catch(() => message("系统提醒登记失败，请检查通知权限"));
  }, [items, s.days, s.notify, ready]);
  function close() {
    aiSession.current++;
    setModal(null);
    busy(false);
    aiError("");
  }
  function go(t: Tab) {
    close();
    tabTo(t);
    focus(false);
    scroller.current?.scrollTo({ y: 0, animated: false });
    if (t === "items") {
      setRoom("全部");
      setQuery("");
    }
  }
  useEffect(() => {
    const back = () => {
      if (modal) {
        close();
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
  }, [modal, tab]);
  const liveItems = items
      .filter((i) => !i.deleted)
      .sort((a, b) => b.updated - a.updated),
    current = items.find((i) => i.id === selected);
  const expiry = liveItems
      .filter((i) => dueSoon(i, s.days))
      .sort((a, b) => a.expiry.localeCompare(b.expiry)),
    low = liveItems.filter(needsStock);
  const allRooms = [...new Set([...rooms, ...liveItems.map((i) => i.room)])];
  function save(item: Item) {
    setItems((prev) => [...prev.filter((i) => i.id !== item.id), item]);
  }
  function detail(item: Item) {
    select(item.id);
    setModal("detail");
  }
  function action(type: Action) {
    if (type === "edit") {
      setDraft(newItem());
      setModal("edit");
    } else if (type === "scan") {
      setBarcode("");
      scanErr("");
      setModal("scan");
    } else {
      setPhoto(null);
      aiError("");
      setModal("ai");
    }
  }
  function onCode(raw: string) {
    const code = raw.trim();
    if (!/^[\w.\-/]{4,80}$/.test(code)) {
      scanErr("请输入包装上的完整条码");
      return;
    }
    const found = liveItems.find((x) => x.barcode === code);
    if (found) {
      detail(found);
      message("已找到此商品，可直接增加库存");
    } else {
      setDraft({ ...newItem(), barcode: code });
      setModal("edit");
      message("首次收录此条码，请补充物品信息");
    }
  }
  function alertPage(f: string) {
    go("alerts");
    setAlert(f);
  }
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
      const o = await identify(photo, s);
      if (token === aiSession.current) {
        setDraft({
          ...newItem(),
          name: o.name,
          unit: o.unit,
          expiry: validDate(o.expiry) ? o.expiry : "",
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
  function openConfig(m: "configAI" | "sync" | "days") {
    backAI(false);
    setModal(m);
  }
  const navs = [
    { id: "home", label: "总览", icon: House },
    { id: "items", label: "物品", icon: Boxes },
    { id: "add", label: "添加物品", icon: Plus },
    { id: "spaces", label: "空间", icon: LayoutGrid },
    { id: "settings", label: "设置", icon: SlidersHorizontal },
  ];
  return (
    <View
      style={{
        flex: 1,
        width: "100%",
        maxWidth: 496,
        alignSelf: "center",
        height: desktop ? "96%" : "100%",
        maxHeight: desktop ? Math.min(height - 30, 960) : undefined,
        backgroundColor: C.paper,
        borderWidth: desktop ? 1.3 : 0,
        borderColor: "#989e8c",
        borderRadius: desktop ? 24 : 0,
        overflow: "hidden",
        ...(desktop ? { boxShadow: "5px 6px 0px #cdd1c3" } : {}),
      }}
    >
      <View
        style={[
          between,
          {
            paddingHorizontal: 20,
            paddingTop: desktop ? 17 : 13,
            paddingBottom: 12,
            backgroundColor: C.paper,
          },
        ]}
      >
        <Btn
          label="屋簿首页"
          onPress={() => go("home")}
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
            onPress={() => {
              go("items");
              focus(true);
            }}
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
      {!ready ? (
        <View
          style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}
        >
          {initError ? (
            <>
              <T>{initError}</T>
              <Primary
                label="重新读取"
                onPress={() => {
                  setInitError("");
                  setRetry((x) => x + 1);
                }}
              />
            </>
          ) : (
            <ActivityIndicator color={C.ink} />
          )}
        </View>
      ) : (
        <ScrollView
          ref={scroller}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 3,
            paddingBottom: 22,
          }}
          key={tab}
        >
          {tab !== "home" && (
            <View style={[between, { marginVertical: 12, marginBottom: 20 }]}>
              <T size={27} w="900">
                {titleMap[tab]}
              </T>
              {tab === "alerts" && (
                <Circle label="返回首页" onPress={() => go("home")}>
                  <ArrowLeft size={17} />
                </Circle>
              )}
            </View>
          )}
          {tab === "home" && (
            <Home
              items={liveItems}
              days={s.days}
              width={frame}
              onAction={action}
              onAlert={alertPage}
              onItem={detail}
              allItems={() => go("items")}
              allRooms={() => go("spaces")}
            />
          )}
          {tab === "items" && (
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
                <Search size={17} color={C.muted} />
                <TextInput
                  accessibilityLabel="搜索物品或位置"
                  autoFocus={focusSearch}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="搜索物品、位置或条码"
                  placeholderTextColor={C.muted}
                  style={{
                    flex: 1,
                    color: C.ink,
                    fontFamily: font,
                    fontSize: 14,
                    paddingVertical: 13,
                  }}
                />
                {!!query && (
                  <Btn onPress={() => setQuery("")} label="清除搜索">
                    <X size={16} />
                  </Btn>
                )}
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 7 }}
              >
                {["全部", ...allRooms].map((r) => (
                  <Chip
                    key={r}
                    title={r}
                    active={room === r}
                    onPress={() => setRoom(r)}
                  />
                ))}
              </ScrollView>
              <ItemList
                items={liveItems.filter(
                  (i) =>
                    (room === "全部" || i.room === room) &&
                    [i.name, i.room, i.place, i.barcode].some((v) =>
                      v.toLowerCase().includes(query.trim().toLowerCase()),
                    ),
                )}
                days={s.days}
                onItem={detail}
                empty="没有找到匹配的物品"
              />
            </View>
          )}
          {tab === "spaces" && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {allRooms.map((r, i) => {
                const Icon = roomIcons[i] || Archive,
                  arr = liveItems.filter((x) => x.room === r);
                return (
                  <Btn
                    key={r}
                    onPress={() => {
                      go("items");
                      setRoom(r);
                    }}
                    style={{
                      ...box,
                      width: "48%",
                      backgroundColor: [
                        C.peach,
                        C.blue,
                        C.green,
                        "#f2dcd1",
                        "#eee4c7",
                        "#e2e5d8",
                      ][i % 6],
                      padding: 15,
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
                      {arr.length} 种 ·{" "}
                      {arr.reduce((a, v) => a + v.quantity, 0)} 件物品
                    </T>
                  </Btn>
                );
              })}
            </View>
          )}
          {tab === "alerts" && (
            <View style={{ gap: 18 }}>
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
          )}
          {tab === "settings" && (
            <SettingsPage
              s={s}
              count={liveItems.length}
              open={openConfig}
              toggle={async () => {
                if (s.notify) {
                  setS({ ...s, notify: false });
                  return;
                }
                try {
                  await askNotifications();
                  setS({ ...s, notify: true });
                  message("已开启本地通知");
                } catch (e) {
                  message(e instanceof Error ? e.message : "无法启用通知");
                }
              }}
            />
          )}
          {tab === "home" && (
            <View
              style={[row, { justifyContent: "center", gap: 5, marginTop: 16 }]}
            >
              <CloudCheck size={12} color="#858a7d" />
              <T size={10} color="#858a7d">
                {saved ? "已保存在本机" : "正在保存"}
              </T>
            </View>
          )}
        </ScrollView>
      )}
      <View
        style={{
          ...row,
          backgroundColor: "#fbfaf5",
          borderTopWidth: 1.3,
          borderTopColor: C.line,
          paddingTop: 7,
          paddingBottom: desktop ? 8 : 9,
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
      {!!modal && (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 10,
            justifyContent: "flex-end",
          }}
        >
          <Pressable
            accessibilityLabel="关闭弹层"
            onPress={close}
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "rgba(30,34,27,.4)",
            }}
          />
          <View
            accessibilityViewIsModal
            style={{
              maxHeight: "90%",
              backgroundColor: C.paper,
              borderTopLeftRadius: 23,
              borderTopRightRadius: 23,
              borderTopWidth: 1.5,
              borderColor: C.ink,
              paddingBottom: 8,
            }}
          >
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
              style={[between, { paddingHorizontal: 20, paddingVertical: 13 }]}
            >
              <T size={22} w="800">
                {labels[modal]}
              </T>
              <Circle label="关闭" size={31} onPress={close}>
                <X size={16} />
              </Circle>
            </View>
            <ScrollView
              key={modal}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, flexShrink: 1 }}
              contentContainerStyle={{
                paddingHorizontal: 20,
                paddingBottom: 18,
              }}
            >
              {modal === "add" && <QuickActions onAction={action} />}
              {modal === "edit" && (
                <Editor
                  key={draft.id}
                  item={draft}
                  availableRooms={allRooms}
                  onSave={(i) => {
                    save(i);
                    close();
                    message("物品已保存");
                  }}
                />
              )}
              {modal === "detail" && current && (
                <Detail
                  item={current}
                  days={s.days}
                  onEdit={() => {
                    setDraft(current);
                    setModal("edit");
                  }}
                  onSave={save}
                  onDelete={() => {
                    save({ ...current, deleted: true, updated: Date.now() });
                    close();
                    message("物品已删除");
                  }}
                />
              )}
              {modal === "scan" && (
                <View style={{ gap: 15 }}>
                  <Scanner onCode={onCode} />
                  <Field
                    label="输入条码数字"
                    value={barcode}
                    onChange={setBarcode}
                    placeholder="例如 6901234567892"
                  />
                  {!!scanError && <T color={C.red}>{scanError}</T>}
                  <Primary label="使用此条码" onPress={() => onCode(barcode)} />
                </View>
              )}
              {modal === "ai" && (
                <View style={{ gap: 14 }}>
                  <T style={ss.hint}>
                    拍下包装正面，识别名称、单位和可见的到期日。保存前可以逐项修改。
                  </T>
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
                  {s.aiKey ? (
                    <>
                      <T size={12} color={C.muted}>
                        所选照片将发送至 {s.aiUrl}
                      </T>
                      <Primary
                        label={working ? "正在识别…" : "发送照片并识别"}
                        disabled={!photo || working}
                        onPress={recognize}
                      />
                    </>
                  ) : (
                    <Primary
                      label="配置 AI 识别服务"
                      onPress={() => {
                        backAI(true);
                        setModal("configAI");
                      }}
                    />
                  )}
                </View>
              )}
              {(modal === "sync" || modal === "configAI") && (
                <ConfigForm
                  s={s}
                  type={modal}
                  onSave={(v) => {
                    setS(v);
                    if (modal === "configAI" && returnAI) setModal("ai");
                    else close();
                    message("配置已保存");
                  }}
                  onSync={async (v) => {
                    const result = await syncItems(items, v);
                    setItems((prev) => merge(prev, result));
                    setS({
                      ...v,
                      lastSync: new Date().toLocaleString("zh-CN"),
                    });
                    close();
                    message("同步完成，已合并两端物品");
                  }}
                />
              )}
              {modal === "days" && (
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
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      )}
      {!!notice && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            zIndex: 20,
            bottom: modal ? 16 : 72,
            alignSelf: "center",
            maxWidth: "91%",
            borderRadius: 12,
            backgroundColor: C.ink,
            paddingHorizontal: 16,
            paddingVertical: 11,
          }}
        >
          <T size={13} color="#fff">
            {notice}
          </T>
        </View>
      )}
    </View>
  );
}
