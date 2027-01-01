// Protótipo interno sem integração ao catálogo ou ao sistema de progresso.
// Cada conjunto é sintético; a correspondência com ano/prontidão não foi revisada.
const conjuntos = [
  {
    ano: 6,
    total: 400,
    percentual: 15,
    grupos: 3,
    itens: 12,
    alvo: 5,
    coeficiente: 2,
    termo: 3,
    igualdade: 17,
  },
  {
    ano: 7,
    total: 600,
    percentual: 25,
    grupos: 4,
    itens: 28,
    alvo: 6,
    coeficiente: 3,
    termo: 5,
    igualdade: 38,
  },
  {
    ano: 8,
    total: 800,
    percentual: 35,
    grupos: 5,
    itens: 40,
    alvo: 9,
    coeficiente: 4,
    termo: 7,
    igualdade: 51,
  },
  {
    ano: 9,
    total: 1200,
    percentual: 45,
    grupos: 6,
    itens: 54,
    alvo: 11,
    coeficiente: 5,
    termo: 9,
    igualdade: 74,
  },
];

export const titulos = Object.freeze({
  percentual: 'Orçamento',
  proporcao: 'Proporção',
  algebra: 'Equação',
  fracao: 'Frações e decimais',
  programa: 'Programa no papel',
  malha: 'Estruturas em malha',
});

export const estrategiasExtras = {
  fracao: [
    [
      'unidade',
      'Calcular uma parte',
      {
        unidade: 'Quantos centímetros mede uma parte igual?',
        inicial: 'Quantos centímetros havia antes do corte?',
      },
    ],
    [
      'centesimos',
      'Converter as medidas',
      {
        inicial: 'Quantos centésimos de metro havia no começo?',
        retirada: 'Quantos centímetros foram retirados?',
      },
    ],
  ],
  programa: [
    [
      'ciclo',
      'Analisar uma repetição',
      { saldo: 'Quantas casas você ganha por repetição?', deslocamento: 'Quantas casas ganha no total?' },
    ],
    [
      'movimentos',
      'Separar os movimentos',
      { ida: 'Quantas casas avança ao todo?', recuo: 'Quantas casas recua ao todo?' },
    ],
  ],
  malha: [
    [
      'linhas',
      'Contar por direção',
      { horizontais: 'Quantas peças horizontais?', verticais: 'Quantas peças verticais?' },
    ],
    [
      'vizinhos',
      'Unir quadrados',
      {
        isoladas: 'Quantas peças em quadrados separados?',
        compartilhadas: 'Quantas peças deixam de ser necessárias ao unir os lados?',
      },
    ],
  ],
};

/** As duas estratégias de cada tema, com o texto de cada passo. */
export const estrategias = {
  percentual: [
    [
      'centésimo',
      'Usar 1%',
      { umPorCento: 'Quanto vale 1% do total?', parte: 'Quanto vale a porcentagem reservada?' },
    ],
    [
      'decomposição',
      'Combinar 10% e 5%',
      {
        dezPorCento: 'Quanto vale 10% do total?',
        cincoPorCento: 'Quanto vale 5% do total?',
        parte: 'Quanto vale a porcentagem reservada?',
      },
    ],
  ],
  proporcao: [
    [
      'valor-unitário',
      'Encontrar a quantidade por módulo',
      { porModulo: 'Quantas peças há em um módulo?', total: 'Quantas peças há no novo conjunto?' },
    ],
    [
      'produto-cruzado',
      'Usar produto e divisão',
      {
        produto: 'Qual é o produto das peças iniciais pelo novo número de módulos?',
        divisor: 'Por qual número de módulos você divide?',
        total: 'Qual é o resultado dessa divisão?',
      },
    ],
  ],
  algebra: [
    [
      'operações-inversas',
      'Desfazer as operações',
      {
        subtracao: 'Qual é o resultado após retirar o termo adicionado?',
        valorX: 'Qual valor de x você encontrou?',
      },
    ],
    [
      'substituição',
      'Substituir e conferir',
      {
        valorX: 'Qual valor de x você quer conferir?',
        ladoEsquerdo: 'Quanto vale o lado esquerdo ao substituir x?',
      },
    ],
  ],
  ...estrategiasExtras,
};

export const variantes = Object.freeze(
  conjuntos.flatMap((base) =>
    [0, 1, 2].flatMap((indice) => {
      const c = {
        ...base,
        total: base.total + indice * 200,
        itens: base.itens + indice * base.grupos,
        alvo: base.alvo + indice,
        igualdade: base.igualdade + indice * base.coeficiente,
      };
      const comum = { anoProposto: c.ano, revisao: 'pendente', variante: indice + 1 };
      const sufixo = indice === 0 ? '' : '-v' + (indice + 1);
      const nivel = c.ano - 6;
      const denominador = [4, 5, 10, 20][nivel];
      const numerador = denominador - 1 - indice;
      const corte = 5 + nivel * 3 + indice * 2;
      const decimal = '0,' + String(corte).padStart(2, '0');
      const inicio = 2 + indice,
        vezes = 3 + nivel + indice,
        avanco = 4 + 2 * nivel + indice,
        volta = nivel + 1;
      const colunas = 3 + nivel + indice,
        linhas = 2 + nivel;

      return [
        Object.freeze({
          ...comum,
          id: `orcamento-${c.ano}` + sufixo,
          tipo: 'percentual',
          enunciado: `Um coletivo tem ${c.total} pontos fictícios para um projeto e reserva ${c.percentual}% para materiais. Quantos pontos ficam reservados? Não há compra ou dinheiro real.`,
          dados: Object.freeze({ total: c.total, percentual: c.percentual }),
        }),
        Object.freeze({
          ...comum,
          id: `proporcao-${c.ano}` + sufixo,
          tipo: 'proporcao',
          enunciado: `Uma montagem usa ${c.itens} peças em ${c.grupos} módulos iguais. Mantendo a mesma quantidade por módulo, quantas peças serão usadas em ${c.alvo} módulos?`,
          dados: Object.freeze({ grupos: c.grupos, itens: c.itens, alvo: c.alvo }),
        }),
        Object.freeze({
          ...comum,
          id: `igualdade-${c.ano}` + sufixo,
          tipo: 'algebra',
          enunciado: `Qual é o valor de x na igualdade ${c.coeficiente} × x + ${c.termo} = ${c.igualdade}?`,
          dados: Object.freeze({ coeficiente: c.coeficiente, termo: c.termo, igualdade: c.igualdade }),
        }),
        Object.freeze({
          ...comum,
          id: 'fita-' + c.ano + sufixo,
          tipo: 'fracao',
          enunciado: `Uma fita mede ${numerador}/${denominador} de metro. Para marcar uma página, retiramos ${decimal} m. Quantos centímetros sobram? Desenhe uma régua de um metro e marque as duas medidas.`,
          dados: Object.freeze({ numerador, denominador, corte, decimal }),
        }),
        Object.freeze({
          ...comum,
          id: 'programa-' + c.ano + sufixo,
          tipo: 'programa',
          enunciado: `Desenhe uma reta numerada no papel. Comece na casa ${inicio}. Repita ${vezes} vezes as duas instruções em ordem. Avance ${avanco} casas e depois recue ${volta} ${volta === 1 ? 'casa' : 'casas'}. Em qual casa termina? Marque a posição depois de cada repetição.`,
          dados: Object.freeze({ inicio, vezes, avanco, volta }),
        }),
        Object.freeze({
          ...comum,
          id: 'malha-' + c.ano + sufixo,
          tipo: 'malha',
          enunciado: `Um painel tem ${linhas} linhas de ${colunas} quadrados iguais, sem espaços. Cada lado de quadrado usa uma peça. Quadrados vizinhos compartilham a peça da borda comum. Quantas peças formam o painel inteiro, incluindo o contorno? Desenhe outra montagem no papel para comparar.`,
          dados: Object.freeze({ linhas, colunas }),
        }),
      ];
    }),
  ),
);
export const situacoes = Object.freeze(variantes.filter((t) => t.variante === 1));

const inteiro = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000;
const objeto = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const retorno = (etapa, resposta, mensagem) => ({ etapa, resposta, mensagem });
const incompleto = () =>
  retorno('entrada', null, 'Confira os campos numéricos necessários para esta estratégia.');
const outraEstrategia = () =>
  retorno(
    'inconclusiva',
    null,
    'Esta forma de resolver ainda não é verificada automaticamente; você pode explicá-la a uma pessoa.',
  );
const processoIncorreto = (mensagem) => retorno('processo', false, mensagem);
const resultadoIncorreto = (mensagem) => retorno('resultado', false, mensagem);
const concluida = () =>
  retorno('concluida', true, 'Os passos informados e o resultado são coerentes nesta situação.');

/** Resposta construída e passos estruturados; nenhuma resposta aberta é julgada automaticamente. */
export function avaliar(id, tentativa) {
  const tarefa = variantes.find((item) => item.id === id);
  if (!tarefa) return retorno('indisponivel', null, 'Situação não encontrada.');
  if (!objeto(tentativa)) return incompleto();
  const { estrategia, passos, resposta } = tentativa;
  // Formas não modeladas não são classificadas como erro, mesmo sem campos estruturados.
  const suportadas = {
    percentual: ['centésimo', 'decomposição'],
    proporcao: ['valor-unitário', 'produto-cruzado'],
    algebra: ['operações-inversas', 'substituição'],
  };
  if (estrategiasExtras[tarefa.tipo]) {
    const metodo = estrategiasExtras[tarefa.tipo].find(([id]) => id === estrategia);
    if (!metodo) return outraEstrategia();
    if (!objeto(passos) || !inteiro(resposta) || !Object.keys(metodo[2]).every((key) => inteiro(passos[key])))
      return incompleto();
    const d = tarefa.dados;
    let valor, esperados, dica;
    if (tarefa.tipo === 'fracao') {
      const unidade = 100 / d.denominador,
        inicial = unidade * d.numerador;
      valor = inicial - d.corte;
      esperados = estrategia === 'unidade' ? { unidade, inicial } : { inicial, retirada: d.corte };
      dica = 'Use a mesma unidade nas duas medidas. Um metro tem cem centímetros.';
    } else if (tarefa.tipo === 'programa') {
      const saldo = d.avanco - d.volta,
        deslocamento = saldo * d.vezes;
      valor = d.inicio + deslocamento;
      esperados =
        estrategia === 'ciclo'
          ? { saldo, deslocamento }
          : { ida: d.avanco * d.vezes, recuo: d.volta * d.vezes };
      dica = 'Em cada repetição, faça os dois movimentos. Marque onde você para antes de repetir.';
    } else {
      const horizontais = (d.linhas + 1) * d.colunas,
        verticais = (d.colunas + 1) * d.linhas;
      valor = horizontais + verticais;
      const isoladas = d.colunas * d.linhas * 4;
      esperados =
        estrategia === 'linhas' ? { horizontais, verticais } : { isoladas, compartilhadas: isoladas - valor };
      dica = 'Confira os lados do contorno e conte cada borda compartilhada uma vez.';
    }
    if (Object.entries(esperados).some(([k, v]) => passos[k] !== v)) return processoIncorreto(dica);
    return resposta === valor
      ? concluida()
      : resultadoIncorreto('Revise a operação final e a quantidade pedida.');
  }
  if (!suportadas[tarefa.tipo].includes(estrategia)) return outraEstrategia();
  if (!objeto(passos) || !inteiro(resposta)) return incompleto();
  const d = tarefa.dados;
  let esperado;
  if (tarefa.tipo === 'percentual') {
    esperado = (d.total * d.percentual) / 100;
    if (estrategia === 'centésimo') {
      if (!inteiro(passos.umPorCento) || !inteiro(passos.parte)) return incompleto();
      if (passos.umPorCento !== d.total / 100 || passos.parte !== passos.umPorCento * d.percentual)
        return processoIncorreto('Confira o valor de 1% e como ele foi usado para obter a reserva.');
    } else {
      if (!inteiro(passos.dezPorCento) || !inteiro(passos.cincoPorCento) || !inteiro(passos.parte))
        return incompleto();
      const parte = ((d.percentual - 5) / 10) * passos.dezPorCento + passos.cincoPorCento;
      if (
        passos.dezPorCento !== d.total / 10 ||
        passos.cincoPorCento !== d.total / 20 ||
        passos.parte !== parte
      )
        return processoIncorreto(
          'Confira as partes de 10% e 5% e sua soma para formar a porcentagem pedida.',
        );
    }
  } else if (tarefa.tipo === 'proporcao') {
    esperado = (d.itens / d.grupos) * d.alvo;
    if (estrategia === 'valor-unitário') {
      if (!inteiro(passos.porModulo) || !inteiro(passos.total)) return incompleto();
      if (passos.porModulo !== d.itens / d.grupos || passos.total !== passos.porModulo * d.alvo)
        return processoIncorreto('Confira as peças por módulo e depois multiplique pelo número de módulos.');
    } else {
      if (!inteiro(passos.produto) || !inteiro(passos.divisor) || !inteiro(passos.total)) return incompleto();
      if (
        passos.produto !== d.itens * d.alvo ||
        passos.divisor !== d.grupos ||
        passos.total * passos.divisor !== passos.produto
      )
        return processoIncorreto(
          'Confira o produto das quantidades e a divisão pelo número inicial de módulos.',
        );
    }
  } else {
    esperado = (d.igualdade - d.termo) / d.coeficiente;
    if (estrategia === 'operações-inversas') {
      if (!inteiro(passos.subtracao) || !inteiro(passos.valorX)) return incompleto();
      if (passos.subtracao !== d.igualdade - d.termo || passos.valorX * d.coeficiente !== passos.subtracao)
        return processoIncorreto('Retire o termo adicionado e confira a divisão pelo coeficiente.');
    } else {
      if (!inteiro(passos.valorX) || !inteiro(passos.ladoEsquerdo)) return incompleto();
      if (
        passos.valorX * d.coeficiente + d.termo !== passos.ladoEsquerdo ||
        passos.ladoEsquerdo !== d.igualdade
      )
        return processoIncorreto('Substitua x na expressão e confira se os dois lados são iguais.');
    }
  }
  // O valor construído deve coincidir com o processo, mesmo quando a resposta final é correta.
  const valorDaEstrategia =
    tarefa.tipo === 'algebra' ? passos.valorX : tarefa.tipo === 'percentual' ? passos.parte : passos.total;
  if (valorDaEstrategia !== esperado)
    return processoIncorreto('Confira se o último passo representa a quantidade pedida.');
  return resposta === esperado
    ? concluida()
    : resultadoIncorreto(
        'O resultado final não corresponde aos passos apresentados. Confira a quantidade pedida.',
      );
}

// A figura reproduz o enunciado sem exibir a quantidade a calcular.
export function desenharMalha(tarefa, container) {
  container.replaceChildren();
  container.hidden = tarefa.tipo !== 'malha';
  if (container.hidden) return;
  const { colunas, linhas } = tarefa.dados;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `-0.1 -0.1 ${colunas + 0.2} ${linhas + 0.2}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `Painel com ${linhas} linhas e ${colunas} colunas de quadrados que compartilham lados`,
  );
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '180');
  for (let y = 0; y < linhas; y++)
    for (let x = 0; x < colunas; x++) {
      const cell = document.createElementNS(svg.namespaceURI, 'rect');
      for (const [k, v] of Object.entries({
        x,
        y,
        width: 1,
        height: 1,
        fill: (x + y) % 2 ? '#eef4ff' : '#ffffff',
        stroke: '#173b84',
        'stroke-width': 0.06,
      }))
        cell.setAttribute(k, String(v));
      svg.append(cell);
    }
  container.append(svg);
}
