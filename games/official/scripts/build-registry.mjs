import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expectedOfficialGames, assertOfficialCatalog, readReleaseApproval, verifyApprovedArtifacts } from './release-catalog.mjs';

const gamesDirectory = new URL('../games/', import.meta.url).pathname;
const outputDirectory = new URL('../dist/', import.meta.url).pathname;
const baseUrl = (process.env.APRINCAR_GAMES_BASE_URL ?? '').replace(/\/$/, '');
const approval = readReleaseApproval();
const expected = expectedOfficialGames(approval);
if (approval) verifyApprovedArtifacts(gamesDirectory, approval);
const bySlug = new Map(expected.map(game => [game.slug, game]));

// Own only the canonical registry and extension output, not draft artifacts.
fs.rmSync(path.join(outputDirectory, 'extensions'), { recursive: true, force: true });
fs.rmSync(path.join(outputDirectory, 'registry.json'), { force: true });
fs.mkdirSync(outputDirectory, { recursive: true });

const registry = [];

for (const slug of fs.readdirSync(gamesDirectory)) {
  const directory = path.join(gamesDirectory, slug);
  if (!fs.statSync(directory).isDirectory()) continue;

  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
  const html = fs.readFileSync(path.join(directory, 'game.html'), 'utf8');
  const integrity = crypto.createHash('sha256').update(html).digest('hex');
  const manifestIntegrity = crypto.createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
  const target = path.join(outputDirectory, 'extensions', slug);
  const gameConfig = bySlug.get(slug);
  if (!gameConfig || gameConfig.id !== manifest.id) throw new Error('Unapproved official directory: ' + slug);

  fs.mkdirSync(target, { recursive: true });
  fs.copyFileSync(path.join(directory, 'manifest.json'), path.join(target, 'manifest.json'));
  fs.writeFileSync(path.join(target, 'game.html'), html);
  fs.writeFileSync(
    path.join(target, 'integrity.json'),
    JSON.stringify({ algorithm: 'sha256', entry: 'game.html', sha256: integrity, manifestSha256: manifestIntegrity }, null, 2),
  );

  registry.push({
    id: manifest.id,
    version: manifest.version,
    trust: 'official',
    publisher: manifest.publisher,
    name: manifest.name,
    description: manifest.description,
    objective: gameConfig?.objective ? { 'pt-BR': gameConfig.objective } : undefined,
    skills: manifest.contributes.skills,
    secondarySkills: manifest.contributes.secondarySkills ?? [],
    ageGuidance: manifest.contributes.ageGuidance,
    manifestUrl: `${baseUrl}/extensions/${slug}/manifest.json`,
    entryUrl: `${baseUrl}/extensions/${slug}/game.html`,
    integrity,
    manifestIntegrity,
    tags: manifest.contributes.interests ?? [],
    experience: manifest.experience,
  });
}

assertOfficialCatalog(registry, expected);
fs.writeFileSync(path.join(outputDirectory, 'registry.json'), JSON.stringify(registry, null, 2));
console.log(`Registry generated with ${registry.length} games`);
