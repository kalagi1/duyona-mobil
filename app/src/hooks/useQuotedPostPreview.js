import { useQuery } from "@tanstack/react-query";
import apiClient from "../lib/apiClient";
import { unwrapPostResponse } from "../lib/postNotification";

// Older APIs omit quote ancestry from embedded previews. Fetch only the direct
// parent's detail, sharing the request across cards; never walk the whole chain.
export default function useQuotedPostPreview(post) {
  const legacy = !!post?.id && !Object.prototype.hasOwnProperty.call(post, "quoted_post_id");
  const query = useQuery({
    queryKey: ["quote-preview", String(post?.id || "")],
    enabled: legacy,
    staleTime: 60_000,
    gcTime: 300_000,
    retry: 1,
    queryFn: async ({ signal }) => {
      try {
        const { data } = await apiClient.get(`/posts/${encodeURIComponent(String(post.id))}`, { signal });
        const resolved = unwrapPostResponse(data, post.id);
        if (!resolved) throw new Error("Alıntı yüklenemedi.");
        return resolved.can_repost === false || resolved.is_anonymous || resolved.user?.is_private_account
          ? null : resolved;
      } catch (error) {
        if ([403, 404, 410].includes(error?.response?.status)) return null;
        throw error;
      }
    },
  });
  return {
    post: legacy && query.data !== undefined ? query.data : post,
    pending: legacy && query.isPending,
    failed: legacy && query.isError,
    retry: query.refetch,
  };
}
