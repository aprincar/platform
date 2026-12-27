# Oficina de Matemática — protótipo para revisão da etapa 41

**Rascunho interno.** Cinco situações originais de coleções, repartição, frações/decimais, sequências e igualdade, com dois caminhos estruturados de resolução por situação. Não foram revisadas por docente, não integram o catálogo, não geram eventos ou recompensas, não são acessíveis a crianças pelo App e não demonstram cobertura da BNCC. Nenhum vínculo curricular foi aprovado. Não há dinheiro, compra real ou entrada de dados pessoais.

`desafios.mjs` é um módulo puro e offline: `avaliar(id, tentativa)` retorna `etapa`, `resposta` e uma mensagem de apoio. `resposta` é `true` para o resultado aceito, `false` para erro verificável da etapa modelada e `null` quando dados faltam, a situação não existe ou a estratégia não está implementada. Uma estratégia não modelada **não é um erro da criança**. O módulo não executa código fornecido por usuário e não registra dados. São suportadas apenas as formas estruturadas demonstradas nos testes; a interface futura deve oferecer outras maneiras de resolver, ou tratar a resposta como inconclusiva, sem impedir a pessoa de explicar outra estratégia.

Para conferir sem publicar:

```sh
node --test docs/product/drafts/oficina-matematica/desafios.test.mjs
```

Os testes incluem duas estratégias por situação, processo errado com resultado certo, resultado errado com processo certo, entradas incompletas e negativas. Frações usam comparação inteira exata; o formato decimal aceita valores entre 0 e 1 com vírgula ou ponto e até seis casas, comparados exatamente; outros formatos ficam inconclusivos. Um teste automatizado não valida adequação de idade, currículo ou explicação. O avaliador ainda não tem interface DOM/2D, áudio, acessibilidade, adaptação de dificuldade, feedback revisado, integração offline com o App nem validação de estratégias abertas. As quantidades são fixas, não há banco parametrizado; este protótipo não conclui a etapa 41.

## Parecer antes de integração

Um docente independente de anos iniciais deve conferir texto, solução, estratégias e ambiguidades, pertinência a ano e prontidão, exemplos positivos e negativos, feedback não punitivo, linguagem inclusiva, materiais concretos e relações BNCC. Documentar autor, revisor distinto, data, versão/hash, decisões e alterações exigidas; qualquer mudança no conteúdo invalida o parecer anterior. Somente após revisão e implementação/teste de acessibilidade e funcionamento offline poderá ser considerada publicação no catálogo.
