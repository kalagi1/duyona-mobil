<?php
namespace App\Services;
use Illuminate\Support\Facades\Validator;
class StoryWidgets {
 public const KINDS=['poll','question','slider','countdown'];
 public function validate(array $c): array {
  $rules=['kind'=>'required|in:poll,question,slider,countdown','label'=>'required|string|max:120','tone'=>'required|in:paper,brand,dark'];
  $keys=['kind','label','tone'];
  if($c['kind']==='poll'){$keys[]='options';$rules+=[ 'options'=>'required|array|min:2|max:4','options.*'=>'required|array:id,label','options.*.id'=>['required','string','max:40','distinct','regex:/^[a-z0-9-]+$/'],'options.*.label'=>'required|string|max:60'];}
  if($c['kind']==='slider'){$keys[]='emoji';$rules['emoji']='required|string|max:32';}
  if($c['kind']==='countdown'){$keys[]='endsAt';$rules['endsAt']='required|date_format:Y-m-d\TH:i:s.v\Z';}
  Validator::make($c,$rules)->validate();
  abort_unless(count(array_diff(array_keys($c),$keys))===0,422,'Sticker alanları geçersiz.');
  abort_if($this->length($c['label'])>120,422,'Başlık çok uzun.');
  if($c['kind']==='slider')abort_if($this->length($c['emoji'])>32,422,'Emoji çok uzun.');
  if($c['kind']==='poll')foreach($c['options']as$o)abort_if($this->length($o['label'])>60,422,'Seçenek çok uzun.');
  abort_unless(trim($c['label'])!=='',422,'Başlık gerekli.');
  if($c['kind']==='poll')foreach($c['options']as$o)abort_unless(trim($o['label'])!=='',422,'Seçenek gerekli.');
  if($c['kind']==='slider'){abort_unless(preg_match('/^[\p{So}\p{M}\x{200d}\x{1f3fb}-\x{1f3ff}0-9#*]+$/u',$c['emoji']),422,'Emoji geçersiz.');abort_unless(preg_match('/[\p{So}\x{200d}\x{fe0f}\x{20e3}\x{1f1e6}-\x{1f1ff}]/u',$c['emoji']),422,'Emoji seç.');}
  return $c;
 }
 private function length(string $value): int {return (int)(strlen(mb_convert_encoding($value,'UTF-16LE','UTF-8'))/2);}
}
