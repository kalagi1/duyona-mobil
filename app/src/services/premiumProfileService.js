import AsyncStorage from "@react-native-async-storage/async-storage";
import apiClient from "../lib/apiClient";
import { queryClient } from "../lib/queryClient";

export async function refreshPremiumProfile(verifiedState) {
  const { data } = await apiClient.get("/me");
  if (!data?.id) throw new Error("Abonelik durumu yenilenemedi. Lütfen tekrar dene.");
  const profile = verifiedState ? { ...data, is_premium: verifiedState.is_premium, premium_until: verifiedState.premium_until ?? null } : data;
  await queryClient.cancelQueries({ queryKey: ["profile"] });
  await AsyncStorage.setItem("user", JSON.stringify(profile));
  queryClient.setQueryData(["profile"], profile);
  await queryClient.invalidateQueries({ queryKey: ["rooms"] });
  return profile;
}
