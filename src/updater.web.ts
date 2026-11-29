import {
  CURRENT_VERSION,
  ReleaseInfo,
  DownloadProgress,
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

export async function checkForUpdate(signal?: AbortSignal): Promise<ReleaseInfo> {
  return checkLatestRelease(CURRENT_VERSION, signal);
}

export async function downloadAndInstallApk(
  _info: ReleaseInfo,
  _mirror = "",
  _onProgress?: (progress: DownloadProgress) => void,
): Promise<{ fileUri: string }> {
  throw new Error("请在 Android 手机端使用自动下载安装功能");
}

export async function reinstallDownloadedApk(_fileUri: string): Promise<void> {
  throw new Error("请在 Android 手机端使用自动下载安装功能");
}

export async function cancelActiveDownload(): Promise<void> {}

export async function cleanupOldApks(): Promise<void> {}
