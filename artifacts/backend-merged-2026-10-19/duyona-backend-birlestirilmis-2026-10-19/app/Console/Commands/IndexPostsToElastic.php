<?php

namespace App\Console\Commands;

use App\Models\Post;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\App;

class IndexPostsToElastic extends Command
{
    protected $signature = 'elastic:index-posts';
    protected $description = 'Index all posts into Elasticsearch';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $client = App::make('elasticsearch');
        $this->info('Indexing posts...');

        Post::with(['user', 'images', 'likes'])->chunk(500, function ($posts) use ($client) {
            foreach ($posts as $post) {

                // Elastic dokümanı
                $postData = [
                    'id' => $post->id,
                    'content' => $post->content,
                    'like_count' => $post->like_count,
                    'comment_count' => $post->comment_count,
                    'viewer_count' => $post->viewer_count,
                    'created_at' => $post->created_at->toIso8601String(), // 2025-09-24T11:41:04+00:00
                    'updated_at' => $post->updated_at->toIso8601String(),
                    // user bilgisi
                    'user' => [
                        'id' => $post->user->id ?? null,
                        'name' => $post->user->name ?? null,
                        'username' => $post->user->username ?? null,
                        'profile_image' => $post->user->profile_image ?? null,
                    ],
                    // images listesi
                    'images' => $post->images->map(fn($img) => [
                        'id' => $img->id,
                        'url' => $img->url,
                    ])->toArray(),
                    // liked by kullanıcı bilgisi opsiyonel (Elastic'te saklamak istersen)
                    'liked_user_ids' => $post->likes->pluck('user_id')->toArray(),
                ];

                $client->index([
                    'index' => 'posts',
                    'id'    => $post->id,
                    'body'  => $postData,
                ]);
            }
        });

        $this->info('All posts indexed with relations successfully!');
    }
}
