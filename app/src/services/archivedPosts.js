import AsyncStorage from "@react-native-async-storage/async-storage";

const ARCHIVED_POSTS_KEY = "duyona.archived.posts.v1";

const asArray = (value) => (Array.isArray(value) ? value : []);

export async function getArchivedPosts() {
  try {
    const raw = await AsyncStorage.getItem(ARCHIVED_POSTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return asArray(parsed).sort(
      (a, b) => Number(b?._archived_at || 0) - Number(a?._archived_at || 0)
    );
  } catch {
    return [];
  }
}

export async function saveArchivedPost(post) {
  if (!post?.id) return;
  const existing = await getArchivedPosts();
  const filtered = existing.filter((item) => Number(item?.id || 0) !== Number(post.id));
  const next = [
    {
      ...post,
      _archived_at: Date.now(),
    },
    ...filtered,
  ];
  await AsyncStorage.setItem(ARCHIVED_POSTS_KEY, JSON.stringify(next));
}

export async function removeArchivedPost(postId) {
  if (!postId) return;
  const existing = await getArchivedPosts();
  const next = existing.filter((item) => Number(item?.id || 0) !== Number(postId));
  await AsyncStorage.setItem(ARCHIVED_POSTS_KEY, JSON.stringify(next));
}
