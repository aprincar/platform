# Retomada da homologação local

A fonte do estado é `docs/product/APRINCAR_EXECUTION_STATUS.md`. Os registros mais antigos dão contexto à fila atual. Em cada retomada confira o branch, o estado do checkout, a ponta de develop e o conteúdo das árvores em uso antes de integrar. Não altere um checkout em uso por outra execução.

```sh
git status -sb
git fetch --no-tags origin develop
git log --oneline --left-right develop...HEAD
node --test validation/checkpoint/ledger.test.mjs
node validation/checkpoint/status.mjs
```

O último comando confere os 56 IDs, a ordem das dependências, os oito gates e a existência dos commits na árvore local. Identifica as mudanças de cada referência, o primeiro item aberto e as etapas cujos pré-requisitos de encerramento passaram. O histórico Git completo é necessário. É possível trabalhar em subatividades independentes nas demais etapas enquanto houver dependências pendentes.

Para vincular os comprovantes de uma auditoria ao candidato congelado, execute na raiz:

```sh
node validation/checkpoint/status.mjs ../aprincar-audit/integral/95fcd66 95fcd66
```

O argumento final identifica a revisão que está sendo analisada. O padrão é HEAD. As pastas guardam um SHA de 40 dígitos e um recibo por bateria, com uma linha por comando no formato `nome código_de_saída`. O verificador confere o SHA testado, calcula a impressão digital dos logs e valida o hash do ZIP. Um código de saída não zero permanece registrado, mesmo quando uma nova execução em outra pasta é bem-sucedida. Uma bateria incompleta ou de outra revisão não recebe aprovação. Verifique também o conteúdo dos logs, as capturas e a procedência da árvore que produziu os dados. O relatório não promove o estado do plano, publica dados ou concede GO.

O ensaio PWA, o reinício e a medição de ciclos usam o App com base `/`. Se o último comando foi `npm run build:cloudflare`, restaure o preview na raiz com `npm run build -w @aprincar/app`. Os testes que importam arquivos Vite por `/@fs/` precisam do servidor de desenvolvimento. Para downloads no Chrome use um diretório temporário absoluto sem segmentos `..`.

## Regressão retomável do App e do Hub

Em uma árvore limpa, com os navegadores e dependências preparados, execute a partir da raiz. As portas 4173 e 4174 são os padrões. Se estiverem ocupadas, informe uma porta alternativa para App e Hub, em ordem, sem parar o processo que as ocupa.

```sh
node --test validation/checkpoint/*.test.mjs
node validation/checkpoint/run-e2e.mjs ../aprincar-audit/integral/$(git rev-parse HEAD)/suite 16 1
# ou, em portas livres alternativas:
node validation/checkpoint/run-e2e.mjs ../aprincar-audit/integral/$(git rev-parse HEAD)/suite 16 1 43173 43174
```

O argumento após a pasta define a quantidade de shards e o próximo define um ou dois workers. Os dois argumentos opcionais seguintes escolhem as portas App e Hub; também é possível usar `APRINCAR_E2E_APP_PORT` e `APRINCAR_E2E_HUB_PORT`. Portas devem ser distintas e estar entre 1024 e 65535. Em host sem instâncias inotify disponíveis, `APRINCAR_E2E_POLLING=1` troca apenas a observação de arquivos dos servidores Vite para polling; o padrão continua sendo watcher nativo e o modo fica registrado no manifesto. Cada lote tem um diretório próprio para log, JSON e rastreamento das falhas. Repetir o mesmo comando aproveita somente os lotes completos do mesmo SHA, navegador, par de portas e modo de watcher, após conferir os hashes. Uma nova tentativa com configuração diferente usa outra pasta e conserva os recibos anteriores. O programa descobre a lista completa a cada rodada e rejeita omissões, duplicatas, retries, casos pulados e erros globais. Uma aprovação dos lotes cobre a suíte E2E padrão. Os testes de PWA, desempenho, reinício e os demais gates são independentes.

O JSON associa o aceite e os riscos de cada linha do Plano Diretor à etapa correspondente. Se o diretório da auditoria contiver `issues.json` e `prs.json` exportados com GitHub CLI, o campo `tracker` informa as ligações por número, as issues fora do ledger e as referências ausentes. Os PRs são vinculados por número, inclusive o intervalo de dependências. O resultado de CI de uma branch remota não é transferido ao checkout local. Encerramento de issue não promove uma etapa.

### Conferir os lotes sem iniciar novos testes

```sh
node validation/checkpoint/status.mjs ../aprincar-audit/integral/c120f29 c120f29
# Pin auditado fora do repositório, quando ainda não foi incorporado ao verificador versionado:
node validation/checkpoint/status.mjs ../aprincar-audit/integral/fe20c3b-e2e fe20c3b /caminho/para/pin.json
```

O campo `checks.e2e-batches` mostra o total de cenários esperados, os lotes conferidos, as pastas sem recibo e o SHA-256 de cada arquivo lido. Em `c120f29` a descoberta sem filtro trouxe 471 cenários. Dois pertencem ao Hub, em `hub.spec.ts` e `brand-integrity.spec.ts`, e 469 ao App. Ambos os grupos precisam passar juntos. Se já existir `e2e-exit`, as verificações individuais originais continuam valendo. O programa nunca combina uma metade de cada bateria nem altera o GO.

O verificador compara `sha`, `suite-sha`, `suite/manifest.json` e os recibos com o commit completo e com a referência versionada em `suite-references.json`, ou com o pin JSON externo explícito como terceiro argumento do status. Esse pin deve ser produzido em checkout confiável e limpo do SHA exato por `node validation/checkpoint/pin-suite.mjs`, revisado e preservado junto aos recibos. O executor confere o hash da configuração temporária de Playwright e garante que os comandos dos dois servidores e o URL do App usam as portas declaradas no manifesto. O arquivo `cases.json` deve vir de `playwright test --list --reporter=json` no candidato sem filtros. O Playwright marca como pulados os itens de uma listagem. Cada execução real exige uma única resposta aprovada na tentativa zero, sem erro global, caso pulado, falha esperada, resultado instável ou duplicação. Os IDs, arquivos, posições, grupos e títulos têm de corresponder ao inventário. Cada log do relator `list` precisa confirmar o mesmo conjunto do JSON.

Guarde os caminhos absolutos usados pelo executor e seus arquivos originais. Para o fechamento, preserve em `suite.log` a saída integral de `run-e2e.mjs`, com o cabeçalho e o resumo JSON sem faltas. O processo que invocou o programa deve gravar em `suite-exit` a linha `suite <código real de saída>`. Sem o recibo final a execução permanece pendente. Uma pasta de execução interrompida sem resultado, saída ou indicação de falha fica visível em `unfinished`. Ela não contribui com cenários. Uma segunda conclusão, falha registrada ou recibo extra invalida a bateria.

Para registrar a referência de outro candidato, execute `node /caminho/do/verificador/validation/checkpoint/pin-suite.mjs` na raiz de uma árvore confiável e limpa daquele commit. Use o mesmo Node, Playwright e caminho explícito em `PLAYWRIGHT_EXECUTABLE_PATH` da execução com sandbox. A ferramenta apenas lista os casos e consulta a versão do navegador. Revise a lista completa e a divisão entre App e Hub antes de incorporar o registro emitido ao arquivo de referências do verificador em um commit posterior. Nunca obtenha a referência a partir dos próprios recibos. Sem uma referência única para o SHA, o estado é `NOT_VERIFIED`.

Os hashes conferem integridade local. O hash do navegador cobre o arquivo indicado pelo executor, que pode ser um lançador. Os recibos locais não têm assinatura externa. A procedência da árvore e do ambiente segue sujeita à revisão. A verificação não substitui os demais gates, a inspeção visual ou a homologação em dispositivos.

### Leitura das evidências por etapa

O campo `steps[].relatedChecks` aponta para as entradas correspondentes em `checks`. Cada entrada com comprovante traz revisão, código de saída, caminho do artefato e SHA-256. Verifique se o campo `proof` corresponde a `candidate`. O arquivo `manual-exit` pode registrar `journeys-build`, `journeys`, `scale-chrome`, `scale-webkit`, `voices` e `soak`, um par de nome e código de saída por linha. Guarde os logs originais, o SHA em `sha` e a revisão do ensaio de voz em `audio-sha`. A simulação de incidente usa `incident-exit` e `incident.json`.

Os controles locais de exportação/exclusão de dados e a recuperação de quota usam `privacy-exit` com `privacy <código>` e `privacy.log`. O recibo cobre exclusão por perfil, exclusão total concorrente entre abas, falha transacional sem exclusão parcial e quota offline; não representa análise jurídica ou auditoria física de egress.

O vínculo serve para localizar os testes pertinentes. O aceite de cada etapa continua dependendo do critério no plano e das verificações externas aplicáveis. As listas vazias das etapas 52 e 56 reservam o piloto consentido e a revisão após o GO. Nenhum recibo local substitui essas atividades.

### Matriz complementar de telas

Após `npm run build`, use `npx playwright test -c validation/viewports/playwright.config.ts`. A matriz contém 135 casos por motor, com contexto novo por jogo e dimensão. Observe as capturas da entrada, progresso, contagem anunciada e saída e os anexos de origens de rede observadas. A inspeção visual é humana ou assistida e precisa ser registrada separadamente. O teste observa requisições expostas ao Playwright e não substitui auditoria de rede no dispositivo. A matriz tampouco substitui as provas de cada mecânica na suíte principal.

Para registrar cada motor em uma árvore limpa do SHA indicado por `sha`, use `--project chromium` e `--project webkit`, com diretórios externos distintos em `--output`. Salve os logs em `view-chromium.log` e `view-webkit.log`, com uma linha por motor em `view-exit`, nome sem extensão e código de saída. Não misture campanhas ou revisões.
