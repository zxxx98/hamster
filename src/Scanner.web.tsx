import { useState } from "react";
import { View } from "react-native";
import { ScannerOverlay, ScannerProps, calcScanBox } from "./scanRegion";

export default function Scanner({
  onClose,
  busy,
  error,
  barcode,
  onBarcodeChange,
  onSubmitManual,
  providerLabel,
  onOpenProvider,
  desktop,
}: ScannerProps) {
  const [viewSize, setViewSize] = useState({ width: 375, height: 667 });
  const [torch, setTorch] = useState(false);

  const scanBox = calcScanBox(viewSize.width, viewSize.height);

  return (
    <View
      style={{ flex: 1, backgroundColor: "#141815" }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) {
          setViewSize((prev) =>
            prev.width === width && prev.height === height
              ? prev
              : { width, height },
          );
        }
      }}
    >
      <ScannerOverlay
        scanBox={scanBox}
        active={!busy}
        busy={busy}
        statusText="真机端将使用 VisionCamera 全屏扫码（当前为 UI 预览）"
        error={error}
        canTorch={true}
        torch={torch}
        onToggleTorch={() => setTorch((t) => !t)}
        cameraUnavailable={false}
        barcode={barcode}
        onBarcodeChange={onBarcodeChange}
        onSubmitManual={onSubmitManual}
        providerLabel={providerLabel}
        onOpenProvider={onOpenProvider}
        onClose={onClose}
        desktop={desktop}
      />
    </View>
  );
}
