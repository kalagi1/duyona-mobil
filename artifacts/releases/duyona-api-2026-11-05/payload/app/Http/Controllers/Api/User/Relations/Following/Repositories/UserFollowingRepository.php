<?php 

namespace App\Http\Controllers\Api\User\Relations\Following\Repositories;

use App\Http\Controllers\Api\User\Relations\Following\Interfaces\UserFollowingRepositoryInterface;
use App\Models\Follow;

class UserFollowingRepository implements UserFollowingRepositoryInterface{
    private $model;
    
    public function __construct(Follow $model)
    {
        $this->model = $model;
    }

    public function followUser($followerId,$followingId,$followStatus){
        return $this->model->create([
            "follower_id" => $followerId,
            "following_id" => $followingId,
            "following_status" => $followStatus
        ]);
    }

    public function updateFollowStatus($followerId,$followingId,$followStatus){
        return $this->model->where('follower_id',$followerId)->where('following_id',$followingId)->update([
            "following_status" => $followStatus
        ]);
    }

    public function unFollowUser($followerId,$followingId){
        return $this->model->where('follower_id',$followerId)->where('following_id',$followingId)->delete();
    }

    public function isFollowing($followerId,$followingId){
        return $this->model->where('follower_id',$followerId)->where('following_id',$followingId)->where('following_status',1)->exists();
    }

    public function followRequestCheck($followerId,$followingId){
        return $this->model->where('follower_id',$followerId)->where('following_id',$followingId)->where('following_status',0)->exists();
    }

    public function getFollowingIds($userId)
    {
        return $this->model->where('follower_id',$userId)->pluck('following_id')->toArray();
    }

    public function getFollowers($userId)
    {
        return $this->model->with("following")->where('follower_id',$userId)->get();
    }
}