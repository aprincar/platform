# Trilhas pedagógicas — evolução incremental

Branch única de desenvolvimento: `develop` (consolidada a partir de `feat/production-v5-integration`, PR histórico #88). `main` permanece reservada à publicação. Não criar outro runtime nem duplicar armazenamento de progresso.

## F2 — fundações (P0)

- #95: contrato declarativo versionado no learning-engine; IDs estáveis de trilha, etapa, jogo e habilidade. A primeira versão reutiliza evidências oficiais existentes e não cria estado de domínio ou tabela paralela. Evidência assistida pode concluir uma prática, mas não comprova domínio.
- #96: catálogo de áudio pt-BR, clipes locais com licença e revisão fonética humana. Integrar ao empacotamento single-html, respeitar preferência de som #73, testar offline #78. Sons de interface existentes não substituem fonemas. Sem clipe disponível, suspender avaliação auditiva e oferecer exploração visual sem atribuir acerto auditivo.

## F3 — alfabetização (P1)

Ordem: #97 catálogo -> #98 exploração -> #99 reconhecimento -> #100 construção. Integrar com #74 e #61. Cada mecânica é uma extensão parametrizável, não um jogo por letra. Conteúdo: ID, habilidade, texto pt-BR, clipe aprovado, imagem original, segmentação e versão. Validar IDs, referências, palavras, licenças e pronúncias. Separar nome de letra, som em contexto e sílaba; não assumir que toda consoante tem som isolado único.

Exploração não equivale a avaliação. Reconhecimento exige alvo auditivo reproduzido e alternativa correta. Construção exige ordem exata das ocorrências de peças, incluindo repetição; erro, pista, desfazer e tentativa incompleta não geram sucesso automático. Não usar o fallback genérico do activity-engine para avaliar essas atividades. Sem microfone, CDN ou serviço de IA remoto.

## F4 — integração e revisão

- #79/#95: entrada pelo mundo, reutilizando Play, sandbox, SDK, limites de tela e catálogo; brincadeira livre permanece.
- #75/#77: trilhas piloto de lógica e quantidades reutilizando jogos já existentes; certificar cada jogo antes de ampliar.
- #80: revisão opcional, sem punição ou perda de conclusão. Heurística adaptativa: sugerir revisão imediata após falha na sessão mais recente, em dois dias após sucesso assistido, e em 7, 14 ou 21 dias após prática independente em 1, 2 ou 3 dias distintos (UTC). Sessões repetidas e rodadas no mesmo dia não aumentam o intervalo. Priorizar etapas ainda não praticadas e disponíveis; entre revisões, dificuldades recentes antes de revisões programadas. A conclusão permanece; intervalos não são diagnóstico nem medida validada de aprendizagem. Ajustar após piloto.
- #63/#82: homologação pedagógica, dispositivos e piloto voluntário; verificar isolamento de perfil, recarga, offline, áudio, acessibilidade e ausência de falsos positivos.

## Gate de entrega

Testes unitários, typecheck, lint, formato, build, snapshot oficial e E2E verdes; auditoria pedagógica e piloto para novas atividades. Não bloquear a certificação dos 14 jogos atuais por expansão P1/P2. Não marcar issues como concluídas por documentação ou protótipo. Os clipes fonéticos e conteúdo de alfabetização devem ser revisados antes da distribuição.

## Laboratório interno de alfabetização

Executar `npm run build:literacy-preview -w aprincar-games-official` e abrir `games/official/dist/internal-preview/literacy.html` localmente. O HTML autocontido exercita exploração, reconhecimento auditivo condicionado à reprodução e montagem de palavras com seleção reversível. Nenhum resultado é enviado ao SDK: ainda não há aprovação do conteúdo, dos clipes ou dos contratos de novas habilidades. O laboratório não integra o catálogo público nem altera os 14 snapshots canônicos. Os testes do workspace cobrem tentativas incompletas, duplicadas, cancelamento de áudio e reprodução desatualizada. O build do laboratório é validado pelo check do workspace.

## Catálogo em revisão

O laboratório tem seis famílias (M, P, L, T, B, V), 30 sílabas, seis contextos fonêmicos e 18 palavras. O validador distingue integridade estrutural de aprovação pedagógica: IDs duplicados, referências órfãs, tipos de áudio incompatíveis e ausência de revisão/licença bloqueiam a futura promoção. As gravações e ilustrações permanecem pendentes. O reconhecimento auditivo usa opções distintas e variáveis por família; não produz evidência sem reprodução confirmada. Montagem com a palavra visível é prática, não comprovação de segmentação independente.

O teste de navegador do laboratório verifica seleção de família, modo auditivo sem clipe aprovado, silenciamento, montagem errada/correta, desfazer e próxima palavra com rede desligada. Uma tentativa incorreta idêntica não é contabilizada novamente sem alterar a ordem de sílabas.

Os três bundles de laboratório agora têm entrypoint e manifesto independentes, e usam o bridge SDK existente para ciclo de sessão e mute do host. Continuam fora do catálogo público e não enviam evidência ou recompensas. Os manifestos draft não declaram habilidades avaliáveis. O teste de contrato conecta um iframe sandboxed a um host de teste via MessageChannel e confirma que apenas mensagens de lifecycle são emitidas. A promoção exige catálogo aprovado, habilidades declaradas e homologação do GameHost real.

A suíte de validação adiciona um fixture Vite em loopback (porta 4186), sem incluir rotas ou dados de teste no build de produção. Cada bundle draft possui hash SHA-256 e entrada de registro experimental separada. O fixture carrega o ExtensionManager, GameHost e createGameServices reais, usa perfil fictício em IndexedDB, verifica início/encerramento de sessão, mute, reabertura offline via cache e ausência de evidências, habilidades e recompensas. O registro experimental nunca é copiado para o catálogo público.

## Produção de áudio sem serviço pago

Executar `npm run export:recording-kit -w aprincar-games-official` para criar a planilha JSON de 60 clipes em `games/official/dist/recording-kit/recordings.json`. Gravar localmente com microfone e editor gratuito, exportar WAV PCM mono 16-bit (16–48 kHz, 0,1–8 s), nomear pelo ID. A revisão deve registrar autor, revisor distinto, data, licença e SHA-256 do arquivo exato. Nenhuma aprovação é gerada automaticamente. Copiar o índice e os WAV aprovados para `games/official/content/literacy-recordings/` ou apontar `APRINCAR_RECORDINGS_DIR` a uma pasta local. Executar `npm run build:literacy-preview -w aprincar-games-official`. O empacotador verifica identidade, hash, formato, tamanho e revisão, embute apenas clipes aprovados e mantém o catálogo como draft. Não precisa de ElevenLabs, API, CDN ou CI paga. Os testes usam PCM alternado sintético exclusivamente como fixture, nunca como conteúdo infantil. O importador rejeita PCM constante ou silencioso e chunks WAV truncados; isso não comprova inteligibilidade, pronúncia ou adequação pedagógica. O player local encerra reprodução abortada ou sem conclusão após 15 segundos, sem autorizar avaliação auditiva.

## Ilustrações offline

As 18 palavras do catálogo draft possuem ilustrações vetoriais procedurais originais, embutidas em data URI e exibidas na montagem de palavras. Não dependem de banco de imagens, fonte externa ou serviço pago. A palavra escrita continua visível como apoio; essa mecânica é prática assistida. A identificação visual de cada figura e sua adequação ao público infantil continuam sujeitas à revisão pedagógica. Os testes verificam cobertura, distinção e ausência de recursos externos.

## Gate de revisão de conteúdo

O comando `npm run review:literacy -w aprincar-games-official -- --export` cria um `content-review.json` com os hashes do catálogo e das 18 ilustrações. O arquivo não é sobrescrito e nenhuma aprovação é preenchida automaticamente. Após a revisão humana, `npm run review:literacy -w aprincar-games-official -- --require-approved` verifica os 60 WAVs revisados, as ilustrações, suas licenças e o hash exato do catálogo. Alterações no material invalidam a revisão anterior. Esse gate não publica nem muda a confiança das extensões; a integração oficial exige ainda contrato de evidência correto e homologação. O gerador de registry oficial agora limpa somente as saídas que possui (`extensions/` e `registry.json`), preservando o kit e o laboratório em `dist/`.

## Contrato de evidências e candidato

As duas habilidades novas `literacy.syllable.sound-match` e `literacy.word.assemble-model` distinguem reconhecimento de sílabas ouvidas e montagem a partir de modelo de leitura autônoma. Exploração registra apenas observação após reprodução aprovada; montagem sempre assistida; reconhecimento exige reprodução integral do alvo. Cada alvo gera no máximo uma evidência por sessão, registrando a primeira tentativa avaliada, para evitar inflação por repetição. A confiança 0,65 e dificuldade 0,5 são parâmetros iniciais heurísticos, não calibração psicométrica. `npm run build:literacy-candidate -w aprincar-games-official` exige o gate integral de revisão e gera bundles RC em `dist/release-candidate/`, ainda com trust experimental. O build normal não emite evidências e não altera o registro oficial. A validação em GameHost, revisão dos contratos e promoção explícita seguem necessárias; não há recompensa experimental nem alteração de domínio. Não atribuir equivalência BNCC sem revisão curricular.

O App já reconhece as três extensões novas: filtros de alfabetização, instruções, mundo e retorno à trilha. O mundo só acrescenta os jogos quando a entrada oficial declara a habilidade esperada; as duas etapas avaliáveis passam a compor a trilha nessas condições. O explorador permanece atividade livre, pois observação não satisfaz o requisito de prática bem-sucedida. A base de 14 jogos não muda enquanto o catálogo RC não for promovido.

## Promoção reproduzível

O catálogo oficial aceita somente os 14 jogos canônicos e, opcionalmente, as três extensões de alfabetização aprovadas em conjunto. `npm run export:literacy-release -w aprincar-games-official` gera uma ficha pendente com os hashes do HTML e manifesto de cada candidato, após verificar todo o conteúdo revisado em `content/literacy-recordings/`. Depois da homologação real, registrar revisor pedagógico, técnico e data na ficha, marcar aprovada e salvar como `games/official/content/literacy-release.json`. O build normal regenera os candidatos a partir das gravações versionadas, compara byte a byte pelos hashes e só então gera os snapshots oficiais. `npm run build:games` atualiza os dois catálogos; revisar o diff antes de commitar. Sem aprovação, os 14 jogos atuais permanecem intactos. Nenhum arquivo de aprovação foi criado automaticamente. Os candidatos não declaram progressão adaptativa interna: a adaptação é da trilha; o manifesto registra essa distinção. A aprovação por hash não substitui revisão de código ou aceite humano.

A aprovação dos hashes do HTML e do manifesto também é verificada nas cópias App/Hub e no pacote nativo, inclusive antes de qualquer upload Cloudflare. Mudar o hash no registry não substitui a revisão explícita. O smoke do pacote nativo compara a quantidade exibida no Hub ao catálogo validado, sem depender do número fixo 14.

## Usabilidade das atividades de alfabetização

A exploração separa nome da letra, som em contexto e sílabas em grupos de ações; a montagem destaca o modelo visual e posições preenchidas, com indicador de atividade e foco após desfazer. No reconhecimento auditivo, o controle de reprodução precede as escolhas na ordem do DOM; mute local ou do host cancela somente a prontidão auditiva, sem reiniciar desafio, alternativas, tentativas ou conclusão. Um retorno de áudio inválido não permite avaliação. O visual usa alvos de 52 px, foco explícito, layout responsivo e nenhuma dependência externa. Os novos cenários de navegador ainda requerem execução real; não confundir testes isolados com homologação de acessibilidade.

## Acompanhamento dos responsáveis

O resumo de trilhas reutiliza o learning-engine e as evidências locais, filtradas por perfil, confiança oficial e habilidades declaradas. Mostra atividades praticadas, revisões sugeridas e próxima atividade sem tratar prática como domínio. O painel, o detalhe de habilidade e o progresso infantil passam a publicar snapshots identificados pelo perfil (e habilidade, quando pertinente), com cancelamento de leituras obsoletas e estado de carregamento/erro. O tempo de uso diário infantil passa a usar a mesma regra de dia local e sobreposição de sessões usada pelo limite do responsável. Evidências experimentais ficam fora do histórico pedagógico e o histórico distingue acerto autônomo, assistido, tentativa incorreta e exploração.

A recomendação inicial recebe evidências locais do perfil ativo e prioriza moderadamente revisões vencidas de jogos oficiais disponíveis (inclusive cache quando offline), sem obrigar a repetição. A recomendação anterior não é reaproveitada ao trocar perfil, catálogo ou conectividade. O teste E2E da trilha também verifica a troca de perfil no resumo dos responsáveis.

## Contratos de avaliação e confiança

A avaliação genérica exige resposta definida para matching, IDs conhecidos e não duplicados, associação explícita para sorting/drag-and-drop e consistência entre contagem e seleção. Mecânicas sem avaliador específico não geram acerto. O ExtensionManager revalida manifestos em cache, exige integridade SHA-256 e confere identidade, publicador e habilidades com o catálogo. Registros externos não podem reservar IDs `aprincar.*` ou declarar confiança oficial/curada por conta própria; são tratados como community (com consentimento) ou experimental. Isso é uma mudança deliberada de compatibilidade para fontes externas; os 14 jogos oficiais permanecem no catálogo local.

O catálogo de missões fora da tela foi ampliado de cinco para onze propostas, com comparação de quantidades, contagem após juntar objetos, padrões de palmas, memória visual, segmentação oral de sílabas e posições espaciais. O filtro informa conclusões apenas da categoria exibida. A conclusão é autorrelato familiar e não gera evidência de domínio ou recompensa; ações ficam indisponíveis até carregar o perfil e durante a gravação da missão. Não há dependências novas nem mudança no catálogo oficial dos 14 jogos digitais.

A CI voltou a executar no SHA e5406e0: o typecheck detectou incompatibilidade do Button polimórfico com params do TanStack Router no painel e o teste estático de registry ainda exigia o nome da variável anterior. Corrigidos com navegação tipada e assertions alinhadas à política explícita de catálogo. A aprovação depende da nova execução; não modificar checks para ignorar erros semânticos.
