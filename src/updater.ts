import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import {
  CURRENT_VERSION,
  ReleaseInfo,
  DownloadProgress,
  UpdateCanceledError,
  applyUpdateMirror,
  checkLatestRelease,
} from "./updaterCore";

export {
  CURRENT_VERSION,
  GITHUB_REPO,
  UpdateCanceledError,
  compareVersions,
  applyUpdateMirror,
  formatBytes,
  checkLatestRelease,
  type ReleaseInfo,
  type DownloadProgress,
} from "./updaterCore";

let activeTask: FileSystem.DownloadResumable | null = null;
let activeFileUri = "";
let activeCanceled = false;

export async function checkForUpdate(signal?: AbortSignal): Promise<ReleaseInfo> {
  return checkLatestRelease(CURRENT_VERSION, signal);
}

async function openApkInstaller(fileUri: string): Promise<void> {
  if (Platform.OS !== "android") {
    throw new Error("当前设备不支持 APK 应用内安装");
  }
  const info = await FileSystem.getInfoAsync(fileUri);
  if (!info.exists || info.isDirectory || info.size <= 0) {
    throw new Error("安装包文件不存在或已损坏，请重新下载");
  }
  const contentUri = await FileSystem.getContentUriAsync(fileUri);
  // FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK lets Android PackageInstaller read the FileProvider URI.
  await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
    data: contentUri,
    type: "application/vnd.android.package-archive",
    flags: 1 | 268435456,
  });
}

export async function cancelActiveDownload(): Promise<void> {
  activeCanceled = true;
  const task = activeTask;
  const uri = activeFileUri;
  activeTask = null;
  activeFileUri = "";
  if (task) {
    await task.cancelAsync().catch(() => {});
  }
  if (uri) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}

export async function downloadAndInstallApk(
  info: ReleaseInfo,
  mirror = "",
  onProgress?: (progress: DownloadProgress) => void,
): Promise<{ fileUri: string }> {
  if (Platform.OS !== "android") {
    throw new Error("请在 Android 手机端使用自动下载安装功能");
  }
  if (!info.apkUrl) {
    throw new Error("未找到可用的 Android 安装包");
  }
  const dir = FileSystem.cacheDirectory;
  if (!dir) {
    throw new Error("设备缓存目录不可用，无法保存安装包");
  }

  await cancelActiveDownload();
  activeCanceled = false;

  const safeVer =
    info.latestVersion.replace(/[^a-zA-Z0-9._-]/g, "_") || "latest";
  const fileUri = `${dir}wubu-${safeVer}.apk`;
  await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});

  const downloadUrl = applyUpdateMirror(info.apkUrl, mirror);
  const task = FileSystem.createDownloadResumable(
    downloadUrl,
    fileUri,
    {},
    ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
      if (activeCanceled) return;
      const total =
        totalBytesExpectedToWrite > 0
          ? totalBytesExpectedToWrite
          : info.apkSize;
      const ratio =
        total > 0 ? Math.min(1, Math.max(0, totalBytesWritten / total)) : 0;
      onProgress?.({ received: totalBytesWritten, total, ratio });
    },
  );

  activeTask = task;
  activeFileUri = fileUri;

  try {
    const result = await task.downloadAsync();
    if (activeCanceled) {
      throw new UpdateCanceledError();
    }
    if (!result) {
      throw new Error("下载已中断");
    }
    if (result.status !== 200) {
      throw new Error(`下载安装包失败（HTTP ${result.status}）`);
    }

    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    if (!fileInfo.exists || fileInfo.isDirectory || fileInfo.size <= 0) {
      throw new Error("安装包写入失败，请检查设备剩余空间");
    }
    if (info.apkSize > 0 && fileInfo.size < info.apkSize * 0.98) {
      throw new Error("下载的安装包不完整，请更换网络或加速地址后重试");
    }

    onProgress?.({
      received: fileInfo.size,
      total: fileInfo.size,
      ratio: 1,
    });

    await openApkInstaller(fileUri);
    return { fileUri };
  } catch (err) {
    if (activeCanceled || err instanceof UpdateCanceledError) {
      await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(
        () => {},
      );
      throw new UpdateCanceledError();
    }
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
    throw err instanceof Error ? err : new Error("下载安装包失败，请重试");
  } finally {
    if (activeTask === task) {
      activeTask = null;
      activeFileUri = "";
    }
  }
}

export async function reinstallDownloadedApk(fileUri: string): Promise<void> {
  await openApkInstaller(fileUri);
}

export async function cleanupOldApks(): Promise<void> {
  if (Platform.OS !== "android" || !FileSystem.cacheDirectory) return;
  try {
    const entries = await FileSystem.readDirectoryAsync(
      FileSystem.cacheDirectory,
    );
    await Promise.all(
      entries
        .filter((name) => /^wubu-.*\.apk$/i.test(name))
        .map((name) =>
          FileSystem.deleteAsync(`${FileSystem.cacheDirectory}${name}`, {
            idempotent: true,
          }).catch(() => {}),
        ),
    );
  } catch {
    // Cache cleanup failure should never interrupt startup.
  }
}
