<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostLike\Services;

use App\Http\Controllers\Api\Post\Relations\PostLike\Interfaces\PostLikeInterface;

class PostLikeService{
    private $repository;

    public function __construct(PostLikeInterface $repository)
    {
        $this->repository = $repository;
    }

    public function addLikeToPost($postId,$userId){
        return $this->repository->addLikeToPost($postId,$userId);
    }

    public function checkLike($postId,$userId){
        return $this->repository->checkLike($postId,$userId);
    }

    public function removeLikeToPost($postId,$userId){
        return $this->repository->removeLikeToPost($postId,$userId);
    }
}