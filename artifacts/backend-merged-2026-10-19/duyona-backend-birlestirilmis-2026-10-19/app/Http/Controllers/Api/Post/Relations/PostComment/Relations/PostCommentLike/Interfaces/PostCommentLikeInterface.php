<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostComment\Relations\PostCommentLike\Interfaces;

interface PostCommentLikeInterface{
    public function addLike($commentId,$userId);
    public function removeLike($commentId,$userId);
}