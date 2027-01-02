// Conteúdo original e fictício da oficina 8–10, sem revisão pedagógica.
// Cada texto guarda as frases separadas para que a criança aponte a que sustenta a resposta.
import { leituras, mapa } from './atividades.mjs';

const pergunta = (id, tipo, enunciado, certa, outras, apoio, pista) => ({
  id,
  tipo,
  pergunta: enunciado,
  certa,
  opcoes: [certa, ...outras],
  apoio,
  pista,
});
const [feira, ponte] = leituras;
const resposta = (leitura, indice, opcao) => {
  const { id, pergunta: enunciado, opcoes } = leitura.perguntas[indice];
  const certa = opcoes[opcao];
  return [id, enunciado, certa, opcoes.filter((item) => item !== certa)];
};
const localizar = ([id, enunciado, certa, outras], apoio, pista) =>
  pergunta(id, 'localizar', enunciado, certa, outras, apoio, pista);

export const textos = Object.freeze([
  {
    id: 'feira',
    titulo: feira.titulo,
    frases: [
      'Na escola imaginária Vila do Vento, Lia deixou um bilhete: “O caderno azul está na biblioteca. Para chegar lá, passe pelo jardim.”',
      'No pátio, Ravi encontrou uma caixa vazia e decidiu usá-la como maquete.',
      'A feira acontecerá na sexta-feira.',
    ],
    perguntas: [
      localizar(resposta(feira, 0, 0), [0], 'Procure o bilhete de Lia. O que ela diz sobre o caderno?'),
      localizar(resposta(feira, 1, 1), [2], 'Procure a frase que fala da feira.'),
      pergunta(
        'feira-tempo',
        'concluir',
        'Quando alguém contou esta história, a feira…',
        'ainda ia acontecer',
        ['já tinha acabado', 'estava acontecendo'],
        [2],
        'Observe a palavra “acontecerá”. Ela fala de antes, de agora ou de depois?',
      ),
    ],
    conversa: feira.justificativa,
  },
  {
    id: 'ponte',
    titulo: ponte.titulo,
    frases: [
      'Na quinta-feira, Ravi levou uma maquete da escola ao pátio.',
      'Uma rajada derrubou a ponte de papel.',
      'Lia dobrou a folha como uma sanfona e apoiou as pontas em duas caixas.',
      'A nova ponte segurou até o caderno azul.',
    ],
    perguntas: [
      localizar(resposta(ponte, 0, 1), [1], 'Procure a frase em que o vento derruba a ponte.'),
      localizar(resposta(ponte, 1, 0), [2], 'Procure o que Lia fez com as pontas da folha.'),
      pergunta(
        'ponte-dobra',
        'concluir',
        'Para que serviu dobrar a folha?',
        'Para a ponte ficar mais firme',
        ['Para a folha caber na mochila', 'Para desenhar dos dois lados'],
        [2, 3],
        'Compare a ponte que caiu com a que Lia montou. O que a segunda conseguiu fazer?',
      ),
    ],
    conversa: ponte.justificativa,
  },
  {
    id: 'marcador',
    titulo: 'Como fazer um marcador de página',
    frases: [
      'Separe uma tira de papel grosso, lápis de cor, um furador e um pedaço de fita.',
      'Primeiro, desenhe na tira algo que apareça no livro que você está lendo.',
      'Depois, peça a um adulto que faça um furo perto da ponta de cima.',
      'Passe a fita pelo furo e dê um nó.',
      'Deixe a fita para fora do livro. Assim, você encontra a página sem abrir em vários lugares.',
    ],
    perguntas: [
      pergunta(
        'marcador-material',
        'localizar',
        'Qual destes materiais é usado?',
        'furador',
        ['tesoura', 'cola'],
        [0],
        'As instruções começam pela lista do que é preciso separar.',
      ),
      pergunta(
        'marcador-ordem',
        'localizar',
        'O que vem logo depois do desenho?',
        'Pedir a um adulto que faça o furo',
        ['Passar a fita e dar um nó', 'Separar o papel e os lápis'],
        [2],
        'Procure as palavras “primeiro” e “depois”.',
      ),
      pergunta(
        'marcador-fita',
        'concluir',
        'Para que serve a fita quando o marcador está pronto?',
        'Para achar a página depressa',
        ['Para prender a capa do livro', 'Para medir o tamanho da página'],
        [4],
        'Imagine o livro fechado com a fita para fora. O que você faria com ela?',
      ),
    ],
    conversa: 'Qual passo não pode trocar de lugar com outro? Explique o que aconteceria se trocasse.',
  },
  {
    id: 'orvalho',
    titulo: 'As gotas da manhã',
    frases: [
      'Em noites sem nuvens e com pouco vento, as folhas costumam ficar mais frias que o ar.',
      'O ar tem vapor de água, que não conseguimos ver.',
      'Quando esse vapor encosta em uma folha fria, parte dele vira gotinhas chamadas de orvalho.',
      'De manhã, o sol aquece as folhas, e as gotinhas voltam para o ar como vapor.',
    ],
    perguntas: [
      pergunta(
        'orvalho-noite',
        'localizar',
        'Em que noites as folhas costumam ficar mais frias que o ar?',
        'Sem nuvens e com pouco vento',
        ['Com chuva forte', 'Com muitas nuvens'],
        [0],
        'Procure a frase que fala de como é a noite.',
      ),
      pergunta(
        'orvalho-origem',
        'localizar',
        'De onde vem a água do orvalho?',
        'Do vapor que está no ar',
        ['De uma chuva fraca', 'De dentro das folhas'],
        [1, 2],
        'Procure o que vira gotinhas ao encostar na folha.',
      ),
      pergunta(
        'orvalho-sumico',
        'concluir',
        'Por que é difícil achar orvalho depois de uma manhã de sol?',
        'Porque a água já voltou para o ar',
        ['Porque as folhas caíram', 'Porque o ar ficou sem água'],
        [3],
        'Releia o que o sol faz com as folhas e com as gotinhas.',
      ),
    ],
    conversa: 'Um copo gelado também fica molhado por fora. Que frase do texto ajuda a explicar isso?',
  },
  {
    id: 'horta',
    titulo: 'Diário de uma horta na janela',
    frases: [
      'Segunda-feira: plantei três sementes de feijão em um copo com terra.',
      'Quinta-feira: nada ainda, e Bento disse que a terra estava seca como biscoito.',
      'Reguei um pouquinho e levei o copo para perto da janela.',
      'Domingo: duas folhinhas apareceram!',
      'Bento escreveu “Dupla” em uma plaquinha e colou no copo.',
    ],
    perguntas: [
      pergunta(
        'horta-dia',
        'localizar',
        'Em que dia as folhinhas apareceram?',
        'domingo',
        ['segunda-feira', 'quinta-feira'],
        [3],
        'Cada parte do diário começa com um dia. Procure as folhinhas.',
      ),
      pergunta(
        'horta-biscoito',
        'concluir',
        '“Seca como biscoito” quer dizer que a terra…',
        'precisava de água',
        ['tinha cheiro doce', 'estava em pedaços iguais'],
        [1, 2],
        'O que quem escreveu fez logo depois de ouvir isso?',
      ),
      pergunta(
        'horta-nome',
        'concluir',
        'Por que “Dupla” combina com a planta?',
        'Porque apareceram duas folhinhas',
        ['Porque havia dois copos', 'Porque foram plantadas duas sementes'],
        [3],
        'Dupla é um conjunto de dois. O que havia em quantidade dois?',
      ),
    ],
    conversa: 'O que pode ter ajudado as folhinhas a aparecer? O diário prova ou só dá uma pista?',
  },
  {
    id: 'sala',
    titulo: 'Biblioteca abre sala para ler em voz alta',
    frases: [
      'A Biblioteca do Porto, na cidade inventada de Marazul, abriu no sábado uma sala para ler em voz alta.',
      'A sala tem dez almofadas e uma porta que segura o som.',
      'No primeiro dia, 24 pessoas participaram.',
      '“É o lugar mais gostoso da cidade”, disse Nara, que leu um conto para o avô.',
      'A sala funciona aos sábados, das 9h às 12h.',
    ],
    perguntas: [
      pergunta(
        'sala-horario',
        'localizar',
        'Até que horas a sala funciona?',
        'Até as 12h',
        ['Até as 9h', 'Até as 24h'],
        [4],
        'Há dois horários na mesma frase. Um é o começo, o outro é o fim.',
      ),
      pergunta(
        'sala-opiniao',
        'concluir',
        'O que é opinião de alguém?',
        'A sala é o lugar mais gostoso da cidade',
        ['A sala tem dez almofadas', 'No primeiro dia foram 24 pessoas'],
        [3],
        'Duas informações podem ser contadas. Qual depende do gosto de cada pessoa?',
      ),
      pergunta(
        'sala-porta',
        'concluir',
        'Por que uma porta que segura o som ajuda?',
        'Porque a leitura em voz alta não atrapalha quem está fora',
        ['Porque as almofadas ficam no lugar', 'Porque ninguém descobre a sala'],
        [0, 1],
        'Pense no que as pessoas fazem nessa sala e em quem está no resto da biblioteca.',
      ),
    ],
    conversa: 'Se você escrevesse esta notícia, a quem mais faria uma pergunta? O que perguntaria?',
  },
]);

const planta = (id, titulo, largura, altura, pontos, bloqueios, nomes, frases) => ({
  id,
  titulo,
  largura,
  altura,
  ...pontos,
  bloqueios,
  nomes,
  frases,
});
export const plantas = Object.freeze([
  {
    ...mapa,
    id: 'trajeto-jardim',
    titulo: 'Até a biblioteca',
    nomes: { ...mapa.nomes, inicio: 'pátio' },
  },
  planta(
    'trajeto-quadra',
    'Até a quadra',
    5,
    4,
    { inicio: [0, 0], parada: [2, 2], destino: [4, 1] },
    [
      [1, 0],
      [1, 2],
      [3, 1],
      [3, 2],
    ],
    { inicio: 'portão', parada: 'bebedouro', destino: 'quadra' },
    { pela: 'pelo bebedouro', no: 'na quadra', ao: 'à quadra' },
  ),
  planta(
    'trajeto-farol',
    'Até o farol',
    5,
    5,
    { inicio: [2, 4], parada: [0, 2], destino: [4, 0] },
    [
      [1, 3],
      [1, 1],
      [2, 2],
      [3, 1],
    ],
    { inicio: 'tenda', parada: 'ponte', destino: 'farol' },
    { pela: 'pela ponte', no: 'no farol', ao: 'ao farol' },
  ),
  planta(
    'trajeto-palco',
    'Até o palco',
    5,
    5,
    { inicio: [4, 4], parada: [3, 1], destino: [0, 3] },
    [
      [4, 2],
      [2, 2],
      [1, 3],
      [1, 1],
    ],
    { inicio: 'ateliê', parada: 'depósito', destino: 'palco' },
    { pela: 'pelo depósito', no: 'no palco', ao: 'ao palco' },
  ),
]);

const repetir = (direcao, vezes) => Array(vezes).fill(direcao);
// Bilhetes para seguir. Os lugares marcados incluem outros pontos, para o destino não ficar evidente.
export const bilhetes = Object.freeze([
  {
    id: 'bilhete-patio',
    titulo: 'O recado do pátio',
    texto: 'Saia da porta. Ande duas casas para o norte. Depois, ande três casas para o leste e pare.',
    largura: 4,
    altura: 4,
    inicio: [0, 3],
    lugares: [
      { nome: 'porta', casa: [0, 3] },
      { nome: 'árvore', casa: [3, 1] },
      { nome: 'banco', casa: [2, 2] },
      { nome: 'fonte', casa: [3, 3] },
    ],
    passos: [...repetir('norte', 2), ...repetir('leste', 3)],
  },
  {
    id: 'bilhete-feira',
    titulo: 'A barraca certa',
    texto:
      'Comece na entrada. Ande duas casas para o leste. Siga uma casa para o sul, até o banco. Do banco, ande mais duas casas para o leste.',
    largura: 5,
    altura: 4,
    inicio: [0, 1],
    lugares: [
      { nome: 'entrada', casa: [0, 1] },
      { nome: 'banco', casa: [2, 2] },
      { nome: 'livros', casa: [4, 2] },
      { nome: 'mapas', casa: [4, 1] },
      { nome: 'plantas', casa: [2, 0] },
    ],
    passos: [...repetir('leste', 2), 'sul', ...repetir('leste', 2)],
  },
  {
    id: 'bilhete-ordem',
    titulo: 'Atenção à ordem',
    texto:
      'Comece na escada. Antes de ir para o leste, ande duas casas para o sul. Depois, ande três casas para o leste. Termine com uma casa para o norte.',
    largura: 5,
    altura: 4,
    inicio: [0, 0],
    lugares: [
      { nome: 'escada', casa: [0, 0] },
      { nome: 'sino', casa: [3, 1] },
      { nome: 'relógio', casa: [3, 2] },
      { nome: 'vaso', casa: [1, 3] },
    ],
    passos: [...repetir('sul', 2), ...repetir('leste', 3), 'norte'],
  },
  {
    id: 'bilhete-volta',
    titulo: 'Ida e volta',
    texto:
      'Comece na fonte. Ande três casas para o norte. Volte uma casa para o sul. Agora, ande duas casas para o oeste e uma para o norte.',
    largura: 5,
    altura: 5,
    inicio: [4, 4],
    lugares: [
      { nome: 'fonte', casa: [4, 4] },
      { nome: 'mirante', casa: [2, 1] },
      { nome: 'gruta', casa: [2, 2] },
      { nome: 'torre', casa: [4, 1] },
    ],
    passos: [...repetir('norte', 3), 'sul', ...repetir('oeste', 2), 'norte'],
  },
]);

export const malhas = Object.freeze([
  {
    id: 'malha-livre',
    titulo: 'Invente uma malha',
    pedido: 'Escolha seis quadrados ligados pelas bordas que, dobrados, fechem um cubo.',
    fixas: [],
  },
  {
    id: 'malha-cinco',
    titulo: 'Complete a malha',
    pedido: 'Cinco quadrados já estão no lugar. Onde o sexto fecha o cubo?',
    fixas: [
      [2, 0],
      [1, 1],
      [2, 1],
      [3, 1],
      [2, 2],
    ],
  },
  {
    id: 'malha-escada',
    titulo: 'Complete a escada',
    pedido: 'Estes cinco quadrados parecem uma escada. Onde o sexto fecha o cubo?',
    fixas: [
      [0, 1],
      [1, 1],
      [1, 2],
      [2, 2],
      [2, 3],
    ],
  },
  {
    id: 'malha-sem-fila',
    titulo: 'Sem quatro em fila',
    pedido: 'Feche um cubo sem usar quatro quadrados seguidos na mesma linha ou coluna.',
    fixas: [],
    semFila: true,
  },
]);

// Uma restrição a mais do que a dobra: não altera o veredito sobre o cubo.
export function temQuatroEmFila(celulas) {
  const ocupadas = new Set(celulas.map(String));
  return celulas.some(([x, y]) =>
    [
      [1, 0],
      [0, 1],
    ].some(([dx, dy]) => [1, 2, 3].every((n) => ocupadas.has(String([x + n * dx, y + n * dy])))),
  );
}

/** Compara um percurso com o bilhete. Nulo indica que ainda não há o que avaliar. */
export function seguirBilhete(bilhete, passos) {
  if (!passos.length) return { certo: null, mensagem: 'Leia o bilhete e use as setas para andar.' };
  const diferente = passos.findIndex((passo, i) => passo !== bilhete.passos[i]);
  if (diferente === 0)
    return { certo: false, mensagem: 'O primeiro passo é diferente do bilhete. Releia o começo.' };
  if (diferente > 0 && diferente >= bilhete.passos.length)
    return { certo: false, mensagem: 'O bilhete já acabou. Há passos a mais no seu caminho.' };
  if (diferente > 0)
    return {
      certo: false,
      mensagem: `Até o passo ${diferente}, o caminho segue o bilhete. Releia a parte seguinte.`,
    };
  if (passos.length < bilhete.passos.length)
    return { certo: null, mensagem: 'Até aqui está igual ao bilhete. Ele ainda não acabou.' };
  return { certo: true, mensagem: 'Você seguiu o bilhete do começo ao fim.' };
}

export const inicioDeHistoria = Object.freeze({
  personagens: ['Lia', 'Ravi', 'Bento'],
  achados: ['um envelope', 'uma chave', 'um mapa rasgado'],
  montar: (personagem, achado) => `No dia da feira, ${personagem} encontrou ${achado} no jardim. Então…`,
  pedido: 'No papel ou em voz alta, conte por que o achado importa e como a aventura termina.',
});

// Quem lê escolhe a pista de revisão. Nunca há coleta de texto nem decisão de domínio.
export const revisoes = Object.freeze({
  bilhete: [
    ['Passos', 'Aponte o primeiro passo que gerou dúvida. Incluam a direção e o número de casas.'],
    ['Lugares', 'Marquem de onde sair, por onde passar e onde parar. Testem as três pistas na maquete.'],
    ['Ficou claro', 'Que informação mais ajudou? Proponham outro caminho e comparem os dois bilhetes.'],
  ],
  conto: [
    ['Motivo', 'Pergunte por que o objeto era importante. Incluam uma pista no começo da história.'],
    ['Final', 'Retomem o achado no final. O que mudou depois da descoberta?'],
    ['Ficou claro', 'Conte qual trecho mais chamou sua atenção. Inventem outro final e comparem as versões.'],
  ],
});
