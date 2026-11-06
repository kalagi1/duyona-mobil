export type AvatarFields = { avatar_url?: string | null; profile_image?: string | null };
export type StoryUserIdentity = AvatarFields & { id?: string | number; name?: string | null; username?: string | null; avatar?: string | null };
// Avatar metadata is optional on older API responses; bad metadata must not hide a person.
export function avatarFields(value: any): AvatarFields {
  const fields: AvatarFields = {};
  for (const key of ['avatar_url', 'profile_image'] as const) {
    if (!value || !Object.hasOwn(value, key)) continue;
    const raw = value[key];
    fields[key] = typeof raw === 'string' && raw.trim() && !['null', 'undefined'].includes(raw.trim().toLowerCase()) ? raw.trim() : null;
  }
  return fields;
}
