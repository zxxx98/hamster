import {
  createContext,
  ReactNode,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Keyboard,
  KeyboardEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  TextInput,
  View,
  ViewProps,
  ViewStyle,
} from "react-native";
import { calcKeyboardOverlap } from "./keyboardMath";

type KeyboardScrollCtx = {
  notifyFocus: (ref: RefObject<TextInput | null>) => void;
};

const KeyboardScrollContext = createContext<KeyboardScrollCtx | null>(null);

/**
 * Registers focus events on a TextInput so the enclosing KeyboardAwareScrollView scrolls it into view.
 */
export function useKeyboardInputFocus(
  inputRef: RefObject<TextInput | null>,
): (() => void) | undefined {
  const ctx = useContext(KeyboardScrollContext);
  return useCallback(() => {
    ctx?.notifyFocus(inputRef);
  }, [ctx, inputRef]);
}

/**
 * Lifts its content container cleanly above the software keyboard on both Android Edge-to-Edge and adjustResize modes.
 */
export function KeyboardLift({
  children,
  backdrop,
  style,
  contentStyle,
  pointerEvents,
  enabled = true,
  onKeyboardChange,
}: {
  children: ReactNode;
  backdrop?: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  pointerEvents?: ViewProps["pointerEvents"];
  enabled?: boolean;
  onKeyboardChange?: (inset: number) => void;
}) {
  const outerRef = useRef<View>(null);
  const idleBottomRef = useRef(0);
  const kbEventRef = useRef<KeyboardEvent | null>(null);
  const insetRef = useRef(0);
  const onChangeRef = useRef(onKeyboardChange);
  onChangeRef.current = onKeyboardChange;
  const [kbInset, setKbInset] = useState(0);

  const measureAndUpdate = useCallback(() => {
    outerRef.current?.measureInWindow((_x, y, _w, h) => {
      if (h <= 0) return;
      const curBottom = y + h;
      const ev = kbEventRef.current;
      if (!ev) {
        idleBottomRef.current = curBottom;
        if (insetRef.current !== 0) {
          insetRef.current = 0;
          setKbInset(0);
          onChangeRef.current?.(0);
        }
        return;
      }
      const next = calcKeyboardOverlap({
        idleBottom: idleBottomRef.current,
        currentBottom: curBottom,
        keyboardHeight: ev.endCoordinates.height,
        keyboardScreenY: ev.endCoordinates.screenY,
      });
      if (next !== insetRef.current) {
        insetRef.current = next;
        setKbInset(next);
        onChangeRef.current?.(next);
      }
    });
  }, []);

  useEffect(() => {
    let rafId: number | null = null;
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      kbEventRef.current = e;
      measureAndUpdate();
      // Re-measure one frame later in case adjustResize finishes asynchronously after keyboardDidShow.
      rafId = requestAnimationFrame(() => {
        rafId = null;
        measureAndUpdate();
      });
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      kbEventRef.current = null;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (insetRef.current !== 0) {
        insetRef.current = 0;
        setKbInset(0);
        onChangeRef.current?.(0);
      }
    });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      showSub.remove();
      hideSub.remove();
    };
  }, [measureAndUpdate]);

  return (
    <View
      ref={outerRef}
      pointerEvents={pointerEvents}
      onLayout={measureAndUpdate}
      style={style}
    >
      {backdrop}
      <View
        pointerEvents="box-none"
        style={[
          { flex: 1, paddingBottom: enabled ? kbInset : 0 },
          contentStyle,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

/**
 * ScrollView that keeps whichever registered TextInput holds focus visible when the keyboard opens or resizes.
 */
export function KeyboardAwareScrollView({
  keyboardInset = 0,
  extraScrollSpace = 24,
  onScroll,
  style,
  keyboardShouldPersistTaps = "handled",
  scrollEventThrottle = 16,
  children,
  ...rest
}: ScrollViewProps & {
  keyboardInset?: number;
  extraScrollSpace?: number;
}) {
  const viewportRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const scrollYRef = useRef(0);
  const focusedRef = useRef<RefObject<TextInput | null> | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const extraRef = useRef(extraScrollSpace);
  extraRef.current = extraScrollSpace;

  const scrollFocusedIntoView = useCallback(() => {
    const input = focusedRef.current?.current;
    const viewport = viewportRef.current;
    const scroll = scrollRef.current;
    if (!input || !viewport || !scroll) return;
    viewport.measureInWindow((_sx, sy, _sw, sh) => {
      if (sh <= 0) return;
      input.measureInWindow((_ix, iy, _iw, ih) => {
        if (ih <= 0) return;
        const visibleBottom = sy + sh - extraRef.current;
        const visibleTop = sy + 12;
        if (iy + ih > visibleBottom) {
          scroll.scrollTo({
            y: Math.max(0, scrollYRef.current + (iy + ih - visibleBottom)),
            animated: true,
          });
        } else if (iy < visibleTop) {
          scroll.scrollTo({
            y: Math.max(0, scrollYRef.current - (visibleTop - iy)),
            animated: true,
          });
        }
      });
    });
  }, []);

  const scheduleScroll = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      scrollFocusedIntoView();
    }, 90);
  }, [scrollFocusedIntoView]);

  const notifyFocus = useCallback(
    (ref: RefObject<TextInput | null>) => {
      focusedRef.current = ref;
      scheduleScroll();
    },
    [scheduleScroll],
  );

  useEffect(() => {
    if (keyboardInset > 0 && focusedRef.current) {
      scheduleScroll();
    }
  }, [keyboardInset, scheduleScroll]);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, () => {
      if (focusedRef.current) {
        scheduleScroll();
      }
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      focusedRef.current = null;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [scheduleScroll]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollYRef.current = e.nativeEvent.contentOffset.y;
      onScroll?.(e);
    },
    [onScroll],
  );

  const ctx = useMemo(() => ({ notifyFocus }), [notifyFocus]);

  return (
    <KeyboardScrollContext.Provider value={ctx}>
      <View ref={viewportRef} style={[{ flexShrink: 1 }, style]}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          scrollEventThrottle={scrollEventThrottle}
          onScroll={handleScroll}
          style={{ flexGrow: 0 }}
          {...rest}
        >
          {children}
        </ScrollView>
      </View>
    </KeyboardScrollContext.Provider>
  );
}
