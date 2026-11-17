import { getAccountRevision, saveActiveProfile } from "./accountSessions";
import apiClient from "../lib/apiClient";
import { queryClient } from "../lib/queryClient";

export async function refreshPremiumProfile(verifiedState, expectedUserId) {
  const revision = getAccountRevision();
  const { data } = await apiClient.get("/me");
  if (!data?.id) throw new Error("Abonelik durumu yenilenemedi. Lütfen tekrar dene.");
  if (expectedUserId && String(data.id) !== String(expectedUserId)) throw new Error("Abonelik hesabı değişti.");
  const profile = {
    ...data,
    has_premium_badge: data.is_premium,
    ...(verifiedState && {
      is_premium: verifiedState.is_premium,
      premium_until: verifiedState.premium_until ?? null,
    }),
  };
  await queryClient.cancelQueries({ queryKey: ["profile"] });
  if (!await saveActiveProfile(profile, revision)) throw new Error("Abonelik hesabı değişti.");
  queryClient.setQueryData(["profile"], profile);
  await queryClient.invalidateQueries({ queryKey: ["rooms"] });
  return profile;
}
