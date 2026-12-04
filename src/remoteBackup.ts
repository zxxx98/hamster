import { fetch } from "expo/fetch";
import { Directory, File, Paths } from "expo-file-system";
import { requireOptionalNativeModule } from "expo-modules-core";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { assetLocalUri } from "./assets";
import {
  BackupPayload,
  MAX_ASSET_BYTES,
  MAX_BACKUP_BYTES,
  MAX_JSON_UNCOMPRESSED_BYTES,
  MAX_TOTAL_UNCOMPRESSED_BYTES,
  buildBackupFilename,
  buildBackupPayload,
  collectReferencedAssetIds,
  extractDisplayFilename,
  parseBackupZip,
  validateBackupPayload,
} from "./backupCore";
import { loadBackupSnapshot } from "./db";
import { localDate } from "./model";
import {
  RemoteBackupConfig,
  buildBackupUpload,
  httpsBackupUrl,
  webDavDownloadAuthorization,
} from "./remoteBackupConfig";
import { CURRENT_VERSION } from "./updaterCore";

export type RemoteBackupStatus = {
  phase: "idle" | "packing" | "uploading" | "retrying" | "success" | "failed";
  filename?: string;
  percent?: number;
  error?: string;
  missingImages?: number;
  lastSuccessAt?: number;
  lastSuccessFilename?: string;
};

type NativeBackup = {
  beginBackup(
    filename: string,
    day: string,
    automatic: boolean,
  ): Promise<string | null>;
  appendSnapshot(
    filename: string,
    chunk: string,
    maxBytes: number,
  ): Promise<void>;
  uploadBackup(
    filename: string,
    options: {
      url: string;
      headers: Record<string, string>;
      assetDirectory: string;
      assetIds: string[];
      maxZipBytes: number;
      maxAssetBytes: number;
      maxTotalBytes: number;
    },
  ): Promise<void>;
  failBackup(filename: string, error: string): Promise<void>;
  getStatus(): Promise<RemoteBackupStatus>;
};

const nativeBackup =
  requireOptionalNativeModule<NativeBackup>("WubuRemoteBackup");
export const remoteBackupAvailable = Boolean(nativeBackup);
export const getRemoteBackupStatus = () =>
  nativeBackup?.getStatus() ??
  Promise.resolve<RemoteBackupStatus>({ phase: "idle" });
export const isRemoteBackupRunning = (status: RemoteBackupStatus) =>
  status.phase === "packing" ||
  status.phase === "uploading" ||
  status.phase === "retrying";

export async function backupNotificationsAllowed() {
  if (Platform.OS !== "android") return true;
  const [permission, channel] = await Promise.all([
    Notifications.getPermissionsAsync(),
    Notifications.getNotificationChannelAsync("remote-backup"),
  ]);
  return (
    permission.granted &&
    channel?.importance !== Notifications.AndroidImportance.NONE
  );
}

export async function enableBackupNotifications() {
  if (Platform.OS !== "android") return true;
  await Notifications.setNotificationChannelAsync("remote-backup", {
    name: "远端备份",
    importance: Notifications.AndroidImportance.LOW,
  });
  const current = await Notifications.getPermissionsAsync();
  if (!current.granted && current.canAskAgain)
    await Notifications.requestPermissionsAsync();
  return backupNotificationsAllowed();
}

async function sendSnapshot(
  native: NativeBackup,
  filename: string,
  payload: BackupPayload,
) {
  const { items, spaces, presetTags, unitLayouts, ...header } = payload;
  const append = (chunk: string) =>
    native.appendSnapshot(filename, chunk, MAX_JSON_UNCOMPRESSED_BYTES);
  await append(JSON.stringify(header).slice(0, -1));
  for (const [name, records] of Object.entries({
    items,
    spaces,
    presetTags,
    unitLayouts: unitLayouts ?? [],
  })) {
    await append(`,"${name}":[`);
    for (let index = 0; index < records.length; index += 100) {
      const batch = JSON.stringify(records.slice(index, index + 100)).slice(
        1,
        -1,
      );
      await append(index === 0 ? batch : `,${batch}`);
    }
    await append("]");
  }
  await append("}");
}

export async function requestRemoteBackup(
  config: RemoteBackupConfig,
  automatic: boolean,
  readSnapshot: typeof loadBackupSnapshot,
) {
  if (!nativeBackup || !config.directory || (automatic && !config.automatic))
    return;
  const native = nativeBackup;
  const now = new Date();
  const filename = await native.beginBackup(
    buildBackupFilename(now),
    localDate(now),
    automatic,
  );
  if (!filename) return;

  try {
    const snapshot = await readSnapshot();
    const payload = buildBackupPayload({
      ...snapshot,
      appVersion: CURRENT_VERSION,
      exportedAt: now.toISOString(),
    });
    const assetIds = [
      ...collectReferencedAssetIds(payload.items, payload.unitLayouts),
    ];
    validateBackupPayload(payload, assetIds.length);
    await sendSnapshot(native, filename, payload);

    // Content-addressed image files are immutable after they are stored.
    const assetUri = assetIds.length ? assetLocalUri(assetIds[0]) : "";
    const assetDirectory = assetUri.slice(0, assetUri.lastIndexOf("/") + 1);
    await native.uploadBackup(filename, {
      ...buildBackupUpload(config, filename),
      assetDirectory,
      assetIds,
      maxZipBytes: MAX_BACKUP_BYTES,
      maxAssetBytes: MAX_ASSET_BYTES,
      maxTotalBytes: MAX_TOTAL_UNCOMPRESSED_BYTES,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "备份失败，请重试";
    await native.failBackup(filename, message);
  }
}

const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);

export async function downloadBackupLink(
  raw: string,
  config: RemoteBackupConfig,
  signal?: AbortSignal,
) {
  let url = httpsBackupUrl(raw);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 120_000);
  let file: File | undefined;
  try {
    for (let redirects = 0; redirects <= 5; redirects++) {
      const authorization = webDavDownloadAuthorization(url, config);
      const response = await fetch(url.href, {
        headers: authorization ? { Authorization: authorization } : undefined,
        credentials: "omit",
        redirect: "manual",
        signal: controller.signal,
      }).catch(() => {
        throw Error("无法连接备份链接，请检查网络后重试");
      });
      if (REDIRECT_CODES.has(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => {});
        if (!location || redirects === 5)
          throw Error("备份链接跳转无效，请获取新的下载链接");
        url = httpsBackupUrl(location, url);
        continue;
      }
      if (!response.ok || response.status === 206) {
        await response.body?.cancel().catch(() => {});
        throw Error(
          `备份链接下载失败（HTTP ${response.status}），请检查链接是否有效`,
        );
      }
      const tooLarge = "备份文件过大（超过 50 MB），无法导入";
      if (Number(response.headers.get("content-length")) > MAX_BACKUP_BYTES)
        throw Error(tooLarge);
      if (!response.body) throw Error("备份链接未返回文件");

      const dir = new Directory(Paths.cache, "backup-imports");
      dir.create({ idempotent: true, intermediates: true });
      file = new File(
        dir,
        `${Date.now()}-${Math.random().toString(16).slice(2)}.zip`,
      );
      file.create();
      const handle = file.open();
      const reader = response.body.getReader();
      try {
        let received = 0;
        while (true) {
          const { done, value } = await reader.read().catch(() => {
            throw Error("下载连接中断，请检查网络后重试");
          });
          if (done) break;
          received += value.byteLength;
          if (received > MAX_BACKUP_BYTES) throw Error(tooLarge);
          handle.writeBytes(value);
        }
      } finally {
        handle.close();
        reader.releaseLock();
      }
      const name = extractDisplayFilename(url.pathname);
      return {
        filename: /\.zip$/i.test(name) ? name : "远端备份.zip",
        backup: parseBackupZip(await file.bytes()),
      };
    }
    throw Error("备份链接跳转无效，请获取新的下载链接");
  } catch (error) {
    if (signal?.aborted) throw Error("已取消下载备份");
    if (controller.signal.aborted)
      throw Error("下载备份超时，请检查网络后重试");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
    cancel();
    try {
      if (file?.exists) file.delete();
    } catch {
      // The system can reclaim stale download files in the cache.
    }
  }
}
