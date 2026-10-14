import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { API_CONFIG } from "../src/config/api";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const BG = "#FCFAF8";

const getAvatarUrl = (raw) => {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("storage/")) return `${API_CONFIG.FRONT_URL}${raw}`;
  return `${API_CONFIG.FRONT_URL}storage/${raw.replace(/^\/?/, "")}`;
};

const calculateAge = (birthDate) => {
  if (!birthDate) return null;
  const date = new Date(birthDate);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const monthDiff = now.getMonth() - date.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < date.getDate())) {
    age -= 1;
  }
  return Math.max(age, 0);
};

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatDateTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("tr-TR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const parseNote = (raw) => {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) {
    return { title: "", content: "" };
  }

  const parts = text.split(/\n\s*\n/);
  if (parts.length > 1) {
    return {
      title: parts[0].trim(),
      content: parts.slice(1).join("\n\n").trim(),
    };
  }

  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1) {
    return {
      title: lines[0],
      content: lines.slice(1).join("\n").trim(),
    };
  }

  return {
    title: text.length > 38 ? `${text.slice(0, 38).trim()}...` : text,
    content: text,
  };
};

const composeNote = (title, content) => {
  const safeTitle = (title || "").trim();
  const safeContent = (content || "").trim();
  if (!safeTitle) return safeContent;
  if (!safeContent) return safeTitle;
  return `${safeTitle}\n\n${safeContent}`;
};

const normalizeClientNote = (item = {}) => {
  const title = String(item?.baslik || item?.title || "").trim();
  const content = String(item?.icerik || item?.note || item?.content || "").trim();
  return {
    ...item,
    id: String(item?.id || item?.note_id || `${Date.now()}-${Math.random()}`),
    title,
    content,
    note: content || title || "",
    created_at: item?.created_at || item?.createdAt || item?.tarih || null,
  };
};

export default function ClientNotesScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams();
  const initialClientId = id ? String(id) : null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clients, setClients] = useState([]);
  const [notesByClient, setNotesByClient] = useState({});
  const [selectedClientId, setSelectedClientId] = useState(initialClientId);
  const [search, setSearch] = useState("");
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [activeNote, setActiveNote] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [profileModalClient, setProfileModalClient] = useState(null);
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });

  const showAlert = (title, message) => setAlert({ visible: true, title, message });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const { data: clientsData } = await apiClient.get("/appointments/clients");
      const normalizedClients = Array.isArray(clientsData) ? clientsData : [];
      const noteEntries = await Promise.all(
        normalizedClients.map(async (client) => {
          try {
            const { data } = await apiClient.get(`/clients/${client.id}/notes`);
            return [String(client.id), (Array.isArray(data) ? data : []).map(normalizeClientNote)];
          } catch {
            return [String(client.id), []];
          }
        })
      );
      const nextNotesByClient = Object.fromEntries(noteEntries);
      setClients(normalizedClients);
      setNotesByClient(nextNotesByClient);
      setSelectedClientId((current) => {
        if (current && normalizedClients.some((client) => String(client.id) === String(current))) {
          return String(current);
        }
        if (initialClientId && normalizedClients.some((client) => String(client.id) === initialClientId)) {
          return initialClientId;
        }
        return normalizedClients[0] ? String(normalizedClients[0].id) : null;
      });
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Notlar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [initialClientId]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  const selectedClient = useMemo(
    () => clients.find((client) => String(client.id) === String(selectedClientId)) || null,
    [clients, selectedClientId]
  );

  const decoratedClients = useMemo(
    () =>
      clients.map((client) => {
        const clientId = String(client.id);
        const clientNotes = notesByClient[clientId] || [];
        return {
          ...client,
          avatarUrl: getAvatarUrl(client.profile_image || client.avatar_url),
          age: calculateAge(client.birth_date),
          notesCount: clientNotes.length,
          lastNote: clientNotes[0] || null,
          lastSeenText: clientNotes[0]?.created_at
            ? formatDate(clientNotes[0].created_at)
            : "Henüz not yok",
        };
      }),
    [clients, notesByClient]
  );

  const filteredClients = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return decoratedClients;
    return decoratedClients.filter((client) => {
      const clientNotes = notesByClient[String(client.id)] || [];
      const matchesName = String(client.name || "").toLowerCase().includes(query);
      const matchesNote = clientNotes.some((note) => {
        const parsed = {
          title: String(note?.title || "").trim() || parseNote(note.note).title,
          content: String(note?.content || "").trim() || parseNote(note.note).content,
        };
        return `${parsed.title} ${parsed.content}`.toLowerCase().includes(query);
      });
      return matchesName || matchesNote;
    });
  }, [decoratedClients, notesByClient, search]);

  const selectedClientNotes = useMemo(() => {
    if (!selectedClient) return [];
    return notesByClient[String(selectedClient.id)] || [];
  }, [notesByClient, selectedClient]);

  const resetDraft = () => {
    setDraftTitle("");
    setDraftContent("");
    setEditMode(false);
    setActiveNote(null);
  };

  const openNewNote = () => {
    resetDraft();
    setNoteModalVisible(true);
  };

  const openNoteDetail = (note) => {
    const parsed = {
      title: String(note?.title || "").trim() || parseNote(note.note).title,
      content: String(note?.content || "").trim() || parseNote(note.note).content,
    };
    setActiveNote(note);
    setDraftTitle(parsed.title);
    setDraftContent(parsed.content);
    setEditMode(false);
  };

  const closeDetail = () => {
    setActiveNote(null);
    setEditMode(false);
  };

  const createNote = async () => {
    if (!selectedClient || !draftTitle.trim() || !draftContent.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: draftTitle.trim(),
        note: composeNote(draftTitle, draftContent),
      };
      const { data } = await apiClient.post(`/clients/${selectedClient.id}/notes`, payload);
      setNotesByClient((prev) => ({
        ...prev,
        [String(selectedClient.id)]: [normalizeClientNote(data), ...(prev[String(selectedClient.id)] || [])],
      }));
      setNoteModalVisible(false);
      resetDraft();
      showAlert("Not Eklendi", "Seans notu danışan kartına eklendi.");
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Not eklenemedi.");
    } finally {
      setSaving(false);
    }
  };

  const updateNote = async () => {
    if (!selectedClient || !activeNote || !draftTitle.trim() || !draftContent.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: draftTitle.trim(),
        note: composeNote(draftTitle, draftContent),
      };
      const { data } = await apiClient.put(`/clients/${selectedClient.id}/notes/${activeNote.id}`, payload);
      setNotesByClient((prev) => ({
        ...prev,
        [String(selectedClient.id)]: (prev[String(selectedClient.id)] || []).map((item) =>
          item.id === activeNote.id ? normalizeClientNote(data) : item
        ),
      }));
      setActiveNote(normalizeClientNote(data));
      setEditMode(false);
      showAlert("Not Güncellendi", "Seans notu güncellendi.");
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Not güncellenemedi.");
    } finally {
      setSaving(false);
    }
  };

  const deleteNote = () => {
    if (!selectedClient || !activeNote) return;
    Alert.alert("Notu Sil", "Bu notu kalıcı olarak silmek istiyor musun?", [
      { text: "İptal", style: "cancel" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          setSaving(true);
          try {
            await apiClient.delete(`/clients/${selectedClient.id}/notes/${activeNote.id}`);
            setNotesByClient((prev) => ({
              ...prev,
              [String(selectedClient.id)]: (prev[String(selectedClient.id)] || []).filter(
                (item) => item.id !== activeNote.id
              ),
            }));
            closeDetail();
            showAlert("Not Silindi", "Seans notu listeden kaldırıldı.");
          } catch (err) {
            showAlert("Hata", err?.response?.data?.message || "Not silinemedi.");
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  };

  if (activeNote && selectedClient) {
    const parsed = {
      title: String(activeNote?.title || "").trim() || parseNote(activeNote.note).title,
      content: String(activeNote?.content || "").trim() || parseNote(activeNote.note).content,
    };
    const avatarUrl = getAvatarUrl(selectedClient.profile_image || selectedClient.avatar_url);
    return (
      <View style={styles.screen}>
        <SafeAreaView edges={["top"]} style={styles.safeTop}>
          <View style={styles.headerRow}>
            <TouchableOpacity style={styles.circleButton} onPress={closeDetail}>
              <MaterialIcons name="arrow-back" size={22} color="#334155" />
            </TouchableOpacity>
            <Text style={styles.title}>Not Detayı</Text>
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={[styles.circleButton, editMode && styles.circleButtonActive]}
                onPress={() => {
                  if (editMode) {
                    updateNote();
                    return;
                  }
                  setDraftTitle(parsed.title);
                  setDraftContent(parsed.content);
                  setEditMode(true);
                }}
                disabled={saving}
              >
                <MaterialIcons name={editMode ? "check" : "edit"} size={20} color={editMode ? PRIMARY : "#334155"} />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.circleButton, styles.deleteCircle]} onPress={deleteNote} disabled={saving}>
                <MaterialIcons name="delete-outline" size={20} color="#E11D48" />
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
          <View style={styles.detailClientCard}>
            <AvatarWithFallback
              uri={avatarUrl}
              label={selectedClient.name || "Danışan"}
              style={styles.detailAvatar}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.detailClientName}>{selectedClient.name || "Danışan"}</Text>
              <Text style={styles.detailMeta}>{formatDateTime(activeNote.created_at)}</Text>
            </View>
          </View>

          <View style={styles.detailCard}>
            {editMode ? (
              <>
                <TextInput
                  value={draftTitle}
                  onChangeText={setDraftTitle}
                  placeholder="Başlık"
                  placeholderTextColor="#94A3B8"
                  style={styles.detailTitleInput}
                />
                <TextInput
                  value={draftContent}
                  onChangeText={setDraftContent}
                  placeholder="Not içeriği"
                  placeholderTextColor="#94A3B8"
                  style={styles.detailBodyInput}
                  multiline
                  textAlignVertical="top"
                />
              </>
            ) : (
              <>
                <Text style={styles.detailNoteTitle}>{parsed.title}</Text>
                <Text style={styles.detailNoteBody}>{parsed.content || parsed.title}</Text>
              </>
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={["top"]} style={styles.safeTop}>
        <View style={styles.headerRow}>
          <TouchableOpacity style={styles.circleButton} onPress={() => router.back()}>
            <MaterialIcons name="arrow-back" size={22} color="#334155" />
          </TouchableOpacity>
          <Text style={styles.title}>Notlarım</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.searchWrap}>
          <MaterialIcons name="search" size={20} color={`${PRIMARY}88`} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Danışan veya not ara..."
            placeholderTextColor={`${PRIMARY}66`}
            style={styles.searchInput}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch("")}>
              <MaterialIcons name="close" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>
      </SafeAreaView>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 32 }} color={PRIMARY} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
          <View style={{ marginTop: 8 }}>
            <Text style={styles.sectionEyebrow}>Son Görüşülenler</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.clientsStrip}
            >
              {filteredClients.map((client) => {
                const isSelected = String(client.id) === String(selectedClientId);
                return (
                  <TouchableOpacity
                    key={client.id}
                    onPress={() => setSelectedClientId(String(client.id))}
                    onLongPress={() => setProfileModalClient(client)}
                    style={styles.clientBubble}
                  >
                    <View style={[styles.clientAvatarRing, isSelected && styles.clientAvatarRingActive]}>
                      <AvatarWithFallback
                        uri={client.avatarUrl}
                        label={client.name || "Danışan"}
                        style={styles.clientAvatar}
                      />
                    </View>
                    <Text style={[styles.clientBubbleLabel, isSelected && styles.clientBubbleLabelActive]} numberOfLines={1}>
                      {String(client.name || "Danışan").split(" ")[0]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {selectedClient ? (
            <>
              <View style={styles.selectedClientBlock}>
                <TouchableOpacity
                  onPress={() => setProfileModalClient(
                    decoratedClients.find((client) => String(client.id) === String(selectedClient.id)) || selectedClient
                  )}
                  style={styles.selectedClientHeader}
                >
                  <AvatarWithFallback
                    uri={getAvatarUrl(selectedClient.profile_image || selectedClient.avatar_url)}
                    label={selectedClient.name || "Danışan"}
                    style={styles.selectedClientAvatar}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.selectedClientName}>{selectedClient.name || "Danışan"}</Text>
                    <Text style={styles.selectedClientMeta}>
                      Son not: {selectedClientNotes[0]?.created_at ? formatDate(selectedClientNotes[0]?.created_at) : "Henüz yok"}
                    </Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={22} color="#CBD5E1" />
                </TouchableOpacity>

                <TouchableOpacity style={styles.addButton} onPress={openNewNote}>
                  <MaterialIcons name="add" size={18} color="#fff" />
                  <Text style={styles.addButtonText}>Yeni Not Ekle</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.notesHeader}>
                <Text style={styles.notesTitle}>Seans Notları</Text>
                <View style={styles.notesCountBadge}>
                  <Text style={styles.notesCountText}>{selectedClientNotes.length} Not</Text>
                </View>
              </View>

              <View style={styles.notesList}>
                {selectedClientNotes.length === 0 ? (
                  <View style={styles.emptyState}>
                    <View style={styles.emptyIconWrap}>
                      <MaterialIcons name="description" size={28} color={PRIMARY} />
                    </View>
                    <Text style={styles.emptyTitle}>Henüz not eklenmemiş</Text>
                    <Text style={styles.emptyDescription}>Bu danışan için ilk seans notunu ekleyin.</Text>
                  </View>
                ) : (
                  selectedClientNotes.map((note) => {
                    const parsed = {
                      title: String(note?.title || "").trim() || parseNote(note.note).title,
                      content: String(note?.content || "").trim() || parseNote(note.note).content,
                    };
                    return (
                      <TouchableOpacity key={note.id} style={styles.noteCard} onPress={() => openNoteDetail(note)}>
                        <View style={styles.noteCardTop}>
                          <AvatarWithFallback
                            uri={getAvatarUrl(selectedClient.profile_image || selectedClient.avatar_url)}
                            label={selectedClient.name || "Danışan"}
                            style={styles.noteMiniAvatar}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.noteClientName}>{selectedClient.name || "Danışan"}</Text>
                            <Text style={styles.noteDate}>{formatDateTime(note.created_at)}</Text>
                          </View>
                          <View style={styles.sessionBadge}>
                            <Text style={styles.sessionBadgeText}>NOT</Text>
                          </View>
                        </View>
                        <Text style={styles.noteCardTitle}>{parsed.title}</Text>
                        <Text style={styles.noteCardBody} numberOfLines={2}>
                          {parsed.content || parsed.title}
                        </Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            </>
          ) : (
            <View style={styles.noClientState}>
              <MaterialIcons name="group" size={28} color="#CBD5E1" />
              <Text style={styles.noClientTitle}>Henüz danışan yok</Text>
            </View>
          )}
        </ScrollView>
      )}

      <Modal visible={noteModalVisible} transparent animationType="slide" statusBarTranslucent>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <TouchableOpacity
                  onPress={() => {
                    setNoteModalVisible(false);
                    resetDraft();
                  }}
                >
                  <Text style={styles.sheetCancel}>İptal</Text>
                </TouchableOpacity>
                <Text style={styles.sheetTitle}>Yeni Seans Notu</Text>
                <TouchableOpacity onPress={createNote} disabled={saving || !draftTitle.trim() || !draftContent.trim()}>
                  <Text
                    style={[
                      styles.sheetSave,
                      (saving || !draftTitle.trim() || !draftContent.trim()) && styles.sheetSaveDisabled,
                    ]}
                  >
                    Kaydet
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.sheetClientCard}>
                <Text style={styles.sheetClientLabel}>Danışan</Text>
                <Text style={styles.sheetClientName}>{selectedClient?.name || "Danışan"}</Text>
              </View>

              <TextInput
                value={draftTitle}
                onChangeText={setDraftTitle}
                placeholder="Not başlığı"
                placeholderTextColor="#94A3B8"
                style={styles.sheetTitleInput}
              />
              <TextInput
                value={draftContent}
                onChangeText={setDraftContent}
                placeholder="Seans notu içeriğini yaz..."
                placeholderTextColor="#94A3B8"
                style={styles.sheetBodyInput}
                multiline
                textAlignVertical="top"
              />
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <Modal
        visible={Boolean(profileModalClient)}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setProfileModalClient(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.sheetHandle} />
            <TouchableOpacity style={styles.profileClose} onPress={() => setProfileModalClient(null)}>
              <Ionicons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
            {profileModalClient ? (
              <>
                <View style={styles.profileTop}>
                  <View style={styles.profileAvatarBorder}>
                    <AvatarWithFallback
                      uri={profileModalClient.avatarUrl}
                      label={profileModalClient.name || "Danışan"}
                      style={styles.profileAvatar}
                    />
                  </View>
                  <Text style={styles.profileName}>{profileModalClient.name || "Danışan"}</Text>
                </View>

                <View style={styles.profileStatsRow}>
                  <View style={styles.profileStatCard}>
                    <MaterialIcons name="cake" size={18} color={PRIMARY} />
                    <Text style={styles.profileStatLabel}>Yaş</Text>
                    <Text style={styles.profileStatValue}>{profileModalClient.age || "-"}</Text>
                  </View>
                  <View style={styles.profileStatCard}>
                    <MaterialIcons name="description" size={18} color={PRIMARY} />
                    <Text style={styles.profileStatLabel}>Not</Text>
                    <Text style={styles.profileStatValue}>{profileModalClient.notesCount || 0}</Text>
                  </View>
                  <View style={styles.profileStatCard}>
                    <MaterialIcons name="event" size={18} color={PRIMARY} />
                    <Text style={styles.profileStatLabel}>Son Not</Text>
                    <Text style={styles.profileStatValueSmall}>{profileModalClient.lastSeenText}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.fullWidthPrimary}
                  onPress={() => {
                    setSelectedClientId(String(profileModalClient.id));
                    setProfileModalClient(null);
                  }}
                >
                  <Text style={styles.fullWidthPrimaryText}>Tüm Notları Gör</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.fullWidthSecondary}
                  onPress={() => {
                    const clientId = String(profileModalClient.id);
                    setProfileModalClient(null);
                    router.push({ pathname: "/profile/client-tasks", params: { id: clientId } });
                  }}
                >
                  <Text style={styles.fullWidthSecondaryText}>Ödevleri Aç</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />
    </View>
  );
}

export const unstable_settings = {
  headerShown: false,
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
  },
  safeTop: {
    backgroundColor: BG,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
  },
  circleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  circleButtonActive: {
    backgroundColor: `${PRIMARY}14`,
  },
  deleteCircle: {
    backgroundColor: "#FEF2F2",
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  searchWrap: {
    marginHorizontal: 16,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: `${PRIMARY}0D`,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    fontSize: 14,
    color: "#334155",
  },
  sectionEyebrow: {
    paddingHorizontal: 16,
    marginBottom: 12,
    fontSize: 11,
    fontWeight: "800",
    color: PRIMARY,
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  clientsStrip: {
    paddingHorizontal: 16,
    gap: 16,
  },
  clientBubble: {
    alignItems: "center",
    width: 70,
    gap: 6,
  },
  clientAvatarRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: "transparent",
    padding: 2,
  },
  clientAvatarRingActive: {
    borderColor: PRIMARY,
  },
  clientAvatar: {
    width: "100%",
    height: "100%",
    borderRadius: 28,
  },
  clientBubbleLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748B",
    textAlign: "center",
  },
  clientBubbleLabelActive: {
    color: "#0F172A",
    fontWeight: "700",
  },
  selectedClientBlock: {
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 12,
  },
  selectedClientHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  selectedClientAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  selectedClientName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  selectedClientMeta: {
    fontSize: 13,
    color: "#94A3B8",
    fontWeight: "500",
    marginTop: 2,
  },
  addButton: {
    backgroundColor: PRIMARY,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    shadowColor: PRIMARY,
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  addButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  notesHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  notesTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  notesCountBadge: {
    backgroundColor: `${PRIMARY}14`,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  notesCountText: {
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY,
  },
  notesList: {
    paddingHorizontal: 16,
    gap: 12,
  },
  noteCard: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: `${PRIMARY}1A`,
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  noteCardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  noteMiniAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  noteClientName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  noteDate: {
    fontSize: 11,
    color: "#111827",
  },
  sessionBadge: {
    backgroundColor: `${PRIMARY}14`,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  sessionBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: PRIMARY,
  },
  noteCardTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },
  noteCardBody: {
    fontSize: 13,
    color: "#111827",
    lineHeight: 20,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 48,
    gap: 12,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${PRIMARY}14`,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#64748B",
  },
  emptyDescription: {
    fontSize: 13,
    color: "#94A3B8",
    textAlign: "center",
  },
  noClientState: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
    gap: 12,
  },
  noClientTitle: {
    fontSize: 15,
    color: "#64748B",
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 12,
    paddingHorizontal: 20,
    maxHeight: "88%",
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 999,
    backgroundColor: "#E2E8F0",
    alignSelf: "center",
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  sheetCancel: {
    fontSize: 15,
    color: "#94A3B8",
    fontWeight: "600",
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  sheetSave: {
    fontSize: 15,
    color: PRIMARY,
    fontWeight: "700",
  },
  sheetSaveDisabled: {
    color: "#CBD5E1",
  },
  sheetClientCard: {
    backgroundColor: BG,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  sheetClientLabel: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 2,
  },
  sheetClientName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  sheetTitleInput: {
    backgroundColor: BG,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 12,
  },
  sheetBodyInput: {
    backgroundColor: BG,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 14,
    color: "#334155",
    minHeight: 180,
    marginBottom: 12,
  },
  detailClientCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  detailAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  detailClientName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  detailMeta: {
    fontSize: 12,
    color: "#111827",
    marginTop: 1,
  },
  detailCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  detailTitleInput: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    backgroundColor: BG,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    marginBottom: 12,
  },
  detailBodyInput: {
    fontSize: 14,
    color: "#111827",
    lineHeight: 22,
    backgroundColor: BG,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 220,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  detailNoteTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 12,
  },
  detailNoteBody: {
    fontSize: 14,
    color: "#111827",
    lineHeight: 24,
  },
  profileClose: {
    alignSelf: "flex-end",
    padding: 4,
    marginBottom: 4,
  },
  profileTop: {
    alignItems: "center",
    paddingVertical: 12,
  },
  profileAvatarBorder: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    borderColor: `${PRIMARY}22`,
    padding: 3,
    marginBottom: 12,
  },
  profileAvatar: {
    width: "100%",
    height: "100%",
    borderRadius: 42,
  },
  profileName: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
  },
  profileStatsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
    marginBottom: 18,
  },
  profileStatCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  profileStatLabel: {
    fontSize: 10,
    color: "#94A3B8",
    fontWeight: "600",
    textTransform: "uppercase",
  },
  profileStatValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  profileStatValueSmall: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
  },
  fullWidthPrimary: {
    backgroundColor: PRIMARY,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 8,
  },
  fullWidthPrimaryText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  fullWidthSecondary: {
    backgroundColor: `${PRIMARY}12`,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  fullWidthSecondaryText: {
    color: PRIMARY,
    fontSize: 15,
    fontWeight: "700",
  },
});
