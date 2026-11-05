import { Platform, Share } from "react-native";
import { Alert } from "./feedback/store";

export function postShareUrl(postId, media) {
  const query = `id=${encodeURIComponent(postId)}` + (media ? `&media=${media.kind}&media_index=${media.index || 0}` : '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/post/detail?${query}`;
  return `duyonaexpo2://post/detail?${query}`;
}

export async function sharePost(post, media) {
  const url = postShareUrl(post.id, media);
  try {
    await Share.share(Platform.OS === 'ios'
      ? { title: 'Gönderiyi paylaş', message: 'Duyona gönderisi', url }
      : { title: 'Gönderiyi paylaş', message: `Duyona gönderisi\n${url}` });
  } catch { Alert.alert('Paylaşım', 'Paylaşım açılamadı. Lütfen tekrar deneyin.'); }
}
