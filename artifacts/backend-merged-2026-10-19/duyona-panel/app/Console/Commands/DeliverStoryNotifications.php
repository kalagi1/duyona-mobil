<?php
namespace App\Console\Commands;
use App\Models\NotificationDispatch;
use App\Services\StoryNotifications;
use Illuminate\Console\Command;
class DeliverStoryNotifications extends Command {
 protected $signature='notifications:deliver-stories {--limit=100}';
 protected $description='Recover pending Story events using the existing notification outbox';
 public function handle(StoryNotifications $service): int {
  if(!$service->available()){$this->error('Story notification migration is required.');return self::FAILURE;}
  $rows=NotificationDispatch::where('source_type','story')->whereNotNull('payload')->where(fn($q)=>$q->where('status','pending')->orWhere(fn($s)=>$s->where('status','processing')->where('leased_until','<',now())))->where(fn($q)=>$q->whereNull('available_at')->orWhere('available_at','<=',now()))->orderBy('id')->limit(max(1,min(1000,(int)$this->option('limit'))))->pluck('id');
  foreach($rows as$id)try{$service->deliver((int)$id);}catch(\Throwable $e){$this->warn('Dispatch '.$id.' retained for retry.');}
  return self::SUCCESS;
 }
}
