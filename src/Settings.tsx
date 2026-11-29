import { useRef, useState } from "react";
import { Pressable, View, Switch } from "react-native";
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
} from "lucide-react-native";
import { C, T, Btn, Field, Primary, Chip, row, between, box, ss } from "./ui";
import {
  BarcodeProvider,
  Settings,
  barcodeProviderLabel,
  hasDomesticBarcodeConfig,
  hasSyncConfig,
  sanitizeBarcodeSettings,
  sanitizeSyncSettings,
} from "./model";
import { lookupBarcode } from "./barcode";
type Props = {
  s: Settings;
  open: (f: "sync" | "configAI" | "days" | "spaces" | "barcode") => void;
  toggle: () => void;
  count: number;
};
export function SettingsPage({ s, open, toggle, count }: Props) {
  const spaceNames = Object.keys(s.spacePlaces);
  const placeTotal = Object.values(s.spacePlaces).reduce(
    (sum, list) => sum + list.length,
    0,
  );
  return (
    <View style={{ gap: 20 }}>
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
      <View style={{ ...ss.card, paddingHorizontal: 15 }}>
        {[
          {
            icon: MapPin,
            label: "空间与位置",
            sub: `${spaceNames.length} 个空间 · ${placeTotal} 个常用位置`,
            fn: () => open("spaces"),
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
          {
            icon: RefreshCw,
            label: "远端同步",
            sub: hasSyncConfig(s)
              ? `${s.syncType} · ${s.autoSync ? "已开启自动同步" : "手动同步"}${s.lastSync ? " · " + s.lastSync : ""}`
              : "WebDAV 或 Cloudflare R2",
            fn: () => open("sync"),
          },
          {
            icon: ScanBarcode,
            label: "商品条码库",
            sub: hasDomesticBarcodeConfig(s)
              ? `${barcodeProviderLabel[s.barcodeProvider]} · 未命中回退开源库`
              : "开源商品库（免配置）· 可配国内 69 码",
            fn: () => open("barcode"),
          },
          {
            icon: Sparkles,
            label: "AI 识别服务",
            sub: s.aiKey ? s.model : "配置视觉模型与密钥",
            fn: () => open("configAI"),
          },
        ].map((e, i) => (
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
                  value={s.notify}
                  trackColor={{ false: "#d4d6ca", true: "#8ab18c" }}
                  thumbColor="#fffefa"
                />
              </View>
            ) : (
              <View style={{ flexShrink: 0 }}>
                <ChevronRight size={16} color={C.muted} />
              </View>
            )}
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

const barcodeChips: { id: BarcodeProvider; label: string }[] = [
  { id: "open", label: "开源库（免配置）" },
  { id: "mxnzp", label: "MXNZP（免费）" },
  { id: "custom", label: "自定义接口" },
];

const barcodeHints: Record<BarcodeProvider, string> = {
  open: "无需配置密钥，扫码时直接查询 Open Food / Beauty / Products Facts 开源商品库（覆盖常见食品饮料，部分日用品需手动补充）。注意：条码仅含商品名与规格，不包含批次保质期。",
  mxnzp:
    "前往 mxnzp.com 申请免费的 app_id 与 app_secret，对国内 69 码覆盖更全；未命中或超时自动回退开源商品库。注意：条码仅含商品信息，保质期需手动或拍照录入。",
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
  const [testing, setTesting] = useState(false);
  const [testInfo, setTestInfo] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const testSeq = useRef(0);

  function switchProvider(next: BarcodeProvider) {
    if (next === v.barcodeProvider) return;
    testSeq.current++;
    setTesting(false);
    setError("");
    setTestInfo(null);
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
    if (testInfo) setTestInfo(null);
    setV((prev) => ({ ...prev, [k]: val }));
  }

  function validate(target: Settings): string {
    if (target.barcodeProvider === "mxnzp") {
      if (!target.barcodeAppId.trim() || !target.barcodeKey.trim()) {
        return "请填写 MXNZP 的 app_id 和 app_secret";
      }
    } else if (target.barcodeProvider === "custom") {
      if (!target.barcodeUrl.trim().startsWith("https://")) {
        return "请输入以 https:// 开头的查询地址";
      }
    }
    return "";
  }

  function save() {
    const cleaned = sanitizeBarcodeSettings(v);
    const msg = validate(cleaned);
    if (msg) return setError(msg);
    setError("");
    onSave(cleaned);
  }

  async function runTest() {
    const cleaned = sanitizeBarcodeSettings(v);
    const msg = validate(cleaned);
    if (msg) {
      setError(msg);
      return;
    }
    const token = ++testSeq.current;
    setError("");
    setTesting(true);
    setTestInfo(null);
    try {
      const res = await lookupBarcode("6921168593910", cleaned);
      if (token !== testSeq.current) return;
      if (res.product) {
        const warnNote =
          cleaned.barcodeProvider !== "open" &&
          res.product.source === "开源商品库"
            ? "（已回退开源库）"
            : "";
        setTestInfo({
          ok: true,
          text: `已匹配：${res.product.name} · 单位「${res.product.unit}」（来源：${res.product.source}${warnNote}）`,
        });
      } else {
        setTestInfo({
          ok: false,
          text: res.warning
            ? `${res.warning}，且开源库未命中`
            : "未查到此测试条码，请检查网络或配置",
        });
      }
    } finally {
      if (token === testSeq.current) setTesting(false);
    }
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
      {testInfo && (
        <View
          style={{
            ...box,
            borderColor: testInfo.ok ? "#9ab59a" : "#d9b4ad",
            backgroundColor: testInfo.ok ? "#ebf3e8" : "#faefec",
            paddingHorizontal: 12,
            paddingVertical: 10,
          }}
        >
          <T size={13} color={testInfo.ok ? "#2f5731" : C.red}>
            {testInfo.text}
          </T>
        </View>
      )}
      <Primary label="保存条码库配置" onPress={save} />
      <Btn
        disabled={testing}
        onPress={() => void runTest()}
        style={{ alignItems: "center", padding: 6 }}
      >
        <T size={13} color={C.muted}>
          {testing ? "正在测试查询…" : "测试查询（农夫山泉 6921168593910）"}
        </T>
      </Btn>
    </View>
  );
}
