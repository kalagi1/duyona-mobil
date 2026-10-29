<?php 

namespace App\Http\Controllers\Api\User\Relations\Following\Services;

use App\Http\Controllers\Api\User\Relations\Following\Interfaces\UserFollowingRepositoryInterface;

class UserFollowingService{
    private $repository;

    public function __construct(UserFollowingRepositoryInterface $repository)
    {
        $this->repository = $repository;
    }

    public function followUser($followerId,$followingId,$followStatus){
        return $this->repository->followUser($followerId,$followingId,$followStatus);
    }

    public function unFollowUser($followerId,$followingId){
        return $this->repository->unFollowUser($followerId,$followingId);
    }

    public function isFollowing($followerId,$followingId){
        return $this->repository->isFollowing($followerId,$followingId);
    }

    public function followRequestCheck($followerId,$followingId){
        return $this->repository->followRequestCheck($followerId,$followingId);
    }

    public function updateFollowStatus($followerId,$followingId,$followStatus){
        return $this->repository->updateFollowStatus($followerId,$followingId,$followStatus);
    }
}