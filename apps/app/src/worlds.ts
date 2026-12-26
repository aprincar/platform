export interface WorldInfo {
  id: string;
  title: string;
  icon: string;
  color: string;
  accentBg: string;
  description: string;
  childSummary: string;
  skillIds: string[];
  gameIds: string[];
  suggestedAges: string;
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
    skillIds: ['math.counting.1-10'],
    gameIds: ['aprincar.counting-animals', 'aprincar.fruit-basket', 'aprincar.block-tower'],
    suggestedAges: '3 a 8 anos',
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
    skillIds: [
      'literacy.letter.recognition',
      'motor.prewriting.lines',
      'motor.prewriting.curves',
      'writing.trace-letter',
      'writing.cursive.trace',
      'writing.cursive.join',
    ],
    gameIds: [
      'aprincar.letter-hunt',
      'aprincar.prewriting-trails',
      'aprincar.print-letters',
      'aprincar.write-a',
      'aprincar.cursive-letters',
    ],
    suggestedAges: '3 a 9 anos',
    trail: ['Reconhecer', 'Pré-escrita', 'Letras de forma', 'Cursiva'],
  },
  {
    id: 'logic',
    title: 'Lógica e Memória',
    icon: '◌',
    color: '#8B6FF7',
    accentBg: '#F2EFFF',
    description: 'Padrões, previsão e memória visual em desafios curtos e progressivos.',
    childSummary: 'Descubra o que vem depois e encontre pares que estavam escondidos!',
    skillIds: ['logic.patterns.ab', 'logic.patterns.abc', 'perception.visual.discrimination'],
    gameIds: ['aprincar.pattern-play', 'aprincar.memory-animals'],
    suggestedAges: '3 a 9 anos',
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
    skillIds: ['perception.colors.match', 'creativity.visual-expression'],
    gameIds: ['aprincar.color-match', 'aprincar.guided-painting', 'aprincar.paint-free'],
    suggestedAges: '2 a 10 anos',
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
    skillIds: ['math.geometry.solids'],
    gameIds: ['aprincar.space-shapes-3d'],
    suggestedAges: '5 a 10 anos',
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
}

export const MISSIONS: MissionItem[] = [
  {
    id: 'mission-quantities-1',
    title: 'Contador da Casa',
    prompt: 'Escolha um tipo de objeto perto de você e conte quantos consegue encontrar.',
    category: 'Números e Quantidades',
    worldId: 'quantities',
    icon: '123',
  },
  {
    id: 'mission-literacy-1',
    title: 'Caça à Primeira Letra',
    prompt: 'Procure um objeto que comece com a mesma letra do seu nome.',
    category: 'Letras e Escrita',
    worldId: 'literacy',
    icon: 'Aa',
  },
  {
    id: 'mission-logic-1',
    title: 'Sequência da Casa',
    prompt: 'Escolha três objetos e invente uma sequência que outra pessoa consiga continuar.',
    category: 'Lógica e Memória',
    worldId: 'logic',
    icon: '◌',
  },
  {
    id: 'mission-creative-1',
    title: 'Caça às Cores',
    prompt: 'Encontre três objetos de cores diferentes e organize do jeito que achar mais bonito.',
    category: 'Cores e Criação',
    worldId: 'creative',
    icon: '✦',
  },
  {
    id: 'mission-spatial-1',
    title: 'Formas ao Redor',
    prompt: 'Encontre um objeto que pareça um cubo, uma esfera ou um cilindro.',
    category: 'Formas e Espaço',
    worldId: 'spatial',
    icon: '◇',
  },
  {
    id: 'mission-quantities-2',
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
    icon: '◌',
  },
  {
    id: 'mission-logic-3',
    title: 'O que mudou?',
    prompt:
      'Observe três brinquedos grandes sobre a mesa. Feche os olhos enquanto um adulto muda a posição de um deles. Descubra o que mudou.',
    category: 'Lógica e Memória',
    worldId: 'logic',
    icon: '◌',
  },
  {
    id: 'mission-literacy-2',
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
