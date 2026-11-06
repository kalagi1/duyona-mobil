<?php
// CLI only. No uploads, publications, users, or media files are created/deleted.
use Illuminate\Support\Facades\DB;
if (PHP_SAPI !== 'cli') exit(1);
try {
require ($argv[1] ?? '').'/vendor/autoload.php';
(require $argv[1].'/bootstrap/app.php')->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$mode = $argv[2] ?? 'check';
if (!in_array($mode, ['check','backup','repair','verify'], true)) throw new RuntimeException('Unknown mode');
if (!in_array(DB::getDriverName(), ['mysql','mariadb'], true) || config('app.timezone') !== 'UTC') throw new RuntimeException('Expected MySQL/MariaDB and application UTC; stopped.');
$known = [
 109 => ['2026-11-05 13:10:50','2026-11-05 16:10:50','story-16-mw3kd3uo-jde4z8pb-r0-public'],
 110 => ['2026-11-05 13:11:08','2026-11-05 16:11:08','story-16-mw3kd3uo-jde4z8pb-r2-public'],
 111 => ['2026-11-05 13:20:46','2026-11-05 16:20:46','story-16-mw3kpx1e-8c2r02pn-r0-public'],
 112 => ['2026-11-05 13:31:32','2026-11-05 16:31:32','story-16-mw3l3sc3-143mhsku-r0-public'],
];
$definitions=[];
foreach (['stories','story_uploads'] as $table) {
 $column=DB::selectOne("SHOW FULL COLUMNS FROM `$table` WHERE Field = 'expires_at'");
 if (!$column || strtolower($column->Type)!=='timestamp' || $column->Null!=='NO') throw new RuntimeException("Unexpected $table.expires_at schema");
 if (in_array($mode,['repair','verify'],true) && str_contains(strtolower($column->Extra),'on update')) throw new RuntimeException("$table still has automatic expiry updates");
 $definitions[$table]=DB::selectOne("SHOW CREATE TABLE `$table`");
 // Any trigger could change expiry or other data: do not guess its purpose.
 if (DB::select('SHOW TRIGGERS WHERE `Table` = ?',[$table])) throw new RuntimeException("Unexpected triggers on $table; manual review needed");
}
function inspectKnown(int $id,array $expected,bool $lock=false): ?object {
 $query=DB::table('stories')->where('id',$id);if($lock)$query->lockForUpdate();$row=$query->first();
 if(!$row) { echo "Story $id yok/silinmiş; yeniden oluşturulmayacak.\n";return null; }
 $receipt=DB::table('story_publications')->where('story_id',$id)->where('user_id',16)->where('client_publish_id',$expected[2])->first();
 $target=(new DateTimeImmutable($expected[0],new DateTimeZone('UTC')))->modify('+24 hours')->format('Y-m-d H:i:s');
 if(!$receipt || (int)$row->user_id!==16 || $row->created_at!==$expected[0] || !in_array($row->expires_at,[$expected[1],$target],true)) throw new RuntimeException("Story $id differs from the observed incident; stopped without guessing.");
 return $row;
}
$rows=[];
foreach($known as $id=>$expected) { $row=inspectKnown($id,$expected);if($row)$rows[]=$row; }
if($mode==='backup') {
 $dir=realpath($argv[3]??'');if(!$dir||!is_dir($dir))throw new RuntimeException('Backup directory missing');
 $file=$dir.'/expiry-before.json';$stream=fopen($file,'x');if(!$stream)throw new RuntimeException('Backup already exists or cannot be created');
 $json=json_encode(['schema'=>$definitions,'stories'=>$rows,'publications'=>DB::table('story_publications')->whereIn('story_id',array_keys($known))->get(),'session'=>DB::selectOne('SELECT @@session.time_zone AS timezone, NOW() AS db_now')],JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR);
 if(fwrite($stream,$json)!==strlen($json)||!fflush($stream))throw new RuntimeException('Backup write failed');fclose($stream);chmod($file,0600);
 echo "Şema ve etkilenen kayıtların yedeği alındı.\n";
} elseif($mode==='repair') {
 $backup=json_decode(file_get_contents(($argv[3]??'').'/expiry-before.json'),true,512,JSON_THROW_ON_ERROR);
 if(!isset($backup['schema']['stories'],$backup['schema']['story_uploads'],$backup['stories']))throw new RuntimeException('Valid backup required');
 DB::transaction(function()use($known){
  foreach($known as $id=>$expected){
   $row=inspectKnown($id,$expected,true);if(!$row)continue;
   $target=(new DateTimeImmutable($expected[0],new DateTimeZone('UTC')))->modify('+24 hours')->format('Y-m-d H:i:s');
   if($row->expires_at===$target){echo "Story $id zaten doğru.\n";continue;}
   $count=DB::table('stories')->where('id',$id)->where('user_id',16)->where('created_at',$expected[0])->where('expires_at',$expected[1])->update(['expires_at'=>$target]);
   if($count!==1)throw new RuntimeException("Story $id changed concurrently");
   $after=DB::table('stories')->where('id',$id)->first();$before=(array)$row;$actual=(array)$after;unset($before['expires_at'],$actual['expires_at']);
   if($actual!==$before)throw new RuntimeException('Unexpected non-expiry data change');
   echo "Story $id: ilk oluşturulma anından itibaren 24 saat olarak düzeltildi.\n";
  }
 });
} elseif($mode==='verify') {
 foreach($rows as $row){
  $seconds=(new DateTimeImmutable($row->expires_at))->getTimestamp()-(new DateTimeImmutable($row->created_at))->getTimestamp();
  if($seconds!==86400)throw new RuntimeException("Story {$row->id}: expiry not 24h");
  echo "Story {$row->id}: 86400 saniye, aynı kimlik.\n";
 }
 echo "VERIFY OK — otomatik süre değişimi kapalı; bilinen paylaşımlar 24 saat.\n";
} else { echo "CHECK OK — şema ve bilinen kayıtlar doğrulandı; veri değiştirilmedi.\n"; }

} catch (Throwable $error) {
 fwrite(STDERR, "STOP: ".$error->getMessage().PHP_EOL);
 exit(1);
}
