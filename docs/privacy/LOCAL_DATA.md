# Privacidade e dados locais

O Aprincar mantém perfis, progresso, sessões, recompensas, desenhos e missões no armazenamento local do navegador. Não é necessário criar uma conta para brincar. Dados de um perfil são separados por identificador; a exportação reúne os perfis deste navegador.

A área do responsável oferece exportação JSON e exclusão definitiva de um perfil. O PIN e as preferências globais não são exportados. O JSON não é criptografado e deve ficar sob controle do responsável. A exclusão remove progresso, sessões, recompensas, estados de jogos, biblioteca, missões e limite diário associados ao perfil; os arquivos públicos dos jogos baixados são compartilhados e permanecem disponíveis. Não elimina cópias anteriormente exportadas, nem dados existentes em outros dispositivos ou origens.

O PIN é uma barreira local contra acessos acidentais, não autenticação forte contra quem controla o navegador. Não prometa conformidade jurídica sem revisão. O serviço de hospedagem pode processar dados técnicos necessários para entregar o site. A revisão dos registros de infraestrutura, permissões de extensões e política pública é parte do aceite #83.

Para testar: usar apenas nomes fictícios, verificar exportação, exclusão seletiva, ausência de PIN no JSON e manutenção dos demais perfis. Não utilizar dados reais de crianças em CI.

As extensões não podem persistir acertos implícitos: o resultado é obrigatório, `visual-cue` legado vira `hint`, ajuda não conta como independência e habilidades observacionais não recebem avaliação de domínio. Evidências exigem sessão ativa correspondente ao perfil e jogo. Escritas de sessão, recompensas e armazenamento verificam a existência do perfil na própria transação para evitar ressurgimento de registros após exclusão. O shell de jogo é remontado ao mudar perfil, extensão, confiança ou integridade; a tentativa de recarregar passa novamente pelo limite diário. O cálculo de progresso ignora eventos duplicados e inválidos e exige sessões independentes distintas para elevar os estados superiores.

Nos novos eventos, os campos de alfabetização `targetId`, `catalogVersion` e `mechanic` são limitados aos identificadores e valores conhecidos do catálogo interno atual. Valores desconhecidos são omitidos no armazenamento sem rejeitar uma mensagem estruturalmente válida; registros históricos não são alterados. Novas versões ou itens legítimos exigem atualizar e testar os domínios antes da integração. Esse filtro reduz texto livre nesses campos, mas não anonimiza os dados nem substitui revisão de privacidade.

O catálogo oficial possui uma cópia local validada de contingência, separada dos perfis. A troca de perfil e os favoritos não disparam consultas de rede; a experiência infantil mantém catálogos externos desativados até uma curadoria futura. O gerenciador offline informa bytes do HTML/manifestos realmente baixados (não o tamanho total do IndexedDB). A contagem diária une intervalos sobrepostos, evitando dupla contagem de duas abas. A criação/seleção de perfil, favoritos, missões e limites verificam o perfil em transação; não alteram o schema. Contextos de falha ou de acerto assistido não contam como contextos independentes para consolidação pedagógica.

Downloads simultâneos da mesma inscrição de catálogo são coalescidos pelo ExtensionManager. A resolução e a remoção de um mesmo cache key são serializadas; inscrições com integridade/URL diferentes não compartilham a promessa. A falha de download não é memorizada permanentemente. O timeout de catálogo usa AbortController e remove listeners/temporizadores, sem exigir AbortSignal.any de navegadores mais novos.

Para o inventário preliminar de dados, lacunas e decisões jurídicas pendentes, consulte [INVENTARIO_TRATAMENTO.md](./INVENTARIO_TRATAMENTO.md).
