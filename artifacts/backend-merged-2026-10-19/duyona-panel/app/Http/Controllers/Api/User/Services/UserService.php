<?php 

namespace App\Http\Controllers\Api\User\Services;

use App\Http\Controllers\Api\User\Relations\Following\Interfaces\UserFollowingRepositoryInterface;
use App\Http\Controllers\Api\User\Relations\Following\Services\UserFollowingService;
use App\Http\Controllers\Api\User\Repositories\UserRepository;
use App\Http\Services\SmsService;
use App\Http\Services\TemplateService;
use App\Models\TempSms;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class UserService
{

    private $repository;

    public function __construct(UserRepository $repository)
    {
        $this->repository = $repository;
    }

    public function createUser($data)
    {
        try {
            return $this->repository->createUser($data);
        } catch (\Exception $e) {
            Log::error('Error creating user: ' . $e->getMessage());
            return null;
        }
    }

    public function sendRegisterSms($to)
    {
        try {
            $code = rand(100000, 999999);
            TempSms::create([
                "sms_code" => $code,
                "phone" => $to,
                "used" => false
            ]);
            $templateRepository = app('App\Http\Controllers\Api\Template\Repositories\SmsTemplateRepository');
            $template = $templateRepository->findTemplateByTitle('welcome_sms');
            $templateService = new TemplateService();
            $smsContent = $templateService->renderTemplate($template->content, ['code' => $code]);
            $smsService = new SmsService();
            return $smsService->sendSms($to, $smsContent);
        } catch (\Exception $e) {
            Log::error('Error sending registration SMS: ' . $e->getMessage());
            return false;
        } 
    }

    public function changeUserSmsCodeByUserPhone($phone, $code)
    {
        $this->repository->updateUserSmsCodeByPhoneNumber($phone, $code);
    }

    public function verifySmsCode($phone,$code){
        try{
            $user = $this->repository->findUserByPhone($phone);

            if($user->sms_code == $code){
                $this->repository->updateUserSmsCodeVerifiedByPhone($phone,1);
            }else{
                return false;
            }
        }catch(Throwable $e){

        }
    }

    public function getUserByEmail($email){
        return $this->repository->getUserByEmail($email);
    }

    public function checkPasswordByUser($user,$password){
        return Hash::check($password, $user->password);
    }

    public function updateProfileByUserId($id,$data,$profileImage){
        $user = app()->make(UserRepository::class)->getUserById($id);
        if ($profileImage && $profileImage->isValid()) {
            $slugName = !empty($data['name']) ? Str::slug($data['name']) : 'user';
            $phone = $data['phone'] ?? 'unknown';
            $fileName = $slugName . '_' . $phone . '.'.time()."." . $profileImage->getClientOriginalExtension();

             if (!empty($user->profile_image) && File::exists(public_path($user->profile_image))) {
                File::delete(public_path($user->profile_image));
            }
            // public/profile_images klasörüne taşı
            $profileImage->move(public_path('profile_images'), $fileName);

            // kaydedilecek path'i data içine ekle
            $data['profile_image'] = 'profile_images/' . $fileName;
        }

        return $this->repository->updateProfileExceptPhoneById($id,$data);
    }

    public function getUserByUsername($username){
        return $this->repository->getUserByUsername($username);
    }

    public function privateAndFollowingCheck($userId,$profileUserId){
        $isFollowing = app()->make(UserFollowingService::class)->isFollowing($userId,$profileUserId);
        $profileUser = $this->repository->getUserById($profileUserId);

        if($profileUser->private_account && !$isFollowing && $userId != $profileUserId){
            return false;
        }

        return true;
    }

    public function increaseUserFollowerCount($userId){
        return $this->repository->increaseUserFollowerCount($userId);
    }  

    public function decreaseUserFollowerCount($userId){
        return $this->repository->decreaseUserFollowerCount($userId);
    }

    public function increaseUserFollowingCount($userId){
        return $this->repository->increaseUserFollowingCount($userId);
    }

    public function decreaseUserFollowingCount($userId){
        return $this->repository->decreaseUserFollowingCount($userId);
    }

    public function getUsersBySearch($searchParam){
        return $this->repository->getUsersBySearch($searchParam);
    }

    public function getFollowers($userId){
        return app()->make(UserFollowingRepositoryInterface::class)->getFollowers($userId);
    }
}