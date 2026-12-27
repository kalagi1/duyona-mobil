import { formFieldStyle } from "../src/theme/formInput";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { messageUserAvatar } from "../src/lib/messageAvatar";
import SearchInput from "../components/SearchInput";
import AppHeader from "../components/AppHeader";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { Alert } from "../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import apiClient from "../src/lib/apiClient";
import { fetchCurrentUser, fetchFollowingUsers } from "../src/services/directMessages";

export default function CreateGroup() {
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);
  const load = async () => {
    setLoading(true); setFailed(false);
    try {
      const me = await fetchCurrentUser();
      const list = await fetchFollowingUsers(me.id);
      setUsers(list.filter(u => String(u.id) !== String(me.id)));
    } catch { setFailed(true); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);
  const create = async () => {
    if (lock.current || !name.trim() || selected.length < 2) return;
    lock.current = true; setBusy(true);
    try {
      const { data } = await apiClient.post("/messages/groups", { name: name.trim(), user_ids: selected.map(Number) });
      router.replace({ pathname: "/messages/chat", params: { conversationId: String(data.id), targetName: data.name, isGroup: "1" } });
    } catch (error) {
      Alert.alert("Grup oluşturulamadı", error?.response?.data?.message || "Bağlantını kontrol edip tekrar dene.");
    } finally { lock.current = false; setBusy(false); }
  };
  return <SafeAreaView edges={["top", "left", "right"]} style={s.safe}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <AppHeader title="Yeni grup" showBack onBackPress={() => router.back()} />
      <View style={s.fields}>
        <Text style={s.label}>Grup adı</Text>
        <TextInput accessibilityLabel="Grup adı" value={name} onChangeText={setName} maxLength={80} placeholder="Grubuna bir isim ver" style={formFieldStyle(s.input, false)} />
        <Text style={s.label}>Kişiler · {selected.length} seçildi</Text>
        <SearchInput accessibilityLabel="Kişi ara" value={search} onChangeText={setSearch} placeholder="Takip ettiklerin arasında ara" />
        <Text style={s.hint}>En az 2, en fazla 49 kişi seçebilirsin.</Text>
      </View>
      {loading ? <SnakeLoader /> : failed ? <TouchableOpacity onPress={load} style={s.fields}><Text>Kişiler yüklenemedi. Tekrar dene.</Text></TouchableOpacity> :
        <FlatList keyboardShouldPersistTaps="handled"
          data={users.filter(u => (u.name + " " + (u.username || "")).toLocaleLowerCase("tr").includes(search.toLocaleLowerCase("tr")))}
          keyExtractor={u => String(u.id)}
          ListEmptyComponent={<Text style={s.hint}>Seçilebilecek kişi bulunamadı.</Text>}
          renderItem={({ item }) => {
            const checked = selected.includes(String(item.id));
            return <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked }} disabled={busy} style={s.person} onPress={() => setSelected(prev => checked ? prev.filter(id => id !== String(item.id)) : prev.length < 49 ? [...prev, String(item.id)] : prev)}>
              <AvatarWithFallback uri={messageUserAvatar(item)} label={item.name} style={s.avatar} />
              <View style={{ flex: 1 }}><Text style={s.name}>{item.name}</Text><Text style={s.hint}>@{item.username || item.name}</Text></View>
              <Ionicons name={checked ? "checkmark-circle" : "ellipse-outline"} size={26} color={checked ? "#A34A38" : "#CDC6C3"} />
            </TouchableOpacity>;
          }} />}
      <TouchableOpacity accessibilityRole="button" disabled={busy || !name.trim() || selected.length < 2} onPress={create} style={[s.create, (busy || !name.trim() || selected.length < 2) && { opacity: 0.45 }]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.createText}>Grubu oluştur</Text>}
      </TouchableOpacity>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },
  header: { flexDirection: "row", alignItems: "center", padding: 12, gap: 10 },
  icon: { ...HEADER_BUTTON_SHAPE,  }, title: { fontSize: 19, fontWeight: "700", color: "#29252A" },
  fields: { paddingHorizontal: 20, gap: 10, paddingBottom: 16 },
  label: { fontSize: 13, fontWeight: "700", color: "#64544E" },
  input: { borderRadius: 14, backgroundColor: "#FAF7F5", padding: 14, fontSize: 15, color: "#29252A" },
  hint: { color: "#8E827D", fontSize: 12, paddingTop: 3 },
  person: { paddingVertical: 12, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#F7E9E3", alignItems: "center", justifyContent: "center" },
  name: { fontSize: 15, fontWeight: "600" },
  create: { margin: 20, backgroundColor: "#A34A38", padding: 16, alignItems: "center", borderRadius: 18 },
  createText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
