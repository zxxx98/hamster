export function preparePurchaseShare(base64: string) {
  const bytes = Uint8Array.from(atob(base64), (byte) => byte.charCodeAt(0));
  const file = new File([bytes], "屋簿采购清单.png", { type: "image/png" });
  const payload = { files: [file] };
  const canShare = typeof navigator.share === "function" && Boolean(navigator.canShare?.(payload));
  return {
    label: canShare ? "分享图片" : "保存图片",
    async send() {
      if (canShare) {
        try {
          await navigator.share(payload);
        } catch (error) {
          if (!(error instanceof Error && error.name === "AbortError")) throw error;
        }
        return;
      }
      const uri = URL.createObjectURL(file);
      const download = document.createElement("a");
      download.href = uri;
      download.download = file.name;
      document.body.appendChild(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(uri), 1000);
    },
  };
}
