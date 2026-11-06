<?php
namespace App\Services;
use Illuminate\Support\Facades\Http;
class NotificationRealtime {
 public function publish(string $channel,string $event,array $data): void {
  $key=(string)config('services.ably.key',env('ABLY_API_KEY',''));if($key==='')return;
  $parts=explode(':',$key,2);if(count($parts)!==2)return;
  Http::asJson()->connectTimeout(3)->timeout(8)->withBasicAuth($parts[0],$parts[1])
   ->post('https://rest.ably.io/channels/'.rawurlencode($channel).'/messages',['name'=>$event,'data'=>$data])->throw();
 }
 public function changed(int $userId): void {
  // Invalidate only: no Story ID, author, text, audience or image travels over realtime.
  $this->publish('notifications:user:'.$userId,'notifications.changed',['recipient_id'=>$userId]);
 }
}
