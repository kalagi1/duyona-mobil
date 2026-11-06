const startsWithMention = (text, mention) => {
  const handle = String(mention || "").trimEnd();
  return Boolean(handle) && text.startsWith(handle)
    && (text.length === handle.length || /\s/.test(text[handle.length]));
};

export const withReplyMention = (text, mention, previousMention = "") => {
  const draft = String(text || "");
  // A second tap may run before the reply target has updated, so inspect the draft.
  if (!mention || startsWithMention(draft, mention)) return draft;
  let body = draft;
  if (startsWithMention(body, previousMention)) {
    body = body.slice(previousMention.trimEnd().length);
    if (body.startsWith(" ")) body = body.slice(1);
  }
  return `${mention}${body}`;
};
