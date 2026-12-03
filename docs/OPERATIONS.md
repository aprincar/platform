# Operação do Aprincar

O App e o Hub são aplicações estáticas. A produção publicada utiliza GitHub Pages e o Worker de proxy histórico. O destino nativo planejado é `aprincar-platform` em Cloudflare Workers Static Assets; não confundir um pacote aprovado com uma publicação remota.

## Instalação e continuidade

Abra o [beta publicado](https://aprincar.github.io/platform/) em um navegador atualizado. No Android/Chromium, use a opção de instalação do navegador quando disponível; no Safari/iOS, use Compartilhar → Adicionar à Tela de Início. Não há login obrigatório. Abra o App pelo menos uma vez conectado e prepare os jogos desejados na biblioteca ou no gerenciador offline. Confira o indicador de disponibilidade antes de viajar. A disponibilidade depende do armazenamento, do navegador e do download completo.

Os perfis, sessões e evidências ficam no navegador e na origem em que foram criados. Modo privado, limpeza de dados, troca de dispositivo ou mudança de domínio podem interromper a continuidade. O backup JSON pode ser exportado no modo responsável, mas ainda não existe importação automática. O arquivo contém dados infantis e não é criptografado; mantenha-o protegido. Não recomende limpar o IndexedDB como primeiro passo de suporte.

## Diagnóstico e suporte

| Sintoma                         | Primeira ação segura                                                       |
| ------------------------------- | -------------------------------------------------------------------------- |
| Aplicação não abre              | Verificar conexão e URL publicada; tentar recarregar uma vez.              |
| Jogo indisponível offline       | Reconectar e confirmar download na biblioteca; conferir espaço livre.      |
| Jogo não carrega                | Verificar versão e integridade do catálogo; não desabilitar o sandbox.     |
| Progresso aparentemente ausente | Conferir origem, navegador e perfil; preservar os dados existentes.        |
| Atividade auditiva indisponível | Verificar mute e disponibilidade da gravação aprovada; não simular acerto. |

Para problemas comuns, use [SUPPORT.md](../SUPPORT.md). Para vulnerabilidades ou possível exposição de dados, use [SECURITY.md](../SECURITY.md). Nunca solicite PIN, nomes, registros de aprendizagem, fotos, áudio ou backup real de uma criança em uma issue pública.

## Checklist de release e rollback

1. Registrar SHA, resultado da CI, catálogo, artefato e GO/NO-GO em #85. Manter a origem antiga funcional.
2. Verificar o pacote e registrar o identificador da versão anterior do Worker e o SHA atualmente servido. Preservar o artefato anterior. Não alterar domínio ou dados locais antes da verificação.
3. Executar publicação somente do SHA aprovado. Conferir SHA, App, Hub, registries, manifestos e hashes de todos os jogos.
4. Se houver divergência, erro de integridade, falha persistente de navegação ou incidente de privacidade, interromper a promoção. Restaurar a versão anterior no painel Cloudflare ou republicar o artefato conhecido do GitHub Pages conforme o ambiente afetado; não fazer force-push ou apagar a origem estável.
5. Reexecutar o smoke a partir do checkout do SHA restaurado. Confirmar abertura de jogo com perfil fictício e funcionamento offline em navegador separado. Registrar horários, SHA anterior/novo, sintomas, causa e resultado; não incluir dados de usuários.

O procedimento de rollback remoto exige credencial e autorização apropriadas. Este documento não certifica que um rollback real foi executado.

## Smoke somente leitura

A partir de um checkout limpo do SHA que se espera encontrar publicado:

```bash
node scripts/verify-published-site.mjs https://aprincar.github.io/platform/ "$(git rev-parse HEAD)"
```

O comando não publica nada e não precisa de token Cloudflare. Usa exclusivamente recursos estáticos públicos, exige o SHA esperado antes e depois da verificação e compara os três catálogos, manifestos e hashes de todos os jogos com o checkout. Para o Worker nativo, utilize a URL da raiz do ambiente aprovado, após a associação do domínio. Um sucesso técnico não substitui a homologação pedagógica, de dispositivo ou o GO/NO-GO.

A monitoração deve usar apenas disponibilidade HTTP, duração de requisições, códigos de erro e versão publicada. Não instrumentar identidade, atividade individual, comportamento, voz ou dados de aprendizagem de crianças.

## Configuração técnica

`VITE_APRINCAR_REGISTRY_URLS` permite catálogos adicionais HTTPS. O App só os consulta após consentimento e não permite que fontes externas atribuam a si mesmas confiança oficial ou curada. `APRINCAR_GAMES_BASE_URL` configura o catálogo na geração dos jogos. O service worker mantém o shell local; os bundles de jogos são validados pelo ExtensionManager. Veja [Cloudflare](CLOUDFLARE_DEPLOYMENT.md) para build e publicação.

## Sessões interrompidas

No histórico do responsável, uma sessão sem `endedAt` aparece como “Sem encerramento registrado”, e não como atividade necessariamente em andamento. O tempo exibido corresponde ao último checkpoint persistido. Uma interrupção abrupta do navegador pode impedir o registro de encerramento; não estimar tempo posterior sem evidência.

## Ensaio local de atualização e reversão

A suíte Cloudflare inclui uma troca controlada de duas revisões do Service Worker compilado no servidor de loopback. Verifica que a revisão nova espera o encerramento do cliente anterior, ativa na mesma origem, preserva a prática registrada em um jogo real e permite reabertura offline do bundle durante atualização e reversão. O marcador é exclusivo do servidor de teste: não altera o Worker de produção, o catálogo ou o schema IndexedDB. As duas revisões usam o mesmo App e os mesmos assets; portanto este ensaio não substitui migração entre builds diferentes nem rollback real Cloudflare. A recuperação de quota também é testada com um adaptador que rejeita escrita; o jogo não é considerado disponível offline até gravação válida, e a interface orienta liberar downloads. Não simular aprovação de armazenamento em aparelhos físicos.
