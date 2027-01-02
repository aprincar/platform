# Revisão independente do Aprincar

**NO-GO.** Uso interno de adultos. A revisão é vinculada ao SHA do candidato e ao SHA do kit, registrados no dossiê. Os arquivos não concedem autorização para publicação, tratamento de dados ou contato com crianças.

## Gerar e conferir

Com Node 22 e npm 10.9.2, rode `npm ci`, `npm run build:cloudflare`, `node --test validation/review/matrix.test.mjs` e `node validation/review/prepare.mjs`. Para avaliar outro checkout limpo já compilado, informe seu caminho como primeiro argumento do último comando. A pasta `dist/review/<candidato>/<kit>` é exclusiva para cada par de revisões. Nela, rode `sha256sum -c SHA256SUMS`. Compare também o hash do ZIP do candidato com o registro de entrega. Nunca substitua uma revisão assinada. Uma mudança de código, mídia ou contexto exige reavaliação dos itens afetados.

## Parecer profissional

1. Confira o objetivo, faixa, ano escolar e pré-requisitos em MATRIZ.md. Verifique o texto integral e o contexto no PDF oficial indicado. Cada linha é uma hipótese. Marque como apoio, parcial, incompatível ou sem correspondência demonstrada, justificando. Uma faixa de catálogo pode atravessar etapas escolares diferentes.
2. Em perfil fictício, tente uma solução independente, uma com pista, uma incorreta e uma inconclusiva. Repita com outra disposição e uma atividade de transferência. Verifique se feedback, ajuda, evidência e relato ao adulto distinguem as situações. Para escrita, anexe métricas por modelo, ordem, tolerância, variação motora e traços ambíguos. O corpus sintético ainda requer parecer.
3. Abra JORNADAS.html offline com um adulto. Confira prontidão, linguagem, adequação da apresentação, material físico e possibilidade de recusa. Revise os três protótipos de alfabetização separadamente, incluindo fonema em contexto, locução, imagem, licença e atribuição por arquivo. Mantenha os rascunhos fora do catálogo.
4. Guarde uma cópia privada do dossiê. Para cada linha, registre identificação profissional adulta, papel, data, parecer (aceito, revisar ou bloqueado), divergências, condições, fonte e evidência. Registre a segunda leitura independente e como resolveram divergências. Deixe pendente o que não foi examinado. Não envie o formulário preenchido ao repositório; só a ficha de liberação, descrita abaixo, entra nele. Nenhuma decisão altera automaticamente a distribuição.
5. Jurídico e responsável pelo produto validam INVENTARIO.md e DADOS.md por finalidade, incluindo controlador, canal privado, base, melhor interesse, armazenamento no aparelho, acesso físico, logs de infraestrutura, retenção, descarte e incidentes. Documente a decisão antes de qualquer piloto.

## Verificação em aparelhos reais

Registre por aparelho o sistema, versão do navegador, leitor, zoom, orientação, modo instalado, versão do pacote, conectividade e resultado. Cubra Android de entrada com TalkBack, iPhone e iPad com VoiceOver e computador com teclado e leitor. Para cada família, teste abrir, compreender, tentar, desfazer, obter ajuda, pausar, sair e retornar. Inclua toque cancelado, fonte ampliada, foco visível, contraste, movimento reduzido, orientação, instalação, pouco espaço, modo avião, atualização, rollback e dados de dois perfis fictícios. Guarde evidências sintéticas de falhas e medições conforme etapa 48. Um navegador emulado não encerra a ficha.

## Roteiro condicionado do piloto

Somente após análise profissional, protocolo aprovado, autorização documentada do responsável, concordância da criança e supervisão. Mantenha autorizações em canal privado separado. Explique que pode recusar, pausar ou terminar a qualquer momento. Interrompa ao primeiro sinal de desconforto, risco, pedido ou dúvida sobre consentimento. Não grave imagem, voz, escrita, identificadores, transcrições ou relatos individualizáveis.

| Faixa | Convite com adulto                               | Observar fora da tela                                |
| ----- | ------------------------------------------------ | ---------------------------------------------------- |
| 2–3   | Adulto consulta um cartão e guarda o aparelho    | Explorar voluntariamente duas texturas seguras       |
| 4–5   | Separar formas ou reproduzir uma sequência       | Recriar o padrão com gestos                          |
| 6–7   | Escolher uma letra, contar ou comparar           | Localizar outra grafia ou reorganizar objetos        |
| 8–10  | Resolver um problema e explicar o caminho        | Refazer com papel ou outra representação             |
| 11–14 | Investigar um gráfico e justificar uma conclusão | Indicar uma informação que falta e testar a hipótese |

Planeje cobertura de quantidades, lógica, memória, linguagem, escrita, criação, espaço, alfabetização e módulos avançados apenas quando elegíveis e aprovados. Em cada faixa e família, consolide totais de oportunidades, compreensão, conclusão com e sem mediação, transferência observável, pausas, recusa e barreiras. Suprima recortes pequenos ou identificáveis. Registre o motivo técnico da interrupção sem relato pessoal. Toda falha crítica suspende a atividade até correção e novo ensaio. A análise deve separar ausência de observação de erro. Nenhum resultado autoriza diagnóstico.

## Simulação de suporte e acompanhamento

- Antes do ensaio, registre responsável de plantão, substituto, canal privado e prazo de resposta acordado. Consulte OPERACAO.md. Exercite pacote divergente, perda de cache e suspeita de exposição com dados sintéticos.
- Bloqueie a promoção, registre horário e SHA, reproduza localmente e encaminhe privacidade ao responsável designado. Em caso de exposição, preserve apenas evidência mínima sob acesso restrito. Não peça exportações infantis em tickets. Confira hash anterior, abertura offline e integridade do histórico após restauração local. Registre tempos de detecção, decisão e recuperação e comunique as medidas no canal acordado.
- Se uma família perder acesso, explique a diferença entre dados no aparelho e jogos baixados. Antes de remover dados, ofereça as opções de exportação do responsável. Não prometa recuperação sem cópia verificada. Nunca peça PIN ou mídia da criança.
- Revise mensalmente falhas, sugestões voluntárias de adultos e barreiras por contexto. Priorize segurança, falsas aprovações, perda de dados, acessibilidade, transferência e clareza. Registre issue, responsável, evidência anterior, regressão, data e resultado da revisão. Não use tempo de tela ou sequência de dias como meta.

## Atividades em revisão privada

Extraia o pacote em uma pasta vazia. Confira os hashes em `SHA256SUMS` antes de abrir qualquer HTML. Cada arquivo pode ser aberto diretamente pelo navegador, inclusive sem rede. O kit contém a licença da fonte Poppins em `OFL.txt`. Use apenas respostas fictícias. Não encaminhe as prévias a crianças.

| Faixa     | Arquivo                            | O que revisar                                                      |
| --------- | ---------------------------------- | ------------------------------------------------------------------ |
| 2–3       | brincar-juntos.html                | Mediação e segurança do material de cada proposta                  |
| 2–3       | exploracoes.html                   | Cores, história, sons e gestos com mediação adulta                 |
| 4–5 e 6–7 | jornadas-iniciais.html             | Adequação da linguagem e passagem da ação concreta à representação |
| 8–10      | oficina-matematica.html            | Estratégias alternativas e justificativa da resposta               |
| 8–10      | oficina-leitura-espaco.html        | Inferência, percurso e planificação                                |
| 11–14     | laboratorio-matematica-logica.html | Argumento, cálculo e contraexemplo                                 |
| 11–14     | laboratorio-leitura.html           | Leitura crítica, evidência e fonte                                 |

Registre um parecer por arquivo em `previews` na cópia privada do dossiê. A prévia integrada está em `JORNADAS.html`. Todos os pareceres começam pendentes. Para repetir a verificação de abertura e interação nos dois motores, use `node --test validation/review/previews.browser.test.mjs`. Defina `APRINCAR_REVIEW_CAPTURES` com um diretório novo para guardar as capturas.

## Liberação de uma jornada

A pasta `jornadas/` traz o arquivo exato que a criança abriria, e não uma prévia. Hoje ela contém a Oficina de Matemática 8–10 (`math-workshop`), com 29 situações, o Laboratório de Matemática e Lógica 11–14 (`math-lab`), com 72, a Oficina de Leitura e Espaço 8–10 (`reading-workshop`), com 30 questões e uma criação livre, e o Laboratório de Leitura e Mídia 11–14 (`reading-lab`), com 20 análises de fontes. Cada jornada tem ficha, parecer e liberação próprios; os passos abaixo usam a oficina como exemplo. Os vínculos candidatos com a BNCC estão em `CURRICULO-JORNADAS.json`.

1. Um educador da etapa (anos iniciais para as oficinas, anos finais para os laboratórios) avalia `math-workshop.html` e o currículo candidato. Nos laboratórios, os níveis 1 a 4 correspondem aos anos propostos do 6º ao 9º, que não aparecem para o estudante. Outra pessoa faz a revisão técnica. Os nomes não podem ser iguais.
2. Com os dois pareceres favoráveis, preencha uma cópia de `math-workshop.release.json`: `status` como `approved`, os dois nomes e a data. Não altere os hashes.
3. Salve a ficha em `games/official/content/journey-releases/math-workshop.json`. A build só publica se os bytes gerados tiverem os hashes aprovados. Sem ficha, a atividade fica fora do catálogo, da busca e do link direto.
4. Qualquer mudança no texto, na interface ou no conector dos jogos altera o hash e exige novo parecer. Para retirar a atividade, remova a ficha.

5. Abra um pull request para `develop` só com a ficha. `npm run build:games` recusa hashes diferentes, nomes iguais, data futura ou ficha incompleta. Espere a CI passar e a aprovação da equipe de pedagogia. O GitHub só impede o merge sem elas quando a proteção de branch está ligada; veja [Operação](../../docs/OPERATIONS.md).
6. A atividade chega às famílias só depois que esse commit entra em `main` e a pessoa responsável o publica, como em [Operação](../../docs/OPERATIONS.md).

A ficha fica em um repositório público. Use o nome com que cada pessoa aceita ser citada e guarde o parecer completo e o consentimento no canal privado. O programa confere que há dois nomes e os bytes exatos; não confere a identidade de quem assinou. Atualizar as ferramentas de build também pode mudar os hashes. Quando isso acontece, a build para e a atividade precisa de nova conferência.

Para ensaiar a liberação sem aprovar nada, rode `node scripts/rehearse-release.mjs`. Ele assina com nomes fictícios em uma cópia temporária, troca as vozes da alfabetização por tons, monta o pacote e roda os testes. Com nomes de testes no fim do comando, também abre o App com esse catálogo: `node scripts/rehearse-release.mjs age- child-pages`.

A aprovação de uma jornada não substitui os gates jurídicos, de aparelhos e de piloto.

## Liberação dos cartões em família

A pasta `familia/` traz três coleções que um adulto lê e conduz fora da tela: `brincar-juntos` (2–3), `descobertas-4-5` e `descobertas-6-7`.

1. Um educador da etapa lê o `.html`, que mostra as mesmas palavras do `.json` que o App recebe. Confira segurança dos materiais, linguagem para a família e adequação à idade. Outra pessoa faz a revisão técnica.
2. Com os dois pareceres favoráveis, preencha uma cópia do `.release.json` da coleção: `status` como `approved`, os dois nomes e a data. Não altere o hash.
3. Salve em `games/official/content/guided-releases/`, com o nome da coleção, por exemplo `brincar-juntos.json`. Depois siga os passos 5 e 6 da liberação de jornadas.

Qualquer mudança no texto altera o hash e interrompe a build até uma nova assinatura.

## Escuta privada de alfabetização

A ferramenta separa a matriz de instruções da matriz de alfabetização. O diretório de origem deve conter as 54 gravações sintéticas em WAV mono, a ficha inicial de 60 entradas exportada por recordingChecklist, a revisão pendente gerada por literacy-review-kit.mjs --export e source.json com identificação do modelo, leituras e hashes. Mantenha os arquivos fora da pasta do conteúdo de produção.

```sh
node validation/review/literacy.mjs "$ORIGEM" "$KIT_NOVO"
node validation/review/check-audio.mjs "$KIT_NOVO" "$CAPTURAS_NOVAS" --literacy
```

Confira os limites de uso em [LITERACY.md](LITERACY.md). O ensaio técnico abre o HTML offline nos dois motores, identifica clipes duplicados ou ausentes, verifica PCM, decodificação, dimensões das imagens, teclado, toque e largura de tela. A escuta de seis amostras por motor usa volume mudo. O resultado não confirma inteligibilidade nem permite avançar o gate de pronúncia.
