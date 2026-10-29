<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostComment\Relations\PostCommentLike\Services;

use App\Http\Controllers\Api\Post\Relations\PostComment\Relations\PostCommentLike\Interfaces\PostCommentLikeInterface;

class PostCommentLikeService{
    private $repository;

    public function __construct(PostCommentLikeInterface $repository)
    {
        $this->repository = $repository;
    }

    public function addLike($commentId,$userId){
        return $this->repository->addLike($commentId,$userId);
    }

    public function removeLike($commentId,$userId){
        return $this->repository->removeLike($commentId,$userId);
    }
}