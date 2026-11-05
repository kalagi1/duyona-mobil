<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class StoryPublication extends Model {
    protected $guarded = [];
    protected $casts=['sequence_index'=>'integer','sequence_total'=>'integer'];
    public function story() { return $this->belongsTo(Story::class); }
}
