<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB,Schema};
class StorySafetyController extends Controller {
 public function show(Request $r,User $user){$this->ready();return response()->json($this->state((int)$r->user()->id,(int)$user->id));}
 public function update(Request $r,User $user){
  $this->ready();$data=$r->validate(['muted'=>'sometimes|boolean','hidden'=>'sometimes|boolean','hide_from'=>'sometimes|boolean','replies_disabled'=>'sometimes|boolean']);abort_unless(count($data),422);
  $owner=(int)$r->user()->id;$target=(int)$user->id;
  if($owner===$target)abort_if(count(array_diff(array_keys($data),['replies_disabled']))>0,422);
  DB::transaction(function()use($owner,$target,$data){User::whereKey($owner)->lockForUpdate()->firstOrFail();$old=DB::table('story_user_controls')->where('user_id',$owner)->where('target_id',$target)->first();
   if($old)DB::table('story_user_controls')->where('id',$old->id)->update([...$data,'updated_at'=>now()]);else DB::table('story_user_controls')->insert([...$data,'user_id'=>$owner,'target_id'=>$target,'created_at'=>now(),'updated_at'=>now()]);
  },3);return response()->json($this->state($owner,$target));
 }
 private function ready(){abort_unless(Schema::hasTable('story_user_controls'),503,'Story güvenlik güncellemesi gerekli.');}
 private function state(int $owner,int $target):array{$row=DB::table('story_user_controls')->where('user_id',$owner)->where('target_id',$target)->first();return ['user_id'=>$target,'muted'=>(bool)($row->muted??false),'hidden'=>(bool)($row->hidden??false),'hide_from'=>(bool)($row->hide_from??false),'replies_disabled'=>(bool)($row->replies_disabled??false)];}
}
