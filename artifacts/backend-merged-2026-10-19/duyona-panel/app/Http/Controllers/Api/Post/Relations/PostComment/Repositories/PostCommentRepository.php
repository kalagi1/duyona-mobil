<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostComment\Repositories;

use App\Http\Controllers\Api\Post\Relations\PostComment\Interfaces\PostCommentRepositoryInterface;
use App\Models\PostComment;

class PostCommentRepository implements PostCommentRepositoryInterface{
    private $model;

    public function __construct(PostComment $model)
    {
        $this->model = $model;
    }

    public function createComment(array $data)
    {
        return $this->model->create($data);
    }

    public function getCommentsByPostId($postId)
    {
        return $this->model->where('post_id', $postId)->orderByDesc('created_at')->whereNull('parent_id')->get();
    }

    public function deleteComment($commentId, $userId)
    {
        return $this->model->where('id', $commentId)->where('user_id', $userId)->delete();
    }

    public function getCommentById($commentId){
        return $this->model->where('id',$commentId)->first();
    }

    public function incrementCommentLikeCount($commentId)
    {
        $comment = $this->getCommentById($commentId);

        return $this->model->where('id',$commentId)->update([
            "like_count" => $comment->like_count + 1
        ]);
    }

    public function decrementCommentLikeCount($commentId){
        $comment = $this->getCommentById($commentId);

        return $this->model->where('id',$commentId)->update([
            "like_count" => $comment->like_count - 1
        ]);
    }
}