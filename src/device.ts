import * as SecureStore from "expo-secure-store";
import * as Notifications from "expo-notifications";
import * as Picker from "expo-image-picker";
import { Platform } from "react-native";
import {
  compressPhotoForAI,
  saveCompressedItemImage,
  saveCompressedLayoutImage,
} from "./assets";
import { getMeta, setMeta, upsertAsset } from "./db";
import { Item, daysLeft, needsStock } from "./model";

export const readSettings = () => SecureStore.getItemAsync("wubu.settings");
export const writeSettings = (val: string) =>
  SecureStore.setItemAsync("wubu.settings", val);

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function askNotifications() {
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("inventory", {
      name: "家庭物品提醒",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  const p = await Notifications.requestPermissionsAsync();
  if (!p.granted) throw Error("请在系统设置中允许屋簿发送通知");
  return true;
}

export async function schedule(items: Item[], days: number, on: boolean) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync(),
    current = new Set(scheduled.map((x) => x.identifier));
  let seen: string[] = [];
  try {
    const rawSeen = JSON.parse((await getMeta("delivered_notifs")) || "[]");
    if (Array.isArray(rawSeen)) {
      seen = rawSeen.filter((x): x is string => typeof x === "string");
    }
  } catch {
    seen = [];
  }
  const desired = new Set<string>();
  if (on) {
    for (const item of items.filter((i) => !i.deleted)) {
      const when = new Date(item.expiry + "T09:00:00");
      when.setDate(when.getDate() - days);
      const events: { id: string; time: Date; title: string; body: string }[] =
        [];
      if (item.expiry && item.quantity > 0)
        events.push({
          id: "wubu.exp." + item.id + "." + item.expiry + "." + days,
          time: when,
          title:
            item.name + (daysLeft(item.expiry) < 0 ? "已过期" : "有效期提醒"),
          body: item.expiry + " 到期 · " + item.room + " / " + item.place,
        });
      if (needsStock(item))
        events.push({
          id: "wubu.low." + item.id + "." + item.updated,
          time: new Date(),
          title: item.name + " 需要补货",
          body: "还剩 " + item.quantity + " " + item.unit + " · " + item.room,
        });
      for (const event of events) {
        desired.add(event.id);
        if (current.has(event.id) || seen.includes(event.id)) continue;
        await Notifications.scheduleNotificationAsync({
          identifier: event.id,
          content: { title: event.title, body: event.body },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(Math.max(+event.time, Date.now() + 2000)),
            channelId: "inventory",
          },
        });
        seen.push(event.id);
      }
    }
  }
  for (const id of current)
    if (id.startsWith("wubu.") && !desired.has(id))
      await Notifications.cancelScheduledNotificationAsync(id);
  await setMeta(
    "delivered_notifs",
    JSON.stringify(seen.filter((id) => desired.has(id))),
  );
}

async function captureImage(camera: boolean) {
  const p = camera
    ? await Picker.requestCameraPermissionsAsync()
    : await Picker.requestMediaLibraryPermissionsAsync();
  if (!p.granted) throw Error("请允许访问" + (camera ? "相机" : "照片"));
  const opts: Picker.ImagePickerOptions = {
    mediaTypes: ["images"],
    base64: false,
    quality: 1,
  };
  const r = camera
    ? await Picker.launchCameraAsync(opts)
    : await Picker.launchImageLibraryAsync(opts);
  if (r.canceled) return null;
  const a = r.assets[0];
  if (!a?.uri) throw Error("照片读取失败");
  return a;
}

export async function pickPhoto(camera: boolean) {
  const a = await captureImage(camera);
  if (!a) return null;
  return compressPhotoForAI(a.uri, a.width, a.height);
}

export async function pickItemImage(camera: boolean): Promise<string | null> {
  const a = await captureImage(camera);
  if (!a) return null;
  const asset = await saveCompressedItemImage(a.uri, a.width, a.height);
  await upsertAsset(asset);
  return asset.assetId;
}

export async function pickLayoutPhoto(
  camera: boolean,
): Promise<{ assetId: string; width: number; height: number } | null> {
  const a = await captureImage(camera);
  if (!a) return null;
  const saved = await saveCompressedLayoutImage(a.uri, a.width, a.height);
  await upsertAsset(saved.asset);
  return {
    assetId: saved.asset.assetId,
    width: saved.width,
    height: saved.height,
  };
}
