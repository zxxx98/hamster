import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  Switch,
  View,
} from "react-native";
import {
  Bell,
  Sparkles,
  HardDrive,
  ChevronRight,
  Clock3,
  MapPin,
  Trash2,
  X,
  Pencil,
  Check,
  ScanBarcode,
  Download,
  Tags,
  Cloud,
  DatabaseBackup,
  FolderDown,
  FolderUp,
  AlertTriangle,
  ExternalLink,
  LayoutGrid,
  Search,
} from "lucide-react-native";
import {
  C,
  T,
  Btn,
  Field,
  Primary,
  Chip,
  TagPill,
  row,
  between,
  box,
  ss,
} from "./ui";
import {
  BarcodeProvider,
  Item,
  PresetTagRecord,
  ServiceId,
  Settings,
  SpaceRecord,
  TagOp,
  UnitRenameOp,
  applyTagOps,
  getServiceSummary,
  normalizeTag,
  normalizeTags,
  sanitizeBarcodeSettings,
  sanitizeUpdateSettings,
} from "./model";
import { UnitLayoutRecord, unitKey } from "./unitLayout";
import { getLocalAssetsSummary } from "./assets";
import {
  ImportMode,
  ParsedBackup,
  collectReferencedAssetIds,
  formatLocalDateTime,
  pickAndParseBackupFile,
  planImport,
} from "./backup";
import {
  CURRENT_VERSION,
  DownloadProgress,
  ReleaseInfo,
  UpdateCanceledError,
  cancelActiveDownload,
  checkForUpdate,
  downloadAndInstallApk,
  formatBytes,
  reinstallDownloadedApk,
} from "./updater";
import { fetchReleaseChanges, parseReleaseNotes } from "./updaterCore";
import { RemoteBackupPanel } from "./RemoteBackupPanel";
import { downloadBackupLink } from "./remoteBackup";
import { RemoteBackupConfig } from "./remoteBackupConfig";
import {
  defaultSymptomMappings,
  normalizeSymptomTerms,
  type SymptomMapping,
} from "./search";

export type SettingsPanel =
  | "days"
  | "spaces"
  | "tags"
  | "symptomMappings"
  | "services"
  | "backup"
  | "update";
type Props = {
  s: Settings;
  spacePlaces: Record<string, string[]>;
  unitLayoutCount?: number;
  open: (panel: SettingsPanel) => void;
  toggle: () => void;
  count: number;
  tagCount: number;
  taggedItemCount: number;
  symptomMappingCount: number;
  availableUpdate?: ReleaseInfo | null;
};
type SettingsRow = {
  icon: typeof MapPin;
  label: string;
  sub: string;
  fn: () => void;
  sw?: boolean;
  badge?: boolean;
};
function SettingsGroup({
  title,
  rows,
  notify,
}: {
  title: string;
  rows: SettingsRow[];
  notify: boolean;
}) {
  return (
    <View>
      <T
        size={12}
        w="700"
        color={C.muted}
        style={{ paddingHorizontal: 4, marginBottom: 8 }}
      >
        {title}
      </T>
      <View style={{ ...ss.card, paddingHorizontal: 15 }}>
        {rows.map((e, i) => (
          <Btn
            key={e.label}
            onPress={e.fn}
            style={[
              row,
              {
                gap: 12,
                paddingVertical: 17,
                borderTopWidth: i ? 1 : 0,
                borderColor: C.gray,
              },
            ]}
          >
            <View style={{ flexShrink: 0 }}>
              <e.icon size={20} color={C.ink} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <T w="700">{e.label}</T>
              <T size={12} color={C.muted} lines={1}>
                {e.sub}
              </T>
            </View>
            {e.sw ? (
              <View pointerEvents="none" style={{ flexShrink: 0 }}>
                <Switch
                  value={notify}
                  trackColor={{ false: "#d4d6ca", true: "#8ab18c" }}
                  thumbColor="#fffefa"
                />
              </View>
            ) : (
              <View style={[row, { flexShrink: 0, gap: 8 }]}>
                {e.badge && (
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: "#d57557",
                    }}
                  />
                )}
                <ChevronRight size={16} color={C.muted} />
              </View>
            )}
          </Btn>
        ))}
      </View>
    </View>
  );
}
export const SettingsPage = memo(function SettingsPage({
  s,
  spacePlaces,
  unitLayoutCount = 0,
  open,
  toggle,
  count,
  tagCount,
  taggedItemCount,
  symptomMappingCount,
  availableUpdate,
}: Props) {
  const spaceNames = Object.keys(spacePlaces);
  const unitTotal = Object.values(spacePlaces).reduce(
    (sum, list) => sum + list.length,
    0,
  );
  const services = getServiceSummary(s);
  const dailyRows: SettingsRow[] = [
    {
      icon: MapPin,
      label: "空间与单元",
      sub: `${spaceNames.length} 个空间 · ${unitTotal} 个单元${unitLayoutCount > 0 ? ` · ${unitLayoutCount} 个区域图` : ""}`,
      fn: () => open("spaces"),
    },
    {
      icon: Tags,
      label: "标签管理",
      sub: tagCount
        ? `${tagCount} 个标签 · 已标记 ${taggedItemCount} 种物品`
        : "添加常用标签，便于跨空间筛选",
      fn: () => open("tags"),
    },
    {
      icon: Search,
      label: "药品搜索映射",
      sub: `${symptomMappingCount} 组口语搜索词`,
      fn: () => open("symptomMappings"),
    },
    {
      icon: Bell,
      label: "本地通知",
      sub: "由系统发送，到期与补货时提醒",
      fn: toggle,
      sw: true,
    },
    {
      icon: Clock3,
      label: "到期提醒时间",
      sub: "提前 " + s.days + " 天提醒",
      fn: () => open("days"),
    },
  ];
  const systemRows: SettingsRow[] = [
    {
      icon: DatabaseBackup,
      label: "导入与导出数据",
      sub: "本地导入导出、WebDAV 与 R2 备份",
      fn: () => open("backup"),
    },
    {
      icon: Cloud,
      label: "云端与识别服务",
      sub: services.summary,
      fn: () => open("services"),
    },
    {
      icon: Download,
      label: "检查更新",
      sub: availableUpdate?.hasUpdate
        ? `发现新版本 v${availableUpdate.latestVersion}`
        : `当前版本 v${CURRENT_VERSION}`,
      badge: Boolean(availableUpdate?.hasUpdate),
      fn: () => open("update"),
    },
  ];
  return (
    <View style={{ gap: 18 }}>
      <View
        style={{
          ...box,
          padding: 18,
          backgroundColor: "#e1ebdc",
          ...row,
          gap: 14,
        }}
      >
        <View style={{ flexShrink: 0 }}>
          <HardDrive size={32} color={C.ink} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={18} w="800">
            本机物品簿
          </T>
          <T size={12} color={C.muted} style={{ marginTop: 4 }}>
            已保存在此设备 · {count} 种物品
          </T>
        </View>
      </View>
      <SettingsGroup title="日常设置" rows={dailyRows} notify={s.notify} />
      <SettingsGroup title="服务与系统" rows={systemRows} notify={s.notify} />
    </View>
  );
});
export function ServiceConfig({
  s,
  onSelect,
}: {
  s: Settings;
  onSelect: (target: ServiceId) => void;
}) {
  const services = getServiceSummary(s);
  const items: {
    id: ServiceId;
    icon: typeof ScanBarcode;
    label: string;
    sub: string;
    status: string;
    ready: boolean;
  }[] = [
    {
      id: "barcode",
      icon: ScanBarcode,
      label: "商品条码库",
      sub: services.barcode.detail,
      status: services.barcode.status,
      ready: services.barcode.ready,
    },
    {
      id: "configAI",
      icon: Sparkles,
      label: "AI 识别服务",
      sub: services.ai.detail,
      status: services.ai.status,
      ready: services.ai.ready,
    },
  ];
  return (
    <View style={{ gap: 14 }}>
      <T style={ss.hint}>
        按需配置外部服务，不配置时仍可完整使用本机物品管理与开源商品条码查询。
      </T>
      <View style={{ ...ss.card, paddingHorizontal: 15 }}>
        {items.map((item, i) => (
          <Btn
            key={item.id}
            onPress={() => onSelect(item.id)}
            style={[
              row,
              {
                gap: 12,
                paddingVertical: 16,
                borderTopWidth: i ? 1 : 0,
                borderColor: C.gray,
              },
            ]}
          >
            <View style={{ flexShrink: 0 }}>
              <item.icon size={20} color={C.ink} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <T w="700">{item.label}</T>
              <T size={12} color={C.muted} lines={1}>
                {item.sub}
              </T>
            </View>
            <View style={[row, { flexShrink: 0, gap: 7 }]}>
              <View
                style={{
                  borderWidth: 1,
                  borderRadius: 10,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  backgroundColor: item.ready ? "#e3efe1" : C.tagBg,
                  borderColor: item.ready ? "#bdd2ba" : C.tagBorder,
                }}
              >
                <T size={11} w="600" color={item.ready ? "#365c39" : C.muted}>
                  {item.status}
                </T>
              </View>
              <ChevronRight size={16} color={C.muted} />
            </View>
          </Btn>
        ))}
      </View>
    </View>
  );
}
export function AIConfig({
  s,
  onSave,
}: {
  s: Settings;
  onSave: (v: Settings) => void;
}) {
  const [v, set] = useState<Settings>(() => ({ ...s })),
    [error, err] = useState("");
  const put = (k: keyof Settings, x: string) => set((a) => ({ ...a, [k]: x }));
  function saveAI() {
    const aiUrl = v.aiUrl.trim();
    const model = v.model.trim();
    const aiKey = v.aiKey.trim();
    if (!aiUrl.startsWith("https://") || !model || !aiKey)
      return err("请填写 HTTPS 服务地址、模型名称和密钥");
    err("");
    onSave({ ...v, aiUrl, model, aiKey });
  }
  return (
    <View style={{ gap: 15 }}>
      <T style={ss.hint}>
        使用兼容 OpenAI
        的视觉服务。仅在你确认识别时，将选中的照片发送到该服务。
      </T>
      <Field
        label="服务地址"
        value={v.aiUrl}
        onChange={(t) => put("aiUrl", t)}
      />
      <Field
        label="视觉模型"
        value={v.model}
        onChange={(t) => put("model", t)}
      />
      <Field
        label="API 密钥"
        placeholder="输入密钥"
        value={v.aiKey}
        password
        onChange={(t) => put("aiKey", t)}
      />
      {!!error && (
        <T color={C.red} size={13}>
          {error}
        </T>
      )}
      <Primary label="保存识别配置" onPress={saveAI} />
    </View>
  );
}
export function SpaceConfig({
  spacePlaces,
  itemCounts,
  unitLayouts,
  onEditUnitLayout,
  onSave,
}: {
  spacePlaces: Record<string, string[]>;
  itemCounts: Record<string, number>;
  unitLayouts: UnitLayoutRecord[];
  onEditUnitLayout?: (
    room: string,
    unitName: string,
    openTemplates?: boolean,
  ) => void;
  onSave: (
    next: Record<string, string[]>,
    renames: [string, string][],
    unitRenames: UnitRenameOp[],
    layoutTarget?: { room: string; unit: string },
  ) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      Object.entries(spacePlaces).map(([k, v]) => [k, [...v]]),
    ),
  );
  const keys = Object.keys(draft);
  const [active, setActive] = useState(keys[0] || "");
  const [newSpace, setNewSpace] = useState("");
  const [newPlace, setNewPlace] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState("");
  const [renamingUnit, setRenamingUnit] = useState<string | null>(null);
  const [unitRenameVal, setUnitRenameVal] = useState("");
  const [renames, setRenames] = useState<[string, string][]>([]);
  const [unitRenames, setUnitRenames] = useState<UnitRenameOp[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const layoutKeys = useMemo(() => {
    const set = new Set<string>();
    for (const l of unitLayouts) {
      if (!l.deleted) set.add(unitKey(l.room, l.name));
    }
    return set;
  }, [unitLayouts]);

  function resolveOriginalRoom(currentRoom: string): string {
    let cur = currentRoom;
    for (let i = renames.length - 1; i >= 0; i--) {
      if (renames[i][1] === cur) cur = renames[i][0];
    }
    return cur;
  }

  function resolveOriginalUnit(currentRoom: string, currentUnit: string): string {
    let cur = currentUnit;
    for (let i = unitRenames.length - 1; i >= 0; i--) {
      const op = unitRenames[i];
      if (op.room === currentRoom && op.to === cur) cur = op.from;
    }
    return cur;
  }

  function addSpace() {
    const name = newSpace.trim();
    if (!name) return setError("请输入要新增的空间名称");
    if (draft[name]) return setError("空间「" + name + "」已存在");
    setError("");
    setDraft((prev) => ({ ...prev, [name]: [] }));
    setActive(name);
    setNewSpace("");
    setRenaming(false);
    setRenamingUnit(null);
  }

  function removeSpace(name: string) {
    if (Object.keys(draft).length <= 1) {
      return setError("至少保留一个收纳空间");
    }
    setError("");
    const next = { ...draft };
    delete next[name];
    setDraft(next);
    setActive(Object.keys(next)[0] || "");
    setRenaming(false);
    setRenamingUnit(null);
  }

  function confirmRename() {
    const nextName = renameVal.trim();
    if (!nextName) return setError("请输入新的空间名称");
    if (nextName === active) {
      setRenaming(false);
      setError("");
      return;
    }
    if (draft[nextName]) return setError("空间「" + nextName + "」已存在");
    setError("");
    const rebuilt: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(draft)) {
      rebuilt[k === active ? nextName : k] = v;
    }
    setDraft(rebuilt);
    setRenames((prev) => [...prev, [active, nextName]]);
    setUnitRenames((prev) =>
      prev.map((u) => (u.room === active ? { ...u, room: nextName } : u)),
    );
    setActive(nextName);
    setRenaming(false);
  }

  async function saveConfig(
    next = draft,
    layoutTarget?: { room: string; unit: string },
  ) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave(next, renames, unitRenames, layoutTarget);
      if (layoutTarget) {
        setRenames([]);
        setUnitRenames([]);
      }
    } catch {
      setError("空间配置保存失败，请重试");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function addPlace(openLayout = false) {
    if (!active) return;
    const place = newPlace.trim();
    if (!place) return setError("请输入收纳单元名称");
    const list = draft[active] || [];
    if (list.includes(place)) return setError("该单元已存在于当前空间");
    setError("");
    const next = { ...draft, [active]: [...list, place] };
    setDraft(next);
    setNewPlace("");
    if (openLayout) void saveConfig(next, { room: active, unit: place });
  }

  function confirmUnitRename() {
    if (!active || !renamingUnit) return;
    const nextUnit = unitRenameVal.trim();
    if (!nextUnit) return setError("请输入新的单元名称");
    if (nextUnit === renamingUnit) {
      setRenamingUnit(null);
      setError("");
      return;
    }
    const list = draft[active] || [];
    if (list.includes(nextUnit)) return setError("单元「" + nextUnit + "」已存在");
    setError("");
    setDraft((prev) => ({
      ...prev,
      [active]: (prev[active] || []).map((p) =>
        p === renamingUnit ? nextUnit : p,
      ),
    }));
    setUnitRenames((prev) => [
      ...prev,
      { room: active, from: renamingUnit, to: nextUnit },
    ]);
    setRenamingUnit(null);
  }

  function removePlace(place: string) {
    if (!active) return;
    setError("");
    setDraft((prev) => ({
      ...prev,
      [active]: (prev[active] || []).filter((p) => p !== place),
    }));
    if (renamingUnit === place) setRenamingUnit(null);
  }

  const activePlaces = draft[active] || [];
  const origActiveRoom = resolveOriginalRoom(active);

  return (
    <View style={{ gap: 15 }} pointerEvents={saving ? "none" : "auto"}>
      <T style={ss.hint}>
        配置收纳空间及每个空间下的收纳单元，可为衣柜、书柜、洞洞板等设置内部区域图。
      </T>
      <View style={{ gap: 8 }}>
        <T size={13} w="700">
          收纳空间（点击切换配置）
        </T>
        <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
          {keys.map((k) => (
            <Chip
              key={k}
              title={k}
              active={k === active}
              onPress={() => {
                setActive(k);
                setRenaming(false);
                setRenamingUnit(null);
                setError("");
              }}
            />
          ))}
        </View>
        <View style={[row, { gap: 8, alignItems: "flex-end", marginTop: 4 }]}>
          <Field
            flex
            label="新增空间"
            placeholder="例如 书房、阳台"
            value={newSpace}
            onChange={(t) => {
              setNewSpace(t);
              if (error) setError("");
            }}
          />
          <Btn
            label="添加空间"
            onPress={addSpace}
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
      </View>

      {!!active && (
        <View style={{ ...ss.card, padding: 14, gap: 12 }}>
          <View style={[between, { gap: 8 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={16} w="800" lines={1}>
                {active}
              </T>
              <T size={12} color={C.muted}>
                当前有 {itemCounts[active] || 0} 种物品
              </T>
            </View>
            <View style={[row, { gap: 8, flexShrink: 0 }]}>
              <Btn
                label="重命名空间"
                onPress={() => {
                  setRenameVal(active);
                  setRenaming((x) => !x);
                  setError("");
                }}
                style={{
                  ...box,
                  borderColor: "#d1d3c7",
                  backgroundColor: C.paper,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  ...row,
                  gap: 4,
                }}
              >
                <Pencil size={13} color={C.ink} />
                <T size={12} w="600">
                  重命名
                </T>
              </Btn>
              <Btn
                label="删除空间"
                disabled={keys.length <= 1}
                onPress={() => removeSpace(active)}
                style={{
                  ...box,
                  borderColor: "#e5c3bd",
                  backgroundColor: "#fdf3f1",
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  ...row,
                  gap: 4,
                }}
              >
                <Trash2 size={13} color={C.red} />
                <T size={12} w="600" color={C.red}>
                  删除
                </T>
              </Btn>
            </View>
          </View>

          {renaming && (
            <View style={[row, { gap: 8, alignItems: "flex-end" }]}>
              <Field
                flex
                label="新空间名称"
                value={renameVal}
                onChange={setRenameVal}
              />
              <Btn
                label="确定重命名"
                onPress={confirmRename}
                style={{
                  ...box,
                  minHeight: 44,
                  paddingHorizontal: 14,
                  backgroundColor: C.yellow,
                  justifyContent: "center",
                }}
              >
                <T size={13} w="700">
                  确定
                </T>
              </Btn>
            </View>
          )}

          <View style={{ gap: 8 }}>
            <T size={13} w="700">
              「{active}」的收纳单元
            </T>
            {activePlaces.length ? (
              <View style={{ gap: 7 }}>
                {activePlaces.map((p) => {
                  const origUnit = resolveOriginalUnit(active, p);
                  const hasLayout = layoutKeys.has(
                    unitKey(origActiveRoom, origUnit),
                  );
                  const needsSave =
                    renames.length > 0 ||
                    unitRenames.length > 0 ||
                    !(spacePlaces[active] || []).includes(p);
                  const layoutAction = hasLayout ? "编布局" : "设布局";
                  return (
                    <View
                      key={p}
                      style={{
                        ...box,
                        borderRadius: 12,
                        borderColor: "#d1d3c7",
                        backgroundColor: C.paper,
                        paddingHorizontal: 11,
                        paddingVertical: 8,
                        ...between,
                        gap: 8,
                      }}
                    >
                      <View
                        style={[
                          row,
                          { gap: 6, flex: 1, minWidth: 0 },
                        ]}
                      >
                        <T size={13} w="700" lines={1} style={{ flexShrink: 1 }}>
                          {p}
                        </T>
                        {hasLayout && (
                          <View
                            style={{
                              borderRadius: 8,
                              backgroundColor: "#fff2bf",
                              borderWidth: 1,
                              borderColor: "#d6c57a",
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                            }}
                          >
                            <T size={10} w="700">
                              已设区域图
                            </T>
                          </View>
                        )}
                      </View>
                      <View style={[row, { gap: 6, flexShrink: 0 }]}>
                        {onEditUnitLayout && (
                          <Btn
                            label={`${needsSave ? "保存空间配置并" : ""}${hasLayout ? "编辑" : "设置"}${p}区域图`}
                            disabled={saving}
                            onPress={() => {
                              if (needsSave) {
                                void saveConfig(draft, { room: active, unit: p });
                              } else {
                                onEditUnitLayout(active, p, !hasLayout);
                              }
                            }}
                            style={{
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor: "#c8cabd",
                              backgroundColor: C.white,
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              ...row,
                              gap: 3,
                            }}
                          >
                            <LayoutGrid size={11} color={C.ink} />
                            <T size={11} w="600">
                              {needsSave ? `保存并${layoutAction}` : layoutAction}
                            </T>
                          </Btn>
                        )}
                        <Btn
                          label={"重命名单元 " + p}
                          onPress={() => {
                            setRenamingUnit(p);
                            setUnitRenameVal(p);
                            setError("");
                          }}
                          style={{ padding: 4 }}
                        >
                          <Pencil size={13} color={C.muted} />
                        </Btn>
                        <Btn
                          label={"删除单元 " + p}
                          onPress={() => removePlace(p)}
                          style={{ padding: 4 }}
                        >
                          <X size={14} color={C.muted} />
                        </Btn>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <T size={12} color={C.muted}>
                暂无收纳单元，可在下方添加
              </T>
            )}
          </View>

          {renamingUnit && (
            <View style={[row, { gap: 8, alignItems: "flex-end" }]}>
              <Field
                flex
                label={`重命名「${renamingUnit}」`}
                value={unitRenameVal}
                onChange={setUnitRenameVal}
                onSubmit={confirmUnitRename}
              />
              <Btn
                label="确定重命名单元"
                onPress={confirmUnitRename}
                style={{
                  ...box,
                  minHeight: 44,
                  paddingHorizontal: 14,
                  backgroundColor: C.yellow,
                  justifyContent: "center",
                }}
              >
                <T size={13} w="700">
                  确定
                </T>
              </Btn>
            </View>
          )}

          <View style={[row, { gap: 8, alignItems: "flex-end" }]}>
            <Field
              flex
              label={"添加「" + active + "」的收纳单元"}
              placeholder="例如 衣柜、书桌洞洞板、冷冻抽屉"
              value={newPlace}
              onChange={(t) => {
                setNewPlace(t);
                if (error) setError("");
              }}
            />
            <Btn
              label="添加收纳单元"
              disabled={saving}
              onPress={() => addPlace()}
              style={{
                ...box,
                minHeight: 44,
                paddingHorizontal: 16,
                backgroundColor: C.green,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <T size={14} w="800">
                添加
              </T>
            </Btn>
          </View>
          {onEditUnitLayout && !!newPlace.trim() && (
            <Btn
              label="添加单元、保存空间配置并设置布局"
              onPress={() => addPlace(true)}
              disabled={saving}
              style={{
                ...box,
                minHeight: 44,
                backgroundColor: C.yellow,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <T size={14} w="800">保存配置并设布局</T>
            </Btn>
          )}
        </View>
      )}

      {!!error && (
        <T color={C.red} size={13}>
          {error}
        </T>
      )}
      <Primary
        label="保存空间配置"
        loading={saving}
        onPress={() => void saveConfig()}
      />
    </View>
  );
}

export function TagConfig({
  tags,
  itemTagSets,
  onSave,
}: {
  tags: string[];
  itemTagSets: string[][];
  onSave: (nextPresetTags: string[], ops: TagOp[]) => void;
}) {
  const [draftTags, setDraftTags] = useState<string[]>(() =>
    normalizeTags(tags),
  );
  const [active, setActive] = useState(() => normalizeTags(tags)[0] || "");
  const [newTag, setNewTag] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [ops, setOps] = useState<TagOp[]>([]);
  const [error, setError] = useState("");

  const previewCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tagSet of itemTagSets) {
      for (const t of applyTagOps(tagSet, ops)) {
        counts[t] = (counts[t] || 0) + 1;
      }
    }
    return counts;
  }, [itemTagSets, ops]);

  function addTag() {
    const clean = normalizeTag(newTag);
    if (!clean) return setError("请输入要新增的标签名称");
    const existing = draftTags.find(
      (t) => t.toLowerCase() === clean.toLowerCase(),
    );
    if (existing) return setError("标签「" + existing + "」已存在");
    setError("");
    setDraftTags((prev) => [...prev, clean]);
    setActive(clean);
    setNewTag("");
    setRenaming(false);
    setConfirmDelete(false);
  }

  const cleanRename = normalizeTag(renameVal);
  const mergeTarget = cleanRename
    ? draftTags.find(
        (t) => t !== active && t.toLowerCase() === cleanRename.toLowerCase(),
      )
    : undefined;

  function confirmRename() {
    if (!active) return;
    if (!cleanRename) return setError("请输入新的标签名称");
    if (cleanRename === active) {
      setRenaming(false);
      setError("");
      return;
    }
    setError("");
    if (mergeTarget) {
      setDraftTags((prev) => prev.filter((t) => t !== active));
      setOps((prev) => [
        ...prev,
        { type: "rename", from: active, to: mergeTarget },
      ]);
      setActive(mergeTarget);
    } else {
      setDraftTags((prev) =>
        prev.map((t) => (t === active ? cleanRename : t)),
      );
      setOps((prev) => [
        ...prev,
        { type: "rename", from: active, to: cleanRename },
      ]);
      setActive(cleanRename);
    }
    setRenaming(false);
    setConfirmDelete(false);
  }

  function performDelete(name: string) {
    setError("");
    const next = draftTags.filter((t) => t !== name);
    setDraftTags(next);
    setOps((prev) => [...prev, { type: "delete", name }]);
    setActive(next[0] || "");
    setRenaming(false);
    setConfirmDelete(false);
  }

  const activeCount = active ? previewCounts[active] || 0 : 0;

  return (
    <View style={{ gap: 15 }}>
      <T style={ss.hint}>
        管理常用标签。重命名或合并标签会同步更新对应物品，删除标签不会删除物品本身。
      </T>
      <View style={{ gap: 8 }}>
        <T size={13} w="700">
          全部标签（点击管理）
        </T>
        {draftTags.length ? (
          <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
            {draftTags.map((t) => (
              <TagPill
                key={t}
                title={t}
                prefix="#"
                active={t === active}
                onPress={() => {
                  setActive(t);
                  setRenaming(false);
                  setConfirmDelete(false);
                  setError("");
                }}
              />
            ))}
          </View>
        ) : (
          <T size={12} color={C.muted}>
            暂无标签，可在下方添加
          </T>
        )}
        <View style={[row, { gap: 8, alignItems: "flex-end", marginTop: 4 }]}>
          <Field
            flex
            label="新增标签"
            placeholder="例如 常备、山姆、宝宝"
            value={newTag}
            onChange={(t) => {
              setNewTag(t);
              if (error) setError("");
            }}
            onSubmit={addTag}
          />
          <Btn
            label="添加标签"
            onPress={addTag}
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
      </View>

      {!!active && (
        <View style={{ ...ss.card, padding: 14, gap: 12 }}>
          <View style={[between, { gap: 8 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={16} w="800" lines={1}>
                #{active}
              </T>
              <T size={12} color={C.muted}>
                当前有 {activeCount} 种物品使用
              </T>
            </View>
            <View style={[row, { gap: 8, flexShrink: 0 }]}>
              <Btn
                label="重命名标签"
                onPress={() => {
                  setRenameVal(active);
                  setRenaming((x) => !x);
                  setConfirmDelete(false);
                  setError("");
                }}
                style={{
                  ...box,
                  borderColor: "#d1d3c7",
                  backgroundColor: C.paper,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  ...row,
                  gap: 4,
                }}
              >
                <Pencil size={13} color={C.ink} />
                <T size={12} w="600">
                  重命名
                </T>
              </Btn>
              <Btn
                label="删除标签"
                onPress={() => {
                  if (activeCount === 0) {
                    performDelete(active);
                    return;
                  }
                  setConfirmDelete((x) => !x);
                  setRenaming(false);
                  setError("");
                }}
                style={{
                  ...box,
                  borderColor: "#e5c3bd",
                  backgroundColor: "#fdf3f1",
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  ...row,
                  gap: 4,
                }}
              >
                <Trash2 size={13} color={C.red} />
                <T size={12} w="600" color={C.red}>
                  删除
                </T>
              </Btn>
            </View>
          </View>

          {renaming && (
            <View style={{ gap: 8 }}>
              <View style={[row, { gap: 8, alignItems: "flex-end" }]}>
                <Field
                  flex
                  label="新标签名称"
                  value={renameVal}
                  onChange={(t) => {
                    setRenameVal(t);
                    if (error) setError("");
                  }}
                  onSubmit={confirmRename}
                />
                <Btn
                  label={mergeTarget ? "合并标签" : "确定重命名"}
                  onPress={confirmRename}
                  style={{
                    ...box,
                    minHeight: 44,
                    paddingHorizontal: 14,
                    backgroundColor: C.yellow,
                    justifyContent: "center",
                  }}
                >
                  <T size={13} w="700">
                    {mergeTarget ? "合并" : "确定"}
                  </T>
                </Btn>
              </View>
              {mergeTarget && (
                <T size={12} color={C.muted}>
                  「{mergeTarget}」已存在，确认后将把「{active}」合并到「
                  {mergeTarget}」
                </T>
              )}
            </View>
          )}

          {confirmDelete && (
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: C.gray,
                paddingTop: 10,
                gap: 10,
              }}
            >
              <T size={12} color={C.red}>
                删除标签「{active}」将从 {activeCount} 种物品中移除该标签，不会删除物品本身。
              </T>
              <View style={between}>
                <Btn onPress={() => setConfirmDelete(false)}>
                  <T size={13}>保留标签</T>
                </Btn>
                <Btn onPress={() => performDelete(active)}>
                  <T size={13} color={C.red} w="700">
                    确认删除
                  </T>
                </Btn>
              </View>
            </View>
          )}
        </View>
      )}

      {!!error && (
        <T color={C.red} size={13}>
          {error}
        </T>
      )}
      <Primary label="保存标签配置" onPress={() => onSave(draftTags, ops)} />
    </View>
  );
}

type SymptomDraft = { name: string; related: string; shortcut: boolean };

function symptomDrafts(mappings: SymptomMapping[]): SymptomDraft[] {
  return mappings.map(({ terms: [name, ...related], shortcut }) => ({
    name,
    related: related.join("、"),
    shortcut,
  }));
}

export function SymptomMappingConfig({
  mappings,
  onSave,
}: {
  mappings: SymptomMapping[];
  onSave: (next: SymptomMapping[]) => Promise<void>;
}) {
  const [drafts, setDrafts] = useState(() => symptomDrafts(mappings));
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const draft = drafts[active];

  function updateDraft(changes: Partial<SymptomDraft>) {
    setDrafts((prev) => prev.map((group, index) =>
      index === active ? { ...group, ...changes } : group,
    ));
    setError("");
  }

  async function save() {
    if (savingRef.current) return;
    const names = new Set<string>();
    const next: SymptomMapping[] = [];
    for (const [index, group] of drafts.entries()) {
      const [name] = normalizeSymptomTerms([group.name]);
      const terms = normalizeSymptomTerms([name, ...group.related.split(/[、，,\r\n]+/)]);
      let problem = "";
      if (!name) problem = "请输入常用说法";
      else if (terms.length < 2) problem = "请至少添加一个不同的关联词";
      else if (names.has(name.toLowerCase())) problem = `常用说法「${name}」已存在`;
      if (problem) {
        setActive(index);
        setError(problem);
        return;
      }
      names.add(name.toLowerCase());
      next.push({ terms, shortcut: group.shortcut });
    }
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave(next);
    } catch {
      setError("映射保存失败，请检查设备存储空间后重试");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <T style={ss.hint}>搜索同组里的任意词，都可以找到包含其他关联词的物品。</T>
      <View pointerEvents={saving ? "none" : "auto"} style={{ gap: 12 }}>
        <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
          {drafts.map((group, index) => (
            <Chip
              key={index}
              title={group.name.trim() || "未命名"}
              active={index === active}
              onPress={() => {
                setActive(index);
                setError("");
              }}
            />
          ))}
          <Chip
            title="新增一组"
            active={false}
            onPress={() => {
              setActive(drafts.length);
              setDrafts([...drafts, { name: "", related: "", shortcut: false }]);
              setError("");
            }}
          />
        </View>
        {draft && (
          <View style={{ ...ss.card, padding: 14, gap: 12 }}>
            <Field
              label="常用说法"
              value={draft.name}
              placeholder="例如 拉肚子"
              onChange={(name) => updateDraft({ name })}
            />
            <Field
              label="关联词（用逗号、顿号或换行分隔）"
              value={draft.related}
              placeholder="例如 腹泻、止泻"
              onChange={(related) => updateDraft({ related })}
              multiline
            />
            <View style={[between, { gap: 8 }]}>
              <T size={13} w="700" style={{ flex: 1 }}>在药品标签下显示快捷词</T>
              <Switch
                accessibilityLabel="在药品标签下显示快捷词"
                value={draft.shortcut}
                onValueChange={(shortcut) => updateDraft({ shortcut })}
              />
            </View>
            <Btn
              label="删除当前映射"
              style={{ alignSelf: "flex-start", paddingVertical: 8 }}
              onPress={() => {
                setDrafts(drafts.filter((_, index) => index !== active));
                setActive(Math.max(0, Math.min(active, drafts.length - 2)));
                setError("");
              }}
            >
              <T size={13} w="700" color={C.red}>删除当前映射</T>
            </Btn>
          </View>
        )}
        <Btn
          style={{ alignSelf: "flex-start", paddingVertical: 8 }}
          onPress={() => {
            setDrafts(symptomDrafts(defaultSymptomMappings));
            setActive(0);
            setError("");
          }}
        >
          <T size={13} w="700">恢复默认映射</T>
        </Btn>
      </View>
      {!!error && <T size={13} color={C.red}>{error}</T>}
      <Primary label="保存药品搜索映射" loading={saving} onPress={() => void save()} />
    </View>
  );
}

const barcodeChips: { id: BarcodeProvider; label: string }[] = [
  { id: "open", label: "开源库（免配置）" },
  { id: "mxnzp", label: "MXNZP（免费）" },
  { id: "custom", label: "自定义接口" },
];

const barcodeHints: Record<BarcodeProvider, string> = {
  open: "无需配置密钥，扫码时直接查询 Open Food / Beauty / Products Facts 开源商品库（覆盖常见食品饮料，部分日用品需手动补充）。注意：条码仅含商品名与规格，不包含批次保质期。",
  mxnzp:
    "前往 mxnzp.com 申请免费的 app_id 与 app_secret，对国内 69 码覆盖更全。注意：条码仅含商品信息，保质期需手动或拍照录入。",
  custom:
    "接入聚合、阿里云市场或自建 HTTPS 条码查询接口（GET）。地址可包含 {barcode} 和 {key}；未写 {barcode} 时自动追加 ?barcode=...，填写密钥且未写 {key} 时通过 Authorization 请求头发送。",
};

export function BarcodeConfig({
  s,
  onSave,
}: {
  s: Settings;
  onSave: (v: Settings) => void;
}) {
  const [v, setV] = useState<Settings>(() => sanitizeBarcodeSettings(s));
  const [error, setError] = useState("");

  function switchProvider(next: BarcodeProvider) {
    if (next === v.barcodeProvider) return;
    setError("");
    setV((prev) => ({
      ...prev,
      barcodeProvider: next,
      barcodeAppId: "",
      barcodeKey: "",
      barcodeUrl: "",
    }));
  }

  function put(k: "barcodeAppId" | "barcodeKey" | "barcodeUrl", val: string) {
    if (error) setError("");
    setV((prev) => ({ ...prev, [k]: val }));
  }

  function save() {
    const cleaned = sanitizeBarcodeSettings(v);
    if (
      cleaned.barcodeProvider === "mxnzp" &&
      (!cleaned.barcodeAppId || !cleaned.barcodeKey)
    ) {
      return setError("请填写 MXNZP 的 app_id 和 app_secret");
    }
    if (
      cleaned.barcodeProvider === "custom" &&
      !cleaned.barcodeUrl.startsWith("https://")
    ) {
      return setError("请输入以 https:// 开头的查询地址");
    }
    setError("");
    onSave(cleaned);
  }

  return (
    <View style={{ gap: 15 }}>
      <View style={[row, { flexWrap: "wrap", gap: 8 }]}>
        {barcodeChips.map((item) => (
          <Chip
            key={item.id}
            title={item.label}
            active={v.barcodeProvider === item.id}
            onPress={() => switchProvider(item.id)}
          />
        ))}
      </View>
      <T style={ss.hint}>{barcodeHints[v.barcodeProvider]}</T>

      {v.barcodeProvider === "mxnzp" && (
        <>
          <Field
            label="app_id"
            placeholder="输入 MXNZP app_id"
            value={v.barcodeAppId}
            onChange={(t) => put("barcodeAppId", t)}
          />
          <Field
            label="app_secret"
            placeholder="输入 MXNZP app_secret"
            password
            value={v.barcodeKey}
            onChange={(t) => put("barcodeKey", t)}
          />
        </>
      )}

      {v.barcodeProvider === "custom" && (
        <>
          <Field
            label="HTTPS 查询地址"
            placeholder="https://api.example.com/barcode?code={barcode}"
            value={v.barcodeUrl}
            onChange={(t) => put("barcodeUrl", t)}
          />
          <Field
            label="密钥 / AppCode（可选）"
            placeholder="填写 APPCODE、Bearer 或路径 {key} 密钥"
            password
            value={v.barcodeKey}
            onChange={(t) => put("barcodeKey", t)}
          />
        </>
      )}

      {!!error && (
        <T color={C.red} size={13}>
          {error}
        </T>
      )}
      <Primary label="保存条码库配置" onPress={save} />
    </View>
  );
}

function ReleaseNotes({ info, onNotice }: { info: ReleaseInfo; onNotice: (msg: string) => void }) {
  const { summary, comparison, comparisonUrl } = parseReleaseNotes(info.notes);
  const [changes, setChanges] = useState<string[] | null>(null);

  useEffect(() => {
    if (summary || !comparison) return;
    const controller = new AbortController();
    let alive = true;
    const timeout = setTimeout(() => controller.abort(), 12000);
    setChanges(null);
    void fetchReleaseChanges(comparison, controller.signal)
      .then((subjects) => { if (alive) setChanges(subjects); })
      .catch(() => { if (alive) setChanges([]); })
      .finally(() => clearTimeout(timeout));
    return () => {
      alive = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [info, comparison, summary]);

  return (
    <View style={{ ...box, borderColor: "#dedbc9", backgroundColor: C.paper, padding: 13, gap: 6 }}>
      <T size={12} color={C.muted} w="700">v{info.latestVersion} 更新日志</T>
      {summary ? (
        <T size={13} style={{ lineHeight: 20 }}>{summary}</T>
      ) : comparison ? (
        changes === null ? (
          <View style={[row, { gap: 8 }]}>
            <ActivityIndicator size="small" color={C.muted} />
            <T size={13} color={C.muted}>正在读取更新日志…</T>
          </View>
        ) : changes.map((subject, index) => (
          <T key={index} size={13} style={{ lineHeight: 20 }}>• {subject}</T>
        ))
      ) : (
        <T size={13} color={C.muted}>此版本暂无发布说明</T>
      )}
      {!!comparisonUrl && (
        <Btn
          onPress={() => void Linking.openURL(comparisonUrl).catch(() => onNotice("无法打开完整更新日志"))}
          style={[row, { gap: 6, alignSelf: "flex-start", paddingVertical: 6 }]}
        >
          <T size={13} w="700">查看完整更新日志</T>
          <ExternalLink size={13} color={C.ink} />
        </Btn>
      )}
    </View>
  );
}

type UpdateModalProps = {
  s: Settings;
  initialInfo: ReleaseInfo | null;
  onChecked: (info: ReleaseInfo) => void;
  onUpdateSettings: (next: Settings) => void;
  onNotice: (msg: string) => void;
};

export function UpdateModal({
  s,
  initialInfo,
  onChecked,
  onUpdateSettings,
  onNotice,
}: UpdateModalProps) {
  const [info, setInfo] = useState<ReleaseInfo | null>(initialInfo);
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [downloadedUri, setDownloadedUri] = useState("");
  const [error, setError] = useState("");
  const [mirrorInput, setMirrorInput] = useState(s.updateMirror);
  const [mirrorError, setMirrorError] = useState("");
  const aliveRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    if (!initialInfo) {
      void runCheck();
    }
    return () => {
      aliveRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  async function runCheck() {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setChecking(true);
    setError("");
    try {
      const next = await checkForUpdate(ac.signal);
      if (!aliveRef.current) return;
      setInfo(next);
      onChecked(next);
      if (next.latestVersion !== info?.latestVersion) {
        setDownloadedUri("");
      }
    } catch (e) {
      if (!aliveRef.current) return;
      if (ac.signal.aborted) return;
      setError(e instanceof Error ? e.message : "检查更新失败，请检查网络连接");
    } finally {
      if (aliveRef.current && abortRef.current === ac) {
        setChecking(false);
      }
    }
  }

  async function startDownload() {
    if (!info || !info.hasUpdate || downloading) return;
    const trimmed = mirrorInput.trim();
    if (trimmed && !trimmed.startsWith("https://")) {
      setMirrorError("加速地址需以 https:// 开头，留空则直连 GitHub");
      return;
    }
    setMirrorError("");
    setError("");
    setDownloading(true);
    setDownloadedUri("");
    setProgress({ received: 0, total: info.apkSize, ratio: 0 });
    try {
      const res = await downloadAndInstallApk(info, trimmed, (p) => {
        if (aliveRef.current) setProgress(p);
      });
      if (!aliveRef.current) return;
      setDownloadedUri(res.fileUri);
      onNotice("已调起系统安装程序");
    } catch (e) {
      if (!aliveRef.current) return;
      if (e instanceof UpdateCanceledError) {
        setProgress(null);
        return;
      }
      setError(e instanceof Error ? e.message : "下载安装包失败，请重试");
    } finally {
      if (aliveRef.current) setDownloading(false);
    }
  }

  async function cancelDownload() {
    await cancelActiveDownload();
    if (!aliveRef.current) return;
    setDownloading(false);
    setProgress(null);
    onNotice("已取消下载更新");
  }

  async function triggerReinstall() {
    if (!downloadedUri) return;
    setError("");
    try {
      await reinstallDownloadedApk(downloadedUri);
    } catch (e) {
      if (!aliveRef.current) return;
      setError(e instanceof Error ? e.message : "调起安装器失败，请重试");
    }
  }

  function ignoreVersion() {
    if (!info) return;
    onUpdateSettings({ ...s, skippedVersion: info.latestVersion });
    onNotice(`已忽略 v${info.latestVersion} 提醒`);
  }

  function saveMirror() {
    const trimmed = mirrorInput.trim();
    if (trimmed && !trimmed.startsWith("https://")) {
      setMirrorError("加速地址需以 https:// 开头，留空则直连 GitHub");
      return;
    }
    setMirrorError("");
    const next = sanitizeUpdateSettings({ ...s, updateMirror: trimmed });
    setMirrorInput(next.updateMirror);
    onUpdateSettings(next);
    onNotice(trimmed ? "下载加速地址已保存" : "已恢复默认直连下载");
  }

  const pct = progress ? Math.round(progress.ratio * 100) : 0;

  return (
    <View style={{ gap: 14 }}>
      <View
        style={{
          ...box,
          backgroundColor: info?.hasUpdate ? "#ebf3e8" : "#f3f1e7",
          borderColor: info?.hasUpdate ? "#9ab59a" : "#dedbc9",
          padding: 15,
          gap: 6,
        }}
      >
        {checking && !info ? (
          <View style={[row, { gap: 10 }]}>
            <ActivityIndicator size="small" color={C.ink} />
            <T size={15} w="700">
              正在检查最新版本…
            </T>
          </View>
        ) : info?.hasUpdate ? (
          <>
            <T size={16} w="800">
              发现新版本 v{info.latestVersion}
            </T>
            <T size={12} color={C.muted}>
              当前版本 v{info.currentVersion}
              {info.apkSize > 0 ? ` · 安装包 ${formatBytes(info.apkSize)}` : ""}
            </T>
          </>
        ) : info ? (
          <>
            <T size={16} w="800">
              当前已是最新版本（v{info.currentVersion}）
            </T>
            <T size={12} color={C.muted}>
              最新远端版本 v{info.latestVersion}
            </T>
          </>
        ) : (
          <>
            <T size={16} w="800">
              应用版本 v{CURRENT_VERSION}
            </T>
            <T size={12} color={C.muted}>
              点击下方按钮检查远端最新版本
            </T>
          </>
        )}
      </View>

      {info && <ReleaseNotes key={info.tagName} info={info} onNotice={onNotice} />}

      {downloading && (
        <View
          style={{
            ...box,
            borderColor: "#d1d3c7",
            backgroundColor: C.white,
            padding: 13,
            gap: 10,
          }}
        >
          <View style={between}>
            <T size={13} w="700">
              正在下载更新包…
            </T>
            <T size={12} color={C.muted}>
              {progress && progress.total > 0
                ? `${formatBytes(progress.received)} / ${formatBytes(progress.total)}（${pct}%）`
                : progress
                  ? formatBytes(progress.received)
                  : "0%"}
            </T>
          </View>
          <View
            style={{
              height: 8,
              borderRadius: 4,
              backgroundColor: "#e6e4d8",
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${pct}%`,
                height: "100%",
                backgroundColor: C.ink,
              }}
            />
          </View>
        </View>
      )}

      {!!error && (
        <T color={C.red} size={13}>
          {error}
        </T>
      )}

      {info?.hasUpdate && (
        <View style={{ gap: 8 }}>
          {downloading ? (
            <Btn
              onPress={() => void cancelDownload()}
              style={{
                ...box,
                borderColor: "#d9b4ad",
                backgroundColor: "#faefec",
                paddingVertical: 13,
                alignItems: "center",
              }}
            >
              <T size={15} w="800" color={C.red}>
                取消下载
              </T>
            </Btn>
          ) : downloadedUri ? (
            <>
              <Primary
                label="重新调起安装"
                onPress={() => void triggerReinstall()}
              />
              <Btn
                onPress={() => void startDownload()}
                style={{ alignItems: "center", padding: 6 }}
              >
                <T size={13} color={C.muted}>
                  重新下载安装包
                </T>
              </Btn>
            </>
          ) : (
            <Primary
              label="立即下载并安装"
              onPress={() => void startDownload()}
            />
          )}

          {!downloading && (
            <Btn
              onPress={ignoreVersion}
              style={{ alignItems: "center", padding: 6 }}
            >
              <T size={13} color={C.muted}>
                {s.skippedVersion === info.latestVersion
                  ? `已忽略 v${info.latestVersion} 弹窗提醒`
                  : "忽略此版本"}
              </T>
            </Btn>
          )}
        </View>
      )}

      {!downloading && (
        <Btn
          disabled={checking}
          onPress={() => void runCheck()}
          style={{ alignItems: "center", padding: 6 }}
        >
          <T size={13} color={C.muted}>
            {checking ? "正在检查更新…" : "重新检查"}
          </T>
        </Btn>
      )}

      <Pressable
        accessibilityRole="checkbox"
        aria-checked={s.autoUpdate}
        accessibilityState={{ checked: s.autoUpdate }}
        accessibilityLabel="启动时自动检查更新"
        onPress={() => onUpdateSettings({ ...s, autoUpdate: !s.autoUpdate })}
        style={[
          row,
          {
            ...box,
            borderColor: "#d1d3c7",
            backgroundColor: C.white,
            paddingHorizontal: 13,
            paddingVertical: 11,
            gap: 11,
          },
        ]}
      >
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: 6,
            borderWidth: 1.5,
            borderColor: s.autoUpdate ? C.ink : "#b8bbb0",
            backgroundColor: s.autoUpdate ? C.ink : C.white,
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          {s.autoUpdate && <Check size={13} strokeWidth={2.8} color="#fff" />}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <T size={14} w="700">
            启动时自动检查更新
          </T>
          <T size={12} color={C.muted}>
            打开应用时自动查询是否有新版本安装包
          </T>
        </View>
      </Pressable>

      <Field
        label="下载加速前缀（选填）"
        value={mirrorInput}
        onChange={(t) => {
          setMirrorInput(t);
          if (mirrorError) setMirrorError("");
        }}
        placeholder="如 https://ghproxy.net/，留空直连 GitHub"
      />
      {!!mirrorError && (
        <T color={C.red} size={13}>
          {mirrorError}
        </T>
      )}
      <Btn
        onPress={saveMirror}
        style={{
          ...box,
          borderColor: "#d1d3c7",
          backgroundColor: C.white,
          paddingVertical: 11,
          alignItems: "center",
        }}
      >
        <T size={14} w="700">
          保存加速地址
        </T>
      </Btn>
    </View>
  );
}

export type ImportResultStats = {
  addedItems: number;
  updatedItems: number;
  keptItems: number;
  removedItems: number;
  stagedItems: number;
  restoredAssets: number;
  skippedAssets: number;
};

type DataTransferModalProps = {
  items: Item[];
  spaces: SpaceRecord[];
  presetTags: PresetTagRecord[];
  unitLayouts?: UnitLayoutRecord[];
  remoteBackup: RemoteBackupConfig;
  onRemoteBackupChange: (config: RemoteBackupConfig) => void;
  onRunRemoteBackup: () => Promise<void>;
  onExportZip: () => Promise<{ itemCount: number; assetCount: number }>;
  onSaveZipToFolder: () => Promise<{ canceled: boolean; savedName: string }>;
  onImportBackup: (
    backup: ParsedBackup,
    mode: ImportMode,
    layoutConfirmation?: string,
  ) => Promise<ImportResultStats>;
  onOpenPendingPlacement: () => void;
  onNotice: (msg: string) => void;
};

type BusyAction = "" | "export-zip" | "save-zip" | "pick" | "download" | "import";

export function DataTransferModal({
  items,
  spaces,
  presetTags,
  unitLayouts,
  remoteBackup,
  onRemoteBackupChange,
  onRunRemoteBackup,
  onExportZip,
  onSaveZipToFolder,
  onImportBackup,
  onOpenPendingPlacement,
  onNotice,
}: DataTransferModalProps) {
  const [assetSummary, setAssetSummary] = useState<{
    count: number;
    totalBytes: number;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction>("");
  const [error, setError] = useState("");
  const [showRemoteLink, setShowRemoteLink] = useState(false);
  const [remoteLink, setRemoteLink] = useState("");
  const [pendingImport, setPendingImport] = useState<{
    filename: string;
    backup: ParsedBackup;
  } | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [stagedItems, setStagedItems] = useState(0);
  const aliveRef = useRef(true);
  const downloadRef = useRef<AbortController | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      downloadRef.current?.abort();
    };
  }, []);

  const liveItems = useMemo(() => items.filter((i) => !i.deleted), [items]);
  const liveSpaces = useMemo(() => spaces.filter((s) => !s.deleted), [spaces]);
  const livePresetTags = useMemo(
    () => presetTags.filter((t) => !t.deleted),
    [presetTags],
  );
  const liveLayouts = useMemo(
    () => (unitLayouts || []).filter((l) => !l.deleted),
    [unitLayouts],
  );

  useEffect(() => {
    let active = true;
    const ids = [...collectReferencedAssetIds(liveItems, liveLayouts)];
    if (ids.length === 0) {
      setAssetSummary({ count: 0, totalBytes: 0 });
      return;
    }
    void getLocalAssetsSummary(ids)
      .then((res) => {
        if (active) setAssetSummary(res);
      })
      .catch(() => {
        if (active) setAssetSummary({ count: 0, totalBytes: 0 });
      });
    return () => {
      active = false;
    };
  }, [liveItems, liveLayouts]);

  const importPlan = useMemo(
    () =>
      pendingImport
        ? planImport(
            {
              items: liveItems,
              spaces: liveSpaces,
              presetTags: livePresetTags,
              unitLayouts: liveLayouts,
            },
            pendingImport.backup,
            importMode,
          )
        : null,
    [pendingImport, liveItems, liveSpaces, livePresetTags, liveLayouts, importMode],
  );
  const hasLayoutConflicts = Boolean(importPlan?.layoutConfirmation);
  const mergeLabel = hasLayoutConflicts
    ? importPlan?.stagedItems
      ? "采用备份布局并暂存物品"
      : "采用备份布局"
    : "确认合并导入";

  async function handleExportZip() {
    if (busyAction) return;
    setError("");
    setBusyAction("export-zip");
    try {
      const res = await onExportZip();
      if (!aliveRef.current) return;
      onNotice(
        res.assetCount > 0
          ? `已导出备份压缩包（含 ${res.assetCount} 张图片）`
          : "已导出备份压缩包",
      );
    } catch (e) {
      if (!aliveRef.current) return;
      setError(e instanceof Error ? e.message : "导出备份失败，请重试");
    } finally {
      if (aliveRef.current) setBusyAction("");
    }
  }

  async function handleSaveZipToFolder() {
    if (busyAction) return;
    setError("");
    setBusyAction("save-zip");
    try {
      const res = await onSaveZipToFolder();
      if (!aliveRef.current) return;
      if (!res.canceled) {
        onNotice(`已保存到文件夹：${res.savedName}`);
      }
    } catch (e) {
      if (!aliveRef.current) return;
      setError(e instanceof Error ? e.message : "保存备份压缩包失败，请重试");
    } finally {
      if (aliveRef.current) setBusyAction("");
    }
  }

  async function handlePickFile() {
    if (busyAction) return;
    setError("");
    setBusyAction("pick");
    try {
      const res = await pickAndParseBackupFile();
      if (!aliveRef.current || res.canceled) return;
      setPendingImport({ filename: res.filename, backup: res.backup });
      setImportMode("merge");
    } catch (e) {
      if (!aliveRef.current) return;
      setError(e instanceof Error ? e.message : "读取备份文件失败，请重试");
    } finally {
      if (aliveRef.current) setBusyAction("");
    }
  }

  async function handleDownloadBackup() {
    if (busyAction || downloadRef.current || !remoteLink.trim()) return;
    setError("");
    setBusyAction("download");
    const controller = new AbortController();
    downloadRef.current = controller;
    try {
      const result = await downloadBackupLink(remoteLink, remoteBackup, controller.signal);
      if (!aliveRef.current) return;
      setPendingImport(result);
      setImportMode("merge");
      setRemoteLink("");
      setShowRemoteLink(false);
    } catch (cause) {
      if (aliveRef.current) {
        setError(cause instanceof Error ? cause.message : "下载备份失败，请重试");
      }
    } finally {
      downloadRef.current = null;
      if (aliveRef.current) setBusyAction("");
    }
  }

  async function handleConfirmImport() {
    if (busyAction || !pendingImport || !importPlan) return;
    setError("");
    setBusyAction("import");
    const activeMode = importPlan.mode;
    try {
      const stats = await onImportBackup(
        pendingImport.backup,
        activeMode,
        importPlan.layoutConfirmation,
      );
      if (!aliveRef.current) return;
      setPendingImport(null);
      setStagedItems(stats.stagedItems);
      const skippedNote =
        stats.skippedAssets > 0
          ? `（${stats.skippedAssets} 张图片未能恢复）`
          : "";
      if (stats.stagedItems > 0) {
        onNotice(`导入完成，${stats.stagedItems} 种物品待归位${skippedNote}`);
      } else if (activeMode === "merge") {
        onNotice(
          `导入完成：新增 ${stats.addedItems} 种，更新 ${stats.updatedItems} 种物品${skippedNote}`,
        );
      } else {
        onNotice(
          `恢复完成：已导入 ${stats.addedItems + stats.updatedItems} 种物品${skippedNote}`,
        );
      }
    } catch (e) {
      if (!aliveRef.current) return;
      setError(e instanceof Error ? e.message : "导入数据失败，请重试");
    } finally {
      if (aliveRef.current) setBusyAction("");
    }
  }

  const exportedAtText = pendingImport?.backup.exportedAt
    ? formatLocalDateTime(pendingImport.backup.exportedAt)
    : "";

  return (
    <View style={{ gap: 14 }}>
      <View
        style={{
          ...box,
          backgroundColor: "#f3f1e7",
          borderColor: "#dedbc9",
          padding: 15,
          gap: 4,
        }}
      >
        <T size={16} w="800">
          本机数据概览
        </T>
        <T size={12} color={C.muted}>
          {liveItems.length} 种物品 · {liveSpaces.length} 个空间 ·{" "}
          {livePresetTags.length} 个标签
          {liveLayouts.length > 0 ? ` · ${liveLayouts.length} 个单元布局` : ""}
          {assetSummary && assetSummary.count > 0
            ? ` · ${assetSummary.count} 张图片（${formatBytes(assetSummary.totalBytes)}）`
            : ""}
        </T>
      </View>

      <View style={{ ...ss.card, padding: 14, gap: 12 }}>
        <T size={15} w="800">
          导出数据
        </T>
        <T style={ss.hint}>
          打包导出为 .zip 压缩包，包含全部物品、收纳空间、单元布局、常用标签及本地图片文件（images/ 目录）。不含 AI 与条码库密钥，可放心保存或发给家人。
        </T>
        {assetSummary === null ? (
          <T size={12} color={C.muted}>
            正在统计本地图片体积…
          </T>
        ) : assetSummary.count > 0 ? (
          <T size={12} color={C.muted}>
            当前共 {assetSummary.count} 张本地图片（约{" "}
            {formatBytes(assetSummary.totalBytes)}），将一并打包进压缩包。
          </T>
        ) : null}

        <Primary
          label={
            busyAction === "export-zip"
              ? "正在打包备份…"
              : "导出备份压缩包（ZIP）"
          }
          disabled={Boolean(busyAction)}
          onPress={() => void handleExportZip()}
        />

        {Platform.OS === "android" && (
          <Btn
            label="保存到文件夹"
            disabled={Boolean(busyAction)}
            onPress={() => void handleSaveZipToFolder()}
            style={{
              ...box,
              minHeight: 44,
              borderColor: "#d1d3c7",
              backgroundColor: C.paper,
              paddingHorizontal: 12,
              ...row,
              justifyContent: "center",
              gap: 6,
            }}
          >
            <FolderDown size={15} color={C.ink} />
            <T size={13} w="700">
              {busyAction === "save-zip" ? "正在保存…" : "保存到文件夹"}
            </T>
          </Btn>
        )}
      </View>

      <RemoteBackupPanel
        config={remoteBackup}
        onChange={onRemoteBackupChange}
        onRun={onRunRemoteBackup}
      />

      <View style={{ ...ss.card, padding: 14, gap: 12 }}>
        <T size={15} w="800">导入备份</T>
        <T style={ss.hint}>
          选择本机 ZIP 或粘贴下载链接，预览确认后再写入本机。
        </T>
        {stagedItems > 0 && !pendingImport && (
          <View style={{ gap: 8 }}>
            <T size={13} color={C.muted}>
              本次导入有 {stagedItems} 种物品已暂存，原位置可在归位时查看。
            </T>
            <Primary
              label="查看待归位物品"
              onPress={onOpenPendingPlacement}
              disabled={Boolean(busyAction)}
            />
          </View>
        )}

        {!pendingImport || !importPlan ? (
          <>
            <Btn
              label="选择备份压缩包（ZIP）"
              disabled={Boolean(busyAction)}
              onPress={() => void handlePickFile()}
              style={{
                ...box,
                backgroundColor: C.green,
                minHeight: 44,
                paddingVertical: 12,
                paddingHorizontal: 14,
                ...row,
                justifyContent: "center",
                gap: 7,
              }}
            >
              <FolderUp size={16} color={C.ink} />
              <T size={15} w="800">
                {busyAction === "pick"
                  ? "正在读取压缩包…"
                  : "选择备份压缩包（ZIP）"}
              </T>
            </Btn>
            {showRemoteLink ? (
              <View style={{ gap: 10 }}>
                <Field
                  label="HTTPS 备份下载链接"
                  placeholder="https://…"
                  value={remoteLink}
                  onChange={setRemoteLink}
                  onSubmit={() => void handleDownloadBackup()}
                />
                <Primary
                  label={busyAction === "download" ? "正在下载…" : "下载并预览"}
                  loading={busyAction === "download"}
                  disabled={Boolean(busyAction) || !remoteLink.trim()}
                  onPress={() => void handleDownloadBackup()}
                />
              </View>
            ) : (
              <Btn
                label="从链接导入"
                disabled={Boolean(busyAction)}
                onPress={() => {
                  setError("");
                  setShowRemoteLink(true);
                }}
                style={{ ...box, ...row, minHeight: 44, justifyContent: "center", gap: 7 }}
              >
                <ExternalLink size={15} color={C.ink} />
                <T size={14} w="700">从链接导入</T>
              </Btn>
            )}
          </>
        ) : (
          <View
            style={{
              ...box,
              borderColor: "#d1d3c7",
              backgroundColor: C.paper,
              padding: 12,
              gap: 10,
            }}
          >
            <View style={[between, { gap: 8 }]}>
              <T size={14} w="700" lines={1} style={{ flex: 1, minWidth: 0 }}>
                {pendingImport.filename}
              </T>
              <Btn
                label="重选备份文件"
                disabled={Boolean(busyAction)}
                onPress={() => void handlePickFile()}
                style={{
                  ...box,
                  borderColor: "#d1d3c7",
                  backgroundColor: C.white,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}
              >
                <T size={12} w="600">
                  重选
                </T>
              </Btn>
            </View>

            <View style={{ gap: 3 }}>
              {!!exportedAtText && (
                <T size={12} color={C.muted}>
                  导出时间：{exportedAtText}
                  {pendingImport.backup.appVersion
                    ? ` · v${pendingImport.backup.appVersion}`
                    : ""}
                </T>
              )}
              <T size={12} color={C.muted}>
                包含 {importPlan.totalBackupItems} 种物品 ·{" "}
                {importPlan.spaceCount} 个空间 · {importPlan.tagCount} 个标签
                {importPlan.layoutCount > 0
                  ? ` · ${importPlan.layoutCount} 个布局`
                  : ""}
                {importPlan.assetCount > 0
                  ? ` · ${importPlan.assetCount} 张图片`
                  : ""}
              </T>
            </View>

            {pendingImport.backup.warnings.length > 0 && (
              <View style={{ gap: 2 }}>
                {pendingImport.backup.warnings.map((w, idx) => (
                  <T key={idx} size={12} color="#8a661d">
                    {w}
                  </T>
                ))}
              </View>
            )}

            {hasLayoutConflicts ? (
              <View style={{
                ...box,
                borderColor: "#d6c57a",
                backgroundColor: "#fff4ca",
                padding: 10,
                gap: 6,
              }}>
                <T size={14} w="800">同名单元的布局有冲突</T>
                {importPlan.layoutConflicts.map((conflict) => (
                  <T key={unitKey(conflict.room, conflict.unit)} size={12}>
                    {conflict.room} / {conflict.unit}
                    {conflict.stagedItems ? ` · ${conflict.stagedItems} 种待归位` : ""}
                  </T>
                ))}
                <T size={12} color={C.muted} style={{ lineHeight: 19 }}>
                  {importPlan.stagedItems > 0
                    ? `将采用这些单元的备份布局。${importPlan.stagedItems} 种物品会移入「待归位」，并保留原位置。`
                    : "将采用这些单元的备份布局，单元内的物品已有有效位置。"}
                  其他数据按合并方式导入。
                </T>
              </View>
            ) : (
              <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
                <Chip
                  title="合并导入（推荐）"
                  active={importMode === "merge"}
                  onPress={() => {
                    if (!busyAction) setImportMode("merge");
                  }}
                />
                <Chip
                  title="覆盖恢复"
                  active={importMode === "replace"}
                  onPress={() => {
                    if (!busyAction) setImportMode("replace");
                  }}
                />
              </View>
            )}

            {importPlan.mode === "merge" ? (
              <T size={12} color={C.muted} style={{ lineHeight: 19 }}>
                保留现有数据，同 ID 物品按较新的更新时间合并，空间位置与常用标签自动去重合并。预计新增{" "}
                {importPlan.addedItems} 种、更新 {importPlan.updatedItems}{" "}
                种、保留现有 {importPlan.keptItems} 种物品。
              </T>
            ) : (
              <View
                style={{
                  backgroundColor: "#fdf3f1",
                  borderWidth: 1,
                  borderColor: "#e5c3bd",
                  borderRadius: 10,
                  padding: 10,
                  ...row,
                  gap: 8,
                  alignItems: "flex-start",
                }}
              >
                <View style={{ marginTop: 2, flexShrink: 0 }}>
                  <AlertTriangle size={15} color={C.red} />
                </View>
                <T size={12} color={C.red} style={{ flex: 1, lineHeight: 19 }}>
                  覆盖恢复将替换当前本机全部 {liveItems.length}{" "}
                  种物品、空间与标签为备份中的 {importPlan.totalBackupItems}{" "}
                  种物品。此操作不可撤销。
                </T>
              </View>
            )}

            {importPlan.mode === "merge" ? (
              <Primary
                label={busyAction === "import" ? "正在导入…" : mergeLabel}
                disabled={Boolean(busyAction)}
                onPress={() => void handleConfirmImport()}
              />
            ) : (
              <Btn
                label="确认覆盖恢复"
                disabled={Boolean(busyAction)}
                onPress={() => void handleConfirmImport()}
                style={{
                  ...box,
                  borderColor: C.red,
                  backgroundColor: "#faefec",
                  padding: 13,
                  alignItems: "center",
                }}
              >
                <T w="800" size={15} color={C.red}>
                  {busyAction === "import" ? "正在恢复…" : "确认覆盖恢复"}
                </T>
              </Btn>
            )}

            <Btn
              disabled={Boolean(busyAction)}
              onPress={() => {
                setPendingImport(null);
                setError("");
              }}
              style={{ alignItems: "center", padding: 6 }}
            >
              <T size={13} color={C.muted}>
                取消导入
              </T>
            </Btn>
          </View>
        )}
      </View>

      {!!error && (
        <T color={C.red} size={13}>
          {error}
        </T>
      )}
    </View>
  );
}
