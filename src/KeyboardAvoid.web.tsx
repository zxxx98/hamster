import { ReactNode, RefObject } from "react";
import {
  ScrollView,
  ScrollViewProps,
  StyleProp,
  TextInput,
  View,
  ViewProps,
  ViewStyle,
} from "react-native";

export function useKeyboardInputFocus(
  _inputRef: RefObject<TextInput | null>,
): (() => void) | undefined {
  return undefined;
}

export function KeyboardLift({
  children,
  backdrop,
  style,
  contentStyle,
  pointerEvents,
}: {
  children: ReactNode;
  backdrop?: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  pointerEvents?: ViewProps["pointerEvents"];
  enabled?: boolean;
  onKeyboardChange?: (inset: number) => void;
}) {
  return (
    <View pointerEvents={pointerEvents} style={style}>
      {backdrop}
      <View pointerEvents="box-none" style={[{ flex: 1 }, contentStyle]}>
        {children}
      </View>
    </View>
  );
}

export function KeyboardAwareScrollView({
  keyboardInset: _keyboardInset,
  extraScrollSpace: _extraScrollSpace,
  children,
  ...rest
}: ScrollViewProps & {
  keyboardInset?: number;
  extraScrollSpace?: number;
}) {
  return <ScrollView {...rest}>{children}</ScrollView>;
}
