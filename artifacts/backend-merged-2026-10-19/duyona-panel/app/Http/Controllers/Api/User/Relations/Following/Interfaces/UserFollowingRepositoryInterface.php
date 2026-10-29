<?php

namespace App\Http\Controllers\Api\User\Relations\Following\Interfaces;

interface UserFollowingRepositoryInterface{
    public function followUser($followerId,$followingId,$followStatus);
    public function unFollowUser($followerId,$followingId);
    public function isFollowing($followerId,$followingId);
    public function followRequestCheck($followerId,$followingId);
    public function updateFollowStatus($followerId,$followingId,$followStatus);
    public function getFollowingIds($userId);
    public function getFollowers($userId);
}