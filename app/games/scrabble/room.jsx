import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getAblyClient } from "../../src/services/ablyClient";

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

export default function ScrabbleRoomScreen() {
  const topBarBg = "#FFFFFF";
  const statusStyle = "dark";

  const params = useLocalSearchParams();
  const roomId = String(params?.roomId || "");
  const roomNameParam = String(params?.roomName || "Scrabble Odası");

  const [user, setUser] = useState(null);
  const [roomMeta, setRoomMeta] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");

  const lobbyRef = useRef(null);
  const roomRef = useRef(null);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        const raw = await AsyncStorage.getItem("user");
        let parsed = null;
        try {
          parsed = raw ? JSON.parse(raw) : null;
        } catch {
          parsed = null;
        }
        const me = {
          id: String(parsed?.id || `guest-${Date.now()}`),
          name: parsed?.name || parsed?.username || "Oyuncu",
        };

        if (!mounted) return;
        setUser(me);

        const ably = getAblyClient();
        await waitForAblyConnection(ably);
        const lobbyChannel = ably.channels.get(LOBBY_CHANNEL);
        const roomChannel = ably.channels.get(`games:scrabble:room:${roomId}`);

        lobbyRef.current = lobbyChannel;
        roomRef.current = roomChannel;

        const onRoomUpsert = (msg) => {
          const room = msg?.data;
          if (!room?.id || String(room.id) !== roomId) return;
          setRoomMeta(room);
        };

        const onRoomRemove = (msg) => {
          const removedId = String(msg?.data?.roomId || "");
          if (removedId !== roomId) return;
          router.replace("/games/scrabble");
        };

        const onSnapshotResponse = (msg) => {
          const rooms = Array.isArray(msg?.data?.rooms) ? msg.data.rooms : [];
          const target = rooms.find((room) => String(room?.id) === roomId);
          if (target) {
            setRoomMeta(target);
          }
        };

        const onChat = (msg) => {
          const data = msg?.data;
          if (!data?.id) return;
          setMessages((prev) => [...prev, data]);
        };

        try {
          await lobbyChannel.subscribe("room:upsert", onRoomUpsert);
          await lobbyChannel.subscribe("room:remove", onRoomRemove);
          await lobbyChannel.subscribe("room:snapshot:response", onSnapshotResponse);
          await roomChannel.subscribe("chat:message", onChat);
        } catch {
          Alert.alert("Bağlantı Hatası", "Scrabble odasına bağlanılamadı.");
          router.replace("/games/scrabble");
          return;
        }

        try {
          await roomChannel.presence.enter({ userId: me.id, name: me.name });
        } catch {
          // continue without presence
        }

        try {
          await lobbyChannel.publish("room:snapshot:request", {
            requesterId: me.id,
          });
        } catch {
          // continue
        }

        return () => {
          roomChannel.presence.leave();
          lobbyChannel.unsubscribe("room:upsert", onRoomUpsert);
          lobbyChannel.unsubscribe("room:remove", onRoomRemove);
          lobbyChannel.unsubscribe("room:snapshot:response", onSnapshotResponse);
          roomChannel.unsubscribe("chat:message", onChat);
        };
      } catch {
        Alert.alert("Bağlantı Hatası", "Scrabble odasına bağlanılamadı.");
        router.replace("/games/scrabble");
        return;
      }
    };

    const cleanupPromise = init();

    return () => {
      mounted = false;
      Promise.resolve(cleanupPromise).then((fn) => {
        if (typeof fn === "function") fn();
      });
    };
  }, [roomId]);

  const players = useMemo(() => {
    const arr = Array.isArray(roomMeta?.players) ? roomMeta.players : [];
    return arr;
  }, [roomMeta]);

  const leaveRoom = async () => {
    if (!user || !roomMeta) {
      router.replace("/games/scrabble");
      return;
    }

    const lobbyChannel = lobbyRef.current;
    if (!lobbyChannel) {
      router.replace("/games/scrabble");
      return;
    }

    const rest = (Array.isArray(roomMeta.players) ? roomMeta.players : []).filter(
      (p) => String(p.id) !== String(user.id)
    );

    if (!rest.length) {
      await lobbyChannel.publish("room:remove", { roomId: roomMeta.id });
    } else {
      const nextHost = String(roomMeta.hostId) === String(user.id) ? rest[0] : null;
      await lobbyChannel.publish("room:upsert", {
        ...roomMeta,
        players: rest,
        hostId: nextHost ? String(nextHost.id) : roomMeta.hostId,
        hostName: nextHost ? String(nextHost.name) : roomMeta.hostName,
      });
    }

    router.replace("/games/scrabble");
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !user || !roomRef.current) return;

    const message = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      userId: user.id,
      userName: user.name,
      text,
      createdAt: Date.now(),
    };

    setInput("");
    await roomRef.current.publish("chat:message", message);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: topBarBg }]} edges={["top", "bottom"]}>
      <StatusBar style={statusStyle} backgroundColor={topBarBg} translucent={false} />
      <View style={styles.container}>

      <View style={styles.header}>
        <TouchableOpacity onPress={leaveRoom}>
          <Ionicons name="chevron-back" size={22} color={PRIMARY} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{roomMeta?.name || roomNameParam}</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.playersCard}>
        <Text style={styles.playersTitle}>Odadaki Oyuncular ({players.length})</Text>
        <View style={styles.playersWrap}>
          {players.map((p, idx) => (
            <View key={`${p.id}-${idx}`} style={styles.playerPill}>
              <Text style={styles.playerText}>{p.name}</Text>
            </View>
          ))}
          {!players.length ? <Text style={styles.noPlayer}>Oyuncu bilgisi bekleniyor...</Text> : null}
        </View>
      </View>

        <View style={styles.chatCard}>
        <Text style={styles.chatTitle}>Oda Sohbeti</Text>

        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.chatList}
          ListEmptyComponent={<Text style={styles.empty}>Henüz mesaj yok.</Text>}
          renderItem={({ item }) => {
            const mine = String(item.userId) === String(user?.id);
            return (
              <View style={[styles.msgBubble, mine ? styles.msgMine : styles.msgOther]}>
                <Text style={styles.msgName}>{item.userName}</Text>
                <Text style={styles.msgText}>{item.text}</Text>
              </View>
            );
          }}
        />

        <View style={styles.inputRow}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Mesaj yaz"
            placeholderTextColor="#9ca3af"
            style={styles.input}
          />
          <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
            <Ionicons name="send" size={15} color="#fff" />
          </TouchableOpacity>
        </View>
        </View>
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
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    color: "#1f2937",
    marginHorizontal: 12,
  },
  playersCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#f0e5e0",
    borderRadius: 16,
    padding: 12,
  },
  playersTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#374151",
    marginBottom: 8,
  },
  playersWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  playerPill: {
    backgroundColor: "#f8ede9",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  playerText: {
    color: PRIMARY,
    fontWeight: "600",
    fontSize: 12,
  },
  noPlayer: {
    color: "#9ca3af",
    fontSize: 12,
  },
  chatCard: {
    flex: 1,
    marginTop: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#f0e5e0",
    borderRadius: 16,
    padding: 12,
  },
  chatTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#374151",
    marginBottom: 8,
  },
  chatList: {
    gap: 8,
    paddingBottom: 12,
  },
  msgBubble: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: "88%",
  },
  msgMine: {
    alignSelf: "flex-end",
    backgroundColor: "#f5d9d2",
  },
  msgOther: {
    alignSelf: "flex-start",
    backgroundColor: "#f3f4f6",
  },
  msgName: {
    fontSize: 11,
    fontWeight: "700",
    color: "#6b7280",
    marginBottom: 2,
  },
  msgText: {
    fontSize: 13,
    color: "#111827",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "#ece7e4",
    paddingTop: 10,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#eadfdb",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: "#111827",
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    color: "#9ca3af",
    textAlign: "center",
    marginTop: 12,
  },
});
