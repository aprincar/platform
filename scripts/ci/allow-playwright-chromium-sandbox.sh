#!/usr/bin/env bash
set -euo pipefail

chrome="$(node -e "process.stdout.write(require('@playwright/test').chromium.executablePath())")"
profile="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/aprincar-playwright-chromium.apparmor"

printf 'abi <abi/4.0>,\ninclude <tunables/global>\nprofile aprincar-playwright-chromium "%s" flags=(unconfined) {\n  userns,\n}\n' "$chrome" > "$profile"
sudo install -m 0644 "$profile" /etc/apparmor.d/aprincar-playwright-chromium
sudo apparmor_parser --replace --verbose /etc/apparmor.d/aprincar-playwright-chromium
