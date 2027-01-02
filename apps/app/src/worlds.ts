export interface WorldInfo {
  id: string;
  title: string;
  icon: string;
  color: string;
  accentBg: string;
  description: string;
  childSummary: string;
  trail: string[];
}

export const WORLDS: WorldInfo[] = [
  {
    id: 'quantities',
    title: 'Números e Quantidades',
    icon: '123',
    color: '#F59E0B',
    accentBg: '#FFF7E2',
    description: 'Contagem, quantidade e ações concretas com objetos, frutas e blocos.',
    childSummary: 'Conte, escolha quantidades e use os números para resolver pequenas missões!',
    trail: ['Perceber quantidades', 'Contar', 'Levar a quantidade certa', 'Construir contando'],
  },
  {
    id: 'literacy',
    title: 'Letras e Escrita',
    icon: 'Aa',
    color: '#4F6EF7',
    accentBg: '#EEF1FF',
    description: 'Reconhecimento de letras, pré-escrita, letras de forma e cursiva em progressão motora.',
    childSummary: 'Encontre letras, siga caminhos e avance até letras de forma e cursiva!',
    trail: ['Reconhecer', 'Pré-escrita', 'Letras de forma', 'Cursiva'],
  },
  {
    id: 'logic',
    title: 'Lógica e Memória',
    icon: '●○',
    color: '#8B6FF7',
    accentBg: '#F2EFFF',
    description: 'Padrões, previsão e memória visual em desafios curtos e progressivos.',
    childSummary: 'Descubra o que vem depois e encontre pares que estavam escondidos!',
    trail: ['Observar', 'Lembrar', 'Prever', 'Resolver'],
  },
  {
    id: 'creative',
    title: 'Cores e Criação',
    icon: '✦',
    color: '#2FC98F',
    accentBg: '#EAFBF4',
    description: 'Classificação por cores e expressão visual sem resposta única.',
    childSummary: 'Combine cores, pinte por pistas e depois crie livremente do seu jeito!',
    trail: ['Perceber cores', 'Combinar', 'Pintar com pistas', 'Criar livremente'],
  },
  {
    id: 'spatial',
    title: 'Formas e Espaço',
    icon: '◇',
    color: '#FF6B6B',
    accentBg: '#FFF0F0',
    description: 'Reconhecimento de sólidos e exploração espacial por rotação e observação.',
    childSummary: 'Gire formas no espaço e descubra cubos, esferas, cones e cilindros!',
    trail: ['Observar', 'Girar', 'Comparar', 'Reconhecer'],
  },
];

export interface MissionItem {
  id: string;
  title: string;
  prompt: string;
  category: string;
  worldId: string;
  icon: string;
  /** Youngest age it suits. The others also work for 2 and 3, led by an adult. */
  minAge?: number;
}

export const MISSIONS: MissionItem[] = [
  {
    id: 'mission-quantities-1',
    minAge: 4,
    title: 'Contador da Casa',
    prompt: 'Escolha um tipo de objeto perto de você e conte quantos consegue encontrar.',
    category: 'Números e Quantidades',
    worldId: 'quantities',
    icon: '123',
  },
  {
    id: 'mission-literacy-1',
    minAge: 4,
    title: 'Caça à Primeira Letra',
    prompt: 'Procure um objeto que comece com a mesma letra do seu nome.',
    category: 'Letras e Escrita',
    worldId: 'literacy',
    icon: 'Aa',
  },
  {
    id: 'mission-logic-1',
    minAge: 4,
    title: 'Sequência da Casa',
    prompt: 'Escolha três objetos e invente uma sequência que outra pessoa consiga continuar.',
    category: 'Lógica e Memória',
    worldId: 'logic',
    icon: '●○',
  },
  {
    id: 'mission-creative-1',
    minAge: 4,
    title: 'Caça às Cores',
    prompt: 'Encontre três objetos de cores diferentes e organize do jeito que achar mais bonito.',
    category: 'Cores e Criação',
    worldId: 'creative',
    icon: '✦',
  },
  {
    id: 'mission-spatial-1',
    minAge: 4,
    title: 'Formas ao Redor',
    prompt: 'Encontre um objeto que pareça um cubo, uma esfera ou um cilindro.',
    category: 'Formas e Espaço',
    worldId: 'spatial',
    icon: '◇',
  },
  {
    id: 'mission-quantities-2',
    minAge: 4,
    title: 'Mais ou menos?',
    prompt:
      'Com um adulto, coloque três brinquedos grandes de um lado e cinco do outro. Compare os grupos e descubra qual tem mais.',
    category: 'Números e Quantidades',
    worldId: 'quantities',
    icon: '123',
  },
  {
    id: 'mission-quantities-3',
    title: 'Junte e conte',
    prompt:
      'Separe dois livros e depois junte mais um. Conte todos juntos. Experimente com outras quantidades.',
    category: 'Números e Quantidades',
    worldId: 'quantities',
    icon: '123',
  },
  {
    id: 'mission-logic-2',
    title: 'Palma, pausa, palma',
    prompt: 'Façam uma sequência de duas palmas e uma pausa. Repitam e inventem juntos uma nova sequência.',
    category: 'Lógica e Memória',
    worldId: 'logic',
    icon: '●○',
  },
  {
    id: 'mission-logic-3',
    minAge: 4,
    title: 'O que mudou?',
    prompt:
      'Observe três brinquedos grandes sobre a mesa. Feche os olhos enquanto um adulto muda a posição de um deles. Descubra o que mudou.',
    category: 'Lógica e Memória',
    worldId: 'logic',
    icon: '●○',
  },
  {
    id: 'mission-literacy-2',
    minAge: 4,
    title: 'Sílabas com palmas',
    prompt:
      'Diga o nome de um brinquedo conhecido com um adulto. Batam palmas para cada sílaba e experimentem outras palavras.',
    category: 'Letras e Escrita',
    worldId: 'literacy',
    icon: 'Aa',
  },
  {
    id: 'mission-spatial-2',
    title: 'Caminhos e posições',
    prompt:
      'Com um adulto, escolha um brinquedo grande e coloque-o ao lado, em frente e atrás de uma caixa apoiada no chão.',
    category: 'Formas e Espaço',
    worldId: 'spatial',
    icon: '◇',
  },
];

export const missionsForAge = (age?: number) =>
  // Without a valid age, offer only what suits the youngest children.
  MISSIONS.filter((mission) => Math.max(2, age || 0) >= (mission.minAge ?? 2));

// Every mission was written for children up to 10. Older ones are told so,
// instead of receiving a small child's task as if it were theirs.
export const madeForYounger = (age?: number) => (age ?? 0) > 10;
export const FOR_YOUNGER =
  'Estas missões foram feitas para crianças menores. Você pode conduzir uma delas com alguém da família.';
