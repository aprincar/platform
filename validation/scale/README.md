# Escala do histórico de evidências

Use Node 22, dependências do lockfile e navegadores Playwright disponíveis localmente. A partir de um checkout limpo, execute os dois projetos da suíte.

```sh
npm ci
npm run build:games
npx playwright test -c playwright.scale.config.ts
```

O servidor Vite fica em `127.0.0.1`. Defina `APRINCAR_SCALE_PORT` para reservar outra porta e `PLAYWRIGHT_EXECUTABLE_PATH` para usar o Chrome do sistema com sandbox. O WebKit usa o navegador instalado pelo Playwright. Os dados são sintéticos e ficam em contextos temporários.

A Home e o painel do responsável leem todo o histórico do perfil em páginas de até 512 itens, em uma transação de leitura. Para as trilhas, só é preciso reter o resultado relevante de cada sessão e saber se houve prática bem-sucedida. O cálculo dos estados de habilidade continua separado. Os índices da versão 4 do Dexie são aditivos. Os registros originais continuam disponíveis para exportação e para clientes anteriores.

O detalhe da habilidade mostra dez registros por página, do mais recente para o mais antigo. Empates preservam a ordem original da chave primária. A contagem inclui registros antigos sem nível de confiança e exclui os experimentais. Mudanças na contagem reiniciam a consulta na primeira página.

## Leitura dos resultados

O teste gera três perfis com 10.000 eventos cada. Confere os identificadores por lote, os resumos, as recomendações e os estados de habilidade contra consultas integrais. Percorre as páginas da habilidade de contagem em cada perfil e compara todos os campos com a ordenação anterior. A interface é verificada em seis dimensões, com teclado e toque emulado. Há também verificação de paginação com a rede desligada depois de carregar a página.

Cada projeto grava capturas e um `queries.json` na pasta de saída do Playwright. Os tempos são medidos no navegador por `performance.now()`. O p95 é o valor da posição ⌈0,95 × n⌉ após ordenar as amostras em ordem crescente.

- `raw` e `paged` medem a leitura do perfil e o cálculo conjunto de recomendação, resumo do painel e progresso das trilhas. São sete amostras por perfil para cada caminho.
- `fullHistory` mede a leitura, filtro e ordenação de todas as evidências daquela habilidade em sete amostras por perfil.
- `history` mede uma consulta por página, incluindo contagem e filtro. O total de amostras depende da composição das trilhas.

Os tempos excluem inserção da massa sintética, renderização e asserções. Variam com a carga da máquina. O resumo mantém um resultado por sessão relevante durante a leitura, portanto o uso de memória depende do número de sessões. Essa medição em ambiente de desenvolvimento não certifica métricas de experiência em aparelho físico.

## Gravação da evidência

Para medir apenas esse caminho, execute `npx playwright test -c playwright.scale.config.ts writes.spec.ts`. O teste abre um documento vazio na origem local, importa o serviço real dos jogos e usa IndexedDB. Assim as consultas da Home não entram na medição. Cada um dos três perfis começa com 10.000 registros da mesma habilidade. A massa contém datas empatadas, tentativas antigas sem informação explícita, diferentes níveis de confiança e observações.

Cada `writes.json` registra 15 gravações em sequência por perfil, incluindo a primeira. A duração vai da chamada de `evidence.submit` até a confirmação depois de concluir a transação e salvar o recibo. A suíte registra o p95 e exige que cada uma das 45 confirmações leve até 100 ms, sem reler o histórico inteiro durante essas transações. Os três tempos de `session.start` ficam separados em `startTimes`. Esse ensaio mede a parcela de persistência no serviço local. O tempo de resposta visível inclui ainda o SDK, as mensagens e a renderização do jogo em cada aparelho.

Ao abrir uma sessão oficial, o serviço lê uma vez o histórico de cada habilidade avaliável declarada no jogo e calcula as somas com a precisão original. O custo inicial e o pico de memória dependem do tamanho desses históricos. O resumo fica em memória até encerrar a sessão. Nenhuma estrutura nova é gravada no banco ou no arquivo de exportação. O cálculo incremental pressupõe que o perfil ativo só recebe novas evidências, como ocorre nas versões compatíveis. Dentro da transação, mudanças na contagem, inserções fora de ordem ou falta do resumo levam a um novo cálculo integral. Esse caminho de recuperação pode exceder 100 ms.

Fora das amostras de tempo, o teste verifica reenvio, falha ao salvar o recibo, nova tentativa e gravação intercalada por uma segunda instância. Compara os estados persistidos com o cálculo integral em cada perfil e confere que restam exatamente 10.018 registros por perfil.
