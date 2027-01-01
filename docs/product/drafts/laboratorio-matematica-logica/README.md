# Laboratório de Matemática e Lógica — rascunho 11–14

**Conteúdo interno, sem revisão pedagógica.** Um candidato de jogo é gerado a partir destes arquivos (`npm run build:journeys -w aprincar-games-official`), mas só entra no catálogo com parecer ligado ao hash exato, conforme [validation/review](../../../../validation/review/README.md). A prévia em si não integra catálogo, App, progresso ou recompensas. Nenhuma habilidade da BNCC foi validada, e os anos indicados são propostas para debate, não afirmações sobre prontidão. Os dados e contextos são inteiramente fictícios; pontos não são dinheiro e não há compra, coleta de dados pessoais, ranking ou competição.

O módulo contém seis temas do 6º ao 9º ano proposto. Há três conjuntos de dados por tema e ano, totalizando 72 situações sobre orçamento, proporção, igualdade, frações e decimais, programação no papel e estruturas em malha. A figura da malha é reconstruída a partir das quantidades do enunciado. A troca de conjunto limpa as entradas anteriores. Cada situação aceita duas estratégias estruturadas e uma resposta construída. O avaliador separa erro verificável de processo, erro de resultado e entrada inconclusiva. Uma explicação aberta ou estratégia diferente das duas modeladas não é julgada automaticamente e deve permanecer disponível para revisão por pessoa.

Execute localmente:

```sh
node --test docs/product/drafts/laboratorio-matematica-logica/*.test.mjs
```

A lista `situacoes` reúne as 24 situações iniciais. A lista `variantes` contém as 72 versões com enunciado, dados sintéticos, tipo, ano **proposto** e estado `pendente`. `avaliar(id, tentativa)` recebe a estratégia e os passos estruturados usados nos testes e retorna `etapa`, `resposta` (`true`, `false` ou `null`) e mensagem. O valor `null` significa que o protótipo não pode avaliar a entrada; não é nota nem diagnóstico. A API não armazena nem transmite informação e não avalia código ou texto livre.

O teste cobre as duas estratégias de cada conjunto, processos e resultados incorretos, valores inválidos, incompletos e desconhecidos. As situações usam inteiros controlados; isso não cobre todas as representações corretas, estratégias abertas ou a diversidade de raciocínio. Um teste automático não estabelece adequação por ano, habilidade curricular, acessibilidade ou validade pedagógica.

## O que falta antes de oferecer às pessoas

- Revisão independente por docente dos anos finais: texto, solução, alternativas, progressão, ambiguidade, linguagem, acessibilidade e relações curriculares; registrar autoria, revisor distinto, data, versão/hash e decisões. Nenhuma aprovação está registrada.
- Avaliar progressão e transferência por ano. As três variantes mudam quantidades e dados. Ainda é preciso testar a transferência do método a outros contextos e a abertura para novas soluções, inclusive decimais livres e programas construídos pelo estudante.
- Interface DOM/2D adequada, teclado e tecnologias assistivas, execução offline no App, testes de dispositivos e feedback revisado; uma resposta não modelada deve poder ser explicada fora do avaliador.
- Integração com trilhas, versionamento, privacidade e testes de regressão após revisão. Não ativar o catálogo infantil antes dos gates aplicáveis.

## Prévia interna

`preview.html` oferece as 72 situações e as duas estratégias estruturadas de cada uma para revisão. Sirva a raiz do repositório por HTTP e abra este arquivo; nada é publicado no App ou no catálogo. Uma estratégia alternativa pode ser explicada a uma pessoa, sem julgamento automático. A prévia aceita apenas inteiros não negativos conforme o contrato do avaliador, não salva ou transmite respostas, e não implica aprovação dos anos propostos ou do conteúdo. Não há progressão, áudio, instalação ou suporte offline no App.
