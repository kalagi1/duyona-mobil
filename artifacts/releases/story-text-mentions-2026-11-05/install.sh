#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
MODE="${1:?check veya apply belirtin}"
[[ "$MODE" == check || "$MODE" == apply ]] || exit 1
PACKAGE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
APP_DIR="$(cd -- "${2:?Laravel dizinini belirtin}" && pwd -P)"
PHP_BIN="${PHP_BIN:-/opt/plesk/php/8.3/bin/php}"
[[ -x "$PHP_BIN" && -f "$APP_DIR/.env" && -f "$APP_DIR/artisan" ]] || { echo 'PHP/Laravel bulunamadı.'; exit 1; }
[[ "$PACKAGE_DIR/" != "$APP_DIR/"* ]] || { echo 'Paketi API dizini dışında açın.'; exit 1; }
cd -- "$PACKAGE_DIR"
sha256sum -c SHA256SUMS
while read -r old_hash new_hash file; do
 [[ -f "$APP_DIR/$file" && ! -L "$APP_DIR/$file" ]] || { echo "STOP: Dosya bulunamadı veya symlink: $file"; exit 1; }
 actual="$(sha256sum "$APP_DIR/$file" | cut -d ' ' -f 1)"
 [[ "$actual" == "$old_hash" || "$actual" == "$new_hash" ]] || { echo "STOP: Canlı dosya beklenen sürümden farklı: $file. Yeni backend ile birleştirilmiş paket gerekli."; exit 1; }
 "$PHP_BIN" -l "$PACKAGE_DIR/payload/$file"
done < changes.txt
"$PHP_BIN" "$PACKAGE_DIR/check.php" "$APP_DIR"
[[ "$MODE" == apply ]] || { echo 'CHECK OK — kaynak ve veritabanı değiştirilmedi.'; exit 0; }
BACKUP_PARENT="$(dirname "$APP_DIR")/duyona-ozel-yedekler"
mkdir -p -- "$BACKUP_PARENT"
BACKUP_DIR="$BACKUP_PARENT/story-text-mentions-$(date +%Y%m%d-%H%M%S)-$$"
mkdir -m 700 -- "$BACKUP_DIR"
cd -- "$APP_DIR"
exec 9>storage/framework/duyona-deploy.lock
flock -n 9 || { echo 'Başka kurulum çalışıyor.'; exit 1; }
while read -r old_hash new_hash file; do
 actual="$(sha256sum "$APP_DIR/$file" | cut -d ' ' -f 1)"
 [[ "$actual" == "$old_hash" || "$actual" == "$new_hash" ]] || { echo "STOP: Dosya kurulum kontrolünden sonra değişti: $file"; exit 1; }
 mkdir -p -- "$BACKUP_DIR/$(dirname "$file")"
 cp -p -- "$APP_DIR/$file" "$BACKUP_DIR/$file"
done < "$PACKAGE_DIR/changes.txt"
trap 'echo "STOP: Kurulum tamamlanmadı. Yedek: $BACKUP_DIR. Uygulama bakımda kalmış olabilir." >&2' ERR
"$PHP_BIN" artisan down --retry=30
while read -r old_hash new_hash file; do
 [[ ! -e "$APP_DIR/$file.story-new" && ! -L "$APP_DIR/$file.story-new" ]]
 cp -- "$PACKAGE_DIR/payload/$file" "$APP_DIR/$file.story-new"
 chmod 644 "$APP_DIR/$file.story-new"
 mv -- "$APP_DIR/$file.story-new" "$APP_DIR/$file"
done < "$PACKAGE_DIR/changes.txt"
"$PHP_BIN" artisan queue:restart
"$PHP_BIN" artisan up
echo "METİN İÇİ STORY ETİKETLERİ GÜNCELLENDİ. Yedek: $BACKUP_DIR"
echo 'Migration veya veri silme yapılmadı. Gerekirse Plesk üzerinden PHP/OPcache yenilenmeli.'
