import {
  Children,
  ReactNode,
  forwardRef,
  useImperativeHandle,
  useRef,
} from "react";
import { View } from "react-native";
import PagerView from "react-native-pager-view";

export type TabPagerHandle = {
  setPage: (index: number) => void;
  setPageWithoutAnimation: (index: number) => void;
};

export type TabPagerProps = {
  initialPage?: number;
  page: number;
  scrollEnabled?: boolean;
  onPageSelected: (index: number) => void;
  children: ReactNode;
};

/**
 * Native horizontal tab pager backed by ViewPager2 (Android) / UIPageViewController (iOS).
 */
const TabPager = forwardRef<TabPagerHandle, TabPagerProps>(function TabPager(
  { initialPage = 0, scrollEnabled = true, onPageSelected, children },
  ref,
) {
  const pagerRef = useRef<PagerView>(null);

  useImperativeHandle(
    ref,
    () => ({
      setPage: (index: number) => {
        pagerRef.current?.setPage(index);
      },
      setPageWithoutAnimation: (index: number) => {
        pagerRef.current?.setPageWithoutAnimation(index);
      },
    }),
    [],
  );

  const pages = Children.toArray(children);

  return (
    <PagerView
      ref={pagerRef}
      style={{ flex: 1 }}
      initialPage={initialPage}
      offscreenPageLimit={Math.max(1, pages.length - 1)}
      scrollEnabled={scrollEnabled}
      overdrag={false}
      overScrollMode="never"
      keyboardDismissMode="on-drag"
      onPageSelected={(e) => onPageSelected(e.nativeEvent.position)}
    >
      {pages.map((child, i) => (
        // collapsable={false} prevents Android from flattening page containers inside ViewPager2.
        <View key={i} style={{ flex: 1 }} collapsable={false}>
          {child}
        </View>
      ))}
    </PagerView>
  );
});

export default TabPager;
