import { useEffect, useState } from "react";
import { AppState, Linking, Platform, Switch, View } from "react-native";
import { formatLocalDateTime } from "./backupCore";
import {
  RemoteBackupStatus,
  backupNotificationsAllowed,
  enableBackupNotifications,
  getRemoteBackupStatus,
  isRemoteBackupRunning,
  remoteBackupAvailable,
} from "./remoteBackup";
import {
  BackupProvider,
  RemoteBackupConfig,
  saveRemoteBackupConfig,
} from "./remoteBackupConfig";
import { Btn, C, Chip, Field, Primary, T, between, row, ss } from "./ui";

export function RemoteBackupPanel({
  config,
  onChange,
  onRun,
}: {
  config: RemoteBackupConfig;
  onChange: (config: RemoteBackupConfig) => void;
  onRun: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(config);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [starting, setStarting] = useState(false);
  const [notificationsAllowed, setNotificationsAllowed] = useState(true);
  const [openSystemSettings, setOpenSystemSettings] = useState(false);
  const [status, setStatus] = useState<RemoteBackupStatus>({ phase: "idle" });
  const [error, setError] = useState("");
  const running = isRemoteBackupRunning(status);

  useEffect(() => {
    if (!remoteBackupAvailable) return;
    let mounted = true;
    async function refreshStatus() {
      const next = await getRemoteBackupStatus().catch(() => null);
      if (mounted && next) setStatus(next);
    }
    function refreshPermissions() {
      void backupNotificationsAllowed()
        .then((allowed) => {
          if (mounted) setNotificationsAllowed(allowed);
        })
        .catch(() => {});
    }
    void refreshStatus();
    refreshPermissions();
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void refreshStatus();
    }, 750);
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void refreshStatus();
      refreshPermissions();
    });
    return () => {
      mounted = false;
      clearInterval(interval);
      listener.remove();
    };
  }, []);

  function updateDraft<K extends keyof RemoteBackupConfig>(
    key: K,
    value: RemoteBackupConfig[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function save(next: RemoteBackupConfig) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      onChange(await saveRemoteBackupConfig(next));
      setEditing(false);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "无法保存备份配置，请重试",
      );
    } finally {
      setSaving(false);
    }
  }

  async function run() {
    if (starting || running) return;
    setStarting(true);
    setError("");
    try {
      await onRun();
      setStatus(await getRemoteBackupStatus());
    } catch {
      setError("无法启动远端备份，请重试");
    } finally {
      setStarting(false);
    }
  }

  async function requestNotifications() {
    if (openSystemSettings) {
      await Linking.openSettings().catch(() =>
        setError("请在手机系统设置中允许屋簿通知"),
      );
      return;
    }
    const granted = await enableBackupNotifications().catch(() => false);
    setNotificationsAllowed(granted);
    setOpenSystemSettings(!granted);
  }

  const label =
    status.phase === "uploading"
      ? `正在上传 ${status.percent ?? 0}%`
      : status.phase === "retrying"
        ? "连接中断，正在重试…"
        : "正在打包…";

  return (
    <View style={{ ...ss.card, padding: 14, gap: 12 }}>
      <View style={[between, { gap: 8 }]}>
        <T size={15} w="800">
          远端备份
        </T>
        {remoteBackupAvailable && !editing && (
          <Btn
            label="配置备份"
            onPress={() => {
              setDraft(config);
              setError("");
              setEditing(true);
            }}
            style={{ padding: 6 }}
          >
            <T size={13} w="700">
              {config.directory ? "更改配置" : "配置备份"}
            </T>
          </Btn>
        )}
      </View>
      {!remoteBackupAvailable && (
        <T style={ss.hint}>请安装屋簿应用以使用远端备份。</T>
      )}
      {remoteBackupAvailable && !config.directory && !editing && (
        <T style={ss.hint}>可将 ZIP 备份保存到 WebDAV 或 Cloudflare R2。</T>
      )}
      {editing && (
        <View style={{ gap: 12 }}>
          <View style={[row, { gap: 8 }]}>
            {(["WebDAV", "R2"] as BackupProvider[]).map((provider) => (
              <Chip
                key={provider}
                title={provider}
                active={draft.provider === provider}
                onPress={() => updateDraft("provider", provider)}
              />
            ))}
          </View>
          <Field
            label={
              draft.provider === "R2"
                ? "R2 S3 API 地址（含存储桶）"
                : "WebDAV 备份目录"
            }
            placeholder={
              draft.provider === "R2"
                ? "https://账户.r2.cloudflarestorage.com/存储桶/备份/"
                : "https://example.com/dav/备份/"
            }
            value={draft.directory}
            onChange={(value) => updateDraft("directory", value)}
          />
          {draft.provider === "WebDAV" ? (
            <>
              <Field
                label="用户名"
                value={draft.username}
                onChange={(value) => updateDraft("username", value)}
              />
              <Field
                label="应用密码"
                password
                value={draft.password}
                onChange={(value) => updateDraft("password", value)}
              />
            </>
          ) : (
            <>
              <Field
                label="Access Key ID"
                value={draft.accessKey}
                onChange={(value) => updateDraft("accessKey", value)}
              />
              <Field
                label="Secret Access Key"
                password
                value={draft.secret}
                onChange={(value) => updateDraft("secret", value)}
              />
            </>
          )}
          <Primary
            label="保存备份配置"
            onPress={() => void save(draft)}
            loading={saving}
          />
          <Btn
            label="取消编辑"
            disabled={saving}
            onPress={() => {
              setError("");
              setEditing(false);
            }}
            style={{ padding: 8, alignSelf: "center" }}
          >
            <T size={13} color={C.muted}>
              取消编辑
            </T>
          </Btn>
        </View>
      )}
      {remoteBackupAvailable && config.directory && !editing && (
        <>
          <T size={13} color={C.muted}>
            {config.provider} · {config.directory}
          </T>
          <View style={[between, { gap: 10 }]}>
            <View style={{ flex: 1, gap: 4 }}>
              <T size={14} w="700">
                每天首次打开时备份
              </T>
              <T style={ss.hint}>当天已备份成功时跳过。</T>
            </View>
            <Switch
              accessibilityLabel="每天首次打开时备份"
              disabled={saving}
              trackColor={{ false: "#d4d6ca", true: "#8ab18c" }}
              thumbColor={C.white}
              value={config.automatic}
              onValueChange={(automatic) => void save({ ...config, automatic })}
            />
          </View>
          <Primary
            label={running || starting ? label : "立即备份"}
            onPress={() => void run()}
            disabled={running || starting}
          />
          {Platform.OS === "android" && !notificationsAllowed && (
            <Btn
              onPress={() => void requestNotifications()}
              label="允许备份进度通知"
              style={{ paddingVertical: 6 }}
            >
              <T size={13} color={C.muted}>
                允许通知，在系统通知栏查看进度
              </T>
            </Btn>
          )}
        </>
      )}
      {!!status.lastSuccessAt && (
        <T size={13} color={C.muted}>
          上次备份 {formatLocalDateTime(status.lastSuccessAt)} ·{" "}
          {status.lastSuccessFilename}
        </T>
      )}
      {status.phase === "success" && !!status.missingImages && (
        <T size={13} color={C.muted}>
          {status.missingImages} 张源图片已缺失，备份保存了其余数据。
        </T>
      )}
      {!!(error || status.error) && (
        <T size={13} color={C.red}>
          {error || status.error}
        </T>
      )}
    </View>
  );
}
