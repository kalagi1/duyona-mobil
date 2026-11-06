#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
PACKAGE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
APP_DIR="$(cd -- "${1:?Laravel dizinini belirtin}" && pwd -P)"
PHP_BIN="${PHP_BIN:-/opt/plesk/php/8.3/bin/php}"
[[ -x "$PHP_BIN" && -f "$APP_DIR/.env" && -f "$APP_DIR/artisan" ]] || { echo 'PHP/Laravel bulunamadı.'; exit 1; }
[[ "$PACKAGE_DIR/" != "$APP_DIR/"* ]] || { echo 'Paketi API dışında Ana dizine açın.'; exit 1; }
MODE="${3:-apply}"
[[ "$MODE" == 'check' || "$MODE" == 'apply' ]] || { echo 'Mod check veya apply olmalı.'; exit 1; }
cd -- "$PACKAGE_DIR"
sha256sum -c SHA256SUMS
while read -r old_hash new_hash file; do
  [[ ! -L "$APP_DIR/$file" ]] || { echo "STOP: Symlink: $file"; exit 1; }
  if [[ -e "$APP_DIR/$file" ]]; then
    actual="$(sha256sum "$APP_DIR/$file" | cut -d ' ' -f 1)"
    [[ "$actual" == "$new_hash" || ",$old_hash," == *",$actual,"* ]] || { echo "STOP: Canlı dosya beklenen sürümden farklı: $file"; exit 1; }
  else
    [[ "$old_hash" == '-' ]] || { echo "STOP: Mevcut dosya bulunamadı: $file"; exit 1; }
  fi
  "$PHP_BIN" -l "$PACKAGE_DIR/payload/$file"
done < changes.txt
"$PHP_BIN" -l "$PACKAGE_DIR/repair.php"
if [[ "$MODE" == 'check' ]]; then echo 'DOSYA KONTROLÜ BAŞARILI. Veri değiştirilmedi.'; exit 0; fi
"$PHP_BIN" "$PACKAGE_DIR/repair.php" "$APP_DIR" check
[[ ! -f "$APP_DIR/storage/framework/down" ]] || { echo 'Uygulama zaten bakımda; durduruldu.'; exit 1; }
BACKUP_PARENT="${2:?API dışındaki özel yedek dizinini belirtin}"
mkdir -p -- "$BACKUP_PARENT"
BACKUP_PARENT="$(cd -- "$BACKUP_PARENT" && pwd -P)"
[[ "$BACKUP_PARENT/" != "$APP_DIR/"* ]] || { echo 'Yedek API dışında olmalı.'; exit 1; }
BACKUP_DIR="$BACKUP_PARENT/story-viewer-082-$(date +%Y%m%d-%H%M%S)-$$"
mkdir -m 700 -- "$BACKUP_DIR"
cd -- "$APP_DIR"
exec 9>storage/framework/duyona-deploy.lock
flock -n 9 || { echo 'Başka kurulum çalışıyor.'; exit 1; }
while read -r old_hash new_hash file; do
  if [[ -f "$APP_DIR/$file" ]]; then mkdir -p -- "$BACKUP_DIR/$(dirname "$file")"; cp -p -- "$APP_DIR/$file" "$BACKUP_DIR/$file"; else echo "$file" >> "$BACKUP_DIR/new-files.txt"; fi
done < "$PACKAGE_DIR/changes.txt"
"$PHP_BIN" "$PACKAGE_DIR/backup-schema.php" "$APP_DIR" "$BACKUP_DIR"
trap 'echo "STOP: Hata oluştu. Yedek: $BACKUP_DIR. Çıktıyı inceleyin; uygulama bakımda kalmış olabilir." >&2' ERR
"$PHP_BIN" artisan down --retry=30
"$PHP_BIN" "$PACKAGE_DIR/repair.php" "$APP_DIR" backup "$BACKUP_DIR"
while read -r old_hash new_hash file; do
  mkdir -p -- "$APP_DIR/$(dirname "$file")"
  [[ ! -e "$APP_DIR/$file.story-new" && ! -L "$APP_DIR/$file.story-new" ]]
  cp -- "$PACKAGE_DIR/payload/$file" "$APP_DIR/$file.story-new"
  chmod 644 "$APP_DIR/$file.story-new"
  mv -- "$APP_DIR/$file.story-new" "$APP_DIR/$file"
done < "$PACKAGE_DIR/changes.txt"
"$PHP_BIN" artisan config:clear
"$PHP_BIN" artisan migrate --force --path=database/migrations/2026_11_02_180000_add_story_publishing_protocol.php
"$PHP_BIN" artisan migrate --force --path=database/migrations/2026_11_05_200000_fix_story_expiry_auto_update.php
"$PHP_BIN" artisan migrate --force --path=database/migrations/2026_11_05_210000_add_story_interactions.php
"$PHP_BIN" "$PACKAGE_DIR/repair.php" "$APP_DIR" repair "$BACKUP_DIR"
"$PHP_BIN" "$PACKAGE_DIR/repair.php" "$APP_DIR" verify
"$PHP_BIN" artisan route:clear
"$PHP_BIN" artisan queue:restart
"$PHP_BIN" artisan up
echo "DUYONA STORIES TOPLU KURULUM TAMAM. Yedek: $BACKUP_DIR"
echo 'Web PHP OPcache timestamp denetimi kapalıysa Plesk üzerinden PHP-FPM yeniden başlatılmalıdır.'
