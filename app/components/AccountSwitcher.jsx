import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import SnakeLoader from "./SnakeLoader";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import { listAccounts } from "../src/services/accountSessions";
import { switchAccount } from "../src/services/authService";
import AvatarWithFallback from "./AvatarWithFallback";
import MenuBottomSheet from "./MenuBottomSheet";

const PRIMARY = "#A34A38";

export default function AccountSwitcher({ onClose, onOpenProfile }) {
  const [accounts, setAccounts] = useState(null);
  const [pendingId, setPendingId] = useState(null);
  const [error, setError] = useState("");
  const switching = useRef(false);

  useEffect(() => {
    let mounted = true;
    listAccounts()
      .then(items => { if (mounted) setAccounts(items); })
      .catch(() => {
        if (mounted) {
          setError("Hesaplar yüklenemedi.");
          setAccounts([]);
        }
      });
    return () => { mounted = false; };
  }, []);

  function openLogin(account) {
    onClose();
    router.push({ pathname: "/login", params: {
      add_account: "1", ...(account?.username ? { account_username: account.username } : {}),
    } });
  }

  async function choose(account) {
    if (switching.current) return;
    if (account.active) {
      onClose();
      onOpenProfile();
      return;
    }
    switching.current = true;
    setPendingId(account.id);
    setError("");
    try {
      await switchAccount(account.id);
      onClose();
    } catch (failure) {
      if (failure?.code === "ACCOUNT_REAUTH_REQUIRED") openLogin(account);
      else setError(failure?.code === "ACCOUNT_STORAGE_UNAVAILABLE"
        ? failure.message : "Hesap değiştirilemedi. Bağlantını kontrol edip tekrar dene.");
    } finally {
      switching.current = false;
      setPendingId(null);
    }
  }

  return (
    <MenuBottomSheet visible title="Hesap değiştir" onClose={() => { if (!switching.current) onClose(); }}>
      {accounts === null && <SnakeLoader style={styles.loading} />}
      {accounts?.map(account => (
        <Pressable
          key={account.id}
          accessibilityRole="button"
          accessibilityLabel={account.active ? `${account.name}, aktif hesap, profili aç` : `${account.name} hesabına geç`}
          disabled={pendingId !== null}
          onPress={() => void choose(account)}
          style={({ pressed }) => [styles.row, account.active && styles.activeRow, pressed && styles.pressed]}
        >
          <AvatarWithFallback uri={resolveMediaUrl(account.avatar_url)} label={account.name} style={styles.avatar} fallbackStyle={styles.fallback} />
          <View style={styles.identity}>
            <Text numberOfLines={1} style={styles.name}>{account.name}</Text>
            {account.username ? <Text numberOfLines={1} style={styles.username}>@{account.username}</Text> : null}
          </View>
          {pendingId === account.id ? <ActivityIndicator size="small" color={PRIMARY} /> : account.active &&
            <Ionicons name="checkmark-circle" size={22} color={PRIMARY} />}
        </Pressable>
      ))}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={pendingId !== null}
        onPress={() => openLogin()}
        style={({ pressed }) => [styles.row, styles.addRow, pressed && styles.pressed]}
      >
        <View style={styles.addIcon}><Ionicons name="add" size={22} color={PRIMARY} /></View>
        <Text style={styles.addText}>Hesap ekle</Text>
      </Pressable>
    </MenuBottomSheet>
  );
}

const styles = StyleSheet.create({
  loading: { minHeight: 56 },
  row: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, marginBottom: 4 },
  activeRow: { backgroundColor: "#FBF0EA" },
  pressed: { opacity: 0.72 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  fallback: { backgroundColor: "#F4E3DB" },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 15, fontWeight: "700", color: "#202531" },
  username: { fontSize: 12, color: "#68707C" },
  addRow: { marginTop: 6 },
  addIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#F7E7E0" },
  addText: { fontSize: 15, fontWeight: "700", color: PRIMARY },
  error: { color: "#A33D31", fontSize: 13, paddingHorizontal: 12, marginTop: 6 },
});
