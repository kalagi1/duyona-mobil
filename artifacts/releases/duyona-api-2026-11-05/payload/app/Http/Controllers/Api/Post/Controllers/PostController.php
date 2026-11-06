<?php

namespace App\Http\Controllers\Api\Post\Controllers;

use App\Http\Controllers\Api\Post\Relations\PostComment\Relations\PostCommentLike\Requests\AddPostCommentLikeRequest;
use App\Http\Controllers\Api\Post\Relations\PostComment\Relations\PostCommentLike\Requests\RemovePostCommentLikeRequest;
use App\Http\Controllers\Api\Post\Relations\PostComment\Relations\PostCommentLike\Services\PostCommentLikeService;
use App\Http\Controllers\Api\Post\Relations\PostComment\Requests\PostCommentReplyRequest;
use App\Http\Controllers\Api\Post\Relations\PostComment\Requests\PostCommentRequest;
use App\Http\Controllers\Api\Post\Relations\PostComment\Resources\PostCommentResource;
use App\Http\Controllers\Api\Post\Relations\PostComment\Services\PostCommentService;
use App\Http\Controllers\Api\Post\Relations\PostImage\Services\PostImageService;
use App\Http\Controllers\Api\Post\Relations\PostLike\Services\PostLikeService;
use App\Http\Controllers\Api\Post\Requests\AddLikeRequest;
use App\Http\Controllers\Api\Post\Requests\CreatePostRequest;
use App\Http\Controllers\Api\Post\Resources\PostResource;
use App\Http\Controllers\Api\Post\Services\PostService;
use App\Http\Controllers\Api\User\Services\UserService;
use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Response;
use Throwable;

class PostController extends Controller
{
    private $service;

    public function __construct(PostService $service)
    {
        $this->service = $service;
    }

    public function publish(CreatePostRequest $request){
        try{
            $postData = $request->all();
            $postData['user_id'] = Auth::guard("sanctum")->user()->id;
            $post = $this->service->createPost($postData);
            if($request->file('images')){
                app()->make(PostImageService::class)->addImagesToPostImage($request->file('images'),$post->id); 
            }
            return true;
        }catch(Throwable $e){
            return $e->getMessage();
            Log::error($e->getMessage());
        }
    }

    public function getFeed(){
        $userId = Auth::guard("sanctum")->user()->id;
        $feeds = $this->service->getFeed($userId);

        return Response::json([
            "feeds" => PostResource::collection($feeds)
        ]);
    }

    public function addLike(AddLikeRequest $request){
        try{
            $userId = Auth::guard("sanctum")->user()->id;
            $postLikeCheck = app()->make(PostLikeService::class)->checkLike($request->input('post_id'),$userId);
            if(!$postLikeCheck){
                $postLike = app()->make(PostLikeService::class)->addLikeToPost($request->input('post_id'),$userId);

                if($postLike){
                    $this->service->increamentLike($request->input('post_id'));
                }
            }else{
                $postLike = app()->make(PostLikeService::class)->removeLikeToPost($request->input('post_id'),$userId);

                if($postLike){
                    $this->service->decreamentLike($request->input('post_id'));
                }
            }

            return Response::json([
                "status" => true
            ],201);
        }catch(Throwable $e){
            return Response::json([
                "error" => $e->getMessage(),
                "status" => false
            ],400);
        }
    }

    public function getUserFeeds($username){
        $user = app()->make(UserService::class)->getUserByUsername($username);
        $privateAndFollowingCheck = app()->make(UserService::class)->privateAndFollowingCheck(Auth::guard("sanctum")->user()->id,$user->id);
        
        if(!$privateAndFollowingCheck){
            return response()->json([
                'success' => false,
                'message' => 'Bu hesap gizli',
            ],403);
        }
        $posts = $this->service->getFeedByUsername($username);

        return Response::json(PostResource::collection($posts));
    }

    public function getPostComments($postId){
        $comments = app()->make(PostCommentService::class)->getPostComments($postId);

        return Response::json(PostCommentResource::collection($comments));
    }

    public function createComment($postId, PostCommentRequest $request){
        try{
            $userId = Auth::guard("sanctum")->user()->id;
            $data = [
                "user_id" => $userId,
                "post_id" => $postId,
                "comment" => $request->input('comment'),
                "parent_id" => $request->input('parent_id') ? $request->input('parent_id') : null
            ];
            $comment = app()->make(PostCommentService::class)->createComment($data);
            $this->service->increamentComment($postId);

            return Response::json([
                "status" => true,
                "comment" => $comment
            ],201);
        }catch(Throwable $e){
            return Response::json([
                "error" => $e->getMessage(),
                "status" => false
            ],400);
        }
    }

    public function addPostCommentLike(AddPostCommentLikeRequest $request){
        try{
            $userId = Auth::guard("sanctum")->user()->id;
            $commentId = $request->input('comment_id');
            $commentLike = app()->make(PostCommentLikeService::class)->addLike($commentId,$userId);

            if($commentLike){
                app()->make(PostCommentService::class)->incrementCommentLikeCount($commentId);
            }

            return Response::json([
                "status" => true
            ]);
        }catch(Throwable $e){
            return $e->getMessage();
        }
    }

    public function removePostCommentLike(RemovePostCommentLikeRequest $request){
        try{
            $userId = Auth::guard("sanctum")->user()->id;
            $commentId = $request->input('comment_id');
            $commentLike = app()->make(PostCommentLikeService::class)->removeLike($commentId,$userId);

            if($commentLike){
                app()->make(PostCommentService::class)->decrementCommentLikeCount($commentId);
            }

            return Response::json([
                "status" => true
            ]);
        }catch(Throwable $e){
            return $e->getMessage();
        }
    }
}
