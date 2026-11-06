#!/usr/bin/env bash
set -euo pipefail
premium_release="$(cd "$(dirname "$0")" && pwd)"
premium_php="${PREMIUM_PHP:-/opt/plesk/php/8.2/bin/php}"
if [ ! -x "$premium_php" ]; then premium_php="$(command -v php)"; fi
exec "$premium_php" "$premium_release/install.php" "${1:-/var/www/vhosts/duyona.com/api.duyona.com}" "${2:-}"
