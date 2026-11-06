<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostComment\Relations\PostCommentLike\Repositories;

use App\Http\Controllers\Api\Post\Relations\PostComment\Relations\PostCommentLike\Interfaces\PostCommentLikeInterface;
use App\Models\PostCommentLike;

class PostCommentLikeRepository implements PostCommentLikeInterface{
    private $model;

    public function __construct(PostCommentLike $model)
    {
        $this->model = $model;
    }

    public function addLike($commentId, $userId)
    {
        return $this->model->create([
            "comment_id" => $commentId,
            "user_id" => $userId
        ]);
    }

    public function removeLike($commentId, $userId)
    {
        return $this->model->where('comment_id',$commentId)->where('user_id',$userId)->delete();
    }
}