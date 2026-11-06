export function agendaDateLabel(value) {
  if (!value || typeof value !== "string") return "";
  // A date-only publication date should not shift with the device's UTC offset.
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value.replace(/^(\d{4}-\d{2}-\d{2}) /, "$1T");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

export function agendaCategoryLabel(agenda) {
  return (typeof agenda.category === "string" ? agenda.category : agenda.category?.name) || agenda.badge || "Gündem";
}
