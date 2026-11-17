import { shareContent } from "./shareContent";
import { contentShareUrl } from "./shareLinks";

export function postShareUrl(postId, media) {
  return contentShareUrl("post", postId, media);
}

export function sharePost(post, media) {
  return shareContent("post", post?.id, { title: "Gönderiyi paylaş", message: "Duyona gönderisi", media });
}
