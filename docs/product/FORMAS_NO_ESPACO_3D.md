# Formas no Espaço 3D

## Objetivo e alcance da etapa 34

A criança de 5 a 9 anos procura um cubo, uma esfera, um cone ou um cilindro a partir do nome do sólido. Pode girar as opções livremente para comparar superfícies, bases e vistas. A pergunta de reconhecimento permanece a mesma em WebGL e na projeção interativa em Canvas 2D.

O acerto confirmado relaciona o sólido a um objeto cotidiano. Após três acertos, a pausa convida a apontar outro objeto com a mesma forma. Um adulto pode oferecer um dado, uma bola, uma casquinha e uma lata para observar de frente e de cima. Ao girar a lata, por exemplo, pode perguntar como identificar a base circular e o que muda na vista lateral. A conversa é facultativa e não gera pontuação.

O alinhamento proposto no [Plano Diretor](APRINCAR_PLANO_DIRETOR_2_A_14.md) inclui EI03ET01/05, EF01MA13 e EF02MA14. Um registro de reconhecimento não comprova nomeação espontânea, manipulação de objeto físico ou domínio de planificações. Blocos retangulares, pirâmides e planificações exigem tarefas próprias para a expansão EF03MA13/14. A adequação pedagógica e o teste presencial com objetos reais continuam sujeitos a validação humana.

## Interação e registro

- Arrastar e usar setas gira a cena sem escolher. Para escolher, toque e solte na mesma forma ou use Enter ou Espaço no botão com foco. Um segundo toque simultâneo, cancelamento, perda da captura, perda de foco ou redimensionamento interrompe a escolha. O limiar de arraste inclui a posição final, mesmo se não houver evento intermediário.
- Cada rodada começa com uma inclinação comum a todas as opções. O sorteio separa posição, resposta e paleta. Uma forma que reaparece na próxima rodada da visita troca de cor. Depois de dois erros, o jogo amplia e ilumina a opção correta e informa a dica. A resposta seguinte tem assistência visual.
- Somente a escolha envia evidência de reconhecimento. O [contrato de metadados](EVIDENCE_METADATA_CONTRACT.md) mantém apenas fase, alvo e seleção. Um acerto depende de confirmação da evidência, identificação dessa evidência e confirmação da recompensa. A posição, os ângulos, as cores e o modo de renderização ficam no navegador.
- Sem WebGL, só a escolha explícita **Explorar em 2D** inicia a atividade. A plataforma continua medindo tempo de tela. Se a imagem falhar durante uma rodada, o jogo suspende as escolhas. É possível aguardar a restauração, escolher a projeção 2D ou sair. A troca de vista mantém o desafio, o giro, a ajuda, as tentativas e uma eventual confirmação em curso. Nenhum novo pedido é criado pela troca.

## Equivalência das vistas

As duas vistas usam as mesmas malhas, câmera ortográfica, projeção dos centros, seleção por raio e controles de teclado. A projeção paralela evita o achatamento de uma esfera na borda de uma tela larga. A vista 2D desenha as faces visíveis dos sólidos convexos e a silhueta circular da esfera com iluminação. A iluminação difere entre renderizadores. A geometria e as respostas são compartilhadas.

A densidade do desenho é limitada a duas vezes a resolução CSS. A vista 2D e a preferência por movimento reduzido redesenham somente quando o estado muda. A animação automática para quando a página fica oculta, a imagem é interrompida ou a pausa está aberta.

## Verificação reproduzível

Na raiz do repositório, gere os pacotes e rode as verificações com as dependências instaladas e o navegador disponível.

```sh
npm run build:games
npm --prefix games/official test
npm --prefix games/official run validate
npx playwright test --workers=1 e2e/spatial-*.spec.ts e2e/webgl-unavailable.spec.ts
npx playwright test --workers=1 e2e/finite-rounds.spec.ts e2e/gameplay-families.spec.ts --grep '3D'
```

- `spatial-seeds` carrega o jogo gerado 30 vezes na fase 1 e 30 vezes na fase 5. Cada execução controla o relógio inicial e fornece a fase sem confirmar evidências. Os arquivos `draws.json` registram opções, cores, ângulos e posição da resposta. A amostra detecta associações fixas sem pretender provar independência estatística.
- `spatial-framing` e `spatial-alternative` medem pixels renderizados em 320 × 568, 390 × 844, 568 × 320, 844 × 390, 820 × 1180 e 1280 × 800. Conferem margens, separação, proporção circular, alvos de pelo menos 64 px, escala do desenho, instruções ampliadas a 200% em 320 × 568, giro, dica e ausência de animação ociosa com redução de movimento.
- `spatial-gestures` e `spatial-keyboard` cobrem toque, mouse, teclado e interrupções. `spatial-context-loss` usa a extensão do navegador para perda e restauração do contexto. Verifica a troca de vista durante uma dica e durante a espera pela confirmação do aplicativo.
- `webgl-unavailable` abre o Chromium com WebGL desativado. `spatial-alternative` usa o mesmo recurso no Chromium e simula no WebKit a resposta nula para a solicitação de contexto WebGL. O Canvas 2D é real nos dois navegadores. `spatial-evidence-unconfirmed` cobre os retornos ausentes, as retentativas e a prevenção de duplicação.

Esta atividade visual ainda requer avaliação com crianças e profissionais de acessibilidade. A operação por teclado e a instrução falada não demonstram equivalência para crianças cegas. Bateria, temperatura, GPU e legibilidade sob luz ambiente devem ser verificadas em aparelhos físicos.
