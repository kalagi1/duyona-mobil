import { resolvePostContentType } from "./postClassification";

export const PROFILE_POST_TABS = [
  { key: "all", label: "Tümü" },
  { key: "thoughts", label: "Düşünceler" },
  { key: "books", label: "Kitap Notları" },
  { key: "poems", label: "Şiirler" },
  { key: "photos", label: "Fotoğraflar" },
  { key: "videos", label: "Videolar" },
  { key: "audio", label: "Sesler" },
  { key: "reposts", label: "Repostlar" },
];

export function filterProfilePosts(posts, tab) {
  return (Array.isArray(posts) ? posts : []).filter(post => {
    if (tab === "all" || tab === "posts") return true;
    if (tab === "reposts") return Boolean(post?.reposted_by || post?.is_quote || post?.quoted_post_id);
    const media = Array.isArray(post?.media) ? post.media : [];
    const video = Boolean(post?.video_path || post?.video_url) || media.some(item =>
      String(item?.type || item?.mime_type || "").startsWith("video"));
    if (tab === "videos") return video;
    const type = resolvePostContentType(post);
    if (tab === "photos") return !video && type === "post" && media.length > 0;
    if (video) return false;
    return type === ({ thoughts: "thought", books: "book", poems: "poem", audio: "audio" }[tab]);
  });
}
