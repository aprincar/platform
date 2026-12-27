# Reinício sem rede

Execute na raiz após `npm ci` e `npm run build` com os dois navegadores instalados.

```sh
npx playwright test --config validation/restart/playwright.config.ts
```

O teste usa o build de produção local e um diretório temporário por perfil sintético e navegador. A porta padrão é 4632 e pode ser alterada em `APRINCAR_RESTART_PORT`. O Chromium exige sandbox. Se necessário, configure `PLAYWRIGHT_EXECUTABLE_PATH` para o Chrome local e `WEBKIT_LIBRARY_PATH` e `WEBKIT_PRELOAD` para as bibliotecas locais do WebKit.

Cada perfil prepara a biblioteca pela interface, encerra o processo e reabre o mesmo diretório offline. O teste confere controle pelo service worker, executa uma ação em cada jogo elegível, captura a tela e verifica o vínculo entre a evidência e o perfil. Pintura Livre gera observação sem recompensa. Um segundo reinício sem rede verifica os registros persistidos. São dois perfis técnicos de 5 e 6 anos para cobrir o catálogo. Uso físico, avaliação pedagógica e instalação por sistema operacional precisam de verificação própria.
