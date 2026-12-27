import { EMPTY_DESCRIPTION } from "../../src/theme/emptyState";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import SnakeLoader from "../SnakeLoader";
import apiClient from "../../src/lib/apiClient";

export default function EducationCard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchEducations = async () => {
      try {
        const { data } = await apiClient.get("/educations");
        if (isMounted) {
          setItems(data || []);
        }
      } catch (err) {
        if (isMounted) {
          setItems([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchEducations();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <>
      <Text style={styles.title}>Eğitim</Text>

      {loading ? (
        <View style={styles.loadingBox}>
          <SnakeLoader size="small" />
        </View>
      ) : items.length === 0 ? (
        <Text style={styles.emptyText}>Henüz eğitim bilgisi eklenmedi.</Text>
      ) : (
        items.map((item, index) => (
          <View key={item.id || index}>
            <Text style={styles.itemText}>
              {item.degree || "Bölüm"} {item.field ? `- ${item.field}` : ""}
            </Text>
            <Text style={styles.subText}>
              {item.school || "-"} • {item.start_year || "-"} -{" "}
              {item.is_continue ? "Devam" : item.end_year || "-"}
            </Text>
            <Text style={item.is_approved ? styles.approved : styles.pending}>
              {item.is_approved ? "Onaylandı" : "Onay Bekliyor"}
            </Text>

            {index !== items.length - 1 && (
              <View style={styles.divider} />
            )}
          </View>
        ))
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,

    // iOS shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,

    // Android shadow
    elevation: 4,
  },

  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A", // koyu lacivert/siyah
    marginBottom: 12,
  },

  itemText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#0F172A",
    paddingTop: 10,
  },
  subText: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 4,
  },
  approved: {
    fontSize: 12,
    color: "#1E7A3C",
    fontWeight: "600",
    marginTop: 6,
    paddingBottom: 10,
  },
  pending: {
    fontSize: 12,
    color: "#A34A38",
    fontWeight: "600",
    marginTop: 6,
    paddingBottom: 10,
  },
  loadingBox: {
    paddingVertical: 12,
  },
  emptyText: {
    fontSize: 13,
    color: "#6B7280",
    paddingVertical: 10,
   ...EMPTY_DESCRIPTION },

  divider: {
    height: 1,
    backgroundColor: "#E2E8F0",
  },
});
