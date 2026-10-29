import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  commentQueryKeys,
  createPostComment,
  insertCommentIntoThread,
} from "../../services/commentsService";

export default function useCreateComment(postId, options = {}) {
  const queryClient = useQueryClient();
  const { onCommentCountChange, onError, onSuccess } = options;

  return useMutation({
    mutationFn: ({ body, parentId = null, attachment = null }) => createPostComment({ postId, body, parentId, attachment }),
    onSuccess: (createdComment, variables) => {
      queryClient.setQueryData(commentQueryKeys.postComments(postId), (previous) =>
        insertCommentIntoThread(previous || [], createdComment, variables?.parentId || null)
      );
      onCommentCountChange?.(1, createdComment, variables);
      onSuccess?.(createdComment, variables);
    },
    onError,
  });
}
