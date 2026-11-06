#!/usr/bin/env bash
set -euo pipefail
apple_release="$(cd "$(dirname "$0")" && pwd)"
apple_php="${APPLE_PHP:-/opt/plesk/php/8.2/bin/php}"
if [ ! -x "$apple_php" ]; then apple_php="$(command -v php)"; fi
exec "$apple_php" "$apple_release/install.php" "${1:-/var/www/vhosts/duyona.com/api.duyona.com}" "${2:-}"
