#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
PACKAGE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
MODE="${1:-check}"
APP_DIR="$(cd -- "${2:?Kullanim: bash install.sh check|apply /tam/yol/api.duyona.com [yedek-dizini]}" && pwd -P)"
if [[ -z "${PHP_BIN:-}" ]]; then
  PHP_BIN="$(command -v php || true)"
  for candidate in /opt/plesk/php/8.3/bin/php /opt/plesk/php/8.2/bin/php /opt/plesk/php/8.4/bin/php; do
    if [[ -x "$candidate" ]]; then PHP_BIN="$candidate"; break; fi
  done
fi
[[ -x "$PHP_BIN" ]] || { echo 'PHP bulunamadı; PHP_BIN tam yolunu belirtin.'; exit 1; }
command -v sha256sum >/dev/null
(cd -- "$PACKAGE_DIR" && sha256sum --quiet -c SHA256SUMS)
echo "Kullanılan PHP: $PHP_BIN"
export PATH="$(dirname -- "$PHP_BIN"):$PATH"
case "$MODE" in check|apply) ;; *) echo 'Yalnız check veya apply kullanılabilir.'; exit 1;; esac
[[ "$PACKAGE_DIR/" != "$APP_DIR/"* ]] || { echo 'Paketi api.duyona.com DIŞINDA, Ana dizinde açın.'; exit 1; }
"$PHP_BIN" "$PACKAGE_DIR/deploy.php" check "$APP_DIR"
if [[ "$MODE" == check ]]; then exit 0; fi
BACKUP_PARENT="${3:?API klasoru disindaki ozel yedek dizinini belirtin}"
mkdir -p -- "$BACKUP_PARENT"
BACKUP_PARENT="$(cd -- "$BACKUP_PARENT" && pwd -P)"
[[ "$BACKUP_PARENT/" != "$APP_DIR/"* && "$BACKUP_PARENT/" != "$PACKAGE_DIR/"* ]] || { echo 'Yedek dizini uygulama/paket dışında olmalı.'; exit 1; }
BACKUP_DIR="$BACKUP_PARENT/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -m 700 -- "$BACKUP_DIR"
COMPOSER_BIN="${COMPOSER_BIN:-$(command -v composer || true)}"
if [[ -z "$COMPOSER_BIN" && -f /usr/lib/plesk-9.0/composer.phar ]]; then COMPOSER_BIN=/usr/lib/plesk-9.0/composer.phar; fi
[[ -f "$COMPOSER_BIN" ]] || { echo 'Composer bulunamadı. COMPOSER_BIN tam yolunu belirtin.'; exit 1; }
command -v tar >/dev/null
command -v gzip >/dev/null
cd -- "$APP_DIR"
# A lock prevents two copies of this installer from deploying simultaneously.
exec 9>"$APP_DIR/storage/framework/duyona-deploy.lock"
command -v flock >/dev/null
flock -n 9 || { echo 'Başka bir kurulum çalışıyor.'; exit 1; }
"$PHP_BIN" "$PACKAGE_DIR/deploy.php" check "$APP_DIR"
MAINTENANCE=0
failed() {
  echo "KURULUM DURDU. Yedek: $BACKUP_DIR" >&2
  if [[ "$MAINTENANCE" == 1 ]]; then
    echo 'Uygulama bakımda bırakıldı. Çıktıyı paylaşın; DB rollback/fresh çalıştırmayın.' >&2
  fi
}
trap failed ERR
# Keep dependencies installation explicit: never execute composer setup or migrations via Composer.
"$PHP_BIN" "$COMPOSER_BIN" validate --no-check-publish --no-check-all
"$PHP_BIN" artisan down --retry=60
MAINTENANCE=1
echo 'Veritabanı yedekleniyor...'
"$PHP_BIN" "$PACKAGE_DIR/deploy.php" backup "$APP_DIR" "$BACKUP_DIR"
echo 'Kaynak, .env, vendor ve mevcut medya yedekleniyor...'
tar -czf "$BACKUP_DIR/application.tar.gz" --exclude='./.git' -C "$APP_DIR" .
gzip -t "$BACKUP_DIR/application.tar.gz"
echo 'Yedekler doğrulandı; kaynak dosyaları uygulanıyor...'
"$PHP_BIN" "$PACKAGE_DIR/deploy.php" copy "$APP_DIR" "$BACKUP_DIR"
"$PHP_BIN" "$COMPOSER_BIN" install --no-dev --prefer-dist --optimize-autoloader --no-interaction --no-scripts
# Composer scripts are disabled; discard only Laravel's generated provider manifests
# before Artisan boots (the old manifests may refer to removed dev dependencies).
rm -f -- "$APP_DIR/bootstrap/cache/packages.php" "$APP_DIR/bootstrap/cache/services.php"
"$PHP_BIN" artisan config:clear
"$PHP_BIN" artisan route:clear
"$PHP_BIN" artisan view:clear
"$PHP_BIN" artisan event:clear
"$PHP_BIN" artisan package:discover --ansi
while IFS= read -r migration; do
  [[ -n "$migration" ]] || continue
  "$PHP_BIN" artisan migrate --force --path="database/migrations/$migration"
done < "$PACKAGE_DIR/migrations.txt"
# This app still calls env() outside config files, so do not config:cache.
"$PHP_BIN" "$PACKAGE_DIR/deploy.php" verify "$APP_DIR"
"$PHP_BIN" artisan queue:restart
"$PHP_BIN" artisan up
MAINTENANCE=0
echo "DUYONA TOPLU API V2 KURULUM TAMAM. Yedek: $BACKUP_DIR"
echo 'Plesk üzerinden alan adının PHP/OPcache işlemini yenileyin. Sonra giriş ve Story API kontrolünü yapın.'
