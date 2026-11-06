<?php

namespace App\Services;

class HashtagCatalog
{
    public static function normalize(string $value): string
    {
        return mb_strtolower(str_replace(['İ', 'I'], ['i', 'ı'], ltrim(trim($value), '#')));
    }

    public function suggestions(iterable $posts, string $query = '', int $limit = 20): array
    {
        $query = self::normalize($query);
        $counts = [];
        foreach ($posts as $post) {
            // Layout metadata can contain colors and other strings that are not hashtags.
            $caption = explode('__DUYONA_TEXT_POST_META__=', (string) $post->caption, 2)[0];
            preg_match_all('/(?<![\p{L}\p{N}_])#([\p{L}\p{N}_]+)/u', $caption, $matches);
            $tags = $post->tags ?? [];
            $stored = is_array($tags) ? (array_is_list($tags) ? $tags : ($tags['topics'] ?? [])) : [];
            $unique = [];
            foreach (array_merge($matches[1], is_array($stored) ? $stored : []) as $tag) {
                if (!is_string($tag)) continue;
                $tag = self::normalize($tag);
                if (!preg_match('/^[\p{L}\p{N}_]+$/u', $tag) || str_starts_with($tag, '__')) continue;
                if ($query !== '' && !str_contains($tag, $query)) continue;
                $unique[$tag] = true;
            }
            foreach (array_keys($unique) as $tag) $counts[$tag] = ($counts[$tag] ?? 0) + 1;
        }
        $items = [];
        foreach ($counts as $tag => $count) $items[] = ['tag' => (string) $tag, 'posts_count' => $count];
        usort($items, fn ($a, $b) => $b['posts_count'] <=> $a['posts_count'] ?: strcmp($a['tag'], $b['tag']));
        return array_slice($items, 0, $limit);
    }
}
