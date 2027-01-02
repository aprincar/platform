// Rascunhos da etapa 41. Só chegam ao catálogo com parecer ligado ao hash do pacote (games/official/content/journey-releases).
const banco = [];
const solucoes = new Map();
const inteiro = (valor) => Number.isSafeInteger(valor) && valor >= 0 && valor <= 10000;
const objeto = (valor) => valor !== null && typeof valor === 'object' && !Array.isArray(valor);
const fixar = (valor) => {
  if (valor && typeof valor === 'object') {
    Object.values(valor).forEach(fixar);
    Object.freeze(valor);
  }
  return valor;
};

function caminho(id, label, campos, dica) {
  return { id, label, campos, dica };
}

function propor(meta, variantes, criar) {
  for (const [indice, valores] of variantes.entries()) {
    const { enunciado, caminhos, pergunta, resultado, dica, reta, decimal = false } = criar(...valores);
    const id = meta.id + '-' + (indice + 1);
    if (solucoes.has(id)) throw new Error('Situação repetida');
    solucoes.set(id, { caminhos, resultado, dica, decimal, comparar: meta.comparar });
    const { comparar, ...descricao } = meta;
    banco.push(
      fixar({
        ...descricao,
        id,
        grupo: meta.id,
        variante: indice + 1,
        enunciado,
        reta,
        revisao: 'pendente',
        privado: true,
        strategies: caminhos.map(({ id, label, campos }) => ({
          id,
          label,
          fields: campos.map(([key, label]) => ({ key, label })),
        })),
        answers: [{ key: 'resposta', label: pergunta, decimal }],
      }),
    );
  }
}

propor(
  {
    ano: 3,
    id: 'mudas',
    title: 'Mudas na feira de ciências',
    eixo: 'problemas',
    requisito: 'Juntar e retirar quantidades de uma coleção.',
    comparar:
      'Você pode juntar as duas turmas primeiro ou retirar as mudas da primeira turma antes de juntar. Quais mudas saem nas duas contas?',
    transferencia:
      'Desenhe duas bandejas de mudas. Mude a quantidade que vai para o jardim e explique o que muda no total da feira.',
  },
  [
    [46, 27, 18],
    [58, 36, 24],
  ],
  (a, b, c) => ({
    enunciado: `Uma turma trouxe ${a} mudas e outra trouxe ${b} para a feira de ciências. A escola levou ${c} mudas da primeira turma para o jardim. Quantas ficaram na feira?`,
    caminhos: [
      caminho(
        'juntar',
        'Juntar as duas turmas',
        [['total', 'Quantas mudas chegaram à feira?', a + b]],
        'Some as duas entregas antes de separar as mudas do jardim.',
      ),
      caminho(
        'retirar',
        'Separar as mudas do jardim primeiro',
        [['restam', 'Quantas mudas da primeira turma ficaram na feira?', a - c]],
        'Retire apenas da primeira turma as mudas que foram para o jardim.',
      ),
    ],
    pergunta: 'Quantas mudas das duas turmas ficaram na feira?',
    resultado: a + b - c,
    dica: 'Conte as duas turmas e retire uma única vez as mudas do jardim.',
  }),
);

propor(
  {
    ano: 3,
    id: 'painel',
    title: 'Painel de sementes',
    eixo: 'agrupamentos',
    requisito: 'Reconhecer fileiras com quantidades iguais.',
    comparar:
      'Quatro fileiras cheias e uma incompleta dão o mesmo total que cinco fileiras menos os espaços vazios. Onde aparecem esses espaços em cada caminho?',
    transferencia:
      'Monte fileiras com tampinhas. Deixe uma fileira incompleta e peça a outra pessoa que conte de dois jeitos.',
  },
  [
    [8, 3],
    [7, 4],
  ],
  (colunas, vazios) => ({
    enunciado: `Um painel tem 5 fileiras com ${colunas} espaços em cada uma. Só na última fileira há espaços vazios, ${vazios} ao todo. Cada espaço ocupado tem uma semente. Quantas sementes há no painel?`,
    caminhos: [
      caminho(
        'completar',
        'Imaginar o painel cheio',
        [['capacidade', 'Quantos espaços há nas cinco fileiras?', 5 * colunas]],
        'Conte todos os espaços, inclusive os vazios. Cada fileira tem o mesmo tamanho.',
      ),
      caminho(
        'fileiras',
        'Separar a última fileira',
        [
          ['cheias', 'Quantas sementes há nas quatro fileiras completas?', 4 * colunas],
          ['ultima', 'Quantas sementes há na última fileira?', colunas - vazios],
        ],
        'Nas primeiras quatro fileiras não sobra espaço. Só desconte os vazios da última.',
      ),
    ],
    pergunta: 'Quantas sementes ocupam o painel?',
    resultado: 5 * colunas - vazios,
    dica: 'Conte apenas os espaços com sementes. Confira se deixou os vazios de fora.',
  }),
);

propor(
  {
    ano: 3,
    id: 'saquinhos',
    title: 'Kits de pedras coloridas',
    eixo: 'reparticao',
    requisito: 'Formar grupos iguais e reconhecer o que sobra.',
    comparar:
      'O total usado nos kits mais a sobra recompõe a coleção. Como saber se ainda cabe mais um kit completo?',
    transferencia:
      'Faça grupos de quatro objetos. Acrescente um objeto de cada vez e descubra quando surge outro grupo.',
  },
  [
    [29, 4],
    [43, 5],
  ],
  (total, tamanho) => ({
    enunciado: `Há ${total} pedras para montar kits com ${tamanho} pedras em cada um. Sem quebrar pedras, qual é o maior número de kits completos que dá para montar?`,
    caminhos: [
      caminho(
        'multiplos',
        'Procurar um múltiplo',
        [['usadas', 'Quantas pedras entram nos kits completos?', total - (total % tamanho)]],
        'Conte de um tamanho de kit em outro. Pare no último total que não passa da coleção.',
      ),
      caminho(
        'sobras',
        'Fazer grupos e separar a sobra',
        [['sobram', 'Quantas pedras ficam fora dos kits?', total % tamanho]],
        'Faça grupos iguais até que a sobra seja menor que um kit.',
      ),
    ],
    pergunta: 'Quantos kits completos você montou?',
    resultado: Math.floor(total / tamanho),
    dica: 'A resposta conta kits. Confira se, ao multiplicar pelos itens de cada kit, ainda sobra menos de um kit.',
  }),
);

propor(
  {
    ano: 3,
    id: 'trilha',
    title: 'A trilha que encurta',
    eixo: 'sequencias',
    requisito: 'Comparar números vizinhos e subtrair a mesma quantidade.',
    comparar:
      'Dois saltos curtos podem virar um salto maior. Qual é a relação entre o tamanho desses saltos?',
    transferencia:
      'Crie uma sequência que aumenta sempre pelo mesmo valor e esconda dois termos para alguém descobrir.',
  },
  [
    [48, 6],
    [65, 9],
  ],
  (inicio, passo) => ({
    enunciado: `As placas de uma trilha mostram quantos passos faltam até o fim. A quantidade diminui sempre pelo mesmo valor. As primeiras placas mostram ${[0, 1, 2, 3].map((i) => inicio - i * passo).join(', ')}. O que diz a sexta placa?`,
    caminhos: [
      caminho(
        'avancar',
        'Ler uma placa de cada vez',
        [['quinta', 'Quantos passos faltam na quinta placa?', inicio - 4 * passo]],
        'Descubra a diferença entre duas placas vizinhas e retire esse valor da quarta placa.',
      ),
      caminho(
        'saltar',
        'Pular da quarta para a sexta',
        [['queda', 'Quantos passos a menos há na sexta placa em relação à quarta?', 2 * passo]],
        'Da quarta para a sexta há dois intervalos. Conte a diminuição nos dois.',
      ),
    ],
    pergunta: 'Quantos passos faltam na sexta placa?',
    resultado: inicio - 5 * passo,
    dica: 'Confira o sentido da sequência e conte as placas até a sexta. O primeiro número já está na primeira placa.',
  }),
);

propor(
  {
    ano: 4,
    id: 'roteiros',
    title: 'Roteiros do parque',
    eixo: 'contagem',
    requisito: 'Combinar uma opção de cada grupo sem repetir pares.',
    comparar:
      'Uma tabela com trilhas nas linhas e oficinas nas colunas também pode ser lida pelas colunas. Qual célula representa cada roteiro?',
    transferencia: 'Invente duas novas oficinas e mostre quantos roteiros extras cada uma permite.',
  },
  [
    [3, 4],
    [4, 5],
  ],
  (trilhas, oficinas) => ({
    enunciado: `O parque oferece ${trilhas} trilhas e ${oficinas} oficinas. Cada roteiro combina uma trilha com uma oficina. Toda trilha pode levar a qualquer oficina. Quantos roteiros diferentes existem?`,
    caminhos: [
      caminho(
        'trilhas',
        'Organizar pelas trilhas',
        [['duas', 'Quantos roteiros usam uma das duas primeiras trilhas?', 2 * oficinas]],
        'Para cada uma das duas trilhas, faça um par com cada oficina.',
      ),
      caminho(
        'oficinas',
        'Organizar pelas oficinas',
        [['tres', 'Quantos roteiros usam uma das três primeiras oficinas?', 3 * trilhas]],
        'Faça uma coluna por oficina. Em cada uma das três primeiras colunas, inclua todas as trilhas.',
      ),
    ],
    pergunta: 'Quantos roteiros diferentes há no parque inteiro?',
    resultado: trilhas * oficinas,
    dica: 'Complete os pares que faltam. Um roteiro aparece uma única vez, mesmo se você trocar a ordem da contagem.',
  }),
);

propor(
  {
    ano: 4,
    id: 'mural',
    title: 'Mural de azulejos',
    eixo: 'agrupamentos',
    requisito: 'Multiplicar por dez e dobrar quantidades.',
    comparar:
      'Você separou o mural em dez fileiras e o restante ou em duas metades iguais. Como os dois recortes cobrem todo o mural?',
    transferencia: 'Desenhe um retângulo de quadradinhos e faça cortes diferentes que mantenham a área.',
  },
  [
    [12, 6],
    [14, 8],
  ],
  (linhas, colunas) => ({
    enunciado: `Um mural retangular tem ${linhas} fileiras com ${colunas} azulejos em cada uma. Não há espaços vazios. Quantos azulejos foram usados?`,
    caminhos: [
      caminho(
        'dezenas',
        'Separar dez fileiras',
        [
          ['dez', 'Quantos azulejos há em dez fileiras?', 10 * colunas],
          ['restantes', 'Quantos há nas fileiras restantes?', (linhas - 10) * colunas],
        ],
        'Separe dez fileiras. Conte quantas ficaram de fora e use a mesma quantidade por fileira.',
      ),
      caminho(
        'dobrar',
        'Dividir o mural ao meio',
        [['metade', 'Quantos azulejos cobrem metade das fileiras?', (linhas * colunas) / 2]],
        'Divida o número de fileiras ao meio e mantenha a quantidade de azulejos em cada fileira.',
      ),
    ],
    pergunta: 'Quantos azulejos cobrem o mural inteiro?',
    resultado: linhas * colunas,
    dica: 'Reúna as duas partes do mural. Nenhuma fileira pode ficar de fora ou entrar duas vezes.',
  }),
);

propor(
  {
    ano: 4,
    id: 'ciclovia',
    title: 'Marcas na ciclovia',
    eixo: 'fracoes',
    requisito: 'Dividir o todo em partes de mesmo comprimento.',
    comparar:
      'Dividir por oito ou tomar três metades seguidas produz o mesmo intervalo. Qual trecho da reta mede um oitavo?',
    transferencia:
      'Dobre uma tira de papel ao meio três vezes. Abra e mostre outra marca que represente oitavos.',
  },
  [
    [800, 3],
    [640, 5],
  ],
  (total, marca) => ({
    enunciado: `Uma ciclovia de ${total} metros foi dividida em 8 trechos iguais. Uma placa fica no fim do ${marca}º trecho. A quantos metros do início fica a placa?`,
    reta: { inicio: '0 m', fim: total + ' m', intervalos: 8, marca },
    caminhos: [
      caminho(
        'oitavos',
        'Medir um oitavo',
        [['trecho', 'Quantos metros mede cada trecho?', total / 8]],
        'Oito trechos iguais precisam completar o comprimento da ciclovia.',
      ),
      caminho(
        'metades',
        'Dividir ao meio várias vezes',
        [
          ['metade', 'Quantos metros há em metade da ciclovia?', total / 2],
          ['quarto', 'Quantos metros há em um quarto?', total / 4],
        ],
        'Divida a ciclovia ao meio. A metade de cada metade é um quarto.',
      ),
    ],
    pergunta: 'Quantos metros há do início até a placa?',
    resultado: (marca * total) / 8,
    dica: 'Conte os intervalos a partir do zero. Cada um mede um oitavo do percurso.',
  }),
);

propor(
  {
    ano: 4,
    id: 'bibliotecas',
    title: 'Bibliotecas de sala',
    eixo: 'reparticao',
    requisito: 'Repartir igualmente e acompanhar a retirada de uma parte de cada grupo.',
    comparar:
      'Retirar livros de cada sala depois da partilha equivale a retirar o total dos empréstimos antes. Como reconstruir a quantidade inicial?',
    transferencia:
      'Se uma sala emprestar um livro a menos, ainda faz sentido repartir igualmente o que ficou? Explique.',
  },
  [
    [96, 6, 7],
    [120, 8, 4],
  ],
  (total, salas, emprestados) => ({
    enunciado: `A escola repartiu ${total} livros igualmente entre ${salas} salas. Depois, cada sala emprestou ${emprestados} livros às famílias. Quantos livros ficaram em cada sala?`,
    caminhos: [
      caminho(
        'repartir',
        'Repartir antes dos empréstimos',
        [['porSala', 'Quantos livros cada sala recebeu no início?', total / salas]],
        'Todas as salas receberam o mesmo número de livros antes dos empréstimos.',
      ),
      caminho(
        'emprestar',
        'Contar os empréstimos da escola',
        [
          ['saidas', 'Quantos livros foram emprestados ao todo?', salas * emprestados],
          ['ficaram', 'Quantos livros ainda estão na escola?', total - salas * emprestados],
        ],
        'Conte os empréstimos de todas as salas. Subtraia essa quantidade do acervo inicial.',
      ),
    ],
    pergunta: 'Quantos livros ficaram em cada sala?',
    resultado: total / salas - emprestados,
    dica: 'A pergunta trata de uma sala. Confira se o total de todas as salas, mais o que saiu, recompõe o acervo.',
  }),
);

const metros = (cm) => Math.floor(cm / 100) + ',' + String(cm % 100).padStart(2, '0');
propor(
  {
    ano: 5,
    id: 'fita',
    title: 'A fita de medição',
    eixo: 'decimais',
    requisito: 'Relacionar centímetros a centésimos de metro.',
    comparar:
      'A mesma marca pode ser localizada avançando da esquerda ou voltando da direita. Como conferir se os dois deslocamentos completam o intervalo?',
    transferencia: 'Escolha outro traço de uma régua e represente a mesma medida em centímetros e em metros.',
  },
  [
    [130, 5],
    [240, 8],
  ],
  (inicio, marca) => ({
    enunciado: `Uma fita mostra o trecho de ${metros(inicio)} m até ${metros(inicio + 10)} m dividido em 10 intervalos iguais. Uma linha aponta o fim do ${marca}º intervalo a partir da esquerda. Que medida em metros ela indica?`,
    reta: { inicio: metros(inicio) + ' m', fim: metros(inicio + 10) + ' m', intervalos: 10, marca },
    caminhos: [
      caminho(
        'avancar',
        'Avançar em centímetros',
        [['inicio', 'Quantos centímetros indica o início do trecho?', inicio]],
        'Cada metro tem cem centímetros. Reúna os metros inteiros e os centímetros da parte decimal.',
      ),
      caminho(
        'recuar',
        'Voltar a partir do fim',
        [
          ['fim', 'Quantos centímetros indica o fim do trecho?', inicio + 10],
          ['volta', 'Quantos intervalos separam a marca do fim?', 10 - marca],
        ],
        'Conte os intervalos à direita da marca e converta o limite final para centímetros.',
      ),
    ],
    pergunta: 'Escreva a medida da marca em metros, com vírgula ou ponto.',
    resultado: inicio + marca,
    decimal: true,
    dica: 'Um intervalo equivale a um centímetro. Separe os metros inteiros e escreva o restante como centésimos de metro.',
  }),
);

propor(
  {
    ano: 5,
    id: 'audios',
    title: 'Histórias para ouvir',
    eixo: 'porcentagens',
    requisito: 'Reconhecer 25% de uma quantidade como a quarta parte.',
    comparar:
      'Tomar metade da metade e reunir a quarta parte de dois grupos são maneiras de encontrar 25%. Por que ainda precisamos subtrair esse valor?',
    transferencia:
      'Imagine que a turma chegou a 50% das gravações. Como descobrir quantas vieram depois dos primeiros 25%?',
  },
  [[84], [68]],
  (total) => {
    const bloco = total - (total % 20);
    return {
      enunciado: `Uma turma escolheu ${total} histórias para criar uma biblioteca falada. Já gravou 25% delas. Quantas histórias ainda faltam gravar?`,
      caminhos: [
        caminho(
          'metades',
          'Tomar metade da metade',
          [
            ['metade', 'Quantas histórias são metade do total?', total / 2],
            ['quarto', 'Quantas são um quarto do total?', total / 4],
          ],
          'Separe o total em duas partes iguais. Divida uma dessas partes ao meio outra vez.',
        ),
        caminho(
          'partes',
          'Dividir a coleção em dois grupos',
          [
            ['bloco', `Quanto é 25% de ${bloco} histórias?`, bloco / 4],
            ['resto', `Quanto é 25% das outras ${total - bloco} histórias?`, (total - bloco) / 4],
          ],
          'Encontre a quarta parte de cada grupo, sem perder as histórias do grupo menor.',
        ),
      ],
      pergunta: 'Quantas histórias ainda precisam ser gravadas?',
      resultado: (3 * total) / 4,
      dica: 'Os 25% são as histórias prontas. Retire essa parte da coleção para encontrar o que falta.',
    };
  },
);

propor(
  {
    ano: 5,
    id: 'balanca',
    title: 'A balança da oficina',
    eixo: 'igualdade',
    requisito: 'Preservar uma igualdade ao retirar ou dividir quantidades dos dois lados.',
    comparar:
      'Você pode retirar a massa extra antes de repartir ou repartir os dois lados antes de retirar. Por que a massa de cada bloco permanece a mesma?',
    transferencia:
      'Desenhe outra balança em equilíbrio. Mostre o que acontece quando uma peça é retirada de apenas um prato.',
  },
  [
    [3, 6, 42],
    [4, 12, 68],
  ],
  (blocos, extra, total) => ({
    enunciado: `Uma balança está em equilíbrio. Um prato contém ${blocos} blocos de mesma massa e um peso de ${extra} g. O outro contém ${total} g. Qual é a massa de um bloco?`,
    caminhos: [
      caminho(
        'retirar',
        'Retirar a mesma massa dos dois lados',
        [['juntos', 'Quantos gramas pesam todos os blocos juntos?', total - extra]],
        'Retire dos dois lados a massa do peso extra. No primeiro prato ficarão só os blocos.',
      ),
      caminho(
        'dividir',
        'Dividir os dois lados em partes iguais',
        [
          ['total', `Quantos gramas são ${total} g divididos por ${blocos}?`, total / blocos],
          ['extra', 'Quantos gramas do peso extra cabem em cada parte?', extra / blocos],
        ],
        'Divida tanto a massa do segundo prato quanto o peso extra pelo número de blocos.',
      ),
    ],
    pergunta: 'Quantos gramas pesa um bloco?',
    resultado: (total - extra) / blocos,
    dica: 'Teste sua resposta. A massa de todos os blocos, mais o peso extra, deve equilibrar o outro prato.',
  }),
);

propor(
  {
    ano: 5,
    id: 'canteiros',
    title: 'O mapa da horta',
    eixo: 'porcentagens',
    requisito: 'Relacionar metade e quarta parte a 50% e 25% do mesmo todo.',
    comparar:
      'Somar o que foi plantado ou calcular a parte livre leva à mesma área. Onde aparece cada quarto da horta no seu desenho?',
    transferencia:
      'Faça um mapa da horta. Reserve metade da área livre para flores e indique a fração do terreno que elas ocupariam.',
  },
  [[120], [96]],
  (total) => ({
    enunciado: `No mapa de uma horta há ${total} quadrinhos de mesma área. As ervas ocupam 50% do mapa e as verduras ocupam um quarto do mapa, sem sobreposição. Quantos quadrinhos ficaram livres?`,
    caminhos: [
      caminho(
        'ocupados',
        'Contar as áreas plantadas',
        [
          ['ervas', 'Quantos quadrinhos têm ervas?', total / 2],
          ['verduras', 'Quantos quadrinhos têm verduras?', total / 4],
        ],
        'As duas partes são calculadas sobre o mapa inteiro. Um quarto é metade de uma metade.',
      ),
      caminho(
        'livres',
        'Procurar o percentual livre',
        [
          ['plantado', 'Qual é o percentual plantado? Escreva só o número.', 75],
          ['livre', 'Qual é o percentual livre? Escreva só o número.', 25],
        ],
        'Troque a quarta parte por uma porcentagem. Junte as partes ocupadas e complete até 100%.',
      ),
    ],
    pergunta: 'Quantos quadrinhos continuam livres?',
    resultado: total / 4,
    dica: 'A resposta é uma quantidade de quadrinhos. Use a parte livre do mapa inteiro.',
  }),
);

export const percursos = Object.freeze(banco);

const retorno = (etapa, resposta, dica) => ({ etapa, resposta, dica });
const incompleto = () =>
  retorno('entrada', null, 'Preencha cada quantidade com um número inteiro de 0 a 10000.');
const aberto = () =>
  retorno(
    'inconclusiva',
    null,
    'Este caminho ainda não pode ser conferido aqui. Explique sua ideia com palavras ou um desenho.',
  );

// A resposta da fita é em metros e o gabarito em centímetros. Comparamos inteiros.
function conferirDecimal(valor, centimetros) {
  if (typeof valor !== 'string') return null;
  const partes = /^(\d{1,4})[.,](\d{1,6})$/.exec(valor.trim());
  if (!partes) return null;
  const escala = 10 ** partes[2].length;
  return (Number(partes[1]) * escala + Number(partes[2])) * 100 === centimetros * escala;
}

export function avaliarPercurso(id, tentativa) {
  const tarefa = solucoes.get(id);
  if (!tarefa) return retorno('indisponivel', null, 'Situação não encontrada.');
  if (!objeto(tentativa) || !Object.hasOwn(tentativa, 'passos') || !objeto(tentativa.passos))
    return incompleto();
  if (!Object.hasOwn(tentativa, 'estrategia')) return aberto();
  const caminho = tarefa.caminhos.find((item) => item.id === tentativa.estrategia);
  if (!caminho) return aberto();
  const { passos } = tentativa;
  if (!caminho.campos.every(([key]) => Object.hasOwn(passos, key) && inteiro(passos[key])))
    return incompleto();
  if (caminho.campos.some(([key, , valor]) => passos[key] !== valor))
    return retorno('processo', false, caminho.dica);
  if (!Object.hasOwn(tentativa, 'resposta'))
    return retorno('planejada', null, 'Agora confira a resposta da situação.');
  const { resposta } = tentativa;
  if (!tarefa.decimal && !inteiro(resposta)) return incompleto();
  const confere = tarefa.decimal
    ? conferirDecimal(resposta, tarefa.resultado)
    : resposta === tarefa.resultado;
  if (confere === null)
    return retorno(
      'inconclusiva',
      null,
      'Use vírgula ou ponto e até seis casas decimais. Outra representação pode ser explicada à parte.',
    );
  if (!confere) return retorno('resultado', false, tarefa.dica);
  return {
    ...retorno('concluida', true, 'A estratégia e o resultado combinam.'),
    comparacao: tarefa.comparar,
  };
}
