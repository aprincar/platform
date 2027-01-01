import {
  facesOpostas,
  instrucoes,
  ladoDaMalha,
  percorrer,
  verificarPlanificacao,
} from '../../../../docs/product/drafts/oficina-leitura-espaco/atividades.mjs';
import {
  bilhetes,
  inicioDeHistoria,
  malhas,
  plantas,
  revisoes,
  seguirBilhete,
  temQuatroEmFila,
  textos,
} from '../../../../docs/product/drafts/oficina-leitura-espaco/situacoes.mjs';

export const themes = [
  { id: 'texto', title: 'Ler e mostrar onde está' },
  { id: 'bilhete', title: 'Seguir um bilhete' },
  { id: 'trajeto', title: 'Criar um caminho' },
  { id: 'malha', title: 'Montar um cubo' },
  { id: 'criar', title: 'Criar e revisar' },
];

const textSkill = { localizar: 'language.text.locate', concluir: 'language.text.infer' };
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

// Only a finished path is an attempt. Checking halfway gives a hint, not a record.
function checkRoute(planta, steps) {
  if (!steps.length) return { outcome: null, message: 'Use as setas para andar pelo mapa.' };
  const { estado, mensagem, caminho } = percorrer(steps, planta);
  const arrived = same(caminho.at(-1), planta.destino);
  return { outcome: estado === 'correto' ? true : arrived ? false : null, message: mensagem };
}

function checkNet({ semFila }, cells) {
  if (cells.length < 6)
    return { outcome: null, message: `Escolha seis quadrados. Você tem ${cells.length}.` };
  const { estado, mensagem } = verificarPlanificacao(cells);
  if (estado === 'correto' && semFila && temQuatroEmFila(cells))
    return { outcome: null, message: 'Fecha um cubo, mas há quatro quadrados seguidos. Procure outra malha.' };
  return { outcome: estado === 'correto', message: mensagem };
}

export const activities = [
  ...textos.map((texto) => ({
    id: texto.id,
    theme: 'texto',
    title: texto.titulo,
    parts: texto.perguntas.map((item) => ({
      kind: 'choice',
      id: item.id,
      skillId: textSkill[item.tipo],
      sentences: texto.frases,
      question: item.pergunta,
      options: item.opcoes.map((text) => ({ text, correct: text === item.certa })),
      hint: item.pista,
      success: 'Essa resposta combina com o texto.',
      support: item.apoio,
      talk: { prompts: [texto.conversa] },
    })),
  })),
  ...bilhetes.map((bilhete) => ({
    id: bilhete.id,
    theme: 'bilhete',
    title: bilhete.titulo,
    parts: [
      {
        kind: 'route',
        id: bilhete.id,
        skillId: 'language.text.follow-instructions',
        statement: bilhete.texto,
        map: {
          width: bilhete.largura,
          height: bilhete.altura,
          start: bilhete.inicio,
          places: bilhete.lugares.map(({ nome, casa }) => ({ name: nome, cell: casa })),
          walls: [],
        },
        check: (steps) => {
          const { certo, mensagem } = seguirBilhete(bilhete, steps);
          return { outcome: certo, message: mensagem };
        },
        talk: {
          prompts: [
            'Que palavra do bilhete mais ajudou a acertar a ordem?',
            'Mude um passo no papel e peça a alguém que siga o novo bilhete.',
          ],
        },
      },
    ],
  })),
  ...plantas.map((planta) => ({
    id: planta.id,
    theme: 'trajeto',
    title: planta.titulo,
    parts: [
      {
        kind: 'route',
        id: planta.id,
        skillId: 'math.geometry.route-map',
        statement: `Saia do ponto de partida (${planta.nomes.inicio}), passe ${planta.frases.pela} e termine ${planta.frases.no}.`,
        map: {
          width: planta.largura,
          height: planta.altura,
          start: planta.inicio,
          places: ['inicio', 'parada', 'destino'].map((key) => ({
            name: planta.nomes[key],
            cell: planta[key],
          })),
          walls: planta.bloqueios,
        },
        check: (steps) => checkRoute(planta, steps),
        talk: {
          list: (steps) => ({ title: 'Seu caminho em passos', items: instrucoes(steps, planta) ?? [] }),
          prompts: [
            `No papel, escreva com suas palavras um bilhete que leve alguém pelo mesmo caminho. Avise quando passar ${planta.frases.pela}.`,
          ],
          review: revisoes.bilhete,
        },
      },
    ],
  })),
  ...malhas.map((malha) => ({
    id: malha.id,
    theme: 'malha',
    title: malha.titulo,
    parts: [
      {
        kind: 'net',
        id: malha.id,
        skillId: 'math.geometry.cube-net',
        statement: malha.pedido,
        size: ladoDaMalha,
        fixed: malha.fixas,
        check: (cells) => checkNet(malha, cells),
        opposites: facesOpostas,
        talk: {
          prompts: [
            'Copie a malha no papel, marque as letras e, com ajuda de um adulto, recorte e dobre. A previsão se confirmou?',
          ],
        },
      },
    ],
  })),
  {
    id: 'historia',
    theme: 'criar',
    title: 'Uma história com um achado',
    parts: [
      {
        kind: 'story',
        id: 'historia',
        pickers: [
          { label: 'Quem encontrou?', options: inicioDeHistoria.personagens },
          { label: 'O que encontrou?', options: inicioDeHistoria.achados },
        ],
        opening: inicioDeHistoria.montar,
        talk: { prompts: [inicioDeHistoria.pedido], review: revisoes.conto },
      },
    ],
  },
];
