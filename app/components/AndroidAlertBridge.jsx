import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#A34A38";
const DUYONA_LOGO = require("../../assets/images/duyona-logo.png");

const buildButtons = (buttons = []) => {
  if (Array.isArray(buttons) && buttons.length > 0) {
    return buttons.map((button, index) => ({
      text: String(button?.text || (index === 0 ? "Tamam" : `Seçenek ${index + 1}`)),
      style: button?.style || "default",
      onPress: typeof button?.onPress === "function" ? button.onPress : null,
    }));
  }

  return [{ text: "Tamam", style: "default", onPress: null }];
};

const getIconName = (title = "", message = "", buttons = []) => {
  const normalizedTitle = String(title || "").toLocaleLowerCase("tr-TR");
  const normalizedMessage = String(message || "").toLocaleLowerCase("tr-TR");
  const haystack = `${normalizedTitle} ${normalizedMessage}`;

  if (buttons.some((button) => button?.style === "destructive")) {
    return "warning";
  }
  if (normalizedTitle.includes("başar") || normalizedTitle.includes("kayded")) {
    return "checkmark-circle";
  }
  if (normalizedTitle.includes("hata") || normalizedTitle.includes("uyarı")) {
    return "alert-circle";
  }
  if (normalizedTitle.includes("izin") || normalizedTitle.includes("erişim")) {
    return "lock-closed";
  }
  if (
    normalizedTitle.includes("seans") ||
    normalizedTitle.includes("randevu") ||
    normalizedTitle.includes("teklif")
  ) {
    return "calendar";
  }
  if (
    haystack.includes("duyona.com") ||
    haystack.includes("web sitesi") ||
    haystack.includes("siteye") ||
    haystack.includes("tarayıcı")
  ) {
    return "open-outline";
  }

  return "information-circle";
};

export default function AndroidAlertBridge() {
  const insets = useSafeAreaInsets();
  const originalAlertRef = useRef(Alert.alert.bind(Alert));
  const originalPromptRef = useRef(Alert.prompt ? Alert.prompt.bind(Alert) : null);
  const activeAlertRef = useRef(null);
  const queueRef = useRef([]);
  const [activeAlert, setActiveAlert] = useState(null);

  const showNextAlert = useCallback(() => {
    if (activeAlertRef.current || queueRef.current.length === 0) return;

    const nextAlert = queueRef.current.shift();
    activeAlertRef.current = nextAlert;
    setActiveAlert(nextAlert);
  }, []);

  const enqueueAlert = useCallback(
    (title, message, buttons, options) => {
      const payload = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: title == null ? "Uyarı" : String(title),
        message: message == null ? "" : String(message),
        buttons: buildButtons(buttons),
        options: options || {},
      };

      queueRef.current.push(payload);
      showNextAlert();
    },
    [showNextAlert]
  );

  const dismissActiveAlert = useCallback(
    (pressedButton = null, { triggerOnDismiss = false } = {}) => {
      const currentAlert = activeAlertRef.current;
      if (!currentAlert) return;

      activeAlertRef.current = null;
      setActiveAlert(null);

      setTimeout(() => {
        if (pressedButton?.onPress) {
          pressedButton.onPress();
        }
        if (triggerOnDismiss && typeof currentAlert.options?.onDismiss === "function") {
          currentAlert.options.onDismiss();
        }
        showNextAlert();
      }, 10);
    },
    [showNextAlert]
  );

  useEffect(() => {
    if (Platform.OS !== "android") return undefined;

    const originalAlert = originalAlertRef.current;
    const originalPrompt = originalPromptRef.current;

    Alert.alert = (title, message, buttons, options) => {
      enqueueAlert(title, message, buttons, options);
    };

    return () => {
      Alert.alert = originalAlert;
      if (originalPrompt) {
        Alert.prompt = originalPrompt;
      }
    };
  }, [enqueueAlert]);

  const customIcon = activeAlert?.options?.icon;
  const iconName = useMemo(
    () =>
      typeof customIcon === "string" && customIcon !== "logo"
        ? customIcon
        : getIconName(
            activeAlert?.title,
            activeAlert?.message,
            activeAlert?.buttons || [],
          ),
    [activeAlert, customIcon],
  );

  if (Platform.OS !== "android" || !activeAlert) {
    return null;
  }

  const canDismiss = Boolean(activeAlert.options?.cancelable);

  return (
    <Modal
      transparent
      animationType="fade"
      visible
      onRequestClose={() => {
        if (canDismiss) {
          dismissActiveAlert(null, { triggerOnDismiss: true });
        }
      }}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (canDismiss) {
              dismissActiveAlert(null, { triggerOnDismiss: true });
            }
          }}
        />

        <View
          style={[
            styles.card,
            {
              marginTop: Math.max(insets.top, 20),
              marginBottom: Math.max(insets.bottom, 20),
            },
          ]}
        >
          <View style={styles.iconCircle}>
            {customIcon === "logo" ? (
              <Image
                source={DUYONA_LOGO}
                resizeMode="contain"
                style={styles.iconLogo}
              />
            ) : (
              <Ionicons name={iconName} size={22} color="#fff" />
            )}
          </View>

          {activeAlert.title ? <Text style={styles.title}>{activeAlert.title}</Text> : null}
          {activeAlert.message ? <Text style={styles.message}>{activeAlert.message}</Text> : null}

          <View style={styles.buttonStack}>
            {activeAlert.buttons.map((button, index) => {
              const isDestructive = button.style === "destructive";
              const isCancel = button.style === "cancel";
              const isPrimary =
                !isDestructive &&
                !isCancel &&
                index === activeAlert.buttons.length - 1;

              return (
                <TouchableOpacity
                  key={`${activeAlert.id}-${button.text}-${index}`}
                  style={[
                    styles.button,
                    isPrimary && styles.primaryButton,
                    !isPrimary && !isCancel && styles.secondaryButton,
                    isCancel && styles.ghostButton,
                    isDestructive && styles.destructiveButton,
                  ]}
                  onPress={() => dismissActiveAlert(button)}
                  activeOpacity={0.9}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      isPrimary && styles.primaryButtonText,
                      !isPrimary && !isCancel && styles.secondaryButtonText,
                      isCancel && styles.ghostButtonText,
                      isDestructive && styles.destructiveButtonText,
                    ]}
                  >
                    {button.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.42)",
    paddingHorizontal: 24,
    justifyContent: "center",
  },
  card: {
    width: "100%",
    maxWidth: 360,
    alignSelf: "center",
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 16,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 14,
  },
  iconLogo: {
    width: 26,
    height: 17,
    tintColor: "#FFFFFF",
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: "#2F1B14",
    textAlign: "center",
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    color: "#6B4A3F",
    textAlign: "center",
  },
  buttonStack: {
    marginTop: 20,
    gap: 10,
  },
  button: {
    minHeight: 48,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryButton: {
    backgroundColor: PRIMARY,
  },
  primaryButtonText: {
    color: "#FFFFFF",
  },
  secondaryButton: {
    backgroundColor: "#FFF3EE",
  },
  secondaryButtonText: {
    color: PRIMARY,
  },
  ghostButton: {
    backgroundColor: "#F8F4F1",
  },
  ghostButtonText: {
    color: "#8C6A5B",
  },
  destructiveButton: {
    backgroundColor: "#FFF1F1",
  },
  destructiveButtonText: {
    color: "#D14343",
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
  },
});
