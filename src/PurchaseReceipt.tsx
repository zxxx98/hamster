import { useEffect, useMemo, useRef, useState } from "react";
import { PixelRatio, Platform, View } from "react-native";
import Svg, { G, Rect, Text } from "react-native-svg";
import { C } from "./ui";

export type ReceiptRow = { id: string; name: string; unit: string; quantity: number };

const width = 660;

function splitLines(text: string, length: number) {
  const characters = Array.from(text.replace(/\s+/g, " ").trim());
  const lines: string[] = [];
  for (let start = 0; start < characters.length; start += length) {
    lines.push(characters.slice(start, start + length).join(""));
  }
  return lines;
}

export function PurchaseReceipt({
  items,
  date,
  onImage,
  onError,
}: {
  items: ReceiptRow[];
  date: Date;
  onImage: (base64: string) => void;
  onError: () => void;
}) {
  const image = useRef<Svg>(null);
  const [displayWidth, setDisplayWidth] = useState(0);
  const { rows, height } = useMemo(() => {
    let top = 199;
    const rows = items.map((item) => {
      const names = splitLines(item.name, 14);
      const quantities = splitLines(`${item.quantity} ${item.unit}`, 9);
      const row = { id: item.id, names, quantities, top };
      top += 76 + (Math.max(names.length, quantities.length, 1) - 1) * 35;
      return row;
    });
    return { rows, height: top + 11 };
  }, [items]);
  const imageScaleLimit = Math.min(16000 / height, Math.sqrt(12_000_000 / (width * height)));
  const previewWidth = Platform.OS === "web"
    ? displayWidth
    : Math.min(displayWidth, width * imageScaleLimit / PixelRatio.get());

  useEffect(() => {
    if (!previewWidth) return;
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      active = false;
      onError();
    }, 6000);
    const frame = requestAnimationFrame(() => {
      // Keep long lists within a bitmap size suitable for mobile devices.
      const density = Platform.OS === "ios" ? PixelRatio.get() : 1;
      const scale = Math.min(2, imageScaleLimit) / density;
      try {
        image.current?.toDataURL((data) => {
          if (!active) return;
          active = false;
          clearTimeout(timer);
          if (data) onImage(data);
          else onError();
        }, {
          width: Math.max(1, Math.floor(width * scale)),
          height: Math.max(1, Math.floor(height * scale)),
        });
      } catch {
        if (active) {
          active = false;
          clearTimeout(timer);
          onError();
        }
      }
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [previewWidth, height, imageScaleLimit, onImage, onError]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="采购清单图片"
      onLayout={(event) => setDisplayWidth(Math.max(0, event.nativeEvent.layout.width - 2))}
      style={{
        borderWidth: 1,
        borderRadius: 13,
        borderColor: "#c1c4b6",
        backgroundColor: C.white,
        alignItems: "center",
        overflow: "hidden",
      }}
    >
      {!!previewWidth && (
        <Svg ref={image} width={previewWidth} height={previewWidth * height / width} viewBox={`0 0 ${width} ${height}`}>
          <Rect width={width} height={height} fill={C.white} />
          <Rect width={width} height={138} fill={C.yellow} />
          <G fontFamily="sans-serif">
            <Text x={35} y={70} fill={C.ink} fontSize={40} fontWeight="800">采购清单</Text>
            <Text x={625} y={70} textAnchor="end" fill={C.ink} fontSize={24} fontWeight="800">屋簿</Text>
            <Text x={35} y={110} fill={C.ink} fontSize={21}>
              {`${date.getMonth() + 1}月${date.getDate()}日 · ${items.length} 项`}
            </Text>
            <Text x={35} y={182} fill={C.muted} fontSize={20} fontWeight="600">物品</Text>
            <Text x={625} y={182} textAnchor="end" fill={C.muted} fontSize={20} fontWeight="600">采购数量</Text>
            {rows.map(({ id, names, quantities, top }) => (
              <SvgRow key={id} top={top} names={names} quantities={quantities} />
            ))}
          </G>
        </Svg>
      )}
    </View>
  );
}

function SvgRow({ top, names, quantities }: { top: number; names: string[]; quantities: string[] }) {
  return (
    <>
      <Rect x={35} y={top} width={590} height={1} fill={C.gray} />
      <Rect x={35} y={top + 27} width={21} height={21} fill="none" stroke={C.line} strokeWidth={2} />
      {names.map((name, index) => (
        <Text key={index} x={75} y={top + 47 + index * 35} fill={C.ink} fontSize={27} fontWeight="700">{name}</Text>
      ))}
      {quantities.map((quantity, index) => (
        <Text key={index} x={625} y={top + 47 + index * 35} textAnchor="end" fill={C.ink} fontSize={quantity.length > 6 ? 17 : 27} fontWeight="700">{quantity}</Text>
      ))}
    </>
  );
}
