import { Item } from "./model";
const secretKeys = ["aiKey", "secret", "password"];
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
export async function pickPhoto(
  camera: boolean,
): Promise<{ base64: string; mime: string } | null> {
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
      const r = new FileReader();
      r.onload = () =>
        resolve({ base64: String(r.result).split(",")[1], mime: f.type });
      r.onerror = () => reject(Error("读取图片失败"));
      r.readAsDataURL(f);
    };
    input.click();
  });
}
