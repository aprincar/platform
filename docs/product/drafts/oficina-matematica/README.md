# Oficina de Matemática — protótipo para revisão da etapa 41

**Rascunho privado de 8 a 10 anos.** Todas as propostas aguardam revisão independente. A indicação de ano é uma hipótese de trabalho. Nenhum vínculo curricular ou cobertura da BNCC foi aprovado. Um candidato de jogo é gerado a partir destes arquivos (`npm run build:journeys -w aprincar-games-official`), mas só entra no catálogo com parecer ligado ao hash exato, conforme [validation/review](../../../../validation/review/README.md). A prévia em si não integra o catálogo nem o App, não registra eventos, histórico, proficiência ou recompensas e não pede dados pessoais. Os problemas não envolvem dinheiro nem compras reais.

## Situações e estratégias

A coleção inicial de cinco situações continua disponível em `desafios.mjs`, com os mesmos identificadores, ordem e contrato `avaliar(id, tentativa)` usados na jornada de validação. A coleção inclui exposição de plantas, equipes, frações e decimais, sequências e igualdade. A prévia confere o processo e o resultado juntos nesses cinco casos.

O módulo separado `percursos.mjs` propõe quatro contextos por ano. Cada um tem duas variações de quantidades e dois caminhos estruturados. São 24 situações novas e 48 percursos verificáveis. Cada variação registra `privado: true` e `revisao: 'pendente'`. As referências candidatas permanecem no [Plano Diretor](../../APRINCAR_PLANO_DIRETOR_2_A_14.md), etapa 41.

| Ano proposto | Contexto                   | Caminhos para comparar                                              |
| ------------ | -------------------------- | ------------------------------------------------------------------- |
| 3º           | Mudas na feira de ciências | Reunir as entregas ou separar as mudas do jardim primeiro           |
| 3º           | Painel de sementes         | Descontar os espaços livres ou contar fileiras e completar a última |
| 3º           | Kits de pedras coloridas   | Encontrar um múltiplo ou separar as sobras                          |
| 3º           | A trilha que encurta       | Descobrir o próximo valor ou calcular a queda de dois passos        |
| 4º           | Roteiros do parque         | Agrupar as combinações por trilha ou por oficina                    |
| 4º           | Mural de azulejos          | Separar as dezenas ou dobrar metade do mural                        |
| 4º           | Marcas na ciclovia         | Medir um oitavo ou dividir ao meio três vezes                       |
| 4º           | Bibliotecas de sala        | Repartir antes dos empréstimos ou descontar os empréstimos do total |
| 5º           | A fita de medição          | Avançar a partir do início ou recuar a partir do fim                |
| 5º           | Histórias para ouvir       | Dividir ao meio duas vezes ou separar em blocos                     |
| 5º           | A balança da oficina       | Tirar a mesma massa ou dividir os dois lados da igualdade           |
| 5º           | O mapa da horta            | Calcular a área ocupada ou partir da porcentagem livre              |

A escolha é livre. Cada proposta sugere um conhecimento prévio, sem usar esse dado para bloquear a atividade. Na ciclovia e na fita, a reta tem uma descrição textual dos extremos, da divisão e da marca. Depois do acerto, a prévia convida a comparar caminhos, testar o outro e aplicar a ideia em uma situação aberta, por exemplo com papel dobrado. A conversa e a transferência para outra situação não recebem nota. Mudar os números limpa a tentativa.

## O que o avaliador verifica

`avaliarPercurso(id, { estrategia, passos })` verifica os passos antes de pedir o resultado. Quando esses passos conferem, retorna `etapa: 'planejada'` e `resposta: null`. Uma nova chamada com `resposta` verifica novamente o processo e depois o resultado. Somente o acerto dos dois libera a comparação. Uma dica específica distingue o erro de processo do erro de resultado.

Em ambas as coleções, `resposta` vale `true` para o acerto, `false` para um erro verificável e `null` quando faltam dados, a situação é desconhecida ou a estratégia não está modelada. Uma solução aberta pode ser explicada fora da interface. Nenhuma tentativa executa código do usuário. As respostas decimais aceitam vírgula ou ponto e até seis casas, com comparação exata por inteiros. A coleção inicial trata a fração de uma unidade. A fita inclui medidas maiores que um metro.

## Verificação local

Na raiz do repositório, com as dependências instaladas, execute os testes seriados. O teste de navegador abre um servidor temporário restrito a arquivos da prévia e fontes locais em `127.0.0.1`.

```sh
pasta=docs/product/drafts/oficina-matematica
node --test --test-concurrency=1 "$pasta/desafios.test.mjs" "$pasta/percursos.test.mjs"
node --test --test-concurrency=1 "$pasta/preview.browser.test.mjs"
APRINCAR_PREVIEW_BROWSER=webkit node --test --test-concurrency=1 "$pasta/preview.browser.test.mjs"
```

O modo padrão usa Chromium com sandbox e aceita `PLAYWRIGHT_EXECUTABLE_PATH` para indicar o Chrome local. Para registrar as telas, defina `APRINCAR_PREVIEW_SCREENSHOTS` com um diretório de saída distinto por navegador. Os testes unitários confrontam os caminhos com valores de referência separados em `gabaritos.fixture.mjs`, incluindo processo errado com resposta certa, resultado errado com processo certo, valores negativos, campos ausentes e entradas inconclusivas. A prévia não importa os gabaritos de teste.

Para explorar manualmente, sirva a raiz do repositório via HTTP apenas na interface de loopback e abra `docs/product/drafts/oficina-matematica/preview.html`. A página só usa arquivos locais. Ela não implementa instalação, recarga offline por cache próprio, áudio ou adaptação de dificuldade.

## Parecer antes de integração

Um docente independente de anos iniciais deve conferir enunciados, soluções, alternativas, ambiguidades, pertinência ao ano e prontidão, feedback não punitivo, linguagem inclusiva, materiais concretos e possíveis relações curriculares. Registrar autor, revisor distinto, data, versão ou hash, decisões e alterações exigidas. Qualquer mudança no conteúdo invalida o parecer anterior. Ainda faltam validação pedagógica, avaliação com usuários, leitor de tela, dispositivos físicos e operação offline instalada. A publicação depende desses resultados e de autorização. Este protótipo não conclui a etapa 41.
