<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostComment\Services;

use App\Http\Controllers\Api\Post\Relations\PostComment\Interfaces\PostCommentRepositoryInterface;

class PostCommentService{
    private $repository;

    public function __construct(PostCommentRepositoryInterface $repository)
    {
        $this->repository = $repository;
    }

    public function createComment(array $data)
    {
        return $this->repository->createComment($data);
    }

    public function getPostComments($postId)
    {
        return $this->repository->getCommentsByPostId($postId);
    }

    public function incrementCommentLikeCount($commentId){
        return $this->repository->incrementCommentLikeCount($commentId);
    }

    public function decrementCommentLikeCount($commentId){
        return $this->repository->decrementCommentLikeCount($commentId);
    }
}