# Aprincar — DESIGN.md (referência de execução e revisão)

Referência: develop 9f7299f364b7, docs/design/DESIGN_SYSTEM.md, BRAND_GUIDELINES.md e VISUAL_REFERENCE_LOCK.md. Não modifica a implementação nem substitui decisões de marca existentes. O plano diretor foi aprovado para execução local; a revisão visual de mudanças significativas permanece obrigatória. Tornar este documento um ponto de entrada e consolidar um único arquivo de tokens consumido por App, Hub e jogos. O estilo deve ser original do Aprincar.

## 1. Referências e seleção

- Apple HIG: hierarquia, adaptação, safe areas, feedback visível, controles de jogo, divulgação progressiva. https://developer.apple.com/design/human-interface-guidelines/layout e https://developer.apple.com/design/human-interface-guidelines/game-controls
- Material Design 3: componentes e estados adaptativos, arquitetura de layout por tamanho de janela e semântica de cor. https://m3.material.io/foundations/desktop
- Fluent 2: escala espacial base 4px, ritmo e foco; organização de ações e estados. https://fluent2.microsoft.design/layout
- Carbon: disciplina de grade de 8px, agrupamento de informação, dados densos e tabelas. Sua densidade é reservada às interfaces do responsável/Hub ou laboratório de adolescentes quando a tarefa exige. https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview e https://www.carbondesignsystem.com/building-blocks/foundations/spacing/overview
- Acessibilidade: https://www.w3.org/TR/WCAG22/
  **Decisão:** Material 3 como referência de adaptação web cross-platform; hierarquia/ergonomia HIG; Fluent para consistência de tokens e estados; Carbon para composição informacional em telas adultas. Não instalar quatro bibliotecas; não reproduzir UI proprietária. Reutilizar @aprincar/ui, CSS atual e identidade aprovada. Projetos externos podem escolher outra referência primária conforme público, stack e densidade.

## 2. Identidade, tokens e divergências

Visual Reference Lock determina Poppins, logo A azul/play amarelo, navy/blue, mascote de apoio, fundo claro, cards leves, radius alto e sombra discreta. DESIGN_SYSTEM v4 ainda cita Inter/Nunito e outras cores; CSS real usa Poppins remota e #2563eb. Resolver a divergência sem refazer marca.

- Tipografia proposta: Poppins local/licenciada para títulos e corpo, fallback system-ui; sem Google Fonts remoto. Pesos 400/500/600/700/800; carregar só necessários, subset pt-BR/licença. Letras pedagógicas revisadas por educador; fonte específica pode ser necessária.
- Primitivos atuais: light #f8fbff bg, #ffffff surface, #eff6ff muted, #0f172a text, #64748b text muted, #dce8f7 border, #2563eb primary/action, #1d4ed8 strong/hover, #ffffff on-action, #245cf6 focus, #fbbf24 sun, #10b981 leaf, #ef4444 coral, #7c3aed purple. Navy #17213D/Blue #4F6EF7 preservados no asset aprovado.
- Dark: #101426 bg, #191f36 surface, #252c48 muted, #f3f5ff text, #bac1d8 muted text, #333d61 border, #79a5ff primary, #a7c3ff action/focus, #101426 on-action.
- Contrast: #000 bg, #111 surface, #fff text, #eee muted, #ffe500 border/action, #000 on-action, #00ffff focus.
- Texto essencial normal ≥4.5:1, grande/controles essenciais ≥3:1 conforme WCAG; não cor como único indicador. Usar status semântico + texto/ícone. Validar combinações, não presumir.
- Temas system/light/dark/contrast. Cores dos mundos são acentos; não substituem estados e ação.

| Token          | Valores propostos e regra                                                                                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| space          | 0,4,8,12,16,20,24,32,40,48,64px. Base 4, composição maior em múltiplos de 8.                                                                                                                     |
| grid           | compact 4, medium 8, expanded 12 colunas; adulto pode usar 12/16 em dados densos; largura fluida.                                                                                                |
| gutter/padding | mobile 16, estreito 12; tablet 24, desktop 32; safe-area via env() + padding, sem cortes.                                                                                                        |
| radius         | 8 compacto, 12 controle, 16 padrão, 22/26 card infantil, pill apenas chips/botão adequado.                                                                                                       |
| shadow         | none, soft (0 8px 26px rgba(37,99,235,.08)), elevated (0 20px 55px rgba(37,99,235,.10)); dark/contraste adaptar bordas.                                                                          |
| text           | caption 12/16 (não instrução essencial), body adulto 16/24, infantil 18/26, label 16/22, título 24/30, hero 28/36–36/44 com clamp; 200% zoom.                                                    |
| touch          | piso host 44×44; criança 48–56px (2–5 preferir 56+); distância entre hit targets ≥8px quando possível; reorganizar landscape.                                                                    |
| input/CTA      | altura mínima adulto 44; criança 52/56; label acessível, pressed/focus/disabled.                                                                                                                 |
| focus          | 3px, offset 3px, sem esconder em overflow.                                                                                                                                                       |
| motion         | 0/100/180/240ms; reduced-motion → mínimo, sem loop decorativo, confetti controlado.                                                                                                              |
| sizes          | max conteúdo 1240px; linha leitura adulto ~65ch; bottom nav atual 74px + safe-area; stage recebe espaço real restante.                                                                           |
| breakpoints    | compact <600px; médio 600–839; expandido ≥840; amplo ≥1200. Preservar 768/820 atuais se mudança causar regressão; testar 320/360/375/390/412/430/568×320/667×375/844×390/768/820/1024/1280/1440. |

Extrair fontes de verdade de apps/app/src/styles.css, apps/app/src/theme.ts, @aprincar/ui e games/official/src/common; propor tokens em packages/ui sem reescrever jogos. Jogos geram subconjunto compartilhado/autocontido no build, sem import cross-origin. Variantes pedagógicas têm regras de desenho próprias. Criar validação contra hard-coded novo (whitelist de arte/dados/geometria e legados), teste de tema, snapshots; CSS Grid/Flexbox antes de dependências.

## 3. Composição das cinco jornadas

| Modo           | Layout e linguagem                                                                                    | Interação                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 2–3 com adulto | tela de adulto, cartões de atividade física, poucas escolhas, material/sugestão                       | tela opcional, sem loops, som sob demanda                 |
| 4–5            | ações pictóricas curtas, personagem discreto, instrução falada/visual                                 | grandes alvos, feedback sem vergonha, 1 tarefa por tela   |
| 6–7            | mundos/trilhas, texto simples com áudio opcional, progressão e objetivo                               | autonomia gradual, voltar/pausar sempre, prática sem nota |
| 8–10           | oficina, menos mascote, desafios com materiais/estratégias                                            | mostrar etapas, não infantilizar, dicas úteis             |
| 11–14          | laboratório, densidade moderada, cards sem ilustração infantil obrigatória, gráficos e texto legíveis | autonomia, interpretação/criação sem ranking              |
| Adulto/Hub     | supervisão, dados agrupados, tabelas, busca/filtros, transparência da evidência/offline               | ações destrutivas confirmadas, idade/limite protegidos    |

### Padrões

- Home: retomar voluntariamente ou descobrir; objetivo e próxima ação, sem CTA concorrentes/pressão social.
- Discover: elegibilidade por faixa e prontidão, objetivo/família/status offline antes de entrar; uma ação principal por card, largura suficiente.
- Play: cabeçalho mínimo, instrução simples, feedback visível, palco, desfazer/conferir/sair/pausar; caixas de toque sem sobreposição, erro indica próxima ação e mantém tentativa segura. Nada de autoavanço infinito.
- Trilhas: prática ≠ domínio; observação/ajuda explícitas, recompensa de esforço, sem perda por ausência.
- Biblioteca: offline pronto/baixando/atualização/erro e retry, espaço medido corretamente.
- Responsável: consentimento, controle etário, histórico interpretável, limite, exportação e remoção; nada identificável em diagnóstico público.
- Mobile: safe area/notch, teclado virtual, rotação e fullscreen; tablet usa espaço sem esticar; desktop intencional.
- Acessibilidade: roles/labels/estado, foco previsível, teclado/toque real, alternativa ao drag, zoom 200%, captions/texto/áudio, contraste e reduced motion. Alternativa sensorial não avalia automaticamente a mesma habilidade.

## 4. Ciclo obrigatório de QA

1. Antes de alterar página: ler DESIGN.md, referência de marca/componentes, issue/contrato pedagógico, Git; verificar frontend e estados, capturar baseline visual.
2. Planejar hierarquia, tarefa primária, estados/loading/empty/error/disabled/offline, interação/foco e variantes por faixa/tema. Reusar tokens.
3. Implementar só após autorização. Sem copiar software proprietário ou alterar marca sem decisão. Layout intrínseco, CSS Grid/Flexbox, media/container queries; evitar pixel hacks/larguras fixas.
4. Renderizar app real local (Vite ou build), não mock; testar onboarding fictício, Android Chromium/WebKit iPhone emulados, tablet, desktop. Estados, orientação, teclado, foco, tema, zoom; dispositivo físico no gate final.
5. Capturar screenshot e região do jogo, viewport/DPR/browser/OS/SHA/tema/estado/fixture. Contraste, target, overflow, logs de console e rede, fonte local. Playwright existente + regressões; não depender só de **APRINCAR_GAME_STATE**.
6. Inspecionar imagens: cortes, ritmo, hierarquia, CTA, legibilidade, alinhamento, densidade, safe area, tap/drag e estados. Corrigir e recapturar; visual lock exige revisão humana para diferenças relevantes.
7. Rodar lint/typecheck/unit/build, visual/E2E e PWA quando aplicável; preservar prints e logs com hash/SHA, antes/depois. PASS/FAIL/BLOCKED/NOT VERIFIED; não maquiar retry ou screenshot vazio.
8. Em planejamento, só inspeção/recomendação, nunca editar arquivo rastreado, instalar skill, commit, push ou deploy sem autorização.

**DoD:** código + resultado renderizado + teste semântico + evidência por dispositivo + tokens. Aprovação visual não representa homologação pedagógica.
