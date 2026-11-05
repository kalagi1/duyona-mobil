import AsyncStorage from "@react-native-async-storage/async-storage";

export const STORY_DRAFTS_KEY = "@duyona_story_drafts";

const ensureArray = (value) => (Array.isArray(value) ? value : []);

export async function readStoryDrafts() {
  try {
    const raw = await AsyncStorage.getItem(STORY_DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return ensureArray(parsed);
  } catch {
    return [];
  }
}

export async function writeStoryDrafts(drafts) {
  await AsyncStorage.setItem(STORY_DRAFTS_KEY, JSON.stringify(ensureArray(drafts)));
}

export async function saveStoryDraft(payload) {
  const drafts = await readStoryDrafts();
  const nextDraft = {
    id: payload?.id || `story-draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: String(payload?.title || "").trim(),
    caption: String(payload?.caption || ""),
    storyAudience: payload?.storyAudience || "public",
    storyTexts: ensureArray(payload?.storyTexts),
    storyMediaTransform: payload?.storyMediaTransform || { scale: 1, translateX: 0, translateY: 0, rotation: 0 },
    storyDrawPaths: ensureArray(payload?.storyDrawPaths),
    storyLocationSticker: payload?.storyLocationSticker || null,
    storyGridTemplateId: payload?.storyGridTemplateId || null,
    assets: ensureArray(payload?.assets),
    updatedAt: new Date().toISOString(),
  };

  const withoutCurrent = drafts.filter((item) => String(item?.id) !== String(nextDraft.id));
  const nextDrafts = [nextDraft, ...withoutCurrent].sort(
    (a, b) => new Date(b?.updatedAt || 0).getTime() - new Date(a?.updatedAt || 0).getTime()
  );
  await writeStoryDrafts(nextDrafts);
  return nextDraft;
}

export async function getStoryDraftById(id) {
  const drafts = await readStoryDrafts();
  return drafts.find((item) => String(item?.id) === String(id)) || null;
}

export async function deleteStoryDraft(id) {
  const drafts = await readStoryDrafts();
  const nextDrafts = drafts.filter((item) => String(item?.id) !== String(id));
  await writeStoryDrafts(nextDrafts);
}
