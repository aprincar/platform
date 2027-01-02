# Laboratório de leitura, mídia e investigação — rascunho da etapa 44

As 20 situações usadas na revisão ficam em `investigacoes.mjs` e as pistas em `pistas.mjs`. O candidato de jogo `reading-lab` usa esses arquivos e só entra no catálogo com parecer ligado ao hash exato, conforme [validation/review](../../../../validation/review/README.md). Ele registra a escolha fechada; a explicação e as marcas da rubrica nunca são gravadas.

**Material interno, não aprovado e fora do catálogo e da build.** Cinco desafios originais para revisão abrangem comparação de relatos, enunciado factual e opinião, persuasão em anúncio não comercial, hipótese investigável e leitura de dados. Instituições, locais, textos e dados são inteiramente fictícios; nenhum material referencia notícia real, cadastro, contato, compra ou serviço externo. O contexto inclui as fontes sintéticas e seus limites, para não converter exemplos em fatos do mundo.

Cada atividade propõe uma escolha estruturada **e** uma justificativa aberta com critérios para análise humana. `conferirEscolha` avalia apenas a opção fechada em relação ao gabarito provisório, retorna que a justificativa não foi avaliada e mantém a avaliação final pendente, mesmo quando a escolha coincide com o gabarito. Escolhas desconhecidas são inconclusivas. O módulo não interpreta, recebe formalmente ou armazena o texto aberto; não realiza chamadas de rede, acesso a IA ou processamento de dados infantis. A prévia interna apresenta a escolha sem salvá-la e convida a conversar ou escrever fora da tela; não coleta a justificativa. Para atividades reais será preciso definir antes o fluxo privado de revisão, retenção e acesso com profissionais responsáveis.

A execução local dos testes não publica conteúdo:

```sh
node --test docs/product/drafts/laboratorio-leitura/atividades.test.mjs
```

As situações e rubricas são propostas, não demonstram cobertura da BNCC nem aprovação de EF69LP02/03/05 ou EF67LP04. Docente independente de anos finais deve conferir linguagem adequada a cada ano/prontidão, vieses, acessibilidade, múltiplas respostas plausíveis, clareza das fontes, rubricas e eventual vínculo curricular, registrando autor, revisor distinto, data e versão/hash. A revisão jurídica/de privacidade deve analisar qualquer futuro fluxo de respostas. O conjunto ainda não oferece variantes por ano, progressão, acessibilidade homologada, áudio, integração offline no App, avaliação de transferência fora da tela ou avaliação externa; não conclui a etapa 44. Alterações posteriores exigem nova revisão.

## Prévia interna das situações

`preview.html` apresenta as cinco situações fictícias, suas fontes, opções e limites. A escolha fechada recebe apenas o resultado provisório de `conferirEscolha`; a justificativa e a avaliação final continuam pendentes de revisão humana. A interface sugere pensar e conversar fora da tela e não recolhe texto, eventos ou dados pessoais. Não há progressão por ano ou sugestão de proficiência.

Para examiná-la, sirva localmente a raiz do repositório por HTTP e abra `docs/product/drafts/laboratorio-leitura/preview.html`. A prévia reutiliza fontes Poppins e estilos locais da prévia matemática. Não integra o App, build ou catálogo; não instala nem prepara cache offline. Execute `PLAYWRIGHT_EXECUTABLE_PATH=/caminho/do/chrome node --test docs/product/drafts/laboratorio-leitura/preview.browser.test.mjs` para testar os cinco caminhos, teclado/toque emulado e geometria; `APRINCAR_PREVIEW_SCREENSHOTS` pode apontar para um diretório de capturas. Isso não substitui revisão pedagógica e de privacidade, leitor de tela, WebKit, dispositivos físicos ou validação offline instalada.
