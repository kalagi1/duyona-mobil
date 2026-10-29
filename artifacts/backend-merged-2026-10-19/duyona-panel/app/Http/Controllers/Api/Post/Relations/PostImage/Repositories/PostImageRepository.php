<?php 

namespace App\Http\Controllers\Api\Post\Relations\PostImage\Repositories;

use App\Http\Controllers\Api\Post\Relations\PostImage\Interfaces\PostImageInterface;
use App\Models\PostImage;

class PostImageRepository implements PostImageInterface{
    private $model;

    public function __construct(PostImage $model)
    {
        $this->model = $model;
    }

    public function addImagesToPostImages($images)
    {
        return $this->model->insert($images);
    }
}