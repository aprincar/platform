// Supplemental, ungraded prompts for the review file and the gated lab.
// Three data sets share each goal. A change of numbers is not a new goal.
const prompts = {
  percentual: [
    [
      'Representar uma porcentagem em uma grade de cem partes.',
      (d) =>
        `Desenhe uma grade de cem quadrinhos para um painel de ${d.total} peças. Marque ${d.percentual}% para o título. Quantas peças representa cada quadrinho?`,
      'Relacione os quadrinhos marcados ao número de peças reservado.',
    ],
    [
      'Relacionar 25% à quarta parte de uma quantidade.',
      (d) =>
        `Um arquivo tem ${d.total} fotografias fictícias. Separe no papel um quarto para uma mostra. Divida o restante igualmente entre três álbuns. O que você percebe?`,
      'Compare uma das partes finais com a parte separada no início.',
    ],
    [
      'Relacionar uma porcentagem entre 30% e 40% a uma parte do total.',
      (d) =>
        `Uma biblioteca inventada separou ${(d.total * d.percentual) / 100} livros de poesia. Isso representa ${d.percentual}% da coleção. Desenhe uma barra e reconstrua o total.`,
      'Confira sua estimativa calculando a porcentagem do total encontrado.',
    ],
    [
      'Distinguir a base de cálculo da parte que restou.',
      (d) =>
        `Um painel tem ${d.total} peças. Reserve ${d.percentual}% para a imagem e metade do restante para o texto. Uma pessoa somou as duas porcentagens. Explique o que mudaria no desenho.`,
      'Mostre no esquema a que conjunto se refere cada metade.',
    ],
  ],
  proporcao: [
    [
      'Descobrir a quantidade por grupo quando os grupos são iguais.',
      (d) =>
        `Represente ${d.itens} fichas em ${d.grupos} envelopes iguais. Desenhe mais dois envelopes com a mesma quantidade. De quantas fichas novas precisa?`,
      'Mostre a unidade que se repete.',
    ],
    [
      'Construir uma tabela de quantidades proporcionais.',
      (d) =>
        `Em uma história, ${d.grupos} páginas têm ${d.itens} quadros ao todo, com a mesma quantidade em cada página. Faça uma tabela para uma, duas e ${d.alvo} páginas.`,
      'Explique como a mesma razão aparece nas três linhas.',
    ],
    [
      'Comparar duas razões usando uma unidade comum.',
      (d) =>
        `O primeiro mosaico tem ${d.itens} peças em ${d.grupos} faixas iguais. O segundo tem ${d.itens * 2 + d.grupos * 2} peças em ${d.grupos * 2} faixas iguais. Qual usa mais peças por faixa?`,
      'Compare as faixas em vez de comparar apenas os totais.',
    ],
    [
      'Reconhecer quando uma parcela fixa impede a proporcionalidade direta.',
      (d) =>
        `Em ${d.grupos} páginas iguais cabem ${d.itens} fotos. Uma capa acrescenta duas fotos por álbum. Represente o álbum com ${d.grupos} páginas e outro com o dobro de páginas. O total de fotos dobrou?`,
      'Explique o papel da capa no cálculo e faça uma previsão para outro tamanho.',
    ],
  ],
  algebra: [
    [
      'Desfazer uma adição e depois repartir em grupos iguais.',
      (d) =>
        `Desenhe ${d.coeficiente} caixas com a mesma quantidade de fichas e ${d.termo} fichas soltas. São ${d.igualdade} fichas. Use o desenho para descobrir quantas estão em cada caixa.`,
      'Confira o total juntando os grupos e as fichas soltas.',
    ],
    [
      'Representar partes iguais por uma incógnita.',
      (d) =>
        `Crie uma história de uma coleção para a igualdade ${d.coeficiente} × x + ${d.termo} = ${d.igualdade}. Desenhe o que representa x e peça que outra pessoa recupere a igualdade.`,
      'Compare o significado de cada número nas duas representações.',
    ],
    [
      'Manter uma igualdade ao alterar os dois lados.',
      (d) =>
        `Um cartaz tem ${d.coeficiente} linhas iguais e um título com ${d.termo} palavras. São ${d.igualdade} palavras ao todo. Se o título e o total ganharem três palavras, o tamanho de cada linha muda?`,
      'Mostre duas igualdades e compare o valor da incógnita.',
    ],
    [
      'Prever como uma mudança no total afeta a incógnita.',
      (d) =>
        `Distribua ${d.igualdade} pontos de um desenho entre ${d.coeficiente} regiões iguais e uma legenda com ${d.termo} pontos. Crie um novo total para aumentar cada região em duas unidades sem mexer na legenda.`,
      'Formule uma regra para qualquer aumento por região e teste-a.',
    ],
  ],
  fracao: [
    [
      'Representar quartos e centésimos da mesma unidade.',
      (d) =>
        `Faça uma grade de cem partes para uma praça imaginária. Pinte ${d.numerador}/${d.denominador} da grade como jardim e reserve ${d.corte} dessas partes para um caminho. Represente a área de jardim que sobrou.`,
      'Indique a parte restante em centésimos e em decimal.',
    ],
    [
      'Usar centésimos para comparar frações e decimais.',
      (d) =>
        `Desenhe uma barra para um percurso de um quilômetro. Uma turma percorreu ${d.numerador}/${d.denominador} dele e voltou ${d.decimal} km pelo mesmo caminho. Marque a posição final.`,
      'Explique por que a distância percorrida é diferente da posição final.',
    ],
    [
      'Converter fração e decimal para uma unidade comum antes de comparar.',
      (d) =>
        `Uma animação de cem quadros tem uma seção de ${d.numerador}/${d.denominador} do total. Compare retirar ${d.decimal} da animação inteira e retirar ${d.corte} quadros dessa seção. Os dois cortes têm o mesmo tamanho?`,
      'Identifique o todo de referência em cada descrição e confira na grade.',
    ],
    [
      'Distinguir uma fração do todo de uma fração de outra parte.',
      (d) =>
        `Um jardim ocupa ${d.numerador}/${d.denominador} de uma praça. Compare dois desenhos com caminhos que ocupam ${d.decimal} da praça ou ${d.decimal} apenas do jardim. Qual caminho ocupa mais área?`,
      'Explique por que a mesma representação decimal pode indicar áreas diferentes.',
    ],
  ],
  programa: [
    [
      'Seguir instruções na ordem, anotando o estado após cada comando.',
      (d) =>
        `Desenhe um elevador fictício no andar ${d.inicio}. Faça cartões para subir ${d.avanco} andares e descer ${d.volta}. Repita a dupla ${d.vezes} vezes e marque as paradas.`,
      'Confira o andar final e uma parada intermediária com outra pessoa.',
    ],
    [
      'Substituir um par de comandos por um deslocamento equivalente.',
      (d) =>
        `Um marcador começa na página ${d.inicio}. Ele avança ${d.avanco} páginas e volta ${d.volta}, repetindo a dupla ${d.vezes} vezes. Escreva uma instrução curta com o mesmo destino.`,
      'Mostre uma página intermediária que o comando curto pode omitir.',
    ],
    [
      'Rastrear uma repetição e localizar a primeira diferença entre programas.',
      (d) =>
        `Desenhe um marcador na coluna ${d.inicio}. Avance ${d.avanco} e recue ${d.volta} por ${d.vezes} rodadas. Em outra cópia, omita o segundo recuo. Em que ponto os registros divergem?`,
      'Registre o primeiro erro e mostre se a diferença permanece até o fim.',
    ],
    [
      'Testar se programas com o mesmo destino também visitam os mesmos pontos.',
      (d) =>
        `Em uma reta sem limites, comece em ${d.inicio}. Compare avançar ${d.avanco} e voltar ${d.volta} com inverter a ordem desses dois comandos. Repita cada programa ${d.vezes} vezes. Marque inclusive as posições negativas.`,
      'Compare a posição final e os extremos visitados. Generalize para outra quantidade de repetições.',
    ],
  ],
  malha: [
    [
      'Distinguir a borda externa das divisões internas.',
      (d) =>
        `Desenhe ${d.linhas} fileiras de ${d.colunas} canteiros quadrados. Marque as cercas externas com traço contínuo e as internas com traço pontilhado. Quantos trechos há de cada tipo?`,
      'Explique por que uma divisão comum é contada apenas uma vez.',
    ],
    [
      'Separar as linhas horizontais das verticais em uma malha.',
      (d) =>
        `Represente um vitral de ${d.linhas} por ${d.colunas} quadrados. Gire o papel um quarto de volta. Faça uma tabela dos trechos horizontais e verticais nas duas posições.`,
      'Compare o que muda com o que permanece constante.',
    ],
    [
      'Identificar quais lados se repetem ao acrescentar uma coluna.',
      (d) =>
        `Um mapa de ${d.linhas} por ${d.colunas} quadras ganha uma coluna. Antes de redesenhar, preveja quantos segmentos de rua novos serão necessários.`,
      'Confira a previsão marcando somente os segmentos novos.',
    ],
    [
      'Comparar a variação do contorno e das divisões internas.',
      (d) =>
        `Desenhe uma estante de ${d.linhas} por ${d.colunas} nichos quadrados. Compare acrescentar uma fileira e acrescentar uma coluna. Qual opção exige mais trechos de suporte?`,
      'Proponha uma regra para outras dimensões e examine o caso de uma estante quadrada.',
    ],
  ],
};

export function transferFor(task) {
  const [support, describe, discuss] = prompts[task.tipo][task.anoProposto - 6];
  return { support, prompt: describe(task.dados), discuss };
}
