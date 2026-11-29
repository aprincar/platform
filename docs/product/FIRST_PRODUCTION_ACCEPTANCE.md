# Homologação da primeira produção

Branch única: feat/production-v5-integration. PR #88. Use sempre dados de teste fictícios.

## Critérios de aceite por etapa

| Área         | Verificação necessária                                                              |
| ------------ | ----------------------------------------------------------------------------------- |
| Plataforma   | CI, dependências, build, artefatos, SHA publicado, rollback                         |
| Interface    | Pré-leitores, teclado, contraste, zoom, toque e redução de movimento                |
| Jogos        | 14 jogos, cinco viewports, desafios corretos e incorretos, recuperação, touch real  |
| Aprendizagem | Evidências isoladas, recomendações justificáveis, missões sem inferência de domínio |
| Privacidade  | Exportação, exclusão seletiva, sandbox, permissões e revisão de dados técnicos      |
| Offline      | Instalação, perda de rede, cache íntegro, atualização, rollback, quota insuficiente |

## Piloto supervisionado

Convidar responsáveis voluntários, obter autorização adequada e permitir desistência. Não registrar nomes reais, voz, imagens ou dados identificáveis no repositório. Avaliar crianças na faixa-alvo com supervisão: iniciar brincadeira, entender instruções, recuperar erro, voltar ao início e realizar missão fora da tela. Registrar somente observações necessárias e problemas por categoria, sem rótulos diagnósticos ou ranking. O responsável verifica troca de perfil, PIN, limite, progresso, exportação e exclusão. Testar em aparelhos reais Android, iOS e desktop, com e sem rede.

## Gate

Automação não equivale à homologação presencial. Não marcar piloto ou aprovação visual como concluídos sem evidências. Registrar problemas bloqueadores e SHA testado na issue #64; decisão explícita GO/NO-GO em #85. A versão estável permanece disponível pelo Worker Aprincar (proxy provisório do GitHub Pages). O deploy nativo depende da autorização do repositório na Cloudflare.
