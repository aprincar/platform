#!/usr/bin/env bash
set -euo pipefail

readarray -t browsers < <(node - <<'NODE'
const path = require('node:path');
const chrome = require('@playwright/test').chromium.executablePath();
const versionDir = path.basename(path.dirname(path.dirname(chrome)));
if (!versionDir.startsWith('chromium-')) throw new Error(`Unexpected Chromium path: ${chrome}`);
const cache = path.dirname(path.dirname(path.dirname(chrome)));
const shell = path.join(
  cache,
  versionDir.replace(/^chromium-/, 'chromium_headless_shell-'),
  'chrome-headless-shell-linux64',
  'chrome-headless-shell',
);
for (const executable of [chrome, shell]) {
  if (!require('node:fs').existsSync(executable)) throw new Error(`Missing Playwright browser: ${executable}`);
  process.stdout.write(executable + '\n');
}
NODE
)
profile="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/aprincar-playwright-chromium.apparmor"

{
  printf 'abi <abi/4.0>,\ninclude <tunables/global>\n'
  for index in "${!browsers[@]}"; do
    printf 'profile aprincar-playwright-chromium-%s "%s" flags=(unconfined) {\n  userns,\n}\n' \
      "$index" "${browsers[$index]}"
  done
} > "$profile"
sudo install -m 0644 "$profile" /etc/apparmor.d/aprincar-playwright-chromium
sudo apparmor_parser --replace --verbose /etc/apparmor.d/aprincar-playwright-chromium

node - <<'NODE'
const { chromium } = require('@playwright/test');
(async () => {
  const browser = await chromium.launch({ chromiumSandbox: true });
  console.log(`Sandboxed Playwright Chromium launched: ${browser.version()}`);
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
NODE
