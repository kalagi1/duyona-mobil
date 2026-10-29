<?php 

namespace App\Http\Controllers\Api\Room\Repositories;

use App\Models\Room;

class RoomRepository{
    private $modal;

    public function __construct(Room $modal)
    {
        $this->modal = $modal;
    }

    public function getActiveRooms(){
        return $this->modal->where('is_ended',0)->orderByDesc('created_at')->get();
    }

    public function getRoomByRoomId($roomId){
        return $this->modal->where('room_id',$roomId)->first();
    }
}