import { Ionicons } from "@expo/vector-icons";

export function isPremiumActive(user) {
  const premium = [true, 1, "1"].includes(user?.is_premium);
  if (!premium) return false;
  if (!user?.premium_until) return true;
  const expiresAt = Date.parse(String(user.premium_until).replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T"));
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

export default function PremiumBadge({ user, size = 16, variant = "icon" }) {
  const showBadge = variant === "profile"
    ? [true, 1, "1"].includes(user?.has_premium_badge ?? user?.is_premium)
    : isPremiumActive(user);
  if (!showBadge) return null;
  return <Ionicons name="diamond" accessibilityLabel="Premium üye" size={size} color="#C28A21" style={{ marginLeft: 5 }} />;
}
