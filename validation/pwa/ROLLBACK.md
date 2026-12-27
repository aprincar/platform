# Atualização e reversão em duas abas

O ensaio usa um perfil descartável em duas abas da mesma origem de loopback. Troca os pacotes no servidor, sem inserir marcadores no service worker ou substituir a aplicação. O servidor simula a ligação local `ASSETS` e executa o Worker nativo de cada pacote. Um proxy local rejeita conexões externas, inclusive a tentativa de baixar uma fonte da versão antiga.

## Como repetir

Use uma cópia local confiável do artefato de CI `17948234115` da execução `52042949955`. Confira o ZIP antes de descompactar em uma pasta vazia. O teste confere também o hash da árvore extraída, incluindo o Worker, com `verifyBaseline`. A versão A antecede o campo `manifestIntegrity`. A exceção de compatibilidade vale exclusivamente para essa árvore.

```sh
printf '%s  %s\n' 685f87f55f81b33c7578ba7113edd138006bd79c5cad85feffed6f9baf641705 "$BASELINE_ZIP" | sha256sum -c - && unzip "$BASELINE_ZIP" -d "$BASELINE_DIR"
```

Na raiz do checkout limpo com Node 22, dependências instaladas por `npm ci` e navegadores Playwright disponíveis, compile o candidato B. O teste exige o marcador de SHA do HEAD atual, compara o Worker nativo com os bytes do commit e executa o verificador de pacote local.

```sh
npm run build:cloudflare
node scripts/verify-browser-rollback.mjs "$BASELINE_DIR" chromium
node scripts/verify-browser-rollback.mjs "$BASELINE_DIR" webkit
```

Para usar o Chrome do sistema, defina `PLAYWRIGHT_EXECUTABLE_PATH` com o caminho do executável. O sandbox do Chromium permanece ativo. O servidor escuta somente em `127.0.0.1`, em porta livre ou na porta exclusiva informada por `APRINCAR_ROLLBACK_PORT`. Cada execução imprime os hashes dos pacotes e os resultados por fase. Guarde a saída completa e confira o código de saída.

## O que o ensaio verifica

- A → B → A, com versões distintas de service worker, shell e jogo. As duas abas conservam o controlador anterior enquanto a instalação aguarda. A atualização é acionada pela interface após sair do jogo. A outra aba troca de controlador sem recarregar.
- A primeira tentativa de baixar o jogo de B simula uma falha de quota em `extensionCache`. O jogo anterior e o histórico permanecem íntegros. A segunda tentativa usa o armazenamento normal. A versão A original ainda não registrava a intenção de download entre versões.
- Cada fase exige recarga sem rede, hashes do shell, catálogo, HTML e manifestos em cache, além de uma resposta por teclado em Conte os Bichos. O perfil, a biblioteca, a missão concluída, as evidências e as recompensas anteriores devem permanecer idênticos. Cada nova resposta deve gerar uma evidência e uma recompensa.
- Ao retornar a A, o ensaio não baixa o jogo novamente nem apaga ou rebaixa o banco de dados.

A execução local cobre um jogo em três fases. A matriz dos demais jogos, a instalação física, o comportamento com armazenamento realmente esgotado e a homologação externa precisam de evidências próprias. A compilação local de B não certifica um futuro artefato da CI.
