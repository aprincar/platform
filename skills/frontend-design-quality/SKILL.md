---
name: frontend-design-quality
description: 'Planeja, desenvolve, renderiza e audita front-end responsivo e acessível usando o design system existente e as diretrizes oficiais Apple HIG, Material Design 3, Fluent 2 e Carbon. Acione para criar ou alterar telas, componentes, jogos web, dashboards, fluxos, tokens, layout, acessibilidade, design review, regressões visuais, screenshots e QA de mobile/tablet/desktop.'
---

# Front-end Design Quality — proposta reutilizável

## Contrato

Leia primeiro AGENTS.md/instruções do projeto e DESIGN.md, docs de design, referência de marca e tokens reais. Não substitua design system por preferência pessoal. Em missão apenas de planejamento, não altere código ou instale esta skill. Em implementação, respeite branches, concorrência, publicação e arquivos protegidos. Não copie interfaces proprietárias; componha identidade original sem perder decisões aprovadas.

## Selecionar a referência primária

- Apple HIG (hierarquia, controles diretos, foco visual, safe area, adaptação): https://developer.apple.com/design/human-interface-guidelines/layout ; https://developer.apple.com/design/human-interface-guidelines/game-controls
- Material 3 (layout adaptativo, semântica de cor, estados e componentes multiplataforma): https://m3.material.io/foundations/desktop
- Fluent 2 (organização da informação, ritmo, espaçamento base 4px): https://fluent2.microsoft.design/layout
- Carbon (grade espacial, informação densa, tabelas, dashboards): https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview
  Escolha uma referência principal e use princípios complementares. Não misture bibliotecas nem copie paletas. Considere público, stack, domínio, densidade, dispositivos, acessibilidade e manutenção. Siga DESIGN.md existente; se faltar e escopo permite, proponha/crie-o com fontes oficiais, critérios e tokens.

## Workflow obrigatório

1. Descubra projeto, stack, componentes, docs, estado Git e contratos de produto; delimite telas e preserve visual lock. Leia issue e teste baseline. Identifique dispositivos/faixas, tarefa primária, estados e restrições.
2. Especifique layout responsivo, grid/gutter, tipografia, cor semântica, spacing, radius, shadow, targets, breakpoints, foco, estados e feedback. Capture baseline estreito, tablet e desktop. Reuse componentes/tokens, não biblioteca nova.
3. Defina critérios: nenhum overflow horizontal acidental, overlap/clipping de controles, legibilidade, contraste, tab/focus, hit region, teclado/touch equivalentes quando aplicável, safe area, zoom/text-size, reduced motion, loading/empty/error/disabled/offline. Não adicione texto/badges sem finalidade.
4. Implemente somente se autorizado; use layout intrínseco, CSS Grid/Flexbox, media/container queries e tokens semânticos. Mantenha comportamento. Não altere branch concorrente, marca ou contrato sem necessidade.
5. Execute página de verdade no browser. Priorize Playwright do projeto. Capture baseline e novo resultado com SHA, viewport, DPR, estado, tema, browser. Teste 320 e 390 CSS px, landscape, 768/820 tablet, 1280+ desktop; emulação hasTouch/isMobile e WebKit quando disponível. Redimensionamento não prova toque; emulação não prova aparelho real. Aferir foco, contraste, overflow, hit targets, textos longos, safe areas e screenshots; interaja de fato.
6. Inspecione imagens e compare com baseline. Identifique problema e corrija até a próxima renderização passar. Execute assertions geométricas e de estado; não use visual fake. Teste funcionalidade e integração; não remover asserts para obter verde. Se browser bloqueado, tente rota equivalente permitida e registre limitação.
7. Rode lint/typecheck/test/build + E2E/visual/offline aplicáveis. Reproduza regressão RED→GREEN, junte prints/logs e resultados, sem dados reais de criança. Declare PASS/FAIL/BLOCKED/NOT VERIFIED. Não publique sem autorização.
8. Registre SHA, escopo, tokens reutilizados, comparações e evidências, riscos, mudanças e gate humano caso visual lock alterado. Não certificar produto/BNCC/privacidade por testes técnicos.

## Aprincar

Use DESIGN.md e docs/design/DESIGN_SYSTEM.md, docs/design/VISUAL_REFERENCE_LOCK.md, docs/design/BRAND_GUIDELINES.md. Uma identidade, cinco jornadas 2–3 com adulto, 4–5, 6–7, 8–10, 11–14. Design amadurece de ações pictóricas até laboratório. Priorize brincar fora da tela nos pequenos, sem dark pattern, autoplay infinito, compra/ranking. Poppins local/licenciada, assets aprovados. Mínimo 44px host, preferir 48–56px criança. Mantenha contexto pedagógico (guia/acerto/chute não são domínio); detectar rabiscos por corpus, alternativas sensoriais podem avaliar outra habilidade. Preserve React/Phaser/Three.js e contrato SDK/PWA. Feedback, saída, pausa, ajuda, dados fictícios, dispositivo físico antes do GO.

## Integração nos agentes — proposta, não instalada

Fonte canônica: DESIGN.md e skills/frontend-design-quality/SKILL.md versionados após aprovação. Adaptadores pequenos sem duplicar regras:

- Codex: registrar skill na localização suportada pelo harness; AGENTS.md manda consultar DESIGN.md e acionar frontend-design-quality para UI.
- Claude Code: mapear SKILL.md em .claude/skills/frontend-design-quality/ via fluxo suportado e lembrete curto no CLAUDE.md.
- Muse e Antigravity: localizar mecanismo real de skills/rules/plugins da versão instalada, então usar caminho/link ou regra suportada; não presumir leitura automática da pasta Codex ou Claude.
- Maestro: skill router sinaliza UI/frontend/design/visual/Canvas, injeta localização do contrato, gate visual obrigatório.
  Validação por harness: iniciar tarefa simples "ajustar card mobile sem mudar a marca"; verificar ativação/leitura do DESIGN.md; teste de falha intencional de overflow; confirmar render/captura/revisão e bloqueio de conclusão sem evidência. Se sem suporte, fallback explícito no prompt/regras e gate CI. Integração não está instalada sem teste real.

## Checklist de entrega

- [ ] Design e tokens lidos, referência justificada.
- [ ] Baseline capturado e UI renderizada de verdade.
- [ ] Mobile, tablet, desktop e estados relevantes inspecionados.
- [ ] Interação, contraste, alvo/foco, layout, escala, offline e testes aplicáveis passaram.
- [ ] Evidências vinculadas a SHA, browser e viewport; limitações explícitas.
