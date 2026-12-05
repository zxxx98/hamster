import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Modal,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  Minus,
  Plus,
  Trash2,
  MapPin,
  CalendarDays,
  Package,
  Barcode,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ImagePlus,
  LayoutGrid,
  Maximize2,
  Search,
  Sparkles,
  Tag,
  FileText,
  X,
} from "lucide-react-native";
import {
  T,
  Field,
  Primary,
  Chip,
  TagPill,
  C,
  row,
  box,
  Btn,
  Circle,
  between,
  font,
} from "./ui";
import {
  Item,
  MAX_ITEM_TAGS,
  MAX_NOTE_LENGTH,
  formatItemLocation,
  getItemNote,
  getItemTags,
  isMedicineItem,
  normalizeNote,
  normalizeTag,
  normalizeTags,
  validDate,
  daysLeft,
  expText,
  dueSoon,
  needsStock,
} from "./model";
import {
  UnitLayoutRecord,
  UnitLayoutSpec,
  collectZoneMap,
  resolveMergedZoneId,
  resolveUnitZones,
} from "./unitLayout";
import { UnitDiagram } from "./UnitDiagram";
import {
  PlacementCatalog,
  PlacementSuggestion,
  recommendLocalPlacements,
  refreshPlacementSuggestion,
} from "./placement";
import { ItemArt, ItemVisual, OnlineIcon } from "./Art";
import {
  iconCategories,
  localKinds,
  searchOnlineIcons,
  isValidIconId,
} from "./icons";
import { pickItemImage } from "./device";
import { useKeyboardInputFocus } from "./KeyboardAvoid";
import DatePicker from "./DatePicker";
import { itemImageUri } from "./assets";

const fieldErrors = {
  name: "请填写物品名称",
  quantity: "数量应为 0 至 9999999 的整数",
  room: "请填写空间名称",
  minimum: "补货线应为 0 至 9999999 的整数",
  expiry: "请输入有效日期，例如 2027-06-30",
};

function normalizeExpiryInput(value: string) {
  return value.normalize("NFKC").replace(/[\u2010-\u2015\u2212]/g, "-").trim();
}

function ItemPhotoThumbnail({
  item,
  size,
  radius,
}: {
  item: Item;
  size: number;
  radius: number;
}) {
  const [preview, setPreview] = useState<"open" | "error" | null>(null);
  const visual = <ItemVisual item={item} size={size} radius={radius} />;
  const imageUri = itemImageUri(item);
  if (!imageUri) return <View style={{ flexShrink: 0 }}>{visual}</View>;

  const close = () => setPreview(null);
  return (
    <>
      <Btn
        label="全屏查看物品照片"
        onPress={() => {
          Keyboard.dismiss();
          setPreview("open");
        }}
        style={{ flexShrink: 0 }}
      >
        {visual}
        <View style={{
          position: "absolute",
          bottom: 3,
          right: 3,
          borderRadius: 6,
          backgroundColor: C.ink,
          padding: 4,
        }}>
          <Maximize2 size={12} color={C.white} />
        </View>
      </Btn>
      {preview && (
        <Modal
          animationType="fade"
          onRequestClose={close}
          accessibilityLabel="物品照片"
        >
          <SafeAreaProvider style={{ flex: 1, backgroundColor: C.ink }}>
            <SafeAreaView style={{ flex: 1 }}>
              <View style={{ alignItems: "flex-end", paddingHorizontal: 12, paddingVertical: 8 }}>
                <Circle label="关闭照片预览" size={44} onPress={close}>
                  <X size={20} color={C.ink} />
                </Circle>
              </View>
              {preview === "error" ? (
                <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                  <T color={C.white}>无法加载照片，关闭后可重新打开</T>
                </View>
              ) : (
                <Image
                  accessibilityLabel={item.name ? `${item.name}的照片` : "物品照片"}
                  source={{ uri: imageUri }}
                  resizeMode="contain"
                  onError={() => setPreview("error")}
                  style={{ flex: 1, width: "100%" }}
                />
              )}
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      )}
    </>
  );
}

function EditorDisclosure({
  title,
  summary,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  summary: string;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <View style={{ ...box, borderColor: "#d1d3c7", backgroundColor: C.white }}>
      <Btn
        expanded={expanded}
        onPress={onToggle}
        style={[between, { minHeight: 44, padding: 12, gap: 10 }]}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <T size={13} w="700">
            {title}
          </T>
          {!expanded && (
            <T size={12} color={C.muted} lines={1}>
              {summary}
            </T>
          )}
        </View>
        <Chevron size={16} color={C.muted} />
      </Btn>
      {expanded && (
        <View
          style={{ borderTopWidth: 1, borderTopColor: C.gray, padding: 12, gap: 12 }}
        >
          {children}
        </View>
      )}
    </View>
  );
}

function ItemAppearance({
  item,
  onChange,
}: {
  item: Item;
  onChange: (
    patch: Partial<Pick<Item, "imageAssetId" | "imageUrl" | "icon" | "kind">>,
  ) => void;
}) {
  const [showIcons, setShowIcons] = useState(false),
    [iconCat, setIconCat] = useState(iconCategories[0].id),
    [iconQuery, setIconQuery] = useState(""),
    [searching, setSearching] = useState(false),
    [searchResults, setSearchResults] = useState<string[]>([]),
    [searchErr, setSearchErr] = useState(""),
    [imgError, setImgError] = useState("");
  const iconInputRef = useRef<TextInput>(null);
  const onIconFocus = useKeyboardInputFocus(iconInputRef);
  useEffect(() => {
    if (!showIcons) return;
    const q = iconQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearchErr("");
      setSearching(false);
      return;
    }
    const ac = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchErr("");
      try {
        const res = await searchOnlineIcons(q, ac.signal);
        if (!ac.signal.aborted) setSearchResults(res);
      } catch (e) {
        if (!ac.signal.aborted) {
          setSearchErr(e instanceof Error ? e.message : "图标搜索失败");
        }
      } finally {
        if (!ac.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [showIcons, iconQuery]);

  async function chooseImage(camera: boolean) {
    try {
      setImgError("");
      const assetId = await pickItemImage(camera);
      if (assetId) onChange({ imageAssetId: assetId, imageUrl: "" });
    } catch (e) {
      setImgError(e instanceof Error ? e.message : "读取图片失败");
    }
  }

  const activeCategory = iconCategories.find((c) => c.id === iconCat);
  const hasImage = Boolean(item.imageAssetId || item.imageUrl);

  return (
    <View
      style={{ borderTopWidth: 1, borderTopColor: C.gray, paddingTop: 12, gap: 12 }}
    >
      <View style={[row, { gap: 12, alignItems: "center" }]}>
        <ItemPhotoThumbnail item={item} size={60} radius={13} />
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <View style={{ gap: 2 }}>
            <T size={13} w="700">
              物品图标与图片
            </T>
            <T size={11} color={C.muted}>
              {hasImage
                ? "已添加图片（优先显示）"
                : isValidIconId(item.icon)
                  ? "已选线上图标"
                  : "使用手绘图标"}
            </T>
          </View>
          <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
            <Btn
              label="上传图片"
              onPress={() => chooseImage(false)}
              style={{
                ...box,
                borderRadius: 16,
                borderColor: "#d1d3c7",
                backgroundColor: C.paper,
                paddingHorizontal: 10,
                paddingVertical: 6,
                ...row,
                gap: 5,
              }}
            >
              <ImagePlus size={14} color={C.ink} />
              <T size={12} w="600">
                上传图片
              </T>
            </Btn>
            <Btn
              label="拍照"
              onPress={() => chooseImage(true)}
              style={{
                ...box,
                borderRadius: 16,
                borderColor: "#d1d3c7",
                backgroundColor: C.paper,
                paddingHorizontal: 10,
                paddingVertical: 6,
                ...row,
                gap: 5,
              }}
            >
              <Camera size={14} color={C.ink} />
              <T size={12} w="600">
                拍照
              </T>
            </Btn>
            <Btn
              label={showIcons ? "收起图标" : "选择图标"}
              onPress={() => setShowIcons((x) => !x)}
              style={{
                ...box,
                borderRadius: 16,
                borderColor: showIcons ? C.ink : "#d1d3c7",
                backgroundColor: showIcons ? "#fff2bf" : C.paper,
                paddingHorizontal: 10,
                paddingVertical: 6,
                ...row,
                gap: 5,
              }}
            >
              <Sparkles size={14} color={C.ink} />
              <T size={12} w="600">
                {showIcons ? "收起图标" : "选择图标"}
              </T>
            </Btn>
            {hasImage && (
              <Btn
                label="移除图片"
                onPress={() => onChange({ imageAssetId: "", imageUrl: "" })}
                style={{
                  ...box,
                  borderRadius: 16,
                  borderColor: "#e5c3bd",
                  backgroundColor: "#fdf3f1",
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  ...row,
                  gap: 4,
                }}
              >
                <X size={13} color={C.red} />
                <T size={12} w="600" color={C.red}>
                  移除图片
                </T>
              </Btn>
            )}
          </View>
        </View>
      </View>
      {!!imgError && (
        <T size={12} color={C.red}>
          {imgError}
        </T>
      )}
      {showIcons && (
        <View
          style={{
            gap: 10,
            borderTopWidth: 1,
            borderTopColor: "#e5e5da",
            paddingTop: 12,
          }}
        >
          {hasImage && (
            <T size={11} color={C.muted}>
              当前已添加图片，列表与详情将优先显示图片；移除图片后会显示所选图标。
            </T>
          )}
          <View
            style={{
              ...box,
              ...row,
              borderColor: "#c1c4b6",
              backgroundColor: C.paper,
              paddingHorizontal: 10,
              gap: 7,
            }}
          >
            <View style={{ flexShrink: 0 }}>
              <Search size={15} color={C.muted} />
            </View>
            <TextInput
              ref={iconInputRef}
              onFocus={onIconFocus}
              accessibilityLabel="搜索线上图标"
              value={iconQuery}
              onChangeText={setIconQuery}
              placeholder="搜索线上图标（如 牛奶、咖啡、coffee）"
              placeholderTextColor="#93958b"
              style={{
                flex: 1,
                minWidth: 0,
                color: C.ink,
                fontFamily: font,
                fontSize: 13,
                paddingVertical: 10,
              }}
            />
            {!!iconQuery && (
              <Btn onPress={() => setIconQuery("")} label="清除图标搜索">
                <X size={15} color={C.muted} />
              </Btn>
            )}
          </View>
          {!iconQuery.trim() && (
            <View style={[row, { flexWrap: "wrap", gap: 6 }]}>
              {iconCategories.map((c) => (
                <Chip
                  key={c.id}
                  title={c.label}
                  active={iconCat === c.id}
                  onPress={() => setIconCat(c.id)}
                />
              ))}
              <Chip
                title="屋簿手绘"
                active={iconCat === "local"}
                onPress={() => setIconCat("local")}
              />
            </View>
          )}
          {searching ? (
            <View style={{ paddingVertical: 14, alignItems: "center" }}>
              <ActivityIndicator color={C.ink} />
            </View>
          ) : searchErr ? (
            <T size={12} color={C.red}>
              {searchErr}
            </T>
          ) : iconQuery.trim() ? (
            searchResults.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {searchResults.map((id) => {
                  const selected = item.icon === id;
                  return (
                    <Btn
                      key={id}
                      label={"选择图标 " + id}
                      onPress={() => onChange({ icon: id })}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 11,
                        borderWidth: 1.4,
                        borderColor: selected ? C.ink : "#d9dbd0",
                        backgroundColor: selected ? "#fff2bf" : C.paper,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <OnlineIcon id={id} size={28} />
                    </Btn>
                  );
                })}
              </View>
            ) : (
              <T size={12} color={C.muted}>
                没有找到匹配的线上图标，可换个关键词试试
              </T>
            )
          ) : iconCat === "local" ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {localKinds.map((k) => {
                const selected = !isValidIconId(item.icon) && item.kind === k.id;
                return (
                  <Btn
                    key={k.id}
                    label={"选择手绘 " + k.label}
                    onPress={() => onChange({ kind: k.id, icon: "" })}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 11,
                      borderWidth: 1.4,
                      borderColor: selected ? C.ink : "#d9dbd0",
                      backgroundColor: selected ? "#fff2bf" : C.paper,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <ItemArt kind={k.id} size={36} />
                  </Btn>
                );
              })}
            </View>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(activeCategory?.icons || []).map((id) => {
                const selected = item.icon === id;
                return (
                  <Btn
                    key={id}
                    label={"选择图标 " + id}
                    onPress={() => onChange({ icon: id })}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 11,
                      borderWidth: 1.4,
                      borderColor: selected ? C.ink : "#d9dbd0",
                      backgroundColor: selected ? "#fff2bf" : C.paper,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <OnlineIcon id={id} size={28} />
                  </Btn>
                );
              })}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const emptyPlacementCatalog: PlacementCatalog = {
  entries: [],
  byRef: new Map(),
  rooms: [],
  unitsByRoom: new Map(),
  zonesByUnitKey: new Map(),
};

const noPlacementSuggestions: PlacementSuggestion[] = [];

function PlacementSuggestionList({
  suggestions,
  currentRoom,
  currentPlace,
  currentZoneId,
  onSelect,
}: {
  suggestions: PlacementSuggestion[];
  currentRoom: string;
  currentPlace: string;
  currentZoneId: string;
  onSelect: (suggestion: PlacementSuggestion) => void;
}) {
  if (!suggestions.length) return null;
  const cleanRoom = currentRoom.trim();
  const cleanPlace = currentPlace.trim();
  const cleanZoneId = currentZoneId.trim();

  return (
    <View style={{ gap: 7 }}>
      <T size={12} color={C.muted} w="600">
        推荐存放位置（点击填入）
      </T>
      <View style={{ gap: 6 }}>
        {suggestions.map((s) => {
          const locText = formatItemLocation(s);
          const selected =
            cleanRoom === s.room &&
            cleanPlace === s.place &&
            cleanZoneId === (s.zoneId || "");
          const badgeText =
            s.source === "ai" ? "AI" : s.fromHistory ? "常用" : "匹配";
          return (
            <Btn
              key={`${s.room}\u0000${s.place}\u0000${s.zoneId}`}
              label={"选择推荐位置 " + locText}
              onPress={() => onSelect(s)}
              style={{
                borderRadius: 11,
                borderWidth: 1.2,
                borderColor: selected ? C.ink : "#d1d3c7",
                backgroundColor: selected ? C.ink : C.paper,
                minHeight: 44,
                paddingHorizontal: 11,
                paddingVertical: 8,
                ...between,
                gap: 8,
              }}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <View style={[row, { gap: 6, flexWrap: "wrap" }]}>
                  <T
                    size={13}
                    w="700"
                    color={selected ? "#fff" : C.ink}
                    style={{ flexShrink: 1 }}
                  >
                    {locText}
                  </T>
                  <View
                    style={{
                      borderRadius: 6,
                      paddingHorizontal: 5,
                      paddingVertical: 2,
                      backgroundColor: selected
                        ? "rgba(255,255,255,0.18)"
                        : s.source === "ai"
                          ? C.green
                          : C.tagBg,
                    }}
                  >
                    <T
                      size={10}
                      w="700"
                      color={
                        selected
                          ? "#fff"
                          : s.source === "ai"
                            ? C.ink
                            : C.tagText
                      }
                    >
                      {badgeText}
                    </T>
                  </View>
                  {s.isNewPlace && (
                    <View
                      style={{
                        borderRadius: 6,
                        paddingHorizontal: 5,
                        paddingVertical: 2,
                        backgroundColor: selected
                          ? "rgba(255,255,255,0.18)"
                          : "#f6eac0",
                      }}
                    >
                      <T size={10} w="700" color={selected ? "#fff" : C.ink}>
                        新建
                      </T>
                    </View>
                  )}
                </View>
                {!!s.reason && (
                  <T
                    size={11}
                    color={selected ? "#d8dad1" : C.muted}
                    lines={1}
                  >
                    {s.reason}
                  </T>
                )}
              </View>
              {selected && (
                <View style={{ flexShrink: 0 }}>
                  <Check size={14} color="#fff" />
                </View>
              )}
            </Btn>
          );
        })}
      </View>
    </View>
  );
}

export function Editor({
  item,
  availableRooms,
  spacePlaces,
  unitLayouts,
  availableTags,
  placedItems = [],
  placementCatalog,
  initialPlacementSuggestions = noPlacementSuggestions,
  initialPlacementFallbackRoom,
  onSuggestNote,
  onSuggestPlacement,
  onEditUnitLayout,
  onSave,
  saving = false,
}: {
  item: Item;
  availableRooms: string[];
  spacePlaces: Record<string, string[]>;
  unitLayouts: UnitLayoutRecord[];
  availableTags: string[];
  placedItems?: readonly Item[];
  placementCatalog?: PlacementCatalog;
  initialPlacementSuggestions?: PlacementSuggestion[];
  initialPlacementFallbackRoom?: string;
  onSuggestNote?: (
    name: string,
    isMed: boolean,
    signal: AbortSignal,
  ) => Promise<{ note: string; isMedicine: boolean }>;
  onSuggestPlacement?: (
    input: {
      name: string;
      tags: string[];
      note: string;
      expiry: string;
      pendingLocation?: Item["pendingLocation"];
      localHints: PlacementSuggestion[];
    },
    signal: AbortSignal,
  ) => Promise<PlacementSuggestion[]>;
  onEditUnitLayout?: (
    room: string,
    unitName: string,
    openTemplates: boolean,
    onLayoutChanged: (
      layout: UnitLayoutSpec | null,
      mergeMap?: Record<string, string>,
    ) => void,
  ) => void;
  onSave: (i: Item) => void;
  saving?: boolean;
}) {
  const { width: winWidth } = useWindowDimensions();
  const [v, set] = useState<Item>(() => ({
      ...item,
      zoneId: item.zoneId || "",
      zoneName: item.zoneName || "",
      tags: getItemTags(item),
      note: getItemNote(item),
    })),
    [custom, setCustom] = useState(() => !availableRooms.includes(item.room)),
    [amount, setAmount] = useState(String(v.quantity)),
    [minimum, setMinimum] = useState(String(v.min)),
    [error, setError] = useState<keyof typeof fieldErrors | null>(null),
    [showLocation, setShowLocation] = useState(() =>
      Boolean(item.pendingLocation || initialPlacementSuggestions.length),
    ),
    [placementFallbackRoom, setPlacementFallbackRoom] = useState(
      initialPlacementFallbackRoom,
    ),
    [placementRequest, setPlacementRequest] = useState<{
      inputKey: string;
      controller?: AbortController;
      suggestions?: PlacementSuggestion[];
      error?: string;
    } | null>(null),
    [showTags, setShowTags] = useState(false),
    [newTag, setNewTag] = useState(""),
    [tagError, setTagError] = useState(""),
    [showNote, setShowNote] = useState(false),
    [suggesting, setSuggesting] = useState(false),
    [noteErr, setNoteErr] = useState(""),
    [showMore, setShowMore] = useState(false),
    [showDatePicker, setShowDatePicker] = useState(false);
  const noteInputRef = useRef<TextInput>(null);
  const onNoteFocus = useKeyboardInputFocus(noteInputRef);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const placementAbortRef = useRef<AbortController | null>(null);
  useEffect(() => () => suggestAbortRef.current?.abort(), []);
  const expiry = normalizeExpiryInput(v.expiry);
  const change = (k: keyof Item, val: string) => {
    if (
      k === "name" &&
      val.trim() !== v.name.trim() &&
      placementFallbackRoom !== undefined
    ) {
      setCustom(!availableRooms.includes(placementFallbackRoom));
      setPlacementFallbackRoom(undefined);
      set((prev) => ({
        ...prev,
        name: val,
        room: placementFallbackRoom,
        place: "",
        zoneId: "",
        zoneName: "",
      }));
      return;
    }
    if (k === "room" || k === "place") {
      setPlacementFallbackRoom(undefined);
      set((a) => ({ ...a, [k]: val, zoneId: "", zoneName: "" }));
    } else {
      set((a) => ({ ...a, [k]: val }));
    }
  };

  function changeExpiry(value: string) {
    change("expiry", value);
    if (error === "expiry") {
      const date = normalizeExpiryInput(value);
      if (!date || validDate(date)) setError(null);
    }
  }

  const currentTags = getItemTags(v);
  const candidateTags = normalizeTags([...currentTags, ...availableTags]);
  const isMed = isMedicineItem(v);
  const currentNote = getItemNote(v);
  const placementInputKey = JSON.stringify([
    v.name.trim(),
    currentTags,
    currentNote,
    expiry,
    v.barcode.trim(),
    v.pendingLocation,
  ]);
  const [initialPlacementInputKey] = useState(placementInputKey);
  const currentPlacementRequest =
    placementRequest?.inputKey === placementInputKey ? placementRequest : undefined;
  const aiSuggestions =
    currentPlacementRequest?.suggestions ??
    (initialPlacementInputKey === placementInputKey
      ? initialPlacementSuggestions
      : noPlacementSuggestions);
  const activePlacementController = currentPlacementRequest?.controller;
  const suggestingPlacement = Boolean(
    activePlacementController && !activePlacementController.signal.aborted,
  );
  const placementErr = currentPlacementRequest?.error;
  useEffect(() => () => placementAbortRef.current?.abort(), [placementInputKey]);

  const noteTitle = isMed ? "适应症与备注" : "用途与备注";
  const noteSummary = currentNote
    ? currentNote.replace(/\s+/g, " ")
    : isMed
      ? "选填，记录适应症、用法或注意事项"
      : "选填，记录用途、规格或注意事项";

  async function handleSuggestNote() {
    if (!onSuggestNote || suggesting) return;
    const cleanName = v.name.trim();
    if (!cleanName) {
      setNoteErr("请先填写物品名称");
      return;
    }
    suggestAbortRef.current?.abort();
    const ac = new AbortController();
    suggestAbortRef.current = ac;
    setSuggesting(true);
    setNoteErr("");
    try {
      const res = await onSuggestNote(cleanName, isMed, ac.signal);
      if (ac.signal.aborted) return;
      set((prev) => {
        const prevTags = getItemTags(prev);
        const nextTags =
          res.isMedicine &&
          !isMedicineItem(prev) &&
          prevTags.length < MAX_ITEM_TAGS
            ? normalizeTags([...prevTags, "药品"], MAX_ITEM_TAGS)
            : prevTags;
        return {
          ...prev,
          note: normalizeNote(res.note),
          tags: nextTags,
        };
      });
    } catch (e) {
      if (!ac.signal.aborted) {
        setNoteErr(e instanceof Error ? e.message : "补全失败，请稍后重试");
      }
    } finally {
      if (suggestAbortRef.current === ac) {
        setSuggesting(false);
      }
    }
  }

  function toggleTag(tagName: string) {
    if (currentTags.includes(tagName)) {
      setTagError("");
      set((prev) => ({
        ...prev,
        tags: getItemTags(prev).filter((t) => t !== tagName),
      }));
      return;
    }
    if (currentTags.length >= MAX_ITEM_TAGS) {
      setTagError(`每件物品最多添加 ${MAX_ITEM_TAGS} 个标签`);
      return;
    }
    setTagError("");
    set((prev) => ({
      ...prev,
      tags: normalizeTags([...getItemTags(prev), tagName], MAX_ITEM_TAGS),
    }));
  }

  function addCustomTag() {
    const clean = normalizeTag(newTag);
    if (!clean) {
      setTagError("请输入标签名称");
      return;
    }
    const matched = candidateTags.find(
      (t) => t.toLowerCase() === clean.toLowerCase(),
    );
    const tagToAdd = matched || clean;
    if (currentTags.includes(tagToAdd)) {
      setNewTag("");
      setTagError("");
      return;
    }
    if (currentTags.length >= MAX_ITEM_TAGS) {
      setTagError(`每件物品最多添加 ${MAX_ITEM_TAGS} 个标签`);
      return;
    }
    set((prev) => ({
      ...prev,
      tags: normalizeTags([...getItemTags(prev), tagToAdd], MAX_ITEM_TAGS),
    }));
    setNewTag("");
    setTagError("");
  }

  function save() {
    if (!v.name.trim()) return setError("name");
    if (!/^\d{1,7}$/.test(amount)) return setError("quantity");
    if (!v.room.trim()) {
      setShowLocation(true);
      return setError("room");
    }
    if (expiry && !validDate(expiry)) {
      setShowMore(true);
      return setError("expiry");
    }
    if (!/^\d{1,7}$/.test(minimum)) {
      setShowMore(true);
      return setError("minimum");
    }
    setError(null);
    const cleanPlace = v.place.trim();
    const selectedZone = cleanPlace && v.zoneId
      ? matchedZones.find((zone) => zone.id === v.zoneId)
      : undefined;
    onSave({
      ...v,
      name: v.name.trim(),
      room: v.room.trim(),
      place: cleanPlace,
      zoneId: selectedZone?.id || "",
      zoneName: selectedZone?.name ?? (cleanPlace && !v.zoneId ? v.zoneName || "" : ""),
      pendingLocation: undefined,
      unit: v.unit.trim() || "件",
      quantity: Number(amount),
      min: Number(minimum),
      expiry,
      tags: getItemTags(v),
      note: getItemNote(v),
      updated: Date.now(),
    });
  }

  const cleanRoom = v.room.trim();
  const cleanPlace = v.place.trim();
  const layoutUnitsInRoom = useMemo(
    () =>
      unitLayouts
        .filter((l) => !l.deleted && l.room === cleanRoom)
        .map((l) => l.name),
    [unitLayouts, cleanRoom],
  );
  const presetPlaces = useMemo(
    () =>
      !custom
        ? [...new Set([...(spacePlaces[v.room] || []), ...layoutUnitsInRoom])]
        : layoutUnitsInRoom,
    [custom, spacePlaces, v.room, layoutUnitsInRoom],
  );
  const matchedLayout = useMemo(
    () =>
      cleanRoom && cleanPlace
        ? unitLayouts.find(
            (l) => !l.deleted && l.room === cleanRoom && l.name === cleanPlace,
          )
        : undefined,
    [unitLayouts, cleanRoom, cleanPlace],
  );
  const matchedZones = useMemo(
    () => (matchedLayout ? resolveUnitZones(matchedLayout.layout) : []),
    [matchedLayout],
  );

  function editUnitLayout(openTemplates: boolean) {
    onEditUnitLayout?.(
      cleanRoom,
      cleanPlace,
      openTemplates,
      (layout, mergeMap = {}) => {
        const zones = layout ? collectZoneMap(layout) : undefined;
        set((prev) => {
          if (prev.room.trim() !== cleanRoom || prev.place.trim() !== cleanPlace) {
            return prev;
          }
          const zoneId = resolveMergedZoneId(prev.zoneId || "", mergeMap);
          const zoneName = zones?.get(zoneId) || "";
          return { ...prev, zoneId: zoneName ? zoneId : "", zoneName };
        });
      },
    );
  }

  useEffect(() => {
    if (!v.zoneId) return;
    const found = matchedZones.find((z) => z.id === v.zoneId);
    if (!found) {
      set((prev) =>
        prev.zoneId ? { ...prev, zoneId: "", zoneName: "" } : prev,
      );
    } else if (found.name !== (v.zoneName || "")) {
      set((prev) =>
        prev.zoneId === found.id ? { ...prev, zoneName: found.name } : prev,
      );
    }
  }, [matchedZones, v.zoneId, v.zoneName]);
  const activeCatalog = placementCatalog || emptyPlacementCatalog;
  const localSuggestions = useMemo(
    () =>
      recommendLocalPlacements(
        {
          itemId: item.id,
          name: v.name,
          tags: v.tags,
          note: v.note,
          barcode: v.barcode,
          pendingLocation: v.pendingLocation,
        },
        placedItems,
        activeCatalog,
      ),
    [
      item.id,
      v.name,
      v.tags,
      v.note,
      v.barcode,
      v.pendingLocation,
      placedItems,
      activeCatalog,
    ],
  );
  const visibleSuggestions = useMemo(() => {
    const out: PlacementSuggestion[] = [];
    const seen = new Set<string>();
    const pushUnique = (s: PlacementSuggestion) => {
      const key = `${s.room}\u0000${s.place}\u0000${s.zoneId}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(s);
    };
    for (const s of aiSuggestions) {
      if (out.length >= 3) break;
      const current = refreshPlacementSuggestion(s, activeCatalog);
      if (current) pushUnique(current);
    }
    const localCandidates = out.length
      ? localSuggestions.filter((s) => s.fromHistory)
      : localSuggestions;
    for (const s of localCandidates) {
      if (out.length >= 3) break;
      pushUnique(s);
    }
    return out;
  }, [activeCatalog, aiSuggestions, localSuggestions]);

  function applyPlacementSuggestion(suggestion: PlacementSuggestion) {
    const s = placementCatalog
      ? refreshPlacementSuggestion(suggestion, placementCatalog)
      : suggestion;
    if (!s) return;
    setPlacementFallbackRoom(undefined);
    setCustom(!availableRooms.includes(s.room));
    set((prev) => ({
      ...prev,
      room: s.room,
      place: s.place,
      zoneId: s.place ? s.zoneId : "",
      zoneName: s.place ? s.zoneName : "",
    }));
    if (error === "room" && s.room.trim()) {
      setError(null);
    }
  }

  async function handleSuggestPlacement() {
    if (!onSuggestPlacement || suggestingPlacement) return;
    const cleanName = v.name.trim();
    if (!cleanName) {
      setPlacementRequest({ inputKey: placementInputKey, error: "请先填写物品名称" });
      return;
    }
    placementAbortRef.current?.abort();
    const ac = new AbortController();
    placementAbortRef.current = ac;
    setPlacementRequest({
      inputKey: placementInputKey,
      controller: ac,
      suggestions: aiSuggestions,
    });
    try {
      const res = await onSuggestPlacement(
        {
          name: cleanName,
          tags: currentTags,
          note: currentNote,
          expiry,
          pendingLocation: v.pendingLocation,
          localHints: localSuggestions.filter((x) => x.fromHistory),
        },
        ac.signal,
      );
      if (ac.signal.aborted) return;
      setPlacementRequest({ inputKey: placementInputKey, suggestions: res });
    } catch (e) {
      if (!ac.signal.aborted) {
        setPlacementRequest({
          inputKey: placementInputKey,
          suggestions: aiSuggestions,
          error: e instanceof Error ? e.message : "推荐失败，请稍后重试",
        });
      }
    }
  }

  const baseLocationSummary = cleanRoom
    ? formatItemLocation(v)
    : "选择空间";
  const locationSummary =
    !showLocation && !cleanPlace && visibleSuggestions.length > 0
      ? `${baseLocationSummary} · 推荐 ${formatItemLocation(visibleSuggestions[0])}`
      : baseLocationSummary;
  const tagSummary = currentTags.length
    ? currentTags.map((t) => "#" + t).join("  ")
    : "选填，便于跨空间筛选";

  return (
    <View style={{ gap: 16 }}>
      <Field
        label="物品名称"
        placeholder="例如 每日鲜牛奶"
        value={v.name}
        onChange={(s) => change("name", s)}
      />
      {error === "name" && <T color={C.red}>{fieldErrors.name}</T>}
      <View style={[row, { gap: 10, alignItems: "flex-start" }]}>
        <Field flex label="数量" numeric value={amount} onChange={setAmount} />
        <Field
          flex
          label="单位"
          value={v.unit}
          onChange={(s) => change("unit", s)}
        />
      </View>
      {error === "quantity" && <T color={C.red}>{fieldErrors.quantity}</T>}
      {v.pendingLocation && (
        <T size={13} color={C.muted}>
          原位置 {formatItemLocation(v.pendingLocation)}
        </T>
      )}
      <EditorDisclosure
        title="收纳位置"
        summary={locationSummary}
        expanded={showLocation}
        onToggle={() => setShowLocation((open) => !open)}
      >
        <View style={{ gap: 8 }}>
          <View style={[between, { gap: 8 }]}>
            <T w="700" size={13}>
              收纳空间
            </T>
            {onSuggestPlacement && (
              <Btn
                label="AI 推荐位置"
                busy={suggestingPlacement}
                disabled={suggestingPlacement}
                onPress={() => void handleSuggestPlacement()}
                style={{
                  backgroundColor: C.green,
                  borderWidth: 1.2,
                  borderColor: C.line,
                  borderRadius: 14,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  ...row,
                  gap: 4,
                }}
              >
                <Sparkles size={13} color={C.ink} />
                <T size={12} w="700">
                  {suggestingPlacement ? "推荐中…" : "AI 推荐位置"}
                </T>
              </Btn>
            )}
          </View>
          {onSuggestPlacement && (
            <T size={12} color={C.muted}>
              点击后将物品名称、标签、备注、到期日、原位置、同类历史位置和家庭收纳目录发送给你配置的 AI 服务。
            </T>
          )}
          {!!placementErr && (
            <T size={12} color={C.red}>
              {placementErr}
            </T>
          )}
          <PlacementSuggestionList
            suggestions={visibleSuggestions}
            currentRoom={v.room}
            currentPlace={v.place}
            currentZoneId={v.zoneId || ""}
            onSelect={applyPlacementSuggestion}
          />
          <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
            {availableRooms.map((r) => (
              <Chip
                key={r}
                title={r}
                active={!custom && r === v.room}
                onPress={() => {
                  setCustom(false);
                  change("room", r);
                }}
              />
            ))}
            <Chip
              title="自定义"
              active={custom}
              onPress={() => {
                if (!custom) {
                  setCustom(true);
                  change("room", "");
                }
              }}
            />
          </View>
          {custom && (
            <Field
              label="空间名称"
              placeholder="例如 书房"
              value={v.room}
              onChange={(s) => change("room", s)}
            />
          )}
          {error === "room" && <T color={C.red}>{fieldErrors.room}</T>}
        </View>
        <View style={{ gap: 8 }}>
          <Field
            label="收纳单元"
            placeholder="例如 衣柜、冰箱、书桌洞洞板"
            value={v.place}
            onChange={(s) => change("place", s)}
          />
          {presetPlaces.length > 0 && (
            <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
              {presetPlaces.map((p) => (
                <Chip
                  key={p}
                  title={p}
                  active={v.place === p}
                  onPress={() => change("place", p)}
                />
              ))}
            </View>
          )}
          {matchedLayout ? (
            <View
              style={{
                marginTop: 4,
                gap: 8,
                borderTopWidth: 1,
                borderTopColor: "#e6e5da",
                paddingTop: 10,
              }}
            >
              <View style={between}>
                <T size={12} w="700">
                  点选内部区域（选填）
                </T>
                {onEditUnitLayout && (
                  <Btn
                    label="调整单元结构"
                    onPress={() => editUnitLayout(false)}
                    style={[row, { gap: 4 }]}
                  >
                    <LayoutGrid size={12} color={C.muted} />
                    <T size={12} color={C.muted} w="600">
                      调整结构
                    </T>
                  </Btn>
                )}
              </View>
              <UnitDiagram
                layout={matchedLayout.layout}
                aspectW={matchedLayout.aspectW}
                aspectH={matchedLayout.aspectH}
                width={Math.max(180, Math.min(winWidth, 496) - 88)}
                maxHeight={190}
                variant="browse"
                selectedZoneId={v.zoneId || ""}
                onSelectZone={(zid) => {
                  const zone = matchedZones.find((z) => z.id === zid);
                  if (!zone) return;
                  setPlacementFallbackRoom(undefined);
                  set((prev) =>
                    prev.zoneId === zid
                      ? { ...prev, zoneId: "", zoneName: "" }
                      : { ...prev, zoneId: zone.id, zoneName: zone.name },
                  );
                }}
              />
              {!!v.zoneName && (
                <View style={between}>
                  <T size={12} color={C.muted}>
                    已选区域：{v.zoneName}
                  </T>
                  <Btn
                    label="清除区域选择"
                    onPress={() => {
                      setPlacementFallbackRoom(undefined);
                      set((prev) => ({ ...prev, zoneId: "", zoneName: "" }));
                    }}
                  >
                    <T size={12} color={C.muted}>
                      清除
                    </T>
                  </Btn>
                </View>
              )}
            </View>
          ) : (
            !!cleanRoom &&
            !!cleanPlace &&
            !!onEditUnitLayout && (
              <Btn
                label="设置内部区域图"
                onPress={() => editUnitLayout(true)}
                style={{
                  alignSelf: "flex-start",
                  ...row,
                  gap: 5,
                  paddingVertical: 4,
                }}
              >
                <LayoutGrid size={13} color={C.muted} />
                <T size={12} color={C.muted} w="600">
                  为「{cleanPlace}」设置内部区域图 ›
                </T>
              </Btn>
            )
          )}
        </View>
      </EditorDisclosure>
      <EditorDisclosure
        title="标签"
        summary={tagSummary}
        expanded={showTags}
        onToggle={() => setShowTags((open) => !open)}
      >
        <View style={between}>
          <T size={13} w="700">
            选择标签
          </T>
          <T size={11} color={C.muted}>
            {currentTags.length}/{MAX_ITEM_TAGS}
          </T>
        </View>
        {candidateTags.length > 0 ? (
          <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
            {candidateTags.map((t) => (
              <TagPill
                key={t}
                title={t}
                prefix="#"
                active={currentTags.includes(t)}
                onPress={() => toggleTag(t)}
              />
            ))}
          </View>
        ) : (
          <T size={12} color={C.muted}>
            暂无常用标签，可在下方新增
          </T>
        )}
        <View style={[row, { gap: 8, alignItems: "flex-end" }]}>
          <Field
            flex
            label="新增标签"
            placeholder="例如 常备、山姆、宝宝"
            value={newTag}
            onChange={(s) => {
              setNewTag(s);
              if (tagError) setTagError("");
            }}
            onSubmit={addCustomTag}
          />
          <Btn
            label="添加标签"
            onPress={addCustomTag}
            style={{
              ...box,
              minHeight: 44,
              paddingHorizontal: 16,
              backgroundColor: C.yellow,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <T size={14} w="800">
              添加
            </T>
          </Btn>
        </View>
        {!!tagError && (
          <T size={12} color={C.red}>
            {tagError}
          </T>
        )}
      </EditorDisclosure>
      <EditorDisclosure
        title={noteTitle}
        summary={noteSummary}
        expanded={showNote}
        onToggle={() => setShowNote((open) => !open)}
      >
        <View style={[between, { gap: 8 }]}>
          <T size={13} w="700">
            {isMed ? "适应症与用法备注" : "用途与备注"}
          </T>
          {onSuggestNote && (
            <Btn
              label={isMed ? "AI 补全适应症" : "AI 补全说明"}
              disabled={suggesting}
              onPress={() => void handleSuggestNote()}
              style={{
                backgroundColor: C.green,
                borderWidth: 1.2,
                borderColor: C.line,
                borderRadius: 14,
                paddingHorizontal: 10,
                paddingVertical: 5,
                ...row,
                gap: 4,
              }}
            >
              <Sparkles size={13} color={C.ink} />
              <T size={12} w="700">
                {suggesting
                  ? "补全中…"
                  : isMed
                    ? "AI 补全适应症"
                    : "AI 补全说明"}
              </T>
            </Btn>
          )}
        </View>
        <TextInput
          ref={noteInputRef}
          onFocus={onNoteFocus}
          multiline
          textAlignVertical="top"
          maxLength={MAX_NOTE_LENGTH}
          accessibilityLabel={noteTitle}
          placeholder={
            isMed
              ? "例如 发烧、头痛、牙痛；成人一次1粒，饭后服"
              : "例如 规格、适用型号、购买渠道或注意事项"
          }
          placeholderTextColor="#93958b"
          value={v.note || ""}
          onChangeText={(s) => {
            change("note", s);
            if (noteErr) setNoteErr("");
          }}
          style={{
            ...box,
            borderColor: "#c1c4b6",
            backgroundColor: C.white,
            fontFamily: font,
            color: C.ink,
            paddingHorizontal: 12,
            paddingVertical: 10,
            fontSize: 14,
            lineHeight: 20,
            minHeight: 88,
            minWidth: 0,
            width: "100%",
          }}
        />
        <View style={[between, { gap: 8 }]}>
          {isMed ? (
            <T size={11} color={C.muted} style={{ flex: 1 }}>
              搜发烧、拉肚子等口语症状也会自动匹配
            </T>
          ) : (
            <View />
          )}
          <T size={11} color={C.muted}>
            {Array.from(v.note || "").length}/{MAX_NOTE_LENGTH}
          </T>
        </View>
        {!!noteErr && (
          <T size={12} color={C.red}>
            {noteErr}
          </T>
        )}
      </EditorDisclosure>
      <EditorDisclosure
        title="更多选项"
        summary="到期日、补货线、条码、图片和图标"
        expanded={showMore}
        onToggle={() => setShowMore((open) => !open)}
      >
        <View style={[row, { gap: 8, alignItems: "flex-end" }]}>
          <Field
            flex
            label="到期日（选填）"
            placeholder="YYYY-MM-DD"
            value={v.expiry}
            onChange={changeExpiry}
          />
          <Circle
            label="打开日期选择"
            size={44}
            onPress={() => {
              Keyboard.dismiss();
              setShowDatePicker(true);
            }}
          >
            <CalendarDays size={19} color={C.ink} />
          </Circle>
        </View>
        {error === "expiry" && <T color={C.red}>{fieldErrors.expiry}</T>}
        {showDatePicker && (
          <DatePicker
            value={expiry}
            onClose={() => setShowDatePicker(false)}
            onSelect={(date) => {
              changeExpiry(date);
              setShowDatePicker(false);
            }}
          />
        )}
        <Field label="补货线" numeric value={minimum} onChange={setMinimum} />
        {error === "minimum" && <T color={C.red}>{fieldErrors.minimum}</T>}
        <Field
          label="商品条码（选填）"
          value={v.barcode}
          onChange={(s) => change("barcode", s)}
          placeholder="商品包装上的条码数字"
        />
        <ItemAppearance
          item={v}
          onChange={(appearance) => set((draft) => ({ ...draft, ...appearance }))}
        />
      </EditorDisclosure>
      <Primary
        label={v.pendingLocation ? "保存新位置" : "保存物品"}
        loading={saving}
        onPress={save}
      />
    </View>
  );
}
export function Detail({
  item,
  days,
  unitLayout,
  onOpenUnit,
  onEdit,
  onSave,
  onDelete,
  onTag,
}: {
  item: Item;
  days: number;
  unitLayout?: UnitLayoutRecord;
  onOpenUnit?: (room: string, unitName: string, zoneId?: string) => void;
  onEdit: () => void;
  onSave: (i: Item) => void;
  onDelete: () => void;
  onTag?: (tag: string) => void;
}) {
  const [confirm, ask] = useState(false);
  const left = daysLeft(item.expiry);
  const tags = getItemTags(item);
  const note = getItemNote(item);
  const isMed = isMedicineItem(item);
  return (
    <View style={{ gap: 17 }}>
      <View style={[row, { gap: 16 }]}>
        <ItemPhotoThumbnail item={item} size={80} radius={15} />
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <T size={22} w="800">
            {item.name}
          </T>
          <T color={C.muted}>
            {dueSoon(item, days)
              ? expText(left)
              : needsStock(item)
                ? "需要补货"
                : "已收录"}
          </T>
        </View>
      </View>
      <View style={{ ...box, padding: 15, gap: 16, backgroundColor: C.white }}>
        {[
          [MapPin, "存放位置", formatItemLocation(item)],
          ...(item.pendingLocation
            ? [[MapPin, "原位置", formatItemLocation(item.pendingLocation)]]
            : []),
          [CalendarDays, "到期日期", item.expiry || "未设置"],
          [Package, "补货线", item.min + " " + item.unit],
          ...(item.barcode ? [[Barcode, "条形码", item.barcode]] : []),
        ].map(([Icon, label, val]) => {
          const I = Icon as typeof MapPin;
          return (
            <View
              key={String(label)}
              style={[between, { gap: 12, alignItems: "flex-start" }]}
            >
              <View style={[row, { gap: 7, flexShrink: 0 }]}>
                <View style={{ flexShrink: 0 }}>
                  <I size={16} color={C.muted} />
                </View>
                <T color={C.muted} size={13}>
                  {String(label)}
                </T>
              </View>
              <T
                w="600"
                size={13}
                style={{ flex: 1, minWidth: 0, textAlign: "right" }}
              >
                {String(val)}
              </T>
            </View>
          );
        })}
        {unitLayout && (
          <Btn
            label="查看单元内部位置图"
            onPress={() => onOpenUnit?.(item.room, item.place, item.zoneId)}
            style={{
              ...box,
              borderColor: "#d6d5c8",
              backgroundColor: "#f7f6ee",
              padding: 10,
              ...row,
              gap: 12,
            }}
          >
            <UnitDiagram
              layout={unitLayout.layout}
              aspectW={unitLayout.aspectW}
              aspectH={unitLayout.aspectH}
              width={72}
              maxHeight={72}
              variant="mini"
              selectedZoneId={item.zoneId || ""}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <T size={13} w="700" lines={1}>
                {item.room} / {item.place}
              </T>
              <T size={12} color={C.muted} lines={1}>
                {item.zoneName
                  ? `所在区域：${item.zoneName}`
                  : "尚未指定内部区域"}
              </T>
              <View style={[row, { gap: 3 }]}>
                <T size={11} color={C.ink} w="700">
                  查看整单元分布
                </T>
                <ChevronRight size={13} color={C.ink} />
              </View>
            </View>
          </Btn>
        )}
        <View style={[between, { gap: 12, alignItems: "flex-start" }]}>
          <View
            style={[
              row,
              { gap: 7, flexShrink: 0, paddingVertical: tags.length ? 4 : 0 },
            ]}
          >
            <View style={{ flexShrink: 0 }}>
              <Tag size={16} color={C.muted} />
            </View>
            <T color={C.muted} size={13}>
              标签
            </T>
          </View>
          {tags.length ? (
            <View
              style={{
                flex: 1,
                minWidth: 0,
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "flex-end",
                gap: 6,
              }}
            >
              {tags.map((t) => (
                <TagPill
                  key={t}
                  title={t}
                  prefix="#"
                  label={"筛选标签 " + t}
                  onPress={onTag ? () => onTag(t) : undefined}
                />
              ))}
            </View>
          ) : (
            <T
              w="600"
              size={13}
              style={{ flex: 1, minWidth: 0, textAlign: "right" }}
            >
              未设置
            </T>
          )}
        </View>
        {note ? (
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: C.gray,
              paddingTop: 12,
              gap: 6,
            }}
          >
            <View style={[row, { gap: 7 }]}>
              <View style={{ flexShrink: 0 }}>
                <FileText size={16} color={C.muted} />
              </View>
              <T color={C.muted} size={13}>
                {isMed ? "适应症与备注" : "用途与备注"}
              </T>
            </View>
            <T size={13} style={{ lineHeight: 20 }}>
              {note}
            </T>
          </View>
        ) : isMed ? (
          <View style={[between, { gap: 12, alignItems: "flex-start" }]}>
            <View style={[row, { gap: 7, flexShrink: 0 }]}>
              <View style={{ flexShrink: 0 }}>
                <FileText size={16} color={C.muted} />
              </View>
              <T color={C.muted} size={13}>
                适应症与备注
              </T>
            </View>
            <T
              w="600"
              size={13}
              style={{ flex: 1, minWidth: 0, textAlign: "right" }}
            >
              未填写
            </T>
          </View>
        ) : null}
      </View>
      {isMed && !!note && (
        <T
          size={11}
          color={C.muted}
          style={{ marginTop: -8, paddingHorizontal: 4 }}
        >
          备注仅供家庭整理查找，具体用药请以说明书或医嘱为准
        </T>
      )}
      <View style={[between, { gap: 12 }]}>
        <T w="700" style={{ flexShrink: 0 }}>
          现有数量
        </T>
        <View style={[row, { gap: 15 }]}>
          <Circle
            onPress={() =>
              item.quantity > 0 &&
              onSave({
                ...item,
                quantity: item.quantity - 1,
                updated: Date.now(),
              })
            }
            label="消耗一件"
          >
            <Minus size={17} />
          </Circle>
          <T w="800" size={18}>
            {item.quantity} {item.unit}
          </T>
          <Circle
            onPress={() =>
              onSave({
                ...item,
                quantity: item.quantity + 1,
                updated: Date.now(),
              })
            }
            label="补货一件"
          >
            <Plus size={17} />
          </Circle>
        </View>
      </View>
      <Primary label={item.pendingLocation ? "重新归位" : "编辑物品"} onPress={onEdit} />
      {confirm ? (
        <View style={{ gap: 10 }}>
          <T color={C.red}>确定删除「{item.name}」？</T>
          <View style={[row, { justifyContent: "space-between" }]}>
            <Btn onPress={() => ask(false)}>
              <T>保留物品</T>
            </Btn>
            <Btn onPress={onDelete}>
              <T color={C.red} w="700">
                确认删除
              </T>
            </Btn>
          </View>
        </View>
      ) : (
        <Btn
          onPress={() => ask(true)}
          style={[row, { justifyContent: "center", gap: 5, padding: 6 }]}
        >
          <Trash2 size={14} color={C.muted} />
          <T color={C.muted} size={13}>
            删除物品
          </T>
        </Btn>
      )}
    </View>
  );
}
