#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
test -f .env || { echo 'Existing production .env required.' >&2; exit 1; }
mkdir -p storage/app/private storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
php artisan optimize:clear
php scripts/live-deploy.php --check
php artisan down --retry=60
# A failure intentionally leaves maintenance mode active for investigation.
php scripts/live-deploy.php --apply
php artisan stories:secure-legacy-media
php artisan config:cache
php artisan view:cache
php artisan queue:restart
php artisan up
echo 'Upgrade complete. Verify /up, authenticated Story capabilities and your queue supervisor.'
