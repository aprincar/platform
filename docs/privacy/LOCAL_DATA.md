# Privacidade e dados locais

O Aprincar mantém perfis, progresso, sessões, recompensas, desenhos e missões no armazenamento local do navegador. Não é necessário criar uma conta para brincar. Dados de um perfil são separados por identificador; a exportação reúne os perfis deste navegador.

Na área do responsável, **Exportar cópia dos dados** salva um JSON com todos os perfis, seus limites e o histórico disponível. O arquivo não é criptografado. Guarde-o em local protegido. O PIN, os bloqueios, os relógios de uso, os recibos de operações, as preferências globais e os jogos baixados ficam fora do arquivo.

**Restaurar de uma cópia** lê esse arquivo no próprio navegador, sem enviá-lo. O conteúdo inteiro é conferido antes de gravar. Só entram os perfis que ainda não existem aqui; os demais não mudam. Um arquivo danificado ou alterado é recusado por completo.

Para excluir apenas um perfil, escolha **Excluir** na linha correspondente e digite o nome. Para remover todos os perfis deste navegador, escolha **Excluir todos os perfis**, confira a lista, digite `EXCLUIR` e escolha **Excluir definitivamente**. Se a lista mudar em outra aba antes da confirmação, a exclusão em lote será cancelada. Confira novamente os perfis antes de tentar outra vez.

A exclusão remove da mesma vez o perfil, o progresso, as evidências, as sessões, as recompensas, os estados de jogos e desenhos, a biblioteca, as missões, os recibos, o limite diário e o relógio de uso associados. O PIN e as preferências do dispositivo permanecem. Depois de excluir o último perfil, o responsável precisa entrar com o PIN para criar outro. Os arquivos públicos dos jogos permanecem disponíveis. Para removê-los, use o gerenciador offline antes de excluir o último perfil. A exclusão é definitiva neste navegador e não alcança arquivos já exportados, outras origens ou outros aparelhos.

O PIN é uma barreira local contra acessos acidentais, não autenticação forte contra quem controla o navegador. Não prometa conformidade jurídica sem revisão. O serviço de hospedagem pode processar dados técnicos necessários para entregar o site. A revisão dos registros de infraestrutura, permissões de extensões e política pública é parte do aceite #83.

Nos testes, use perfis fictícios. Verifique o conteúdo do JSON, a preservação do outro perfil, a exclusão em lote sem rede, a concorrência entre abas e a exigência de PIN ao retornar. Não utilize dados reais de crianças em CI.

As extensões não podem persistir acertos implícitos: o resultado é obrigatório, `visual-cue` legado vira `hint`, ajuda não conta como independência e habilidades observacionais não recebem avaliação de domínio. Evidências exigem sessão ativa correspondente ao perfil e jogo. Escritas de sessão, recompensas e armazenamento verificam a existência do perfil na própria transação para evitar ressurgimento de registros após exclusão. O shell de jogo é remontado ao mudar perfil, extensão, confiança ou integridade; a tentativa de recarregar passa novamente pelo limite diário. O cálculo de progresso ignora eventos duplicados e inválidos e exige sessões independentes distintas para elevar os estados superiores.

Nos novos eventos, os campos de alfabetização `targetId`, `catalogVersion` e `mechanic` são limitados aos identificadores e valores conhecidos do catálogo interno atual. Valores desconhecidos são omitidos no armazenamento sem rejeitar uma mensagem estruturalmente válida; registros históricos não são alterados. Novas versões ou itens legítimos exigem atualizar e testar os domínios antes da integração. Esse filtro reduz texto livre nesses campos, mas não anonimiza os dados nem substitui revisão de privacidade.

O catálogo oficial possui uma cópia local validada de contingência, separada dos perfis. A troca de perfil e os favoritos não disparam consultas de rede; a experiência infantil mantém catálogos externos desativados até uma curadoria futura. O gerenciador offline informa bytes do HTML/manifestos realmente baixados (não o tamanho total do IndexedDB). A contagem diária une intervalos sobrepostos, evitando dupla contagem de duas abas. A criação/seleção de perfil, favoritos, missões e limites verificam o perfil em transação; não alteram o schema. Contextos de falha ou de acerto assistido não contam como contextos independentes para consolidação pedagógica.

Downloads simultâneos da mesma inscrição de catálogo são coalescidos pelo ExtensionManager. A resolução e a remoção de um mesmo cache key são serializadas; inscrições com integridade/URL diferentes não compartilham a promessa. A falha de download não é memorizada permanentemente. O timeout de catálogo usa AbortController e remove listeners/temporizadores, sem exigir AbortSignal.any de navegadores mais novos.

Na Pintura Livre, cada gravação ou exclusão de desenho e a atualização do índice ocorrem em uma transação local. Journals de gravação e exclusão de versões anteriores são recuperados antes de novas alterações. Após a primeira operação atômica, versões antigas não podem alterar os dados de pintura por gravações separadas; hosts antigos não confirmam a operação nova. Uma revisão por desenho recusa edição ou exclusão baseada em versão antiga. A resolução assistida de conflitos ainda precisa ser projetada.

Para o inventário preliminar de dados, lacunas e decisões jurídicas pendentes, consulte [INVENTARIO_TRATAMENTO.md](./INVENTARIO_TRATAMENTO.md).
