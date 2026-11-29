import {
  Children,
  ReactNode,
  forwardRef,
  useImperativeHandle,
} from "react";
import { View } from "react-native";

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
 * Web preview pager rendering only the active tab page without native ViewPager2 dependencies.
 */
const TabPager = forwardRef<TabPagerHandle, TabPagerProps>(function TabPager(
  { page, children },
  ref,
) {
  useImperativeHandle(
    ref,
    () => ({
      setPage: () => {},
      setPageWithoutAnimation: () => {},
    }),
    [],
  );

  const pages = Children.toArray(children);

  return <View style={{ flex: 1 }}>{pages[page] ?? null}</View>;
});

export default TabPager;
