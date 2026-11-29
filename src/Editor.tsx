import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  TextInput,
  TextStyle,
  View,
} from "react-native";
import {
  Minus,
  Plus,
  Trash2,
  MapPin,
  CalendarDays,
  Package,
  Barcode,
  Camera,
  ImagePlus,
  Search,
  Sparkles,
  X,
} from "lucide-react-native";
import {
  T,
  Field,
  Primary,
  Chip,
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
  validDate,
  daysLeft,
  expText,
  dueSoon,
  needsStock,
} from "./model";
import { ItemArt, ItemVisual, OnlineIcon } from "./Art";
import {
  iconCategories,
  localKinds,
  searchOnlineIcons,
  isValidIconId,
} from "./icons";
import { pickItemImage } from "./device";
import { useKeyboardInputFocus } from "./KeyboardAvoid";
export function Editor({
  item,
  availableRooms,
  spacePlaces,
  onSave,
}: {
  item: Item;
  availableRooms: string[];
  spacePlaces: Record<string, string[]>;
  onSave: (i: Item) => void;
}) {
  const [v, set] = useState(item),
    [custom, setCustom] = useState(false),
    [amount, setAmount] = useState(String(v.quantity)),
    [minimum, setMinimum] = useState(String(v.min)),
    [error, err] = useState(""),
    [showIcons, setShowIcons] = useState(false),
    [iconCat, setIconCat] = useState(iconCategories[0].id),
    [iconQuery, setIconQuery] = useState(""),
    [searching, setSearching] = useState(false),
    [searchResults, setSearchResults] = useState<string[]>([]),
    [searchErr, setSearchErr] = useState(""),
    [imgError, setImgError] = useState("");
  const iconInputRef = useRef<TextInput>(null);
  const onIconFocus = useKeyboardInputFocus(iconInputRef);
  const change = (k: keyof Item, val: string) =>
    set((a) => ({ ...a, [k]: val }));

  useEffect(() => {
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
  }, [iconQuery]);

  async function chooseImage(camera: boolean) {
    try {
      setImgError("");
      const uri = await pickItemImage(camera);
      if (uri) change("image", uri);
    } catch (e) {
      setImgError(e instanceof Error ? e.message : "读取图片失败");
    }
  }

  function save() {
    if (!v.room.trim()) return err("请填写空间名称");
    if (!v.name.trim()) return err("请填写物品名称");
    if (!/^\d{1,7}$/.test(amount) || !/^\d{1,7}$/.test(minimum))
      return err("数量和补货线应为 0 至 9999999 的整数");
    if (v.expiry && !validDate(v.expiry))
      return err("请输入有效日期，例如 2027-06-30");
    onSave({
      ...v,
      name: v.name.trim(),
      room: v.room.trim(),
      place: v.place.trim(),
      unit: v.unit.trim() || "件",
      quantity: Number(amount),
      min: Number(minimum),
      updated: Date.now(),
    });
  }

  const presetPlaces = !custom ? spacePlaces[v.room] || [] : [];
  const activeCategory = iconCategories.find((c) => c.id === iconCat);

  return (
    <View style={{ gap: 16 }}>
      <Field
        label="物品名称"
        placeholder="例如 每日鲜牛奶"
        value={v.name}
        onChange={(s) => change("name", s)}
      />
      <View
        style={{
          ...box,
          borderColor: "#d1d3c7",
          backgroundColor: C.white,
          padding: 13,
          gap: 12,
        }}
      >
        <View style={[row, { gap: 12, alignItems: "center" }]}>
          <View style={{ flexShrink: 0 }}>
            <ItemVisual item={v} size={60} radius={13} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
            <View style={{ gap: 2 }}>
              <T size={13} w="700">
                物品图标与图片
              </T>
              <T size={11} color={C.muted}>
                {v.image
                  ? "已添加图片（优先显示）"
                  : isValidIconId(v.icon)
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
              {!!v.image && (
                <Btn
                  label="移除图片"
                  onPress={() => change("image", "")}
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
            {!!v.image && (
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
                    const selected = v.icon === id;
                    return (
                      <Btn
                        key={id}
                        label={"选择图标 " + id}
                        onPress={() => change("icon", id)}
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
                  const selected = !isValidIconId(v.icon) && v.kind === k.id;
                  return (
                    <Btn
                      key={k.id}
                      label={"选择手绘 " + k.label}
                      onPress={() =>
                        set((a) => ({ ...a, kind: k.id, icon: "" }))
                      }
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
                  const selected = v.icon === id;
                  return (
                    <Btn
                      key={id}
                      label={"选择图标 " + id}
                      onPress={() => change("icon", id)}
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
      <View style={[row, { gap: 10, alignItems: "flex-start" }]}>
        <Field flex label="数量" numeric value={amount} onChange={setAmount} />
        <Field
          flex
          label="单位"
          value={v.unit}
          onChange={(s) => change("unit", s)}
        />
      </View>
      <View style={{ gap: 8 }}>
        <T w="700" size={13}>
          收纳空间
        </T>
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
              setCustom(true);
              change("room", "");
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
      </View>
      <View style={{ gap: 8 }}>
        <Field
          label="具体位置"
          placeholder="例如 冰箱冷藏层"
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
      </View>
      <View style={[row, { gap: 10, alignItems: "flex-start" }]}>
        <Field
          flex
          label="到期日（选填）"
          placeholder="YYYY-MM-DD"
          value={v.expiry}
          onChange={(s) => change("expiry", s)}
        />
        <Field
          flex
          label="补货线"
          numeric
          value={minimum}
          onChange={setMinimum}
        />
      </View>
      <Field
        label="商品条码（选填）"
        value={v.barcode}
        onChange={(s) => change("barcode", s)}
        placeholder="商品包装上的条码数字"
      />
      {!!error && <T color={C.red}>{error}</T>}
      <Primary label="保存物品" onPress={save} />
    </View>
  );
}
export function Detail({
  item,
  days,
  onEdit,
  onSave,
  onDelete,
}: {
  item: Item;
  days: number;
  onEdit: () => void;
  onSave: (i: Item) => void;
  onDelete: () => void;
}) {
  const [confirm, ask] = useState(false);
  const left = daysLeft(item.expiry);
  return (
    <View style={{ gap: 17 }}>
      <View style={[row, { gap: 16 }]}>
        <View style={{ flexShrink: 0 }}>
          <ItemVisual item={item} size={80} radius={15} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <T
            size={22}
            w="800"
            style={
              Platform.OS === "web"
                ? ({ overflowWrap: "anywhere" } as TextStyle)
                : undefined
            }
          >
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
          [
            MapPin,
            "存放位置",
            item.room + (item.place ? " / " + item.place : ""),
          ],
          [CalendarDays, "到期日期", item.expiry || "未设置"],
          [Package, "补货线", item.min + " " + item.unit],
          ...(item.barcode ? [[Barcode, "条形码", item.barcode]] : []),
        ].map(([Icon, label, val]) => {
          const I = Icon as typeof MapPin;
          const webWrap =
            Platform.OS === "web"
              ? ({
                  overflowWrap: "anywhere",
                  wordBreak: "break-word",
                } as TextStyle)
              : undefined;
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
                style={
                  webWrap
                    ? [{ flex: 1, minWidth: 0, textAlign: "right" }, webWrap]
                    : { flex: 1, minWidth: 0, textAlign: "right" }
                }
              >
                {String(val)}
              </T>
            </View>
          );
        })}
      </View>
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
      <Primary label="编辑物品" onPress={onEdit} />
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
