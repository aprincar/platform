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

Em uma árvore limpa, com os navegadores e dependências preparados, execute a partir da raiz. As portas 4173 e 4174 precisam estar livres.

```sh
node --test validation/checkpoint/*.test.mjs
node validation/checkpoint/run-e2e.mjs ../aprincar-audit/integral/$(git rev-parse HEAD)/suite 16 1
```

O último argumento define um ou dois workers. Cada lote tem um diretório próprio para log, JSON e rastreamento das falhas. Repetir o mesmo comando aproveita somente os lotes completos do mesmo SHA e configuração, após conferir os hashes. Uma nova execução conserva as falhas anteriores para investigação. Se o SHA, o navegador ou a divisão mudar, use outro diretório. O programa descobre a lista completa a cada rodada e rejeita omissões, duplicatas, retries, casos pulados e erros globais. Uma aprovação dos lotes cobre a suíte E2E padrão. Os testes de PWA, desempenho, reinício e os demais gates são independentes.

O JSON associa o aceite e os riscos de cada linha do Plano Diretor à etapa correspondente. Se o diretório da auditoria contiver `issues.json` e `prs.json` exportados com GitHub CLI, o campo `tracker` informa as ligações por número, as issues fora do ledger e as referências ausentes. Os PRs são vinculados por número, inclusive o intervalo de dependências. O resultado de CI de uma branch remota não é transferido ao checkout local. Encerramento de issue não promove uma etapa.
