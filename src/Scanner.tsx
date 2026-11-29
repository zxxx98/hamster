import { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import {
  Camera,
  CodeType,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
  useCodeScanner,
} from "react-native-vision-camera";
import {
  ScannerOverlay,
  ScannerProps,
  calcScanBox,
  isVisionCodeInScanBox,
} from "./scanRegion";

const scanCodeTypes: CodeType[] = [
  "qr",
  "ean-13",
  "ean-8",
  "upc-a",
  "upc-e",
  "code-128",
  "itf",
];

export default function Scanner({
  onCode,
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
  const { hasPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice("back");
  const format = useCameraFormat(device, [
    { videoResolution: { width: 1280, height: 720 } },
    { fps: 30 },
  ]);

  const [torch, setTorch] = useState(false);
  const [denied, setDenied] = useState(false);
  const [viewSize, setViewSize] = useState({ width: 375, height: 667 });

  const scanBox = calcScanBox(viewSize.width, viewSize.height);
  const autoAsked = useRef(false);
  const busyRef = useRef(busy);
  const onCodeRef = useRef(onCode);
  const boxRef = useRef(scanBox);
  const sizeRef = useRef(viewSize);
  const lastScanRef = useRef({ data: "", at: 0 });
  busyRef.current = busy;
  onCodeRef.current = onCode;
  boxRef.current = scanBox;
  sizeRef.current = viewSize;

  async function askCamera() {
    const granted = await requestPermission();
    setDenied(!granted);
  }

  useEffect(() => {
    if (!hasPermission && !autoAsked.current) {
      autoAsked.current = true;
      void askCamera();
    } else if (hasPermission && denied) {
      setDenied(false);
    }
  }, [hasPermission]);

  const codeScanner = useCodeScanner({
    codeTypes: scanCodeTypes,
    onCodeScanned: (codes, frame) => {
      if (busyRef.current || !codes.length) return;
      const now = Date.now();
      for (const code of codes) {
        if (!code.value) continue;
        if (
          !isVisionCodeInScanBox(
            code.frame,
            frame,
            boxRef.current,
            sizeRef.current.width,
            sizeRef.current.height,
            Platform.OS,
          )
        ) {
          continue;
        }
        if (
          lastScanRef.current.data === code.value &&
          now - lastScanRef.current.at < 1200
        ) {
          return;
        }
        lastScanRef.current = { data: code.value, at: now };
        onCodeRef.current(code.value);
        return;
      }
    },
  });

  const canScan = Boolean(hasPermission && device);
  const canTorch = Boolean(hasPermission && device?.hasTorch);
  const statusText = !hasPermission
    ? denied
      ? "未获得相机权限，请在系统设置中开启或手动输入条码"
      : "请授权相机权限以使用全屏扫码"
    : !device
      ? "未检测到可用的后置摄像头，请手动输入条码"
      : "将二维码或条形码对准框内自动识别";

  return (
    <View
      style={{ flex: 1, backgroundColor: "#0e100e" }}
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
      {canScan && device && (
        <Camera
          style={StyleSheet.absoluteFill}
          device={device}
          format={format}
          isActive={canScan && !busy}
          resizeMode="cover"
          torch={device.hasTorch && torch ? "on" : "off"}
          codeScanner={codeScanner}
        />
      )}
      <ScannerOverlay
        scanBox={scanBox}
        active={canScan && !busy}
        busy={busy}
        statusText={statusText}
        error={error}
        canTorch={canTorch}
        torch={torch}
        onToggleTorch={() => setTorch((t) => !t)}
        cameraUnavailable={!canScan}
        retryLabel={!hasPermission ? "允许相机并开始扫描" : undefined}
        onRetryCamera={!hasPermission ? () => void askCamera() : undefined}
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
