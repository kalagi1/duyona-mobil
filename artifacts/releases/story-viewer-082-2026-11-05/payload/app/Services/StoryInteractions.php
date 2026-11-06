<?php
namespace App\Services;
use App\Models\User;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
class StoryInteractions {
 public function validate($value): ?array {
  if ($value===null) return null;
  $data=Validator::make(['interactions'=>$value],[
   'interactions'=>'required|array:version,items','interactions.version'=>'required|integer|in:1','interactions.items'=>'present|array|max:32',
   'interactions.items.*'=>'required|array:id,kind,width,height,transform,content',
   'interactions.items.*.id'=>['required','string','max:100','distinct','regex:/^[a-z0-9-]+$/i'],
   'interactions.items.*.kind'=>'required|in:sticker',
   'interactions.items.*.width'=>'required|numeric|gt:0|lte:1','interactions.items.*.height'=>'required|numeric|gt:0|lte:1',
   'interactions.items.*.transform'=>'required|array:x,y,scale,rotation',
   'interactions.items.*.transform.x'=>'required|numeric|between:0,1','interactions.items.*.transform.y'=>'required|numeric|between:0,1',
   'interactions.items.*.transform.scale'=>'required|numeric|between:0.25,5','interactions.items.*.transform.rotation'=>'required|numeric|between:-3.142,3.142',
   'interactions.items.*.content'=>'required|array:kind,label,userId,placeId,latitude,longitude,url',
   'interactions.items.*.content.kind'=>'required|in:mention,location,link','interactions.items.*.content.label'=>'required|string|max:160',
  ])->validate()['interactions'];
  $data['version']=1;
  foreach($data['items']as$i=>$item){
   foreach(['width','height']as$field)$data['items'][$i][$field]=(float)$item[$field];
   foreach(['x','y','scale','rotation']as$field)$data['items'][$i]['transform'][$field]=(float)$item['transform'][$field];
   $c=$item['content'];$key="interactions.items.$i.content";
   $rules=match($c['kind']){
    'mention'=>['userId'=>['required','integer','min:1',Rule::exists('users','id')->whereNull('deleted_at')]],
    'location'=>['placeId'=>'required|string|max:100','latitude'=>'required|numeric|between:-90,90','longitude'=>'required|numeric|between:-180,180'],
    'link'=>['url'=>['required','string','max:2048',function($attribute,$url,$fail){$p=parse_url($url);if(!$p||!in_array(strtolower($p['scheme']??''),['http','https'],true)||empty($p['host'])||!str_contains($p['host'],'.')||isset($p['user'])||isset($p['pass'])||preg_match('/[\x00-\x20\x7f]/',$url))$fail('Geçersiz bağlantı.');}]],
   };
   Validator::make($c,$rules)->validate();
   $allowed=match($c['kind']){'mention'=>['kind','label','userId'],'location'=>['kind','label','placeId','latitude','longitude'],'link'=>['kind','label','url']};
   abort_unless(count(array_diff(array_keys($c),$allowed))===0,422,'Sticker hedefi geçersiz.');
   if($c['kind']==='mention')$c['userId']=(string)$c['userId'];
   if($c['kind']==='location'){ $c['latitude']=(float)$c['latitude'];$c['longitude']=(float)$c['longitude']; }
   $data['items'][$i]['content']=$c;
  }
  return $data;
 }
}
