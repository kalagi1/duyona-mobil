<?php

namespace App\Http\Controllers\Cms;

use App\Http\Controllers\Controller;
use App\Models\SiteContent;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;

class SiteContentController extends Controller
{
    private function ensureAdmin(Request $request)
    {
        if (Auth::check() && Auth::user()?->role === 'admin') {
            return true;
        }

        $token = $request->query('token') ?: $request->input('token');
        if (!$token) {
            return false;
        }

        $accessToken = PersonalAccessToken::findToken($token);
        if (!$accessToken) {
            return false;
        }

        $user = $accessToken->tokenable;
        if (!$user || $user->role !== 'admin') {
            return false;
        }

        Auth::login($user);
        return true;
    }

    public function edit()
    {
        if (!$this->ensureAdmin(request())) {
            return redirect('/cms/login');
        }

        $contents = SiteContent::all()->keyBy('key');
        return view('cms.site-edit', ['contents' => $contents]);
    }

    public function update(Request $request)
    {
        if (!$this->ensureAdmin($request)) {
            return redirect('/cms/login');
        }

        $payload = $request->input('content', []);
        $uploads = $request->file('uploads', []);

        $storeFile = function ($file) {
            $dir = public_path('duyona-site/uploads');
            if (!is_dir($dir)) {
                mkdir($dir, 0755, true);
            }
            $name = uniqid('img_', true) . '.' . $file->getClientOriginalExtension();
            $file->move($dir, $name);
            return '/duyona-site/uploads/' . $name;
        };

        $setIfUploaded = function (&$target, $file) use ($storeFile) {
            if ($file) {
                $target = $storeFile($file);
            }
        };

        if (isset($uploads['header']['logo'])) {
            $setIfUploaded($payload['header']['logo'], $uploads['header']['logo']);
        }
        if (isset($uploads['hero']['background'])) {
            $setIfUploaded($payload['hero']['background'], $uploads['hero']['background']);
        }
        if (isset($uploads['hero']['image'])) {
            $setIfUploaded($payload['hero']['image'], $uploads['hero']['image']);
        }
        if (isset($uploads['about']['image'])) {
            $setIfUploaded($payload['about']['image'], $uploads['about']['image']);
        }
        if (isset($uploads['testimonial']['image'])) {
            $setIfUploaded($payload['testimonial']['image'], $uploads['testimonial']['image']);
        }
        if (isset($uploads['footer']['logo'])) {
            $setIfUploaded($payload['footer']['logo'], $uploads['footer']['logo']);
        }

        if (isset($uploads['services']) && is_array($uploads['services'])) {
            foreach ($uploads['services'] as $i => $service) {
                if (isset($service['image'])) {
                    $setIfUploaded($payload['services'][$i]['image'], $service['image']);
                }
            }
        }

        if (isset($uploads['features']) && is_array($uploads['features'])) {
            foreach ($uploads['features'] as $i => $feature) {
                if (isset($feature['image'])) {
                    $setIfUploaded($payload['features'][$i]['image'], $feature['image']);
                }
                if (isset($feature['top_icon'])) {
                    $setIfUploaded($payload['features'][$i]['top_icon'], $feature['top_icon']);
                }
            }
        }

        if (isset($uploads['team']) && is_array($uploads['team'])) {
            foreach ($uploads['team'] as $i => $member) {
                if (isset($member['image'])) {
                    $setIfUploaded($payload['team'][$i]['image'], $member['image']);
                }
            }
        }

        foreach ($payload as $key => $value) {
            SiteContent::query()->updateOrCreate(['key' => $key], ['data' => $value]);
        }

        return back()->with('status', 'İçerik güncellendi.');
    }
}
