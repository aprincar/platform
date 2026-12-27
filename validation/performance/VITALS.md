# Etapa 48 · Web Vitals em laboratório

O Chrome headless com sandbox percorre Início → Jogos → Memória dos Bichos → primeira carta por Espaço → saída pelo diálogo → Início. O catálogo e o diálogo usam toque no celular e tablet, clique no desktop. Cada perfil usa oito visitas medidas em contextos novos, com o estado do cadastro sintético restaurado em memória. Uma nona visita gera as capturas fora da amostra. O p75 é o sexto valor de cada série em ordem crescente.

## Reprodução local

Com as dependências do lockfile instaladas, execute na raiz e reserve a porta 4629.

```sh
npm run build:games
npm run build -w @aprincar/app
PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/google-chrome node_modules/.bin/playwright test \
  -c validation/performance/playwright.config.ts 'vitals\.spec\.ts$' --workers=1
```

O preview usa apenas o endereço de loopback. O teste intercepta HTTP, rejeita outras origens e WebSockets, bloqueia service workers e desativa o cache HTTP. Não envia métricas. Cada perfil deixa `vitals.json`, `home.png` e `game.png` em `test-results/performance` ou no diretório escolhido com `--output`.

## Método e limites

- **LCP ≤ 2.500 ms**. O observador registra o último candidato do documento principal na navegação inicial. As trocas de rota internas continuam no mesmo documento.
- **INP ≤ 200 ms**. Para o percurso curto, usa a maior duração de evento por interação, depois o máximo entre página e jogo. Considera também o primeiro evento de entrada em cada documento e aplica um piso conservador de 16 ms, o limiar do observador. Exige evidência de entrada em ambos.
- **CLS ≤ 0,1**. Exclui deslocamentos associados a entrada recente. Calcula o máximo em janelas de até 5 s separadas por pausas de pelo menos 1 s. Soma os máximos de página e jogo como estimativa conservadora, sem ponderar a área do quadro.

## Medição

Em 27/12/2026, App `8ab8df1`, Chrome 159.0.8154.112, Playwright 1.65.1, Node 22.17.0, Linux 7.0.0-44-generic, 16 CPUs disponíveis. DPR 1, sem limitação artificial de CPU ou rede. A carga média de um minuto variou entre 65,99 e 90,52 durante as visitas. Nenhuma tentativa de conexão externa foi interceptada.

| Perfil em pixels CSS | LCP p75 (ms) | INP estimado p75 (ms) | CLS estimado p75 |
| -------------------- | -----------: | --------------------: | ---------------: |
| Celular 390 × 844    |          912 |                   208 |         0,000074 |
| Tablet 768 × 1024    |        1.192 |                   400 |         0,000348 |
| Desktop 1280 × 720   |        1.248 |                   376 |         0,095884 |

**Falha de INP nos três perfis.** Em 21 das 24 visitas a quarta interação da página, confirmar a saída, registrou a maior duração. Apesar do p75 dentro da meta de CLS, quatro visitas individuais excederam 0,1. A captura do jogo ocorre ao confirmar a carta pelo controle acessível, durante a animação.

As medidas reproduzem um percurso sintético curto sob contenção. Para caracterizar o aparelho de entrada, ainda é preciso repetir em hardware físico, medir bateria e temperatura e verificar a distribuição de uso real em avaliação autorizada. O ensaio local não comprova os Web Vitals de campo.
