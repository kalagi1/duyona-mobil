<?php

namespace App\Http\Controllers\Api\User\Controllers;

use App\Http\Controllers\Api\User\Relations\Following\Services\UserFollowingService;
use App\Http\Controllers\Api\User\Requests\LoginRequest;
use App\Http\Controllers\Api\User\Requests\RegisterRequest;
use App\Http\Controllers\Api\User\Requests\SendSmsRequest;
use App\Http\Controllers\Api\User\Requests\UpdateProfileRequest;
use App\Http\Controllers\Api\User\Requests\UserSearchRequest;
use App\Http\Controllers\Api\User\Resources\UserProfileInfoResource;
use App\Http\Controllers\Api\User\Resources\UserResource;
use App\Http\Controllers\Api\User\Services\UserService;
use App\Http\Controllers\Controller;
use App\Models\TempSms;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Response;
use Illuminate\Support\Str;
use Throwable;

class UserController extends Controller
{
    private $service;

    public function __construct(UserService $service)
    {
        $this->service = $service;
    }

    public function register(RegisterRequest $request)
    {
        try{
            $profileImage = $request->file('photo');
            $profileImageName = "";
            if ($profileImage && $profileImage->isValid()) {
                $fileName = $request->input('username') . '.'.time()."." . $profileImage->getClientOriginalExtension();

                if (!empty($user->profile_image) && File::exists(public_path($user->profile_image))) {
                    File::delete(public_path($user->profile_image));
                }
                // public/profile_images klasörüne taşı
                $profileImage->move(public_path('profile_images'), $fileName);

                // kaydedilecek path'i data içine ekle
                $profileImageName = 'profile_images/' . $fileName;
            }


            User::create([
                "username" => $request->input('username'),
                "is_room_admin" => false,
                "phone" => "0".str_replace(')','',str_replace('(','',remove_spaces($request->input('phone')))),
                "name" => $request->input('name'),
                "email" => $request->input('email'),
                "password" =>  bcrypt($request->input('password')),
                "gender" => $request->input('gender'),
                "birthdate" => $request->input('birth_date'),
                "profile_image" => $profileImageName
            ]);

            return Response::json(true,200);
            
        }catch(Throwable $e){
            return Response::json($e->getMessage(),400);
        }
    }

    public function sendSms(SendSmsRequest $request)
    {
        TempSms::where('phone',"0".str_replace(')','',str_replace('(','',remove_spaces($request->input('phone')))))->update([
            "used" => 2
        ]);
        return $this->service->sendRegisterSms("0".str_replace(')','',str_replace('(','',remove_spaces($request->input('phone')))));
    }

    public function verifySmsCode(SendSmsRequest $request)
    {
        $phone = "0".remove_spaces($request->input('phone'));
        $code = $request->input('code');

        $verify = $this->service->verifySmsCode($phone,$code);

        if($verify){
            Response::json([],200);
        }else{
            Response::json([
                "message" => "Girdiğiniz kod hatalı"
            ],400);
        }
    }

    public function login(LoginRequest $request){
        try{
            $email = str_replace('İ', 'i', $request->input('email'));
            $user = $this->service->getUserByEmail(mb_strtolower( $email ,'UTF-8'));

            if($user){
                $checkPassword = $this->service->checkPasswordByUser($user,$request->input('password'));

                if(!$checkPassword){
                    return response()->json([
                        'success' => false,
                        'message' => 'Şifre hatalı',
                    ], 401);
                }
            }else{
                return response()->json([
                    'success' => false,
                    'message' => 'E-posta hatalı',
                ], 401);
            }

            $token = $user->createToken('auth_token')->plainTextToken;

            return response()->json([
                'success' => true,
                'message' => 'Giriş başarılı',
                'token' => $token,
                'user' => $user,
            ]);
        }catch(Throwable $e){
            return $e->getMessage();
        }
    }

    public function googleLogin(Request $request)
    {
        try {
            $data = $request->validate([
                'id_token' => 'required|string',
                'platform' => 'nullable|string|max:20',
            ]);

            $googleResponse = Http::timeout(10)->get('https://oauth2.googleapis.com/tokeninfo', [
                'id_token' => $data['id_token'],
            ]);

            if (!$googleResponse->ok()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Google kimlik doğrulaması başarısız.',
                ], 401);
            }

            $payload = $googleResponse->json();
            $email = mb_strtolower(trim((string) ($payload['email'] ?? '')), 'UTF-8');
            $emailVerified = filter_var($payload['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN);

            if ($email === '' || !$emailVerified) {
                return response()->json([
                    'success' => false,
                    'message' => 'Google hesabı doğrulanamadı.',
                ], 422);
            }

            $user = User::query()->where('email', $email)->first();

            if (!$user) {
                $name = trim((string) ($payload['name'] ?? $payload['given_name'] ?? 'Google Kullanıcısı'));
                $username = null;

                if (Schema::hasColumn('users', 'username')) {
                    $base = preg_replace('/[^a-z0-9_]/', '', mb_strtolower((string) ($payload['given_name'] ?? Str::before($email, '@')), 'UTF-8'));
                    $base = trim((string) $base, '_');
                    if ($base === '') {
                        $base = 'duyona';
                    }

                    $candidate = $base;
                    $suffix = 1;
                    while (User::query()->where('username', $candidate)->exists()) {
                        $suffix++;
                        $candidate = $base . $suffix;
                    }
                    $username = $candidate;
                }

                $attributes = [
                    'name' => $name !== '' ? $name : 'Google Kullanıcısı',
                    'email' => $email,
                    'password' => bcrypt(Str::random(40)),
                ];

                if ($username !== null) {
                    $attributes['username'] = $username;
                }

                if (Schema::hasColumn('users', 'email_verified_at')) {
                    $attributes['email_verified_at'] = now();
                }

                $user = User::query()->create($attributes);
            } elseif (Schema::hasColumn('users', 'email_verified_at') && !$user->email_verified_at) {
                $user->forceFill([
                    'email_verified_at' => now(),
                ])->save();
            }

            $token = $user->createToken('auth_token')->plainTextToken;

            return response()->json([
                'success' => true,
                'message' => 'Google ile giriş başarılı',
                'token' => $token,
                'user' => $user,
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Google ile giriş yapılamadı.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    public function profile()
    {
        if (Auth::guard("sanctum")->check() == false) {
            return response()->json([
                'success' => false,
                'message' => 'Yetkisiz erişim',
            ], 401);
        }

        return response()->json(UserResource::make(Auth::guard("sanctum")->user()));
    }

    public function updateProfile(UpdateProfileRequest $request){
        $update = $this->service->updateProfileByUserId(Auth::guard("sanctum")->user()->id,$request->all(),$request->file('profile_image'));

        if($update){
            $user = $this->service->getUserByEmail(mb_strtolower( $request->input('email') ,'UTF-8'));
            return response()->json([
                'success' => true,
                'message' => 'Giriş başarılı',
                'user' => $user,
            ]);
        }else{
            return response()->json([
                'success' => false,
                'message' => 'Hata',
            ]);
        }
    }

    public function getUserProfileInfoByUsername($username){
        if(Auth::guard("sanctum")->check() == false){
            return response()->json([
                'success' => false,
                'message' => 'Yetkisiz erişim',
            ],401);
        }

        $user = $this->service->getUserByUsername($username);

        if($user){
            return response()->json(UserProfileInfoResource::make($user));
        }else{
            return response()->json([
                'success' => false,
                'message' => 'Kullanıcı bulunamadı',
            ],404);
        }
    }

    public function followUser($username){
        if(Auth::guard("sanctum")->check() == false){
            return response()->json([
                'success' => false,
                'message' => 'Yetkisiz erişim',
            ],401);
        }

        $userToFollow = $this->service->getUserByUsername($username);

        if(!$userToFollow){
            return response()->json([
                'success' => false,
                'message' => 'Kullanıcı bulunamadı',
            ],404);
        }

        if($userToFollow->id == Auth::guard("sanctum")->user()->id){
            return response()->json([
                'success' => false,
                'message' => 'Kendinizi takip edemezsiniz',
            ],400);
        }

        $isFollowing = app()->make(UserFollowingService::class)->isFollowing(Auth::guard("sanctum")->user()->id,$userToFollow->id);
        $followRequestCheck = app()->make(UserFollowingService::class)->followRequestCheck(Auth::guard("sanctum")->user()->id,$userToFollow->id);
        if($isFollowing || $followRequestCheck){
            $unfollow = app()->make(UserFollowingService::class)->unfollowUser(Auth::guard("sanctum")->user()->id,$userToFollow->id);
            if(!$followRequestCheck){
                $this->service->decreaseUserFollowerCount($userToFollow->id);
                $this->service->decreaseUserFollowingCount(Auth::guard("sanctum")->user()->id);
            }
            if($unfollow){
                return response()->json([
                    'success' => true,
                    'message' => 'Takipten çıkıldı',
                ]);
            }else{
                return response()->json([
                    'success' => false,
                    'message' => 'Hata',
                ],500);
            }
        }else{
            if($userToFollow->private_account){
                $follow = app()->make(UserFollowingService::class)->followUser(Auth::guard("sanctum")->user()->id,$userToFollow->id,false);
            }else{
                $follow = app()->make(UserFollowingService::class)->followUser(Auth::guard("sanctum")->user()->id,$userToFollow->id,true);
                $this->service->increaseUserFollowerCount($userToFollow->id);
                $this->service->increaseUserFollowingCount(Auth::guard("sanctum")->user()->id);
            }
            if($follow){
                return response()->json([
                    'success' => true,
                    'message' => 'Takip edildi',
                ]);
            }else{
                return response()->json([
                    'success' => false,
                    'message' => 'Hata',
                ],500);
            }
        }
    }

    public function acceptFollowRequest($followerUserNmae){
        if(Auth::guard("sanctum")->check() == false){
            return response()->json([
                'success' => false,
                'message' => 'Yetkisiz erişim',
            ],401);
        }

        $follower = $this->service->getUserByUsername($followerUserNmae);

        $followRequest = app()->make(UserFollowingService::class)->followRequestCheck($follower->id,Auth::guard("sanctum")->user()->id);

        if(!$followRequest){
            return response()->json([
                'success' => false,
                'message' => 'Takip isteği bulunamadı',
            ],404);
        }

        $accept = app()->make(UserFollowingService::class)->updateFollowStatus($follower->id,Auth::guard("sanctum")->user()->id,true);
        $this->service->increaseUserFollowerCount(Auth::guard("sanctum")->user()->id);
        $this->service->increaseUserFollowingCount($follower->id);

        if($accept){
            return response()->json([
                'success' => true,
                'message' => 'Takip isteği kabul edildi',
            ]);
        }else{
            return response()->json([
                'success' => false,
                'message' => 'Hata',
            ],500);
        }
    }

    public function getUsersBySearch(UserSearchRequest $request){
        try{
            $users = $this->service->getUsersBySearch($request->input('search'));
            return response()->json(UserProfileInfoResource::collection($users));
        }catch(Throwable $e){
            Log::error($e->getMessage());
        }
    }

    public function getFriends(){
        $userId = Auth::guard("sanctum")->user()->id;
        $followers = $this->service->getFollowers($userId);

        return Response::json($followers);
    }

    public function checkCode(Request $request){
        $haveTempSms = TempSms::where('phone',"0".str_replace(')','',str_replace('(','',remove_spaces($request->input('phone')))))->where('sms_code',$request->input('code'))->first();

        if($haveTempSms){
            if($haveTempSms->used == 1){
                return Response::json([
                    "message" => "Doğrulama kodu kullanılmış"
                ],400);
            }else if($haveTempSms->used == 1){
                return Response::json([
                    "message" => "Doğrulama kodunun süresi geçmiş"
                ],400);
            }else{
                $haveTempSms->update([
                    "used" => 1
                ]);
                return Response::json([
                    "message" => "Doğrulama kodu başarılı"
                ],200);
            }
        }else{
            return Response::json([
                "message" => "Doğrulama kodu hatalı"
            ],400);
        }
    }

    public function checkUsername(Request $request){
        $user = User::where('username',$request->input('username'))->first();

        if($user){
            return Response::json([
                "message" => "Kullanıcı adı kullanılmakta"
            ],400);
        }else{
            return Response::json(true,200);
        }
    }

    public function isRoomAdmin(){
        $currentUser = User::where('id',Auth::guard("sanctum")->user()->id)->first();
        return Response::json([
            "is_room_admin" => $currentUser->is_room_admin
        ]);
    }
}
