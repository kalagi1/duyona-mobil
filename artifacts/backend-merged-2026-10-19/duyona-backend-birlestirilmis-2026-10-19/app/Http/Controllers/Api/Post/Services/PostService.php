<?php 

namespace App\Http\Controllers\Api\Post\Services;

use App\Http\Controllers\Api\Post\Interfaces\PostRepositoryInterface;
use App\Http\Controllers\Api\Post\Relations\PostComment\Services\PostCommentService;
use App\Http\Controllers\Api\User\Relations\Following\Interfaces\UserFollowingRepositoryInterface;
use App\Http\Controllers\Api\User\Repositories\UserRepository;
use App\Models\Post;

class PostService{
    private $repository; 

    public function __construct(PostRepositoryInterface $repository)
    {
        $this->repository = $repository;
    }

    public function createPost($data){
        return $this->repository->createPost($data);
    }

    public function getFeed($userId){
        $followingIds = app()->make(UserFollowingRepositoryInterface::class)->getFollowingIds($userId);

        if(count($followingIds) > 0){
            $posts = Post::whereIn('user_id', $followingIds) // user.id yerine user_id sütunu
                        ->orderBy('created_at', 'desc')
                        ->take(50) // Elasticsearch size:50 karşılığı
                        ->get();

            return $posts;
        }else{
            return collect(); // boş koleksiyon döndürmek daha Laravel tarzı
        }
    }

    public function increamentLike($postId){
        return $this->repository->increamentLike($postId);
    }

    public function decreamentLike($postId){
        return $this->repository->decreamentLike($postId);
    }

    public function getFeedByUsername($username){
        $user = app()->make('App\Http\Controllers\Api\User\Services\UserService')->getUserByUsername($username);
        if($user){
            $userPosts = $this->repository->getFeedByUsername($username);
            return $userPosts;
        }
        return [];
    }

    public function getPostComments($postId){
        return app()->make(PostCommentService::class)->getPostComments($postId);
    }

    public function increamentComment($postId){
        return $this->repository->increamentComment($postId);
    }
}