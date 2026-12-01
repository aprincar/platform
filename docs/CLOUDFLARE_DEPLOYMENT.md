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

O workflow Cloudflare native release package gera o artefato do SHA revisado sem credenciais nem publicação. Para a etapa final, usar a API de upload de Static Assets ou a CLI Cloudflare com o Worker de assets e binding ASSETS; associar o domínio somente depois de validar o SHA, o catálogo, cada hash e os links profundos no Worker. A integração Git automática permanece bloqueada até autorização da organização; o pacote permite deploy independente dessa integração com credencial apropriada. Não reutilizar um token amplo de conta em código ou logs. Para rollback, restaurar a versão anterior do Worker e conferir o SHA; a origem antiga permanece disponível. A troca de origem não migra automaticamente IndexedDB: orientar exportação/importação de dados e não prometer continuidade automática.
