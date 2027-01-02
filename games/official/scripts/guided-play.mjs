import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isReviewDate } from './literacy-recordings.mjs';

// Cards that an adult opens and leads away from the screen. They follow the
// same rule as the games: nothing reaches the app without a signed sheet that
// names the exact bytes that were reviewed.
const root = fileURLToPath(new URL('..', import.meta.url));
const drafts = path.join(root, '..', '..', 'docs', 'product', 'drafts');
const read = file => JSON.parse(fs.readFileSync(path.join(drafts, file), 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
export const guidedApprovalDirectory = path.join(root, 'content', 'guided-releases');

const care = 'Escolha materiais grandes e seguros e fique por perto. A criança pode parar quando quiser.';

function toddlerCards() {
  return read('brincar-juntos/cartoes.json').map(card => ({
    id: card.id, title: card.title, ideas: [{ text: card.steps, observe: card.observation }], help: [],
  }));
}

function earlyCards(band) {
  const source = read('jornadas-iniciais/jornadas.json');
  return source.tracks.filter(track => track.ageBand === band).map(track => {
    const mission = source.physicalMissions.find(item => item.id === track.transferMissionId);
    return {
      id: 'J' + band.replace('-', '') + '-' + track.id,
      title: track.title,
      ideas: track.contexts.map(context => ({
        text: context.invitation,
        observe: context.observableAction,
        ...(context.support?.modelar ? { help: context.support.modelar } : {}),
      })),
      help: [track.support.modelar, track.support.experimentar, track.support.transferir],
      access: track.participation,
      mission: { title: mission.title, text: mission.steps },
    };
  });
}

export const guidedCollections = [
  { slug: 'brincar-juntos', title: 'Brincar juntos', ages: [2, 3],
    care: care + ' Evite peças pequenas ou quebráveis, sacos plásticos, cordões e comida como brinquedo.',
    cards: toddlerCards },
  { slug: 'descobertas-4-5', title: 'Descobertas em família', ages: [4, 5], care, cards: () => earlyCards('4-5') },
  { slug: 'descobertas-6-7', title: 'Descobertas em família', ages: [6, 7], care, cards: () => earlyCards('6-7') },
];

/** The exact text a reviewer signs and the app receives. */
export function renderCollection({ slug, title, ages, care: notice, cards }) {
  return JSON.stringify({ id: slug, title, ages, care: notice, activities: cards() }, null, 2);
}

export function validateGuidedApproval(sheet, collection) {
  if (sheet?.version !== 1 || sheet.status !== 'approved' ||
      !nonempty(sheet.reviewedBy) || !nonempty(sheet.technicalReviewer) ||
      sheet.reviewedBy.trim().toLowerCase() === sheet.technicalReviewer.trim().toLowerCase() ||
      !isReviewDate(sheet.reviewedAt)) {
    throw new Error('Guided play requires separate pedagogical and technical approval: ' + collection.slug);
  }
  if (sheet.artifact?.id !== collection.slug || sheet.artifact.sha256 !== sha(renderCollection(collection))) {
    throw new Error('Approved guided play changed: ' + collection.slug);
  }
}

export function approvedGuidedPlay(directory = guidedApprovalDirectory) {
  const files = fs.existsSync(directory) ? fs.readdirSync(directory).filter(name => name.endsWith('.json')) : [];
  for (const name of files) {
    const collection = guidedCollections.find(item => item.slug + '.json' === name);
    if (!collection) throw new Error('Approval for an unknown guided play: ' + name);
    validateGuidedApproval(JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8')), collection);
  }
  const approved = guidedCollections.filter(item => files.includes(item.slug + '.json'));
  return JSON.stringify({ version: 1, collections: approved.map(item => JSON.parse(renderCollection(item))) }, null, 2);
}

export function verifyGuidedPlay(file) {
  if (fs.readFileSync(file, 'utf8') !== approvedGuidedPlay()) throw new Error('Guided play differs from its approvals: ' + file);
}

export const pendingGuidedSheet = collection => ({
  version: 1, status: 'pending', reviewedBy: null, technicalReviewer: null, reviewedAt: null,
  artifact: { id: collection.slug, sha256: sha(renderCollection(collection)) },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', 'guided.json'), approvedGuidedPlay());
}
