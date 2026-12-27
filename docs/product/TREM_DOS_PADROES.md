# Trem dos Padrões

A etapa 25 do [Plano Diretor](APRINCAR_PLANO_DIRETOR_2_A_14.md) propõe duas formas de praticar regras repetitivas com crianças de 4 a 8 anos. As fases 1 a 4 trabalham duplas de elementos distintos (AB). A partir da fase 5, os grupos têm três elementos distintos (ABC). As habilidades já declaradas são `logic.patterns.ab` e `logic.patterns.abc`.

## Experiência

- **Completar uma lacuna** permite escolher uma peça por toque, arraste ou teclado. A primeira repetição fica visível. O espaço vazio alterna entre o fim e o interior do trem. Após a primeira fase há três escolhas, incluindo uma peça de fora da dupla nas fases AB. As cores mudam entre fases. A forma de cada símbolo permite distinguir as peças sem depender da cor.
- **Criar meu padrão** permite escolher entre quatro símbolos para montar uma dupla ou um trio e repetir o mesmo grupo duas vezes. Qualquer ordem inicial de símbolos distintos serve. Uma dupla ocupa seis vagões e um trio ocupa nove. Para experimentar a outra atividade antes de conferir, use **Desfazer** até esvaziar os vagões e escolha **Completar lacuna**. A lacuna original é preservada.
- **Conferir** fica disponível quando o trem está completo. Escolher e desfazer peças não gera avaliação. O primeiro erro permite editar. Depois do segundo, a pista marca uma repetição indevida no primeiro grupo ou indica qual peça comparar com o grupo de referência. Reenviar a mesma composição sem mudança não cria nova tentativa. A rotação preserva o grupo, as escolhas, o foco e a pista.
- A pergunta **Que grupo se repete?** convida a criança a explicar a regra. Fora da tela, um adulto pode combinar gestos. Por exemplo, bata palmas, toque os joelhos e repita a dupla duas vezes. Depois acrescente um terceiro gesto, como levantar as mãos. Convide a criança a inventar outra regra, ensiná-la a alguém e identificar o que foi trocado em uma repetição. A fala e a atividade física não são capturadas nem avaliadas pelo jogo.

## Interpretação dos registros

O campo `assessment` distingue `pattern-gap` de `pattern-construction`. A lacuna preserva os identificadores do símbolo escolhido e do esperado. Na construção, o [contrato de evidência](EVIDENCE_METADATA_CONTRACT.md) guarda a extensão do motivo e a modalidade de confirmação, sem enviar a sequência criada. A avaliação ocorre apenas ao conferir a sequência completa. A troca de fase e a pausa seguem o fluxo de confirmação do jogo.

O campo `retry` indica nova tentativa. `visualCueShown` e `scaffold` indicam uma pista visual efetivamente oferecida. Uma repetição sem pista é enviada como não independente e sem pista. O aplicativo normaliza essa combinação para `guided` e reserva `hint` para a assistência visual. Dois acertos isolados não consolidam a habilidade. As duas atividades pertencem ao mesmo jogo e, portanto, ao mesmo contexto de progresso.

O alinhamento proposto com EF01MA10 e EF02MA11 trata de completar e produzir sequências repetitivas. EI03ET07 tem papel de apoio à sequência. Completar uma lacuna ou produzir um padrão não comprova explicação oral, domínio de regras recursivas ou transferência para outros contextos. A adequação por idade e a interpretação pedagógica dependem de validação especializada. A presença de uma instrução escrita não indica aprovação de gravações.

## Verificação local

```sh
npm run build:games
npm --prefix games/official test
node --experimental-strip-types --test packages/core-tests/pattern-construction.test.ts packages/core-tests/progress-engine.test.ts packages/core-tests/sdk-protocol.test.ts
npx playwright test --workers=1 e2e/pattern-*.spec.ts
```

Os cenários verificam as duas extensões de motivo, edição livre, erro e pista após a segunda tentativa, navegação por teclado, toque, rotação, pausa, ausência de prêmio com confirmação pendente e registros no IndexedDB. O modo de construção mede os alvos e a área disponível em retrato, paisagem, tablet e desktop. O teste independente do aplicativo cobre também janelas compactas de 320 × 568 e 568 × 320.
