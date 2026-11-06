<?php 

namespace App\Http\Controllers\Api\Post\Repositories;

use App\Http\Controllers\Api\Post\Interfaces\PostRepositoryInterface;
use App\Models\Post;

class PostRepository implements PostRepositoryInterface{
    private $model;

    public function __construct(Post $model)
    {
        $this->model = $model;
    }

    public function createPost($data){
        return $this->model->create([
            "content" => $data['text'],
            "user_id" => $data['user_id'],
        ]);
    }

    public function getPostById($postId){
        return $this->model->where('id',$postId)->firstOrFail();
    }

    public function getFeed(){
        return $this->model->orderByDesc('created_at')->get();
    }

    public function increamentLike($postId){
        $post = $this->getPostById($postId);

        return $this->model->where('id',$postId)->update([
            "like_count" => $post->like_count + 1
        ]);
    }

    public function decreamentLike($postId){
        $post = $this->getPostById($postId);

        return $this->model->where('id',$postId)->update([
            "like_count" => $post->like_count - 1
        ]);
    }

    public function getFeedByUsername($username){
        $user = app()->make('App\Http\Controllers\Api\User\Services\UserService')->getUserByUsername($username);
        if($user){
            return $this->model->where('user_id',$user->id)->orderByDesc('created_at')->get();
        }
        return [];
    }

    public function increamentComment($postId){
        $post = $this->getPostById($postId);

        return $this->model->where('id',$postId)->update([
            "comment_count" => $post->comment_count + 1
        ]);
    }
}