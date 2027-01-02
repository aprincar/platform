# Instruções faladas — banco de gravações revisadas

Esta pasta é um ponto de entrada para gravações **de instruções gerais de brincadeira**, não para sons avaliados de alfabetização. Nenhum clipe está aprovado nesta versão. Não adicione as amostras sintéticas de revisão diretamente ao catálogo.

O build oficial usa somente arquivos versionados nesta pasta e respeita a identidade exata **slug do jogo + texto do desafio**. Quando houver uma gravação aprovada, ela será embutida no HTML do jogo e tocada sob demanda, sem internet e sem depender de uma voz instalada. Se não houver gravação que corresponda ao texto atual, ou se a reprodução falhar, o jogo usa exclusivamente a voz local pt-BR do aparelho; se indisponível, informa no botão e mantém as dicas já exibidas.

## Preparar uma ficha

Exporte uma ficha **pendente** de todos os desafios atuais (131 frases) com o comando abaixo; a ferramenta se recusa a sobrescrever uma ficha existente. O inventário é conferido pelos testes de interface.

```sh
node games/official/scripts/export-instruction-review-kit.mjs
```

Para uma nova frase, use o texto atualizado do desafio, incluindo pontuação, números e acentos. Calcule o ID do arquivo:

```sh
node --input-type=module -e "import {instructionRecordingId} from './games/official/scripts/instruction-recordings.mjs'; console.log(instructionRecordingId('counting-animals','Toque nos bichos. Quantos são?'))"
```

O arquivo `recordings.json` tem `version: 1`, `locale: "pt-BR"` e um array `recordings`. Cada entrada contém:

- `id`: resultado do cálculo; `slug`: jogo oficial; `kind: "instruction"`; `text`: frase exata;
- `file`: ID seguido de `.wav` ou `.mp3`; `status: "pending"` antes da revisão;
- após escuta e aprovação independente: `status: "approved"`, `recordedBy`, `reviewedBy` (autor e revisor distintos), `reviewedAt` (AAAA-MM-DD), `license`, `sha256` do WAV.

O WAV é PCM mono de 16 bits, 0,1–8 segundos, 16000/22050/24000/44100/48000 Hz. Para o banco completo, prefira MP3 mono MPEG-2 Layer III, CBR de 32/40/48/56/64 kbps a 22050 Hz, sem etiquetas ID3. O build verifica a estrutura de todos os quadros.

Exemplo de conversão fora do build, visando o pacote móvel:

```sh
ffmpeg -i origem.wav -ac 1 -ar 22050 -c:a libmp3lame -b:a 40k -write_xing 0 -id3v2_version 0 -map_metadata -1 arquivo.mp3
```

A aprovação e o hash devem se referir ao **arquivo final exato**, inclusive após compressão. O loader rejeita arquivos alterados, identidade duplicada, voz sem licença/revisão independente e caminhos fora da pasta; limita cada entrada a 1 MiB, banco por jogo em 2 MiB e total em 16 MiB antes do base64. Nenhuma gravação pendente é embutida. A interface não registra a reprodução como evidência de aprendizagem.

A revisão de fonemas, sílabas e palavras continua no catálogo de alfabetização e exige os próprios clipes e aprovações. Um banco de instruções aprovado não destrava o laboratório de alfabetização.

## Banco candidato de 25/12

Em 25/12 o inventário continha 130 frases, incluindo duas instruções de comparação de quantidades no Conte os Bichos ainda sem gravação naquela data. Sem voz local disponível ou clipe aprovado, uma criança que ainda não lê precisa de mediação oral para entender a pergunta de mais/menos. Para as 128 frases anteriores, foi produzido um banco **pendente de revisão** com as 128 gravações sintéticas MP3 (Piper 1.9.2 em CPU, voz Cadu Medium pt-BR, modelo `d5a662e3f606d5a49dd29ba9ce90c304ae45dd9543f8b0c773bcb0de282499de`, revisão `6f75de497640247e030d7607ac2a5fe335b6f8e9`). A proveniência está no [cartão do modelo](https://huggingface.co/rhasspy/piper-voices/blob/6f75de497640247e030d7607ac2a5fe335b6f8e9/pt/pt_BR/cadu/medium/MODEL_CARD) e no [guia de licenciamento](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md). O cartão identifica o conjunto de dados e a base rdh como CC0; as amostras continuam sujeitas à conferência de direitos, pronúncia e adequação humana.

Total do banco candidato: 1.760.250 bytes antes do base64, maior jogo (Cesta de Frutas) 908.530 bytes. O parser confere hashes e quadros dos 128 MP3s; os dois motores móveis emulados (WebKit e Chromium) decodificaram cada arquivo completo, com reprodução de amostras representativas. O teste de aprovação/exportação usa somente um sinal sintético de teste isolado, não os clipes de instrução. **0/128 aprovados e 0 embutidos** no build oficial até revisão independente. O formato comprimido mantém o pacote móvel dentro dos limites por jogo.

## Revisão privada de 27/12

O primeiro pacote completo em 95fcd66 contém 130 candidatos em português do Brasil, todos pendentes e fora do catálogo. O lote conserva as duas comparações do pacote parcial de `9872eea`. As outras 128 amostras foram sintetizadas novamente no ambiente isolado com Piper 1.9.2 e o modelo Cadu Medium identificado acima. Os arquivos antigos de 25/12 não foram usados para inferir parecer nem identidade dos novos. A ficha registra o texto original e a leitura proposta, incluindo números por extenso e nomes de letras. Não use esta locução como avaliação de fonema.

O revisor adulto deve conferir a pergunta exata, a leitura de quantidades e de cada letra, a pronúncia regional, a inteligibilidade, o ritmo e os direitos dos arquivos individuais. Use `OUVIR.html` offline e registre observações em cópia privada de `instrucoes.json`. O arquivo `alfabetizacao.json` contém uma lista separada de 60 necessidades de gravação. O pacote de instruções não satisfaz essa lista.

Para conferir novamente o lote, execute `node validation/review/audio.mjs ORIGEM NOVA_PASTA` na raiz. A origem contém `recordings.json`, os MP3 e `origem.json` com identificador, modelo, versão, texto, leitura, status pendente e SHA-256. O programa recusa alterações de texto, bytes divergentes, duplicatas e diretório de destino preexistente. Verifique `SHA256SUMS` na pasta criada e rode `node validation/review/check-audio.mjs NOVA_PASTA PASTA_NOVA_DE_TESTE`. A verificação automática cobre decodificação, duração, sinal e reprodução silenciada por amostragem em Chrome e WebKit. É necessário ouvir os arquivos antes de qualquer decisão.

A atualização de 27/12 acrescentou “Qual peça falta no padrão?” ao kit de adultos, mantendo as duas instruções de comparação de quantidades. São 131 candidatas pendentes de validação, sem incorporação à experiência infantil. O novo clipe foi gerado localmente com a mesma voz sintética. A gravação anterior continua disponível para a pergunta de continuação. Confira as duas instruções em suas respectivas fases.

O inventário de 1.1.40 contém 135 instruções, incluindo o pareamento monocromático de formas, as duas construções do Trem dos Padrões e a terceira fase de Pintura por Cores. Todos os candidatos permanecem privados, pendentes de revisão. A síntese local e a validação de integridade não autorizam distribuição.
