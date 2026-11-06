<?php 

namespace App\Http\Controllers\Api\User\Repositories;

use App\Models\User;
use Illuminate\Support\Facades\Log;
use Throwable;

class UserRepository
{
    private $model;

    public function __construct(User $model)
    {
        $this->model = $model;
    }

    public function createUser(array $data)
    {
        try {
            return $this->model->create($data);
        } catch (\Exception $e) {
            Log::error('Error creating user: ' . $e->getMessage());
            return null;
        }
    }

    public function findUserByPhone($phone)
    {
        try {
            return $this->model->where('phone', $phone)->first();
        } catch (\Exception $e) {
            Log::error('Error finding user by phone: ' . $e->getMessage());
            return null;
        }
        // Logic to find a user by their phone number
    }

    public function updateUserSmsCodeByPhoneNumber($phone, $code)
    {
        try {
            $user = $this->findUserByPhone($phone);
            if ($user) {
                $user->sms_code = $code;
                $user->sms_code_sent_at = date('Y-m-d H:i:s');
                $user->save();
                return true;
            }
            return false;
        } catch (\Exception $e) {
            Log::error('Error updating user SMS code: ' . $e->getMessage());
            return false;
        }
        // Logic to update the SMS code for a user identified by their phone number
    }

    public function updateUserSmsCodeVerifiedByPhone($phone,$verified){
        try {
            $user = $this->findUserByPhone($phone);
            if ($user) {
                $user->sms_code_verified = $verified;
                $user->save();
                return true;
            }
            return false;
        } catch (\Exception $e) {
            Log::error('Error updating user SMS code: ' . $e->getMessage());
            return false;
        }
    }

    public function getUserByEmail($email){
        return $this->model->where('email',$email)->first();
    }

    public function getUserById($id){
        return $this->model->where('id',$id)->first();
    }

    public function updateProfileExceptPhoneById($id,$data){
        try{
            $user = $this->getUserById($id);

            $user->update([
                "name" => $data['name'],
                "email" => $data['email'],
                "gender" => $data['gender'],
                "birth_date" => $data['birth_date'],
                "profile_image" => $data['profile_image'],
            ]);

            return true;
        }catch(Throwable $e){
            Log::error($e->getMessage());
            return false;
        }
    }

    public function getUserByUsername($username){
        return $this->model->where('username',$username)->first();
    }

    public function increaseUserFollowerCount($userId){
        try{
            $user = $this->getUserById($userId);
            $user->follower_count = $user->follower_count + 1;
            $user->save();
            return true;
        }catch(Throwable $e){
            Log::error($e->getMessage());
            return false;
        }
    }

    public function decreaseUserFollowerCount($userId){
        try{
            $user = $this->getUserById($userId);
            if($user->follower_count > 0){
                $user->follower_count = $user->follower_count - 1;
                $user->save();
            }
            return true;
        }catch(Throwable $e){
            Log::error($e->getMessage());
            return false;
        }
    }

    public function increaseUserFollowingCount($userId){
        try{
            $user = $this->getUserById($userId);
            $user->following_count = $user->following_count + 1;
            $user->save();
            return true;
        }catch(Throwable $e){
            Log::error($e->getMessage());
            return false;
        }
    }

    public function decreaseUserFollowingCount($userId){
        try{
            $user = $this->getUserById($userId);
            if($user->following_count > 0){
                $user->following_count = $user->following_count - 1;
                $user->save();
            }
            return true;
        }catch(Throwable $e){
            Log::error($e->getMessage());
            return false;
        }
    }

    public function getUsersBySearch($searchParam){
        return $this->model->where('username','LIKE','%'.$searchParam.'%')->get();
    }
}