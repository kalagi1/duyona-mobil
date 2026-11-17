import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  mergeBlockedUserIntoList,
} from "../../lib/blockedUsers";
import {
  blockUserRequest,
  commentQueryKeys,
  deleteCommentRequest,
  editCommentRequest,
  updateCommentInThread,
  removeCommentsByUserFromThread,
  removeCommentFromThread,
  reportCommentRequest,
} from "../../services/commentsService";
import { queryKeys } from "../../services/queryOptions";

export default function useCommentMenuActions(postId, options = {}) {
  const queryClient = useQueryClient();
  const {
    onCommentCountChange,
    onDeleteSuccess,
    onDeleteError,
    onReportSuccess,
    onReportError,
    onBlockSuccess,
    onBlockError,
  } = options;

  const deleteComment = useMutation({
    mutationFn: ({ commentId }) => deleteCommentRequest(commentId),
    onMutate: async ({ commentId }) => {
      const queryKey = commentQueryKeys.postComments(postId);
      await queryClient.cancelQueries({ queryKey });
      const previousComments = queryClient.getQueryData(queryKey);

      queryClient.setQueryData(queryKey, (previous) =>
        removeCommentFromThread(previous || [], commentId)
      );

      return {
        previousComments,
        queryKey,
      };
    },
    onSuccess: (result) => {
      onCommentCountChange?.(-Math.max(1, result?.deleted_count || 1), { post_id: postId, id: result?.comment_id });
      void queryClient.invalidateQueries({ queryKey: commentQueryKeys.postComments(postId) });
      onDeleteSuccess?.(result);
    },
    onError: (error, _variables, context) => {
      if (context?.previousComments) {
        queryClient.setQueryData(context.queryKey, context.previousComments);
      }
      onDeleteError?.(error);
    },
  });

  const editComment = useMutation({
    mutationFn: editCommentRequest,
    onSuccess: (updated) => {
      queryClient.setQueryData(commentQueryKeys.postComments(postId), previous =>
        updateCommentInThread(previous || [], updated.id, old => ({ ...old, body: updated.body, updated_at: updated.updated_at }))
      );
      queryClient.invalidateQueries({ queryKey: commentQueryKeys.postComments(postId) });
    },
  });

  const reportComment = useMutation({
    mutationFn: ({ commentId, reason }) => reportCommentRequest(commentId, reason),
    onSuccess: onReportSuccess,
    onError: onReportError,
  });

  const blockUser = useMutation({
    mutationFn: ({ userId }) => blockUserRequest(userId),
    onSuccess: ({ user_id }) => {
      queryClient.setQueryData(commentQueryKeys.postComments(postId), (previous) =>
        removeCommentsByUserFromThread(previous || [], user_id)
      );
      queryClient.setQueryData(queryKeys.userBlocks(), (previous) =>
        mergeBlockedUserIntoList(previous, {
          id: user_id,
          blocked_user_id: user_id,
          user_id,
        })
      );
      onBlockSuccess?.({ user_id });
    },
    onError: onBlockError,
  });

  return {
    editComment,
    deleteComment,
    reportComment,
    blockUser,
  };
}
