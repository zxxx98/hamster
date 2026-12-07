import appConfig from "../app.json";

export const CURRENT_VERSION = String(appConfig.expo?.version || "1.0.0").trim();
export const GITHUB_REPO = "zxxx98/hamster";

export type ReleaseInfo = {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  tagName: string;
  releaseName: string;
  notes: string;
  publishedAt: string;
  apkName: string;
  apkUrl: string;
  apkSize: number;
};

export type DownloadProgress = {
  received: number;
  total: number;
  ratio: number;
};

export class UpdateCanceledError extends Error {
  constructor() {
    super("已取消下载更新包");
    this.name = "UpdateCanceledError";
  }
}

type ParsedVersion = {
  nums: number[];
  pre: string;
};

function parseVersion(raw: string): ParsedVersion {
  const cleaned = raw.trim().replace(/^[vV]/, "").split("+")[0] || "";
  const dashIdx = cleaned.indexOf("-");
  const core = dashIdx === -1 ? cleaned : cleaned.slice(0, dashIdx);
  const pre = dashIdx === -1 ? "" : cleaned.slice(dashIdx + 1);
  const nums = core
    .split(".")
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^\d+/);
      return m ? Number.parseInt(m[0], 10) : 0;
    });
  return { nums, pre };
}

/**
 * Compare two semver-like version strings (`-1` when a < b, `0` equal, `1` when a > b).
 */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  const len = Math.max(pa.nums.length, pb.nums.length);
  for (let i = 0; i < len; i++) {
    const na = pa.nums[i] ?? 0;
    const nb = pb.nums[i] ?? 0;
    if (na < nb) return -1;
    if (na > nb) return 1;
  }
  if (!pa.pre && pb.pre) return 1;
  if (pa.pre && !pb.pre) return -1;
  if (pa.pre < pb.pre) return -1;
  if (pa.pre > pb.pre) return 1;
  return 0;
}

/**
 * Prepend an HTTPS acceleration prefix when configured; otherwise return the original URL.
 */
export function applyUpdateMirror(rawUrl: string, mirror = ""): string {
  const url = rawUrl.trim();
  const prefix = mirror.trim();
  if (!url || !prefix || !prefix.startsWith("https://")) return url;
  return `${prefix.replace(/\/+$/, "")}/${url}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

type GitHubAsset = {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
};

type GitHubReleaseResponse = {
  tag_name?: unknown;
  name?: unknown;
  body?: unknown;
  published_at?: unknown;
  assets?: unknown;
};

const compareLine = new RegExp(
  `^ *(?:\\*\\*)?Full Changelog(?:\\*\\*)?: *(https://github\\.com/${GITHUB_REPO}/compare/([a-z0-9._-]+\\.\\.\\.[a-z0-9._-]+)) *\\r?$`,
  "im",
);

export function parseReleaseNotes(notes: string) {
  const match = compareLine.exec(notes);
  return {
    summary: notes.replace(compareLine, "").trim(),
    comparisonUrl: match?.[1] || "",
    comparison: match?.[2] || "",
  };
}

export async function fetchReleaseChanges(comparison: string, signal: AbortSignal) {
  const res = await fetch(
    `https://api.github.com/repos/${GITHUB_REPO}/compare/${encodeURIComponent(comparison)}?per_page=30`,
    { headers: { Accept: "application/vnd.github+json" }, signal },
  );
  if (!res.ok) throw new Error(`读取更新日志失败（HTTP ${res.status}）`);

  const data = (await res.json()) as { commits?: { commit?: { message?: unknown } }[] };
  if (!Array.isArray(data.commits)) return [];
  return data.commits.flatMap((entry) => {
    const message = entry?.commit?.message;
    const subject = typeof message === "string" ? message.trim().split("\n")[0].trim() : "";
    return subject ? [subject] : [];
  });
}

/**
 * Fetch the latest GitHub Release metadata and inspect whether an Android APK update exists.
 */
export async function checkLatestRelease(
  currentVersion = CURRENT_VERSION,
  signal?: AbortSignal,
): Promise<ReleaseInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      {
        method: "GET",
        headers: {
          Accept: "application/vnd.github+json",
        },
        signal: controller.signal,
      },
    );

    if (res.status === 404) {
      throw new Error("暂无已发布的更新版本");
    }
    if (res.status === 403 || res.status === 429) {
      throw new Error("检查更新请求过于频繁，请稍后再试");
    }
    if (!res.ok) {
      throw new Error(`检查更新失败（HTTP ${res.status}）`);
    }

    const data = (await res.json()) as GitHubReleaseResponse;
    const tagName = typeof data.tag_name === "string" ? data.tag_name.trim() : "";
    const latestVersion = tagName.replace(/^[vV]/, "");
    if (!latestVersion) {
      throw new Error("远端版本信息不完整");
    }

    const assets = Array.isArray(data.assets)
      ? (data.assets as GitHubAsset[])
      : [];
    const apk = assets.find(
      (item) =>
        item &&
        typeof item.name === "string" &&
        item.name.toLowerCase().endsWith(".apk") &&
        typeof item.browser_download_url === "string" &&
        item.browser_download_url.startsWith("https://"),
    );

    const apkName = typeof apk?.name === "string" ? apk.name : "";
    const apkUrl =
      typeof apk?.browser_download_url === "string"
        ? apk.browser_download_url
        : "";
    const apkSize =
      typeof apk?.size === "number" && Number.isFinite(apk.size) ? apk.size : 0;

    return {
      currentVersion,
      latestVersion,
      hasUpdate: Boolean(
        apkUrl && compareVersions(currentVersion, latestVersion) < 0,
      ),
      tagName: tagName || `v${latestVersion}`,
      releaseName:
        typeof data.name === "string" && data.name.trim()
          ? data.name.trim()
          : tagName || `v${latestVersion}`,
      notes: typeof data.body === "string" ? data.body.trim() : "",
      publishedAt:
        typeof data.published_at === "string" ? data.published_at : "",
      apkName,
      apkUrl,
      apkSize,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        signal?.aborted ? "已取消检查更新" : "检查更新超时，请检查网络连接",
      );
    }
    throw err instanceof Error ? err : new Error("检查更新失败，请检查网络连接");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
