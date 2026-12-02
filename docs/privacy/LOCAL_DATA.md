# Privacidade e dados locais

O Aprincar mantém perfis, progresso, sessões, recompensas, desenhos e missões no armazenamento local do navegador. Não é necessário criar uma conta para brincar. Dados de um perfil são separados por identificador; a exportação reúne os perfis deste navegador.

A área do responsável oferece exportação JSON e exclusão definitiva de um perfil. O PIN e as preferências globais não são exportados. O JSON não é criptografado e deve ficar sob controle do responsável. A exclusão remove progresso, sessões, recompensas, estados de jogos, biblioteca, missões e limite diário associados ao perfil; os arquivos públicos dos jogos baixados são compartilhados e permanecem disponíveis. Não elimina cópias anteriormente exportadas, nem dados existentes em outros dispositivos ou origens.

O PIN é uma barreira local contra acessos acidentais, não autenticação forte contra quem controla o navegador. Não prometa conformidade jurídica sem revisão. O serviço de hospedagem pode processar dados técnicos necessários para entregar o site. A revisão dos registros de infraestrutura, permissões de extensões e política pública é parte do aceite #83.

Para testar: usar apenas nomes fictícios, verificar exportação, exclusão seletiva, ausência de PIN no JSON e manutenção dos demais perfis. Não utilizar dados reais de crianças em CI.

As extensões não podem persistir acertos implícitos: o resultado é obrigatório, `visual-cue` legado vira `hint`, ajuda não conta como independência e habilidades observacionais não recebem avaliação de domínio. Evidências exigem sessão ativa correspondente ao perfil e jogo. Escritas de sessão, recompensas e armazenamento verificam a existência do perfil na própria transação para evitar ressurgimento de registros após exclusão. O shell de jogo é remontado ao mudar perfil, extensão, confiança ou integridade; a tentativa de recarregar passa novamente pelo limite diário. O cálculo de progresso ignora eventos duplicados e inválidos e exige sessões independentes distintas para elevar os estados superiores.
