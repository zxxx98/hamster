import { Directory, File, Paths } from "expo-file-system";
import { EncodingType, writeAsStringAsync } from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

export function preparePurchaseShare(base64: string) {
  return {
    label: "分享图片",
    async send() {
      if (!(await Sharing.isAvailableAsync())) {
        throw Error("此设备无法打开系统分享，请在手机端重试");
      }
      const folder = new Directory(Paths.cache, "purchase-lists");
      folder.create({ idempotent: true, intermediates: true });
      const now = Date.now();
      try {
        for (const entry of folder.list()) {
          if (entry instanceof File && now - (entry.modificationTime ?? now) > 86400000) {
            entry.delete();
          }
        }
      } catch {
        // The OS can reclaim cache entries independently.
      }
      const file = new File(folder, `屋簿采购清单-${now}.png`);
      await writeAsStringAsync(file.uri, base64, { encoding: EncodingType.Base64 });
      await Sharing.shareAsync(file.uri, {
        mimeType: "image/png",
        UTI: "public.png",
        dialogTitle: "分享采购清单",
      });
    },
  };
}
