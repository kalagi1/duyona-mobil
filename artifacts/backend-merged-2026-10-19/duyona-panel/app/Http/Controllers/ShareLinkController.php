<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Http\Response;

class ShareLinkController extends Controller
{
    public function show(Request $request, string $kind, string $id): Response
    {
        abort_unless($kind === 'room' || preg_match('/^[1-9][0-9]{0,18}$/D', $id), 404);

        $query = [];
        $media = $request->query('media');
        if ($kind === 'post' && in_array($media, ['image', 'video'], true)) {
            $index = $request->query('media_index');
            $query = [
                'media' => $media,
                'media_index' => is_string($index) && preg_match('/^(0|[1-9][0-9]{0,4})$/D', $index) ? $index : '0',
            ];
        }

        $path = "/public/share/{$kind}/{$id}";
        $queryString = $query ? '?'.http_build_query($query, '', '&', PHP_QUERY_RFC3986) : '';
        $title = match ($kind) {
            'profile' => 'Duyona profili',
            'room' => 'Duyona sohbet odası',
            default => 'Duyona gönderisi',
        };

        return response()->view('share.open', [
            'title' => $title,
            'appUrl' => 'duyonaexpo2://'.ltrim($path, '/').$queryString,
            'shareUrl' => 'https://api.duyona.com'.$path.$queryString,
        ])->header('X-Robots-Tag', 'noindex');
    }
}
