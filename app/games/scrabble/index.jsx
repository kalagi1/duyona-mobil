import { formFieldStyle } from "../../src/theme/formInput";
import AppHeader from "../../components/AppHeader";
import { HEADER_BUTTON_SHAPE } from "../../src/theme/header";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "../../src/lib/feedback/store";
import { SafeAreaView } from "react-native-safe-area-context";
import { closeAblyClient, getAblyClient } from "../../src/services/ablyClient";

const PRIMARY = "#A34A38";
const LOBBY_CHANNEL = "games:scrabble:lobby";

const waitForAblyConnection = (client) =>
  new Promise((resolve, reject) => {
    if (!client) {
      reject(new Error("Ably client yok"));
      return;
    }

    if (client.connection.state === "connected") {
      resolve();
      return;
    }

    if (client.connection.state === "failed" || client.connection.state === "closed") {
      reject(new Error(`Ably bağlantı durumu: ${client.connection.state}`));
      return;
    }

    const onConnected = () => {
      cleanup();
      resolve();
    };
    const onFailed = () => {
      cleanup();
      reject(new Error(`Ably bağlantı durumu: ${client.connection.state}`));
    };

    const cleanup = () => {
      client.connection.off("connected", onConnected);
      client.connection.off("failed", onFailed);
      client.connection.off("closed", onFailed);
    };

    client.connection.on("connected", onConnected);
    client.connection.on("failed", onFailed);
    client.connection.on("closed", onFailed);
  });

const normalizeRooms = (payload) => {
  if (!Array.isArray(payload)) return [];
  return payload
    .filter((r) => r && r.id)
    .map((r) => ({
      id: String(r.id),
      name: String(r.name || "Scrabble Odası"),
      hostId: String(r.hostId || ""),
      hostName: String(r.hostName || "Oyuncu"),
      players: Array.isArray(r.players) ? r.players : [],
      maxPlayers: Number(r.maxPlayers || 4),
      createdAt: Number(r.createdAt || Date.now()),
    }));
};

export default function ScrabbleLobbyScreen() {
  const topBarBg = "#FFFFFF";
  const statusStyle = "dark";

  const [user, setUser] = useState(null);
  const [roomsMap, setRoomsMap] = useState({});
  const [roomName, setRoomName] = useState("");
  const [busy, setBusy] = useState(false);
  const [channelReady, setChannelReady] = useState(false);

  const lobbyRef = useRef(null);
  const roomsRef = useRef({});

  useEffect(() => {
    roomsRef.current = roomsMap;
  }, [roomsMap]);

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      let fallbackUser = {
        id: `guest-${Date.now()}`,
        name: "Oyuncu",
      };
      try {
        const raw = await AsyncStorage.getItem("user");
        let parsed = null;
        try {
          parsed = raw ? JSON.parse(raw) : null;
        } catch {
          parsed = null;
        }
        fallbackUser = {
          id: String(parsed?.id || `guest-${Date.now()}`),
          name: parsed?.name || parsed?.username || "Oyuncu",
        };
        if (!mounted) return;
        setUser(fallbackUser);

        closeAblyClient();
        const ably = getAblyClient();
        await waitForAblyConnection(ably);
        const lobbyChannel = ably.channels.get(LOBBY_CHANNEL);
        lobbyRef.current = lobbyChannel;
        setChannelReady(true);

        const onRoomUpsert = (msg) => {
          const room = msg?.data;
          if (!room?.id) return;
          setRoomsMap((prev) => ({ ...prev, [room.id]: room }));
        };

        const onRoomRemove = (msg) => {
          const roomId = String(msg?.data?.roomId || "");
          if (!roomId) return;
          setRoomsMap((prev) => {
            const next = { ...prev };
            delete next[roomId];
            return next;
          });
        };

        const onSnapshotRequest = async (msg) => {
          const requesterId = String(msg?.data?.requesterId || "");
          if (!requesterId || requesterId === fallbackUser.id) return;
          const snapshotRooms = Object.values(roomsRef.current);
          await lobbyChannel.publish("room:snapshot:response", {
            requesterId,
            rooms: snapshotRooms,
          });
        };

        const onSnapshotResponse = (msg) => {
          const requesterId = String(msg?.data?.requesterId || "");
          if (requesterId !== fallbackUser.id) return;
          const incoming = normalizeRooms(msg?.data?.rooms || []);
          if (!incoming.length) return;
          setRoomsMap((prev) => {
            const next = { ...prev };
            incoming.forEach((room) => {
              next[room.id] = room;
            });
            return next;
          });
        };

        try {
          await lobbyChannel.subscribe("room:upsert", onRoomUpsert);
          await lobbyChannel.subscribe("room:remove", onRoomRemove);
          await lobbyChannel.subscribe("room:snapshot:request", onSnapshotRequest);
          await lobbyChannel.subscribe("room:snapshot:response", onSnapshotResponse);
        } catch {
          setChannelReady(false);
          return;
        }

        try {
          await lobbyChannel.publish("room:snapshot:request", {
            requesterId: fallbackUser.id,
          });
        } catch {
          setChannelReady(false);
          return;
        }

        return () => {
          lobbyChannel.unsubscribe("room:upsert", onRoomUpsert);
          lobbyChannel.unsubscribe("room:remove", onRoomRemove);
          lobbyChannel.unsubscribe("room:snapshot:request", onSnapshotRequest);
          lobbyChannel.unsubscribe("room:snapshot:response", onSnapshotResponse);
        };
      } catch {
        if (mounted) {
          setUser(fallbackUser);
          setChannelReady(false);
        }
      }
    };

    const cleanupPromise = bootstrap();

    return () => {
      mounted = false;
      Promise.resolve(cleanupPromise).then((fn) => {
        if (typeof fn === "function") fn();
      });
    };
  }, []);

  const rooms = useMemo(() => {
    return Object.values(roomsMap).sort((a, b) => b.createdAt - a.createdAt);
  }, [roomsMap]);

  const ensureLobbyReady = async () => {
    if (lobbyRef.current && channelReady) return true;

    try {
      let ably = getAblyClient();
      if (ably.connection.state === "failed" || ably.connection.state === "closed") {
        closeAblyClient();
        ably = getAblyClient();
      }
      await waitForAblyConnection(ably);
      lobbyRef.current = ably.channels.get(LOBBY_CHANNEL);
      setChannelReady(true);
      return true;
    } catch {
      setChannelReady(false);
      return false;
    }
  };

  const publishRoom = async (room) => {
    const channel = lobbyRef.current;
    if (!channel) return;
    await channel.publish("room:upsert", room);
    setRoomsMap((prev) => ({ ...prev, [room.id]: room }));
  };

  const createRoom = async () => {
    if (!user || busy) return;
    const ready = await ensureLobbyReady();
    if (!ready) {
      Alert.alert("Bağlantı Hatası", "Oda servisine bağlanılamadı. Lütfen tekrar dene.");
      return;
    }
    setBusy(true);
    try {
      const id = `scrabble-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const room = {
        id,
        name: roomName.trim() || `${user.name} Odası`,
        hostId: user.id,
        hostName: user.name,
        players: [{ id: user.id, name: user.name }],
        maxPlayers: 4,
        createdAt: Date.now(),
      };

      await publishRoom(room);
      setRoomName("");

      router.push({
        pathname: "/games/scrabble/room",
        params: {
          roomId: room.id,
          roomName: room.name,
        },
      });
    } catch {
      Alert.alert("Hata", "Oda oluşturulamadı. Lütfen tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  const joinRoom = async (room) => {
    if (!user || busy) return;
    const ready = await ensureLobbyReady();
    if (!ready) {
      Alert.alert("Bağlantı Hatası", "Oda servisine bağlanılamadı. Lütfen tekrar dene.");
      return;
    }
    const players = Array.isArray(room.players) ? room.players : [];
    const alreadyIn = players.some((p) => String(p.id) === String(user.id));
    const isFull = players.length >= Number(room.maxPlayers || 4);

    if (!alreadyIn && isFull) return;

    setBusy(true);
    try {
      const nextRoom = {
        ...room,
        players: alreadyIn
          ? players
          : [...players, { id: String(user.id), name: user.name || "Oyuncu" }],
      };

      await publishRoom(nextRoom);

      router.push({
        pathname: "/games/scrabble/room",
        params: {
          roomId: nextRoom.id,
          roomName: nextRoom.name,
        },
      });
    } catch {
      Alert.alert("Hata", "Odaya katılınamadı. Lütfen tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: topBarBg }]} edges={["top"]}>
      <StatusBar style={statusStyle} backgroundColor={topBarBg} translucent={false} />
      <View style={styles.container}>

      <AppHeader title="Scrabble Odaları" showBack onBackPress={() => router.back()} />

      <View style={styles.createCard}>
        <Text style={styles.createTitle}>Yeni Oda Oluştur</Text>
        <TextInput
          value={roomName}
          onChangeText={setRoomName}
          placeholder="Oda adı (opsiyonel)"
          placeholderTextColor="#9ca3af"
          style={formFieldStyle(styles.input, false)}
        />
        <TouchableOpacity style={styles.primaryBtn} onPress={createRoom} disabled={busy}>
          <Text style={styles.primaryBtnText}>Oda Oluştur</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionLabel}>Açık Odalar</Text>

        <FlatList
          data={rooms}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.empty}>Henüz oda yok. İlk odayı sen oluştur.</Text>}
          renderItem={({ item }) => {
            const count = Array.isArray(item.players) ? item.players.length : 0;
            const max = Number(item.maxPlayers || 4);
            const isFull = count >= max;
            return (
              <View style={styles.roomCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roomName}>{item.name}</Text>
                  <Text style={styles.roomMeta}>Kurucu: {item.hostName}</Text>
                  <Text style={styles.roomMeta}>Oyuncu: {count}/{max}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.joinBtn, isFull && styles.joinBtnDisabled]}
                  disabled={isFull || busy}
                  onPress={() => joinRoom(item)}
                >
                  <Text style={styles.joinBtnText}>{isFull ? "Dolu" : "Katıl"}</Text>
                </TouchableOpacity>
              </View>
            );
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: "#f7f3f1",
    paddingHorizontal: 18,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 6,
    paddingBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1f2937",
  },
  createCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#f0e5e0",
    borderRadius: 16,
    padding: 14,
  },
  createTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: "#eadfdb",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
  },
  primaryBtn: {
    marginTop: 10,
    backgroundColor: PRIMARY,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
  },
  primaryBtnText: {
    color: "#fff",
    fontWeight: "700",
  },
  sectionLabel: {
    marginTop: 16,
    marginBottom: 8,
    color: "#8b5b52",
    fontWeight: "700",
    fontSize: 13,
  },
  listContent: {
    paddingBottom: 24,
    gap: 10,
  },
  roomCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#f0e5e0",
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  roomName: {
    color: "#111827",
    fontWeight: "700",
    fontSize: 15,
  },
  roomMeta: {
    color: "#6b7280",
    marginTop: 2,
    fontSize: 12,
  },
  joinBtn: {
    backgroundColor: PRIMARY,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  joinBtnDisabled: {
    backgroundColor: "#d1d5db",
  },
  joinBtnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 12,
  },
  empty: {
    textAlign: "center",
    color: "#9ca3af",
    marginTop: 24,
  },
});
