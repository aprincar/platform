// Rascunho interno: todos os textos, locais, instituições e dados abaixo são fictícios.
// Este módulo não grava respostas, não acessa rede e não avalia justificativas abertas.
export const atividades = [
  {
    id: 'comparar-relatos',
    faixa: '11–14',
    tipo: 'comparar textos',
    contexto:
      'Duas notas simuladas sobre um pátio imaginário. As pessoas entrevistadas não foram acompanhadas de um turno ao outro.',
    fontes: [
      {
        id: 'a',
        origem: 'Boletim fictício da Escola Horizonte, edição simulada A',
        texto:
          'Ao meio-dia, oito das 12 pessoas consultadas escolheram a área sombreada como lugar preferido do pátio.',
      },
      {
        id: 'b',
        origem: 'Diário fictício da Escola Horizonte, edição simulada B',
        texto:
          'No fim da tarde, seis das dez pessoas consultadas escolheram a área sombreada. A equipe do diário considera a sombra a melhor solução para todos.',
      },
    ],
    pergunta: 'Qual afirmação é sustentada pelas duas notas?',
    opcoes: [
      {
        id: 'a',
        texto: 'Em cada consulta, a sombra foi escolhida por mais da metade das pessoas consultadas.',
      },
      { id: 'b', texto: 'Todas as pessoas da escola preferem sombra.' },
      { id: 'c', texto: 'As mesmas pessoas responderam nas duas consultas.' },
    ],
    respostaEstruturada: 'a',
    justificativa:
      'Explique com números das duas notas e indique uma informação que não é possível concluir.',
    rubrica: [
      'Usa 8 de 12 e 6 de 10 como evidências.',
      'Reconhece que as consultas não representam necessariamente toda a escola.',
      'Distingue dados relatados da opinião da equipe e admite outras interpretações justificadas.',
    ],
    limites: 'As amostras são pequenas; não sabemos como foram escolhidas nem se há pessoas repetidas.',
  },
  {
    id: 'afirmacao-opiniao',
    faixa: '11–14',
    tipo: 'fato e opinião',
    contexto: 'Trecho criado para o exercício; não descreve um evento real.',
    fontes: [
      {
        id: 'a',
        origem: 'Jornal fictício Ponto de Encontro, nota simulada',
        texto:
          'O clube imaginário realizou três encontros em abril. Para a autora da nota, o encontro de sábado foi o mais interessante.',
      },
    ],
    pergunta: 'Qual trecho expressa uma avaliação da autora?',
    opcoes: [
      { id: 'a', texto: 'O clube realizou três encontros em abril.' },
      { id: 'b', texto: 'O encontro de sábado foi o mais interessante.' },
      { id: 'c', texto: 'A nota foi atribuída à autora do jornal.' },
    ],
    respostaEstruturada: 'b',
    justificativa:
      'Explique por que a expressão escolhida depende de um julgamento e como você poderia conferir a outra afirmação.',
    rubrica: [
      'Identifica o caráter avaliativo de “mais interessante”.',
      'Propõe uma forma proporcional de conferir a quantidade de encontros.',
      'Reconhece que um relato factual também pode estar errado e precisar de verificação.',
    ],
    limites: 'Classificar um enunciado como verificável não prova que ele ocorreu.',
  },
  {
    id: 'convite-publico',
    faixa: '11–14',
    tipo: 'anúncio não comercial',
    contexto: 'Cartaz de campanha comunitária imaginária, sem inscrição real ou coleta de dados.',
    fontes: [
      {
        id: 'a',
        origem: 'Cartaz fictício do coletivo Vila Clara',
        texto:
          'Vamos cuidar do jardim imaginário! Participe do mutirão simulado de sábado. Com mais pessoas, podemos dividir as tarefas.',
      },
    ],
    pergunta: 'Qual trecho procura incentivar a participação?',
    opcoes: [
      { id: 'a', texto: 'Participe do mutirão simulado de sábado.' },
      { id: 'b', texto: 'O cartaz tem origem fictícia.' },
      { id: 'c', texto: 'O texto usa palavras em português.' },
    ],
    respostaEstruturada: 'a',
    justificativa:
      'Identifique uma escolha de linguagem do cartaz e explique que informação você pediria antes de participar de uma atividade real.',
    rubrica: [
      'Localiza o convite e comenta seu efeito persuasivo.',
      'Sugere informação relevante, como organização, local, acessibilidade ou segurança.',
      'Não presume intenção enganosa apenas por haver persuasão.',
    ],
    limites: 'O cartaz é não comercial e não direciona a um cadastro, link ou compra.',
  },
  {
    id: 'hipotese-investigacao',
    faixa: '11–14',
    tipo: 'hipótese e investigação',
    contexto:
      'Observação de um experimento imaginário com duas plantas de papel; nenhuma experiência com seres vivos é solicitada.',
    fontes: [
      {
        id: 'a',
        origem: 'Caderno fictício de laboratório, registro simulado',
        texto:
          'Duas plantas de papel de mesmo tamanho receberam quantidades diferentes de água colorida. A que recebeu mais água ficou com uma mancha maior. Foi feita uma única tentativa.',
      },
    ],
    pergunta: 'Qual pergunta ajudaria a investigar se a quantidade de água influencia o tamanho da mancha?',
    opcoes: [
      { id: 'a', texto: 'O resultado se repete com papéis iguais e quantidades medidas de água?' },
      { id: 'b', texto: 'Qual foi a cor favorita de quem fez a experiência?' },
      { id: 'c', texto: 'É possível afirmar a causa sem repetir ou medir?' },
    ],
    respostaEstruturada: 'a',
    justificativa: 'Proponha uma hipótese e explique uma condição que você manteria igual para compará-la.',
    rubrica: [
      'Formula uma hipótese testável sem apresentá-la como fato.',
      'Distingue a observação única de uma explicação causal.',
      'Sugere medida ou repetição e uma condição controlada, aceitando alternativas coerentes.',
    ],
    limites:
      'Uma tentativa não prova causa; o material é hipotético e não incentiva experimento sem acompanhamento apropriado.',
  },
  {
    id: 'dados-biblioteca',
    faixa: '11–14',
    tipo: 'interpretar dados',
    contexto:
      'Dados inteiramente sintéticos de empréstimos em uma biblioteca imaginária; contagens de empréstimos, não de pessoas.',
    fontes: [
      {
        id: 'a',
        origem: 'Tabela fictícia Biblioteca da Praça, exemplo simulado',
        texto: 'Empréstimos por semana: semana 1 = 12; semana 2 = 15; semana 3 = 9; semana 4 = 15.',
      },
    ],
    pergunta: 'Qual afirmação corresponde à tabela?',
    opcoes: [
      { id: 'a', texto: 'A semana 3 teve mais empréstimos que a semana 2.' },
      { id: 'b', texto: 'As semanas 2 e 4 tiveram a mesma quantidade de empréstimos.' },
      { id: 'c', texto: 'Houve 15 pessoas diferentes na semana 4.' },
    ],
    respostaEstruturada: 'b',
    justificativa: 'Mostre os dados usados e descreva algo que a tabela não permite saber.',
    rubrica: [
      'Compara as contagens 15 e 15.',
      'Distingue empréstimos de pessoas e evita inferir causa ou identidade.',
      'Aceita outras limitações sustentadas pelos dados.',
    ],
    limites: 'A tabela não informa número de pessoas, motivos ou dados individuais.',
  },
];

// A checagem restringe-se à escolha fechada, separada da resposta construída.
// Não retém nem interpreta a justificativa; nenhuma resposta é convertida em nota.
export function conferirEscolha(id, escolha) {
  const atividade = atividades.find((item) => item.id === id);
  if (!atividade || typeof escolha !== 'string' || !atividade.opcoes.some((opcao) => opcao.id === escolha)) {
    return { escolha: 'inconclusiva', justificativa: 'não avaliada', avaliacaoFinal: 'pendente de revisão' };
  }
  return {
    escolha:
      escolha === atividade.respostaEstruturada
        ? 'corresponde ao gabarito provisório'
        : 'não corresponde ao gabarito provisório',
    justificativa: 'não avaliada',
    avaliacaoFinal: 'pendente de revisão',
  };
}
