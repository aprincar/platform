# Operação do Aprincar

O App e o Hub são aplicações estáticas. A produção publicada utiliza GitHub Pages e o Worker de proxy histórico. O destino nativo planejado é `aprincar-platform` em Cloudflare Workers Static Assets; não confundir um pacote aprovado com uma publicação remota.

## Instalação e continuidade

Abra o [beta publicado](https://aprincar.github.io/platform/) em um navegador atualizado. No Android/Chromium, use a opção de instalação do navegador quando disponível; no Safari/iOS, use Compartilhar → Adicionar à Tela de Início. Não há login obrigatório. Abra o App pelo menos uma vez conectado e prepare os jogos desejados na biblioteca ou no gerenciador offline. Confira o indicador de disponibilidade antes de viajar. A disponibilidade depende do armazenamento, do navegador e do download completo.

Os perfis, sessões e evidências ficam no navegador e na origem em que foram criados. Modo privado, limpeza de dados, troca de dispositivo ou mudança de domínio podem interromper a continuidade. Uma cópia dos dados em JSON pode ser exportada no modo responsável, e restaurada na mesma tela. Restaurar acrescenta os perfis que faltam e nunca altera os que já estão no navegador. No Safari, um site sem uso por 7 dias pode ter os dados apagados; oriente a instalar na tela de início e guardar uma cópia. O arquivo contém dados infantis e não é criptografado; mantenha-o protegido. Não recomende limpar o IndexedDB como primeiro passo de suporte.

## Diagnóstico e suporte

| Sintoma                            | Primeira ação segura                                                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Aplicação não abre                 | Verificar conexão e URL publicada; tentar recarregar uma vez.                                                               |
| Jogo indisponível offline          | Reconectar e confirmar download na biblioteca; conferir espaço livre.                                                       |
| “Esta brincadeira mudou”           | Houve publicação com o App aberto. Tocar em “Atualizar o Aprincar”; perfis e progresso são preservados.                     |
| Jogo não carrega                   | Verificar versão e integridade do catálogo; não desabilitar o sandbox.                                                      |
| Progresso aparentemente ausente    | Conferir origem, navegador e perfil; preservar os dados existentes.                                                         |
| Atividade auditiva indisponível    | Verificar mute e disponibilidade da gravação aprovada; não simular acerto.                                                  |
| Espaço insuficiente para baixar    | No modo responsável, abra o gerenciador offline e remova apenas downloads não necessários; depois tente baixar novamente.   |
| Espaço insuficiente durante o jogo | No candidato 1.1.0, siga a orientação de liberar espaço e retentar. Uma tentativa não gravada não conta como progresso.     |
| Formas 3D indisponíveis            | No candidato 1.1.0, volte pela seta do jogo e escolha outra atividade. Não force WebGL nem reduza a segurança do navegador. |

Antes de qualquer exclusão de dados, preserve os perfis. Remover um download não é excluir um perfil; não usar “Limpar dados do site” para liberar espaço. As instruções identificadas como 1.1.0 se referem ao candidato em homologação, não à versão estável anterior.

Para problemas comuns, use [SUPPORT.md](../SUPPORT.md). Para vulnerabilidades ou possível exposição de dados, use [SECURITY.md](../SECURITY.md). Nunca solicite PIN, nomes, registros de aprendizagem, fotos, áudio ou backup real de uma criança em uma issue pública.

## Checklist de release e rollback

1. Registrar SHA, resultado da CI, catálogo, artefato e GO/NO-GO em #85. Manter a origem antiga funcional.
2. Verificar o pacote e registrar o identificador da versão anterior do Worker e o SHA atualmente servido. Preservar o artefato anterior. Não alterar domínio ou dados locais antes da verificação.
3. Executar publicação somente do SHA aprovado. Conferir SHA, App, Hub, registries, manifestos e hashes de todos os jogos.
4. Se houver divergência, erro de integridade, falha persistente de navegação ou incidente de privacidade, interromper a promoção. Seguir “Reverter” abaixo; não fazer force-push ou apagar a origem estável.
5. Reexecutar o smoke a partir do checkout do SHA restaurado. Confirmar abertura de jogo com perfil fictício e funcionamento offline em navegador separado. Registrar horários, SHA anterior/novo, sintomas, causa e resultado; não incluir dados de usuários.

O procedimento de rollback remoto exige credencial e autorização apropriadas. Este documento não certifica que um rollback real foi executado.

### Publicar no GitHub Pages

Um merge em `main` monta e confere o site, mas não publica. Com o GO registrado e a CI verde no commit, abra Actions → Publish App and Hub to GitHub Pages → Run workflow em `main` e informe o SHA completo aprovado. O workflow recusa outro SHA ou verificações que não passaram. Depois confere o site publicado.

#### Configuração necessária no GitHub

Em 01/01/2027, estas proteções não existiam. Sem elas, uma única pessoa pode publicar. Quem administra a organização precisa:

- exigir revisores no ambiente `github-pages` e em `cloudflare-production`;
- proteger `main` e `develop`: pull request, aprovação dos CODEOWNERS e as verificações da CI obrigatórias;
- confirmar que as equipes citadas em `.github/CODEOWNERS` existem e têm acesso de escrita.

Abrir direto o endereço de um jogo no GitHub Pages executa esse jogo na mesma origem do App, sem o isolamento que o App e o Worker aplicam. Por isso, só jogos oficiais revisados entram no site. O Worker nativo elimina essa diferença.

### Reverter

- **GitHub Pages:** em um branch novo a partir de `main`, rode `git revert <SHA com defeito>`; em um merge, acrescente `-m 1`. Abra o pull request, espere a CI verde, faça o merge e publique o novo SHA como acima. O App instalado recebe a versão revertida como uma atualização comum, sem perder perfis.
- **Cloudflare:** restaure a versão anterior do Worker no painel e confira o SHA servido.

Antes do primeiro GO, ensaie a reversão no ambiente real e registre o tempo gasto. Isso ainda não foi feito.

## Smoke somente leitura

A partir de um checkout limpo do SHA que se espera encontrar publicado:

```bash
npm ci
npm run build:games
node scripts/verify-published-site.mjs https://aprincar.github.io/platform/ "$(git rev-parse HEAD)"
```

O comando não publica nada e não precisa de token Cloudflare. Usa exclusivamente recursos estáticos públicos, exige o SHA esperado antes e depois da verificação e compara os três catálogos, manifestos e hashes de todos os jogos com o checkout. Para o Worker nativo, utilize a URL da raiz do ambiente aprovado, após a associação do domínio. Um sucesso técnico não substitui a homologação pedagógica, de dispositivo ou o GO/NO-GO.

A monitoração deve usar apenas disponibilidade HTTP, duração de requisições, códigos de erro e versão publicada. Não instrumentar identidade, atividade individual, comportamento, voz ou dados de aprendizagem de crianças.

## Configuração técnica

`VITE_APRINCAR_REGISTRY_URLS` acrescenta catálogos HTTPS ao Hub durante o desenvolvimento. O App não os consulta. O site compilado bloqueia endereços externos pela política de segurança (`scripts/page-policy.mjs`), igual à do Worker. `APRINCAR_GAMES_BASE_URL` configura o catálogo na geração dos jogos. O service worker mantém o shell local; os bundles de jogos são validados pelo ExtensionManager. Veja [Cloudflare](CLOUDFLARE_DEPLOYMENT.md) para build e publicação.

## Sessões interrompidas

No histórico do responsável, uma sessão sem `endedAt` aparece como “Sem encerramento registrado”, e não como atividade necessariamente em andamento. O tempo exibido corresponde ao último checkpoint persistido. Uma interrupção abrupta do navegador pode impedir o registro de encerramento; não estimar tempo posterior sem evidência.

## Ensaio local de atualização e reversão

A suíte Cloudflare inclui uma troca controlada de duas revisões do Service Worker compilado no servidor de loopback. Verifica que a revisão nova espera o encerramento do cliente anterior, ativa na mesma origem, preserva a prática registrada em um jogo real e permite reabertura offline do bundle durante atualização e reversão. O marcador é exclusivo do servidor de teste: não altera o Worker de produção, o catálogo ou o schema IndexedDB. As duas revisões usam o mesmo App e os mesmos assets; portanto este ensaio não substitui migração entre builds diferentes nem rollback real Cloudflare. A recuperação de quota também é testada com um adaptador que rejeita escrita; o jogo não é considerado disponível offline até gravação válida, e a interface orienta liberar downloads. Não simular aprovação de armazenamento em aparelhos físicos.

### Reversão entre dois artefatos reais (sem publicar)

Além do ensaio de duas revisões do mesmo service worker, use dois ZIPs CI de SHAs diferentes, obtidos de execuções confiáveis. Confira o SHA-256 de cada ZIP com o digest registrado no respectivo run; extraia-os em diretórios separados. Cada diretório deve conter `dist/cloudflare/` e `deploy/cloudflare/native-worker.mjs`.

No checkout revisado da plataforma, execute:

```bash
node scripts/verify-local-rollback.mjs   /caminho/candidato SHA_COMPLETO_CANDIDATO   /caminho/anterior SHA_COMPLETO_ANTERIOR
```

O comando carrega os dois Workers no processo local, com binding de arquivos estáticos e origem sintética. Confere em cada fase candidato → anterior → candidato o SHA, App/Hub, três catálogos byte a byte, manifestos e hashes de cada jogo, rota profunda, service worker e 404 de asset inexistente. Qualquer divergência interrompe o ensaio. O script não faz upload, não abre o navegador e não simula migração de IndexedDB; para esta última, teste os builds em uma origem de homologação autorizada usando apenas perfil fictício. Não execute Workers de origem desconhecida.

A evidência deve registrar os dois SHAs, digest de cada ZIP, saída de cada fase, ambiente e limitações. Em 24/12/2026, o ensaio passou com os pares a07dab8 → 31cb3df → a07dab8 e 7f6dc16 → a07dab8 → 7f6dc16; a entrada com SHA incorreto foi rejeitada. Os digests e links dos pacotes constam no PR #101. Isso não comprova rollback remoto. A versão publicada `912ea412a9c8b0db4edb433283e6824292bbffee` passou smoke somente leitura nas duas origens existentes em 24/12/2026, com catálogo reconstruído do código exato do SHA; não houve alteração do site.

## Ensaio de suporte e falha de integridade

Antes da homologação, o mantenedor indica quem assume triagem, quem pode autorizar contenção e quem valida a recuperação. Registre também o substituto, o contato privado testado e a data da próxima conferência. Sem esses dados o plantão está pendente. Não há prazo de resposta prometido.

| Sinal inicial                                           | Prioridade e encaminhamento proposto                                                                                  | Condição para retomar                                                                                         |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Arquivo divergente, perfil exposto ou conteúdo indevido | Alta. Suspender a promoção e acionar o responsável por segurança conforme SECURITY.md.                                | Identificar a versão afetada, verificar a versão de retorno e confirmar a contenção por revisão independente. |
| Perda de progresso ou falha recorrente de abertura      | Alta. Preservar o perfil e escalar para quem mantém o App. Se houver risco de exposição, seguir o canal de segurança. | Reproduzir com perfil fictício e verificar leitura, gravação e reinício.                                      |
| Barreira de teclado, toque ou leitura                   | Registrar a ação inacessível e escalar para acessibilidade. Se impedir o fluxo, bloquear a promoção.                  | Repetir a ação por teclado, toque e tecnologia assistiva no aparelho afetado.                                 |
| Dúvida sobre instalação ou espaço                       | Suporte comum com instruções de SUPPORT.md.                                                                           | O responsável confirma a disponibilidade sem excluir perfis.                                                  |

**Mensagem de orientação à família**

> Interrompa a atividade afetada. Mantenha os dados do navegador e os perfis. Para nos ajudar, informe apenas o modelo de aparelho, o navegador, o nome da atividade e se havia conexão. Não envie nome da criança, PIN, arquivo de backup, voz ou imagem. Em caso de suspeita de exposição, procure o canal privado do projeto.

**Ensaio técnico local**

Com o pacote nativo já compilado e o SHA esperado confirmado no Git, execute na raiz do repositório. Substitua os caminhos se o pacote estiver em outra árvore.

```sh
node validation/checkpoint/incident.mjs dist/cloudflare "$(git rev-parse HEAD)"
```

O ensaio valida o pacote, descarta o último byte de uma cópia em memória de cada HTML e exige rejeição pelo verificador de entrega. Depois relê o original, compara os bytes e confere o pacote inteiro. A decisão fica em HOLD mesmo se a simulação passar. O teste cobre o verificador local. Para conferir o retorno com persistência, acrescente os logs dos ensaios de Worker e navegador em duas revisões. Não há publicação, envio de mensagens, alteração de configurações nem teste de um canal real.

**Registro mínimo da simulação**

Guarde apenas horário, ambiente sintético, SHA esperado, digest do arquivo, sintoma, prioridade, ação, comprovantes dos testes e pendências. Confirme o funcionamento do canal particular com o mantenedor antes de solicitar relatos sensíveis. Se não houver canal disponível, suspenda a coleta e mantenha o bloqueio.
