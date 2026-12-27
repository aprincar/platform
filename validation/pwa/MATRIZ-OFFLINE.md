# Matriz de abertura offline dos jogos oficiais

Em 2026-12-27, na base `11c9d0651d1c86d29f25ade1386fd9cc12fe6c5e`, os 14 casos de `matrix.spec.ts` passaram em cinco grupos (3 + 3 + 3 + 3 + 2), sem retries. Cada caso criou perfil elegível (cinco anos; seis para cursiva), aguardou o controle pelo service worker, preparou o jogo pela biblioteca, desligou a rede do contexto, recarregou e verificou a abertura e `inputReady` no iframe. Os casos são isolados e não dependem de preparação de outro jogo.

Ambiente: Linux, Node 22.17.0, npm 10.9.2, Playwright 1.65.1, Google Chrome 159.0.8154.112 com sandbox. App e jogos foram compilados antes do teste; o preview serviu a compilação local. Resultados e configuração local utilizados estão em `/projetos/kiver/aprincar-audit/pwa-matriz-11c9d06/` no ambiente desta execução.

Este resultado comprova abertura e prontidão para entrada nas condições acima. Não comprova interação, conclusão de partidas, persistência de progresso, instalação em dispositivo físico ou comportamento em WebKit. A matriz não substitui as demais verificações de offline, acessibilidade ou aprovação pedagógica.

Para executar com o Chromium configurado no ambiente Playwright do projeto, compile os jogos e o app e execute `npx playwright test --config=playwright.pwa.config.ts matrix.spec.ts`. Em ambientes que exigem um executável Chrome específico ou outra porta, ajuste a configuração local sem compartilhar o servidor com outra execução.
