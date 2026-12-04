import { Sha256 } from "@aws-crypto/sha256-js";
import { encode } from "base-64";
import * as SecureStore from "expo-secure-store";

export type BackupProvider = "WebDAV" | "R2";
export type RemoteBackupConfig = {
  provider: BackupProvider;
  directory: string;
  username: string;
  password: string;
  accessKey: string;
  secret: string;
  automatic: boolean;
};

export const defaultRemoteBackupConfig: RemoteBackupConfig = {
  provider: "WebDAV",
  directory: "",
  username: "",
  password: "",
  accessKey: "",
  secret: "",
  automatic: false,
};

export function httpsBackupUrl(raw: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(raw.trim(), base);
  } catch {
    throw Error("请输入有效的 HTTPS 地址");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !url.hostname
  ) {
    throw Error("请输入有效的 HTTPS 地址，凭据请单独填写");
  }
  url.hash = "";
  return url;
}

function resolvedPath(path: string): string {
  try {
    const segments = path.split("/").map(decodeURIComponent);
    if (
      segments.some(
        (part) => /[/\\%\x00-\x1f]/.test(part) || part === "." || part === "..",
      )
    ) {
      return "";
    }
    return segments.join("/");
  } catch {
    return "";
  }
}

export function validateRemoteBackupConfig(
  draft: RemoteBackupConfig,
): RemoteBackupConfig {
  const directory = draft.directory.trim();
  const username = draft.username.trim();
  const accessKey = draft.accessKey.trim();
  const secret = draft.secret.trim();
  if (!directory) {
    return { ...defaultRemoteBackupConfig, provider: draft.provider };
  }
  if (/[?#]/.test(directory)) throw Error("备份目录地址请去掉查询参数和片段");
  const url = httpsBackupUrl(directory);
  if (!resolvedPath(url.pathname) || /\.(?:json|zip)\/*$/i.test(url.pathname)) {
    throw Error("请输入备份目录地址，例如以 /备份/ 结尾的地址");
  }
  if (draft.provider === "WebDAV") {
    if (
      Boolean(username) !== Boolean(draft.password) ||
      username.includes(":")
    ) {
      throw Error("请填写有效的 WebDAV 用户名和应用密码，匿名目录可留空");
    }
  } else {
    const r2 = /^[a-z0-9-]+(?:\.[a-z0-9-]+)?\.r2\.cloudflarestorage\.com$/;
    if (!r2.test(url.hostname) || url.port || !url.pathname.split("/")[1]) {
      throw Error("请填写包含存储桶名称的 R2 S3 API 地址");
    }
    if (!/^[a-zA-Z0-9]+$/.test(accessKey) || !secret) {
      throw Error("请填写有效的 R2 Access Key ID 和 Secret Access Key");
    }
  }
  return {
    provider: draft.provider,
    directory: `${url.origin}${url.pathname.replace(/\/+$/, "")}/`,
    username: draft.provider === "WebDAV" ? username : "",
    password: draft.provider === "WebDAV" ? draft.password : "",
    accessKey: draft.provider === "R2" ? accessKey : "",
    secret: draft.provider === "R2" ? secret : "",
    automatic: draft.automatic,
  };
}

const SETTINGS_KEY = "wubu.remote-backup";

export async function readRemoteBackupConfig(): Promise<RemoteBackupConfig> {
  const stored = await SecureStore.getItemAsync(SETTINGS_KEY);
  if (stored) {
    try {
      const raw = JSON.parse(stored);
      return validateRemoteBackupConfig({
        provider: raw.provider === "R2" ? "R2" : "WebDAV",
        directory: typeof raw.directory === "string" ? raw.directory : "",
        username: typeof raw.username === "string" ? raw.username : "",
        password: typeof raw.password === "string" ? raw.password : "",
        accessKey: typeof raw.accessKey === "string" ? raw.accessKey : "",
        secret: typeof raw.secret === "string" ? raw.secret : "",
        automatic: raw.automatic === true,
      });
    } catch {
      // Older or invalid settings can be replaced from the backup screen.
    }
  }
  return { ...defaultRemoteBackupConfig };
}

export async function saveRemoteBackupConfig(draft: RemoteBackupConfig) {
  const config = validateRemoteBackupConfig(draft);
  await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(config));
  return config;
}

function basicAuthorization(config: RemoteBackupConfig) {
  if (!config.username) return undefined;
  const bytes = new TextEncoder().encode(
    `${config.username}:${config.password}`,
  );
  return `Basic ${encode(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""))}`;
}

export function webDavDownloadAuthorization(
  url: URL,
  config: RemoteBackupConfig,
) {
  if (config.provider !== "WebDAV" || !config.directory) return undefined;
  const directory = new URL(config.directory);
  if (url.origin !== directory.origin) return undefined;
  const path = resolvedPath(url.pathname);
  const directoryPath = resolvedPath(directory.pathname);
  if (!path || !directoryPath || !path.startsWith(directoryPath))
    return undefined;
  return basicAuthorization(config);
}

const awsEscape = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

function hash(text: string, key?: Uint8Array | string) {
  const sha = new Sha256(key);
  sha.update(text);
  return sha.digestSync();
}

export function buildBackupUpload(
  config: RemoteBackupConfig,
  filename: string,
  now = new Date(),
) {
  const url = new URL(filename, config.directory);
  const headers: Record<string, string> = { "Content-Type": "application/zip" };
  if (config.provider === "WebDAV") {
    const authorization = basicAuthorization(config);
    if (authorization) headers.Authorization = authorization;
    return { url: url.href, headers };
  }

  // Sign a single PUT without reading the ZIP into JS. The URL is only used by this job.
  const path = url.pathname
    .split("/")
    .map((part) => awsEscape(decodeURIComponent(part)))
    .join("/");
  const timestamp = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = timestamp.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const query = [
    "X-Amz-Algorithm=AWS4-HMAC-SHA256",
    "X-Amz-Content-Sha256=UNSIGNED-PAYLOAD",
    `X-Amz-Credential=${awsEscape(`${config.accessKey}/${scope}`)}`,
    `X-Amz-Date=${timestamp}`,
    "X-Amz-Expires=3600",
    "X-Amz-SignedHeaders=host",
  ].join("&");
  const canonical = [
    "PUT",
    path,
    query,
    `host:${url.host}\n`,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const signatureInput = [
    "AWS4-HMAC-SHA256",
    timestamp,
    scope,
    hex(hash(canonical)),
  ].join("\n");
  let key = hash(day, `AWS4${config.secret}`);
  for (const part of ["auto", "s3", "aws4_request"]) key = hash(part, key);
  return {
    url: `${url.origin}${path}?${query}&X-Amz-Signature=${hex(hash(signatureInput, key))}`,
    headers,
  };
}
