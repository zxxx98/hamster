import { memo } from "react";
import { View } from "react-native";
import {
  ArrowUpRight,
  ArrowRight,
  MapPin,
  Sunrise,
  Sun,
  Moon,
  Hourglass,
  ShoppingBasket,
} from "lucide-react-native";
import { C, T, Btn, H, box, row, between, Empty } from "./ui";
import { HouseArt, ActionArt, ItemVisual } from "./Art";
import {
  Item,
  DayPeriod,
  dayPeriod,
  periodLabel,
  daysLeft,
  expText,
  dueSoon,
  needsStock,
  formatItemLocation,
} from "./model";
export type Action = "scan" | "ai" | "edit";
const entries: { id: Action; label: string; color: string }[] = [
  { id: "scan", label: "扫码添加", color: C.blue },
  { id: "ai", label: "AI 识物", color: C.green },
  { id: "edit", label: "手动录入", color: C.peach },
];
export const QuickActions = memo(function QuickActions({
  onAction,
}: {
  onAction: (a: Action) => void;
}) {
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
});
export const ItemList = memo(function ItemList({
  items,
  days,
  onItem,
  empty = "这里还没有物品",
  noteHints,
}: {
  items: Item[];
  days: number;
  onItem: (i: Item) => void;
  empty?: string;
  noteHints?: Record<string, string>;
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
            <View style={{ flexShrink: 0 }}>
              <ItemVisual item={it} size={48} radius={10} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
              <T w="700" size={15} lines={1}>
                {it.name}
              </T>
              <View style={[row, { gap: 3, minWidth: 0 }]}>
                <View style={{ flexShrink: 0 }}>
                  <MapPin size={12} color={C.muted} />
                </View>
                <T
                  color={C.muted}
                  size={11}
                  lines={1}
                  style={{ flex: 1, minWidth: 0 }}
                >
                  {it.pendingLocation
                    ? `待归位 · 原位置 ${formatItemLocation(it.pendingLocation)}`
                    : formatItemLocation(it)}
                </T>
              </View>
              {!!noteHints?.[it.id] && (
                <T color={C.muted} size={11} lines={1} style={{ marginTop: 1 }}>
                  {noteHints[it.id]}
                </T>
              )}
            </View>
            <View style={{ alignItems: "flex-end", flexShrink: 0, gap: 5 }}>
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
});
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
const heroTheme: Record<
  DayPeriod,
  { bg: string; pillBg: string; pillBorder: string; sub: string; div: string }
> = {
  morning: {
    bg: "#ffe8a3",
    pillBg: "#fff6d4",
    pillBorder: "#c4a758",
    sub: "#665c3b",
    div: "#c2a965",
  },
  noon: {
    bg: "#ffdf78",
    pillBg: "#fff0bb",
    pillBorder: "#b7a059",
    sub: "#625a3c",
    div: "#b9a263",
  },
  evening: {
    bg: "#d7dfec",
    pillBg: "#edf2fa",
    pillBorder: "#96a6bd",
    sub: "#4a5568",
    div: "#98a7bd",
  },
};
const Home = memo(function Home({
  items,
  days,
  width,
  period = dayPeriod(),
  onAlert,
  onItem,
  allItems,
  allRooms,
}: {
  items: Item[];
  days: number;
  width: number;
  period?: DayPeriod;
  onAlert: (t: "all" | "expiry" | "stock") => void;
  onItem: (i: Item) => void;
  allItems: () => void;
  allRooms: () => void;
}) {
  const now = new Date(),
    narrow = width < 365,
    compact = width < 345,
    artW = width < 345 ? 112 : width < 385 ? 138 : width < 430 ? 160 : 200;
  const theme = heroTheme[period],
    PeriodIcon = period === "morning" ? Sunrise : period === "noon" ? Sun : Moon;
  const totalQty = items.reduce((a, i) => a + i.quantity, 0);
  const roomCount = new Set(items.filter((i) => !i.pendingLocation).map((i) => i.room)).size;
  const bigNum = String(totalQty).length >= 5;
  const numSize = compact ? (bigNum ? 19 : 22) : bigNum ? 21 : 27;
  const titleSize = compact ? 25 : narrow ? 29 : 34;
  const safeRight = Math.max(0, artW - 16);
  return (
    <View style={{ gap: 21 }}>
      <View
        style={{
          ...box,
          borderRadius: 17,
          backgroundColor: theme.bg,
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
          <HouseArt width={artW} height={artW * 0.76} period={period} />
        </View>
        <View style={{ zIndex: 1, paddingRight: safeRight }}>
          <View
            style={{
              alignSelf: "flex-start",
              ...row,
              gap: 5,
              backgroundColor: theme.pillBg,
              borderColor: theme.pillBorder,
              borderWidth: 1,
              borderRadius: 20,
              paddingHorizontal: 8,
              paddingVertical: 3,
            }}
          >
            <PeriodIcon size={11} color={C.ink} />
            <T size={10} w="600">
              {now.getMonth() + 1}月{now.getDate()}日 · 星期
              {"日一二三四五六"[now.getDay()]} · {periodLabel[period]}
            </T>
          </View>
          <T
            size={titleSize}
            w="900"
            style={{ letterSpacing: -1.2, marginTop: 7 }}
          >
            我家一览
          </T>
          <View
            style={[
              row,
              {
                gap: compact ? 10 : narrow ? 12 : 17,
                rowGap: 8,
                flexWrap: "wrap",
                marginTop: 10,
              },
            ]}
          >
            <Btn onPress={allItems}>
              <View style={[row, { alignItems: "baseline", gap: 3 }]}>
                <T
                  size={numSize}
                  w="800"
                  style={{ lineHeight: numSize + 4, letterSpacing: -0.8 }}
                >
                  {totalQty}
                </T>
                <T size={12} w="700">
                  件
                </T>
              </View>
              <T size={11} color={theme.sub}>
                在册物品
              </T>
            </Btn>
            <View style={{ height: 27, width: 1, backgroundColor: theme.div }} />
            <Btn onPress={allRooms}>
              <View style={[row, { alignItems: "baseline", gap: 3 }]}>
                <T
                  size={numSize}
                  w="800"
                  style={{ lineHeight: numSize + 4, letterSpacing: -0.8 }}
                >
                  {roomCount}
                </T>
                <T size={12} w="700">
                  个
                </T>
              </View>
              <T size={11} color={theme.sub}>
                收纳空间
              </T>
            </Btn>
          </View>
        </View>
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
});
export default Home;
