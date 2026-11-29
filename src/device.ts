import Storage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import * as Notifications from "expo-notifications";
import * as Picker from "expo-image-picker";
import { Platform } from "react-native";
import { Item, daysLeft, needsStock } from "./model";
export const readData = (key: string) =>
  key === "settings"
    ? SecureStore.getItemAsync("wubu.settings")
    : Storage.getItem("wubu." + key);
export const writeData = (key: string, val: string) =>
  key === "settings"
    ? SecureStore.setItemAsync("wubu.settings", val)
    : Storage.setItem("wubu." + key, val);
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
  const seen: string[] = JSON.parse(
      (await Storage.getItem("wubu.delivered")) || "[]",
    ),
    desired = new Set<string>();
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
  await Storage.setItem(
    "wubu.delivered",
    JSON.stringify(seen.filter((id) => desired.has(id))),
  );
}
async function capturePhoto(camera: boolean, quality: number) {
  const p = camera
    ? await Picker.requestCameraPermissionsAsync()
    : await Picker.requestMediaLibraryPermissionsAsync();
  if (!p.granted) throw Error("请允许访问" + (camera ? "相机" : "照片"));
  const opts = {
    mediaTypes: ["images"] as Picker.MediaType[],
    base64: true,
    quality,
  };
  const r = camera
    ? await Picker.launchCameraAsync(opts)
    : await Picker.launchImageLibraryAsync(opts);
  if (r.canceled) return null;
  const a = r.assets[0];
  if (!a.base64) throw Error("照片读取失败");
  return { base64: a.base64, mime: "image/jpeg" };
}
export function pickPhoto(camera: boolean) {
  return capturePhoto(camera, 0.65);
}
export async function pickItemImage(camera: boolean) {
  const p = await capturePhoto(camera, 0.4);
  return p ? "data:" + p.mime + ";base64," + p.base64 : null;
}
