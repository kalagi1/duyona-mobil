const asArray = (value) => (Array.isArray(value) ? value : []);

const toIdString = (value) => {
  if (value == null) return "";
  const normalized = String(value).trim();
  return normalized.length ? normalized : "";
};

const resolveCandidateId = (...values) => {
  for (const value of values) {
    const normalized = toIdString(value);
    if (normalized) return normalized;
  }
  return "";
};

/** @param {any[]} blockedUsers */
export const getBlockedUserIdSet = (blockedUsers = []) =>
  new Set(
    asArray(blockedUsers)
      .map(
        (item) =>
          resolveCandidateId(
            item?.id,
            item?.blocked_user_id,
            item?.user_id,
            item?.blockedUserId,
            item?.target_user_id,
            item?.targetUserId,
            item?.blocked?.id,
            item?.blocked?.user_id,
            item?.blockedUser?.id,
            item?.blockedUser?.user_id,
            item?.blocked_user?.id,
            item?.blocked_user?.user_id,
            item?.user?.id,
            item?.user?.user_id,
            item?.profile?.id,
          ),
      )
      .filter(Boolean),
  );

export const getPostOwnerId = (post) =>
  resolveCandidateId(
    post?.user?.id,
    post?.user?.user_id,
    post?.user?.profile_id,
    post?.user_id,
    post?.author?.id,
    post?.author?.user_id,
    post?.author_id,
    post?.profile?.id,
    post?.profile_id,
    post?.owner?.id,
    post?.owner_id,
    post?.createdBy?.id,
    post?.created_by,
    post?.creator?.id,
    post?.creator_id,
    post?.account?.id,
    post?.member?.id,
  );

export const filterBlockedPosts = (posts, blockedUsers = []) => {
  const blockedUserIds = getBlockedUserIdSet(blockedUsers);
  if (!blockedUserIds.size) return asArray(posts);
  return asArray(posts).filter((post) => {
    const ownerId = getPostOwnerId(post);
    return !ownerId || !blockedUserIds.has(ownerId);
  });
};

export const isUserBlockedByList = (targetUserId, blockedUsers = []) => {
  const normalizedUserId = toIdString(targetUserId);
  if (!normalizedUserId) return false;
  return getBlockedUserIdSet(blockedUsers).has(normalizedUserId);
};

export const mergeBlockedUserIntoList = (blockedUsers = [], blockedUser) => {
  const normalizedId = resolveCandidateId(
    blockedUser?.id,
    blockedUser?.blocked_user_id,
    blockedUser?.user_id,
    blockedUser?.blockedUserId,
  );

  if (!normalizedId) return asArray(blockedUsers);

  const next = asArray(blockedUsers).filter(
    (item) => resolveCandidateId(item?.id, item?.blocked_user_id, item?.user_id) !== normalizedId,
  );

  return [
    ...next,
    {
      id: normalizedId,
      blocked_user_id: normalizedId,
      user_id: normalizedId,
      ...(blockedUser || {}),
    },
  ];
};

export const removeBlockedUserFromList = (blockedUsers = [], targetUserId) => {
  const normalizedId = toIdString(targetUserId);
  if (!normalizedId) return asArray(blockedUsers);
  return asArray(blockedUsers).filter(
    (item) =>
      resolveCandidateId(
        item?.id,
        item?.blocked_user_id,
        item?.user_id,
        item?.blockedUserId,
        item?.blocked_user?.id,
        item?.blockedUser?.id,
      ) !== normalizedId,
  );
};
