import { View } from "react-native";
import {
  ArrowUpRight,
  ArrowRight,
  MapPin,
  CalendarDays,
  Hourglass,
  ShoppingBasket,
} from "lucide-react-native";
import { C, T, Btn, H, box, row, between, Empty } from "./ui";
import { HouseArt, ActionArt, ItemArt } from "./Art";
import { Item, daysLeft, expText, dueSoon, needsStock } from "./model";
export type Action = "scan" | "ai" | "edit";
const entries: { id: Action; label: string; color: string }[] = [
  { id: "scan", label: "扫码添加", color: C.blue },
  { id: "ai", label: "AI 识物", color: C.green },
  { id: "edit", label: "手动录入", color: C.peach },
];
export function QuickActions({ onAction }: { onAction: (a: Action) => void }) {
  return (
    <View style={[row, { gap: 10 }]}>
      {entries.map((e) => (
        <Btn
          key={e.id}
          onPress={() => onAction(e.id)}
          style={{
            ...box,
            flex: 1,
            backgroundColor: e.color,
            paddingHorizontal: 12,
            paddingTop: 10,
            paddingBottom: 10,
            borderBottomWidth: 3,
          }}
        >
          <View style={between}>
            <ActionArt kind={e.id} />
            <View
              style={{ alignSelf: "flex-start", marginTop: 1, opacity: 0.7 }}
            >
              <ArrowUpRight size={13} color={C.ink} />
            </View>
          </View>
          <T size={15} w="800" style={{ marginTop: 5 }}>
            {e.label}
          </T>
        </Btn>
      ))}
    </View>
  );
}
const artColors: Record<string, string> = {
  milk: "#e0eced",
  tissue: "#e6eddb",
  oil: "#f3ebcf",
  med: "#eee1d2",
  soap: "#f6e7dc",
  box: "#eae4d6",
};
export function ItemList({
  items,
  days,
  onItem,
  empty = "这里还没有物品",
}: {
  items: Item[];
  days: number;
  onItem: (i: Item) => void;
  empty?: string;
}) {
  return items.length ? (
    <View style={{ ...box, backgroundColor: C.white, paddingHorizontal: 13 }}>
      {items.map((it, i) => {
        const left = daysLeft(it.expiry),
          exp = dueSoon(it, days),
          low = needsStock(it);
        return (
          <Btn
            key={it.id}
            onPress={() => onItem(it)}
            style={[
              row,
              {
                gap: 12,
                paddingVertical: 11,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: "#dddcd1",
              },
            ]}
          >
            <View
              style={{
                width: 48,
                height: 48,
                backgroundColor: artColors[it.kind] || artColors.box,
                borderRadius: 10,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ItemArt kind={it.kind} size={47} />
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <T w="700" size={15} lines={1}>
                {it.name}
              </T>
              <View style={[row, { gap: 3 }]}>
                <MapPin size={12} color={C.muted} />
                <T color={C.muted} size={11} lines={1}>
                  {it.room}
                  {it.place ? " / " + it.place : ""}
                </T>
              </View>
            </View>
            <View style={{ alignItems: "flex-end", gap: 5 }}>
              <T size={13} w="700">
                {it.quantity}{" "}
                <T size={12} color={C.muted}>
                  {it.unit}
                </T>
              </T>
              {(exp || low) && (
                <View
                  style={{
                    paddingVertical: 2,
                    paddingHorizontal: 6,
                    borderRadius: 5,
                    backgroundColor: exp ? "#fbe1d5" : "#f9ebbe",
                  }}
                >
                  <T size={10} w="600" color={exp ? "#9a4c3c" : "#8a661d"}>
                    {exp ? expText(left) : "待补货"}
                  </T>
                </View>
              )}
            </View>
          </Btn>
        );
      })}
    </View>
  ) : (
    <Empty>{empty}</Empty>
  );
}
function AlertCard({
  type,
  count,
  onPress,
}: {
  type: "expiry" | "stock";
  count: number;
  onPress: () => void;
}) {
  const isExp = type === "expiry",
    Icon = isExp ? Hourglass : ShoppingBasket;
  return (
    <Btn
      onPress={onPress}
      style={{
        ...box,
        flex: 1,
        paddingHorizontal: 13,
        paddingVertical: 11,
        backgroundColor: isExp ? "#f8d8cb" : "#f6eac0",
      }}
    >
      <View style={[row, { gap: 6 }]}>
        <Icon strokeWidth={1.9} size={17} color={C.ink} />
        <T size={14} w="700">
          {isExp ? "即将到期" : "需要补货"}
        </T>
      </View>
      <View style={[between, { alignItems: "flex-end", marginTop: 3 }]}>
        <View style={[row, { alignItems: "baseline", gap: 5 }]}>
          <T size={35} w="800" style={{ letterSpacing: -1.7, lineHeight: 40 }}>
            {String(count).padStart(2, "0")}
          </T>
          <T size={12}>项</T>
        </View>
        <View
          style={{
            width: 22,
            height: 22,
            borderWidth: 1,
            borderColor: "#6d6a50",
            borderRadius: 11,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 4,
          }}
        >
          <ArrowRight size={13} color={C.ink} />
        </View>
      </View>
    </Btn>
  );
}
export default function Home({
  items,
  days,
  width,
  onAction,
  onAlert,
  onItem,
  allItems,
  allRooms,
}: {
  items: Item[];
  days: number;
  width: number;
  onAction: (a: Action) => void;
  onAlert: (t: "all" | "expiry" | "stock") => void;
  onItem: (i: Item) => void;
  allItems: () => void;
  allRooms: () => void;
}) {
  const now = new Date(),
    narrow = width < 365,
    artW = width < 410 ? 175 : 209;
  const roomCount = new Set(items.map((i) => i.room)).size;
  return (
    <View style={{ gap: 21 }}>
      <View
        style={{
          ...box,
          borderRadius: 17,
          backgroundColor: "#ffdf78",
          minHeight: 172,
          padding: 17,
          overflow: "hidden",
          borderBottomWidth: 3,
        }}
      >
        <View
          pointerEvents="none"
          style={{ position: "absolute", right: -2, bottom: 1 }}
        >
          <HouseArt width={artW} height={artW * 0.76} />
        </View>
        <View
          style={{
            alignSelf: "flex-start",
            ...row,
            gap: 5,
            backgroundColor: "#fff0bb",
            borderColor: "#b7a059",
            borderWidth: 1,
            borderRadius: 20,
            paddingHorizontal: 8,
            paddingVertical: 3,
          }}
        >
          <CalendarDays size={11} color={C.ink} />
          <T size={10} w="600">
            {now.getMonth() + 1}月{now.getDate()}日 · 星期
            {"日一二三四五六"[now.getDay()]}
          </T>
        </View>
        <T
          size={narrow ? 29 : 34}
          w="900"
          style={{ letterSpacing: -1.2, marginTop: 7 }}
        >
          我家一览
        </T>
        <View style={[row, { gap: narrow ? 12 : 17, marginTop: 10 }]}>
          <Btn onPress={allItems}>
            <T size={27} w="800" style={{ lineHeight: 31, letterSpacing: -1 }}>
              {items.reduce((a, i) => a + i.quantity, 0)}
              <T size={12} w="700">
                {" "}
                件
              </T>
            </T>
            <T size={11} color="#625a3c">
              在册物品
            </T>
          </Btn>
          <View style={{ height: 27, width: 1, backgroundColor: "#b9a263" }} />
          <Btn onPress={allRooms}>
            <T size={27} w="800" style={{ lineHeight: 31 }}>
              {roomCount}
              <T size={12} w="700">
                {" "}
                个
              </T>
            </T>
            <T size={11} color="#625a3c">
              收纳空间
            </T>
          </Btn>
        </View>
      </View>
      <View>
        <H title="快捷录入" />
        <QuickActions onAction={onAction} />
      </View>
      <View>
        <H title="待办提醒" link="全部提醒" onPress={() => onAlert("all")} />
        <View style={[row, { gap: 10 }]}>
          <AlertCard
            type="expiry"
            count={items.filter((i) => dueSoon(i, days)).length}
            onPress={() => onAlert("expiry")}
          />
          <AlertCard
            type="stock"
            count={items.filter(needsStock).length}
            onPress={() => onAlert("stock")}
          />
        </View>
      </View>
      <View>
        <H title="最近物品" link="查看全部" onPress={allItems} />
        <ItemList items={items.slice(0, 4)} days={days} onItem={onItem} />
      </View>
    </View>
  );
}
