export function getAvatarInitials(value, fallback = "?") {
  const cleaned = String(value || "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);

  if (!parts.length) {
    return String(fallback || "?").slice(0, 2).toLocaleUpperCase("tr-TR");
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toLocaleUpperCase("tr-TR");
  }

  const first = parts[0]?.[0] || "";
  const last = parts[parts.length - 1]?.[0] || "";
  return `${first}${last}`.toLocaleUpperCase("tr-TR");
}
