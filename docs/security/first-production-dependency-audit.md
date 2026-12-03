# Auditoria de dependências — primeira produção

Issue #59. Baseline consolidada: `2f92a53efafadabdd08b8cb02f7133df51ed4941`.

## Evidência reproduzível

[Workflow 46035880712](https://github.com/aprincar/platform/actions/runs/46035880712) executou npm ci, auditoria JSON antes/depois, npm audit fix sem force, reinstalação, auditoria high, check da plataforma e paridade dos snapshots. O lockfile não mudou.

| Severidade | Antes | Depois |
| ---------- | ----: | -----: |
| Crítica    |     0 |      0 |
| Alta       |     0 |      0 |
| Moderada   |     4 |      4 |
| Baixa      |     0 |      0 |

Os quatro findings decorrem da cadeia de build: vite-plugin-pwa → workbox-build → glob → minimatch. Os advisories reportados incluem GHSA-3g3m-2fjr-6pw4 e GHSA-g3hv-75wg-m249. Não há correção compatível demonstrada por npm audit fix. Não usar --force nem substituir transitivos por majors incompatíveis sem prova.

O runtime é uma PWA estática; a cadeia acima é utilizada no build. Isso reduz a superfície exposta ao usuário final, mas não elimina o risco de processamento de entradas maliciosas no build. Manter CI isolado, não processar entradas arbitrárias de terceiros com credenciais de publicação e rever as dependências antes da RC. Aceitação do risco residual requer revisão explícita, não é automática.

## Dependabot

PRs #53 (Vite 7.3.7), #48 (source-map-js 1.2.2) e #46 (brace-expansion 1.1.21) foram substituídos por resoluções posteriores na main: 7.3.8, 1.2.4 e 1.1.22 respectivamente. As demais atualizações de grupo/major devem ser revisadas separadamente, sem inclusão indiscriminada na primeira produção.

## Gate

Reexecutar auditoria completa, CodeQL e CI no SHA candidato à produção. Não considerar #59 encerrada até registrar os riscos restantes e revisar os PRs pendentes.

## Reconciliação de #89 — 30/11/2026

Baseline `1e42569`: CI completa, CodeQL, Security checks, Dependency Review e build Pages aprovados. React/React DOM, Router e Dexie já atualizados. Mantine core/hooks/notifications/store 9.8.2 reconciliados como uma única instalação raiz, com type-fest 5.10.0 e Floating UI 0.27.20, preservando o restante do lockfile. O lockfile foi reconciliado a partir dos metadados e integridades do PR #89, não regenerado localmente; exigir npm ci, CI/E2E, auditoria e revisão de contexto antes de aceitar. Three e @types/three permanecem 0.180.0: migração pre-1.0 para 0.187.0 adiada em #59. Nenhuma mudança nos artefatos dos jogos.

## Advisory crítico — 01/12/2026

O run 46628871041 encontrou CVE-2026-137199 / GHSA-ghv9-86vm-4v8m em cross-spawn 7.0.6, além das quatro moderadas anteriores. A correção 7.1.0 consta no advisory oficial e no registro npm. O lockfile foi atualizado somente nesse pacote, com integridade obtida do registro, sem alterar as dependências transitivas ou forçar majors. Exigir npm ci e auditoria verde no novo SHA; não publicar enquanto houver high/critical.

## Candidato verde e correção compatível — 03/12/2026

O SHA `637eb8febb293964d9168c1d7d837fcee3dcf9ef` passou nos seis workflows, incluindo 109/109 E2E. A auditoria registrou zero high/critical e cinco moderadas; a nova ocorrência era Terser 5.51.2 (GHSA-6jpm-p5cq-9q44, corrigida a partir de 5.51.3).

A [proposta de reparo](https://github.com/aprincar/platform/actions/runs/47111785702) executou npm audit fix sem force, gerando um diff de três linhas do lockfile (versão, URL e integridade do Terser 5.51.4). O npm ci, a auditoria high/critical, a verificação das versões, o typecheck, os snapshots oficiais e o build passaram com a proposta. O diff exato foi incorporado após conferir a identidade dos blobs Git. Nenhum pacote direto ou outro pacote do lockfile foi alterado.

Restam quatro findings moderados associados a glob 11.1.0 e minimatch 10.2.6 na cadeia Workbox/PWA. Workbox-build 7.4.1 exige glob ^11.0.1; o advisory de glob tem correções nas linhas 13.0.7 e 14.0.2, e a correção de GHSA-c859-jr93-m5j4 exige minimatch 11.0.8. Não usar override major sem comprovar compatibilidade. O npm audit fix não resolveu esses quatro findings. Manter #59 aberta até decisão explícita de risco ou correção validada. A CI integral deve ser reexecutada no SHA que incorpora o lockfile.
