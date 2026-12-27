# Oficina de Matemática — protótipo para revisão da etapa 41

**Rascunho interno.** Cinco situações originais de coleções, repartição, frações/decimais, sequências e igualdade, com dois caminhos estruturados de resolução por situação. Não foram revisadas por docente, não integram o catálogo, não geram eventos ou recompensas, não são acessíveis a crianças pelo App e não demonstram cobertura da BNCC. Nenhum vínculo curricular foi aprovado. Não há dinheiro, compra real ou entrada de dados pessoais.

`desafios.mjs` é um módulo puro e offline: `avaliar(id, tentativa)` retorna `etapa`, `resposta` e uma mensagem de apoio. `resposta` é `true` para o resultado aceito, `false` para erro verificável da etapa modelada e `null` quando dados faltam, a situação não existe ou a estratégia não está implementada. Uma estratégia não modelada **não é um erro da criança**. O módulo não executa código fornecido por usuário e não registra dados. São suportadas apenas as formas estruturadas demonstradas nos testes; a interface futura deve oferecer outras maneiras de resolver, ou tratar a resposta como inconclusiva, sem impedir a pessoa de explicar outra estratégia.

Para conferir sem publicar:

```sh
node --test docs/product/drafts/oficina-matematica/desafios.test.mjs
```

Os testes incluem duas estratégias por situação, processo errado com resultado certo, resultado errado com processo certo, entradas incompletas e negativas. Frações usam comparação inteira exata; o formato decimal aceita valores entre 0 e 1 com vírgula ou ponto e até seis casas, comparados exatamente; outros formatos ficam inconclusivos. Um teste automatizado não valida adequação de idade, currículo ou explicação. Há uma prévia DOM interna para as cinco situações, com duas etapas e duas estratégias estruturadas por situação. Ela não integra o App, não persiste dados, não tem áudio ou adaptação de dificuldade e não avalia estratégias abertas. A acessibilidade, o feedback e a adequação pedagógica ainda não foram homologados. As quantidades são fixas, não há banco parametrizado; este protótipo não conclui a etapa 41.

## Parecer antes de integração

Um docente independente de anos iniciais deve conferir texto, solução, estratégias e ambiguidades, pertinência a ano e prontidão, exemplos positivos e negativos, feedback não punitivo, linguagem inclusiva, materiais concretos e relações BNCC. Documentar autor, revisor distinto, data, versão/hash, decisões e alterações exigidas; qualquer mudança no conteúdo invalida o parecer anterior. Somente após revisão e implementação/teste de acessibilidade e funcionamento offline poderá ser considerada publicação no catálogo.

## Prévia interna de cinco situações

`preview.html` e `preview.mjs` oferecem planejamento e conferência para as cinco situações. A seleção é livre e não representa progressão por ano, dificuldade ou proficiência. Para examinar, sirva a **raiz do repositório** localmente com um servidor HTTP estático e abra `docs/product/drafts/oficina-matematica/preview.html`; módulos JavaScript não funcionam de forma confiável por `file://`. Nada é incluído no build ou catálogo oficial. A página usa apenas arquivos locais, mas não oferece instalação, cache para recarga offline ou integração com o App.

A prévia reconhece somente os dois caminhos estruturados existentes; outra forma de resolver não é erro e pode ser conversada fora da interface. Os valores, texto e feedback são fixos e não representam progressão por ano. Não registra eventos, recompensa, proficiência ou dados pessoais. O teste de navegador pode ser executado com `PLAYWRIGHT_EXECUTABLE_PATH=/caminho/do/chrome node --test docs/product/drafts/oficina-matematica/preview.browser.test.mjs`; capturas são opcionais pela variável `APRINCAR_PREVIEW_SCREENSHOTS`. Isso não substitui avaliação por docente, usuários, leitor de tela, WebKit, dispositivo real ou operação offline instalada.
