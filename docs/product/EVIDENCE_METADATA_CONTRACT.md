# Metadados de eventos — recorte estrutural para revisão

Este recorte documenta os campos produzidos pelo código dos 14 jogos oficiais na base `6f6f240`, pelo legado `origin/develop` (`1.1.1`) e pelo código histórico `d930406` (`1.1.0`). Os bundles locais `1.1.2` a `1.1.6` derivam da mesma família de fontes. A presença de um campo não é aprovação curricular, parecer de privacidade ou prova de aprendizagem.

| Jogo                                          | Campos além do envelope comum                                                                                                                                                                                                       |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conte os Bichos                               | `selected`, `target`, `sourceX`, `assessment`, `interactionCoverage`, `countedAnimals`, `totalAnimals`, `runningTotalProvided`, `relation`, `firstCount`, `secondCount`, `scaffold`, `accessibleTotalsProvided`, `matchingObserved` |
| Cesta de Frutas                               | `selected`, `target`, `operation`, `startCount`, `change`                                                                                                                                                                           |
| Torre de Blocos                               | `selected`, `target`                                                                                                                                                                                                                |
| Mundo das Cores                               | `selected`, `target`, `interaction`                                                                                                                                                                                                 |
| Trem dos Padrões                              | `assessment`, `selected`, `target`, `interaction`, `patternLength`, `scaffold`                                                                                                                                                      |
| Caça às Letras                                | `selected`, `target`, `sourceX` pela cena comum                                                                                                                                                                                     |
| Ateliê de Letras                              | `handwriting` (resumo de cinco métricas), `symbol`, `guideAlpha`                                                                                                                                                                    |
| Pintura Livre                                 | `creative`, `strokeCount`                                                                                                                                                                                                           |
| Memória dos Bichos                            | `moves`, `pairs`, `memoryMismatch`                                                                                                                                                                                                  |
| Pintura por Cores                             | `correctRegions`, `totalRegions`, `paintedRegions`                                                                                                                                                                                  |
| Caminhos, Letras de Forma, Oficina de Cursiva | `traceKey`, `coverage`, `threshold`, `tolerance`                                                                                                                                                                                    |
| Formas no Espaço 3D                           | `level`, `selected`, `target`                                                                                                                                                                                                       |

A cena comum também envia `level`, `retry` e `visualCueShown`. Os dados de alfabetização ainda em rascunho usam `targetId`, `catalogVersion` e `mechanic`; eles não estão aprovados para publicação. `sourceX` é a posição gráfica de um alvo gerada pela cena, não uma amostra do dedo: por minimização, novos eventos a descartam no host. Eventos antigos não são alterados. O hash interno usado para idempotência continua a refletir o pedido recebido; o host não o usa como avaliação.

O gate estrutural recusa chaves desconhecidas, nomes explícitos, arrays, objetos aninhados não previstos e números não finitos. `handwriting` é aceito somente como objeto de `recognized` e métricas `confidence`, `shape`, `coverage`, `structure` entre 0 e 1; traços permanecem temporários na chamada da capacidade. A validação estrutural e a minimização para gravação são operações distintas. O host calcula a assinatura de idempotência a partir da solicitação original antes de gravar os metadados filtrados. O filtro nunca é aplicado em massa ao histórico.

## Traçados e entradas inconclusivas

As quatro atividades de escrita enviam `metadata.assessment` com os valores `matched`, `retry` ou `inconclusive`. O traçado tem guia permanente. A assistência é `guided` mesmo no primeiro acerto e `visualCueShown` exige uma pista adicional exibida. O campo `retry` indica falha anterior na rodada. Um registro inconclusivo preserva o histórico de falhas e pistas, incrementa o número do envio e mantém a fase.

No protocolo v1, uma entrada inconclusiva é uma observação com `result=observed`, `independent=false` e `confidence=0`. O host rejeita combinações contraditórias. Essa observação fica fora do cálculo do progresso e da recompensa. Em Caminhos, o host preserva a regra observacional da habilidade, inclusive para uma tentativa avaliada. Somente um traçado aceito pode fundamentar o pedido de recompensa dessas cenas.

O Ateliê solicita `handwriting.evaluate` com `includeAssessment=true` para obter `{outcome, result}`. Clientes anteriores recebem o resumo de cinco campos. O jogo interpreta o resumo zerado de um host anterior como inconclusivo. Os pontos ficam restritos à chamada temporária. Os eventos gravados antes desta revisão permanecem inalterados.

Quando uma atividade de escrita declara um veredito, o SDK exige correspondência antes da normalização observacional. `matched` acompanha sucesso, `retry` acompanha falha e `inconclusive` acompanha observação. A presença de pista explícita exige `visual-cue`. Sem pista, o modelo continua sendo ajuda `guided`. O resultado precisa concordar com o campo `recognized` quando ele está presente. Registros legados sem veredito permanecem compatíveis.

## Pareamento visual

Desde 1.1.35, Mundo das Cores separa cor de forma. A tarefa de formas usa `perception.shapes.match` e permite apenas `circle`, `triangle`, `square`, `diamond` e `star` em `selected` e `target`. O host valida a habilidade contra o manifesto antes de selecionar o domínio. Nenhum desses símbolos participa do recibo de gesto neutro de cores em versões antigas. Uma troca de tarefa não registra acerto e mantém as tentativas da tarefa anterior até o fim da rodada.

## Categorias persistidas

Para novos eventos, cinco campos categóricos são gravados apenas com valores observados nos jogos oficiais: `assessment` (`numeral-selection`, `counting-with-running-total`, `quantity-comparison`, `matched`, `retry`, `inconclusive`), `interactionCoverage` (`none`, `partial`, `complete`), `relation` (`more`, `less`), `interaction` (`tap`, `drag`, `keyboard`, `accessible-control`) e `operation` (`collect`, `add`, `subtract`). Valores desconhecidos nesses campos continuam aceitos pelo protocolo, mas são omitidos do registro novo, para evitar perder a evidência ou interromper versões antigas. O pedido original continua determinando a assinatura de idempotência: repetir o mesmo identificador com outra carga é recusado, mesmo quando ambos os valores seriam omitidos. O histórico não é alterado.

## Vocabulários por jogo

O host passa a identidade do jogo à função `evidenceMetadataForStorage` depois de validar o manifesto, a confiança oficial e a habilidade declarada. O jogo não fornece a identidade por meio dos metadados. Textos específicos de um jogo são mantidos somente nos campos e domínios abaixo. Sem identidade ou com jogo desconhecido, restam apenas as categorias comuns já descritas. A comparação é exata, incluindo acentos, maiúsculas e espaços. Nenhum texto desconhecido é convertido em outro valor.

| Jogo na família `aprincar.` | Campo textual        | Valores preservados                                                                      |
| --------------------------- | -------------------- | ---------------------------------------------------------------------------------------- |
| `counting-animals`          | `selected`, `target` | `left`, `right`, `equal`                                                                 |
| `color-match`               | `selected`, `target` | `violet`, `coral`, `sun`, `leaf`, `sky`                                                  |
| `pattern-play`              | `selected`, `target` | `●`, `▲`, `■`, `◆`, `★`                                                                  |
| `pattern-play`              | `assessment`         | `pattern-gap`, `pattern-construction`                                                    |
| `letter-hunt`               | `selected`, `target` | uma das 26 letras maiúsculas de A a Z. Só em `selected`, também ▲, ■, ★ e ◆ desde 1.1.33 |
| `space-shapes-3d`           | `selected`, `target` | `cube`, `sphere`, `cone`, `cylinder`                                                     |
| `write-a`                   | `symbol`             | `A`, `B`, `V`, `R`, `T`                                                                  |
| `prewriting-trails`         | `traceKey`           | `linha`, `subida`, `montanha`, `onda`, `curva`, `espiral`                                |
| `print-letters`             | `traceKey`           | `I`, `L`, `T`, `V`, `A`, `E`                                                             |
| `cursive-letters`           | `traceKey`           | `l`, `i`, `u`, `e`, `m`, `li`, `le`, `mi`                                                |

Os contadores numéricos em `selected` e `target` continuam com a validação numérica existente. O filtro de texto preserva, por exemplo, uma escolha válida de cor e omite o alvo textual de outra família que tenha sido enviado no mesmo evento. Isso não demonstra que um desafio específico estava na tela, que o evento foi correto ou que todos os campos numéricos são necessários.

No rascunho de alfabetização, a referência inteira exige `catalogVersion` igual à string `1`, o `mechanic` correspondente ao jogo e um `targetId` do conjunto exato daquela atividade. Se qualquer parte estiver ausente ou divergir, as três são omitidas. A tabela do SDK é fechada e os testes a confrontam com os identificadores de `games/official/src/challenges/literacy.mjs`. A aceitação de uma referência não ativa a atividade nem substitui sua revisão.

| Jogo                             | `mechanic` | Itens do catálogo v1                      |
| -------------------------------- | ---------- | ----------------------------------------- |
| `aprincar.letter-sound-explorer` | `explore`  | 6 letras, 6 fonemas iniciais e 30 sílabas |
| `aprincar.syllable-listening`    | `listen`   | 30 sílabas                                |
| `aprincar.word-builder`          | `word`     | 18 palavras                               |

## Compatibilidade e limites

O inventário foi confrontado com os arquivos de jogos gerados em `d930406` (1.1.0) e `19f6807` (1.1.1), uma cópia local de 1.1.20 e as fontes da integração `77aaa05`. O protocolo continua em v1. Para cada jogo, aceita-se o vocabulário comum às versões observadas e suas adições conhecidas. Não é uma certificação individual de todas as versões. Um futuro valor textual legítimo pode ser omitido até que o domínio e os testes sejam atualizados.

### Soltura fora da caixa em clientes antigos

Os arquivos originais de Mundo das Cores 1.1.0 e 1.1.1 aguardavam resposta do host ao soltar uma peça fora das caixas. Sem a resposta, a cena antiga poderia continuar bloqueada. A partir da alteração de jogo em `476d055`, o próprio cliente devolve a peça sem comunicar essa tentativa. O adaptador no host atende somente aos clientes antigos com a forma exata conhecida.

- O validador recebe a identidade e a versão pelo manifesto. Exige `aprincar.color-match`, versão `1.1.0` ou `1.1.1`, identificador da solicitação, habilidade `perception.colors.match`, resultado `failure`, confiança 0,8, dificuldade calculada pela fase e indicação de independência e assistência coerentes com o número da tentativa.
- Os quatro campos originais são a fase inteira positiva, o alvo entre as cinco cores oficiais, a seleção nula e a interação `drag`. A fonte 1.1.1 anterior a `476d055` também usou a variante com os dois indicadores explícitos de repetição e pista. A exceção não se aplica ao sucesso, a outra interação, a outros jogos ou versões ou a campos adicionais.
- O serviço exige confiança oficial, manifesto, perfil, habilidade declarada, sessão e cota válidos. Grava somente o recibo de resposta com `accepted: true` e `affectsProgress: false`. Essa confirmação indica recebimento do gesto. Não há identificador de evidência, tentativa avaliada, atualização de progresso ou prêmio pelo gesto. A mesma solicitação retorna o recibo já salvo e alterações em sua carga continuam sendo conflito.
- Os clientes antigos ainda contam a soltura na própria cena. A escolha efetiva seguinte pode chegar como segunda tentativa e não independente. Os pedidos de prêmio separados e sem prova v2 seguem o comportamento legado. O adaptador não altera bundles, versões ou eventos anteriores.

### Repetição de uma escolha registrada

O teste de persistência reproduz o reenvio de uma solicitação depois da troca de serviço e de versão, inclusive quando o texto foi omitido. A confirmação mantém o mesmo identificador de evidência e não cria outra entrada nem recalcula o progresso. Mudar o texto omitido e repetir o identificador da solicitação continua sendo conflito. Os campos históricos permanecem íntegros.

A etapa 12 depende da revisão do contrato completo, incluindo finalidade, valores numéricos, versões, retenção e pareceres de pedagogia e privacidade. A inspeção anterior de d930406 e cf91878 verificou a união dos vocabulários. A regra por jogo evita gravar um valor que só pertence a outra atividade. Mesmo valores curtos permitidos podem identificar alguém em certos contextos. Outros números, a assinatura calculada sobre o pedido original e os registros históricos ainda exigem revisão. A restrição de texto não comprova anonimato.

Em Trem dos Padrões, a lacuna registra os símbolos escolhido e esperado. A construção registra a avaliação de uma sequência completa e a extensão do motivo, sem enviar os símbolos produzidos. Os dois modos distinguem AB de ABC pela habilidade. Registros históricos sem `assessment` permanecem intactos.
