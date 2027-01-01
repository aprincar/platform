import fs from 'node:fs';
import path from 'node:path';
import { games } from '../src/config/games.mjs';
import { execFileSync } from 'node:child_process';
import { literacyGames } from '../src/config/literacy-games.mjs';
import { journeyGames } from '../src/config/journey-games.mjs';
import { artifactHashes, assertArtifactApproval, readJourneyApprovals, readReleaseApproval, verifyApprovedArtifacts } from './release-catalog.mjs';
import { loadReviewedInstructions } from './instruction-recordings.mjs';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const gamesDir = path.join(root, 'games');
const challengeSource = fs.readFileSync(path.join(root, 'src/challenges/index.mjs'), 'utf8').replace(/\bexport\s+/g, '');
const sdk = fs.readFileSync(path.join(root, 'src/runtime/sdk-bridge.js'), 'utf8');
const brand = fs.readFileSync(path.join(root, 'src/runtime/brand.js'), 'utf8');

// Common infrastructure
const audio = fs.readFileSync(path.join(root, 'src/common/audio.js'), 'utf8');
const instructions = fs.readFileSync(path.join(root, 'src/common/instructions.js'), 'utf8');
const roundSession = fs.readFileSync(path.join(root, 'src/common/round-session.js'), 'utf8');
const instructionPlayer = fs.readFileSync(path.join(root, 'src/common/pedagogical-audio.mjs'), 'utf8').replace(/^export /gm, '');
// The official build uses only reviewed, versioned material. Do not accept
// an environment override that could inject an untracked recording into CI.
const instructionDirectory = path.join(root, 'content', 'instruction-recordings');
const reviewedInstructions = loadReviewedInstructions(instructionDirectory, games.map(game => game.slug));
const vectorArt = fs.readFileSync(path.join(root, 'src/common/vector-art.js'), 'utf8');
const feedback = fs.readFileSync(path.join(root, 'src/common/feedback.js'), 'utf8');
const inputGestures = fs.readFileSync(path.join(root, 'src/common/input-gestures.js'), 'utf8');
const layout = fs.readFileSync(path.join(root, 'src/common/layout.js'), 'utf8');
const traceTools = fs.readFileSync(path.join(root, 'src/common/trace-tools.js'), 'utf8');
const phaserConfig = fs.readFileSync(path.join(root, 'src/common/phaser-config.js'), 'utf8');
const baseScene = fs.readFileSync(path.join(root, 'src/common/base-scene.js'), 'utf8');

const phaser = fs.readFileSync(path.join(root, 'vendor/phaser.min.js'), 'utf8');
const three = fs.readFileSync(path.join(root, 'vendor/three.bundle.min.js'), 'utf8');

const css = `
*{box-sizing:border-box}html,body,#game{width:100%;height:100%;margin:0;overflow:hidden}body{font-family:"Poppins",Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f8fbff;color:#14213f}canvas{display:block;touch-action:none}.three-ui{position:absolute;z-index:3;left:0;right:0;top:0;padding:20px 28px;pointer-events:none;text-align:center}.three-brand{position:absolute;left:22px;top:14px}.aprincar-game-lockup{display:flex;align-items:center;gap:8px;color:#2563eb;font:800 18px/1 "Poppins",Inter,system-ui,sans-serif}.aprincar-game-lockup svg{width:36px;height:36px;display:block}.aprincar-game-wordmark{display:inline-flex;letter-spacing:-.04em}.three-ui #three-level{position:absolute;right:26px;top:23px;color:#2563eb;font-weight:800}.three-ui h1{margin:28px auto 4px;font-size:clamp(24px,4vw,36px)}.three-ui p{margin:0;color:#6f716d;font-weight:700}#three-canvas{width:100%;height:100%}@media(max-width:600px){.three-ui{padding:12px 14px}.three-brand{left:12px;top:10px}.aprincar-game-lockup{font-size:14px;gap:5px}.aprincar-game-lockup svg{width:28px;height:28px}.three-ui #three-level{right:14px;top:15px;font-size:13px}.three-ui h1{margin:48px auto 4px;font-size:clamp(22px,7vw,30px);max-width:82vw}.three-ui p{font-size:13px;max-width:88vw;margin:0 auto;line-height:1.3}}@media(orientation:landscape) and (max-height:560px){.three-ui h1{margin:24px auto 2px}.three-ui p{font-size:12px}}
.aprincar-embedded-hud{position:absolute;inset:0;z-index:5;pointer-events:none;color:#14213f;font-family:"Poppins",Inter,system-ui,sans-serif}
.aprincar-game-progress{position:absolute;top:0;left:0;right:0;height:var(--game-hud-header);display:flex;align-items:center;justify-content:space-between;padding:1px 12px;border-bottom:1px solid #dce8f7;background:#fff}
.aprincar-game-phase,.aprincar-game-stars{display:inline-flex;align-items:center;min-height:29px;padding:3px 12px;border-radius:18px;font-size:14px;font-weight:800;line-height:1.2}
.aprincar-game-phase{color:#1745a5;background:#eaf2ff}
.aprincar-game-stars{color:#835309;background:#fff3cd}
.aprincar-instruction-replay{pointer-events:auto;touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:78px;border:1px solid #c9d9f3;border-radius:14px;background:#f2f7ff;color:#1745a5;font:800 14px/1.1 system-ui,sans-serif;padding:5px 10px;cursor:pointer}
.aprincar-instruction-replay svg{width:21px;height:21px}
.aprincar-basket-counter{position:fixed;transform:translateX(-50%);z-index:3;pointer-events:none;display:flex;align-items:center;justify-content:center;padding:0 10px;border-radius:12px;background:#fff3cd;color:#78350f;font:800 13px/1.1 system-ui,sans-serif;white-space:nowrap}
.aprincar-instruction-replay:focus-visible{outline:3px solid #1d4ed8;outline-offset:-3px}
.three-ui .aprincar-instruction-replay{position:absolute;left:50%;top:5px;transform:translateX(-50%)}
.three-ui--embedded .three-brand{display:none}
.three-ui--embedded #three-level{left:14px;right:auto}
.three-ui h1{margin-top:48px}

.aprincar-game-prompt{position:absolute;top:var(--game-hud-header);left:14px;right:14px;height:var(--game-hud-prompt);display:flex;align-items:center;justify-content:center;margin:0;text-align:center;font-size:clamp(17px,4.7vw,23px);font-weight:800;line-height:1.23}
.aprincar-embedded-hud.has-copy .aprincar-game-prompt{right:116px;gap:6px}
.aprincar-game-prompt svg{height:52px;width:52px;flex:none;color:#1745a5;background:#eaf2ff;border-radius:12px}
.aprincar-writing-mode{pointer-events:auto;position:absolute;right:10px;top:calc(var(--game-hud-header) + (var(--game-hud-prompt) - 48px)/2);min-height:48px;width:98px;border:2px solid #1745a5;background:#fff;color:#1745a5;border-radius:14px;font:800 15px/1.1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
.aprincar-writing-mode:focus-visible{outline:3px solid #14213f;outline-offset:2px}
.aprincar-writing-mode:disabled{cursor:default;color:#475569;background:#f1f5f9;border-color:#64748b}
.aprincar-game-feedback-area{position:absolute;bottom:0;left:12px;right:12px;height:var(--game-hud-footer);display:flex;align-items:center;justify-content:center}
.aprincar-game-feedback:not(:empty){padding:8px 16px;border-radius:18px;font-size:clamp(16px,4.4vw,21px);font-weight:800;line-height:1.2;text-align:center;color:#16439b;background:#eaf2ff}
.aprincar-game-feedback[data-instruction-notice]{padding:5px 10px;font-size:14px;line-height:1.25}
.aprincar-game-feedback[data-result="success"]{color:#166534;background:#dcfce7}
.aprincar-game-feedback[data-result="retry"]{color:#854d0e;background:#fef3c7}
`;

for (const game of games) {
  const dir = path.join(gamesDir, game.slug);
  fs.mkdirSync(dir, { recursive: true });

  const gameFile = path.join(root, `src/games/${game.slug}.js`);
  const gameSpecificCode = fs.existsSync(gameFile) ? fs.readFileSync(gameFile, 'utf8') : '';

  const config = JSON.stringify({
    name: game.name,
    mode: game.mode,
    variant: game.variant,
    answer: game.answer,
    answers: game.answers,
    skillId: game.skillId,
    fantasy: game.experience.fantasy,
    mechanic: game.experience.mechanic,
    familyId: game.familyId,
    objective: game.objective,
    mobileFirst: game.mobileFirst === true,
    roundSession: game.slug !== 'paint-free'
  });

  const reviewed = JSON.stringify(reviewedInstructions[game.slug] || {}).replaceAll('<', '\\u003c');
  let engine;
  if (game.mode === 'three') {
    engine = `${three}\n${brand}\n${audio}\n${instructionPlayer}\n${instructions}\n${roundSession}\n${gameSpecificCode}`;
  } else {
    engine = `${phaser}\n${brand}\n${audio}\n${instructionPlayer}\n${instructions}\n${roundSession}\n${vectorArt}\n${feedback}\n${inputGestures}\n${layout}\n${traceTools}\n${phaserConfig}\n${baseScene}\n${gameSpecificCode}`;
  }

  const licenseFile = game.mode === 'three' ? 'THREE-LICENSE.txt' : 'PHASER-LICENSE.md';
  const notice = fs.readFileSync(path.join(root, 'vendor', licenseFile), 'utf8').replaceAll('\r\n','\n').trim();
  if (notice.includes('--')) throw new Error('Unsafe engine license comment');
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><!-- ${notice} --><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${game.name} — Aprincar</title><style>${css}</style></head><body><div id="game"></div><script>window.APRINCAR_GAME_CONFIG=${config};window.APRINCAR_REVIEWED_INSTRUCTIONS=${reviewed};</script><script>${sdk}</script><script>${challengeSource}</script><script>${engine}</script></body></html>`;

  const manifest = {
    manifestVersion: 1,
    id: game.id,
    kind: 'game',
    version: '1.1.57-access.1',
    publisher: 'aprincar',
    name: { 'pt-BR': game.name },
    description: { 'pt-BR': game.description },
    engines: { aprincar: '^1.0.0', sdkProtocol: 1 },
    entrypoints: { game: 'game.html' },
    permissions: game.permissions ?? [],
    optionalPermissions: [],
    contributes: {
      skills: [game.skillId],
      secondarySkills: game.secondarySkills ?? [],
      ageGuidance: { min: game.ages[0], max: game.ages[1] },
      interests: game.interests,
      playType: game.playType,
    },
    experience: game.experience,
    offline: true,
    bundleMode: 'single-html',
  };

  fs.writeFileSync(path.join(dir, 'game.html'), html);
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(dir, 'README.md'), `# ${game.name}\n\nJogo oficial Aprincar. Fonte modular em \`src/games/${game.slug}.js\`; este diretório contém o artefato gerado.\n`);
}

console.log(`Built ${games.length} official games (Modular Architecture)`);

// Optional literacy additions are generated only from reviewed committed sources.
const approval = readReleaseApproval();
if (approval) {
  const env = { ...process.env };
  delete env.APRINCAR_RECORDINGS_DIR;
  execFileSync(process.execPath, [path.join(root, 'scripts/build-literacy-preview.mjs'), '--candidate'], { env, stdio: 'inherit' });
  const candidate = path.join(root, 'dist', 'release-candidate');
  // This directory holds only the literacy games. Each journey is checked below.
  verifyApprovedArtifacts(candidate, approval, new Map());
  for (const game of literacyGames) {
    const destination = path.join(gamesDir, game.slug);
    fs.mkdirSync(destination, { recursive: true });
    for (const file of ['game.html', 'manifest.json']) {
      fs.copyFileSync(path.join(candidate, game.slug, file), path.join(destination, file));
    }
    fs.writeFileSync(path.join(destination, 'README.md'), '# ' + game.name + '\n\nGenerated from reviewed literacy content.\n');
  }
} else {
  revoke(literacyGames);
}

const journeys = readJourneyApprovals();
for (const game of journeyGames) {
  if (!journeys.has(game.id)) continue;
  // The bundler is only needed once a journey has been approved.
  const { buildJourney, journeyCandidates } = await import('./build-journeys.mjs');
  await buildJourney(game);
  assertArtifactApproval(artifactHashes(journeyCandidates, game), journeys.get(game.id));
  const destination = path.join(gamesDir, game.slug);
  fs.mkdirSync(destination, { recursive: true });
  for (const file of ['game.html', 'manifest.json']) {
    fs.copyFileSync(path.join(journeyCandidates, game.slug, file), path.join(destination, file));
  }
  fs.writeFileSync(path.join(destination, 'README.md'), '# ' + game.name + '\n\nGenerated from an approved journey release.\n');
}
revoke(journeyGames.filter(game => !journeys.has(game.id)));

// Remove only generated snapshots, never other source directories.
function revoke(list) {
  for (const game of list) {
    const directory = path.join(gamesDir, game.slug);
    for (const file of ['game.html', 'manifest.json', 'README.md']) fs.rmSync(path.join(directory, file), { force: true });
    if (fs.existsSync(directory) && fs.readdirSync(directory).length === 0) fs.rmdirSync(directory);
  }
}
