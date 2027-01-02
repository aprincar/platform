import { execFileSync } from 'node:child_process';

const paths = [
  'games/official/games',
  'apps/app/public/registry.json',
  'apps/app/public/guided.json',
  'apps/app/public/extensions',
  'apps/hub/public/registry.json',
  'apps/hub/public/extensions',
];
const tracked = execFileSync('git', ['ls-files', '--', ...paths], { encoding: 'utf8' });
if (tracked.trim()) {
  console.error(
    'Generated game snapshots must not be committed; they are built from games/official/src:\\n' + tracked,
  );
  process.exitCode = 1;
} else {
  console.log('Generated official game snapshots are build outputs and are not tracked.');
}
