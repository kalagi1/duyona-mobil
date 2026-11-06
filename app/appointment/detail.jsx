import { StatusBar } from "expo-status-bar";
import { useIsFocused } from "../src/lib/safeNavigation";
import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import ProfileScreen from "../components/ProfileScreen";

export default function PsychologistDetailScreen() {
  const params = useLocalSearchParams();
  const isFocused = useIsFocused();
  const id = params?.id ? String(params.id) : undefined;
  // A user ID alone does not imply a psychologist; resolve identity through the user API.
  const role = params?.role ? String(params.role) : "user";
  const name = params?.name ? String(params.name) : undefined;
  const username = params?.username ? String(params.username).replace(/^@+/, "") : undefined;
  const profileImage = params?.profile_image ? String(params.profile_image) : undefined;
  const avatarUrl = params?.avatar_url ? String(params.avatar_url) : undefined;

  const initialProfile = useMemo(
    () =>
      id
        ? {
            id: Number(id),
            role,
            username: username || "",
            name: name || "",
            full_name: name || "",
            profile_image: profileImage || "",
            avatar_url: avatarUrl || "",
          }
        : undefined,
    [id, role, name, username, profileImage, avatarUrl],
  );

  return <>
    {isFocused && <StatusBar style="dark" backgroundColor="transparent" translucent animated={false} />}
    <ProfileScreen key={id || "own"} profileId={id} profileRole={role} initialProfile={initialProfile} />
  </>;
}
