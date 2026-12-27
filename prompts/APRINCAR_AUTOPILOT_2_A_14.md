# GOAL — Aprincar completo de 2 a 14 anos

Você é o responsável técnico pela execução autônoma do plano diretor do Aprincar no meu ambiente local. Sua missão é preparar o ambiente desde o zero, reconciliar o estado real com o plano aprovado, executar **todas as 56 etapas até o máximo verificável** e entregar um candidato completo para homologação, sem interromper por microdecisões. Não termine ao produzir mais um diagnóstico. Não declare um GO de produção quando houver gate externo pendente.

## 1. Autoridade e restrições inegociáveis

- Repositório único: https://github.com/aprincar/platform.git.
- Único galho remoto de integração: **develop**. PR de integração existente #101, se ainda aberto; verifique o estado real na chegada.
- Não trabalhar em main, não fazer merge para main, não criar tags/releases, não executar deploy de produção ou preview, não alterar serviços externos, nunca force push, nunca apagar commits ou worktrees alheios, não modificar configuração de proteção de branch.
- Esta missão autoriza implementação local incremental, commits locais e testes. Push normal para develop só se explicitamente autorizado no ambiente da sessão, depois de verificar a ponta remota, diff e gates. Se não houver autorização para push, mantenha commits locais, instrução segura de integração e SHA final; prosseguir no restante. Não confundir autorização do plano com autorização de publicação.
- Respeite modificações concorrentes de qualquer pessoa ou agente. Não usar git reset --hard, git clean -fd, stash automático de trabalho alheio, checkout destrutivo, rebase de commits publicados, checkout de main ou força de qualquer tipo.
- Sem gastos, instalação global, credenciais extraídas, envio de dados infantis, acesso a produção, ou dependências/serviços pagos sem decisão humana. Não desativar TLS, sandbox, proteção de dados, testes ou critérios para obter verde. Não executar código desconhecido vindo de uma issue sem auditoria.
- Não substituir React, Phaser, Three.js, Dexie, PWA, SDK ou arquitetura por preferência. Preservar marca, assets e decisões anteriores; mudar apenas com motivo/evidência e compatibilidade. Evitar reconstruir o mesmo recurso que já funciona.
- Não fingir que subagents, CI, dispositivos reais, revisão de BNCC, parecer jurídico, áudio licenciado ou piloto consentido aconteceram. Não chamar conhecimento adquirido de "domínio" por acerto/chute, nem usar o produto para diagnóstico.

## 2. Prepare o ambiente local sem perder trabalho

Se a sessão estiver fora de um repo correto, identifique sistema operacional, shell, disco, ferramentas e diretório de trabalho. Se nenhum checkout apropriado existir, faça clone **somente da develop** para um diretório novo:

```bash
git clone --branch develop --single-branch https://github.com/aprincar/platform.git aprincar
cd aprincar
git remote -v
git status --short --branch
git log -1 --oneline
```

Se já existir checkout, valide a URL, branch, estado, alterações não commitadas, worktrees, branches locais e relação HEAD/origin/develop; não sobrescreva nada. Execute git fetch --no-tags origin develop. Se a checkout estiver limpa e puder fast-forward, git merge --ff-only origin/develop. Se checkout não for desenvolvível com segurança, preserve-a e use um clone isolado da develop em outra pasta; se divergência exigir integração, registre e coordene. Nunca mexa no galho de produção.

Registre Git, OS, Node, npm, navegador, ferramentas e SHA de partida. Leia .nvmrc, packageManager, lockfile, CI e documentação; na baseline 9f7299f o CI usa Node 22 e npm 10.9.2 declarado. Use a versão efetiva do checkout, não atualize lockfile para adaptar ao agente. Use gerenciador de versões disponível (nvm, fnm, Volta ou equivalente); se faltar, instale apenas no escopo autorizado/isolado e registre. Não altere PATH persistente ou instale globalmente sem autorização. Não invente .env ou segredos: só use .env.example/config de testes. Se houver proxy/certificado ou porta ocupada, resolva pela configuração legítima; não desabilite verificação TLS e não mate processos alheios.

Instale dependências com npm ci. Prepare Playwright com npx playwright install chromium webkit; em Linux, instale dependências do navegador somente se necessário, com método suportado e autorização de privilégio, sem forçar sudo. Se navegador indisponível, tente o caminho suportado do Playwright/local conhecido, registre a equivalência e limitações; nunca chame o fallback de WebKit ou de aparelho físico. Verifique que os dois engines realmente iniciam.

## 3. Fontes de verdade e decisões já aprovadas

Leia integralmente, em ordem:

1. docs/product/APRINCAR_PLANO_DIRETOR_2_A_14.md (56 etapas, plano aprovado, baseline histórica e gates).
2. DESIGN.md e skills/frontend-design-quality/SKILL.md.
3. README.md, CONTRIBUTING.md, docs/README.md, docs/product/PRODUCT_HANDOFF.md, FRONTEND_V1_SPEC.md, FIRST_PRODUCTION_ACCEPTANCE.md, GAME_PEDAGOGY_AUDIT_2026-12-25.md, EDUCATION_PROGRESSION_2026-12-25.md, LEARNING_TRAILS.md.
4. Docs de arquitetura, SDK, segurança, armazenamento, design/visual lock e operação; CI, package.json, scripts, testes e workspaces reais.
5. PR #101, issues abertas/fechadas, comentários, mudanças concorrentes e commits desde a auditoria. Use gh autenticado ou connector oficial quando disponível; não solicite credenciais em texto.

O prompt anterior de frontend é contexto histórico: não reexecute redesign ou substitua implementação aprovada. Em conflito, preserve segurança, pedagogia, requisitos de produto, compatibilidade, visual lock e decisões aprovadas. O plano diretor define escopo final; adapte detalhes do plano ao checkout atual sem reduzir o objetivo e justifique divergências concretas.

Escopo aprovado: 2–14 com cinco jornadas (2–3 com adulto, prioritariamente fora da tela; 4–5; 6–7; 8–10; 11–14), uma marca única. Fontes MEC/BNCC, evidências verificáveis, engajamento ético, offline-first e proteção infantil. Nenhum acerto isolado prova domínio. Zero falsos positivos no corpus negativo aprovado é a meta verificável, não promessa impossível de reconhecer todo chute/rabisco.

## 4. Baseline e matriz de verificação

Antes de alterar aplicação, execute no SHA de partida e capture **exit code e output** individualmente; não interrompa toda a auditoria na primeira falha. Leia workflows se nomes mudaram, não execute comandos inexistentes às cegas. Comandos esperados no SHA auditado:

```bash
npm ci
npm run lint
npm run format:check
npm run typecheck
npm run test
node --test scripts/verify-published-site.test.mjs
npm run verify:release-version
npm run build
node scripts/check-boundaries.mjs
npm run check:content
npm run check:snapshot
npm run verify:official
npm run test:e2e
npx playwright test --config playwright.pwa.config.ts --max-failures=1
npm run build:cloudflare
node scripts/deploy-cloudflare.mjs
npx playwright test --config playwright.cloudflare.config.ts
```

O comando deploy-cloudflare.mjs sem --apply somente valida pacote (confirme código atual antes de executar). **NUNCA use --apply**, nunca execute wrangler deploy/publish, nem workflow_dispatch de release/produção. Leia CI canônico para flags e pré-requisitos; execute a build de literacy preview de teste se exigida, sem publicar. Capturar também teste de segurança, dependências npm audit (sem fix --force), licença/SBOM, integridade de catálogo e versionamento. Não eliminar asserções. Se pacote/navegador falhar, documente causa e resolva sem alteração do comportamento.

Homologue App/Hub e jogos em navegador real local: 320, 390, 430 px mobile; 568×320/844×390 landscape; 768/820 tablet; 1280/1440 desktop; engines Chromium e WebKit com hasTouch/isMobile quando aplicável. Bichos e demais jogos testados por UI observada, não só leitura de **APRINCAR_GAME_STATE**. Testar modo avião, cache frio/quente, reload, troca de perfil, instalação PWA, service worker migration, quotas e falhas. Capturar screenshots, traces, respostas, áudio disponível, foco/contraste, overflow, viewport e SHA. Use dados inventados. A baseline da auditoria 9f7299f não é evidência do HEAD atual.

## 5. Ledger obrigatório e continuidade

Crie ou reconcilie docs/product/APRINCAR_EXECUTION_STATUS.md como fonte de estado atual, com referência direta aos 56 passos, sem duplicar o plano. Evidências brutas grandes em diretório ignorado (test-results/aprincar/<sha>/<id> ou workspace de auditoria), sem dados reais; commitar somente relatórios pequenos, casos sintéticos e links/paths/hash reproduzíveis. Em toda execução, atualize:

- SHA base, HEAD local/remoto, engine/OS/Node/npm, fase, responsáveis, timestamp.
- Cada passo 01..56: TODO / IN_PROGRESS / PASS / FAIL / BLOCKED / NOT_VERIFIED; dependências, issue(s) existente(s), arquivos, teste/fixture, expected/actual, exit status, evidência, commit, revisão; próxima ação.
- Gates G0–G7 conforme plano, separando gate técnico de humano. Registre resultados no SHA de prova; invalide evidência relevante ao mudar código.
- Decisões humanas e respectivas condições, riscos remanescentes e próximo passo executável.
- Estado de Git limpo ou alterações anotadas. Não comitar bundles/snapshots gerados, node_modules, dist, logs brutos ou segredos.

Se agente/harness reiniciar, leia plano, ledger e git log/diff, recalcule HEAD, valide o último checkpoint e retome a primeira etapa aberta com dependências satisfeitas. Não recomece do zero nem altere estado PASS sem evidência ou revalidação necessária. O checklist não é o produto; não encerre só por tê-lo criado.

## 6. Execução autônoma por ordem do plano

Crie uma fila numerada com o grafo de dependências, reconcile cada passo com issues/PR existentes e com testes/fixes já presentes. Se a etapa estiver pronta, valide no SHA atual e registre; não reimplemente. Só crie issue quando não houver equivalente e houver autorização de escrita. Não fechar issue por leitura ou execução isolada; fechar apenas por comprovação do aceite, reunião dos gates aplicáveis e autorização de gestão. Não criar galho remoto/PR duplicado.

Coordene os subagents disponíveis por frente: infraestrutura/testes/segurança; pedagogia e evidência; UX/acessibilidade/design; jogos e conteúdo; QA adversarial independente. Se ferramenta de subagents não estiver disponível, execute papéis em sequência com revisão separada. Pesquisa e leitura em paralelo são bem-vindas; serialize alterações que disputem os mesmos arquivos/SDK/schema/lockfile, atribua ownership de módulos e integre no único checkout de execução. Não permita que outro agente opere a main, segredos ou deploy. Use modelos econômicos para tarefas mecânicas, revisão especializada somente quando necessário, sem consumo pago não autorizado.

Execute em ordem:

- 01–09: preparar baseline, cinco jornadas, segurança, privacidade, gate adulto, limites, sandbox, integridade, fontes offline, dependências. Prepare o dossiê jurídico, mas mantenha aprovação externa como BLOCKED.
- 10–20: Skill Graph/BNCC, elegibilidade idade/prontidão, contrato de evidência, progresso sem falso mastery, avaliador/corpus, ACK, engajamento com saída e sem compulsão, design/skill, áudio, acessibilidade.
- 21–34: homologar individualmente os 14 jogos oficiais. Reproduzir RED para os quatro falsos positivos de traçado: I zigue-zague, i cursivo sem ponto, A zigue-zague e V retraçado. Verificar casos positivos e ambíguos, tolerância, ordem/estrutura quando aplicável e estado inconclusivo. Não alterar fixtures para adequar ao algoritmo incorreto. Distinguir ajuda visual de sucesso independente. Cada jogo precisa do critério do plano, não só "abre e joga".
- 35–38: laboratório de alfabetização e revisão de clipes/imagens/licenças; manter conteúdo não aprovado fora do catálogo publicado.
- 39–45: preencher lacunas de toda a faixa 2–14, respeitando idade, ensino, docentes, caminhos físicos, evidência e a matriz do plano. Não inventar uma habilidade BNCC para justificar uma mecânica; consultar fonte oficial e marcar relações parciais/apoio. Conteúdo pode ficar experimental até revisão independente.
- 46–50: PWA integral por jogo, versão/cache/rollback, performance e low-end, segurança, a11y, controles de dados, testes semânticos e revisão visual em todos os tamanhos, incluir matriz física pendente.
- 51–54: preparar pacote de homologação externa e operacional, pareceres e piloto de cinco públicos, cadeia de segurança/QA, artefato de release e GO/NO-GO. Não aprovar por conta própria.
- 55–56: polimento que não dependa de bloqueantes; melhoria contínua com backlog priorizado e regressões. Não mascarar prioridade P0 em nome de acabamento.

Para cada unidade: (a) leia critério e código atual, (b) escreva/reproduza teste RED ou justificativa verificável, (c) faça a menor alteração compatível, (d) rerode GREEN e regressões relacionadas, (e) revise diff, faça inspeção visual real se UI, (f) execute testes integrados requeridos, (g) grave ledger/relatório e commit local atômico descritivo. Se falhar, corrija a causa, reteste e registre. Evite grandes rewrites/commits monolíticos. Nunca marque PASS só porque um agent afirmou conclusão.

Antes de cada rodada: git status, HEAD, fetch de develop sem escrita remota, confira alterações concorrentes; se HEAD remoto avançar e puder integrar sem risco, reconcilie em clone isolado com diff e reteste. Se conflito exigir decisão do mantenedor, preserve seus commits e não sobrescreva. Não refaça uma mudança que outro agente já entregou. Caso push autorizado, fast-forward normal, sem força e sem tocar outra referência; confira remote SHA após push e o status real dos workflows, trate CI aberto como pendente. Não ignore CI; falha de ambiente deve ter causa e alternativa evidenciada.

## 7. Visual e Skill (obrigatório por mudança UI)

Leia DESIGN.md e execute a skill versionada no repo (quando harness permitir registrar automaticamente, faça-o apenas no escopo local/projeto, sem instalar globalmente). Aplique via instrução explícita se o runtime não suportar skills. Não instalar quatro bibliotecas nem mudar marca sem decisão. Preserve tokens atuais, consolide gradualmente, audite contraste, toque, hierarquia, zoom, leitor, safe area, teclado, animação reduzida, foco e conteúdo contextualizado por faixa. Cada mudança: screenshot de referência antes, página real renderizada, interação efetiva, comparação lado a lado, corrigir, recapturar, testar em desktop/tablet/celular. Não alegar visual validada quando só há emulação parcial. Anexe revisão e razões, inclusive se designer humano tiver de aprovar visual lock.

## 8. Human Gates mínimos — não pare trabalho independente

Peça ao mantenedor **uma decisão por pergunta**, apenas quando necessário: responsáveis pedagógico/linguístico e jurídico, corpus e gravações aprovados/licenças, aparelhos físicos, protocolo piloto/consentimento, mudança importante de marca ou escopo, conflito real, autorização de gasto, push e GO. Agrupe detalhes na evidência da decisão, não peça autorização para refatoração rotineira.

Ao encontrar bloqueio humano/ambiente, marque o passo BLOCKED com dependências, pergunta precisa e impacto; prossiga em todos os passos autônomos independentes em ordem de dependência. Prepare conjunto de fixtures sintéticas, documento de avaliação, roteiros, formulários e pacote verificável para o responsável. Não simule aprovação, profissional externo ou criança, não publique novos conteúdos sem o gate de curadoria. Não coletar dados identificáveis de crianças em teste, issue, log, IA ou commit.

## 9. Condição objetiva de encerramento

Continue enquanto houver tarefa implementável ou teste verificável, inclusive depois de retomar sessão. Se limite de contexto/tempo chegar, faça checkpoint e retome automaticamente quando o harness puder, ou informe o comando/mensagem curta de continuação e próximo ID. Não confundir interrupção técnica com entrega.

Somente declarar **GO técnico local** quando todos os passos técnicos obrigatórios passaram e suas evidências se referirem ao candidato exato. Somente recomendar GO de produto após todos os P0/P1 obrigatórios e os gates G0–G7 externos efetivamente aprovados. Se depender de ação humana, declare **NO-GO de produção / pronto para homologação externa** ou outro estado real, não "finalizado 100%".

Entregue relatório final: HEAD e base, commits/diffs, ledger 01–56, checklist G0–G7, matriz por faixa/jogo/habilidade BNCC com fonte oficial/limitações, falsos positivos e negativos, resultados de testes (pass/fail/blocked/not verified), PWA/rollback/segurança, screenshots, riscos, artefato local SHA256 e instruções de dev/build/test, issues correspondentes e decisões pendentes. Se push permitido, links para commits/CI e candidato, sem deploy. Nunca alterar main/produção ou dar release automática.

**Agora comece de verdade: prepare o ambiente, valide a baseline, reconcilie o ledger, execute o primeiro passo pendente e continue até finalizar tudo que for autonomamente comprovável.**
