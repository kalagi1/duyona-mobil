import { Ionicons } from "@expo/vector-icons";

export default function PremiumBadge({ user, size = 16 }) {
  const premium = user?.is_premium === true || user?.is_premium === 1 || user?.is_premium === "1";
  if (!premium) return null;

  return (
    <Ionicons
      name="diamond"
      accessibilityLabel="Premium üye"
      size={size}
      color="#C28A21"
      style={{ marginLeft: 5 }}
    />
  );
}
