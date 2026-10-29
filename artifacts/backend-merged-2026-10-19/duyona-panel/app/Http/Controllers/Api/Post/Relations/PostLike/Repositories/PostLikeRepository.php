<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostLike\Repositories;

use App\Http\Controllers\Api\Post\Relations\PostLike\Interfaces\PostLikeInterface;
use App\Models\PostLike;

class PostLikeRepository implements PostLikeInterface{
    private $model;

    public function __construct(PostLike $model)
    {
        $this->model = $model;
    }

    public function addLikeToPost($postId, $userId)
    {
        return $this->model->create([
            "user_id" => $userId,
            "post_id" => $postId
        ]);
    }

    public function checkLike($postId, $userId)
    {
        return $this->model->where('user_id',$userId)->where('post_id',$postId)->first();
    }

    public function removeLikeToPost($postId, $userId)
    {
        return $this->model->where('user_id',$userId)->where('post_id',$postId)->delete();
    }
}