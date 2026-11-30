import { isRunningInExpoGo, registerRootComponent } from "expo";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "react-native";
import React from "react";
import App from "./src/App";
import { C } from "./src/ui";

void SplashScreen.preventAutoHideAsync().catch(console.warn);
if (!isRunningInExpoGo()) {
  SplashScreen.setOptions({ fade: true, duration: 120 });
}

let splashVisible = true;
function hideSplash() {
  if (!splashVisible) return;
  splashVisible = false;
  SplashScreen.hide();
}

function Root() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.paper }}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <App onStartupLayout={hideSplash} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
registerRootComponent(Root);
