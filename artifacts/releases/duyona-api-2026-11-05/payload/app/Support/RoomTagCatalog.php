<?php

namespace App\Support;

use App\Models\RoomCategory;
use App\Models\RoomTag;

class RoomTagCatalog
{
    public const DEFAULT_GROUPS = [
        [
            'title' => 'Duygu Kategorileri',
            'tags' => ['Kaygı & Panik', 'Depresyon', 'Yalnızlık', 'Öfke Yönetimi', 'Yas & Kayıp'],
        ],
        [
            'title' => 'Konu Kategorileri',
            'tags' => ['İlişkiler', 'Aile', 'İş & Kariyer', 'Özgüven', 'Travma'],
        ],
        [
            'title' => 'Ruh Hali Etiketleri',
            'tags' => ['Dinlemek istiyorum', 'Konuşmak istiyorum', 'Sadece buradayım'],
        ],
    ];

    public static function ensureDefaults(): void
    {
        foreach (self::DEFAULT_GROUPS as $group) {
            $category = RoomCategory::query()->firstOrCreate([
                'title' => $group['title'],
            ]);

            foreach ($group['tags'] as $tagTitle) {
                RoomTag::query()->firstOrCreate([
                    'category_id' => $category->id,
                    'title' => $tagTitle,
                ]);
            }
        }
    }
}
