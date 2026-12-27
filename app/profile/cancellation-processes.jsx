import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { EmptyState, PRIMARY, SectionCard } from "./_settingsShared";
import apiClient from "../src/lib/apiClient";

const formatRefund = (value) =>
  `${Number(value || 0).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;

const formatDate = (date, time) => {
  if (!date) return "-";
  const value = new Date(`${date}T${time || "00:00"}`);
  if (Number.isNaN(value.getTime())) return "-";
  return value.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

export default function CancellationProcessesScreen() {
  const [items, setItems] = useState([]);
  const [totalRefund, setTotalRefund] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const loadItems = useCallback(async () => {
    try {
      const { data } = await apiClient.get("/appointments/cancellations/my");
      const normalizedItems = Array.isArray(data?.items) ? data.items : [];
      setItems(normalizedItems);
      setTotalRefund(
        normalizedItems
          .filter((item) => String(item?.refund_request_status || item?.refund_status || "").includes("pending"))
          .reduce((sum, item) => sum + Number(item?.refund_amount || 0), 0)
      );
    } catch {
      setItems([]);
      setTotalRefund(0);
    }
  }, []);

  const getStatusMeta = useCallback((item) => {
    const rawStatus = String(item?.refund_request_status || item?.refund_status || "none").toLowerCase();
    if (rawStatus.includes("reject")) {
      return { label: "Reddedildi", bg: "#FEF2F2", border: "#FECACA", text: "#B91C1C" };
    }
    if (rawStatus.includes("approved") || rawStatus.includes("refunded")) {
      return { label: "Onaylandı", bg: "#F0FDF4", border: "#BBF7D0", text: "#166534" };
    }
    if (rawStatus.includes("pending")) {
      return { label: "Talep Oluşturuldu", bg: "#FFF7ED", border: "#FED7AA", text: PRIMARY };
    }
    return { label: "İşlem Yok", bg: "#F8FAFC", border: "#E2E8F0", text: "#64748B" };
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadItems();
    }, [loadItems])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadItems();
    setRefreshing(false);
  }, [loadItems]);

  const refreshControl = useMemo(
    () => <SnakeRefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />,
    [onRefresh, refreshing]
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="İptal Süreçlerim"
          subtitle="İade taleplerinin güncel durumu"
          showBack
          onBackPress={() => router.back()}
          centerTitle={false}
          bordered
          backgroundColor="#FFFFFF"
          iconButtonStyle={styles.headerIconButton}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={refreshControl}
      >
        <View style={styles.summaryRow}>
          <SectionCard style={styles.summaryWideCard}>
            <View style={styles.summaryTop}>
              <View style={styles.summaryIcon}>
                <MaterialIcons name="payments" size={22} color={PRIMARY} />
              </View>
              <View style={styles.summaryStatusPill}>
                <View style={styles.summaryStatusDot} />
                <TurkishUppercaseText style={styles.summaryStatusText}>{items.length} süreç</TurkishUppercaseText>
              </View>
            </View>
            <Text style={styles.summaryLabel}>İade Edilecek Toplam</Text>
            <Text style={styles.summaryAmount}>{formatRefund(totalRefund)}</Text>
            <Text style={styles.summarySub}>
              Beklemedeki iade taleplerinin toplam tutarı burada görünür.
            </Text>
          </SectionCard>
        </View>

        {items.length === 0 ? (
          <SectionCard style={styles.emptyCard}>
            <EmptyState
              icon="receipt-long"
              title="Henüz iade talebin yok"
              text="Randevu iptali sonrası oluşan iade taleplerin bu alanda listelenecek."
              containerStyle={styles.emptyState}
              iconWrapStyle={styles.emptyStateIcon}
            />
          </SectionCard>
        ) : (
          <View style={styles.stack}>
            {items.map((item) => {
              const statusMeta = getStatusMeta(item);
              return (
                <SectionCard key={String(item?.id)} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderText}>
                    <Text style={styles.cardTitle}>{item?.psychologist?.name || "Psikolog"}</Text>
                    <Text style={styles.cardDate}>
                      {formatDate(item?.date, item?.start_time)} • {String(item?.start_time || "").slice(0, 5)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: statusMeta.bg, borderColor: statusMeta.border },
                    ]}
                  >
                    <Text style={[styles.badgeText, { color: statusMeta.text }]}>{statusMeta.label}</Text>
                  </View>
                </View>

                <View style={styles.amountBox}>
                  <Text style={styles.amountLabel}>İade Edilecek Tutar</Text>
                  <Text style={styles.amountValue}>{formatRefund(item?.refund_amount)}</Text>
                </View>

                <View style={styles.reasonBox}>
                  <TurkishUppercaseText style={styles.reasonLabel}>İptal Nedeni</TurkishUppercaseText>
                  <Text style={styles.reasonText}>
                    {item?.cancellation_reason || "Kullanıcı tarafından iptal edildi."}
                  </Text>
                </View>
                {item?.refund_reject_reason ? (
                  <View style={styles.reasonBox}>
                    <TurkishUppercaseText style={styles.reasonLabel}>Red Sebebi</TurkishUppercaseText>
                    <Text style={styles.reasonText}>{item.refund_reject_reason}</Text>
                  </View>
                ) : null}
                </SectionCard>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 36,
  },
  summaryRow: {
    marginBottom: 14,
  },
  summaryWideCard: {
    padding: 16,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  summaryIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${PRIMARY}12`,
  },
  summaryStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FFF7F3",
    borderWidth: 1,
    borderColor: "#F3E1D8",
  },
  summaryStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: PRIMARY,
  },
  summaryStatusText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#A45B34",
    textTransform: "uppercase",
  },
  summaryLabel: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "700",
  },
  summaryAmount: {
    marginTop: 4,
    fontSize: 28,
    color: "#0F172A",
    fontWeight: "800",
  },
  summarySub: {
    marginTop: 8,
    fontSize: 12,
    color: "#64748B",
    lineHeight: 18,
  },
  stack: {
    gap: 12,
  },
  emptyCard: {
    padding: 10,
   ...EMPTY_LAYOUT },
  emptyState: {
    paddingVertical: 28,
    paddingHorizontal: 14,
   ...EMPTY_LAYOUT },
  emptyStateIcon: {
    backgroundColor: `${PRIMARY}12`,
   ...EMPTY_LAYOUT },
  card: {
    gap: 14,
    padding: 16,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  cardDate: {
    marginTop: 4,
    fontSize: 12,
    color: "#64748B",
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
  },
  badgeText: {
    color: "#B45309",
    fontSize: 11,
    fontWeight: "800",
  },
  amountBox: {
    borderRadius: 18,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
    padding: 14,
  },
  amountLabel: {
    fontSize: 12,
    color: "#9A3412",
    fontWeight: "700",
  },
  amountValue: {
    marginTop: 6,
    fontSize: 22,
    color: "#9A3412",
    fontWeight: "800",
  },
  reasonBox: {
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#EEF2F7",
    padding: 14,
  },
  reasonLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "#94A3B8",
    marginBottom: 6,
  },
  reasonText: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 19,
  },
});
