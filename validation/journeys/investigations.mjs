// Original, synthetic cases for the private review file. Year levels are proposals.
import { atividades, conferirEscolha } from '../../docs/product/drafts/laboratorio-leitura/atividades.mjs';

const prerequisites = {
  6: 'Localizar uma informação e distinguir a voz de quem escreveu.',
  7: 'Comparar informações e reconhecer a quem cada afirmação é atribuída.',
  8: 'Relacionar uma conclusão aos dados disponíveis e identificar o que falta.',
  9: 'Examinar explicações alternativas e verificar se as comparações são justas.',
};

const startingPoints = {
  'comparar-relatos': 'Faça dois cartões com as consultas. Troque um dos totais e reescreva a conclusão.',
  'afirmacao-opiniao':
    'Escreva duas frases sobre um clube imaginário. Peça a alguém que identifique qual delas expressa sua opinião.',
  'convite-publico':
    'Desenhe outro cartaz para a mesma ideia. Troque o convite por uma pergunta e compare o efeito.',
  'hipotese-investigacao':
    'Desenhe uma tabela vazia para uma nova comparação. Identifique o que mudaria e o que ficaria igual.',
  'dados-biblioteca':
    'Desenhe as quatro barras em papel. Sugira um título que deixe clara a unidade contada.',
};

const source = (origem, texto) => ({ origem: origem + ' • fonte simulada', texto });
function loans(name, values) {
  return {
    ...source(
      name,
      'Empréstimos por semana. ' + values.map((n, i) => 'Semana ' + (i + 1) + ' = ' + n).join(', ') + '.',
    ),
    emprestimos: values,
  };
}

function proposal(
  ano,
  tema,
  contexto,
  fontes,
  pergunta,
  options,
  respostaEstruturada,
  justificativa,
  rubrica,
  limites,
  transferencia,
) {
  const { tipo } = atividades.find((task) => task.id === tema);
  const indexed = (items) => items.map((item, i) => ({ id: 'abc'[i], ...item }));
  return {
    id: tema + '-' + ano,
    faixa: '11–14',
    ano,
    tema,
    tipo,
    contexto,
    fontes: indexed(fontes),
    pergunta,
    opcoes: indexed(options.map((texto) => ({ texto }))),
    respostaEstruturada,
    justificativa,
    rubrica,
    limites,
    transferencia,
  };
}

const variants = [
  proposal(
    7,
    'comparar-relatos',
    'Dois relatos sobre a mesma sessão de cinema de uma escola imaginária.',
    [
      source('Boletim do Pontal', 'A sala recebeu 32 pessoas. Dezoito responderam ao questionário na saída.'),
      source('Jornal do Pontal', 'Doze das 18 respostas pedem outra sessão de animação.'),
    ],
    'Qual manchete respeita o alcance das entrevistas?',
    [
      'Toda a sala quer mais animação.',
      'Só 18 pessoas assistiram ao filme.',
      'A maioria de quem respondeu pediu outra animação.',
    ],
    'c',
    'Relacione o público da sessão e o grupo que respondeu. O que não sabemos sobre os demais?',
    [
      'Identifica 32 presentes e 18 respostas.',
      'Justifica a maioria de 12 em 18.',
      'Evita atribuir opinião a quem não respondeu.',
    ],
    'O questionário foi voluntário e não cobre toda a sala.',
    'Faça uma versão do boletim em duas frases. Separe o público e os participantes da consulta.',
  ),
  proposal(
    8,
    'comparar-relatos',
    'Dois jornais imaginaram títulos para o mesmo levantamento de viagens ao parque.',
    [
      source(
        'Jornal do Lago',
        '“Mais viagens de bicicleta!” Em abril, 24 das 80 viagens registradas foram de bicicleta.',
      ),
      source(
        'Arquivo do Lago',
        'Em março, foram 20 viagens de bicicleta em 50 registros. Cada ida conta uma vez.',
      ),
    ],
    'O que mudou de março para abril?',
    [
      'A participação das bicicletas subiu para 40%.',
      'O total de viagens de bicicleta subiu, mas a proporção caiu.',
      'Quatro pessoas começaram a pedalar.',
    ],
    'b',
    'Compare as duas proporções e explique por que o título pode causar leituras diferentes.',
    [
      'Distingue viagens de pessoas.',
      'Calcula 40% em março e 30% em abril ou compara as frações.',
      'Explica o aumento de quatro viagens mesmo com a queda da proporção.',
    ],
    'Não sabemos se as mesmas pessoas fizeram várias viagens.',
    'Escreva dois títulos, um com o total e outro com a proporção. Leia os dois em voz alta.',
  ),
  proposal(
    9,
    'comparar-relatos',
    'Uma redação precisa comparar relatos sobre a frequência de uso de uma sala fictícia.',
    [
      source('Painel da sala Sul', 'Em maio, registramos 90 entradas em 15 dias de abertura.'),
      source(
        'Informe da sala Sul',
        'Em junho, um novo mural atraiu mais visitantes! Registramos 108 entradas em 18 dias de abertura.',
      ),
    ],
    'Qual revisão editorial é sustentada pelos registros?',
    [
      'Houve seis entradas por dia aberto em média nos dois meses.',
      'O mural fez 18 pessoas novas visitarem a sala.',
      'O número de entradas foi igual todos os dias.',
    ],
    'a',
    'Confira a comparação por dia e proponha outra explicação para a diferença dos totais.',
    [
      'Usa 90 ÷ 15 e 108 ÷ 18.',
      'Diferencia média de contagem diária e entradas de pessoas.',
      'Considera a duração de abertura antes de atribuir efeito ao mural.',
    ],
    'Os registros mensais não mostram a distribuição diária nem a motivação das visitas.',
    'Desenhe duas sequências de três dias com a mesma média e valores diários diferentes.',
  ),

  proposal(
    7,
    'afirmacao-opiniao',
    'Uma nota de rádio imaginária combina uma contagem e uma avaliação.',
    [
      source(
        'Rádio Pipa',
        'A exposição tem vinte desenhos. Segundo a locutora, a parede azul ficou mais acolhedora.',
      ),
    ],
    'Qual afirmação exige saber o que alguém considera acolhedor?',
    [
      'A parede azul ficou mais acolhedora.',
      'A exposição tem vinte desenhos.',
      'A nota atribui uma opinião à locutora.',
    ],
    'a',
    'Diferencie o julgamento da locutora e o fato de a nota citar essa opinião.',
    [
      'Localiza a expressão “mais acolhedora”.',
      'Distingue registrar uma fala de concordar com ela.',
      'Indica como conferir a quantidade de desenhos.',
    ],
    'Uma opinião citada continua sendo um ponto de vista.',
    'Transforme a fala em uma legenda de exposição que deixe a autoria da opinião clara.',
  ),
  proposal(
    8,
    'afirmacao-opiniao',
    'Uma coluna de opinião comenta um horário de leitura fictício.',
    [
      source(
        'Quadro de horários',
        'A sala passou a abrir às 8h em vez de às 9h. O fechamento continua às 17h.',
      ),
      source('Coluna do Grêmio', '“Ganhamos a melhor hora do dia para ler”, diz a colunista.'),
    ],
    'Qual formulação distingue o registro da avaliação pessoal?',
    [
      'Todos agora leem por mais tempo.',
      'A melhor hora do dia começa às 8h.',
      'A abertura foi antecipada em uma hora e a colunista gostou da mudança.',
    ],
    'c',
    'Explique a diferença entre uma hora disponível e uma hora de leitura efetiva.',
    [
      'Reconstrói a mudança do horário.',
      'Atribui o julgamento a quem escreveu a coluna.',
      'Identifica a ausência de dados sobre leitura efetiva.',
    ],
    'Os horários não medem o uso do espaço.',
    'Divida uma folha em registro e opinião. Reescreva o caso como se outra colunista preferisse a tarde.',
  ),
  proposal(
    9,
    'afirmacao-opiniao',
    'Uma previsão é apresentada como certeza num editorial inventado.',
    [
      source(
        'Agenda da Praça',
        'A partir do próximo mês, haverá duas sessões de teatro aos domingos em vez de uma.',
      ),
      source(
        'Editorial da Praça',
        '“Dobrar o número de sessões é nossa melhor decisão. Certamente o público também dobrará.”',
      ),
    ],
    'Qual trecho é uma previsão que ainda precisa de observação?',
    [
      'O programa prevê duas sessões aos domingos.',
      'O público também dobrará.',
      'A mudança foi a melhor decisão.',
    ],
    'b',
    'Separe plano, julgamento e previsão. Que registro ajudaria a verificar a previsão depois?',
    [
      'Distingue o cronograma da presença efetiva.',
      'Identifica “melhor” como julgamento.',
      'Propõe comparar públicos em períodos equivalentes, indicando a unidade de contagem.',
    ],
    'A agenda por si só não garante ocupação das sessões.',
    'Escreva uma manchete condicional e outra que relate apenas o plano. Compare o grau de certeza.',
  ),

  proposal(
    7,
    'convite-publico',
    'Cartaz imaginário de uma campanha gratuita de troca de histórias.',
    [
      source(
        'Coletivo Roda',
        '“Que história cabe na sua tarde? Venha ouvir outras vozes na roda de sábado.”',
      ),
    ],
    'Que recurso aproxima a campanha de quem lê?',
    [
      'Uma lista de resultados de pesquisa.',
      'Uma pergunta dirigida a quem lê, seguida de convite.',
      'Uma promessa de prêmio pela participação.',
    ],
    'b',
    'Mostre onde o cartaz conversa com o público e diga qual informação prática ainda falta.',
    [
      'Identifica a pergunta direta.',
      'Reconhece o convite expresso por “Venha”.',
      'Sugere uma informação ausente, como o horário ou a acessibilidade.',
    ],
    'O cartaz é inventado e não anuncia encontro real.',
    'Crie um convite de duas linhas para um encontro imaginário de ilustração sem usar perguntas.',
  ),
  proposal(
    8,
    'convite-publico',
    'Uma campanha fictícia tenta convencer a turma a reaproveitar papel.',
    [
      source('Faixa do Ateliê', '“Todo mundo já desenha no verso. Faça parte desse movimento!”'),
      source(
        'Caderno do Ateliê',
        'Na terça-feira, 18 dos 30 desenhos entregues usaram o verso de uma folha.',
      ),
    ],
    'Qual revisão evita generalizar o que o caderno mediu?',
    [
      'Na terça, 18 de 30 desenhos usaram o verso. Que tal experimentar?',
      'Todos os participantes reaproveitam papel todos os dias.',
      'Dezoito pessoas nunca usam papel novo.',
    ],
    'a',
    'Compare a expressão “todo mundo” e a contagem. O que se perde ao confundir desenhos com pessoas?',
    [
      'Identifica o apelo a pertencer a um grupo.',
      'Confronta a frase com a unidade e o período do registro.',
      'Mantém um convite sem presumir adesão total.',
    ],
    'Uma pessoa pode ter entregado mais de um desenho.',
    'Faça uma versão apenas informativa e outra persuasiva usando os mesmos números.',
  ),
  proposal(
    9,
    'convite-publico',
    'Um mural inventado defende a criação de uma área de leitura silenciosa.',
    [
      source('Cartaz do Corredor', '“Nove em cada dez querem silêncio. Vamos transformar todo o pátio!”'),
      source(
        'Ficha da consulta',
        'Nove de dez respostas numa caixa da sala de leitura pediram um canto silencioso. Não houve consulta nas outras áreas.',
      ),
    ],
    'Que alteração mantém o propósito e respeita os limites da consulta?',
    [
      'O pátio inteiro quer silêncio.',
      'O resultado prova que ninguém gosta de conversar.',
      'Na sala de leitura, nove das dez respostas pediram um canto silencioso. Vamos discutir onde criá-lo?',
    ],
    'c',
    'Analise como o local da consulta e a troca de “um canto” por “todo o pátio” alteram o argumento.',
    [
      'Identifica a seleção do público.',
      'Diferencia um espaço reservado de uma regra para todo o pátio.',
      'Propõe ouvir outros pontos de vista sem presumir o resultado.',
    ],
    'Não sabemos quem deixou respostas nem se houve repetição.',
    'Esboce um cartaz alternativo que apresente duas possibilidades de uso do espaço.',
  ),

  proposal(
    7,
    'hipotese-investigacao',
    'Registros fictícios de lançamentos de aviões de papel. Trabalhe só com os dados fornecidos.',
    [
      source(
        'Diário do Hangar',
        'O modelo de asa larga percorreu quatro metros. O de asa estreita percorreu dois metros.',
      ),
      source('Anotação da equipe', 'Cada avião foi lançado uma vez, por pessoas diferentes.'),
    ],
    'Que comparação ajudaria a investigar o efeito da largura das asas?',
    [
      'Perguntar qual modelo parece mais bonito.',
      'Mudar a largura e também o tipo de papel a cada tentativa.',
      'Comparar lançamentos repetidos, variando só a largura das asas.',
    ],
    'c',
    'Proponha uma hipótese sobre a distância e aponte uma condição que precisaria ficar igual.',
    [
      'Formula uma previsão sobre distância.',
      'Reconhece a diferença entre os lançadores como outra explicação.',
      'Propõe repetição e controle de uma condição relevante.',
    ],
    'Dois lançamentos não separam o efeito das asas do efeito do impulso.',
    'Monte em papel uma ficha de comparação para dois modelos de barco imaginários. Não realize lançamentos.',
  ),
  proposal(
    8,
    'hipotese-investigacao',
    'Uma equipe fictícia investiga por que o tempo de resolução de um labirinto mudou.',
    [
      source(
        'Registro do jogo',
        'Na primeira rodada, um labirinto sem setas levou 90 segundos. Na segunda, o mesmo desenho com setas levou 50 segundos.',
      ),
      source('Nota de observação', 'O mesmo grupo participou das duas rodadas, sempre nessa ordem.'),
    ],
    'Qual hipótese alternativa é compatível com os registros?',
    [
      'O grupo pode ter aprendido o caminho na primeira rodada.',
      'O tempo aumentou 40 segundos.',
      'Todas as pessoas precisam de setas para encontrar a saída.',
    ],
    'a',
    'Explique como separar o efeito das setas do efeito de já conhecer o desenho.',
    [
      'Cita a ordem das rodadas.',
      'Trata a familiaridade como uma possibilidade.',
      'Sugere uma comparação com ordens alternadas ou desenhos equivalentes.',
    ],
    'A diferença entre os tempos não identifica a causa.',
    'Faça uma grade de papel com duas ordens possíveis de apresentação. Diga o que cada comparação mostraria.',
  ),
  proposal(
    9,
    'hipotese-investigacao',
    'Uma equipe fictícia testa a hipótese de que uma nova legenda reduz o tempo de leitura de um mapa.',
    [
      source(
        'Rodada sem legenda nova',
        'Três tempos em segundos foram 40, 42 e 44. A tarefa era localizar quatro pontos.',
      ),
      source(
        'Rodada com legenda nova',
        'Três tempos em segundos foram 25, 28 e 31. A tarefa era localizar dois pontos.',
      ),
    ],
    'Qual alteração torna a próxima comparação mais informativa?',
    [
      'Comparar apenas o menor tempo de cada rodada.',
      'Usar tarefas equivalentes com o mesmo número de pontos e alternar a ordem das legendas.',
      'Adotar a nova legenda e deixar de medir o tempo.',
    ],
    'b',
    'Formule uma previsão testável e descreva que resultado, em condições comparáveis, faria você revê-la.',
    [
      'Relaciona a diferença de quatro e dois pontos ao tempo medido.',
      'Propõe controlar a complexidade da tarefa e observar repetições.',
      'Explicita um resultado que enfraqueceria sua hipótese.',
    ],
    'Os tempos não se referem ao mesmo volume de trabalho. Dividir pelo número de pontos também pode ocultar diferenças de dificuldade.',
    'Desenhe uma tabela para comparar dois mapas imaginários. Inclua o número de pontos, o tempo e uma coluna para erros.',
  ),

  proposal(
    7,
    'dados-biblioteca',
    'Uma biblioteca fictícia compara mudanças semanais no número de empréstimos.',
    [loans('Biblioteca da Serra', [18, 12, 20, 16])],
    'Entre quais semanas consecutivas ocorreu o maior aumento?',
    ['Da semana 1 para a 2.', 'Da semana 3 para a 4.', 'Da semana 2 para a 3.'],
    'c',
    'Use os valores da tabela e as barras para explicar o sentido da mudança.',
    [
      'Localiza 12 e 20 nas semanas corretas.',
      'Mostra o aumento de oito empréstimos.',
      'Diferencia crescimento de valor absoluto.',
    ],
    'As contagens não mostram por que houve variação.',
    'Desenhe uma sequência de quatro barras em que o maior aumento não termine na barra mais alta.',
  ),
  proposal(
    8,
    'dados-biblioteca',
    'Uma biblioteca imaginária abriu menos dias na última semana.',
    [
      loans('Biblioteca das Dunas', [10, 16, 20, 12]),
      source(
        'Calendário das Dunas',
        'A biblioteca abriu cinco dias em cada uma das três primeiras semanas e dois dias na quarta.',
      ),
    ],
    'Comparando as semanas 3 e 4, o que aconteceu com a média por dia aberto?',
    [
      'Caiu de 20 para 12.',
      'Subiu de quatro para seis empréstimos por dia aberto.',
      'Ficou em cinco empréstimos por dia aberto.',
    ],
    'b',
    'Reconcilie a barra menor da quarta semana com o número de dias de abertura.',
    [
      'Relaciona o calendário à tabela.',
      'Calcula 20 ÷ 5 e 12 ÷ 2.',
      'Distingue totais semanais e médias por dia aberto.',
    ],
    'Não há contagens por dia nem informação sobre o tempo de cada empréstimo.',
    'Desenhe as quatro barras usando a média por dia aberto e nomeie a nova unidade.',
  ),
  proposal(
    9,
    'dados-biblioteca',
    'O jornal de uma biblioteca imaginária atribui o aumento de empréstimos a uma exposição.',
    [
      loans('Biblioteca das Pontes', [20, 24, 28, 32]),
      source(
        'Jornal das Pontes',
        'A exposição começou na terceira semana. A manchete afirma que a mostra criou uma nova tendência de crescimento.',
      ),
    ],
    'Que observação limita a conclusão da manchete?',
    [
      'O crescimento de quatro empréstimos por semana já aparece antes da mostra.',
      'As duas primeiras semanas tiveram totais idênticos.',
      'A mostra é a única explicação possível para a quarta semana.',
    ],
    'a',
    'Descreva a tendência antes e depois da abertura. Que comparação ajudaria a avaliar outra explicação?',
    [
      'Identifica os três aumentos consecutivos de quatro.',
      'Distingue coincidência temporal de evidência de efeito.',
      'Propõe um período de comparação ou um indicador adicional.',
    ],
    'A série é curta e não permite medir o que ocorreria sem a mostra.',
    'Crie uma segunda série fictícia com uma mudança de tendência depois da segunda semana. Compare os desenhos.',
  ),
];

export const investigations = [
  ...atividades.map((task) => ({ ...task, ano: 6, tema: task.id, transferencia: startingPoints[task.id] })),
  ...variants,
].map((task) => ({ ...task, requisito: prerequisites[task.ano], privado: true, revisao: 'pendente' }));

// The checker receives only the closed choice. Documentary support and
// oral or paper reasoning remain for the independent reviewer.
export function checkChoice(id, choice) {
  const task = variants.find((item) => item.id === id);
  if (!task) return conferirEscolha(id, choice);
  const pending = { justificativa: 'não avaliada', avaliacaoFinal: 'pendente de revisão' };
  if (!task.opcoes.some((item) => item.id === choice)) return { ...pending, escolha: 'inconclusiva' };
  return {
    ...pending,
    escolha:
      choice === task.respostaEstruturada
        ? 'corresponde ao gabarito provisório'
        : 'não corresponde ao gabarito provisório',
  };
}
