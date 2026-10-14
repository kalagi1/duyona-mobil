import { Ionicons } from "@expo/vector-icons";
import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { profileQueryOptions } from "../src/services/queryOptions";
import { API_CONFIG } from "../src/config/api";

function resolveProfilePhotoUrl(profile: any): string | null {
  const raw = profile?.profile_image || profile?.avatar_url;
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  return `${API_CONFIG.FRONT_URL}${String(raw).replace(/^\/?/, "")}`;
}
import {
  Image,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import ProfileScreen from "../components/ProfileScreen";
import CallRooms from "../components/Rooms";
import HomeTasksScreen from "../home/index";
import FloatingPillNav from "../components/FloatingPillNav";

const Tab = createBottomTabNavigator();
const ACTIVE_TAB = "#000000";
const INACTIVE_TAB = "#8B909A";
// Gölge Sohbet ve Terapi Merkezi sekmeleri üründen kaldırıldı; bileşenleri
// artık import edilmiyor (bundle'da yok).
const TAB_ORDER = ["Grid", "Compass", "Profile"] as const;
const SWIPE_DISTANCE = 70;

function SwipeableTabScreen({
  routeName,
  children,
}: {
  routeName: (typeof TAB_ORDER)[number];
  children: React.ReactNode;
}) {
  const navigation = useNavigation<any>();

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-24, 24])
        .failOffsetY([-18, 18])
        .onEnd(({ translationX, velocityX }) => {
          const currentIndex = TAB_ORDER.indexOf(routeName);
          if (currentIndex < 0) {
            return;
          }

          const shouldGoPrevious =
            translationX > SWIPE_DISTANCE || velocityX > 700;
          const shouldGoNext =
            translationX < -SWIPE_DISTANCE || velocityX < -700;

          if (shouldGoPrevious && currentIndex > 0) {
            navigation.navigate(TAB_ORDER[currentIndex - 1]);
            return;
          }

          if (shouldGoNext && currentIndex < TAB_ORDER.length - 1) {
            navigation.navigate(TAB_ORDER[currentIndex + 1]);
          }
        }),
    [navigation, routeName],
  );

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.swipeScreen}>{children}</View>
    </GestureDetector>
  );
}

function NavVisual({
  routeName,
  focused,
  tintOverride,
  iconSize = 28,
  photoUri,
}: {
  routeName: string;
  focused: boolean;
  tintOverride?: string;
  iconSize?: number;
  photoUri?: string | null;
}) {
  const tintColor = tintOverride || (focused ? ACTIVE_TAB : INACTIVE_TAB);

  if (routeName === "Profile" && photoUri) {
    const avatarSize = iconSize + 6;
    return (
      <View
        style={{
          width: avatarSize,
          height: avatarSize,
          borderRadius: 999,
          overflow: "hidden",
        }}
      >
        <Image source={{ uri: photoUri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
      </View>
    );
  }
  const iconName = routeName === "Grid" ? "home" : "person";

  if (routeName === "Compass") {
    return (
      <Image
        source={require("../../assets/images/icon-grup.png")}
        style={{ width: iconSize, height: iconSize, tintColor }}
        resizeMode="contain"
      />
    );
  }

  return <Ionicons name={iconName} size={iconSize} color={tintColor} />;
}

function AnimatedNavItem({
  onPress,
  children,
}: {
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable style={styles.navItem} onPress={onPress}>
      {children}
    </Pressable>
  );
}

const TAB_LABELS: Record<string, string> = {
  Grid: "Ana Sayfa",
  Compass: "Grup Sohbet",
  Profile: "Profil",
};

function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const currentRoute = state.routes[state.index];
  const currentOptions = descriptors[currentRoute.key]?.options;
  const tabBarStyle = currentOptions?.tabBarStyle;
  const { data: profile } = useQuery(profileQueryOptions());
  const photoUri = resolveProfilePhotoUrl(profile);

  if (
    tabBarStyle &&
    !Array.isArray(tabBarStyle) &&
    tabBarStyle.display === "none"
  ) {
    return null;
  }

  const tabs = state.routes.map((route) => ({
    key: route.key,
    label: TAB_LABELS[route.name] || route.name,
    renderIcon: ({ color, size }: { active: boolean; color: string; size: number }) => (
      <NavVisual routeName={route.name} focused={false} tintOverride={color} iconSize={size} photoUri={photoUri} />
    ),
  }));

  const activeKey = state.routes[state.index]?.key;

  return (
    <FloatingPillNav
      tabs={tabs}
      activeKey={activeKey}
      onTabPress={(key) => {
        const route = state.routes.find((r) => r.key === key);
        if (!route) return;
        const index = state.routes.indexOf(route);
        const isFocused = state.index === index;
        const event = navigation.emit({
          type: "tabPress",
          target: route.key,
          canPreventDefault: true,
        });

        if (!isFocused && !event.defaultPrevented) {
          navigation.navigate(route.name, route.params);
        }
      }}
    />
  );
}

export default function Tabs() {
  const [activeRouteName, setActiveRouteName] = useState("Grid");
  const rootBg = "#FFFFFF";

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: rootBg }}
      edges={["top", "left", "right"]}
    >
      <StatusBar
        barStyle="dark-content"
        backgroundColor={rootBg}
        translucent={false}
        animated
      />

      <Tab.Navigator
        tabBar={(props) => <CustomTabBar {...props} />}
        screenListeners={{
          state: (event) => {
            const nextRoute =
              event?.data?.state?.routes?.[event?.data?.state?.index]?.name;
            if (nextRoute) {
              setActiveRouteName(nextRoute);
            }
          },
        }}
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
        }}
      >
        <Tab.Screen name="Grid">
          {() => (
            <SwipeableTabScreen routeName="Grid">
              <HomeTasksScreen />
            </SwipeableTabScreen>
          )}
        </Tab.Screen>
        <Tab.Screen name="Compass">
          {() => (
            <SwipeableTabScreen routeName="Compass">
              <CallRooms />
            </SwipeableTabScreen>
          )}
        </Tab.Screen>
        <Tab.Screen name="Profile">
          {() => (
            <SwipeableTabScreen routeName="Profile">
              <ProfileScreen forceOwnProfile />
            </SwipeableTabScreen>
          )}
        </Tab.Screen>
      </Tab.Navigator>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  tabBarShell: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "visible",
  },
  bottomNav: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    marginHorizontal: 0,
    borderRadius: 0,
    paddingTop: 5,
    paddingBottom: 4,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: "#ECEEF2",
    overflow: "visible",
  },
  swipeScreen: {
    flex: 1,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 3,
    minHeight: 40,
  },
  navDot: {
    display: "none",
  },
  iconCenterBox: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  customTabIcon: {
    width: 28,
    height: 28,
  },
});
