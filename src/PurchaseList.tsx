import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, Pressable, ScrollView, TextInput, View, ViewStyle } from "react-native";
import { ArrowLeft, Check, Hourglass, Minus, Plus, ShoppingBasket, X } from "lucide-react-native";
import { ItemVisual } from "./Art";
import { KeyboardAwareScrollView, KeyboardLift, useKeyboardInputFocus } from "./KeyboardAvoid";
import { daysLeft, expText, getItemTags, Item } from "./model";
import { PurchaseReceipt, type ReceiptRow } from "./PurchaseReceipt";
import { preparePurchaseShare } from "./purchaseShare";
import { between, box, Btn, C, Empty, Field, font, Primary, row, T, TagPill } from "./ui";

export type PurchaseStep = "edit" | "picker" | "preview";
type Line = {
  item: Item;
  quantity: string;
  expiry?: string;
  restock?: boolean;
};

const card = { ...box, backgroundColor: C.white, paddingHorizontal: 10 };
const smallButton: ViewStyle = { width: 30, height: 38, alignItems: "center", justifyContent: "center" };
const maxQuantity = 9999999;
const heading: Record<PurchaseStep, string> = { edit: "采购清单", picker: "添加物品", preview: "图片预览" };

function initialLines(expiry: Item[], low: Item[]): Line[] {
  const restock = new Set(low.map((item) => item.id));
  const lines = new Map<string, Line>();
  for (const item of expiry) {
    lines.set(item.id, {
      item, quantity: "1", expiry: expText(daysLeft(item.expiry)), restock: restock.has(item.id),
    });
  }
  for (const item of low) {
    if (!lines.has(item.id)) lines.set(item.id, { item, quantity: "1", restock: true });
  }
  return [...lines.values()];
}

export function PurchaseList({
  inventory,
  expiry,
  low,
  step,
  onStep,
  onBack,
}: {
  inventory: Item[];
  expiry: Item[];
  low: Item[];
  step: PurchaseStep;
  onStep: (next: PurchaseStep) => void;
  onBack: () => void;
}) {
  const [lines, setLines] = useState(() => initialLines(expiry, low));
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState("全部");
  const [pick, setPick] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ items: ReceiptRow[]; date: Date }>();
  const [image, setImage] = useState<ReturnType<typeof preparePurchaseShare>>();
  const [revision, setRevision] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const sharingRef = useRef(false);
  useEffect(() => setError(""), [step]);
  const alreadyAdded = new Set(lines.map(({ item }) => item.id));
  const q = query.trim().toLowerCase();
  const unadded = step === "picker" ? inventory.filter((item) => !alreadyAdded.has(item.id)) : [];
  const pickerTagCounts = new Map<string, number>();
  for (const item of unadded) {
    for (const t of getItemTags(item)) {
      pickerTagCounts.set(t, (pickerTagCounts.get(t) || 0) + 1);
    }
  }
  const sortedPickerTags = [...pickerTagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
    .map(([t]) => t);
  const pickerTags = selectedTag !== "全部" && !sortedPickerTags.includes(selectedTag)
    ? [selectedTag, ...sortedPickerTags]
    : sortedPickerTags;
  const available = step === "picker" ? unadded.filter((item) => {
    const tags = getItemTags(item);
    if (selectedTag !== "全部" && !tags.includes(selectedTag)) return false;
    if (!q) return true;
    return [item.name, item.room, item.place, item.barcode, ...tags].some(
      (value) => value.toLowerCase().includes(q),
    );
  }) : [];

  const onImage = useCallback((data: string) => {
    try {
      setImage(preparePurchaseShare(data));
      setError("");
    } catch {
      setError("生成图片失败，请重试");
    }
  }, []);
  const onImageError = useCallback(() => {
    setImage(undefined);
    setError("生成图片失败，请重试");
  }, []);

  function openPicker() {
    setQuery("");
    setSelectedTag("全部");
    setPick(new Set());
    setError("");
    onStep("picker");
  }

  function addPicked() {
    Keyboard.dismiss();
    const added = inventory.filter((item) => pick.has(item.id));
    setLines((current) => {
      const ids = new Set(current.map(({ item }) => item.id));
      return [...current, ...added.filter((item) => !ids.has(item.id)).map((item) => ({ item, quantity: "1" }))];
    });
    onStep("edit");
  }

  function editQuantity(id: string, update: (old: string) => string) {
    setError("");
    setLines((current) => current.map((line) => line.item.id === id
      ? { ...line, quantity: update(line.quantity) }
      : line,
    ));
  }

  function generate() {
    const invalid = lines.find(({ quantity }) => !Number.isInteger(Number(quantity)) || Number(quantity) < 1);
    if (invalid) {
      setError(`请为「${invalid.item.name}」填写大于 0 的采购数量`);
      return;
    }
    Keyboard.dismiss();
    setError("");
    setImage(undefined);
    setReceipt({
      items: lines.map(({ item, quantity }) => ({
        id: item.id, name: item.name, unit: item.unit.trim() || "件", quantity: Number(quantity),
      })),
      date: new Date(),
    });
    onStep("preview");
  }

  async function share() {
    if (!image || sharingRef.current) return;
    sharingRef.current = true;
    setSharing(true);
    setError("");
    try {
      await image.send();
    } catch (error) {
      setError(error instanceof Error ? error.message : "分享失败，请重试");
    } finally {
      sharingRef.current = false;
      setSharing(false);
    }
  }

  return (
    <KeyboardLift
      onKeyboardChange={setKeyboardInset}
      style={{ position: "absolute", inset: 0, zIndex: 8, backgroundColor: C.paper }}
    >
      <View accessibilityViewIsModal style={{
        flex: 1,
        paddingTop: Platform.OS === "web" ? ("env(safe-area-inset-top, 0px)" as unknown as number) : 0,
        paddingBottom: Platform.OS === "web" ? ("env(safe-area-inset-bottom, 0px)" as unknown as number) : 0,
      }}>
        <View style={{ paddingTop: 10, paddingHorizontal: 20, paddingBottom: 14, gap: 5 }}>
          <Btn
            label={step === "edit" ? "返回待办提醒" : "返回采购清单"}
            style={[row, { alignSelf: "flex-start", gap: 6, minHeight: 44 }]}
            disabled={sharing}
            onPress={() => {
              setError("");
              onBack();
            }}
          >
            <ArrowLeft size={16} color={C.muted} />
            <T size={13} w="700" color={C.muted}>{step === "edit" ? "待办提醒" : "采购清单"}</T>
          </Btn>
          <View style={between}>
            <T size={27} w="900">{heading[step]}</T>
            {step === "edit" && <T size={13} color={C.muted}>{lines.length} 项</T>}
          </View>
        </View>
        <KeyboardAwareScrollView
          key={step}
          keyboardInset={keyboardInset}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 18, gap: 11 }}
        >
          {step === "edit" && (
            <>
              {lines.length ? (
                <View style={card}>
                  {lines.map((line, index) => (
                    <PurchaseLine
                      key={line.item.id}
                      line={line}
                      divided={index > 0}
                      onQuantity={(update) => editQuantity(line.item.id, update)}
                      onRemove={() => {
                        setError("");
                        setLines((current) => current.filter(({ item }) => item.id !== line.item.id));
                      }}
                    />
                  ))}
                </View>
              ) : <Empty>清单为空，可以从物品簿添加</Empty>}
              <Btn
                onPress={openPicker}
                style={[row, box, {
                  minHeight: 44, justifyContent: "center", backgroundColor: C.white, borderColor: "#c1c4b6", gap: 6,
                }]}
              >
                <Plus size={16} color={C.ink} />
                <T size={14} w="700">添加其他物品</T>
              </Btn>
            </>
          )}
          {step === "picker" && (
            <>
              <Field label="搜索物品簿" placeholder="物品名称、位置、标签或条码" value={query} onChange={setQuery} />
              {pickerTags.length > 0 && (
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
                    active={selectedTag === "全部"}
                    onPress={() => setSelectedTag("全部")}
                  />
                  {pickerTags.map((t) => (
                    <TagPill
                      key={t}
                      title={t}
                      prefix="#"
                      active={selectedTag === t}
                      onPress={() => setSelectedTag(selectedTag === t ? "全部" : t)}
                    />
                  ))}
                </ScrollView>
              )}
              {available.length ? (
                <View style={card}>
                  {available.map((item, index) => {
                    const selected = pick.has(item.id);
                    return (
                      <Pressable
                        key={item.id}
                        accessibilityRole="checkbox"
                        accessibilityLabel={item.name}
                        aria-checked={selected}
                        onPress={() => setPick((current) => {
                          const next = new Set(current);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        })}
                        style={[row, {
                          gap: 10, paddingVertical: 8, minHeight: 58,
                          borderTopWidth: index ? 1 : 0, borderTopColor: C.gray,
                        }]}
                      >
                        <ItemVisual item={item} size={42} radius={10} />
                        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                          <T size={15} w="700">{item.name}</T>
                          <T size={12} color={C.muted} lines={1}>
                            {item.room}{item.place ? " / " + item.place : ""}
                          </T>
                        </View>
                        <View style={{
                          width: 20, height: 20, borderRadius: 5, borderWidth: 1,
                          borderColor: C.line, backgroundColor: selected ? C.ink : C.white,
                          alignItems: "center", justifyContent: "center",
                        }}>
                          {selected && <Check size={14} color={C.white} />}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : <Empty>没有找到可添加的物品</Empty>}
            </>
          )}
          {step === "preview" && receipt && (
            <PurchaseReceipt key={revision} items={receipt.items} date={receipt.date} onImage={onImage} onError={onImageError} />
          )}
        </KeyboardAwareScrollView>
        <View style={{
          backgroundColor: C.paper, borderTopWidth: 1, borderTopColor: C.gray,
          paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 9,
        }}>
          {!!error && <T color={C.red}>{error}</T>}
          {step === "edit" && <Primary label="生成采购图片" disabled={!lines.length} onPress={generate} />}
          {step === "picker" && (
            <Primary label={pick.size ? `添加 ${pick.size} 项` : "添加物品"} disabled={!pick.size} onPress={addPicked} />
          )}
          {step === "preview" && (
            <Primary
              label={image ? (sharing ? "正在分享…" : image.label) : error ? "重新生成图片" : "正在生成图片…"}
              disabled={sharing || (!image && !error)}
              onPress={() => {
                if (image) void share();
                else {
                  setError("");
                  setRevision((value) => value + 1);
                }
              }}
            />
          )}
        </View>
      </View>
    </KeyboardLift>
  );
}

function PurchaseLine({
  line, divided, onQuantity, onRemove,
}: {
  line: Line;
  divided: boolean;
  onQuantity: (update: (old: string) => string) => void;
  onRemove: () => void;
}) {
  const { item, quantity, expiry, restock } = line;
  const input = useRef<TextInput>(null);
  const onFocus = useKeyboardInputFocus(input);
  const unit = item.unit.trim() || "件";
  const step = (amount: number) => onQuantity((previous) =>
    String(Math.min(maxQuantity, Math.max(1, (Number(previous) || 1) + amount))),
  );
  return (
    <View style={[row, {
      gap: 7, minHeight: 74, paddingVertical: 9,
      borderTopColor: C.gray, borderTopWidth: divided ? 1 : 0,
    }]}>
      <ItemVisual item={item} size={36} radius={9} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <T size={15} w="700">{item.name}</T>
        <View style={[row, { flexWrap: "wrap", gap: 4 }]}>
          {!!expiry && (
            <View style={[row, { backgroundColor: "#f8d8cb", borderRadius: 5, padding: 3, gap: 3 }]}>
              <Hourglass size={11} color={C.ink} />
              <T size={11}>{expiry}</T>
            </View>
          )}
          {!!restock && (
            <View style={[row, { backgroundColor: "#f6eac0", borderRadius: 5, padding: 3, gap: 3 }]}>
              <ShoppingBasket size={11} color={C.ink} />
              <T size={11}>待补货</T>
            </View>
          )}
          {!expiry && !restock && <T size={11} color={C.muted}>手动添加</T>}
        </View>
      </View>
      <View style={{ alignItems: "center", gap: 3, flexShrink: 0 }}>
        <View style={[row, box, { borderRadius: 9, borderColor: "#c1c4b6", backgroundColor: C.paper }]}>
          <Btn label={`减少${item.name}采购数量`} onPress={() => step(-1)} style={smallButton} disabled={Number(quantity) <= 1}>
            <Minus size={14} color={C.ink} />
          </Btn>
          <TextInput
            ref={input}
            accessibilityLabel={`${item.name}采购数量（${unit}）`}
            onFocus={onFocus}
            keyboardType="number-pad"
            selectTextOnFocus
            maxLength={7}
            value={quantity}
            onChangeText={(value) => onQuantity(() => value.replace(/\D/g, ""))}
            style={{
              width: quantity.length > 4 ? 62 : 34,
              minHeight: 38, padding: 0, textAlign: "center",
              fontFamily: font, fontWeight: "800", fontSize: 16, color: C.ink,
            }}
          />
          <Btn label={`增加${item.name}采购数量`} onPress={() => step(1)} style={smallButton} disabled={Number(quantity) >= maxQuantity}>
            <Plus size={14} color={C.ink} />
          </Btn>
        </View>
        <T size={11} color={C.muted} lines={1} style={{ maxWidth: 90 }}>{unit}</T>
      </View>
      <Btn label={`移除${item.name}`} onPress={onRemove} style={{ ...smallButton, width: 24 }}>
        <X size={15} color={C.muted} />
      </Btn>
    </View>
  );
}
