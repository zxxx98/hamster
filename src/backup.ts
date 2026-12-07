import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import {
  base64ToBytes,
  notifyAssetReady,
  readLocalAssetBytes,
  restoreAssetFromBytes,
} from "./assets";
import {
  MAX_BACKUP_BYTES,
  type ImportMode,
  type ParsedBackup,
  buildBackupFilename,
  buildBackupZip,
  collectReferencedAssetIds,
  extractDisplayFilename,
  formatLocalDateTime,
  parseBackupZip,
  planImport,
} from "./backupCore";
import { importBackupData, loadBackupSnapshot, upsertAsset } from "./db";
import { Item, PresetTagRecord, SpaceRecord } from "./model";
import { UnitLayoutRecord } from "./unitLayout";
import { CURRENT_VERSION } from "./updaterCore";

export {
  collectReferencedAssetIds,
  planImport,
  formatLocalDateTime,
};
export type { ImportMode, ImportPlanSummary, ParsedBackup } from "./backupCore";

export function isPickerCanceledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /cancel/i.test(msg);
}

export async function prepareBackupZip(): Promise<{
  filename: string;
  bytes: Uint8Array;
  itemCount: number;
  assetCount: number;
  byteSize: number;
}> {
  const { items, spaces, presetTags, unitLayouts } = await loadBackupSnapshot();
  const assetIds = [
    ...collectReferencedAssetIds(items, unitLayouts),
  ];
  const assetFiles: Record<string, Uint8Array> = {};
  let imageBytes = 0;
  for (const assetId of assetIds) {
    const bytes = await readLocalAssetBytes(assetId);
    if (bytes && bytes.byteLength > 0) {
      imageBytes += bytes.byteLength;
      if (imageBytes >= MAX_BACKUP_BYTES) {
        throw Error("备份图片超过可恢复的大小上限（50 MB）");
      }
      assetFiles[assetId] = bytes;
    }
  }
  const packed = buildBackupZip({
    items,
    spaces,
    presetTags,
    unitLayouts,
    assetFiles,
    appVersion: CURRENT_VERSION,
  });
  return {
    filename: buildBackupFilename(),
    bytes: packed.bytes,
    itemCount: packed.itemCount,
    assetCount: packed.assetCount,
    byteSize: packed.bytes.byteLength,
  };
}

function openBackupCacheFile(filename: string): File {
  const folder = new Directory(Paths.cache, "backups");
  folder.create({ idempotent: true, intermediates: true });
  const now = Date.now();
  try {
    for (const entry of folder.list()) {
      if (
        entry instanceof File &&
        now - (entry.modificationTime ?? now) > 3600000
      ) {
        entry.delete();
      }
    }
  } catch {
    // The OS can reclaim cache entries independently.
  }
  return new File(folder, filename);
}

export async function shareBackupZip(
  filename: string,
  bytes: Uint8Array,
): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw Error("此设备无法打开系统分享，请在手机端重试");
  }
  const file = openBackupCacheFile(filename);
  file.write(bytes);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/zip",
    UTI: "public.zip-archive",
    dialogTitle: "导出屋簿备份",
  });
}

export async function saveBackupZipToDirectory(
  filename: string,
  bytes: Uint8Array,
): Promise<{ canceled: boolean; savedName: string }> {
  let pickedDir: Awaited<ReturnType<typeof Directory.pickDirectoryAsync>>;
  try {
    pickedDir = await Directory.pickDirectoryAsync();
  } catch (err) {
    if (isPickerCanceledError(err)) {
      return { canceled: true, savedName: "" };
    }
    throw err instanceof Error ? err : Error("打开文件夹选择器失败");
  }
  const dir =
    pickedDir instanceof Directory ? pickedDir : new Directory(pickedDir.uri);
  const target = dir.createFile(filename, "application/zip");
  target.write(bytes);
  return {
    canceled: false,
    savedName: extractDisplayFilename(target.name || filename),
  };
}

export async function pickAndParseBackupFile(): Promise<
  | { canceled: true }
  | { canceled: false; filename: string; backup: ParsedBackup }
> {
  let pickedRaw: Awaited<ReturnType<typeof File.pickFileAsync>>;
  try {
    // Omit MIME filter so Android file managers do not gray out .zip backups.
    pickedRaw = await File.pickFileAsync();
  } catch (err) {
    if (isPickerCanceledError(err)) {
      return { canceled: true };
    }
    throw err instanceof Error ? err : Error("打开文件选择器失败");
  }
  const first = Array.isArray(pickedRaw) ? pickedRaw[0] : pickedRaw;
  if (!first) return { canceled: true };
  const picked = first instanceof File ? first : new File(first.uri);
  if (typeof picked.size === "number" && picked.size > MAX_BACKUP_BYTES) {
    throw Error("备份文件过大（超过 50 MB），无法导入");
  }
  let bytes: Uint8Array;
  try {
    // On iOS expo-file-system File.bytes() checks write permission; legacy readAsStringAsync checks read.
    if (Platform.OS === "ios") {
      const b64 = await FileSystem.readAsStringAsync(picked.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      bytes = base64ToBytes(b64);
    } else {
      bytes = await picked.bytes();
    }
  } catch {
    throw Error(
      "无法读取所选文件，请将备份文件存到本机「下载」或「文件」目录后重试",
    );
  }
  const backup = parseBackupZip(bytes);
  return {
    canceled: false,
    filename: extractDisplayFilename(picked.name || ""),
    backup,
  };
}

export async function applyBackupImport(
  backup: ParsedBackup,
  mode: ImportMode,
  layoutConfirmation?: string,
): Promise<{
  items: Item[];
  spaces: SpaceRecord[];
  presetTags: PresetTagRecord[];
  unitLayouts: UnitLayoutRecord[];
  stats: {
    addedItems: number;
    updatedItems: number;
    keptItems: number;
    removedItems: number;
    stagedItems: number;
    restoredAssets: number;
    skippedAssets: number;
  };
}> {
  const dbRes = await importBackupData(
    {
      items: backup.items,
      spaces: backup.spaces,
      presetTags: backup.presetTags,
      unitLayouts: backup.unitLayouts,
    },
    mode,
    undefined,
    layoutConfirmation,
  );

  let restoredAssets = 0;
  let skippedAssets = 0;
  for (const [assetId, entry] of Object.entries(backup.assets)) {
    try {
      const rec = await restoreAssetFromBytes(
        assetId,
        entry.bytes,
        entry.mime,
      );
      await upsertAsset(rec);
      notifyAssetReady(rec.assetId);
      restoredAssets++;
    } catch {
      skippedAssets++;
    }
  }

  return {
    items: dbRes.items,
    spaces: dbRes.spaces,
    presetTags: dbRes.presetTags,
    unitLayouts: dbRes.unitLayouts,
    stats: {
      ...dbRes.stats,
      restoredAssets,
      skippedAssets,
    },
  };
}
