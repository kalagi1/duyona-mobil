import { useQuery } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { fetchRoomDonationHistory } from "../src/services/roomDonationHistory";
import { EmptyState, PRIMARY, SectionCard, SettingsPage, sharedStyles } from "./_settingsShared";

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium" });
const amountFormat = new Intl.NumberFormat("tr-TR");

export default function DonationHistoryScreen() {
  const { data: donations = [], isPending, isError, refetch } = useQuery({
    queryKey: ["room-donations", "received"],
    queryFn: ({ signal }) => fetchRoomDonationHistory(undefined, signal),
    refetchOnMount: "always",
  });

  return (
    <SettingsPage title="Geçmiş Bağışlarım" rightIcon="refresh-outline" onRightPress={() => refetch()}>
      {isPending ? (
        <SnakeLoader accessibilityLabel="Bağışlar yükleniyor" />
      ) : isError && donations.length === 0 ? (
        <EmptyState icon="error-outline" title="Bağışlar yüklenemedi" text="Yenile düğmesiyle tekrar deneyebilirsin." />
      ) : donations.length === 0 ? (
        <EmptyState icon="favorite-border" title="Henüz bağış yok" text="Odalarında aldığın bağışlar burada görünecek." />
      ) : (
        <>
          <Text style={sharedStyles.sub}>Odalarında aldığın bağışlar</Text>
          {donations.map(donation => (
            <SectionCard key={donation.id} style={styles.row}>
              <View style={styles.details}>
                <Text style={sharedStyles.title}>{donation.room_title}</Text>
                <Text style={sharedStyles.sub}>{donation.donor_name}</Text>
                {donation.paid_at && (
                  <Text style={sharedStyles.sub}>{dateFormat.format(new Date(donation.paid_at))}</Text>
                )}
              </View>
              <Text style={styles.amount}>{amountFormat.format(donation.amount)} duyu</Text>
            </SectionCard>
          ))}
        </>
      )}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  details: { flex: 1, gap: 4 },
  amount: { color: PRIMARY, fontWeight: "700" },
});
