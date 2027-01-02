# Revisão local das cinco jornadas

Este material é exclusivo para revisão por adultos. Execute na raiz do monorepo após `npm ci`.

```sh
node --test docs/product/drafts/*/*.test.mjs
node validation/journeys/build.mjs
node --test validation/journeys/*.test.mjs
```

Abra `dist/journeys/index.html` no navegador sem rede. O arquivo reúne os dados de revisão, os avaliadores originais, a marca e a fonte local licenciada. O comando imprime seu SHA-256. A prévia fica separada das compilações do App, Hub e Worker. Não inclua o arquivo em nenhum catálogo. Mantenha apenas dados fictícios durante os testes.

O teste requer Chromium com sandbox e WebKit. Se necessário, indique o executável Chrome em `PLAYWRIGHT_EXECUTABLE_PATH`. As variáveis opcionais `WEBKIT_LIBRARY_PATH` e `WEBKIT_PRELOAD` destinam-se a bibliotecas locais verificadas. As capturas ficam em `test-results/journeys`, ou no local definido por `JOURNEY_REPORT`. Use uma pasta externa ao Playwright para conservar as provas entre execuções.

| Faixa     | Material para o revisor                                                                        | Limite                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 2–3       | 12 cartões físicos e três propostas mediadas                                                   | O adulto opera a tela. Sons são imitados em família, sem clipes aprovados.                   |
| 4–5 e 6–7 | Dez trilhas, três contextos por trilha, 17 convites físicos                                    | Mediação presencial. Sem pontuação, narração aprovada ou prontidão inferida.                 |
| 8–10      | 29 situações matemáticas com duas estratégias, duas leituras, bilhete, trajetos e planificação | O gabarito cobre apenas os passos modelados. A produção aberta requer leitura humana.        |
| 11–14     | Seis temas com três conjuntos por ano proposto e 20 investigações de mídia                     | Rubricas e dados fictícios. A justificativa é oral ou em papel e exige revisão independente. |

O adulto seleciona o contexto e pode encerrar a qualquer momento. As observações ficam apenas na tela atual. Não há conta, acesso ao perfil, telemetria, certificado, gravação de voz, escrita de evidências ou integração com o SDK. Os testes verificam interação por toque emulado, teclado, recuperação, contraste das faces selecionadas, dimensões, bloqueio de APIs de armazenamento e ausência de pedidos HTTP. Eles não certificam aprendizagem, segurança de materiais físicos ou acessibilidade em dispositivo real.

As etapas 39–45 continuam abertas até completar as famílias e variantes do plano, a integração por prontidão, o áudio, as atividades de transferência, a homologação dos conteúdos e a validação de cada percurso. A disponibilidade deste arquivo não autoriza piloto com crianças.

### Oficina de 8 a 10 anos

A coleção inicial mantém suas cinco situações. As 24 situações adicionais ficam agrupadas por ano proposto, com escolha livre, duas variações por contexto e duas estratégias por variação. A revisão confere os passos antes de pedir o resultado. Voltar à estratégia mantém a tentativa enquanto a variação estiver aberta. Trocar o conjunto ou sair da atividade descarta os valores. As comparações e os convites fora da tela aparecem após conferir o raciocínio e o resultado. A indicação de ano aguarda avaliação.

No trajeto, a descrição acessível do mapa informa linhas, colunas, pontos de referência e barreiras; a posição atual é anunciada a cada movimento. Na planificação, cada casa tem uma descrição de linha e coluna, sem substituir a malha visual. Os testes verificam a descrição computada e o teclado nos navegadores; o uso com leitores de tela reais ainda requer validação independente.

Nas duas leituras, a posição das opções muda a cada abertura durante a mesma sessão. A resposta fechada remete ao texto. A justificativa é oral ou em papel e aguarda revisão humana. A prévia não avalia nem armazena essa produção.

### Projeto de mural

O material de 11 a 14 anos inclui três tarefas novas para cada ano proposto do 6º ao 9º. Construa um painel que satisfaça área e perímetro simultaneamente, represente uma faixa por frações equivalentes e decimal ou construa uma sequência de comandos e teste-a com cartões. O verificador local aceita rotações, verifica as duas medidas, compara proporções por operações inteiras e indica o primeiro comando inconsistente. Explicações fora da tela dependem de análise humana. A indicação de ano é proposta para revisão, sem equivalência curricular presumida.

### Investigação e revisão em dupla

O arquivo de revisão oferece cinco temas de leitura por ano proposto, do 6º ao 9º. O ponto de partida usa os cinco textos originais. Outras quinze situações sintéticas em `investigations.mjs` exploram atribuição de falas, amostras e proporções, apelos de campanha, hipóteses concorrentes e interpretação de dados. A escolha de ano é livre. Não há correspondência automática entre idade, ano e prontidão.

1. Escolha um caso e examine o contexto e a origem de cada fonte. Nos gráficos de empréstimos, a tabela fornece os mesmos valores das barras.
2. Marque ao menos uma fonte e escolha uma interpretação. O gabarito provisório responde apenas à escolha fechada. Uma escolha divergente também pode chegar à discussão.
3. Explique sua justificativa oralmente ou no papel, usando apenas os exemplos fictícios. Abra **Preparar revisão** para reunir a pergunta, o contexto, a escolha, os trechos selecionados e os limites. O material lembra que pode haver uma fonte não citada.
4. Outra pessoa pode ler ou ouvir a justificativa e marcar os critérios que gostaria de retomar. Cada ficha inclui uma transferência fora da tela. Mesmo com todos os critérios marcados, a avaliação final continua pendente. Não existe uma ação de aprovação.
5. **Rever a escolha** retorna à alternativa e descarta os pontos marcados. A troca de ano ou a saída descarta o trabalho daquela tela. As explicações não são digitadas, gravadas ou transmitidas. O protótipo não abre links, pesquisa pública ou chat.

A distribuição por ano, os contextos fictícios, as rubricas e os gabaritos são hipóteses para revisão docente e jurídica. Uma futura aplicação com estudantes requer autorização e protocolo próprios. Esta ficha não registra autoria ou pareceres e não integra o catálogo. O teste unitário `investigations.test.mjs` usa respostas de referência separadas do renderizador. Os testes de navegador cobrem todas as escolhas e o caminho de discussão com mais de uma fonte. Em ambientes com pouca memória, use `node --test --test-concurrency=1 validation/journeys/*.test.mjs` para executar os arquivos em série.

### Apoio e transferência em matemática e lógica

Em cada um dos seis temas, a pessoa revisora pode abrir **Apoio e atividade no papel** sem precisar acertar ou enviar uma resposta. Para cada tema há quatro propostas de complexidade, uma por ano sugerido. Os três conjuntos de dados de cada combinação usam a mesma proposta com valores ajustados. São 24 objetivos de transferência e 72 enunciados parametrizados. Mudar o conjunto atualiza os valores e fecha o apoio anterior.

| Tema             | 6º ano                       | 7º ano                     | 8º ano                          | 9º ano                                     |
| ---------------- | ---------------------------- | -------------------------- | ------------------------------- | ------------------------------------------ |
| Percentuais      | Grade de cem partes          | Partilha em quartos        | Reconstrução do todo            | Mudança da base de cálculo                 |
| Proporção        | Quantidade por grupo         | Tabela de razões           | Comparação de razões            | Parcela fixa e quebra de proporcionalidade |
| Igualdade        | Caixas e fichas              | Enunciado para a igualdade | Transformações equivalentes     | Variação do total e da incógnita           |
| Fração e decimal | Grade em centésimos          | Posição e distância        | Representações na mesma unidade | Frações sobre bases diferentes             |
| Programação      | Registro de estados          | Deslocamento equivalente   | Depuração de um comando         | Destinos iguais com percursos diferentes   |
| Malha            | Divisões internas e externas | Invariância por rotação    | Crescimento por coluna          | Regra geral de crescimento                 |

Na atividade principal, alternar estratégias preserva os campos preenchidos enquanto o mesmo conjunto estiver aberto. Trocar o conjunto ou sair descarta as tentativas. A discussão é oral ou em papel. O verificador considera somente as respostas estruturadas da atividade principal. Não infere desempenho a partir da abertura do apoio. A sequência proposta exige avaliação docente e observação de transferência em contexto autorizado.
