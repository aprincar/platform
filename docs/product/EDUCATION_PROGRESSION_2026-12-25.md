# Progressão educativa: ouvir, manipular e explorar os sons

Complementa a [revisão dos 14 jogos](./GAME_PEDAGOGY_AUDIT_2026-12-25.md). A intenção é ensinar uma habilidade por vez e tornar a interação possível sem depender apenas de texto. Os resultados registrados são evidência de prática guiada na aplicação, não diagnóstico ou comprovação de domínio escolar.

## Instruções que podem ser ouvidas

- O botão **Ouvir** repete o desafio atual, incluindo a letra ou a quantidade pedida, e não somente a ajuda geral.
- A leitura é sob demanda e usa exclusivamente uma voz do dispositivo explicitamente identificada como local em português do Brasil. Não solicita microfone, não envia dados, não faz chamadas externas, não tenta voz remota e respeita a preferência de som.
- Se não houver voz local ou a leitura não iniciar, o jogo dá retorno e mantém a instrução visual. A disponibilidade real varia por aparelho e voz instalada. Para garantir áudio em todos os aparelhos, produzir gravações licenciadas e revisadas embutidas no pacote; não considerar uma voz de teste ou simulador prova de funcionamento acústico.
- Não usar este recurso para avaliar fonemas/sílabas. A alfabetização auditiva continua exigindo gravações independentes revisadas.

## Cesta de Frutas: da contagem às pequenas operações

| Fases                   | Situação                              | Ação observada                               | Habilidade registrada |
| ----------------------- | ------------------------------------- | -------------------------------------------- | --------------------- |
| 1–4                     | Separar frutas para o lanche          | Formar uma coleção do tamanho solicitado     | Contar até 10         |
| 5–6 e pares posteriores | Já tem frutas, precisa juntar algumas | Adicionar objetos a uma coleção inicial real | Adição concreta       |
| 7 e ímpares posteriores | Já tem frutas, precisa tirar algumas  | Retirar objetos de uma coleção inicial real  | Subtração concreta    |

A cesta começa com as frutas reais na quantidade informada. O resultado é conferido pela coleção final. O contador fica em uma faixa legível separada das frutas, com atualização anunciada pelo leitor de tela; a ação Retirar desfaz uma inclusão sem exigir precisão. A faixa inicial segue 4–7 anos como orientação, sem exigir operação simbólica de pré-escolares. As fases de transformação são prática concreta, não uma prova de cálculo mental. A habilidade de comparação de coleções ainda merece uma atividade própria (mais, menos, igual), sem confundir área, cor e quantidade.

## Formas no Espaço

A cor dos sólidos varia entre rodadas, para evitar que a criança aprenda uma associação fixa de cor em vez da geometria. Os objetos começam em perspectiva; o movimento automático respeita a preferência por redução de movimento, mantendo a possibilidade de girar voluntariamente.

## Alfabetização: laboratório, não catálogo público

Os três experimentos são Explorar sons, Ouvir e encontrar, e Montar palavras. A prática de escuta passa por todas as cinco sílabas de uma família sem repetição, em ordem embaralhada, com a mesma gravação durante a tentativa e a repetição. Ao terminar, a criança pode explorar outra vez ou escolher outra família. Montar palavras continua explicitamente guiado pelo modelo visual.

O gate oficial continua bloqueado enquanto faltarem as 60 gravações em português do Brasil (6 nomes de letras, 6 fonemas em contexto, 30 sílabas e 18 palavras), 18 imagens e aprovação de conteúdo. Registros de avaliação auditiva só podem existir após reprodução completa do clipe aprovado. Nenhum arquivo do laboratório é incluído no catálogo oficial por esta mudança.

### Amostras para acelerar a revisão

Foram produzidas em CPU local 70 amostras sintéticas (6 nomes de letras, 30 sílabas, 18 palavras e 16 exemplos de instruções), separadas do catálogo oficial. Formato WAV PCM mono de 22.050 Hz, conteúdo e SHA-256 listados no kit; todas as amostras passam pela validação técnica do WAV. A revisão ainda está em aberto, inclusive escolha de vogais abertas/fechadas, e os seis fonemas em contexto permanecem sem clipe. As amostras não estão marcadas como aprovadas e não destravam avaliação auditiva.

A geração utilizou Piper 1.9.2 e a voz `pt_BR-cadu-medium` da revisão `6f75de497640247e030d7607ac2a5fe335b6f8e9`, modelo SHA-256 `d5a662e3f606d5a49dd29ba9ce90c304ae45dd9543f8b0c773bcb0de282499de`. Consulte o [cartão exato do modelo](https://huggingface.co/rhasspy/piper-voices/blob/6f75de497640247e030d7607ac2a5fe335b6f8e9/pt/pt_BR/cadu/medium/MODEL_CARD) e a [documentação de licenças do Piper](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md). O cartão identifica dados próprios e base rdh como CC0. Não houve inferência por API nem distribuição do modelo. Antes da produção, confira proveniência, licença e qualidade de cada arquivo.

### Revisão humana e técnica

- Conferir inteligibilidade, ritmo, pronúncia, variedade regional e correspondência precisa entre som, escrita e ilustração. Não confundir nome da letra com fonema; consoantes oclusivas devem ser demonstradas em contexto apropriado, sem adicionar uma vogal indevida.
- Aprovador e responsável pela gravação precisam ser adultos distintos; registrar licença e hash do clipe exato. Não usar registros de voz de crianças.
- Validar em 320/390 px, tablet, teclado e leitor de tela, em modo sem rede, com voz indisponível, som silenciado e cancelamento ao mudar de fase.
- Com responsável e educador, testar se criança compreendeu a situação e consegue repeti-la com objetos concretos fora da tela. Não tratar estrelas ou quantidade de acertos como medida suficiente de aprendizagem.

Referências de direção permanecem as do relatório anterior: BNCC (MEC), IES/WWC e NAEYC. Os testes automatizados verificam regras, segurança, persistência e interação, não substituem o piloto.
