import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  commentQueryKeys,
  toggleCommentLikeRequest,
  updateCommentInThread,
} from "../../services/commentsService";

export default function useToggleCommentLike(postId, options = {}) {
  const queryClient = useQueryClient();
  const { onError } = options;

  return useMutation({
    mutationFn: ({ commentId }) => toggleCommentLikeRequest(commentId),
    onMutate: async ({ commentId, liked, likesCount }) => {
      const queryKey = commentQueryKeys.postComments(postId);
      const previousComments = queryClient.getQueryData(queryKey);
      const nextLiked = !Boolean(liked);
      const nextLikesCount = Math.max(0, Number(likesCount || 0) + (nextLiked ? 1 : -1));

      queryClient.setQueryData(queryKey, (previous) =>
        updateCommentInThread(previous || [], Number(commentId), (comment) => ({
          ...comment,
          is_liked_by_me: nextLiked,
          likes_count: nextLikesCount,
          like_pending: true,
        }))
      );

      return {
        previousComments,
        queryKey,
        nextLiked,
        nextLikesCount,
      };
    },
    onError: (error, _variables, context) => {
      if (context?.previousComments) {
        queryClient.setQueryData(context.queryKey, context.previousComments);
      }
      onError?.(error);
    },
    onSuccess: (result, variables, context) => {
      queryClient.setQueryData(context?.queryKey || commentQueryKeys.postComments(postId), (previous) =>
        updateCommentInThread(previous || [], Number(variables?.commentId), (comment) => ({
          ...comment,
          is_liked_by_me: Boolean(result?.liked ?? context?.nextLiked),
          likes_count: Number(result?.likes_count ?? context?.nextLikesCount ?? comment?.likes_count ?? 0),
          like_pending: false,
        }))
      );
    },
  });
}
