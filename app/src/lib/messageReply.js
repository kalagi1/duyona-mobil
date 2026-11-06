import { storyReplyPreview } from "./storyReply.js";

export function replyFields(message, myUserId) {
  if (!message) return {};
  const senderId = String(message.senderId ?? message.user_id ?? message.sender_id ?? '');
  return {
    replyToId: String(message.id),
    replyText: String(message.text ?? message.message ?? ''),
    replyMine: message.mine ?? (senderId && myUserId ? senderId === String(myUserId) : null),
    replySenderName: message.senderName || message.sender_name || message.user?.name || null,
    replyAttachmentType: message.attachmentType || message.attachment_type || null,
    replyAttachmentUrl: message.attachmentUrl || message.attachment_url || null,
    replyDeleted: Boolean(message.isDeleted || message.is_deleted),
  };
}

export function replyPreview(message, original, { isGroup = false, targetName = '', myUserId } = {}) {
  if (!message?.replyToId) return null;
  const reply = original ? replyFields(original, myUserId) : message;
  const deleted = reply.replyDeleted;
  const text = deleted ? 'Bu mesaj silindi' : storyReplyPreview(reply.replyText)?.trim() || ({ audio: 'Sesli mesaj', image: 'Fotoğraf', video: 'Video' }[reply.replyAttachmentType]) || 'Mesaj artık mevcut değil';
  return {
    name: reply.replyMine ? 'Sen' : (reply.replySenderName && reply.replySenderName !== 'Kullanıcı' ? reply.replySenderName : isGroup ? 'Kullanıcı' : targetName || 'Kullanıcı'),
    text,
    image: !deleted && reply.replyAttachmentType === 'image' ? reply.replyAttachmentUrl : null,
  };
}
