import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  View,
  ViewStyle,
} from "react-native";
import { Flashlight, FlashlightOff, Keyboard, X } from "lucide-react-native";
import { Btn, C, Field, Primary, T, between, box, row } from "./ui";

export type ScannerProps = {
  onCode: (code: string) => void;
  onClose: () => void;
  busy: boolean;
  error: string;
  barcode: string;
  onBarcodeChange: (val: string) => void;
  onSubmitManual: () => void;
  providerLabel: string;
  onOpenProvider: () => void;
  desktop?: boolean;
};

export type ScanRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type VisionCodeFrame =
  | {
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | null
  | undefined;

export type VisionScannerFrame =
  | {
      width: number;
      height: number;
    }
  | null
  | undefined;

export function calcScanBox(viewW: number, viewH: number): ScanRect {
  const safeW = Math.max(240, viewW || 375);
  const safeH = Math.max(420, viewH || 667);
  const size = Math.round(
    Math.max(196, Math.min(280, safeW * 0.68, safeH * 0.36)),
  );
  const x = Math.round((safeW - size) / 2);
  const y = Math.round(Math.max(88, (safeH - size) * 0.43));
  return { x, y, width: size, height: size };
}

export function isVisionCodeInScanBox(
  codeFrame: VisionCodeFrame,
  scannerFrame: VisionScannerFrame,
  scanBox: ScanRect,
  viewW: number,
  viewH: number,
  os: string,
): boolean {
  if (
    !codeFrame ||
    !scannerFrame ||
    scannerFrame.width <= 0 ||
    scannerFrame.height <= 0 ||
    viewW <= 0 ||
    viewH <= 0
  ) {
    return true;
  }
  if (
    codeFrame.x === 0 &&
    codeFrame.y === 0 &&
    codeFrame.width === 0 &&
    codeFrame.height === 0
  ) {
    return true;
  }

  const fw = scannerFrame.width;
  const fh = scannerFrame.height;
  const portraitView = viewH > viewW;
  const dispW = portraitView ? Math.min(fw, fh) : Math.max(fw, fh);
  const dispH = portraitView ? Math.max(fw, fh) : Math.min(fw, fh);

  const cx = codeFrame.x + codeFrame.width / 2;
  const cy = codeFrame.y + codeFrame.height / 2;

  let normX: number;
  let normY: number;
  if (os === "android") {
    // ML Kit boundingBox on Android is rotated to display orientation while InputImage dims remain sensor-oriented.
    const useRaw = cx > dispW * 1.05 || cy > dispH * 1.05;
    normX = cx / (useRaw ? fw : dispW);
    normY = cy / (useRaw ? fh : dispH);
  } else {
    // VisionCamera iOS scales normalized preview-oriented bounds by raw videoDimensions (fw, fh).
    normX = cx / fw;
    normY = cy / fh;
  }

  const scale = Math.max(viewW / dispW, viewH / dispH);
  const renderW = dispW * scale;
  const renderH = dispH * scale;
  const vx = (viewW - renderW) / 2 + normX * renderW;
  const vy = (viewH - renderH) / 2 + normY * renderH;

  const pad = 14;
  return (
    vx >= scanBox.x - pad &&
    vx <= scanBox.x + scanBox.width + pad &&
    vy >= scanBox.y - pad &&
    vy <= scanBox.y + scanBox.height + pad
  );
}

const cornerStyles: ViewStyle[] = [
  {
    top: 0,
    left: 0,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 8,
  },
  {
    top: 0,
    right: 0,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 8,
  },
  {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 8,
  },
  {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 8,
  },
];

const maskColor = "rgba(12, 15, 12, 0.62)";

type OverlayProps = {
  scanBox: ScanRect;
  active: boolean;
  busy: boolean;
  statusText: string;
  error: string;
  canTorch?: boolean;
  torch?: boolean;
  onToggleTorch?: () => void;
  cameraUnavailable?: boolean;
  retryLabel?: string;
  onRetryCamera?: () => void;
  barcode: string;
  onBarcodeChange: (val: string) => void;
  onSubmitManual: () => void;
  providerLabel: string;
  onOpenProvider: () => void;
  onClose: () => void;
  desktop?: boolean;
};

export function ScannerOverlay({
  scanBox,
  active,
  busy,
  statusText,
  error,
  canTorch = false,
  torch = false,
  onToggleTorch,
  cameraUnavailable = false,
  retryLabel,
  onRetryCamera,
  barcode,
  onBarcodeChange,
  onSubmitManual,
  providerLabel,
  onOpenProvider,
  onClose,
  desktop = false,
}: OverlayProps) {
  const [showManual, setShowManual] = useState(cameraUnavailable);
  const lineAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (cameraUnavailable) setShowManual(true);
  }, [cameraUnavailable]);

  useEffect(() => {
    if (!active || busy) {
      lineAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(lineAnim, {
          toValue: 1,
          duration: 1850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(lineAnim, {
          toValue: 0,
          duration: 1850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, busy]);

  const topInset = desktop
    ? 16
    : Platform.OS === "web"
      ? ("calc(14px + env(safe-area-inset-top, 0px))" as unknown as number)
      : 14;
  const bottomInset = desktop
    ? 16
    : Platform.OS === "web"
      ? ("calc(16px + env(safe-area-inset-bottom, 0px))" as unknown as number)
      : 16;

  return (
    <View
      pointerEvents="box-none"
      style={{ position: "absolute", inset: 0, zIndex: 2 }}
    >
      {/* 4-quadrant translucent dark mask */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: scanBox.y,
          backgroundColor: maskColor,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: scanBox.y + scanBox.height,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: maskColor,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: scanBox.y,
          left: 0,
          width: scanBox.x,
          height: scanBox.height,
          backgroundColor: maskColor,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: scanBox.y,
          left: scanBox.x + scanBox.width,
          right: 0,
          height: scanBox.height,
          backgroundColor: maskColor,
        }}
      />

      {/* Center transparent viewfinder frame */}
      <View
        pointerEvents="none"
        accessibilityLabel="扫码识别框"
        style={{
          position: "absolute",
          left: scanBox.x,
          top: scanBox.y,
          width: scanBox.width,
          height: scanBox.height,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            position: "absolute",
            inset: 0,
            borderWidth: 1,
            borderColor: "rgba(255, 254, 250, 0.26)",
            borderRadius: 8,
          }}
        />
        {cornerStyles.map((cs, idx) => (
          <View
            key={idx}
            style={[
              {
                position: "absolute",
                width: 24,
                height: 24,
                borderColor: C.yellow,
              },
              cs,
            ]}
          />
        ))}
        {active && !busy && (
          <Animated.View
            style={{
              position: "absolute",
              left: 14,
              right: 14,
              top: 0,
              height: 2.5,
              borderRadius: 2,
              backgroundColor: C.yellow,
              opacity: 0.92,
              transform: [
                {
                  translateY: lineAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, Math.max(24, scanBox.height - 14)],
                  }),
                },
              ],
            }}
          />
        )}
      </View>

      {/* Top floating bar */}
      <View
        style={[
          between,
          {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 5,
            paddingTop: topInset,
            paddingHorizontal: 18,
            paddingBottom: 10,
          },
        ]}
      >
        <Btn
          label="关闭扫码"
          onPress={onClose}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: "rgba(25, 29, 25, 0.72)",
            borderWidth: 1,
            borderColor: "rgba(255, 254, 250, 0.25)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <X size={18} color="#fffefa" />
        </Btn>
        <T size={17} w="800" color="#fffefa">
          扫一扫
        </T>
        {canTorch && onToggleTorch ? (
          <Btn
            label="手电筒"
            onPress={onToggleTorch}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: torch ? C.yellow : "rgba(25, 29, 25, 0.72)",
              borderWidth: 1,
              borderColor: torch ? C.line : "rgba(255, 254, 250, 0.25)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {torch ? (
              <Flashlight size={18} color={C.ink} />
            ) : (
              <FlashlightOff size={18} color="#fffefa" />
            )}
          </Btn>
        ) : (
          <View style={{ width: 38, height: 38 }} />
        )}
      </View>

      {/* Status pill directly below center box */}
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          top: scanBox.y + scanBox.height + 16,
          left: 20,
          right: 20,
          alignItems: "center",
          gap: 10,
          zIndex: 4,
        }}
      >
        <View
          style={[
            row,
            {
              gap: 8,
              backgroundColor: "rgba(20, 24, 20, 0.76)",
              borderWidth: 1,
              borderColor: "rgba(255, 254, 250, 0.16)",
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 18,
              maxWidth: "100%",
            },
          ]}
        >
          {busy && <ActivityIndicator size="small" color={C.yellow} />}
          <T size={13} color="#fffefa" style={{ textAlign: "center" }}>
            {busy ? "正在查询商品库…" : statusText}
          </T>
        </View>
        {!!error && (
          <View
            style={{
              backgroundColor: "#f8d8cb",
              borderWidth: 1,
              borderColor: "#c86d57",
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 12,
            }}
          >
            <T size={12} color={C.red} w="600">
              {error}
            </T>
          </View>
        )}
        {onRetryCamera && retryLabel && (
          <Btn
            onPress={onRetryCamera}
            style={{
              ...box,
              backgroundColor: C.yellow,
              paddingHorizontal: 16,
              paddingVertical: 9,
              borderRadius: 16,
            }}
          >
            <T size={13} w="800" color={C.ink}>
              {retryLabel}
            </T>
          </Btn>
        )}
      </View>

      {/* Bottom floating dock */}
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: 16,
          paddingBottom: bottomInset,
          gap: 10,
          zIndex: 5,
        }}
      >
        {showManual && (
          <View
            style={{
              ...box,
              backgroundColor: C.paper,
              borderRadius: 18,
              padding: 15,
              gap: 12,
            }}
          >
            <Field
              label="输入条码数字"
              value={barcode}
              onChange={onBarcodeChange}
              placeholder="例如 6901234567892"
            />
            <Primary
              label={busy ? "正在查询商品库…" : "使用此条码"}
              disabled={busy}
              onPress={onSubmitManual}
            />
          </View>
        )}
        <View style={[between, { gap: 10 }]}>
          <Btn
            onPress={() => setShowManual((v) => !v)}
            style={[
              row,
              {
                gap: 6,
                backgroundColor: showManual
                  ? C.yellow
                  : "rgba(25, 29, 25, 0.78)",
                borderWidth: 1,
                borderColor: showManual
                  ? C.line
                  : "rgba(255, 254, 250, 0.22)",
                borderRadius: 16,
                paddingHorizontal: 13,
                paddingVertical: 9,
              },
            ]}
          >
            <Keyboard size={15} color={showManual ? C.ink : "#fffefa"} />
            <T size={12} w="700" color={showManual ? C.ink : "#fffefa"}>
              {showManual ? "收起手动输入" : "手动输入条码"}
            </T>
          </Btn>
          <Btn
            onPress={onOpenProvider}
            style={{
              backgroundColor: "rgba(25, 29, 25, 0.78)",
              borderWidth: 1,
              borderColor: "rgba(255, 254, 250, 0.22)",
              borderRadius: 16,
              paddingHorizontal: 13,
              paddingVertical: 9,
              flexShrink: 1,
            }}
          >
            <T size={12} w="600" color="#fffefa" lines={1}>
              条码库：{providerLabel} · 切换
            </T>
          </Btn>
        </View>
      </View>
    </View>
  );
}
