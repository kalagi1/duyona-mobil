export function filterSettingsSections(sections, query) {
  const search = String(query || "").trim().toLocaleLowerCase("tr-TR");
  if (!search) return sections;
  return sections.map(section => ({
    ...section,
    items: section.items.filter(item => `${section.title} ${item.label} ${item.description || ""}`.toLocaleLowerCase("tr-TR").includes(search)),
  })).filter(section => section.items.length > 0);
}
