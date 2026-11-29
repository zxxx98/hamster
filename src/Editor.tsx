import { useState } from "react";
import { View } from "react-native";
import {
  Minus,
  Plus,
  Trash2,
  MapPin,
  CalendarDays,
  Package,
  Barcode,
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
} from "./ui";
import {
  Item,
  validDate,
  daysLeft,
  expText,
  dueSoon,
  needsStock,
} from "./model";
import { ItemArt } from "./Art";
export function Editor({
  item,
  availableRooms,
  onSave,
}: {
  item: Item;
  availableRooms: string[];
  onSave: (i: Item) => void;
}) {
  const [v, set] = useState(item),
    [custom, setCustom] = useState(false),
    [amount, setAmount] = useState(String(v.quantity)),
    [minimum, setMinimum] = useState(String(v.min)),
    [error, err] = useState("");
  const change = (k: keyof Item, val: string) =>
    set((a) => ({ ...a, [k]: val }));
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
  return (
    <View style={{ gap: 16 }}>
      <Field
        label="物品名称"
        placeholder="例如 每日鲜牛奶"
        value={v.name}
        onChange={(s) => change("name", s)}
      />
      <View style={[row, { gap: 10 }]}>
        <Field label="数量" numeric value={amount} onChange={setAmount} />
        <Field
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
      <Field
        label="具体位置"
        placeholder="例如 冰箱冷藏层"
        value={v.place}
        onChange={(s) => change("place", s)}
      />
      <View style={[row, { gap: 10 }]}>
        <Field
          label="到期日（选填）"
          placeholder="YYYY-MM-DD"
          value={v.expiry}
          onChange={(s) => change("expiry", s)}
        />
        <Field label="补货线" numeric value={minimum} onChange={setMinimum} />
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
        <View
          style={{ backgroundColor: "#e9edde", borderRadius: 15, padding: 7 }}
        >
          <ItemArt kind={item.kind} size={72} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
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
          return (
            <View key={String(label)} style={between}>
              <View style={[row, { gap: 7 }]}>
                <I size={16} color={C.muted} />
                <T color={C.muted} size={13}>
                  {String(label)}
                </T>
              </View>
              <T w="600" size={13}>
                {String(val)}
              </T>
            </View>
          );
        })}
      </View>
      <View style={between}>
        <T w="700">现有数量</T>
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
