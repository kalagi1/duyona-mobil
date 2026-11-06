<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostImage\Services;

use App\Http\Controllers\Api\Post\Relations\PostImage\Interfaces\PostImageInterface;

class PostImageService{
    private $repository;
    
    public function __construct(PostImageInterface $repository)
    {
        $this->repository = $repository;
    }

    public function addImagesToPostImage($images,$postId){
        $imagesNames = [];
        foreach ($images as $image) {
            $imageName = time() . '_' . uniqid() . '.' . $image->getClientOriginalExtension();
            $image->move(public_path('uploads'), $imageName);
            array_push($imagesNames,[
                "image" => $imageName,
                "post_id" => $postId
            ]);
        }

        $this->repository->addImagesToPostImages($imagesNames);
    }
}