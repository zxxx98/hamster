import { Item } from "./model";
const secretKeys = ["aiKey", "secret", "password", "barcodeKey"];
export async function readData(key: string) {
  const stored = localStorage.getItem("wubu." + key);
  if (key !== "settings") return stored;
  const session = sessionStorage.getItem("wubu.settings");
  if (!stored && !session) return null;
  return JSON.stringify({
    ...JSON.parse(stored || "{}"),
    ...JSON.parse(session || "{}"),
  });
}
export async function writeData(key: string, v: string) {
  if (key !== "settings") {
    localStorage.setItem("wubu." + key, v);
    return;
  }
  const value = JSON.parse(v),
    secrets: Record<string, string> = {};
  for (const k of secretKeys) {
    secrets[k] = value[k];
    delete value[k];
  }
  localStorage.setItem("wubu.settings", JSON.stringify(value));
  sessionStorage.setItem("wubu.settings", JSON.stringify(secrets));
}
export async function askNotifications() {
  throw Error("请在 iOS 或 Android 版开启系统本地通知。");
}
export async function schedule(_items: Item[], _days: number, _on: boolean) {}
function selectImageFile(camera: boolean): Promise<File | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (camera) input.setAttribute("capture", "environment");
    input.oncancel = () => resolve(null);
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      if (!f.type.startsWith("image/")) return reject(Error("请选择图片文件"));
      if (f.size > 12 * 1024 * 1024)
        return reject(Error("请选择小于 12 MB 的图片"));
      resolve(f);
    };
    input.click();
  });
}
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(Error("读取图片失败"));
    r.readAsDataURL(file);
  });
}
export async function pickPhoto(
  camera: boolean,
): Promise<{ base64: string; mime: string } | null> {
  const f = await selectImageFile(camera);
  if (!f) return null;
  const dataUrl = await readAsDataUrl(f);
  return { base64: dataUrl.split(",")[1], mime: f.type };
}
export async function pickItemImage(camera: boolean): Promise<string | null> {
  const f = await selectImageFile(camera);
  if (!f) return null;
  const objectUrl = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(Error("图片读取失败"));
      el.src = objectUrl;
    });
    const max = 320;
    const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || max) * scale));
    const h = Math.max(1, Math.round((img.height || max) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("无法创建图片画布");
    ctx.fillStyle = "#fffefa";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.8);
  } catch {
    if (f.size <= 300 * 1024) return readAsDataUrl(f);
    throw Error("图片处理失败，请更换图片重试");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
