export const ROOM_TAG_GROUPS = [
  {
    key: "emotion",
    title: "Duygu Kategorileri",
    items: ["Kaygı & Panik", "Depresyon", "Yalnızlık", "Öfke Yönetimi", "Yas & Kayıp"],
  },
  {
    key: "topic",
    title: "Konu Kategorileri",
    items: ["İlişkiler", "Aile", "İş & Kariyer", "Özgüven", "Travma"],
  },
  {
    key: "mood",
    title: "Ruh Hali Etiketleri",
    items: ["Dinlemek istiyorum", "Konuşmak istiyorum", "Sadece buradayım"],
  },
];

const fixTurkishEncoding = (value = "") => {
  const text = String(value || "");
  const replacements = {
    "Ã§": "ç",
    "Ã‡": "Ç",
    "ÄŸ": "ğ",
    "Äž": "Ğ",
    "Ä±": "ı",
    "Ä°": "İ",
    "Ã¶": "ö",
    "Ã–": "Ö",
    "ÅŸ": "ş",
    "Åž": "Ş",
    "Ã¼": "ü",
    "Ãœ": "Ü",
  };

  return Object.entries(replacements).reduce(
    (result, [broken, correct]) => result.split(broken).join(correct),
    text
  );
};

export const normalizeCategoryLikeItem = (item) => ({
  ...item,
  title: fixTurkishEncoding(item?.title || item?.name || ""),
  name: fixTurkishEncoding(item?.name || item?.title || ""),
});

const normalizeLookupKey = (value = "") =>
  fixTurkishEncoding(value)
    .toLocaleLowerCase("tr-TR")
    .replace(/&/g, " ve ")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const keysMatch = (a, b) => a === b || a.includes(b) || b.includes(a);

const findBestCategoryMatch = (list = [], group) => {
  if (!group || !Array.isArray(list) || list.length === 0) return null;

  const groupKeys = [group.title, ...group.items].map(normalizeLookupKey).filter(Boolean);

  return (
    list.find((category) => {
      const categoryKey = normalizeLookupKey(category?.title || category?.name || "");
      return Boolean(categoryKey) && groupKeys.some((groupKey) => keysMatch(categoryKey, groupKey));
    }) || list[0] || null
  );
};

const findBestTagMatch = (list = [], label = "") => {
  const targetKey = normalizeLookupKey(label);
  if (!targetKey) return null;

  const keyed = list
    .map((tag) => ({ tag, key: normalizeLookupKey(tag?.title || tag?.name || "") }))
    .filter((entry) => entry.key);
  const match =
    keyed.find((entry) => entry.key === targetKey) ||
    keyed.find((entry) => keysMatch(entry.key, targetKey));

  return match?.tag || null;
};

// Seçim: { emotion: ["Depresyon"], topic: ["Aile"] }. Bir grup diğerinin seçimini silmez.
export const toggleRoomTag = (selection, groupKey, label) => {
  const current = selection[groupKey] || [];
  return {
    ...selection,
    [groupKey]: current.includes(label)
      ? current.filter((item) => item !== label)
      : [...current, label],
  };
};

// Kartlar ilk birkaç etiketi gösterdiği için her gruptan sırayla birer etiket alınır.
const orderedSelection = (selection) => {
  const perGroup = ROOM_TAG_GROUPS.map((group) =>
    group.items
      .filter((label) => (selection[group.key] || []).includes(label))
      .map((label) => ({ group, label }))
  );
  const longest = Math.max(...perGroup.map((items) => items.length));
  return Array.from({ length: longest }, (_, index) => perGroup.map((items) => items[index]))
    .flat()
    .filter(Boolean);
};

// Sunucu odada tek ana kategori tutuyor: seçim yapılan ilk grup, hiç seçim yoksa ilk grup.
export const resolveRoomCategoryId = (selection, categories) => {
  const group =
    ROOM_TAG_GROUPS.find((item) => (selection[item.key] || []).length > 0) || ROOM_TAG_GROUPS[0];
  return findBestCategoryMatch(categories, group)?.id || null;
};

// Sunucuda karşılığı bulunamayan etiketin id'si null kalır.
export const resolveRoomTags = (selection, categories, roomTags) =>
  orderedSelection(selection).map(({ group, label }) => {
    const groupCategoryId = findBestCategoryMatch(categories, group)?.id;
    const candidates = roomTags.filter(
      (tag) => String(tag?.category_id) === String(groupCategoryId)
    );
    return { id: findBestTagMatch(candidates, label)?.id || null, title: label };
  });

// Sunucu odanın etiketlerini başlık olarak döndürür; düzenleme ekranındaki seçime çevrilir.
export const selectionFromTagTitles = (titles) => {
  const keys = new Set((titles || []).map(normalizeLookupKey));
  return Object.fromEntries(
    ROOM_TAG_GROUPS.map((group) => [
      group.key,
      group.items.filter((label) => keys.has(normalizeLookupKey(label))),
    ])
  );
};

export const isSameTagSelection = (first, second) =>
  ROOM_TAG_GROUPS.every(({ key, items }) =>
    items.every(
      (label) => (first[key] || []).includes(label) === (second[key] || []).includes(label)
    )
  );

// Düzenlemede gönderilecek alanlar. Seçilen bir etiketin sunucudaki karşılığı bulunamazsa null döner;
// eksik listeyle kaydetmek o etiketi odadan silerdi.
export const resolveEditedRoomTags = (room, selection, categories, roomTags) => {
  const selectedIds = resolveRoomTags(selection, categories, roomTags).map((tag) => tag.id);
  if (selectedIds.some((id) => !id)) return null;

  // Ekranda seçeneği olmayan etiketler (panelden eklenenler) odada kalır.
  const labelKeys = new Set(ROOM_TAG_GROUPS.flatMap((group) => group.items).map(normalizeLookupKey));
  const otherTags = (room.tags || [])
    .filter((title) => !labelKeys.has(normalizeLookupKey(title)))
    .map((title) => {
      const key = normalizeLookupKey(title);
      return roomTags.find((tag) => normalizeLookupKey(tag.title) === key)?.id || title;
    });
  const fields = { tags: [...new Set([...selectedIds, ...otherTags])] };

  // Ana kategori, kendi grubundan etiket kaldığı sürece değişmez.
  const categoryIds = ROOM_TAG_GROUPS.filter((group) => (selection[group.key] || []).length > 0).map(
    (group) => findBestCategoryMatch(categories, group).id
  );
  if (categoryIds.length > 0 && !categoryIds.some((id) => String(id) === String(room.category_id))) {
    fields.category_id = categoryIds[0];
  }
  return fields;
};
