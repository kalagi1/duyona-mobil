import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Keyboard, Platform, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import Modal from "./AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { floatingNavigationLayout } from "../src/lib/floatingNavigationLayout";
const PRIMARY = "#A34A38";
const FAB_MENU_ITEMS = [{
  icon: "images-outline",
  label: "Gönderi Oluştur",
  subtitle: "Fikrini paylaş",
  route: "/post/gonderi",
  color: "#7356C8"
}, {
  icon: "chatbubble-ellipses-outline",
  label: "Düşünce Paylaş",
  subtitle: "İçinden geçenleri yaz",
  route: "/post/dusunce",
  color: "#3D83B8"
}, {
  icon: "mic-outline",
  label: "Ses Paylaş",
  subtitle: "Sesinle anlat",
  route: "/post/ses",
  color: "#288F8A"
}, {
  icon: "videocam-outline",
  label: "Video Paylaş",
  subtitle: "Kısa bir video yükle",
  route: "/post/video",
  color: "#E11D48"
}, {
  icon: "leaf-outline",
  label: "Şiir Paylaş",
  subtitle: "Duygularını dizelere dök",
  route: "/post/siir",
  color: "#B78325"
}, {
  icon: "book-outline",
  label: "Kitap Notu",
  subtitle: "Okuduklarını paylaş",
  route: "/post/kitap",
  color: "#CB2C1C"
}];
export default function GlobalCreateButton({
  requireAuth = false,
  hasBottomBar = false
}) {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const {
    width
  } = useWindowDimensions();
  const [authenticated, setAuthenticated] = useState(!requireAuth);
  const [keyboardVisible, setKeyboardVisible] = useState(Keyboard.isVisible());
  const [open, setOpen] = useState(false);
  const {
    buttonBottom: bottom, buttonSize = 56, buttonRight = 16
  } = floatingNavigationLayout({
    width,
    bottomInset: insets.bottom,
    platform: Platform.OS,
    hasBottomBar
  });
  useEffect(() => {
    if (!requireAuth) return;
    let cancelled = false;
    const checkSession = async () => {
      const token = (await AsyncStorage.getItem("access_token")) || (await AsyncStorage.getItem("token"));
      if (!cancelled) setAuthenticated(Boolean(token));
    };
    checkSession().catch(() => {
      if (!cancelled) setAuthenticated(false);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, requireAuth]);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const close = route => {
    setOpen(false);
    if (route) router.push(route);
  };
  if (!authenticated || keyboardVisible || /^\/(login|register|story)(\/|$)/.test(pathname)) return null;

  return <>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Paylaşım oluştur" activeOpacity={0.8} style={[styles.button, {
      bottom, width:buttonSize,height:buttonSize,borderRadius:buttonSize/2,right:buttonRight
    }]} onPress={() => setOpen(true)}>
        <MaterialIcons name="add" size={29} color="#FFFFFF" />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => close()}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityRole="button" accessibilityLabel="Paylaşım menüsünü kapat" />
          <ScrollView style={[styles.menuPanel, {
          width: Math.min(width - 32, 304),
          top: insets.top + 12,
          bottom: bottom + buttonSize + 12
        }]} contentContainerStyle={styles.menuList} showsVerticalScrollIndicator={false}>
            {/* Kaydırma alanı arka planı örtüyor; kartların arası ve üstü de menüyü kapatsın. */}
            <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessible={false} importantForAccessibility="no" />
            {FAB_MENU_ITEMS.map(item => <TouchableOpacity key={item.route} accessibilityRole="button" accessibilityLabel={item.label} accessibilityHint={item.subtitle} activeOpacity={0.78} style={styles.menuItem} onPress={() => close(item.route)}>
                <View style={styles.iconTile}><Ionicons name={item.icon} size={22} color={PRIMARY} /></View>
                <View style={styles.itemCopy}>
                  <Text style={styles.label}>{item.label}</Text>
                  <Text style={styles.subtitle}>{item.subtitle}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#C0AAA2" />
              </TouchableOpacity>)}
          </ScrollView>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Paylaşım menüsünü kapat" activeOpacity={0.8} style={[styles.button, {
          bottom, width:buttonSize,height:buttonSize,borderRadius:buttonSize/2,right:buttonRight
        }]} onPress={() => close()}>
            <Ionicons name="close" size={27} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </Modal>
    </>;
}
const styles = StyleSheet.create({
  button: {
    position: "absolute",
    right: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: PRIMARY,
    shadowOpacity: 0.16,
    shadowRadius: 7,
    shadowOffset: {
      width: 0,
      height: 3
    },
    elevation: 5,
    zIndex: 1001
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(39, 27, 23, 0.22)"
  },
  menuPanel: {
    position: "absolute",
    right: 12
  },
  menuList: {
    flexGrow: 1,
    justifyContent: "flex-end",
    gap: 8,
    padding: 4
  },
  menuItem: {
    minHeight: 66,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
    backgroundColor: "#FFFCFA",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#EFE1DC",
    shadowColor: "#43251C",
    shadowOffset: {
      width: 0,
      height: 3
    },
    shadowRadius: 5,
    shadowOpacity: 0.06,
    elevation: 2
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "#F7EAE4",
    borderWidth: 1,
    borderColor: "#F0DCD3",
    alignItems: "center",
    justifyContent: "center"
  },
  itemCopy: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start"
  },
  label: {
    color: "#352722",
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "700",
    textAlign: "left"
  },
  subtitle: {
    marginTop: 2,
    color: "#8B7770",
    fontSize: 11,
    lineHeight: 16,
    textAlign: "left"
  }
});
