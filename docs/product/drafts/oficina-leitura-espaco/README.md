# Oficina de Leitura e Espaço — rascunho interno da etapa 42

Prévia privada de atividades para revisão na faixa de 8 a 10 anos. A escola, as personagens e os textos são fictícios e originais. Não há parecer docente, vínculo curricular aprovado ou publicação no App e no catálogo infantil. Uma escolha isolada, uma pista usada ou uma marcação feita por outra pessoa não demonstram domínio.

## Candidato de jogo

`situacoes.mjs` amplia o conteúdo desta pasta para o candidato `reading-workshop`: seis textos com três perguntas cada, quatro bilhetes para seguir, quatro mapas, quatro malhas e um começo de história. O candidato é gerado por `npm run build:journeys -w aprincar-games-official` e só entra no catálogo com parecer ligado ao hash exato, conforme [validation/review](../../../../validation/review/README.md). Ele registra a resposta conferida, sem registrar a frase apontada, a previsão das faces, o bilhete ou a história. Quem acerta só depois de eliminar todas as opções não gera registro de acerto.

## Percurso de exploração

1. Em **Leitura**, releia um trecho de _O mapa da feira de invenções_ ou _Uma ponte para o vento_. Responda a duas perguntas, aponte uma frase que sustente sua interpretação e compare explicações com outra pessoa. Em **Outro texto**, a história muda e as opções mudam de posição ao voltar.
2. Em **Trajeto**, saia do início, passe pelo jardim e termine na biblioteca. Selecione casas vizinhas, use as setas com foco no mapa ou os botões de direção. O ponto branco marca a posição atual. A lista preserva a ordem de todas as visitas, inclusive repetições. Uma tentativa bloqueada não desloca a peça e pode ser desfeita ou substituída. Há até 32 movimentos. Depois de conferir um trajeto válido, escolha **Usar caminho no bilhete**.
3. Em **Escrita**, use as instruções do seu caminho como apoio para escrever um bilhete. Outra opção é combinar personagem e achado e inventar o desfecho de uma história. Escreva no papel ou conte em voz alta. Em **Como conferir?**, convide uma pessoa a seguir as instruções na maquete ou recontar a história. Ela escolhe uma pista de revisão, aponta o trecho que motivou a escolha e conversa com o autor antes da segunda versão.
4. Em **Cubo**, escolha seis quadrados ligados pelas bordas. Confira se fecham um cubo. Preveja que letras ficarão em lados opostos. Justifique, copie a malha no papel e confira a previsão com ajuda de um adulto. Tente construir outra malha.

A produção aberta ocorre fora da tela. O código não recebe texto livre, não atribui nota nem registra a identidade ou a aprovação de quem revisa. A escolha de uma pista serve apenas à conversa atual. Uma mudança no texto proposto descarta a pista anterior. A verificação de trajetos e malhas não avalia a qualidade de uma explicação, de um texto ou de uma construção física.

## Contrato e conferência técnica

As exportações usadas em `validation/journeys` conservam os formatos de entrada e saída. `localizar`, `verificarTrajeto` e `verificarPlanificacao` retornam `correto`, `rever` ou `inconclusivo`. O último indica dados inválidos ou insuficientes. `producaoAberta` permanece inconclusiva e encaminha a leitura a uma pessoa.

- Na malha do mapa, x cresce para leste e y para sul. A origem é `(0,3)`, o jardim `(1,2)`, a biblioteca `(3,0)` e os bloqueios `(0,1)` e `(2,1)`. A interface conta linhas e colunas a partir de 1. `percorrer` informa as casas visitadas até o primeiro impedimento. `instrucoes` agrupa direções consecutivas somente em rotas válidas.
- Na malha de 5 × 5, o algoritmo dobra seis quadrados e verifica as seis orientações. As faces de normais contrárias ficam opostas. Os testes enumeram os 35 hexominós livres, dos quais 11 são planificações de cubo, conferem o espaço necessário para as rotações e verificam os três pares de faces. O exercício trata somente do cubo.

Sirva a raiz do repositório em HTTP local e abra `docs/product/drafts/oficina-leitura-espaco/preview.html`. O pacote de revisão gerado por `validation/review/previews.mjs` reúne os arquivos e fontes locais para uso sem rede. A página avulsa em HTTP usa os arquivos da pasta e as fontes compartilhadas. Não há instalação nem service worker nesta prévia.

Execute na raiz, com as dependências do repositório e os navegadores instalados.

```sh
pasta=docs/product/drafts/oficina-leitura-espaco
node --test --test-concurrency=1 "$pasta/atividades.test.mjs"
PLAYWRIGHT_EXECUTABLE_PATH=/caminho/do/chrome node --test --test-concurrency=1 "$pasta/preview.browser.test.mjs"
APRINCAR_PREVIEW_BROWSER=webkit node --test --test-concurrency=1 "$pasta/preview.browser.test.mjs"
```

A variável `APRINCAR_PREVIEW_SCREENSHOTS` define uma pasta opcional para imagens. Os testes de navegador verificam as interações, a versão autocontida sem rede, cinco tamanhos de tela, teclado, toque emulado e ampliação de texto.

## Revisão pendente

Um educador independente precisa revisar texto, ambiguidades, instruções, faixas, soluções, materiais concretos, revisão entre pessoas e relação com a BNCC. Documentar autor, revisor distinto, data, versão ou hash e decisões. Alterações posteriores exigem nova revisão. Também faltam validação em dispositivos físicos, leitor de tela, recursos de áudio revisados, transferência para papel e maquete com mediação real, progressão e integração offline no App. O rascunho não conclui a etapa 42.
