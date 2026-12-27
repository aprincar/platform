# Migração local entre duas builds reais

Em 2026-12-27, `real-release-migration.spec.ts` passou duas vezes em Chromium sandbox (logs `run-6.log` e `run-7.log` em `/projetos/kiver/aprincar-audit/release-migration/`). O servidor HTTP local serviu **sem modificar os bytes** duas builds previamente geradas:

| Build | Código    | Pacotes | SHA-256 registry                                                   | SHA-256 sw.js                                                      | SHA-256 index.html                                                 |
| ----- | --------- | ------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| A     | `6d5ddb4` | 1.1.16  | `49277655fe75ddaa15ba4d4bdf270b54fb824ec8deec082683d0de2e8458773c` | `2242f238712b2cb8b13f19fa5738918d650f49e5f55f6acfc60daf15c1c6355a` | `ec532d73eb1109414a2bd1f0e12bd3321a8bfab3e50db7604123a9826e1687e0` |
| B     | `aa59e68` | 1.1.18  | `9e2c6e7ec1191b45c7055c1c877f1fd56be8bfa6637e7e271143770e61def5ca` | `590a34c057790807732f45048b6acf73cb819463b905ac9b3dc7e143c1292834` | `7f42125a652d6c51c88142cb1ba8c8ed92e64f69beade1a5f945fa3c4cbd2553` |

O teste verifica os hashes do HTML e manifesto canônico do Conte os Bichos contra cada registry, prepara esse jogo e Mundo das Cores, conclui uma rodada, e remove o download de Cores. Ele alterna A→B→A com duas abas e confirmação explícita no aviso; confere waiting, troca de controlador e preservação da segunda aba sem recarga. Compara o hash do shell em cache em cada ativação, verifica os bytes e manifesto do jogo nas versões A e B, e compara perfil, progresso, evidência e recompensa. O download removido permanece ausente e seu marcador de remoção permanece em ambas as transições. Após restaurar o catálogo de A, recarrega offline e reabre Conte os Bichos na fase 2.

A primeira tentativa verificou por engano o hash do manifesto formatado em vez do objeto JSON canônico (`run-1.log`); a segunda procurou o aviso na área protegida, onde ele é intencionalmente ocultado (`run-2.log`). Foram corrigidos somente o teste e o percurso de navegação. As duas execuções finais incluem a checagem do shell, das duas abas e dos dados.

Para reproduzir, mantenha builds independentes e informe seus diretórios `apps/app/dist` em `APRINCAR_RELEASE_A_DIR` e `APRINCAR_RELEASE_B_DIR`; execute `npx playwright test --config=playwright.pwa.config.ts real-release-migration.spec.ts`. O servidor local do teste usa a porta 4213. Os diretórios precisam conter os arquivos reais de cada build, sem substituir `sw.js`, registry, manifesto ou HTML por marcadores sintéticos.

Este ensaio não verifica ZIP de release, cabeçalhos Cloudflare/Worker, quota durante a migração, instalação em aparelho físico, WebKit ou todos os jogos. O teste usa localhost e cabeçalhos simples de cache, sem deploy; nenhuma aprovação de release é inferida. A etapa 47 permanece aberta até reunir os critérios restantes no candidato final.

## CI e referência de comparação

O job de verificação constrói a versão 1.1.20 a partir do ancestral `95fcd6602923159b430c93b8040d41d5c9c14cb9` em uma pasta temporária separada. Entrega ao Playwright os dois diretórios compilados. A falta desse ancestral interrompe o job. Ao integrar por squash ou trocar a referência, garanta que a revisão de comparação continue acessível no histórico e confira novamente os três hashes. No ensaio local de 27/12, a cópia extraída com `git archive` e a árvore isolada anterior produziram os mesmos bytes para registry, service worker e HTML, conforme `aprincar-audit/integral/ci45/hashes`. O CI remoto da integração continua pendente.
