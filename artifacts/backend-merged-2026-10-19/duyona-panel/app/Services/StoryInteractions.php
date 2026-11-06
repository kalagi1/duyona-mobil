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
   'interactions.items.*'=>'required|array:id,kind,width,height,transform,content,text,fontId,fontSize,alignment,color,background,mentions,animation',
   'interactions.items.*.id'=>['required','string','max:100','distinct','regex:/^[a-z0-9-]+$/i'],
   'interactions.items.*.animation'=>'sometimes|required|array:enter,exit,startMs,endMs',
   'interactions.items.*.animation.enter'=>'required_with:interactions.items.*.animation|in:none,fade,slide',
   'interactions.items.*.animation.exit'=>'required_with:interactions.items.*.animation|in:none,fade,slide',
   'interactions.items.*.animation.startMs'=>'required_with:interactions.items.*.animation|numeric|min:0|lt:60000',
   'interactions.items.*.animation.endMs'=>'required_with:interactions.items.*.animation|numeric|max:60000|gt:interactions.items.*.animation.startMs',
   'interactions.items.*.kind'=>'required|in:sticker,text',
   'interactions.items.*.width'=>'required|numeric|gt:0|lte:1','interactions.items.*.height'=>'sometimes|numeric|gt:0|lte:1',
   'interactions.items.*.transform'=>'required|array:x,y,scale,rotation',
   'interactions.items.*.transform.x'=>'required|numeric|between:0,1','interactions.items.*.transform.y'=>'required|numeric|between:0,1',
   'interactions.items.*.transform.scale'=>'required|numeric|between:0.25,5','interactions.items.*.transform.rotation'=>'required|numeric|between:-3.142,3.142',
  ])->validate()['interactions'];
  $data['version']=1;
  foreach($data['items']as$i=>$item){
   if (isset($item['animation'])) {
    $item['animation']['startMs'] = (float) $item['animation']['startMs'];
    $item['animation']['endMs'] = (float) $item['animation']['endMs'];
    $data['items'][$i]['animation'] = $item['animation'];
   }
   if($item['kind']==='text'){ $data['items'][$i]=$this->text($item); continue; }
   if(in_array($item['content']['kind']??null,StoryWidgets::KINDS,true)){
    Validator::make($item,['height'=>'required|numeric|gt:0|lte:1','content'=>'required|array'])->validate();
    abort_unless(count(array_diff(array_keys($item),['id','kind','width','height','transform','content','animation']))===0,422);
    abort_unless(strtolower($item['id'])===$item['id'],422,'Sticker kimliği geçersiz.');
    foreach(['width','height']as$field)$data['items'][$i][$field]=(float)$item[$field];
    foreach(['x','y','scale','rotation']as$field)$data['items'][$i]['transform'][$field]=(float)$item['transform'][$field];
    $data['items'][$i]['content']=app(StoryWidgets::class)->validate($item['content']);continue;
   }
   Validator::make($item,[
    'height'=>'required|numeric|gt:0|lte:1','content'=>'required|array:kind,label,userId,placeId,latitude,longitude,url,sourceStoryId',
    'content.kind'=>'required|in:mention,location,link,chain','content.label'=>'required|string|max:160',
   ])->validate();
   abort_unless(count(array_diff(array_keys($item),['id','kind','width','height','transform','content','animation']))===0,422,'Sticker verisi geçersiz.');
   foreach(['width','height']as$field)$data['items'][$i][$field]=(float)$item[$field];
   foreach(['x','y','scale','rotation']as$field)$data['items'][$i]['transform'][$field]=(float)$item['transform'][$field];
   $c=$item['content'];$key="interactions.items.$i.content";
   $rules=match($c['kind']){
    'chain'=>['label'=>'required|string|max:80','sourceStoryId'=>'sometimes|required|integer|min:1'],
    'mention'=>['userId'=>['required','integer','min:1',Rule::exists('users','id')->whereNull('deleted_at')]],
    'location'=>['placeId'=>'required|string|max:100','latitude'=>'required|numeric|between:-90,90','longitude'=>'required|numeric|between:-180,180'],
    'link'=>['url'=>['required','string','max:2048',function($attribute,$url,$fail){$p=parse_url($url);if(!$p||!in_array(strtolower($p['scheme']??''),['http','https'],true)||empty($p['host'])||!str_contains($p['host'],'.')||isset($p['user'])||isset($p['pass'])||preg_match('/[\x00-\x20\x7f]/',$url))$fail('Geçersiz bağlantı.');}]],
   };
   Validator::make($c,$rules)->validate();
   $allowed=match($c['kind']){'mention'=>['kind','label','userId'],'location'=>['kind','label','placeId','latitude','longitude'],'link'=>['kind','label','url'],'chain'=>['kind','label','sourceStoryId']};
   abort_unless(count(array_diff(array_keys($c),$allowed))===0,422,'Sticker hedefi geçersiz.');
   if($c['kind']==='mention')$c['userId']=(string)$c['userId'];
   if($c['kind']==='location'){ $c['latitude']=(float)$c['latitude'];$c['longitude']=(float)$c['longitude']; }
   $data['items'][$i]['content']=$c;
  }
  abort_if(collect($data['items'])->pluck('content.kind')->filter(fn ($kind) => $kind === 'chain')->count() > 1, 422);
  return $data;
 }
 private function text(array $item): array {
  abort_unless(count(array_diff(array_keys($item),['id','kind','width','transform','text','fontId','fontSize','alignment','color','background','mentions','animation']))===0,422,'Metin verisi geçersiz.');
  Validator::make($item,[
   'text'=>'required|string|max:800','fontId'=>'required|in:system,classic,modern,serif,typewriter,handwritten',
   'fontSize'=>'required|numeric|between:0.025,0.13','alignment'=>'required|in:left,center,right',
   'color'=>['required','string','regex:/^#[0-9a-f]{3,8}$/i'],
   'background'=>['present','nullable','string','regex:/^#[0-9a-f]{3,8}$/i'],
   'mentions'=>'required|array|min:1|max:8',
   'mentions.*'=>'required|array:start,end,userId,username',
   'mentions.*.start'=>'required|integer|min:0','mentions.*.end'=>'required|integer|min:1',
   'mentions.*.userId'=>['required','integer','min:1',Rule::exists('users','id')->whereNull('deleted_at')],
   'mentions.*.username'=>['required','string','max:50','regex:/^[\p{L}\p{N}_.-]+$/u'],
  ])->validate();
  // JS TextInput selection uses UTF-16 offsets, including emoji surrogate pairs.
  $utf16=mb_convert_encoding($item['text'],'UTF-16LE','UTF-8'); $length=strlen($utf16)/2;
  abort_if($length>800,422,'Metin çok uzun.'); $end=0;
  foreach($item['mentions']as$i=>$mention){
   $start=(int)$mention['start']; $next=(int)$mention['end'];
   abort_if($start<$end||$next<=$start||$next>$length,422,'Metin etiketi konumu geçersiz.');
   $token=mb_convert_encoding(substr($utf16,$start*2,($next-$start)*2),'UTF-8','UTF-16LE');
   abort_unless($token==='@'.$mention['username'],422,'Metin etiketi eşleşmiyor.');
   $following=mb_convert_encoding(substr($utf16,$next*2),'UTF-8','UTF-16LE');
   $preceding=mb_convert_encoding(substr($utf16,0,$start*2),'UTF-8','UTF-16LE');
   abort_if(preg_match('/[\p{L}\p{N}_.@-]\z/u',$preceding),422,'Metin etiketi başlangıcı geçersiz.');
   abort_if(preg_match('/^[\p{L}\p{N}_.-]/u',$following),422,'Metin etiketi sınırı geçersiz.');
   $item['mentions'][$i]=['start'=>$start,'end'=>$next,'userId'=>(string)$mention['userId'],'username'=>$mention['username']]; $end=$next;
  }
  $item['width']=(float)$item['width'];$item['fontSize']=(float)$item['fontSize'];
  foreach(['x','y','scale','rotation']as$field)$item['transform'][$field]=(float)$item['transform'][$field];
  return $item;
 }

}
