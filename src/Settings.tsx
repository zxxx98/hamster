import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Switch, View } from "react-native";
import {
  Bell,
  RefreshCw,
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
  ServiceId,
  Settings,
  TagOp,
  applyTagOps,
  getServiceSummary,
  hasSyncConfig,
  normalizeTag,
  normalizeTags,
  sanitizeBarcodeSettings,
  sanitizeSyncSettings,
  sanitizeUpdateSettings,
} from "./model";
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
type Props = {
  s: Settings;
  open: (f: "days" | "spaces" | "tags" | "services" | "update") => void;
  toggle: () => void;
  count: number;
  tagCount: number;
  taggedItemCount: number;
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
  open,
  toggle,
  count,
  tagCount,
  taggedItemCount,
  availableUpdate,
}: Props) {
  const spaceNames = Object.keys(s.spacePlaces);
  const services = getServiceSummary(s);
  const dailyRows: SettingsRow[] = [
    {
      icon: MapPin,
      label: "空间与位置",
      sub: `${spaceNames.length} 个空间 · ${Object.values(s.spacePlaces).reduce((sum, list) => sum + list.length, 0)} 个常用位置`,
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
    icon: typeof RefreshCw;
    label: string;
    sub: string;
    status: string;
    ready: boolean;
  }[] = [
    {
      id: "sync",
      icon: RefreshCw,
      label: "远端同步",
      sub: services.sync.detail,
      status: services.sync.status,
      ready: services.sync.ready,
    },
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
export function ConfigForm({
  s,
  type,
  onSave,
  onSync,
}: {
  s: Settings;
  type: "sync" | "configAI";
  onSave: (v: Settings) => void;
  onSync: (v: Settings) => Promise<void>;
}) {
  const alreadyConfigured = hasSyncConfig(s);
  const [v, set] = useState<Settings>(() => ({
      ...s,
      autoSync: alreadyConfigured ? s.autoSync : true,
    })),
    [busy, loading] = useState(false),
    [error, err] = useState("");
  const put = (k: keyof Settings, x: string) => set((a) => ({ ...a, [k]: x }));
  const ai = type === "configAI";
  function switchSyncType(next: "WebDAV" | "R2") {
    if (next === v.syncType) return;
    err("");
    set((a) => ({
      ...a,
      syncType: next,
      url: "",
      username: "",
      password: "",
      access: "",
      secret: "",
      lastSync: "",
      autoSync: true,
    }));
  }
  function saveAI() {
    if (
      !v.aiUrl.startsWith("https://") ||
      !v.model.trim() ||
      !v.aiKey.trim()
    )
      return err("请填写 HTTPS 服务地址、模型名称和密钥");
    onSave(v);
  }
  function saveSyncOnly() {
    const cleaned = sanitizeSyncSettings(v);
    const hasAnyInput = Boolean(
      cleaned.url ||
        cleaned.username ||
        cleaned.password ||
        cleaned.access ||
        cleaned.secret,
    );
    if (!hasSyncConfig(cleaned) && hasAnyInput) {
      return err("请填写完整的 HTTPS 地址和凭据，或留空以关闭同步");
    }
    err("");
    onSave(hasSyncConfig(cleaned) ? cleaned : { ...cleaned, lastSync: "" });
  }
  function clearSync() {
    err("");
    onSave({
      ...v,
      url: "",
      username: "",
      password: "",
      access: "",
      secret: "",
      lastSync: "",
      autoSync: false,
    });
  }
  return (
    <View style={{ gap: 15 }}>
      {ai ? (
        <>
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
        </>
      ) : (
        <>
          <View style={[row, { gap: 8 }]}>
            {(["WebDAV", "R2"] as const).map((x) => (
              <Chip
                key={x}
                title={x}
                active={v.syncType === x}
                onPress={() => switchSyncType(x)}
              />
            ))}
          </View>
          <T style={ss.hint}>
            同步时按物品合并，保留较新的修改。WebDAV 与 Cloudflare R2 仅支持二选一配置，切换方式会清空另一种配置。
          </T>
          <Field
            label="远端文件地址"
            value={v.url}
            placeholder={
              v.syncType === "R2"
                ? "https://账户.r2.cloudflarestorage.com/桶/wubu.json"
                : "https://example.com/dav/wubu.json"
            }
            onChange={(t) => put("url", t)}
          />
          {v.syncType === "WebDAV" ? (
            <>
              <Field
                label="用户名"
                value={v.username}
                onChange={(t) => put("username", t)}
              />
              <Field
                label="应用密码"
                password
                value={v.password}
                onChange={(t) => put("password", t)}
              />
            </>
          ) : (
            <>
              <Field
                label="Access Key ID"
                value={v.access}
                onChange={(t) => put("access", t)}
              />
              <Field
                label="Secret Access Key"
                password
                value={v.secret}
                onChange={(t) => put("secret", t)}
              />
            </>
          )}
          <Pressable
            accessibilityRole="checkbox"
            aria-checked={v.autoSync}
            accessibilityState={{ checked: v.autoSync }}
            accessibilityLabel="自动同步"
            onPress={() => set((a) => ({ ...a, autoSync: !a.autoSync }))}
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
                borderColor: v.autoSync ? C.ink : "#b8bbb0",
                backgroundColor: v.autoSync ? C.ink : C.white,
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {v.autoSync && <Check size={13} strokeWidth={2.8} color="#fff" />}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T size={14} w="700">
                自动同步
              </T>
              <T size={12} color={C.muted}>
                物品新增、修改或删除后自动同步，打开应用时自动拉取
              </T>
            </View>
          </Pressable>
        </>
      )}
      {!!error && (
        <T color={C.red} size={13}>
          {error}
        </T>
      )}
      <Primary
        label={busy ? "同步中…" : ai ? "保存识别配置" : "保存并同步"}
        disabled={busy}
        onPress={
          ai
            ? saveAI
            : async () => {
                const cleaned = sanitizeSyncSettings(v);
                loading(true);
                err("");
                try {
                  await onSync(cleaned);
                } catch (e) {
                  err(e instanceof Error ? e.message : "同步失败，请检查连接");
                } finally {
                  loading(false);
                }
              }
        }
      />
      {!ai && (
        <View style={[row, { justifyContent: "center", gap: 18 }]}>
          <Btn
            onPress={saveSyncOnly}
            style={{ alignItems: "center", padding: 6 }}
          >
            <T color={C.muted}>仅保存配置</T>
          </Btn>
          {alreadyConfigured && (
            <Btn
              onPress={clearSync}
              style={{ alignItems: "center", padding: 6 }}
            >
              <T color={C.red}>清空同步配置</T>
            </Btn>
          )}
        </View>
      )}
    </View>
  );
}
export function SpaceConfig({
  spacePlaces,
  itemCounts,
  onSave,
}: {
  spacePlaces: Record<string, string[]>;
  itemCounts: Record<string, number>;
  onSave: (
    next: Record<string, string[]>,
    renames: [string, string][],
  ) => void;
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
  const [renames, setRenames] = useState<[string, string][]>([]);
  const [error, setError] = useState("");

  function addSpace() {
    const name = newSpace.trim();
    if (!name) return setError("请输入要新增的空间名称");
    if (draft[name]) return setError("空间「" + name + "」已存在");
    setError("");
    setDraft((prev) => ({ ...prev, [name]: [] }));
    setActive(name);
    setNewSpace("");
    setRenaming(false);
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
    setActive(nextName);
    setRenaming(false);
  }

  function addPlace() {
    if (!active) return;
    const place = newPlace.trim();
    if (!place) return setError("请输入详细位置名称");
    const list = draft[active] || [];
    if (list.includes(place)) return setError("该位置已存在于当前空间");
    setError("");
    setDraft((prev) => ({ ...prev, [active]: [...(prev[active] || []), place] }));
    setNewPlace("");
  }

  function removePlace(place: string) {
    if (!active) return;
    setError("");
    setDraft((prev) => ({
      ...prev,
      [active]: (prev[active] || []).filter((p) => p !== place),
    }));
  }

  const activePlaces = draft[active] || [];

  return (
    <View style={{ gap: 15 }}>
      <T style={ss.hint}>
        配置收纳空间及每个空间下的常用详细位置，添加或编辑物品时可直接点选。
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
              「{active}」的详细位置
            </T>
            {activePlaces.length ? (
              <View style={[row, { flexWrap: "wrap", gap: 7 }]}>
                {activePlaces.map((p) => (
                  <View
                    key={p}
                    style={{
                      ...box,
                      borderRadius: 18,
                      borderColor: "#d1d3c7",
                      backgroundColor: C.paper,
                      paddingLeft: 12,
                      paddingRight: 8,
                      paddingVertical: 6,
                      ...row,
                      gap: 6,
                    }}
                  >
                    <T size={13}>{p}</T>
                    <Btn
                      label={"删除位置 " + p}
                      onPress={() => removePlace(p)}
                      style={{ padding: 2 }}
                    >
                      <X size={13} color={C.muted} />
                    </Btn>
                  </View>
                ))}
              </View>
            ) : (
              <T size={12} color={C.muted}>
                暂无常用位置，可在下方添加
              </T>
            )}
          </View>

          <View style={[row, { gap: 8, alignItems: "flex-end" }]}>
            <Field
              flex
              label={"添加「" + active + "」的详细位置"}
              placeholder="例如 冷冻抽屉、顶层架"
              value={newPlace}
              onChange={(t) => {
                setNewPlace(t);
                if (error) setError("");
              }}
            />
            <Btn
              label="添加详细位置"
              onPress={addPlace}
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
        </View>
      )}

      {!!error && (
        <T color={C.red} size={13}>
          {error}
        </T>
      )}
      <Primary label="保存空间配置" onPress={() => onSave(draft, renames)} />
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

      {info?.hasUpdate && (
        <View
          style={{
            ...box,
            borderColor: "#dedbc9",
            backgroundColor: C.paper,
            padding: 13,
            gap: 6,
          }}
        >
          <T size={12} color={C.muted} w="700">
            更新内容
          </T>
          <T size={13} color={C.ink} style={{ lineHeight: 20 }}>
            {info.notes || "包含功能优化与稳定性提升"}
          </T>
        </View>
      )}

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
