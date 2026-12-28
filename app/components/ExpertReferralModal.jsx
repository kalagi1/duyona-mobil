import { useEffect, useMemo, useState } from "react";
import { FlatList, Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import SnakeLoader from "./SnakeLoader";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Modal from "./AppModal";
import { RoomSheetBackdrop, RoomSheetHeader } from "./RoomSheetControls";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import { fetchServiceAreas, fetchTherapyCenters } from "../src/services/appData";

const PRIMARY = "#A34A38";
const MAX_AREA_CHIPS = 3;

// Masa yöneticisi için: kullanıcının derdine uygun psikoloğu uzmanlık alanına göre bul ve öner.
// onSelect verilirse kartlara dokunulur (Ruh Hali sayfasındaki "Uzmana yaz").
export default function ExpertReferralModal({ visible, onClose, title = "Uzman yönlendir", intro = "Kullanıcının konusuna uygun psikoloğu bul ve ona öner.", excludeId = undefined, onSelect = undefined }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [areas, setAreas] = useState([]);
  const [selectedAreaIds, setSelectedAreaIds] = useState([]);
  const [experts, setExperts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    fetchServiceAreas().then((list) => { if (alive) setAreas(Array.isArray(list) ? list : []); }).catch(() => {});
    return () => { alive = false; };
  }, [visible]);

  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    setLoading(true);
    setFailed(false);
    const timer = setTimeout(() => {
      fetchTherapyCenters({ q: query, areaIds: selectedAreaIds })
        .then((list) => { if (alive) setExperts(Array.isArray(list) ? list : []); })
        .catch(() => { if (alive) { setExperts([]); setFailed(true); } })
        .finally(() => { if (alive) setLoading(false); });
    }, 300);
    return () => { alive = false; clearTimeout(timer); };
  }, [visible, query, selectedAreaIds]);

  const toggleArea = (id) => setSelectedAreaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const sorted = useMemo(() => experts.filter((item) => !excludeId || String(item.id) !== String(excludeId)), [excludeId, experts]);

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <RoomSheetBackdrop onClose={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <RoomSheetHeader title={title} onClose={onClose} />
          <Text style={styles.intro}>{intro}</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            style={styles.search}
            placeholder="İsim ya da konu ara (örn. cinsel sorunlar, kaygı)"
            placeholderTextColor="#94A3B8"
            accessibilityLabel="Uzman ara"
            returnKeyType="search"
          />
          {areas.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow} keyboardShouldPersistTaps="handled">
              {areas.map((area) => {
                const on = selectedAreaIds.includes(area.id);
                return (
                  <TouchableOpacity
                    key={area.id}
                    style={[styles.chip, on && styles.chipOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => toggleArea(area.id)}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{area.title}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}
          {loading ? <SnakeLoader style={styles.loading} /> : null}
          {failed ? <Text style={styles.empty}>Uzmanlar yüklenemedi. Bağlantını kontrol edip tekrar dene.</Text> : null}
          {!loading && !failed && sorted.length === 0 ? <Text style={styles.empty}>Bu aramaya uygun uzman bulunamadı.</Text> : null}
          <FlatList
            data={sorted}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            renderItem={({ item }) => {
              const photo = resolveMediaUrl(item.profile_image || item.avatar_url);
              const allAreas = Array.isArray(item.service_areas) ? item.service_areas : [];
              // Seçili konular ve aramayla eşleşenler öne çıkar.
              const needle = query.trim().toLocaleLowerCase("tr-TR");
              const rank = (area) => (selectedAreaIds.includes(area.id) ? 0 : needle && String(area.title).toLocaleLowerCase("tr-TR").includes(needle) ? 1 : 2);
              const itemAreas = [...allAreas].sort((a, b) => rank(a) - rank(b));
              const name = String(item.name || item.username || "Uzman");
              const shown = itemAreas.slice(0, MAX_AREA_CHIPS);
              const Card = onSelect ? TouchableOpacity : View;
              const cardProps = onSelect ? { onPress: () => onSelect(item), activeOpacity: 0.8, accessibilityRole: "button" } : {};
              return (
                <Card {...cardProps} style={styles.card} accessible accessibilityLabel={`${name}. ${itemAreas.map((a) => a.title).join(", ")}`}>
                  <View style={styles.avatar}>
                    {photo ? <Image source={{ uri: photo }} style={styles.avatarImg} /> : <Text style={styles.avatarText}>{name.slice(0, 2).toLocaleUpperCase("tr-TR")}</Text>}
                  </View>
                  <View style={styles.body}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>{/^psk\.?\s/i.test(name) ? name : `Psk. ${name}`}</Text>
                      {Number(item.rating) > 0 ? <Text style={styles.rating}>★ {item.rating}</Text> : null}
                    </View>
                    <Text style={styles.areaLine} numberOfLines={2}>
                      {shown.map((a) => a.title).join(" · ")}
                      {itemAreas.length > MAX_AREA_CHIPS ? `  +${itemAreas.length - MAX_AREA_CHIPS} alan` : ""}
                    </Text>
                  </View>
                </Card>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: { maxHeight: "88%", minHeight: "60%", backgroundColor: "#FFFFFF", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 8 },
  intro: { fontSize: 13, lineHeight: 19, color: "#7C6A5E", marginBottom: 10 },
  search: { minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: "#E9DDD4", backgroundColor: "#FBF8F4", paddingHorizontal: 14, fontSize: 15, color: "#2B2220" },
  chipScroll: { flexGrow: 0, flexShrink: 0, height: 56 },
  chipRow: { gap: 8, paddingVertical: 10, alignItems: "center" },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: "#FBF1EC", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#F0DAD0" },
  chipOn: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  chipText: { fontSize: 13, color: "#7A4B3A", fontWeight: "600" },
  chipTextOn: { color: "#FFFFFF" },
  loading: { marginVertical: 14 },
  empty: { textAlign: "center", color: "#7C6A5E", fontSize: 14, marginVertical: 18 },
  list: { gap: 8, paddingTop: 4, paddingBottom: 8 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 16, backgroundColor: "#FBF8F4", borderWidth: StyleSheet.hairlineWidth, borderColor: "#E9DDD4" },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#F0DAD0", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  avatarImg: { width: 48, height: 48 },
  avatarText: { color: PRIMARY, fontWeight: "700", fontSize: 15 },
  body: { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  name: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#2B2220" },
  rating: { fontSize: 12, fontWeight: "700", color: "#B8860B" },
  areaLine: { fontSize: 12, lineHeight: 17, color: "#7A4B3A" },
});
