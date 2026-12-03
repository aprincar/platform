import { literacySkills } from '../challenges/literacy-evidence.mjs';

export const literacyGames = [
  {
    slug: 'letter-sound-explorer', mode: 'explore', name: 'Explorador de Sons',
    description: 'Explore letras, fonemas em contexto e sílabas.',
    objective: 'Familiarizar-se com relações entre letras e sons.',
    mechanic: 'sound-exploration', signals: ['observedPlayback'],
  },
  {
    slug: 'syllable-listening', mode: 'listen', name: 'Ouça e Encontre',
    description: 'Escute uma sílaba e encontre sua representação escrita.',
    objective: 'Relacionar a sílaba ouvida à sílaba escrita.',
    mechanic: 'auditory-match', signals: ['firstAttemptAccuracy'],
  },
  {
    slug: 'word-builder', mode: 'word', name: 'Monte Palavras',
    description: 'Organize as sílabas usando uma figura e uma palavra como modelo.',
    objective: 'Montar palavras com apoio visual.',
    mechanic: 'ordered-pieces', signals: ['guidedAccuracy'],
  },
].map(item => ({
  ...item,
  id: 'aprincar.' + item.slug,
  skillId: literacySkills[item.mode],
  experience: {
    fantasy: 'Descobrindo as palavras',
    mechanic: item.mechanic,
    interaction: 'tap',
    progression: { maxLevel: 1, adaptive: false },
    learningSignals: item.signals,
  },
}));
