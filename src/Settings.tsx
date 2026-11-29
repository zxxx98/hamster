import { useState } from "react";
import { View, Switch } from "react-native";
import {
  Bell,
  RefreshCw,
  Sparkles,
  HardDrive,
  ChevronRight,
  Clock3,
} from "lucide-react-native";
import { C, T, Btn, Field, Primary, Chip, row, box, ss } from "./ui";
import { Settings } from "./model";
type Props = {
  s: Settings;
  open: (f: "sync" | "configAI" | "days") => void;
  toggle: () => void;
  count: number;
};
export function SettingsPage({ s, open, toggle, count }: Props) {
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
        <HardDrive size={32} color={C.ink} />
        <View>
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
            sub: s.lastSync
              ? "最近同步 " + s.lastSync
              : "WebDAV 或 Cloudflare R2",
            fn: () => open("sync"),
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
            <e.icon size={20} color={C.ink} />
            <View style={{ flex: 1, gap: 4 }}>
              <T w="700">{e.label}</T>
              <T size={12} color={C.muted}>
                {e.sub}
              </T>
            </View>
            {e.sw ? (
              <View pointerEvents="none">
                <Switch value={s.notify} trackColor={{ true: "#8ab18c" }} />
              </View>
            ) : (
              <ChevronRight size={16} color={C.muted} />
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
  const [v, set] = useState(s),
    [busy, loading] = useState(false),
    [error, err] = useState("");
  const put = (k: keyof Settings, x: string) => set((a) => ({ ...a, [k]: x }));
  const ai = type === "configAI";
  function save() {
    if (
      ai &&
      (!v.aiUrl.startsWith("https://") || !v.model.trim() || !v.aiKey.trim())
    )
      return err("请填写 HTTPS 服务地址、模型名称和密钥");
    onSave(v);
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
                onPress={() => put("syncType", x)}
              />
            ))}
          </View>
          <T style={ss.hint}>
            同步时按物品合并，保留较新的修改。请使用已存在的远端目录或存储桶。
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
            ? save
            : async () => {
                loading(true);
                err("");
                try {
                  await onSync(v);
                } catch (e) {
                  err(e instanceof Error ? e.message : "同步失败，请检查连接");
                } finally {
                  loading(false);
                }
              }
        }
      />
      {!ai && (
        <Btn
          onPress={() => onSave(v)}
          style={{ alignItems: "center", padding: 6 }}
        >
          <T color={C.muted}>仅保存配置</T>
        </Btn>
      )}
    </View>
  );
}
