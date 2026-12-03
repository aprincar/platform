# Linha única de desenvolvimento da primeira produção

- Branch de trabalho: `develop`, criada no HEAD de `feat/production-v5-integration`, com todo o histórico preservado.
- PR agregador: #101, destinado à `main`; #88 foi encerrado como substituído. Nenhuma nova branch de implementação até o encerramento da primeira produção.
- A main permanece como linha publicada; preservar merge commits.

## Reconciliação

- #35 e #67: commits originais já ancestrais da branch de produção; interface e jogos integrados, com correções posteriores.
- #68: script de arquivamento incorporado, com gate de ancestralidade de todas as refs antigas. Não autoriza exclusão sem backup.
- Roadmap: script Projects v2 incorporado; milestones/labels já provisionados. Workflow administrativo temporário não deve ser incorporado.
- Branch de preservação: manifesto de refs e histórico incorporados. Workflow temporário não deve ser repetido.
- V1.1 metadata/learning: histórico preservado; usar catálogo canônico de 14 jogos em vez dos snapshots antigos de 10. Testes de recomendações por contexto recuperados. Missões persistidas por perfil sem produzir evidência de domínio. As outras mudanças antigas não são reintroduzidas automaticamente.
- Branches de diagnóstico do Pages e redesign: históricos preservados; workflows antigos substituídos pelo pipeline da main e checks atuais.

Atualizações major de dependências são avaliadas no #59; não misturar upgrades incompatíveis com a primeira produção.

## Dependências

Os PRs Dependabot #89–#94 foram redirecionados para `develop`. Não foram integrados: as bases são antigas e os upgrades major exigem validação de compatibilidade e regeneração do lockfile. O alvo das próximas propostas npm é `develop`.

O grupo #25 de minor/patch será atualizado no lockfile desta mesma branch e validado com a suíte completa. Propostas de upgrade major #9, #13, #16, #17, #21, #22, #23 não fazem parte desta produção inicial: TypeScript, Vite, ESLint, lint-staged, lucide-react, plugin React e tipos Node permanecem nas majors suportadas pelo stack atual. Reavaliar em #59 após a primeira produção, exceto se uma correção de segurança exigir mudança antes. Não considerar as vulnerabilidades moderadas resolvidas sem nova evidência.

Atualização compatível executada no run [46051826868](https://github.com/aprincar/platform/actions/runs/46051826868): router 1.170.46, React/React DOM 19.3.1 e Dexie 4.4.7 já resolvidos no lockfile. Mantine core/hooks/notifications permaneceram em 9.5.2; a atualização conjunta para 9.7.2 ainda precisa de validação (peer dependencies entre os três pacotes). O PR #25 é substituído pelo #88; a pendência de Mantine continua rastreada em #59. Não considerar a atualização ou a RC homologada até a suíte final passar.

## Limpeza de referências históricas

A reconciliação foi verificada por ancestralidade; as nove refs de produto antigas não contêm commits exclusivos. O script `scripts/prune-reconciled-branches.sh` oferece execução em modo plano por padrão e, com `--apply`, remoção atômica das refs previamente verificadas. Confere SHA esperado, ancestralidade, PRs abertos (origem e destino), remoto canônico e mudanças concorrentes. Não remove `main`, `develop`, tags, repositórios ou refs Dependabot. O workflow Pages usa o SHA fixo do preview, que permanece alcançável pela develop.

```bash
bash scripts/prune-reconciled-branches.sh --plan
bash scripts/prune-reconciled-branches.sh --apply
```

A limpeza remota das nove branches foi executada com sucesso no [workflow 46429399197](https://github.com/aprincar/platform/actions/runs/46429399197), em 30/11/2026. Os commits continuam alcançáveis pela `develop`. A rotina temporária foi removida após a execução. Permanecem `main`, `develop` e as refs automatizadas do Dependabot; não criar branches de produto adicionais. A configuração de atualizações limita as propostas simultâneas a duas e adia upgrades major e minor do Three.js pré-1.0.
