import { useEffect } from 'react';
import { useProfileQuery } from '../src/hooks/useAppQueries';
import { setNotificationOwner } from '../src/services/notificationSync';
import { registerForcedLogoutTeardown } from '../src/services/sessionGuard';
export default function NotificationSync() {
  const profile = useProfileQuery({ enabled: false, placeholderData: undefined });
  const id = Number(profile.data?.id);
  useEffect(() => { setNotificationOwner(id); return () => setNotificationOwner(null); }, [id]);
  useEffect(() => registerForcedLogoutTeardown(() => setNotificationOwner(null)), []);
  return null;
}
