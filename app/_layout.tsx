import { handleSettingsHardwareBack, isProfileSettingsPage } from "./src/lib/settingsNavigation";
import { createDeviceNetworkMonitor } from "./src/lib/deviceNetwork";
import { Ionicons } from "@expo/vector-icons";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { router, Stack, useNavigationContainerRef, usePathname } from "expo-router";
import { Animated, AppState, BackHandler, NativeModules, Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "./src/lib/feedback/store";
import Modal, { ModalSuspendedContext } from "./components/AppModal";
import { useFonts } from "expo-font";
import { useEffect, useMemo, useRef, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import { registerGlobals } from "@livekit/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NotificationSync from "./components/NotificationSync";
import { isStoryNotification, storyNotificationRoute } from "./src/lib/storyNotification";
import { refreshNotifications, resolveStoryNotification } from "./src/services/notificationSync";
import StoryPublicationProvider from "../modules/stories/publish/PublicationProvider";
import GlobalCreateButton from "./components/GlobalCreateButton";
import FeedbackHost from "./components/FeedbackHost";
import OpeningAnimation from "./components/OpeningAnimation";
import LiveRoomExperience from "./components/LiveRoomExperience";
import {
  getRouteFromNotification,
  handleNotificationResponseAction,
  refreshPushToken,
  registerForPushNotifications,
  sendPushTokenToBackend,
  shouldPresentInAppNotification,
  updateDevicePresence,
} from "./src/services/pushNotifications";
import { closeAblyClient, getAblyClient } from "./src/services/ablyClient";
import { getAccountRevision, isCurrentAccountRevision, subscribeActiveAccount } from "./src/services/accountSessions";
import {
  consumeForcedLogoutNotice,
  forceLogout,
  registerForcedLogoutTeardown,
  subscribeForcedLogout,
} from "./src/services/sessionGuard";
import {
  RoomSessionProvider,
  useRoomSession,
} from "./src/context/RoomSessionContext";
import {
  ShadowMatchProvider,
  useShadowMatch,
} from "./src/context/ShadowMatchContext";
import apiClient from "./src/lib/apiClient";
import { queryClient } from "./src/lib/queryClient";
import { initAdTracking } from "./src/lib/adTracking";
import {
  profileQueryOptions,
  roomsQueryOptions,
} from "./src/services/queryOptions";
import { syncApplePremiumProfile } from "./src/services/applePremiumService";
import { isRoomEnded } from "./src/lib/roomDiscovery";

const ROOM_CLOSED_NOTICE_KEY = "@duyona_room_closed_notice_v1";
const RATING_SUCCESS_NOTICE_KEY = "rating_success";

if (Platform.OS !== "web") {
  registerGlobals();
}

SplashScreen.setOptions({ duration: 250, fade: true });
SplashScreen.preventAutoHideAsync();

const hideNativeSplash = () => {
  SplashScreen.hideAsync().catch(() => {});
};

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <ShadowMatchProvider>
          <RoomSessionProvider>
            <RootLayoutContent onReady={() => setReady(true)} />
            <OpeningAnimation ready={ready} onShown={hideNativeSplash} />
          </RoomSessionProvider>
        </ShadowMatchProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

function RootLayoutContent({ onReady }: { onReady: () => void }) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const topBarBg = "#FFFFFF";
  const statusStyle = "dark";
  const [foregroundBanner, setForegroundBanner] = useState(null);
  const [plannedRoomPrompt, setPlannedRoomPrompt] = useState(null);
  const [roomClosedNotice, setRoomClosedNotice] = useState(null);
  const [ratingSuccessVisible, setRatingSuccessVisible] = useState(false);
  const foregroundBannerTimerRef = useRef(null);
  const plannedPromptShownRef = useRef(new Set());
  const lastRoomClosedNoticeSignatureRef = useRef<string | null>(null);
  const ratingSuccessShownRef = useRef(false);
  const forcedLogoutAlertShownRef = useRef(null);
  const ratingCelebrationAnim = useRef(new Animated.Value(0)).current;
  const {
    hydrationDone,
    activeRoomSession,
    openActiveRoomSession,
    minimizeRoomSession,
    closeRoomSession,
    clearPendingJoinRequest,
  } = useRoomSession();
  const [forcedLogoutNotice, setForcedLogoutNotice] = useState(null);
  const [accountRevision, setAccountRevision] = useState(getAccountRevision);
  const [isOffline, setIsOffline] = useState(false);
  const networkMonitorRef = useRef(null);
  const lastBackPressRef = useRef(0);
  const roomExpanded = Boolean(activeRoomSession && !activeRoomSession.minimized);

  useEffect(() => {
    if (Platform.OS !== "android") return undefined;

    const onBackPress = () => {
      if (roomExpanded) {
        minimizeRoomSession();
        return true;
      }
      if (handleSettingsHardwareBack(pathname)) return true;
      if (pathname !== "/" || router.canGoBack()) return false;

      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        return false;
      }
      lastBackPressRef.current = now;
      Alert.alert("", "Çıkmak için tekrar geri tuşuna basın");
      return true;
    };

    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      onBackPress,
    );
    return () => subscription.remove();
  }, [minimizeRoomSession, pathname, roomExpanded]);

  useEffect(() => {
    // Older native builds may not include NetInfo; do not infer offline then.
    if (!NativeModules?.RNCNetInfo) return undefined;
    try {
      const netInfo = require("@react-native-community/netinfo").default;
      const monitor = createDeviceNetworkMonitor({
        netInfo,
        appState: AppState,
        onStatus: status => {
          setIsOffline(status === "offline");
          if (status !== "unknown") onlineManager.setOnline(status !== "offline");
        },
      });
      networkMonitorRef.current = monitor;
      return () => {
        monitor.stop();
        networkMonitorRef.current = null;
        onlineManager.setOnline(true);
      };
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    const p = String(pathname || "");
    // Randevu/terapi + "Teklif Al" (complaints) AKISI web'e (duyona.com) tasindi
    // - mobilde devre disi. PayTR/harici odeme mobilden tamamen kaldirildi
    // (App Store 3.1.1). Bu ekranlara dusen herkes ana sayfaya.
    const isBlockedFlow =
      p.startsWith("/appointment") || p.startsWith("/complaints");
    if (!isBlockedFlow) return;

    // /appointment altinda sadece su ekranlar acik:
    //   - /appointment/detail  -> kullanici/psikolog PROFIL sayfasi (Kesfet vs.)
    //   - /appointment/payment -> SADECE premium abonelik + oda bagisi (magaza ici satin alma)
    //   - /appointment/reviews -> psikolog yorumlari
    const ALLOWED = [
      "/appointment/detail",
      "/appointment/payment",
      "/appointment/reviews",
    ];
    if (ALLOWED.some((route) => p === route || p.startsWith(`${route}/`))) return;

    router.replace("/");
  }, [pathname]);


  const refreshCurrentUser = async () => {
    const revision = getAccountRevision();
    try {
      const token =
        (await AsyncStorage.getItem("access_token")) ||
        (await AsyncStorage.getItem("token"));
      if (!token || !isCurrentAccountRevision(revision)) return;
      await queryClient.invalidateQueries({
        queryKey: profileQueryOptions().queryKey,
      });
      if (!isCurrentAccountRevision(revision)) return;
      const data = await queryClient.fetchQuery(
        profileQueryOptions({
          staleTime: 0,
          gcTime: 0,
        }),
      );
      if (!data || !isCurrentAccountRevision(revision)) return;
      await queryClient
        .invalidateQueries({
          queryKey: roomsQueryOptions().queryKey.slice(0, 1),
        })
        .catch(() => {});
      if (!isCurrentAccountRevision(revision)) return;
      await syncApplePremiumProfile(data?.id ? String(data.id) : null).catch(
        () => {},
      );
    } catch {
      // The API client handles confirmed session revocation. Profile refresh can be retried.
    }
  };

  const [fontsLoaded, fontError] = useFonts({
    Roboto: require("./assets/fonts/Roboto-Regular.ttf"),
    "Roboto-Medium": require("./assets/fonts/Roboto-Medium.ttf"),
    "Roboto-Bold": require("./assets/fonts/Roboto-Bold.ttf"),
    TanPearl: require("./assets/fonts/TAN-Pearl-Regular.ttf"),
    Damion: require("./assets/fonts/Damion-Regular.ttf"),
    StoryNeo: require("./assets/fonts/Roboto-Black.ttf"),
    StorySerif: require("./assets/fonts/Roboto-LightItalic.ttf"),
    StoryDidot: require("./assets/fonts/Roboto-Thin.ttf"),
    StoryCondensed: require("./assets/fonts/Roboto_Condensed-Bold.ttf"),
    StoryType: require("./assets/fonts/Roboto_Condensed-Regular.ttf"),
    StoryMarker: require("./assets/fonts/Roboto-BoldItalic.ttf"),
  });

  useEffect(() => {
    if (fontError) {
      console.warn("Font load error:", fontError);
    }
  }, [fontError]);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      // Reklam olcumu: iOS'ta ATT izni istenir, sonra Meta SDK baslatilir.
      initAdTracking().catch(() => {});
    }
  }, [fontError, fontsLoaded]);

  const appReady = Boolean(fontsLoaded || fontError) && hydrationDone;
  useEffect(() => {
    if (!appReady) return;
    hideNativeSplash();
    onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appReady]);

  useEffect(() => {
    if (!fontsLoaded) return;
    // React 19'da fonksiyon bilesenleri icin defaultProps kaldirildi ama
    // RN'in Text/TextInput'unda hala tolere ediliyor - global varsayilan
    // fontFamily'yi boyle veriyoruz. (render-patch'i denendi, React 19'da
    // element klonlamasi bozup beyaz ekrana sebep oldu, geri alindi.)
    const T: any = Text;
    const TI: any = TextInput;
    T.defaultProps = T.defaultProps || {};
    T.defaultProps.style = [T.defaultProps.style, { fontFamily: "Roboto" }];
    TI.defaultProps = TI.defaultProps || {};
    TI.defaultProps.style = [TI.defaultProps.style, { fontFamily: "Roboto" }];
  }, [fontsLoaded]);


  useEffect(() => subscribeActiveAccount(() => setAccountRevision(getAccountRevision())), []);

  useEffect(() => {
    refreshCurrentUser();
  }, [accountRevision]);

  useEffect(() => registerForcedLogoutTeardown(() => {
    if (foregroundBannerTimerRef.current) clearTimeout(foregroundBannerTimerRef.current);
    setForegroundBanner(null);
    setPlannedRoomPrompt(null);
    setRoomClosedNotice(null);
    plannedPromptShownRef.current.clear();
    void closeRoomSession().catch(() => {});
    void clearPendingJoinRequest().catch(() => {});
  }), [closeRoomSession, clearPendingJoinRequest]);

  useEffect(() => {
    const unregisterTeardown = registerForcedLogoutTeardown(() => {
      closeAblyClient();
    });

    const unsubscribe = subscribeForcedLogout((notice) => {
      setForcedLogoutNotice(notice || null);
      try {
        router.dismissAll();
      } catch {}
      router.replace("/login");
    });

    consumeForcedLogoutNotice()
      .then((notice) => {
        if (!notice) return;
        setForcedLogoutNotice(notice);
        if (pathname !== "/login") {
          try {
            router.dismissAll();
          } catch {}
          router.replace("/login");
        }
      })
      .catch(() => {});

    return () => {
      unsubscribe();
      unregisterTeardown();
    };
  }, [pathname]);

  useEffect(() => {
    if (pathname !== "/login" || !forcedLogoutNotice) return;
    const signature = JSON.stringify(forcedLogoutNotice);
    if (forcedLogoutAlertShownRef.current === signature) return;
    forcedLogoutAlertShownRef.current = signature;

    Alert.alert(
      forcedLogoutNotice.title || "Oturum Sonlandırıldı",
      forcedLogoutNotice.message ||
        "Oturumunuz sonlandırıldı. Lütfen tekrar giriş yapın.",
      [{ text: "Tamam", onPress: () => setForcedLogoutNotice(null) }],
    );
  }, [forcedLogoutNotice, pathname]);

  useEffect(() => {
    let mounted = true;
    let channel = null;
    let handler = null;

    const subscribeDeletedAccountChannel = async () => {
      try {
        const [token, rawUser] = await Promise.all([
          AsyncStorage.getItem("access_token").then(
            (value) => value || AsyncStorage.getItem("token"),
          ),
          AsyncStorage.getItem("user"),
        ]);

        if (!mounted || !token || !rawUser) return;

        const parsedUser = JSON.parse(rawUser);
        const userId = parsedUser?.id;
        if (!userId) return;

        const client = getAblyClient();
        channel = client.channels.get(`user:${userId}`);
        handler = async (message) => {
          if (message?.name !== "account.deleted" || !isCurrentAccountRevision(accountRevision)) return;
          await forceLogout({
            title: "Hesabınız Silindi",
            message: "Yönetici tarafından silindiniz.",
          }, accountRevision);
        };

        channel.subscribe("account.deleted", handler);
      } catch {
        // ignore subscription issues
      }
    };

    subscribeDeletedAccountChannel();

    return () => {
      mounted = false;
      if (channel && handler) {
        try {
          channel.unsubscribe("account.deleted", handler);
        } catch {
          // ignore unsubscribe issues
        }
      }
    };
  }, [pathname, accountRevision]);

  useEffect(() => {
    const bootstrapPush = async () => {
      const revision = getAccountRevision();
      const token =
        (await AsyncStorage.getItem("access_token")) ||
        (await AsyncStorage.getItem("token"));
      if (!token || !isCurrentAccountRevision(revision)) return;
      try {
        const pushToken = await registerForPushNotifications();
        if (pushToken && isCurrentAccountRevision(revision)) {
          await sendPushTokenToBackend(pushToken, revision);
          await updateDevicePresence("active");
        }
      } catch {
        // ignore
      }
    };

    bootstrapPush();
  }, [accountRevision]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", async (nextState) => {
      if (nextState === "active") {
        refreshCurrentUser().catch(() => {});
      }
      await updateDevicePresence(
        nextState === "active" ? "active" : "background",
      );
    });

    const pushTokenSub = Notifications.addPushTokenListener(refreshPushToken);

    const handledApprovalNotifications = new Set<string>();
    const openNotificationRoute = async (response) => {
      const payload = response?.notification?.request?.content?.data || response?.request?.content?.data || {};
      if (isStoryNotification(payload)) {
        const safe = await resolveStoryNotification(payload);
        if (safe) router.push(storyNotificationRoute(safe));
        else router.push('/notifications');
        return;
      }
      if (String(payload?.type || "") === "crisis_alert") {
        router.push({
          pathname: "/notifications/crisis",
          params: {
            room_id: String(payload?.room_id || ""),
            room_title: String(payload?.room_title || ""),
            target_user_id: String(payload?.target_user_id || ""),
            target_name: String(payload?.target_name || ""),
            reporter_name: String(payload?.reporter_name || ""),
            note: String(payload?.note || ""),
          },
        });
        return;
      }
      const actionHandled = await handleNotificationResponseAction(response);
      if (actionHandled) return;
      const route = getRouteFromNotification(response);
      if (!route?.pathname) {
        // Hedefi olmayan duyuru: bos kalmasin, Bildirimler acilsin.
        router.push('/notifications');
        return;
      }
      if (route.params && "approvalRequestId" in route.params) {
        const identifier = response?.notification?.request?.identifier;
        if (identifier && handledApprovalNotifications.has(identifier)) return;
        if (identifier) handledApprovalNotifications.add(identifier);
        void Notifications.clearLastNotificationResponseAsync().catch(() => {});
      }
      // Ana sayfa zaten yigindaysa ustune ikinci bir kopya acma.
      if (route.pathname === "/") router.dismissTo(route);
      else router.push(route);
    };

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          openNotificationRoute(response).catch(() => {});
        }
      })
      .catch(() => {});

    const responseSub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        openNotificationRoute(response).catch(() => {});
      },
    );

    const receivedSub = Notifications.addNotificationReceivedListener(
      (notification) => {
        void refreshNotifications();
        if (isStoryNotification(notification?.request?.content?.data)) return;
        shouldPresentInAppNotification(notification)
          .then((shouldShow) => {
            if (!shouldShow) return;
            const content = notification?.request?.content || {};
            const type = String(content?.data?.type || "").toLowerCase();
            if (type === "room_host_starting_soon") {
              setPlannedRoomPrompt({
                title: String(
                  content?.title || "Sohbet odasına 5 dakika kaldı",
                ),
                body: String(content?.body || ""),
                notification,
              });
              return;
            }
            setForegroundBanner({
              title: String(content?.title || "Yeni bildirim"),
              body: String(content?.body || ""),
              notification,
            });

            if (foregroundBannerTimerRef.current) {
              clearTimeout(foregroundBannerTimerRef.current);
            }
            foregroundBannerTimerRef.current = setTimeout(() => {
              setForegroundBanner(null);
            }, String(content?.data?.type || "") === "crisis_alert" ? 20000 : 3500);
          })
          .catch(() => {});
      },
    );

    return () => {
      sub.remove();
      pushTokenSub.remove();
      responseSub.remove();
      receivedSub.remove();
      if (foregroundBannerTimerRef.current) {
        clearTimeout(foregroundBannerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const loadClosedRoomNotice = async () => {
      try {
        const raw = await AsyncStorage.getItem(ROOM_CLOSED_NOTICE_KEY);
        if (!raw) return;
        if (lastRoomClosedNoticeSignatureRef.current === raw) return;
        lastRoomClosedNoticeSignatureRef.current = raw;
        await AsyncStorage.removeItem(ROOM_CLOSED_NOTICE_KEY);
        const parsed = JSON.parse(raw);
        setRoomClosedNotice(parsed);
        await closeRoomSession();
        if (pathname !== "/") {
          try {
            router.dismissAll();
          } catch {}
          router.replace("/");
        }
      } catch {}
    };

    loadClosedRoomNotice();
  }, [activeRoomSession?.roomId, closeRoomSession, pathname]);

  const ratingCelebrationPieces = useMemo(
    () => [
      { left: "8%", rotate: "-14deg", delay: 0, color: "#F59E0B" },
      { left: "22%", rotate: "12deg", delay: 120, color: "#A34A38" },
      { left: "38%", rotate: "-10deg", delay: 210, color: "#10B981" },
      { left: "56%", rotate: "16deg", delay: 330, color: "#6366F1" },
      { left: "74%", rotate: "-8deg", delay: 440, color: "#EC4899" },
      { left: "88%", rotate: "10deg", delay: 520, color: "#F97316" },
    ],
    [],
  );

  useEffect(() => {
    const loadRatingSuccessNotice = async () => {
      try {
        if (pathname !== "/") return;
        if (ratingSuccessShownRef.current) return;
        const value = await AsyncStorage.getItem(RATING_SUCCESS_NOTICE_KEY);
        if (value !== "1") return;
        ratingSuccessShownRef.current = true;
        await AsyncStorage.removeItem(RATING_SUCCESS_NOTICE_KEY);
        ratingCelebrationAnim.setValue(0);
        setRatingSuccessVisible(true);
        Animated.timing(ratingCelebrationAnim, {
          toValue: 1,
          duration: 1400,
          useNativeDriver: true,
        }).start();
      } catch {}
    };

    loadRatingSuccessNotice();
  }, [pathname, ratingCelebrationAnim]);

  useEffect(() => {
    if (!hydrationDone || !activeRoomSession?.roomId) return;
    if (roomClosedNotice) return;

    let mounted = true;

    const validateActiveRoom = async () => {
      try {
        const token =
          (await AsyncStorage.getItem("access_token")) ||
          (await AsyncStorage.getItem("token"));
        if (!token) return;
        const { data } = await apiClient.get(
          `/rooms/${activeRoomSession.roomId}`,
        );
        if (!mounted) return;
        if (isRoomEnded(data)) {
          await closeRoomSession();
        }
      } catch (error) {
        if (mounted && [404, 410].includes(error?.response?.status)) {
          await closeRoomSession();
        }
      }
    };

    validateActiveRoom();

    return () => {
      mounted = false;
    };
  }, [
    activeRoomSession?.roomId,
    closeRoomSession,
    hydrationDone,
    roomClosedNotice,
  ]);

  useEffect(() => {
    let mounted = true;
    let intervalId = null;
    let appStateSub = null;

    const maybeShowPlannedRoomPrompt = async () => {
      try {
        if (plannedRoomPrompt) return;
        const token =
          (await AsyncStorage.getItem("access_token")) ||
          (await AsyncStorage.getItem("token"));
        if (!token) return;

        const [profile, rooms] = await Promise.all([
          queryClient.fetchQuery(profileQueryOptions()),
          queryClient.fetchQuery(roomsQueryOptions()),
        ]);

        if (!mounted) return;

        const myUserId = profile?.id;
        const now = Date.now();

        const nextRoom = rooms.find((room) => {
          const isOwner =
            String(room?.user_id || room?.user?.id || "") ===
            String(myUserId || "");
          if (!isOwner) return false;
          if (String(room?.room_mode || "").toLowerCase() !== "planned")
            return false;
          if (room?.is_ended) return false;
          if (room?.join_window_opened_at) return false;
          if (!room?.scheduled_at) return false;

          const scheduledAt = new Date(room.scheduled_at).getTime();
          if (!Number.isFinite(scheduledAt)) return false;

          const diff = scheduledAt - now;
          const promptKey = `${String(room?.room_id || room?.id || "")}:${String(room?.scheduled_at || "")}`;
          if (plannedPromptShownRef.current.has(promptKey)) return false;

          return diff <= 5 * 60 * 1000 && diff >= -15 * 60 * 1000;
        });

        if (!nextRoom) return;

        const roomId = String(nextRoom?.room_id || nextRoom?.id || "");
        const promptKey = `${roomId}:${String(nextRoom?.scheduled_at || "")}`;
        plannedPromptShownRef.current.add(promptKey);
        setPlannedRoomPrompt({
          title: "Sohbet odasına 5 dakika kaldı",
          body: `"${String(nextRoom?.room_title || "Sohbet Odası")}" odasına şimdi katılabilir veya iptal edebilirsin.`,
          data: {
            room_id: roomId,
            room_title: String(nextRoom?.room_title || "Sohbet Odası"),
            scheduled_at: nextRoom?.scheduled_at,
            type: "room_host_starting_soon",
          },
        });
      } catch {
        // fallback only
      }
    };

    maybeShowPlannedRoomPrompt();
    // 5 dk'lik pencereyi 30sn'de bir kontrol yeterli (onceden 10sn - app
    // genelinde surekli AsyncStorage + query calisiyordu).
    intervalId = setInterval(maybeShowPlannedRoomPrompt, 30000);
    appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        maybeShowPlannedRoomPrompt();
      }
    });

    return () => {
      mounted = false;
      if (intervalId) clearInterval(intervalId);
      appStateSub?.remove?.();
    };
  }, [plannedRoomPrompt]);

  const handleForegroundBannerPress = async () => {
    if (!foregroundBanner?.notification) {
      setForegroundBanner(null);
      return;
    }
    const bannerData: any = foregroundBanner.notification?.request?.content?.data || {};
    if (String(bannerData?.type || "") === "crisis_alert") {
      setForegroundBanner(null);
      router.push({
        pathname: "/notifications/crisis",
        params: {
          room_id: String(bannerData?.room_id || ""),
          room_title: String(bannerData?.room_title || ""),
          target_user_id: String(bannerData?.target_user_id || ""),
          target_name: String(bannerData?.target_name || ""),
          reporter_name: String(bannerData?.reporter_name || ""),
          note: String(bannerData?.note || ""),
        },
      });
      return;
    }
    const route = getRouteFromNotification(foregroundBanner.notification);
    setForegroundBanner(null);
    if (route?.pathname) {
      router.push(route);
    }
  };

  const handlePlannedRoomJoin = async () => {
    const data =
      plannedRoomPrompt?.data ||
      plannedRoomPrompt?.notification?.request?.content?.data ||
      {};
    const roomId = String(data?.room_id || "");
    if (!roomId) {
      setPlannedRoomPrompt(null);
      return;
    }

    try {
      await apiClient.post(`/rooms/${roomId}/host-start`);
      const rawUser = await AsyncStorage.getItem("user");
      const user = rawUser ? JSON.parse(rawUser) : {};
      await openActiveRoomSession({
        roomId,
        roomTitle: String(data?.room_title || "Sohbet Odası"),
        minimized: false,
        params: {
          username: user?.username || user?.name || "Psikolog",
          isAdmin: 1,
          isAnonim: 0,
          roomId,
          profileImage: user?.profile_image || user?.avatar_url || "",
        },
      });
      setPlannedRoomPrompt(null);
    } catch (error) {
      Alert.alert(
        "Hata",
        error?.response?.data?.message || "Sohbet odası başlatılamadı.",
      );
    }
  };

  const handlePlannedRoomCancel = async () => {
    const data =
      plannedRoomPrompt?.data ||
      plannedRoomPrompt?.notification?.request?.content?.data ||
      {};
    const roomId = String(data?.room_id || "");
    if (!roomId) {
      setPlannedRoomPrompt(null);
      return;
    }

    try {
      await apiClient.post(`/rooms/${roomId}/cancel-planned`);
      setPlannedRoomPrompt(null);
    } catch (error) {
      Alert.alert(
        "Hata",
        error?.response?.data?.message || "Planlı oda iptal edilemedi.",
      );
    }
  };

  const dismissRoomClosedNotice = async () => {
    setRoomClosedNotice(null);
  };

  return (
    <>
      <StatusBar
        style={statusStyle}
        backgroundColor={topBarBg}
        translucent={false}
      />
      <NotificationSync />
      <StoryPublicationProvider ready={fontsLoaded || !!fontError}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: topBarBg }}>
        <Stack
          screenOptions={{
            headerShown: false,
            gestureEnabled: true,
            fullScreenGestureEnabled: true,
          }}
        >
          <Stack.Screen
            name="rooms"
            options={{
              headerShown: false,
              title: "Odalar",
              gestureEnabled: true,
              fullScreenGestureEnabled: pathname !== "/rooms/my-reservations",
              header: () => (
                <View
                  style={{
                    height: 100,
                    backgroundColor: "#A34A38",
                    justifyContent: "flex-end",
                    paddingBottom: 15,
                    paddingHorizontal: 20,
                  }}
                >
                  <Text
                    style={{
                      color: "#fff",
                      fontSize: 24,
                      fontWeight: "700",
                    }}
                  >
                    Odalar
                  </Text>
                </View>
              ),
            }}
          />
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="games" options={{ headerShown: false }} />
          <Stack.Screen name="discover" options={{ headerShown: false }} />
          <Stack.Screen name="sudoku" options={{ headerShown: false }} />
          <Stack.Screen name="appointment" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="register" options={{ headerShown: false }} />
          <Stack.Screen name="psychologist" options={{ headerShown: false }} />
          <Stack.Screen name="profile" options={{
            headerShown: false,
            gestureEnabled: pathname !== "/profile/game-2048" && pathname !== "/profile/snake" && !isProfileSettingsPage(pathname),
            fullScreenGestureEnabled: pathname !== "/profile/game-2048" && pathname !== "/profile/snake" && !isProfileSettingsPage(pathname),
          }} />
          <Stack.Screen name="story" options={{ headerShown: false, gestureEnabled: pathname === "/story/archive", fullScreenGestureEnabled: false }} />
          <Stack.Screen name="post" options={{ headerShown: false }} />
          <Stack.Screen name="messages" options={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false }} />
          <Stack.Screen name="report" options={{ headerShown: false, presentation: "card" }} />
          <Stack.Screen name="notifications" options={{ headerShown: false }} />
          <Stack.Screen
            name="complaints/detail"
            options={{ headerShown: false }}
          />
        </Stack>
        {["/home", "/profile"].includes(pathname) ? (
          <GlobalCreateButton key={pathname} requireAuth />
        ) : null}
        {isOffline ? (
          <View
            pointerEvents="box-none"
            style={[
              styles.offlineBannerWrap,
              { top: Math.max(insets.top, 10) },
            ]}
          >
            <View style={styles.offlineBanner}>
              <Ionicons name="cloud-offline-outline" size={16} color="#fff" />
              <Text style={styles.offlineBannerText}>
                Cihaz ağ bağlantısı yok
              </Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ağ bağlantısını tekrar kontrol et" onPress={() => networkMonitorRef.current?.refresh()} hitSlop={8} style={{ minHeight: 32, justifyContent: "center" }}>
                <Text style={styles.offlineBannerText}>Tekrar dene</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
        {foregroundBanner ? (
          <Pressable
            onPress={handleForegroundBannerPress}
            style={[
              styles.foregroundBannerWrap,
              { top: Math.max(insets.top, 10) + 4 },
            ]}
          >
            <View style={styles.foregroundBanner}>
              <Text style={styles.foregroundBannerTitle} numberOfLines={1}>
                {foregroundBanner.title}
              </Text>
              {foregroundBanner.body ? (
                <Text style={styles.foregroundBannerBody} numberOfLines={2}>
                  {foregroundBanner.body}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ) : null}
        <Modal
          visible={!!plannedRoomPrompt}
          transparent
          animationType="slide"
          onRequestClose={() => setPlannedRoomPrompt(null)}
        >
          <View style={styles.plannedPromptOverlay}>
            <Pressable
              style={styles.plannedPromptBackdrop}
              onPress={() => setPlannedRoomPrompt(null)}
            />
            <View style={styles.plannedPromptCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <Text style={styles.plannedPromptTitle}>
                {plannedRoomPrompt?.title || "Sohbet odasına 5 dakika kaldı"}
              </Text>
              {plannedRoomPrompt?.body ? (
                <Text style={styles.plannedPromptBody}>
                  {plannedRoomPrompt.body}
                </Text>
              ) : null}
              <View style={styles.plannedPromptActions}>
                <TouchableOpacity
                  style={styles.plannedPromptCancelBtn}
                  onPress={handlePlannedRoomCancel}
                >
                  <Text style={styles.plannedPromptCancelText}>İptal Et</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.plannedPromptJoinBtn}
                  onPress={handlePlannedRoomJoin}
                >
                  <Text style={styles.plannedPromptJoinText}>Katıl</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
        <Modal
          visible={!!roomClosedNotice}
          transparent
          animationType="slide"
          onRequestClose={dismissRoomClosedNotice}
        >
          <View style={styles.plannedPromptOverlay}>
            <Pressable
              style={styles.plannedPromptBackdrop}
              onPress={dismissRoomClosedNotice}
            />
            <View style={styles.plannedPromptCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <View style={styles.roomClosedIconWrap}>
                <Ionicons name="warning-outline" size={26} color="#A34A38" />
              </View>
              <Text style={styles.plannedPromptTitle}>
                {roomClosedNotice?.title || "Sohbet Odası Kapatıldı"}
              </Text>
              <Text style={styles.plannedPromptBody}>
                {roomClosedNotice?.message ||
                  "Son açtığınız sohbet odası odadan ayrıldığınız için kapatılmıştır."}
              </Text>
              <View style={styles.roomClosedActionWrap}>
                <TouchableOpacity
                  style={styles.plannedPromptJoinBtn}
                  onPress={dismissRoomClosedNotice}
                >
                  <Text style={styles.plannedPromptJoinText}>Tamam</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
        <Modal
          visible={ratingSuccessVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setRatingSuccessVisible(false)}
        >
          <View style={styles.celebrationOverlay}>
            {ratingCelebrationPieces.map((piece, index) => (
              <Animated.View
                key={`rating-confetti-${index}`}
                style={[
                  styles.confettiPiece,
                  {
                    left: piece.left,
                    backgroundColor: piece.color,
                    transform: [
                      { rotate: piece.rotate },
                      {
                        translateY: ratingCelebrationAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [
                            -120 - piece.delay * 0.15,
                            360 + piece.delay * 0.3,
                          ],
                        }),
                      },
                    ],
                    opacity: ratingCelebrationAnim.interpolate({
                      inputRange: [0, 0.15, 1],
                      outputRange: [0, 1, 0.9],
                    }),
                  },
                ]}
              />
            ))}
            <View style={styles.celebrationCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <Text style={styles.celebrationEmoji}>🎉</Text>
              <Text style={styles.celebrationTitle}>Randevunuz tamamlandı</Text>
              <Text style={styles.celebrationSubtitle}>
                Değerlendirmeniz gönderildi
              </Text>
              <TouchableOpacity
                style={styles.celebrationActionBtn}
                onPress={() => setRatingSuccessVisible(false)}
              >
                <Text style={styles.celebrationActionText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
        <FeedbackHost />
        <GlobalRoomSessionLayer hasTopBanner={isOffline || Boolean(foregroundBanner)} />
      </GestureHandlerRootView>
      </StoryPublicationProvider>
    </>
  );
}

function GlobalRoomSessionLayer({ hasTopBanner }: { hasTopBanner: boolean }) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigationContainerRef();
  // Gölge sohbet (anonim eşleşme) iOS'ta üründen çıkarıldı.
  const shadowMatchDisabled = Platform.OS === "ios";
  const {
    hydrationDone,
    pendingJoinRequest,
    activeRoomSession,
    cancelPendingJoinRequest,
    clearPendingJoinRequest,
    openActiveRoomSession,
    expandRoomSession,
    handleRoomScreenChange,
  } = useRoomSession();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const { shadowMatch, cancelShadowMatch } = useShadowMatch();
  const [shadowElapsedSeconds, setShadowElapsedSeconds] = useState(0);

  useEffect(() => {
    let previousRouteKey = navigation.isReady() ? navigation.getCurrentRoute()?.key : undefined;
    return navigation.addListener("state", () => {
      const route = navigation.getCurrentRoute();
      if (!route || route.key === previousRouteKey) return;
      const hadRoute = Boolean(previousRouteKey);
      previousRouteKey = route.key;
      if (hadRoute) handleRoomScreenChange(route.name);
    });
  }, [navigation, handleRoomScreenChange]);

  useEffect(() => {
    if (!pendingJoinRequest?.requestedAt) return;
    const tick = () => {
      const started = new Date(pendingJoinRequest.requestedAt).getTime();
      if (Number.isNaN(started)) return;
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - started) / 1000)));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [pendingJoinRequest?.requestedAt]);

  useEffect(() => {
    if (shadowMatch.status !== "searching" || !shadowMatch.startedAt) return;
    const tick = () => {
      const started = new Date(shadowMatch.startedAt).getTime();
      if (Number.isNaN(started)) return;
      setShadowElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - started) / 1000)),
      );
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [shadowMatch.startedAt, shadowMatch.status]);

  if (!hydrationDone) {
    return <View style={styles.bootSplash} />;
  }

  const waitMinutes = Math.floor(elapsedSeconds / 60);
  const waitSeconds = elapsedSeconds % 60;
  const waitText = `${String(waitMinutes).padStart(2, "0")}:${String(waitSeconds).padStart(2, "0")}`;
  const shadowWaitMinutes = Math.floor(shadowElapsedSeconds / 60);
  const shadowWaitSeconds = shadowElapsedSeconds % 60;
  const shadowWaitText = `${String(shadowWaitMinutes).padStart(2, "0")}:${String(shadowWaitSeconds).padStart(2, "0")}`;
  const shadowPillOffset = pendingJoinRequest ? 122 : 58;
  const shadowSearching = !shadowMatchDisabled && shadowMatch.status === "searching";
  const miniBarOffset = Math.max(
    hasTopBanner ? 72 : 8,
    shadowSearching ? shadowPillOffset + 64 : pendingJoinRequest ? 66 : 8,
  );

  return (
    <>
      {shadowSearching ? (
        <View
          style={[
            styles.roomWaitPillWrap,
            { top: Math.max(insets.top, 10) + shadowPillOffset },
          ]}
          pointerEvents="box-none"
        >
          <Pressable style={[styles.roomWaitPill, styles.shadowWaitPill]}>
            <View style={styles.roomWaitPillRow}>
              <View style={styles.roomWaitPillCopy}>
                <Text style={styles.roomWaitPillTitle} numberOfLines={1}>
                  Gölge sohbet eşleşmesi aranıyor
                </Text>
                <Text style={styles.roomWaitPillBody} numberOfLines={1}>
                  {shadowMatch.statusText
                    ? `${shadowMatch.statusText} • ${shadowWaitText}`
                    : `Bekleme süresi ${shadowWaitText}`}
                </Text>
              </View>
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  cancelShadowMatch().catch(() => {});
                }}
                style={styles.roomWaitPillClose}
              >
                <Ionicons name="close" size={16} color="#fff" />
              </Pressable>
            </View>
          </Pressable>
        </View>
      ) : null}

      {pendingJoinRequest ? (
        <View
          style={[
            styles.roomWaitPillWrap,
            { top: Math.max(insets.top, 10) + 58 },
          ]}
          pointerEvents="box-none"
        >
          <Pressable
            onPress={() => {
              if (pendingJoinRequest.status === "rejected") {
                clearPendingJoinRequest().catch(() => {});
              } else if (pendingJoinRequest.status === "approved") {
                openActiveRoomSession({
                  roomId: pendingJoinRequest.roomId,
                  roomTitle: pendingJoinRequest.roomTitle,
                  minimized: false,
                  params: pendingJoinRequest.joinParams || {
                    roomId: pendingJoinRequest.roomId,
                    username: pendingJoinRequest.username,
                    isAnonim: pendingJoinRequest.isAnonim ? 1 : 0,
                    isAdmin: 0,
                    profileImage: pendingJoinRequest.profileImage || "",
                  },
                }).catch(() => {});
              }
            }}
            style={[
              styles.roomWaitPill,
              pendingJoinRequest.status === "approved"
                ? styles.roomWaitPillApproved
                : pendingJoinRequest.status === "rejected"
                  ? styles.roomWaitPillRejected
                  : null,
            ]}
          >
            <View style={styles.roomWaitPillRow}>
              <View style={styles.roomWaitPillCopy}>
                <Text style={styles.roomWaitPillTitle} numberOfLines={1}>
                  {pendingJoinRequest.status === "approved"
                    ? `${pendingJoinRequest.roomTitle || "Oda"} hazır`
                    : pendingJoinRequest.status === "rejected"
                      ? "Katılım isteği reddedildi"
                      : `${pendingJoinRequest.roomTitle || "Oda"} için bekliyorsun`}
                </Text>
                <Text style={styles.roomWaitPillBody} numberOfLines={1}>
                  {pendingJoinRequest.status === "approved"
                    ? "Katılmak için dokun"
                    : pendingJoinRequest.status === "rejected"
                      ? "Kapatmak için dokun"
                      : `Bekleme süresi ${waitText}`}
                </Text>
              </View>
              {pendingJoinRequest.status === "pending" ? (
                <Pressable
                  onPress={(event) => {
                    event.stopPropagation();
                    cancelPendingJoinRequest().catch(() => {});
                  }}
                  style={styles.roomWaitPillClose}
                >
                  <Ionicons name="close" size={16} color="#fff" />
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        </View>
      ) : null}

      {activeRoomSession ? (
        <>
          <View
            pointerEvents={activeRoomSession.minimized ? "none" : "auto"}
            accessibilityElementsHidden={activeRoomSession.minimized}
            importantForAccessibility={activeRoomSession.minimized ? "no-hide-descendants" : "auto"}
            style={[
              StyleSheet.absoluteFill,
              styles.liveRoomOverlay,
              activeRoomSession.minimized ? styles.liveRoomOverlayHidden : null,
            ]}
          >
            <ModalSuspendedContext.Provider value={activeRoomSession.minimized}>
              <LiveRoomExperience key={activeRoomSession.roomId} item={activeRoomSession.params} embedded />
            </ModalSuspendedContext.Provider>
          </View>

          {activeRoomSession.minimized ? (
            <View
              pointerEvents="box-none"
              style={[styles.liveRoomMiniBarWrap, { bottom: Math.max(insets.bottom || 0, 8) + 78 }]}
            >
              <Pressable
                onPress={expandRoomSession}
                accessibilityRole="button"
                accessibilityLabel="Sohbet odasına dön"
                style={styles.liveRoomMiniBar}
              >
                <View style={styles.liveRoomMiniDot} />
                <Text style={styles.liveRoomMiniTitle} numberOfLines={1}>
                  {activeRoomSession.roomTitle || "Canlı oda açık"}
                </Text>
                <Ionicons name="chevron-up" size={18} color="#0F172A" />
              </Pressable>
            </View>
          ) : null}
        </>
      ) : null}

    </>
  );
}

const styles = StyleSheet.create({
  bootSplash: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  offlineBannerWrap: {
    position: "absolute",
    left: 14,
    right: 14,
    zIndex: 1500,
    alignItems: "center",
  },
  offlineBanner: {
    maxWidth: "100%",
    flexWrap: "wrap",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#1F2937",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 10,
  },
  offlineBannerText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  foregroundBannerWrap: {
    position: "absolute",
    left: 14,
    right: 14,
    zIndex: 999,
  },
  foregroundBanner: {
    backgroundColor: "#A34A38",
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 10,
  },
  foregroundBannerTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
  foregroundBannerBody: {
    marginTop: 4,
    color: "rgba(255,255,255,0.92)",
    fontSize: 13,
    lineHeight: 18,
  },
  plannedPromptOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1200,
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0, backgroundColor: "rgba(15,23,42,0.28)",
  },
  plannedPromptBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "transparent",
  },
  plannedPromptCard: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 0,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 22,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0,
    shadowRadius: 22,
    elevation: 0,

    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingBottom: 36, marginBottom: 0,
  },
  plannedPromptTitle: {
    color: "#1F2937",
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  plannedPromptBody: {
    marginTop: 10,
    color: "#6B7280",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
  },
  plannedPromptActions: {
    marginTop: 18,
    flexDirection: "row",
    gap: 12,
  },
  plannedPromptCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#F3E8E4",
    alignItems: "center",
    justifyContent: "center",
  },
  plannedPromptCancelText: {
    color: "#8B5B52",
    fontSize: 15,
    fontWeight: "700",
  },
  plannedPromptJoinBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#A34A38",
    alignItems: "center",
    justifyContent: "center",
  },
  plannedPromptJoinText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
  roomClosedIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    backgroundColor: "#FFF1EB",
    marginBottom: 14,
  },
  roomClosedActionWrap: {
    marginTop: 18,
  },
  celebrationOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    padding: 0,

    paddingHorizontal: 0, paddingBottom: 0,
  },
  confettiPiece: {
    position: "absolute",
    top: 90,
    width: 10,
    height: 42,
    borderRadius: 999,
  },
  celebrationCard: {
    width: "100%",
    maxWidth: 560,
    borderRadius: 0,
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0,
    shadowRadius: 22,
    elevation: 0,

    maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, marginBottom: 0,
  },
  celebrationEmoji: {
    fontSize: 40,
    marginBottom: 10,
  },
  celebrationTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#2f1d1a",
    textAlign: "center",
  },
  celebrationSubtitle: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "600",
    color: "#6B7280",
    textAlign: "center",
  },
  celebrationActionBtn: {
    marginTop: 20,
    minWidth: 120,
    borderRadius: 16,
    backgroundColor: "#A34A38",
    paddingHorizontal: 20,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  celebrationActionText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
  roomWaitPillWrap: {
    position: "absolute",
    left: 14,
    right: 14,
    zIndex: 998,
  },
  roomWaitPill: {
    backgroundColor: "#1F2937",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 9,
  },
  roomWaitPillRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  roomWaitPillCopy: {
    flex: 1,
    paddingRight: 10,
  },
  roomWaitPillApproved: {
    backgroundColor: "#166534",
  },
  roomWaitPillRejected: {
    backgroundColor: "#991B1B",
  },
  shadowWaitPill: {
    backgroundColor: "#312E81",
  },
  roomWaitPillTitle: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  roomWaitPillBody: {
    marginTop: 2,
    color: "rgba(255,255,255,0.88)",
    fontSize: 12,
    fontWeight: "600",
  },
  roomWaitPillClose: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  liveRoomOverlay: {
    zIndex: 1002,
    backgroundColor: "#fff",
  },
  liveRoomOverlayHidden: {
    opacity: 0,
  },
  liveRoomMiniBarWrap: {
    position: "absolute",
    left: 14,
    right: 104,
    zIndex: 1003,
    alignItems: "center",
  },
  liveRoomMiniBar: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#EBDDD8",
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 7,
  },
  liveRoomMiniDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#22C55E",
    marginRight: 10,
  },
  liveRoomMiniTitle: {
    flex: 1,
    color: "#0F172A",
    fontSize: 14,
    fontWeight: "800",
  },
});
