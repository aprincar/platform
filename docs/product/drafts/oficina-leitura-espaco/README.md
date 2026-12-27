# Oficina de Leitura e Espaço — protótipo para revisão da etapa 42

**Rascunho interno.** O texto e a escola são fictícios e originais. As atividades e o módulo não integram o App nem o catálogo infantil; não coletam dados nem se conectam à rede. Não há vínculo curricular aprovado ou parecer docente. A produção aberta não recebe nota automática.

O material propõe localizar informações explícitas no texto, criar um bilhete, percorrer uma malha e investigar planificações de cubo. Na malha, a origem é `(0,3)`, o jardim `(1,2)`, a biblioteca `(3,0)` e os pontos `(0,1)` e `(2,1)` estão bloqueados; x cresce para leste e y para sul. O percurso precisa visitar o jardim e terminar na biblioteca. Dois caminhos válidos estão nos testes, mas outros trajetos também são aceitos. A atividade de cubo considera seis quadrados contíguos: o algoritmo dobra a malha e verifica as seis orientações de face. Rotações, reflexões e translações equivalentes são aceitas.

`localizar`, `verificarTrajeto` e `verificarPlanificacao` retornam `correto`, `rever` ou `inconclusivo`: o último indica dados inválidos ou insuficientes, não erro da criança. `producaoAberta` não lê nem armazena o texto recebido e encaminha a revisão para uma pessoa. Os testes cobrem caminhos válidos alternativos, passos bloqueados e limites, exemplos inválidos e enumeração dos 35 hexominós livres, dos quais 11 são redes de cubo. Esta verificação geométrica não analisa maquetes físicas nem a estratégia ou explicação da criança.

Execute o teste local sem publicar:

```sh
node --test docs/product/drafts/oficina-leitura-espaco/atividades.test.mjs
```

Antes de uso, um docente independente deve conferir texto, ambiguidades, instruções, adequação à faixa e aos diferentes anos, soluções, materiais concretos e relação com a BNCC. Documentar autor, revisor distinto, data, versão/hash e decisões; alterações posteriores exigem nova revisão. Ainda faltam exploração de histórias e instruções mais amplas, variantes, mapa manipulável, outros sólidos e justificativas, interface, teclado, toque, leitor de tela, áudio, integração offline ao App, transferência e validação pedagógica e inclusiva. Este rascunho não conclui a etapa 42.

## Prévia interna

`preview.html` oferece leitura com duas perguntas, composição de uma sequência de até 32 movimentos no mapa e seleção de seis quadrados para investigar uma planificação. Há também um convite a criar um bilhete fora da tela: a prévia não recebe ou armazena texto livre. O mapa é uma representação fixa; os movimentos escolhidos aparecem em texto e podem ser desfeitos. A malha do cubo é de 4 × 4, portanto não representa todas as planificações possíveis em todas as orientações. As respostas são apenas exercícios sobre este material fictício e não indicam domínio.

Para examinar, sirva localmente a raiz do repositório por HTTP e abra `docs/product/drafts/oficina-leitura-espaco/preview.html`. Ela não integra o App, catálogo, service worker ou build de produção. Para testar o navegador, use `PLAYWRIGHT_EXECUTABLE_PATH=/caminho/do/chrome node --test docs/product/drafts/oficina-leitura-espaco/preview.browser.test.mjs`. A fonte e os arquivos são locais, mas instalação e funcionamento offline integrado não foram testados. Os testes não substituem revisão docente, avaliação com leitor de tela ou em aparelhos físicos.
