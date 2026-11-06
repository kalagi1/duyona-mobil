<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class StoryWidgetResponse extends Model {
 protected $guarded=[];
 protected $casts=['slider_value'=>'float'];
 public function user(){return $this->belongsTo(User::class);}
 public function answer(): array {return match($this->kind){'poll'=>['optionId'=>$this->option_id],'question'=>['text'=>$this->answer_text],'slider'=>['value'=>(float)$this->slider_value],default=>[]};}
}
