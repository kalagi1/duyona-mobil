<?php
try {
 $root=realpath($argv[1]??'');if(!$root)throw new RuntimeException('Laravel dizini bulunamadı.');
 $expected=json_decode(file_get_contents(__DIR__.'/expected.json'),true,512,JSON_THROW_ON_ERROR);
 foreach($expected as$file=>$entry){
  $parts=explode('/',$file);$path=$root;foreach($parts as$part){$path.='/'.$part;if(is_link($path))throw new RuntimeException('Symlink hedefi reddedildi: '.$file);}
  if(!is_file($path)){if(!$entry['new'])throw new RuntimeException('Gerekli dosya bulunamadı: '.$file);continue;}
  if(!in_array(hash_file('sha256',$path),$entry['allowed'],true))throw new RuntimeException('Canlı dosya beklenen sürümden farklı: '.$file.'. Birleştirme gerekiyor; üzerine yazılmadı.');
 }
 if(is_link($root.'/routes')||is_link($root.'/routes/api.php'))throw new RuntimeException('Route symlink hedefi reddedildi.');
 require __DIR__.'/patch-routes.php';widgetRoutes(file_get_contents($root.'/routes/api.php'));
 if(($argv[2]??'')==='--files-only'){echo "FILES OK\n";exit;}
 if(!is_file($root.'/.env')||!is_file($root.'/artisan'))throw new RuntimeException('Laravel .env/artisan bulunamadı.');
 $loader=require $root.'/vendor/autoload.php';
 if($loader->isClassMapAuthoritative())foreach(['App\\Services\\StoryWidgets','App\\Models\\StoryWidgetResponse','App\\Http\\Controllers\\Api\\StoryWidgetController']as$class)if(!isset($loader->getClassMap()[$class]))throw new RuntimeException('Authoritative Composer classmap yeni sınıfları içermiyor. Önce composer dump-autoload --no-dev --optimize ile PSR-4 fallback açılmalı.');
 $app=require $root.'/bootstrap/app.php';$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
 foreach(['users','stories','story_uploads','story_publications']as$table)if(!Illuminate\Support\Facades\Schema::hasTable($table))throw new RuntimeException('Eksik tablo: '.$table);
 if(!Illuminate\Support\Facades\Schema::hasColumn('stories','interactions'))throw new RuntimeException('Önce mevcut Story interactions kurulmalı.');
 $route=collect(Illuminate\Support\Facades\Route::getRoutes()->getRoutes())->first(fn($r)=>$r->uri()==='api/stories/publishing-capabilities');
 if(!$route||!in_array('auth:sanctum',$route->gatherMiddleware(),true))throw new RuntimeException('Story API auth:sanctum doğrulanamadı.');
 if(is_file($root.'/routes/story_widgets.php')&&str_contains(file_get_contents($root.'/routes/api.php'),"require __DIR__.'/story_widgets.php';")){
  foreach(['api/stories/{story}/stickers/{sticker}','api/stories/{story}/stickers/{sticker}/answer']as$uri){$widgetRoute=collect(Illuminate\Support\Facades\Route::getRoutes()->getRoutes())->first(fn($r)=>$r->uri()===$uri);if(!$widgetRoute||!in_array('auth:sanctum',$widgetRoute->gatherMiddleware(),true))throw new RuntimeException('Widget route yetkisi doğrulanamadı. Route cache temizlenip authenticated grup kontrol edilmeli.');}
 }
 $has=Illuminate\Support\Facades\Schema::hasTable('story_widget_responses');
 $recorded=Illuminate\Support\Facades\DB::table('migrations')->where('migration','2026_11_05_230000_create_story_widget_responses')->exists();
 if($has!==$recorded)throw new RuntimeException('Widget tablosu/migration kaydı tutarsız; mevcut tablo değiştirilmedi.');
 if($has)foreach(['story_id','sticker_id','user_id','kind','option_id','answer_text','slider_value']as$column)if(!Illuminate\Support\Facades\Schema::hasColumn('story_widget_responses',$column))throw new RuntimeException('Widget tablosu beklenen şemada değil.');
 echo "CHECK OK — veriler değiştirilmedi.\n";
}catch(Throwable $e){fwrite(STDERR,'STOP: '.$e->getMessage()."\n");exit(1);}
