import { StatusBar } from "expo-status-bar";
import { useIsFocused } from "../src/lib/safeNavigation";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import ProfileScreen from "../components/ProfileScreen";
import ProfileLoadingScreen from "../components/ProfileLoadingScreen";
import { getAccountRevision, isCurrentAccountRevision, readActiveAccount, subscribeActiveAccount } from "../src/services/accountSessions";

export default function PsychologistDetailScreen() {
  const params = useLocalSearchParams();
  const isFocused = useIsFocused();
  const id = params?.id ? String(params.id) : undefined;
  const [activeUserId, setActiveUserId] = useState(undefined);

  useEffect(() => {
    let mounted = true;
    const update = user => setActiveUserId(user?.id == null ? null : String(user.id));
    const unsubscribe = subscribeActiveAccount(update);
    const revision = getAccountRevision();
    readActiveAccount().then(
      session => {
        if (mounted && isCurrentAccountRevision(revision)) update(session?.user);
      },
      () => {
        if (mounted && isCurrentAccountRevision(revision)) update(null);
      },
    );
    return () => { mounted = false; unsubscribe(); };
  }, []);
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

  if (!id || activeUserId === id) return <Redirect href="/profile" />;
  if (activeUserId === undefined) return <ProfileLoadingScreen isOwnProfile={false} />;

  return <>
    {isFocused && <StatusBar style="dark" backgroundColor="transparent" translucent animated={false} />}
    <ProfileScreen key={id || "own"} profileId={id} profileRole={role} initialProfile={initialProfile} />
  </>;
}
