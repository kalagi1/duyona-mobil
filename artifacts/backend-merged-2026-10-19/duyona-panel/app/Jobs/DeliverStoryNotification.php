<?php
namespace App\Jobs;
use App\Services\StoryNotifications;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
class DeliverStoryNotification implements ShouldQueue {
 use Queueable;
 public int $tries=5;
 public function __construct(public int $dispatchId){}
 public function backoff(): array {return [10,30,60,300];}
 public function handle(StoryNotifications $notifications): void {$notifications->deliver($this->dispatchId);}
}
