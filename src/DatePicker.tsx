import { useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { localDate, validDate } from "./model";
import { between, box, Btn, C, Circle, row, T } from "./ui";

const weekdays = ["一", "二", "三", "四", "五", "六", "日"];
const cellWidth = `${100 / 7}%` as const;

export default function DatePicker({
  value,
  onSelect,
  onClose,
}: {
  value: string;
  onSelect: (date: string) => void;
  onClose: () => void;
}) {
  const today = localDate();
  const [month, setMonth] = useState(() => {
    const date = validDate(value) ? value : today;
    return new Date(date.slice(0, 7) + "-01T12:00:00Z");
  });
  const year = month.getUTCFullYear();
  const monthIndex = month.getUTCMonth();
  const datePrefix = month.toISOString().slice(0, 8);
  const firstColumn = (month.getUTCDay() + 6) % 7;
  const lastDay = new Date(month);
  lastDay.setUTCMonth(monthIndex + 1, 0);
  const dayCount = lastDay.getUTCDate();
  const cellCount = Math.ceil((firstColumn + dayCount) / 7) * 7;

  function changeMonth(offset: number) {
    const next = new Date(month);
    next.setUTCMonth(monthIndex + offset);
    setMonth(next);
  }

  return (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={onClose}
      accessibilityLabel="选择到期日"
    >
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16 }}>
        <Pressable
          accessible={false}
          tabIndex={-1}
          onPress={onClose}
          style={{ position: "absolute", inset: 0, backgroundColor: "rgba(30,34,27,.4)" }}
        />
        <View style={{ ...box, width: "100%", maxWidth: 356, padding: 12, gap: 8, backgroundColor: C.paper }}>
          <View style={between}>
            <T size={16} w="800">选择到期日</T>
            <Circle label="关闭日期选择" onPress={onClose}>
              <X size={16} color={C.ink} />
            </Circle>
          </View>
          <View style={between}>
            <Circle
              label="上个月"
              onPress={() => changeMonth(-1)}
              disabled={year === 0 && monthIndex === 0}
            >
              <ChevronLeft size={17} color={C.ink} />
            </Circle>
            <View aria-live="polite">
              <T w="700">{year} 年 {monthIndex + 1} 月</T>
            </View>
            <Circle
              label="下个月"
              onPress={() => changeMonth(1)}
              disabled={year === 9999 && monthIndex === 11}
            >
              <ChevronRight size={17} color={C.ink} />
            </Circle>
          </View>
          <View style={[row, { flexWrap: "wrap" }]}>
            {weekdays.map((day) => (
              <T
                key={day}
                size={12}
                color={C.muted}
                style={{ width: cellWidth, textAlign: "center", paddingVertical: 5 }}
              >
                {day}
              </T>
            ))}
            {Array.from({ length: cellCount }, (_, index) => {
              const day = index - firstColumn + 1;
              if (day < 1 || day > dayCount) {
                return <View key={index} style={{ width: cellWidth }} />;
              }
              const date = datePrefix + String(day).padStart(2, "0");
              const selected = date === value;
              const isToday = date === today;
              return (
                <Pressable
                  key={index}
                  accessibilityRole="button"
                  accessibilityLabel={date + (isToday ? "，今天" : "") + (selected ? "，已选" : "")}
                  onPress={() => onSelect(date)}
                  style={({ pressed }) => ({
                    width: cellWidth,
                    minHeight: 40,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 9,
                    backgroundColor: selected ? C.yellow : pressed || isToday ? C.gray : "transparent",
                  })}
                >
                  <T w={selected || isToday ? "800" : "400"}>{day}</T>
                </Pressable>
              );
            })}
          </View>
          <View style={between}>
            <Btn disabled={!value} onPress={() => onSelect("")} style={{ padding: 9 }}>
              <T size={13} color={C.muted}>清除日期</T>
            </Btn>
            <Btn onPress={() => onSelect(today)} style={{ padding: 9 }}>
              <T size={13} w="700">选择今天</T>
            </Btn>
          </View>
        </View>
      </View>
    </Modal>
  );
}
