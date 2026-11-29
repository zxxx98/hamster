import { registerRootComponent } from "expo";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "react-native";
import React from "react";
import App from "./src/App";
function Root() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#faf9f5" }}>
        <StatusBar barStyle="dark-content" backgroundColor="#faf9f5" />
        <App />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
registerRootComponent(Root);
