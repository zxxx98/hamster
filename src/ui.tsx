import React, { useRef } from "react";
import {
  ActivityIndicator,
  Text,
  View,
  Pressable,
  TextInput,
  StyleSheet,
  TextStyle,
  ViewStyle,
} from "react-native";
import { ChevronRight, X } from "lucide-react-native";
import { useKeyboardInputFocus } from "./KeyboardAvoid";
export const C = {
  ink: "#292d28",
  paper: "#faf9f4",
  line: "#33372f",
  muted: "#71746a",
  yellow: "#ffdc69",
  green: "#d6e9d5",
  blue: "#cbdff0",
  peach: "#ffddad",
  red: "#b24d3f",
  gray: "#e5e5da",
  white: "#fffefa",
  tagBg: "#f2f1e8",
  tagBorder: "#d4d6ca",
  tagText: "#5a5e54",
};
export const row: ViewStyle = { flexDirection: "row", alignItems: "center" };
export const between: ViewStyle = { ...row, justifyContent: "space-between" };
export const box: ViewStyle = {
  borderWidth: 1.4,
  borderColor: C.line,
  borderRadius: 13,
};
export const font: string | undefined = undefined;
export function T({
  children,
  size = 14,
  w = "400",
  color = C.ink,
  style,
  lines,
}: {
  children?: React.ReactNode;
  size?: number;
  w?: TextStyle["fontWeight"];
  color?: string;
  style?: TextStyle | TextStyle[];
  lines?: number;
}) {
  return (
    <Text
      numberOfLines={lines}
      style={[
        {
          fontFamily: font,
          fontSize: size,
          fontWeight: w,
          color,
          includeFontPadding: false,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Btn({
  children,
  onPress,
  style,
  label,
  disabled = false,
  busy = false,
  expanded,
}: {
  children: React.ReactNode;
  onPress: () => void;
  style?: ViewStyle | ViewStyle[];
  label?: string;
  disabled?: boolean;
  busy?: boolean;
  expanded?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      aria-busy={busy || undefined}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        style,
        pressed && { opacity: 0.85, transform: [{ scale: 0.975 }] },
        disabled && !busy && { opacity: 0.48 },
      ]}
    >
      {children}
    </Pressable>
  );
}
export function Circle({
  children,
  onPress,
  label,
  size = 36,
  disabled = false,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label: string;
  size?: number;
  disabled?: boolean;
}) {
  return (
    <Btn
      onPress={onPress}
      label={label}
      disabled={disabled}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        justifyContent: "center",
        alignItems: "center",
        borderColor: "#c9cbbf",
        borderWidth: 1,
        backgroundColor: C.white,
      }}
    >
      {children}
    </Btn>
  );
}
export function H({
  title,
  link,
  onPress,
}: {
  title: string;
  link?: string;
  onPress?: () => void;
}) {
  return (
    <View style={[between, { marginBottom: 12 }]}>
      <T w="800" size={20} style={{ letterSpacing: -0.6 }}>
        {title}
      </T>
      {link && (
        <Btn onPress={onPress!} style={[row, { gap: 5, paddingVertical: 4 }]}>
          <T size={12} color={C.muted} w="600">
            {link}
          </T>
          <ChevronRight size={14} color={C.muted} />
        </Btn>
      )}
    </View>
  );
}
export function Primary({
  label,
  onPress,
  disabled = false,
  loading = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <Btn
      disabled={disabled || loading}
      busy={loading}
      onPress={onPress}
      style={{
        ...box,
        ...row,
        backgroundColor: C.yellow,
        justifyContent: "center",
        gap: 8,
        padding: 13,
      }}
    >
      {loading && <ActivityIndicator size="small" color={C.ink} />}
      <T w="800" size={15}>
        {label}
      </T>
    </Btn>
  );
}
export function Field({
  label,
  value,
  onChange,
  placeholder = "",
  password = false,
  numeric = false,
  flex = false,
  multiline = false,
  onSubmit,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
  password?: boolean;
  numeric?: boolean;
  flex?: boolean;
  multiline?: boolean;
  onSubmit?: () => void;
}) {
  const inputRef = useRef<TextInput>(null);
  const onFocus = useKeyboardInputFocus(inputRef);
  return (
    <View style={[{ gap: 8 }, flex ? { flex: 1, minWidth: 0 } : { width: "100%" }]}>
      <T size={13} w="700">
        {label}
      </T>
      <TextInput
        ref={inputRef}
        onFocus={onFocus}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor="#93958b"
        secureTextEntry={password}
        keyboardType={numeric ? "number-pad" : "default"}
        autoCapitalize="none"
        multiline={multiline}
        textAlignVertical={multiline ? "top" : undefined}
        returnKeyType={onSubmit ? "done" : undefined}
        onSubmitEditing={onSubmit}
        value={value}
        onChangeText={onChange}
        style={{
          ...box,
          borderColor: "#c1c4b6",
          backgroundColor: C.white,
          fontFamily: font,
          color: C.ink,
          paddingHorizontal: 12,
          paddingVertical: 12,
          fontSize: 15,
          minHeight: multiline ? 84 : 44,
          minWidth: 0,
          width: "100%",
        }}
      />
    </View>
  );
}
export function Chip({
  title,
  active,
  onPress,
}: {
  title: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Btn
      onPress={onPress}
      style={{
        ...box,
        borderRadius: 18,
        borderColor: active ? C.ink : "#d1d3c7",
        backgroundColor: active ? C.ink : C.white,
        paddingHorizontal: 14,
        paddingVertical: 7,
      }}
    >
      <T size={13} w="600" color={active ? "#fff" : C.muted}>
        {title}
      </T>
    </Btn>
  );
}
export function TagPill({
  title,
  active = false,
  prefix,
  onPress,
  onRemove,
  label,
}: {
  title: string;
  active?: boolean;
  prefix?: string;
  onPress?: () => void;
  onRemove?: () => void;
  label?: string;
}) {
  const pillStyle: ViewStyle = {
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: active ? C.ink : C.tagBorder,
    backgroundColor: active ? C.ink : C.tagBg,
    paddingHorizontal: 11,
    paddingVertical: 6,
    ...row,
    gap: 5,
  };
  const textEl = (
    <T size={12} w="600" color={active ? "#fff" : C.tagText}>
      {prefix ? prefix + title : title}
    </T>
  );
  if (onRemove) {
    return (
      <View style={pillStyle}>
        {onPress ? (
          <Btn label={label || title} onPress={onPress}>
            {textEl}
          </Btn>
        ) : (
          textEl
        )}
        <Btn
          label={"移除标签 " + title}
          onPress={onRemove}
          style={{ padding: 1 }}
        >
          <X size={12} color={active ? "#fff" : C.muted} />
        </Btn>
      </View>
    );
  }
  if (onPress) {
    return (
      <Btn label={label || title} onPress={onPress} style={pillStyle}>
        {textEl}
      </Btn>
    );
  }
  return <View style={pillStyle}>{textEl}</View>;
}
export function Empty({ children }: { children: string }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 34 }}>
      <T size={14} color={C.muted}>
        {children}
      </T>
    </View>
  );
}
export const ss = StyleSheet.create({
  card: { ...box, backgroundColor: C.white },
  group: { gap: 15 },
  hint: { fontSize: 13, color: C.muted, lineHeight: 21 },
});
