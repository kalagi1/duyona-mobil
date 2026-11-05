import { useQuery } from "@tanstack/react-query";
import { QUERY_TTL } from "../../lib/queryClient";
import {
  commentQueryKeys,
  COMMENTS_STALE_TIME,
  fetchPostComments,
} from "../../services/commentsService";

export const postCommentsQueryOptions = (postId, overrides = {}) => ({
  queryKey: commentQueryKeys.postComments(postId),
  queryFn: ({ signal }) => fetchPostComments(postId, signal),
  enabled: Boolean(postId),
  staleTime: COMMENTS_STALE_TIME,
  gcTime: QUERY_TTL.PROFILE,
  ...overrides,
});

export default function usePostComments(postId, options = {}) {
  return useQuery({
    placeholderData: (previousData) => previousData,
    ...postCommentsQueryOptions(postId, options),
  });
}
