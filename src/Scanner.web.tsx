import { useEffect, useRef, useState } from "react";
import type { IScannerControls } from "@zxing/browser";
import { View } from "react-native";
import { T, Primary, C } from "./ui";
export default function Scanner({ onCode }: { onCode: (s: string) => void }) {
  const video = useRef<HTMLVideoElement>(null),
    cb = useRef(onCode);
  cb.current = onCode;
  const [message, setMessage] = useState("将商品条形码放入取景框"),
    [active, setActive] = useState(false);
  useEffect(() => {
    if (!active || !video.current) return;
    let ended = false,
      found = false;
    let controls: IScannerControls | undefined;
    const element = video.current;
    async function startCamera() {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (ended) return;
        const reader = new BrowserMultiFormatReader();
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } } },
          element,
          (result, _error, scanner) => {
            if (!result || ended || found) return;
            found = true;
            scanner.stop();
            cb.current(result.getText());
          },
        );
        if (ended) controls.stop();
      } catch {
        if (!ended) {
          setMessage("无法打开摄像头，请检查权限或输入条码数字");
          setActive(false);
        }
      }
    }
    void startCamera();
    return () => {
      ended = true;
      controls?.stop();
    };
  }, [active]);
  return (
    <View style={{ gap: 12 }}>
      {active && (
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          style={{
            width: "100%",
            maxHeight: 240,
            background: "#222",
            borderRadius: 12,
          }}
        />
      )}
      <T color={C.muted} size={13}>
        {message}
      </T>
      {!active && (
        <Primary label="打开摄像头" onPress={() => setActive(true)} />
      )}
    </View>
  );
}
