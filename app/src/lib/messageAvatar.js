import { resolveMediaUrl } from "./mediaUrl";

export function messageUserAvatar(user) {
  return resolveMediaUrl(user?.profile_image || user?.avatar_url || user?.avatar);
}

export function messageSenderAvatar(message) {
  return messageUserAvatar(message?.user) || messageUserAvatar(message?.sender) ||
    resolveMediaUrl(message?.senderAvatar || message?.sender_avatar_url || message?.sender_profile_image);
}
