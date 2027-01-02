import type { RegistryEntry } from '@aprincar/extension-contracts';

export interface GameFamily {
  id: string;
  title: string;
  icon: string;
  color: string;
  summary: string;
  gameIds: string[];
}

export const GAME_FAMILIES: GameFamily[] = [
  {
    id: 'quantities',
    title: 'Números e Quantidades',
    icon: '123',
    color: '#F59E0B',
    summary: 'Conte, compare e use quantidades em brincadeiras diferentes.',
    gameIds: [
      'aprincar.counting-animals',
      'aprincar.fruit-basket',
      'aprincar.block-tower',
      'aprincar.math-workshop',
      'aprincar.math-lab',
    ],
  },
  {
    id: 'literacy',
    title: 'Letras e Escrita',
    icon: 'Aa',
    color: '#4F6EF7',
    summary: 'Reconheça letras e avance de caminhos de pré-escrita até letras de forma e cursiva.',
    gameIds: [
      'aprincar.letter-hunt',
      'aprincar.prewriting-trails',
      'aprincar.print-letters',
      'aprincar.write-a',
      'aprincar.cursive-letters',
      'aprincar.letter-sound-explorer',
      'aprincar.syllable-listening',
      'aprincar.word-builder',
      'aprincar.reading-workshop',
      'aprincar.reading-lab',
    ],
  },
  {
    id: 'logic',
    title: 'Lógica e Memória',
    icon: '●○',
    color: '#8B6FF7',
    summary: 'Observe sequências, lembre posições e descubra o que vem depois.',
    gameIds: ['aprincar.pattern-play', 'aprincar.memory-animals'],
  },
  {
    id: 'creative',
    title: 'Cores e Criação',
    icon: '✦',
    color: '#2FC98F',
    summary: 'Combine cores e use o desenho para criar livremente.',
    gameIds: ['aprincar.color-match', 'aprincar.guided-painting', 'aprincar.paint-free'],
  },
  {
    id: 'spatial',
    title: 'Formas e Espaço',
    icon: '◇',
    color: '#FF6B6B',
    summary: 'Gire, observe e reconheça formas em três dimensões.',
    gameIds: ['aprincar.space-shapes-3d'],
  },
];

export function familyById(id: string) {
  return GAME_FAMILIES.find((family) => family.id === id);
}

export function familyForGame(gameId: string) {
  return GAME_FAMILIES.find((family) => family.gameIds.includes(gameId));
}

/** The games of a family, in its own order. Pass only the games this child can open. */
export function gamesInFamily(id: string, games: readonly RegistryEntry[]) {
  return (familyById(id)?.gameIds ?? []).flatMap((gameId) => games.find((game) => game.id === gameId) ?? []);
}
