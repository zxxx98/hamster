import { useState } from "react";
import { View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Primary, T } from "./ui";
export default function Scanner({ onCode }: { onCode: (s: string) => void }) {
  const [p, ask] = useCameraPermissions(),
    [denied, setDenied] = useState(false);
  return (
    <View style={{ gap: 12 }}>
      {p?.granted ? (
        <CameraView
          style={{ height: 230, borderRadius: 12 }}
          barcodeScannerSettings={{
            barcodeTypes: [
              "ean13",
              "ean8",
              "upc_a",
              "upc_e",
              "code128",
              "code39",
              "itf14",
            ],
          }}
          onBarcodeScanned={(r) => onCode(r.data)}
        />
      ) : (
        <Primary
          label="允许相机并开始扫描"
          onPress={async () => setDenied(!(await ask()).granted)}
        />
      )}
      <T size={13}>
        {denied
          ? "请在系统设置中允许使用相机，或输入条码数字。"
          : "将商品条形码放入取景框"}
      </T>
    </View>
  );
}
