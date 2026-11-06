#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
MODE="${1:?check veya apply belirtin}"
[[ "$MODE" == check || "$MODE" == apply ]] || exit 1
PACKAGE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
APP_DIR="$(cd -- "${2:?Laravel dizini gerekli}" && pwd -P)"
PHP_BIN="${PHP_BIN:-/opt/plesk/php/8.3/bin/php}"
[[ -x "$PHP_BIN" && -f "$APP_DIR/artisan" && -f "$APP_DIR/.env" ]] || { echo 'PHP veya Laravel bulunamadı.'; exit 1; }
[[ "$PACKAGE_DIR/" != "$APP_DIR/"* ]] || { echo 'Paketi Laravel dizini dışında açın.'; exit 1; }
cd -- "$PACKAGE_DIR"
sha256sum -c SHA256SUMS
while IFS= read -r file; do "$PHP_BIN" -l "$PACKAGE_DIR/payload/$file"; done < files.txt
"$PHP_BIN" "$PACKAGE_DIR/check.php" "$APP_DIR"
[[ "$MODE" == apply ]] || exit 0
BACKUP_PARENT="${BACKUP_PARENT:-$HOME/duyona-private-backups}"
mkdir -p -- "$BACKUP_PARENT"
BACKUP_PARENT="$(cd -- "$BACKUP_PARENT" && pwd -P)"
case "$BACKUP_PARENT/" in *'/httpdocs/'*|*'/public_html/'*|"$APP_DIR/public/"*) echo 'Yedek dizini web kökü içinde olamaz.'; exit 1;; esac
BACKUP_DIR="$BACKUP_PARENT/story-widgets-$(date +%Y%m%d-%H%M%S)-$$"
mkdir -m 700 -- "$BACKUP_DIR"
cd -- "$APP_DIR"
exec 9>storage/framework/duyona-deploy.lock
flock -n 9 || { echo 'Başka kurulum çalışıyor.'; exit 1; }
"$PHP_BIN" "$PACKAGE_DIR/check.php" "$APP_DIR"
while IFS= read -r file; do
 if [[ -f "$APP_DIR/$file" ]]; then mkdir -p -- "$BACKUP_DIR/$(dirname "$file")"; cp -p -- "$APP_DIR/$file" "$BACKUP_DIR/$file"; else printf '%s\n' "$file" >> "$BACKUP_DIR/new-files.txt"; fi
done < "$PACKAGE_DIR/files.txt"
mkdir -p -- "$BACKUP_DIR/routes"
cp -p -- "$APP_DIR/routes/api.php" "$BACKUP_DIR/routes/api.php"
trap 'echo "STOP: Kurulum tamamlanmadı; uygulama bakımda kalmış olabilir. Yedek: $BACKUP_DIR. Migration rollback veya veri silme çalıştırmayın." >&2' ERR
"$PHP_BIN" artisan down --retry=30
while IFS= read -r file; do
 [[ ! -e "$APP_DIR/$file.widgets-new" && ! -L "$APP_DIR/$file.widgets-new" ]]
 mkdir -p -- "$APP_DIR/$(dirname "$file")"
 cp -- "$PACKAGE_DIR/payload/$file" "$APP_DIR/$file.widgets-new"
 chmod 644 "$APP_DIR/$file.widgets-new"
 mv -- "$APP_DIR/$file.widgets-new" "$APP_DIR/$file"
done < "$PACKAGE_DIR/files.txt"
"$PHP_BIN" "$PACKAGE_DIR/patch-routes.php" "$APP_DIR"
"$PHP_BIN" -l "$APP_DIR/routes/api.php"
"$PHP_BIN" artisan migrate --path=database/migrations/2026_11_05_230000_create_story_widget_responses.php --force
"$PHP_BIN" artisan route:clear
"$PHP_BIN" artisan queue:restart
"$PHP_BIN" "$PACKAGE_DIR/check.php" "$APP_DIR"
"$PHP_BIN" artisan up
echo "STORY ETKİLEŞİMLİ STICKER PAKETİ KURULDU. Yedek: $BACKUP_DIR"
echo 'Plesk PHP/OPcache yenilenip /stories/publishing-capabilities üzerinde widgets_version: 1 doğrulanmalı.'
