# Jornadas iniciais — material para revisão da etapa 40

**Rascunho interno não publicado.** O arquivo `jornadas.json` propõe cinco famílias para 4–5 anos e cinco para 6–7 anos, três contextos por objetivo, 12 convites físicos para 4–5 e cinco de transferência para 6–7. Nada integra o catálogo, recebe nota ou comprova aprendizagem, domínio, diagnóstico, prontidão ou cobertura curricular. As faixas orientam a escolha e não determinam série, trajetória ou capacidade.

Cada contexto descreve um convite e uma ação observável; a criança pode responder por comunicação alternativa, orientar um adulto ou parar. As sugestões envolvem mediação e devem ser ajustadas conforme interesse, acessibilidade, língua e contexto. Use somente materiais adequados, grandes e seguros, com supervisão, sem imagens, voz ou dados identificáveis. Não há timer, pontuação nem exigência de desempenho. Uma adaptação de modalidade pode alterar a habilidade explorada: não tratá-la automaticamente como equivalente.

Os exemplos de decodificação têm palavras escritas e contexto, não somente figura; são propostas de exploração mediada. Respostas abertas e possíveis estratégias distintas exigem escuta e revisão humana. O material ainda não implementa experiências digitais, parametrização, seleção por prontidão, trilhas, eventos, acessibilidade no App, áudio offline aprovado, nem os testes de transferência com pessoas. Não é um currículo integral.

As dez trilhas incluem trinta sugestões de mediação. O adulto pode demonstrar a ideia, abrir espaço para uma tentativa ou propor outro contexto. As sugestões são reversíveis, não medem prontidão nem exigem concluir um nível. A troca de trilha restaura a primeira sugestão. Permanecem pendentes as gravações e as revisões independentes.

## Revisão necessária antes de qualquer integração

Um profissional independente de educação infantil e anos iniciais deve revisar cada convite, a adequação e segurança dos materiais, as respostas e alternativas, comunicação acessível, linguagem, mediação e possível transferência. Confirmar a pertinência por ano/etapa e os vínculos propostos no plano, incluindo EI03EF02, EF01LP06, EF12LP01 e EF01MA08 **somente quando a ação os sustentar**; conferir fonte oficial e página específica antes de registrar qualquer vínculo. Não foi atribuída aqui nenhuma relação BNCC aprovada. O áudio deve ser gravado ou produzido com direitos claros, revisado por pessoa adulta distinta e aprovado para os textos finais. Registrar profissional, data, versão/hash, decisões e pendências; uma mudança posterior exige nova revisão do que foi afetado. A revisão não equivale a consentimento para piloto ou autorização para publicar.

Para verificar a estrutura sem publicar:

```sh
node --test docs/product/drafts/jornadas-iniciais/jornadas.test.mjs
```

Os testes verificam apenas estrutura, diversidade de contextos e ausência de marcadores de aprovação; não avaliam qualidade, licença, segurança nem adequação pedagógica. As etapas 40 e seus gates continuam abertos.

## Prévia para revisão adulta

`preview.html` permite examinar as dez propostas, seus três contextos e os convites físicos por faixa. Sirva a raiz do repositório por HTTP local; o carregamento usa apenas `jornadas.json` e arquivos locais. O conteúdo permanece fora do App e do catálogo, sem armazenamento, emissão de eventos ou pontuação. Não é uma atividade digital para crianças, não oferece áudio aprovado, parametrização ou decisão de prontidão. A faixa é orientativa e não equivale a série. A prévia permanece sujeita às revisões acima.

Execute a verificação estrutural e a prévia com `node --test docs/product/drafts/jornadas-iniciais/jornadas.test.mjs` e `PLAYWRIGHT_EXECUTABLE_PATH=/caminho/do/chrome node --test docs/product/drafts/jornadas-iniciais/preview.browser.test.mjs`. Opcionalmente `APRINCAR_PREVIEW_SCREENSHOTS` indica onde guardar capturas locais. Os testes não validam segurança dos materiais nem adequação pedagógica.
