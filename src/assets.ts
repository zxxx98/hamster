import { Sha256 } from "@aws-crypto/sha256-js";
import { decode as decodeBase64, encode as encodeBase64 } from "base-64";
import * as FileSystem from "expo-file-system/legacy";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { AssetRecord, isValidAssetId } from "./model";

const assetListeners = new Set<(assetId: string) => void>();

export function subscribeAssetReady(
  fn: (assetId: string) => void,
): () => void {
  assetListeners.add(fn);
  return () => {
    assetListeners.delete(fn);
  };
}

export function notifyAssetReady(assetId: string): void {
  for (const fn of assetListeners) {
    try {
      fn(assetId);
    } catch {
      // Ignore individual UI listener failures.
    }
  }
}

export function assetLocalUri(assetId: string): string {
  if (!isValidAssetId(assetId)) return "";
  const base = FileSystem.documentDirectory;
  return base ? `${base}wubu-images/${assetId}.jpg` : "";
}

export function itemImageUri({ imageAssetId, imageUrl }: {
  imageAssetId?: string;
  imageUrl?: string;
}): string {
  return imageAssetId ? assetLocalUri(imageAssetId) : imageUrl || "";
}

export async function ensureAssetsDir(): Promise<string> {
  const base = FileSystem.documentDirectory;
  if (!base) throw Error("设备存储目录不可用");
  const dir = `${base}wubu-images`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  return dir;
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = decodeBase64(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return encodeBase64(parts.join(""));
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const h = new Sha256();
  h.update(data);
  const digest = await h.digest();
  return Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("");
}

async function renderWithRelease(
  source: Parameters<typeof ImageManipulator.manipulate>[0],
  configure?: (
    ctx: ReturnType<typeof ImageManipulator.manipulate>,
  ) => ReturnType<typeof ImageManipulator.manipulate>,
) {
  const ctx = ImageManipulator.manipulate(source);
  try {
    return await (configure ? configure(ctx) : ctx).renderAsync();
  } finally {
    ctx.release();
  }
}

async function resizeAndSaveJpeg(
  sourceUri: string,
  maxEdge: number,
  compress: number,
  opts?: { width?: number; height?: number; base64?: boolean },
) {
  let width = opts?.width || 0;
  let height = opts?.height || 0;
  let ref = !width || !height ? await renderWithRelease(sourceUri) : null;
  if (ref) {
    width = ref.width;
    height = ref.height;
  }
  try {
    if (Math.max(width, height) > maxEdge) {
      const resized = await renderWithRelease(ref ?? sourceUri, (ctx) =>
        width >= height
          ? ctx.resize({ width: maxEdge })
          : ctx.resize({ height: maxEdge }),
      );
      ref?.release();
      ref = resized;
    } else if (!ref) {
      ref = await renderWithRelease(sourceUri);
    }
    return await ref.saveAsync({
      compress,
      format: SaveFormat.JPEG,
      base64: Boolean(opts?.base64),
    });
  } finally {
    ref?.release();
  }
}

export async function compressPhotoForAI(
  sourceUri: string,
  width?: number,
  height?: number,
): Promise<{ base64: string; mime: string }> {
  const res = await resizeAndSaveJpeg(sourceUri, 1024, 0.7, {
    width,
    height,
    base64: true,
  });
  await FileSystem.deleteAsync(res.uri, { idempotent: true }).catch(() => {});
  if (!res.base64) throw Error("照片读取失败");
  return { base64: res.base64, mime: "image/jpeg" };
}

async function saveCompressedAssetImage(
  sourceUri: string,
  maxEdge: number,
  compress: number,
  width?: number,
  height?: number,
): Promise<{ asset: AssetRecord; width: number; height: number }> {
  const res = await resizeAndSaveJpeg(sourceUri, maxEdge, compress, {
    width,
    height,
    base64: true,
  });
  try {
    if (!res.base64) throw Error("图片处理失败");
    const bytes = base64ToBytes(res.base64);
    const assetId = await sha256Hex(bytes);
    await ensureAssetsDir();
    const targetUri = assetLocalUri(assetId);
    const existing = await FileSystem.getInfoAsync(targetUri);
    if (!existing.exists) {
      await FileSystem.copyAsync({ from: res.uri, to: targetUri });
    }
    notifyAssetReady(assetId);
    return {
      asset: {
        assetId,
        mime: "image/jpeg",
        byteSize: bytes.byteLength,
        localUri: targetUri,
        uploaded: false,
        createdAt: Date.now(),
      },
      width: res.width,
      height: res.height,
    };
  } finally {
    await FileSystem.deleteAsync(res.uri, { idempotent: true }).catch(() => {});
  }
}

export async function saveCompressedItemImage(
  sourceUri: string,
  width?: number,
  height?: number,
): Promise<AssetRecord> {
  const saved = await saveCompressedAssetImage(
    sourceUri,
    720,
    0.75,
    width,
    height,
  );
  return saved.asset;
}

export async function saveCompressedLayoutImage(
  sourceUri: string,
  width?: number,
  height?: number,
): Promise<{ asset: AssetRecord; width: number; height: number }> {
  return saveCompressedAssetImage(sourceUri, 1080, 0.78, width, height);
}

export async function hasLocalAsset(assetId: string): Promise<boolean> {
  const uri = assetLocalUri(assetId);
  if (!uri) return false;
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists && !info.isDirectory && info.size > 0;
}

export async function readLocalAssetBytes(
  assetId: string,
): Promise<Uint8Array | null> {
  const uri = assetLocalUri(assetId);
  if (!uri || !(await hasLocalAsset(assetId))) return null;
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return base64ToBytes(b64);
}

export async function finalizeDownloadedAsset(
  assetId: string,
  tempUri: string,
): Promise<AssetRecord> {
  if (!isValidAssetId(assetId)) throw Error("图片标识格式无效");
  const info = await FileSystem.getInfoAsync(tempUri);
  if (!info.exists || info.isDirectory || info.size <= 0) {
    throw Error("下载的图片文件无效");
  }
  await ensureAssetsDir();
  const targetUri = assetLocalUri(assetId);
  const existing = await FileSystem.getInfoAsync(targetUri);
  if (!existing.exists) {
    await FileSystem.moveAsync({ from: tempUri, to: targetUri });
  } else {
    await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});
  }
  notifyAssetReady(assetId);
  return {
    assetId,
    mime: "image/jpeg",
    byteSize: info.size,
    localUri: targetUri,
    uploaded: true,
    createdAt: Date.now(),
  };
}

export async function getLocalAssetsSummary(
  assetIds: string[],
): Promise<{ count: number; totalBytes: number }> {
  const uniqueIds = [...new Set(assetIds.filter((id) => isValidAssetId(id)))];
  let count = 0;
  let totalBytes = 0;
  for (const id of uniqueIds) {
    const uri = assetLocalUri(id);
    if (!uri) continue;
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && !info.isDirectory && info.size > 0) {
      count += 1;
      totalBytes += info.size;
    }
  }
  return { count, totalBytes };
}

export async function restoreAssetFromBytes(
  assetId: string,
  bytes: Uint8Array,
  mime = "image/jpeg",
): Promise<AssetRecord> {
  if (!isValidAssetId(assetId)) throw Error("图片标识格式无效");
  if (bytes.byteLength <= 0) throw Error("图片数据为空");
  const digest = await sha256Hex(bytes);
  if (digest !== assetId) throw Error("图片校验失败");
  await ensureAssetsDir();
  const targetUri = assetLocalUri(assetId);
  const existing = await FileSystem.getInfoAsync(targetUri);
  if (!existing.exists || existing.isDirectory || existing.size <= 0) {
    await FileSystem.writeAsStringAsync(targetUri, bytesToBase64(bytes), {
      encoding: FileSystem.EncodingType.Base64,
    });
  }
  notifyAssetReady(assetId);
  return {
    assetId,
    mime: mime.startsWith("image/") ? mime : "image/jpeg",
    byteSize: bytes.byteLength,
    localUri: targetUri,
    uploaded: false,
    createdAt: Date.now(),
  };
}
