import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

function port(value, name) {
  assert.match(String(value), /^\d{1,5}$/, name + ' must be an integer port');
  const parsed = Number(value);
  assert(parsed >= 1024 && parsed <= 65535, name + ' must be between 1024 and 65535');
  return parsed;
}

export function resolvePorts(args = [], env = {}) {
  assert(args.length <= 2, 'Use at most APP_PORT HUB_PORT');
  const appPort = port(args[0] ?? env.APRINCAR_E2E_APP_PORT ?? 4173, 'APP_PORT');
  const hubPort = port(args[1] ?? env.APRINCAR_E2E_HUB_PORT ?? 4174, 'HUB_PORT');
  assert.notEqual(appPort, hubPort, 'App and Hub ports must be different');
  return { appPort, hubPort };
}

export function resolvePolling(env = {}) {
  const value = env.APRINCAR_E2E_POLLING;
  assert(value === undefined || value === '0' || value === '1', 'APRINCAR_E2E_POLLING must be 0 or 1');
  return value === '1';
}

export function runtimeConfigSource(repoRoot, { appPort, hubPort }, { polling = false } = {}) {
  const baseConfig = pathToFileURL(join(repoRoot, 'playwright.config.ts')).href;
  const appUrl = 'http://localhost:' + appPort;
  const hubUrl = 'http://localhost:' + hubPort;
  // Playwright refuses a server that declares both port and url, so drop the inherited port.
  const pollingEnv = polling ? "env: { CHOKIDAR_USEPOLLING: '1' }," : '';
  return `import base from ${JSON.stringify(baseConfig)};

export default {
  ...base,
  testDir: ${JSON.stringify(join(repoRoot, 'e2e'))},
  webServer: [
    {
      ...base.webServer[0],
      command: 'npm --prefix apps/app run dev -- --strictPort --port=${appPort}',
      cwd: ${JSON.stringify(repoRoot)},
      port: undefined,
      url: ${JSON.stringify(appUrl)},
      ${pollingEnv}
    },
    {
      ...base.webServer[1],
      command: 'npm --ignore-scripts --prefix apps/hub run dev -- --strictPort --port=${hubPort}',
      cwd: ${JSON.stringify(repoRoot)},
      port: undefined,
      url: ${JSON.stringify(hubUrl)},
      ${pollingEnv}
    },
  ],
  use: { ...base.use, baseURL: ${JSON.stringify(appUrl)} },
};
`;
}

export function expectedServerConfig(repoRoot, { appPort, hubPort }) {
  return {
    appUrl: 'http://localhost:' + appPort,
    appCommand: 'npm --prefix apps/app run dev -- --strictPort --port=' + appPort,
    hubCommand: 'npm --ignore-scripts --prefix apps/hub run dev -- --strictPort --port=' + hubPort,
    appPort,
    hubPort,
    testDir: join(repoRoot, 'e2e'),
  };
}
