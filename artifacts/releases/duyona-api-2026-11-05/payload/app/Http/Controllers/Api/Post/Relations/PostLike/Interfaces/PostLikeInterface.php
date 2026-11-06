<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostLike\Interfaces;

interface PostLikeInterface{
    public function addLikeToPost($postId,$userId);
    public function removeLikeToPost($userId,$postId);
    public function checkLike($userId,$postId);
}