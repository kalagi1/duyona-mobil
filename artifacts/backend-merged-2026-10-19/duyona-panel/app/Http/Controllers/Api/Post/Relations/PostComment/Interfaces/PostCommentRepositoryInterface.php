<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostComment\Interfaces;

interface PostCommentRepositoryInterface 
{
    public function createComment(array $data);
    public function getCommentsByPostId($postId);
    public function deleteComment($commentId, $userId);
    public function incrementCommentLikeCount($commentId);
    public function decrementCommentLikeCount($commentId);
}