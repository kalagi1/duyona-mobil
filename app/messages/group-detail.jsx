import { formFieldStyle } from "../src/theme/formInput";
import { messageUserAvatar } from "../src/lib/messageAvatar";
import SearchInput from "../components/SearchInput";
import AppHeader from "../components/AppHeader";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import apiClient from "../src/lib/apiClient";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import { optimizeImageForUpload } from "../src/lib/optimizeImageUpload";
import { fileToBase64DataUri } from "../src/lib/mediaUpload";
import { fetchCurrentUser, fetchFollowingUsers } from "../src/services/directMessages";
import AvatarWithFallback from "../components/AvatarWithFallback";

const PRIMARY = "#A34A38";
export default function GroupDetail() {
  const { conversationId } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const base = `/messages/groups/${conversationId}`;
  const [group, setGroup] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState("");
  const [loadingPeople, setLoadingPeople] = useState(false);
  const [peopleError, setPeopleError] = useState("");
  const lock = useRef(false);
  const load = async () => {
    setError("");
    try { const { data } = await apiClient.get(base); setGroup(data); }
    catch (e) { setError(e?.response?.data?.message || "Grup bilgileri yüklenemedi."); }
  };
  useEffect(() => { load(); }, [conversationId]);
  const mutate = async (operation) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await operation(); }
    catch (e) { Alert.alert("İşlem tamamlanamadı", e?.response?.data?.message || "Lütfen tekrar dene."); }
    finally { lock.current = false; setBusy(false); }
  };
  const changePhoto = () => mutate(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert("İzin gerekli", "Fotoğraf değiştirmek için galeri izni ver."); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
    if (result.canceled || !result.assets?.[0]) return;
    const image = await optimizeImageForUpload(result.assets[0], "group");
    const image_base64 = await fileToBase64DataUri(image.uri, image.name, image.type);
    const { data } = await apiClient.put(`${base}/photo`, { image_base64 });
    setGroup(prev => ({ ...prev, avatar_url: data.avatar_url || data.participant?.avatar_url }));
  });
  const loadPeople = async () => {
    setLoadingPeople(true); setPeopleError("");
    try {
      const me = await fetchCurrentUser();
      const users = await fetchFollowingUsers(me.id);
      const ids = new Set(group.members.map(m => String(m.id)));
      setCandidates(users.filter(u => !ids.has(String(u.id)) && String(u.id) !== String(me.id)));
    } catch { setPeopleError("Kişiler yüklenemedi. Tekrar dene."); }
    finally { setLoadingPeople(false); }
  };
  const openPeople = () => { setSelected([]); setSearch(""); setAdding(true); loadPeople(); };
  const remove = member => Alert.alert("Gruptan çıkar", `${member.name} gruptan çıkarılsın mı?`, [
    { text: "Vazgeç", style: "cancel" },
    { text: "Çıkar", style: "destructive", onPress: () => mutate(async () => {
      const { data } = await apiClient.delete(`${base}/members/${member.id}`); setGroup(data);
    }) },
  ]);
  const personAvatar = messageUserAvatar;
  return <SafeAreaView edges={["top", "left", "right"]} style={s.safe}>
    <AppHeader title="Grup bilgisi" showBack onBackPress={() => router.back()} rightContent={<>{busy && <ActivityIndicator color={PRIMARY} />}</>} />
    {error ? <TouchableOpacity onPress={load} style={s.section}><Text>{error} Tekrar dene.</Text></TouchableOpacity> : !group ? <SnakeLoader /> :
      <ScrollView
        style={s.detailsScroll}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 16 }}
        showsVerticalScrollIndicator
        accessibilityLabel={`Grup bilgileri, ${group.members.length} katılımcı`}
      >
        <View style={s.hero}>
          <TouchableOpacity disabled={busy} onPress={changePhoto} accessibilityLabel="Grup fotoğrafını değiştir">
            <AvatarWithFallback uri={resolveMediaUrl(group.avatar_url)} label={group.name} style={s.photo} />
            <View style={s.camera}><Ionicons name="camera" size={20} color="#fff" /></View>
          </TouchableOpacity>
          <Text style={s.groupName}>{group.name}</Text>
          <Text style={s.muted}>Grup · {group.members.length} kişi</Text>
          <TouchableOpacity disabled={busy} onPress={() => { setName(group.name); setDescription(group.description || ""); setEditing(true); }} style={s.editButton}>
            <Ionicons name="create-outline" size={18} color={PRIMARY} /><Text style={s.link}>Grubu düzenle</Text>
          </TouchableOpacity>
        </View>
        <View style={s.section}><Text style={s.label}>Açıklama</Text><Text style={s.description}>{group.description || "Henüz grup açıklaması eklenmedi."}</Text></View>
        <View style={s.section}>
          <Text style={s.label}>Katılımcılar · {group.members.length} kişi</Text>
          {group.can_manage_members && <TouchableOpacity disabled={busy || group.members.length >= 50} style={s.addRow} onPress={openPeople}><Ionicons name="person-add-outline" size={22} color={PRIMARY} /><Text style={s.link}>Kişi ekle</Text></TouchableOpacity>}
          {group.members.map(member => <View key={member.id} style={s.person}>
            <TouchableOpacity style={s.personProfile} accessibilityRole="button" accessibilityLabel={`${member.name} profilini aç`} onPress={() => router.push({ pathname: "/appointment/detail", params: { id: String(member.id), name: member.name, role: member.role || "user", avatar_url: member.avatar_url || "", profile_image: member.profile_image || "" } })}>
              <AvatarWithFallback uri={personAvatar(member)} label={member.name} style={s.avatar} />
              <View style={{ flex: 1 }}><Text style={s.personName}>{member.name}</Text>{member.username ? <Text style={s.muted}>@{member.username}</Text> : null}</View>
            </TouchableOpacity>
            {member.is_admin ? <Text style={s.badge}>Yönetici</Text> : group.can_manage_members ? <TouchableOpacity disabled={busy} onPress={() => remove(member)} style={s.icon} accessibilityLabel={`${member.name} kişisini gruptan çıkar`}><Ionicons name="person-remove-outline" size={20} color="#B42318" /></TouchableOpacity> : null}
          </View>)}
        </View>
      </ScrollView>}
    <Modal visible={editing || adding} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { if (!busy) { setEditing(false); setAdding(false); } }}>
      <SafeAreaProvider><SafeAreaView style={s.safe}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <AppHeader title={editing ? "Grubu düzenle" : "Kişi ekle"} showBack onBackPress={() => { setEditing(false); setAdding(false); }} backDisabled={busy} />
        {editing ? <View style={s.section}>
          <Text style={s.label}>Grup adı</Text><TextInput editable={!busy} maxLength={80} value={name} onChangeText={setName} style={formFieldStyle(s.input, false)} placeholder="Grup adı" />
          <Text style={s.label}>Açıklama</Text><TextInput editable={!busy} multiline maxLength={1000} value={description} onChangeText={setDescription} style={formFieldStyle([s.input, { minHeight: 120, textAlignVertical: "top" }], true)} placeholder="Grup hakkında birkaç kelime..." />
        </View> : <>
          <SearchInput containerStyle={{ paddingHorizontal: 20 }} placeholder="Kişi ara" value={search} onChangeText={setSearch} />
          {loadingPeople ? <SnakeLoader /> : peopleError ? <TouchableOpacity onPress={loadPeople} style={s.section}><Text>{peopleError}</Text></TouchableOpacity> :
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.section}>
              <Text style={s.muted}>{selected.length} kişi seçildi · En fazla {50 - (group?.members.length || 0)} kişi ekleyebilirsin.</Text>
              {candidates.filter(u => `${u.name} ${u.username || ""}`.toLocaleLowerCase("tr").includes(search.toLocaleLowerCase("tr"))).map(u => {
                const checked = selected.includes(u.id);
                return <TouchableOpacity key={u.id} disabled={busy} style={s.person} accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => setSelected(prev => checked ? prev.filter(id => id !== u.id) : prev.length < 50 - group.members.length ? [...prev, u.id] : prev)}>
                  <AvatarWithFallback uri={personAvatar(u)} label={u.name} style={s.avatar} /><Text style={[s.personName, { flex: 1 }]}>{u.name}</Text><Ionicons name={checked ? "checkmark-circle" : "ellipse-outline"} size={26} color={PRIMARY} />
                </TouchableOpacity>;
              })}
              {!candidates.length && <Text style={s.muted}>Ekleyebileceğin kişi bulunamadı. Takip ettiğin kişiler burada görünür.</Text>}
            </ScrollView>}
        </>}
        <TouchableOpacity disabled={busy || (editing ? !name.trim() : !selected.length)} style={[s.save, (busy || (editing ? !name.trim() : !selected.length)) && { opacity: 0.5 }]} onPress={() => mutate(async () => {
          const { data } = editing ? await apiClient.patch(base, { name: name.trim(), description: description.trim() }) : await apiClient.post(`${base}/members`, { user_ids: selected });
          setGroup(data); setEditing(false); setAdding(false);
        })}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={s.saveText}>{editing ? "Kaydet" : "Seçilenleri ekle"}</Text>}</TouchableOpacity>
      </KeyboardAvoidingView></SafeAreaView></SafeAreaProvider>
    </Modal>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  detailsScroll: { flex: 1 },
  safe: { flex: 1, backgroundColor: "#FFF" }, header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  icon: { ...HEADER_BUTTON_SHAPE,  }, heading: { flex: 1, fontSize: 18, fontWeight: "700", color: "#28232A" },
  hero: { alignItems: "center", padding: 24, gap: 10, backgroundColor: "#FCF8F6" }, photo: { width: 116, height: 116, borderRadius: 58 },
  camera: { position: "absolute", bottom: 0, right: 0, backgroundColor: PRIMARY, borderRadius: 20, padding: 9, borderWidth: 3, borderColor: "#FCF8F6" },
  groupName: { fontSize: 24, fontWeight: "700", color: "#28232A", textAlign: "center", marginTop: 8 }, muted: { color: "#8A8180", fontSize: 13 },
  editButton: { flexDirection: "row", alignItems: "center", gap: 6, padding: 10 }, link: { color: PRIMARY, fontSize: 15, fontWeight: "600" },
  section: { padding: 20, gap: 12 }, label: { color: PRIMARY, fontWeight: "600", fontSize: 14 }, description: { color: "#51474A", fontSize: 15, lineHeight: 23 },
  addRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 }, person: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#EEE8E5" },
  personProfile: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }, avatar: { width: 44, height: 44, borderRadius: 22 }, personName: { color: "#28232A", fontSize: 15, fontWeight: "600" },
  badge: { color: PRIMARY, backgroundColor: "#F7ECE7", padding: 6, borderRadius: 8, fontSize: 11 }, input: { backgroundColor: "#FAF7F5", borderRadius: 14, padding: 14, fontSize: 16, color: "#28232A" },
  save: { margin: 20, padding: 16, backgroundColor: PRIMARY, borderRadius: 16, alignItems: "center" }, saveText: { color: "#fff", fontWeight: "700", fontSize: 16 },
});
