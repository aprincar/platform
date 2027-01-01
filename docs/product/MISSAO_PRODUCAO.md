# Missão Production Ready

Registro vivo da missão iniciada em 01/01/2027. O histórico detalhado por SHA continua em [APRINCAR_EXECUTION_STATUS.md](./APRINCAR_EXECUTION_STATUS.md). **Veredito atual: NO-GO.**

## Objetivo

Entregar a faixa 2–14 completa, com as cinco jornadas integradas e aprovadas, pronta para famílias reais. Nenhuma atividade sem parecer humano aparece para a criança.

## Critérios de aceite

1. Jornadas críticas executadas em navegador real: primeiro acesso, brincar, retomar, trocar perfil, limite diário, offline, atualização, exportar e excluir dados.
2. Nenhum defeito crítico ou alto conhecido.
3. Testes do núcleo, jogos, App/Hub, PWA e Worker aprovados no mesmo SHA, aqui e na CI.
4. WCAG A/AA automatizável sem violações nos três temas. Leitor de tela e aparelhos reais contam à parte.
5. Instalação, operação, reversão e privacidade documentadas.
6. Duas rodadas de revisão independente depois da última mudança significativa.
7. Pareceres externos registrados. Sem eles, o máximo possível é GO CONDICIONAL.

## Backlog

P0 impede uso ou expõe dados; P1 é defeito alto; P2 é relevante; P3 é melhoria.

| Id     | P   | Problema                                                                                                                                                                              | Situação                                                                                                 |
| ------ | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| A1     | P1  | O limite de mensagens por sessão parava de registrar progresso em visitas longas                                                                                                      | Corrigido em `141b526`, com teste                                                                        |
| A3     | P1  | O limite diário descartava o desenho ainda não guardado                                                                                                                               | Corrigido, com teste                                                                                     |
| A4     | P1  | Depois de uma publicação, o jogo não baixado falhava com mensagem técnica                                                                                                             | Corrigido, com teste                                                                                     |
| U1     | P1  | A Cesta de Frutas não podia ser concluída pelo teclado em todas as telas                                                                                                              | Corrigido, com teste                                                                                     |
| U2     | P1  | O Progresso e as trilhas ignoravam o que a criança já tinha jogado                                                                                                                    | Corrigido, com teste                                                                                     |
| U3     | P1  | Textos sem contraste nos temas Escuro e Alto contraste                                                                                                                                | Corrigido, com axe em 13 rotas                                                                           |
| U4     | P1  | De 11 a 14 anos, a busca vazia mandava limpar filtros que não existiam                                                                                                                | Corrigido, com teste                                                                                     |
| A2     | P2  | A prévia antiga da interface era publicada junto do produto                                                                                                                           | Corrigido em `b4bb1cf`; sai do ar só com nova publicação de `main`                                       |
| A5     | P2  | A Home escondia os jogos enquanto atualizava downloads                                                                                                                                | Corrigido; falta medir em rede lenta                                                                     |
| A6     | P2  | Versões antigas dos jogos ocupavam espaço para sempre                                                                                                                                 | Corrigido; fica a atual e a anterior                                                                     |
| A7     | P2  | Ajuste do relógio no mesmo dia bloqueava a criança                                                                                                                                    | Corrigido, com teste                                                                                     |
| U5–U13 | P2  | Biblioteca, rótulos, página não encontrada, idades, troca de perfil e linha do tempo                                                                                                  | Corrigidos, com testes                                                                                   |
| D1     | P1  | A cópia dos dados podia ser exportada, mas não restaurada. O Safari pode apagar dados de sites após 7 dias sem uso                                                                    | Corrigido, com teste                                                                                     |
| J1     | P2  | Jornadas 4–5 e 6–7 no App                                                                                                                                                             | Cartões para o adulto prontos em Missões, fechados até haver ficha assinada                              |
| J2     | P2  | Brincar Juntos 2–3                                                                                                                                                                    | Doze cartões físicos prontos, fechados até haver ficha assinada                                          |
| A9–A11 | P3  | Validadores divergentes, política dentro de comentário, runtimes sem uso                                                                                                              | Corrigidos em `ab84c0c` e `f111189`                                                                      |
| U14    | P3  | Detalhes visuais: banana, singular de minuto, alvos de 36 px                                                                                                                          | Corrigidos, com medição de 44 px nas páginas infantis                                                    |
| R1     | P1  | No celular, escolher o arquivo da cópia ocultava a página e trancava a área do responsável                                                                                            | Corrigido, com teste; falta aparelho real                                                                |
| R2     | P1  | O job de publicação conferia o site sem gerar os jogos e falharia                                                                                                                     | Corrigido; só uma publicação prova                                                                       |
| R3     | P1  | Aos 2 e 3 anos, as missões pediam letras, sílabas e objetos soltos                                                                                                                    | Corrigido, com teste                                                                                     |
| R4     | P1  | De 11 a 14 anos, o cadastro não avisava que ainda não há jogos e os mundos levavam a páginas vazias                                                                                   | Corrigido, com teste                                                                                     |
| R5     | P2  | Traço em andamento e galeria aberta ficavam fora do desenho guardado no fim do tempo                                                                                                  | Corrigido, com teste do traço                                                                            |
| R6     | P2  | Uma cópia feita por versão antiga era recusada por idade vazia                                                                                                                        | Corrigido, com teste                                                                                     |
| R7     | P2  | Falha ao carregar o catálogo aparecia como idade sem jogos                                                                                                                            | Corrigido, com teste                                                                                     |
| R8     | P2  | O limite diário chegava sem aviso e era chamado de meta                                                                                                                               | Corrigido, com teste                                                                                     |
| R9     | P2  | Os jogos 8–14 não entrariam em Mundos nem em Progresso ao serem aprovados                                                                                                             | Corrigido                                                                                                |
| R10    | P2  | Páginas sem título próprio, erro de jogo não anunciado e páginas do responsável sem título principal                                                                                  | Corrigidos; título e h1 conferidos em 13 rotas                                                           |
| R11    | P2  | Cartões em família com notas internas e cuidados vagos (massa, sons, panos)                                                                                                           | Reescritos; o educador ainda precisa aprovar                                                             |
| R12    | P3  | Adiantar o relógio até o dia seguinte renova o tempo diário                                                                                                                           | Aceito: sem servidor, não há como distinguir de um aparelho suspenso                                     |
| R13    | P3  | Dois links iguais no cartão do jogo, avatar escolhido fora do cabeçalho, termos misturados, cartões sem materiais e duração                                                           | Aberto                                                                                                   |
| S1     | P1  | Perfil do primeiro beta salvo com idade 0 quebrava a tela inicial                                                                                                                     | Corrigido, com teste                                                                                     |
| S2     | P2  | As cópias exportadas pelo primeiro beta eram recusadas                                                                                                                                | Corrigido, com teste                                                                                     |
| S3     | P2  | Perfil sem idade recebia missões para maiores e a explicação errada                                                                                                                   | Corrigido, com teste                                                                                     |
| S4     | P3  | Botão de atualizar preso, trava do responsável sem contar o aparelho suspenso, filtro preso ao trocar de perfil, missão do dia trocando às 21h                                        | Corrigidos                                                                                               |
| S5     | P2  | Aparelho suspenso de um dia para o outro com o jogo aberto pede que um adulto confirme o horário                                                                                      | Mantido: é a proteção que impede renovar o tempo mudando a data com o jogo aberto                        |
| B1     | P1  | Assinar uma jornada quebrava o pacote e os testes, que fixavam 14 jogos                                                                                                               | Corrigido. O ensaio com fichas fictícias roda na CI e publica 18 jogos e 3 coleções                      |
| B2     | P1  | Um merge em `main` publicava sem esperar CI nem GO                                                                                                                                    | Corrigido: só por ação manual, com o SHA aprovado e verificações verdes                                  |
| B3     | P2  | A reversão do Pages não tinha passo a passo                                                                                                                                           | Documentada; falta ensaiar no ambiente real                                                              |
| B4     | P2  | O comando de conferência do site falhava em checkout limpo                                                                                                                            | Corrigido                                                                                                |
| B5     | P2  | Não havia instrução nem leitura amigável para aprovar os cartões                                                                                                                      | Corrigido: HTML, linha no dossiê e passos                                                                |
| B6     | P2  | A ficha confere dois nomes, mas não a identidade                                                                                                                                      | Reduzido: CODEOWNERS exige a pedagogia; depende da proteção de branch no GitHub                          |
| B7     | P2  | O site no Pages não tinha a política de segurança do Worker                                                                                                                           | Corrigido: a mesma política vai dentro das páginas. `nosniff` e Permissions-Policy só existem no Worker  |
| B8     | P2  | CI sem WebKit, material de revisão, segredos, componentes e actions fixadas                                                                                                           | Corrigido, exceto WebKit na E2E do App, que segue só local                                               |
| C1     | P1  | O workflow do Cloudflare testava o pacote antes de montar os jogos e falharia após a primeira assinatura. O ensaio não percebia, porque montava antes                                 | Corrigido: o teste vem depois da build                                                                   |
| C2     | P2  | A alfabetização assinada quebrava a build, o pacote e o dossiê                                                                                                                        | Corrigido. O ensaio agora assina também a alfabetização, com tons no lugar das vozes, e publica 21 jogos |
| C3     | P2  | Um merge em `main` podia criar a release pública sem GO                                                                                                                               | Corrigido: a release exige que o commit seja o publicado                                                 |
| C4     | P2  | Uma cópia do primeiro beta voltava sem limite diário                                                                                                                                  | Corrigido, com teste: vale o tempo escolhido no cadastro                                                 |
| C5     | P2  | Um merge podia interromper uma publicação em andamento                                                                                                                                | Corrigido                                                                                                |
| C6     | P2  | O ambiente de publicação não exige revisor, e `main` e `develop` não exigem verificações                                                                                              | Aberto: só quem administra a organização pode ligar. Passos em `docs/OPERATIONS.md`                      |
| C7     | P3  | A mesma pessoa podia assinar os dois papéis da alfabetização; registro repetido na cópia era tratado como falta de espaço; variáveis do Git podiam levar o ensaio ao repositório real | Corrigidos, os dois primeiros com teste                                                                  |
| C8     | P3  | No Pages, o endereço direto de um jogo abre sem o isolamento do Worker                                                                                                                | Documentado; some com o Worker nativo                                                                    |
| C9     | P2  | O CodeQL apontou duas expressões do validador de pacotes que um arquivo malicioso tornaria muito lentas                                                                               | Corrigido, com teste. Nenhum caso antes barrado passa agora, em 2 milhões de entradas aleatórias         |

## Decisões

| Decisão                                                                                    | Motivo                                                                                |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Ao fim do tempo diário, o App pede à Pintura Livre que guarde o desenho e espera até 2,5 s | A criança não deve perder o que fez, e o limite não pode depender da resposta do jogo |
| O jogo recusado por integridade oferece atualizar o App; a verificação não é afrouxada     | A causa comum é uma publicação nova, mas a proteção vale para qualquer causa          |
| A política de segurança entra antes de qualquer byte do jogo                               | Procurar `<head>` no HTML do jogo podia ser enganado por um comentário                |
| Progresso em palavras, sem porcentagem para a criança                                      | Especificação da interface, seções 21 e 22                                            |
| Os testes locais usam também a fonte padrão da CI                                          | Um excesso de 15 px em 320 px só aparecia com DejaVu Sans                             |

## Revisões independentes

| Rodada            | Base                   | Perspectivas                                            | Resultado                                                                                                  |
| ----------------- | ---------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1, em 01/01/2027  | árvore sobre `ab84c0c` | Código e segurança; produto, acessibilidade e pedagogia | Nenhum P0. Achados R1 a R13                                                                                |
| 2, em 01/01/2027  | `ef800a9`              | Regressão e dados; instalação, operação e entrega       | Nenhum P0. Três P1 (S1, B1, B2). Veredito dos revisores: NO-GO                                             |
| 3A, em 01/01/2027 | `3357270`              | Segurança, dados e publicação                           | Nenhum P0. Um P1 (C1). Nenhum caminho para conteúdo sem ficha chegar à criança. Veredito do revisor: NO-GO |

As duas rodadas finais exigidas só contam depois da última mudança significativa.

## Bloqueios externos

| Depende de                          | Para liberar                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Jurídico e definição de controlador | LGPD e ECA Digital, retenção, canal privado                                                             |
| Educadores das três etapas          | BNCC, prontidão, as jornadas 8–14 e as três coleções 2–7                                                |
| Responsável pelo produto            | Manter ou não “Já sabe muito bem” (seção 22 da especificação); a revisão considera a frase forte demais |
| Revisor de voz                      | 142 instruções, 60 clipes e 6 fonemas                                                                   |
| Aparelhos e leitores de tela reais  | Acessibilidade e desempenho                                                                             |
| Famílias com consentimento          | Piloto                                                                                                  |
| Responsável pelo produto            | Publicação de `main`, PR #101 e GO final                                                                |
