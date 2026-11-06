import { resolveMediaUrl } from "./mediaUrl";

export function messageUserAvatar(user) {
  return resolveMediaUrl(user?.profile_image || user?.avatar_url || user?.avatar);
}

export function messageSenderAvatar(message) {
  return messageUserAvatar(message?.user) || messageUserAvatar(message?.sender) ||
    resolveMediaUrl(message?.senderAvatar || message?.sender_avatar_url || message?.sender_profile_image);
}

export function messageSenderIdentity(message) {
  const user = message?.user || {};
  const sender = message?.sender || {};
  return {
    senderId: String(message?.senderId || message?.sender_id || message?.user_id || message?.from_user_id || message?.author_id || message?.owner_id || user.id || sender.id || ""),
    senderName: String(message?.senderName || user.name || sender.name || message?.sender_name || "Kullanıcı"),
    senderUsername: String(message?.senderUsername || user.username || sender.username || message?.sender_username || "").trim().replace(/^@+/, ""),
    senderRole: String(message?.senderRole || user.role || sender.role || message?.sender_role || "user"),
    senderAvatar: messageSenderAvatar(message),
  };
}

export function sameMessageSender(previous, message) {
  const previousId = messageSenderIdentity(previous).senderId;
  const currentId = messageSenderIdentity(message).senderId;
  return Boolean(previousId && currentId && previousId === currentId);
}

export function messageSenderProfileRoute(message) {
  const sender = messageSenderIdentity(message);
  if (!sender.senderId) return null;
  return {
    pathname: "/appointment/detail",
    params: {
      id: sender.senderId,
      name: sender.senderName,
      username: sender.senderUsername,
      role: sender.senderRole,
      profile_image: sender.senderAvatar || "",
      avatar_url: sender.senderAvatar || "",
    },
  };
}
