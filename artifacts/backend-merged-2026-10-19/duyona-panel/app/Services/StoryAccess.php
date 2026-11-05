<?php
namespace App\Services;
use App\Models\{Story,User,UserBlock,UserFollow,CloseFriend};
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\{DB,Schema};
class StoryAccess {
    public function canView(int $viewer, Story $story): bool {
        if ($story->moderated_at || !$story->created_at || $story->created_at->isFuture() || $story->created_at->copy()->addDay()->lte(now())) return false;
        if (!$story->expires_at || $story->expires_at->isPast()) return false;
        if ((int)$story->user_id===$viewer) return true;
        $owner=User::find($story->user_id); if (!$owner) return false;
        if (UserBlock::where(fn($q)=>$q->where('blocker_id',$viewer)->where('blocked_user_id',$owner->id))->orWhere(fn($q)=>$q->where('blocker_id',$owner->id)->where('blocked_user_id',$viewer))->exists()) return false;
        if (Schema::hasTable('story_user_controls') && DB::table('story_user_controls')->where(function ($query) use ($owner, $viewer) {
            $query->where(fn ($rule) => $rule->where('user_id', $owner->id)->where('target_id', $viewer)->where('hide_from', true))
                ->orWhere(fn ($rule) => $rule->where('user_id', $viewer)->where('target_id', $owner->id)->where('hidden', true));
        })->exists()) return false;
        $close=$story->close_friends_only || in_array('close_friends',[$story->audience,$story->visibility,$story->privacy],true);
        if ($close) return CloseFriend::where('user_id',$owner->id)->where('friend_id',$viewer)->exists();
        return !$owner->is_private_account || UserFollow::where('follower_id',$viewer)->where('followed_id',$owner->id)->where('status','accepted')->exists();
    }
    public function canReply(int $viewer, Story $story): bool {
        return $viewer !== (int)$story->user_id && $this->canView($viewer,$story) && (!Schema::hasTable('story_user_controls') || !DB::table('story_user_controls')->where('user_id',$story->user_id)->whereIn('target_id',[$viewer,(int)$story->user_id])->where('replies_disabled',true)->exists());
    }
    public function visibleTo(Builder $query,int $viewer): Builder {
        $blocked=UserBlock::where('blocker_id',$viewer)->pluck('blocked_user_id')->merge(UserBlock::where('blocked_user_id',$viewer)->pluck('blocker_id'));
        $following=UserFollow::where('follower_id',$viewer)->where('status','accepted')->pluck('followed_id');
        $close=CloseFriend::where('friend_id',$viewer)->pluck('user_id');
        if (Schema::hasColumn('stories','moderated_at')) $query->whereNull('moderated_at');
        if (Schema::hasTable('story_user_controls')) $query->whereNotIn('user_id',DB::table('story_user_controls')->where('target_id',$viewer)->where('hide_from',true)->select('user_id'))->whereNotIn('user_id',DB::table('story_user_controls')->where('user_id',$viewer)->where('hidden',true)->select('target_id'));
        return $query->where('created_at','<=',now())->where('created_at','>',now()->subDay())->where('expires_at','>',now())->whereHas('user')->where(function($q)use($viewer,$blocked,$following,$close){
            $q->where('user_id',$viewer)->orWhere(function($visible)use($blocked,$following,$close){
                $visible->whereNotIn('user_id',$blocked)->where(function($audience)use($following,$close){
                    $audience->where(function($normal)use($following){
                        $normal->where(fn($b)=>$b->whereNull('close_friends_only')->orWhere('close_friends_only',false));
                        foreach(['audience','visibility','privacy']as$field)$normal->where(fn($b)=>$b->whereNull($field)->orWhere($field,'!=','close_friends'));
                        $normal->where(fn($b)=>$b->whereIn('user_id',$following)->orWhereHas('user',fn($u)=>$u->where('is_private_account',false)));
                    })->orWhere(function($friends)use($close){
                        $friends->whereIn('user_id',$close)->where(fn($b)=>$b->where('close_friends_only',true)->orWhere('audience','close_friends')->orWhere('visibility','close_friends')->orWhere('privacy','close_friends'));
                    });
                });
            });
        });
    }
}
