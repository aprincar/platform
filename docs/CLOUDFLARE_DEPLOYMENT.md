# Cloudflare Worker — Aprincar

Public URL: https://aprincar.kivervinicius.workers.dev/

The Worker `aprincar` currently proxies the published GitHub Pages build under `/platform/`, preserving paths and serving the App, Hub and game artifacts. The root redirects to that path. This is transitional hosting, not an independent static-assets deployment, and does not publish the unapproved V5 branch. Browser-local data remains scoped to each origin.

The source of the deployed handler is `deploy/cloudflare/worker.mjs`. The smoke workflow checks the public SHA, registry, App, Hub and request restrictions.

Native Workers Static Assets deployment is blocked because the GitHub organization repository `aprincar/platform` is not connected to the Cloudflare Git integration (API error 8000008). Authorize the repository in the Cloudflare dashboard before configuring an automated build/deploy. Do not embed API tokens in the repository. Keep development on `develop`; use a production build only after acceptance, preserving the existing Pages site until migration is verified.

## Publicação nativa planejada

Destino: Worker separado `aprincar-platform`, domínio personalizado `aprincar.kiver.dev`. Não modificar o Worker de proxy nem o domínio raiz. A publicação final depende do GO/NO-GO #85; não distribuir o laboratório de alfabetização sem revisão. O pacote nativo mantém App em `/app/`, Hub em `/hub/`, bundles compartilhados em `/extensions/` e SHA em `/production-sha.txt`. O Worker de assets trata links profundos da SPA sem devolver HTML para arquivos ausentes. Não há serviço de backend, telemetria infantil ou proxy remoto.

```bash
npm ci
npm run verify:official
node --test deploy/cloudflare/native-worker.test.mjs
npm run build:cloudflare
```

O workflow Cloudflare native release package gera o artefato do SHA revisado sem credenciais nem publicação. Para a etapa final, usar a API de upload de Static Assets ou a CLI Cloudflare com o Worker de assets e binding ASSETS; associar o domínio somente depois de validar o SHA, o catálogo, cada hash e os links profundos no Worker. A integração Git automática permanece bloqueada até autorização da organização; o pacote permite deploy independente dessa integração com credencial apropriada. Não reutilizar um token amplo de conta em código ou logs. Para rollback, restaurar a versão anterior do Worker e conferir o SHA; a origem antiga permanece disponível. A troca de origem não migra automaticamente IndexedDB: orientar a família a exportar a cópia dos dados na origem antiga e restaurá-la na nova, e preservar a origem antiga. Nada é transferido automaticamente.

## Gate de deployment

O workflow possui um modo de publicação manual exclusivo da main, com entrada `approved_sha` e ambiente `cloudflare-production`. Configurar esse ambiente com aprovação de release, a variável `CLOUDFLARE_ACCOUNT_ID` e o secret `CLOUDFLARE_API_TOKEN` com permissão Workers Scripts Edit limitada à conta de destino. O job compara o SHA aprovado ao checkout e ao bundle, exige CI, CodeQL, segurança e Pages aprovados no push da main e usa o protocolo de upload de Static Assets. O modo sem `--apply` é um dry-run sem credenciais e integra a geração do pacote. O deploy valida o SHA servido, rotas App/Hub e integridade de todos os jogos antes de associar o domínio por meio da integração Cloudflare. A associação de domínio é uma etapa administrativa separada. A origem antiga não é alterada.

A CI de pacote também executa smoke de navegador sobre os arquivos compilados e o mesmo handler do Worker, em servidor loopback. O teste verifica App, Hub, link profundo, serviço offline e jogo instalado. O laboratório de alfabetização é exposto exclusivamente nesse servidor local para teste, não no artefato público.

## Alternativa sem runner pago

Em um checkout limpo do SHA a homologar, com Node 22 e npm, execute:

```bash
npm run release:verify-local
```

O comando executa instalação reproduzível, testes unitários, typecheck, lint, formato, conteúdo canônico, paridade de snapshots, limites arquiteturais, build, PWA offline, E2E, auditoria high/critical, teste do Worker, empacotamento e smoke nativo (incluindo fixture do GameHost). Usa Chromium local; em Linux pode ser necessário instalar as bibliotecas do navegador com `npx playwright install --with-deps chromium`. Requer acesso normal ao Git e npm, mas não consome minutos de GitHub Actions. Em caso de sucesso grava um novo arquivo em `dist/local-release-verification/`, identificado por SHA e UUID, com hash do registry e etapas executadas. A saída informa o caminho exato. A gravação só é publicada após todos os passos concluírem; falhas não removem relatórios anteriores. Arquivos antigos, incluindo o caminho legado `dist/local-release-verification.json`, não representam o resultado da execução atual: confira SHA e data do arquivo recém-gerado.

Esse relatório é evidência local; os testes de navegador desse comando usam Chromium e não homologam WebKit. Ele não equivale ao CodeQL nem cria status verde artificial no GitHub. A aprovação humana da release, as proteções da main e a credencial restrita do Cloudflare continuam válidas. Após aprovação explícita do SHA e dos riscos residuais, o mesmo pacote pode ser publicado localmente via `node scripts/deploy-cloudflare.mjs --apply` com `APPROVED_SHA`, `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN` fornecidos de forma segura no ambiente. O deploy manual da CI permanece com os gates originais. Não é necessário contratar um runner para executar a validação técnica em uma máquina própria.

O pacote nativo valida o conjunto exato de IDs e habilidades autorizado pela política do catálogo em `games/official/scripts/release-catalog.mjs`. Sem fichas assinadas, o catálogo tem 14 jogos. Cada jornada 8–14 aprovada acrescenta um, e a alfabetização aprovada acrescenta três. Os cartões em família seguem a mesma regra em `app/guided.json`.

A validação do pacote Cloudflare usa a mesma função no build e no deploy: confere SHA, igualdade dos três registries, shells App/Hub, caminho e identidade de manifestos, publicador, habilidades e hashes dos bundles. O smoke remoto compara bytes dos registries/manifestos publicados e usa timeout por requisição. O smoke do Worker proxy compara o catálogo ao origin real, sem fixar 14 após expansão. Nenhuma alteração foi aplicada na conta Cloudflare nesta etapa; smoke remoto continua pendente.

A verificação pública somente leitura e a sequência operacional de diagnóstico/rollback estão em [Operação](OPERATIONS.md). O smoke não precisa de credencial nem coleta dados de crianças; deve ser reexecutado com o checkout do SHA restaurado após rollback. O teste de pacote nativo do SHA `12d1bbb` passou com 109 assets, 14 jogos e 6 testes de navegador. Isso não comprova deploy remoto.

## Geração dos jogos oficiais

Os bundles single-HTML e os registries do App/Hub são artefatos de build, não fontes versionadas. A fonte única fica em `games/official/src`, `games/official/config` e nos manifests de jogo. `npm run build:games` gera `games/official/games` e sincroniza os diretórios públicos do App/Hub; esses caminhos são ignorados pelo Git para evitar três cópias de cada jogo no repositório. `npm run build:cloudflare` executa a geração, valida os hashes e só então empacota o Worker. Os comandos `npm run dev` e `npm run dev:hub` também geram os jogos antes de iniciar o Vite. Não remova a etapa de geração dos pipelines de build/deploy.
