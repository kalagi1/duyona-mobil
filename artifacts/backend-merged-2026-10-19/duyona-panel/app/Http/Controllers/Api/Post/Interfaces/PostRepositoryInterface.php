<?php 

namespace App\Http\Controllers\Api\Post\Interfaces;

interface PostRepositoryInterface{
    public function createPost($data);
    public function getFeed();
    public function getPostById($postId);
    public function increamentLike($postId);
    public function decreamentLike($postId);
    public function getFeedByUsername($username);
    public function increamentComment($postId);
}