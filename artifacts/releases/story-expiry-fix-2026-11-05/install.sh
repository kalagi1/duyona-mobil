#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
PACKAGE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
APP_DIR="$(cd -- "${1:?Laravel dizinini belirtin}" && pwd -P)"
PHP_BIN="${PHP_BIN:-/opt/plesk/php/8.3/bin/php}"
MIGRATION='database/migrations/2026_11_05_200000_fix_story_expiry_auto_update.php'
[[ -x "$PHP_BIN" && -f "$APP_DIR/.env" && -f "$APP_DIR/artisan" ]]
[[ "$PACKAGE_DIR/" != "$APP_DIR/"* ]] || { echo 'Paketi API dışında Ana dizine açın.'; exit 1; }
cd -- "$PACKAGE_DIR"
sha256sum -c SHA256SUMS
"$PHP_BIN" -l repair.php
"$PHP_BIN" -l "payload/$MIGRATION"
[[ ! -L "$APP_DIR/$MIGRATION" ]]
if [[ -f "$APP_DIR/$MIGRATION" ]]; then cmp -s "payload/$MIGRATION" "$APP_DIR/$MIGRATION" || { echo 'Migration farklı; durduruldu.'; exit 1; }; fi
BACKUP_PARENT="${2:?API disindaki ozel yedek dizinini belirtin}"
mkdir -p -- "$BACKUP_PARENT"
BACKUP_PARENT="$(cd -- "$BACKUP_PARENT" && pwd -P)"
[[ "$BACKUP_PARENT/" != "$APP_DIR/"* ]] || { echo 'Yedek API dışında olmalı.'; exit 1; }
cd -- "$APP_DIR"
exec 9>storage/framework/duyona-deploy.lock
flock -n 9 || { echo 'Başka kurulum çalışıyor.'; exit 1; }
"$PHP_BIN" "$PACKAGE_DIR/repair.php" "$APP_DIR" check
[[ ! -f storage/framework/down ]] || { echo 'Uygulama zaten bakımda; durduruldu.'; exit 1; }
BACKUP_DIR="$BACKUP_PARENT/story-expiry-$(date +%Y%m%d-%H%M%S)-$$"
mkdir -m 700 -- "$BACKUP_DIR"
cp -- "$PACKAGE_DIR/payload/$MIGRATION" "$BACKUP_DIR/migration-applied.php"
cp -- "$PACKAGE_DIR/repair.php" "$BACKUP_DIR/repair-applied.php"
maintenance=0
on_error() {
  local code=$?
  trap - ERR
  if [[ "$maintenance" == 1 ]]; then "$PHP_BIN" artisan up || true; fi
  echo "STOP: Kurulum tamamlanmadı. Yedek: $BACKUP_DIR. Çıktıyı paylaşın." >&2
  exit "$code"
}
trap on_error ERR
"$PHP_BIN" artisan down --retry=30
maintenance=1
"$PHP_BIN" "$PACKAGE_DIR/repair.php" "$APP_DIR" backup "$BACKUP_DIR"
cp -- "$PACKAGE_DIR/payload/$MIGRATION" "$APP_DIR/$MIGRATION"
chmod 644 "$APP_DIR/$MIGRATION"
# Run only this migration; do not run unrelated pending migrations.
"$PHP_BIN" artisan migrate --force --path="$MIGRATION"
"$PHP_BIN" "$PACKAGE_DIR/repair.php" "$APP_DIR" repair "$BACKUP_DIR"
"$PHP_BIN" "$PACKAGE_DIR/repair.php" "$APP_DIR" verify
"$PHP_BIN" artisan up
maintenance=0
trap - ERR
echo "STORY SÜRE DÜZELTMESİ TAMAM. Yedek: $BACKUP_DIR"
echo 'Medya/kullanıcı/paylaşım silinmedi. Uygulama kodu ve saat dilimi değiştirilmedi.'
