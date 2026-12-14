import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import { router, useLocalSearchParams, usePathname } from "expo-router";
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  BackHandler,
  Image,
  StatusBar,
  StyleSheet,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  SafeAreaView,
} from "react-native-safe-area-context";
import DiscoverScreen from "../discover/index";
import ProfileScreen from "../components/ProfileScreen";
import { useQuery } from "@tanstack/react-query";
import { profileQueryOptions } from "../src/services/queryOptions";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import MessagesListScreen from "../messages/index";
import CallRooms from "../components/Rooms";
import { isCreateButtonHidden, subscribeCreateButton } from "../src/lib/floatingButtons";
import { TabSwipeContext } from "../src/lib/tabSwipe";
import GlobalCreateButton from "../components/GlobalCreateButton";
import HomeTasksScreen from "../home/index";
import { FloatingPillNav } from "../components/FloatingPillNav";
import ProfileTabAvatar from "../components/ProfileTabAvatar";
import AccountSwitcher from "../components/AccountSwitcher";
import { useRoomSession } from "../src/context/RoomSessionContext";
import { handleSettingsHardwareBack } from "../src/lib/settingsNavigation";

function resolveProfilePhotoUrl(profile: any): string | null {
  return resolveMediaUrl(profile?.profile_image || profile?.avatar_url);
}

const Tab = createBottomTabNavigator();
const ACTIVE_TAB = "#000000";
const INACTIVE_TAB = "#8B909A";
// Gölge Sohbet ve Terapi Merkezi sekmeleri üründen kaldırıldı; bileşenleri
// artık import edilmiyor (bundle'da yok).
const TAB_ORDER = ["Grid", "Discover", "Compass", "Messages", "Profile"] as const;
const SWIPE_DISTANCE = 70;

function SwipeableTabScreen({
  routeName,
  children,
}: {
  routeName: (typeof TAB_ORDER)[number];
  children: React.ReactNode;
}) {
  const navigation = useNavigation<any>();
  const swipeRef = useRef<any>(undefined);

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .withRef(swipeRef)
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
    <TabSwipeContext.Provider value={swipeRef}>
      <GestureDetector gesture={gesture}>
        <View style={styles.swipeScreen}>{children}</View>
      </GestureDetector>
    </TabSwipeContext.Provider>
  );
}

function NavVisual({
  routeName,
  focused,
  tintOverride,
  iconSize = 28,
  photoUri,
  profilePending = false,
}: {
  routeName: string;
  focused: boolean;
  tintOverride?: string;
  iconSize?: number;
  photoUri?: string | null;
  profilePending?: boolean;
}) {
  const tintColor = tintOverride || (focused ? ACTIVE_TAB : INACTIVE_TAB);

  if (routeName === "Profile") {
    return (
      <ProfileTabAvatar uri={photoUri} pending={profilePending} size={iconSize} color={tintColor} />
    );
  }
  const iconName = ({ Grid: "home", Discover: "search-outline", Profile: "person", Messages: "paper-plane-outline" } as const)[routeName as "Grid" | "Discover" | "Profile" | "Messages"] || "people";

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

const TAB_LABELS: Record<string, string> = {
  Grid: "Ana Sayfa",
  Compass: "Grup Sohbet",
  Discover: "Keşfet",
  Profile: "Profil",
  Messages: "Mesaj",
};

export function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const { main_tab: requestedTab, main_tab_request: requestId } = useLocalSearchParams();
  const handledRequest = useRef<string | null>(null);
  useEffect(() => {
    if (typeof requestedTab === "string" && TAB_ORDER.includes(requestedTab as typeof TAB_ORDER[number])) {
      const request = `${requestedTab}:${requestId || ""}`;
      if (handledRequest.current === request) return;
      handledRequest.current = request;
      navigation.navigate(requestedTab);
    }
  }, [requestedTab, requestId, navigation]);
  const { data: profile, isPending, isError } = useQuery(profileQueryOptions());
  const [storedProfile, setStoredProfile] = useState<any>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [accountsVisible, setAccountsVisible] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem("user")
      .then((raw) => {
        const saved = raw ? JSON.parse(raw) : null;
        if (active) setStoredProfile(saved);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setStorageReady(true);
      });
    return () => { active = false; };
  }, []);

  const resolvedProfile = profile === undefined ? storedProfile : profile;
  const photoUri = resolveProfilePhotoUrl(resolvedProfile);
  const profilePending = !resolvedProfile && (!storageReady || (isPending && !isError));
  const tabs = state.routes.map((route) => ({
    key: route.key,
    label: TAB_LABELS[route.name] || route.name,
    ...(route.name === "Profile" && {
      onLongPress: () => setAccountsVisible(true),
      longPressLabel: "Hesap değiştir",
    }),
    renderIcon: ({ color, size }: { active: boolean; color: string; size: number }) => (
      <NavVisual routeName={route.name} focused={false} tintOverride={color} iconSize={size} photoUri={photoUri} profilePending={profilePending} />
    ),
  }));

  const activeKey = state.routes[state.index]?.key;

  return (
    <>
      <FloatingPillNav
        tabs={tabs}
        labelMaxWidth={0}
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
      {accountsVisible && (
        <AccountSwitcher onClose={() => setAccountsVisible(false)} onOpenProfile={() => navigation.navigate("Profile")} />
      )}
    </>
  );
}

export default function Tabs() {
  const { main_tab: requestedTab } = useLocalSearchParams();
  const pathname = usePathname();
  const { activeRoomSession } = useRoomSession();
  const roomExpanded = Boolean(activeRoomSession && !activeRoomSession.minimized);
  // Sekmelerin ustune acilan her ekran (sohbet, profil, gonderi, ...) acikken telefonun geri
  // tusu once sekme cubugunun kendi gezgini tarafindan yakalaniyor ve sekmeyi ilk sekmeye
  // (ana sayfa) atiyordu. Yol degisince (kapsayici gezginden SONRA) kaydolan isleyici once
  // calisir, ekrani kendisi kapatir; sekme durumu korunur. Oda/ayar ekranlari ust duzeyde
  // (_layout) ozel isleniyor, onlara dokunmuyoruz.
  useEffect(() => {
    const path = String(pathname || "").replace(/\/+$/, "");
    if (!path || path === "/" || roomExpanded) return undefined;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (handleSettingsHardwareBack(path)) return true;
      if (!router.canGoBack()) return false;
      router.back();
      return true;
    });
    return () => subscription.remove();
  }, [pathname, roomExpanded]);
  const [activeRouteName, setActiveRouteName] = useState("Grid");
  const createHidden = useSyncExternalStore(subscribeCreateButton, isCreateButtonHidden, isCreateButtonHidden);
  const rootBg = "#FFFFFF";
  const isProfile = activeRouteName === "Profile";

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: rootBg }}
      edges={["left", "right"]}
    >
      <StatusBar
        barStyle="dark-content"
        backgroundColor={isProfile ? "transparent" : rootBg}
        translucent={isProfile}
        animated
      />

      <Tab.Navigator
        initialRouteName={typeof requestedTab === "string" && TAB_ORDER.includes(requestedTab as typeof TAB_ORDER[number]) ? requestedTab : "Grid"}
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
          tabBarHideOnKeyboard: false,
        }}
      >
        <Tab.Screen name="Grid">
          {() => (
            <SwipeableTabScreen routeName="Grid">
              <HomeTasksScreen embedded />
            </SwipeableTabScreen>
          )}
        </Tab.Screen>
        <Tab.Screen name="Discover">{() => <DiscoverScreen embedded />}</Tab.Screen>
        <Tab.Screen name="Compass">
          {() => (
            <SwipeableTabScreen routeName="Compass">
              <SafeAreaView edges={["top"]} style={styles.roomsScreen}>
                <CallRooms embedded />
              </SafeAreaView>
            </SwipeableTabScreen>
          )}
        </Tab.Screen>
        <Tab.Screen name="Messages">{() => <MessagesListScreen embedded />}</Tab.Screen>
        <Tab.Screen name="Profile">{() => <ProfileScreen forceOwnProfile />}</Tab.Screen>
      </Tab.Navigator>
      {["Grid", "Profile"].includes(activeRouteName) && !(createHidden && activeRouteName === "Grid") && <GlobalCreateButton hasBottomBar />}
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
  roomsScreen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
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
