import { isRunningInExpoGo, registerRootComponent } from "expo";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Platform, StatusBar } from "react-native";
import React from "react";
import App from "./src/App";
import { C } from "./src/ui";

void SplashScreen.preventAutoHideAsync().catch(console.warn);
if (!isRunningInExpoGo()) {
  const fade = Platform.OS !== "android";
  // On Android this Expo SDK uses the duration even when fade is false.
  SplashScreen.setOptions({ fade, duration: fade ? 120 : 0 });
}

let splashHideScheduled = false;
function hideSplashAfterLayout() {
  if (splashHideScheduled) return;
  splashHideScheduled = true;
  // The native pager may still be attaching the home page when React reports its layout.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => SplashScreen.hide());
  });
}

function Root() {
  return (
    <SafeAreaProvider style={{ backgroundColor: C.paper }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <App onStartupLayout={hideSplashAfterLayout} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
registerRootComponent(Root);
