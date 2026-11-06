<?php
function widgetRoutes(string $source): string {
 $include="    require __DIR__.'/story_widgets.php';";
 if(str_contains($source,"require __DIR__.'/story_widgets.php';")){
  if(substr_count($source,"require __DIR__.'/story_widgets.php';")!==1)throw new RuntimeException('Tekrarlı widget route kaydı.');
  return $source;
 }
 $anchor="    Route::get('/stories/publishing-capabilities',";
 if(substr_count($source,$anchor)!==1)throw new RuntimeException('Story route ankrajı beklenen biçimde değil.');
 return str_replace($anchor,$include."\n".$anchor,$source);
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
 $file=($argv[1]??'').'/routes/api.php';$source=file_get_contents($file);$next=widgetRoutes($source);
 if($next!==$source){$temp=$file.'.widgets-new';if(file_exists($temp)||is_link($temp))throw new RuntimeException('Geçici route dosyası zaten var.');if(file_put_contents($temp,$next)===false)throw new RuntimeException('Route yazılamadı.');chmod($temp,fileperms($file)&0777);if(!rename($temp,$file))throw new RuntimeException('Route değiştirilemedi.');}
}
