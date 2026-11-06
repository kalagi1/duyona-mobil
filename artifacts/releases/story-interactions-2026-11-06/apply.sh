#!/usr/bin/env bash
set -euo pipefail
story_release_dir="$(cd "$(dirname "$0")" && pwd)"
story_backend_dir="${1:-/var/www/vhosts/duyona.com/api.duyona.com}"
story_php="/opt/plesk/php/8.2/bin/php"
cd "$story_backend_dir"
test -f artisan
test -f .env
test -f scripts/live-deploy.php
for story_controller in StoryWidgetController.php StoryChainController.php StoryPublishingController.php; do
  "$story_php" -l "$story_release_dir/backend/app/Http/Controllers/Api/$story_controller"
done
"$story_php" scripts/live-deploy.php --check
story_backup_dir="$HOME/duyona-ozel-yedekler/story-interactions-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$story_backup_dir"
for story_controller in StoryWidgetController.php StoryChainController.php StoryPublishingController.php; do
  cp -p "app/Http/Controllers/Api/$story_controller" "$story_backup_dir/"
done
"$story_php" artisan down --retry=60
# A failure after this point leaves maintenance active for investigation.
cp -a "$story_release_dir/backend/." ./
"$story_php" artisan optimize:clear
"$story_php" artisan config:cache
"$story_php" artisan queue:restart
"$story_php" artisan up
echo "Story interactions updated. Controller backup: $story_backup_dir"
