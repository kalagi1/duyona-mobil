<?php 

namespace App\Http\Controllers\Api\Room\Services;

use App\Http\Controllers\Api\Room\Repositories\RoomRepository;

class RoomService{
    private $repository;

    public function __construct(RoomRepository $repository)
    {
        $this->repository = $repository;
    }

    public function getActiveRooms(){
        return $this->repository->getActiveRooms();
    }

    public function getRoomByRoomId($roomId){
        return $this->repository->getRoomByRoomId($roomId);
    }
}