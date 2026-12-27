# Cabeçalhos do pacote nativo

O Worker aplica a política às rotas do App e do Hub, aos arquivos estáticos, aos redirecionamentos e aos erros. O script de empacotamento para publicação usa `run_worker_first` porque o envio direto dos arquivos não interpreta um arquivo `_headers` local. Isso faz os pedidos de arquivos estáticos passarem pelo Worker. O responsável pela operação deve considerar esse tráfego ao avaliar consumo e capacidade antes de uma futura publicação autorizada.

Os endereços estáveis do catálogo, dos jogos e dos manifestos exigem revalidação HTTP, assim como o shell, o service worker e o marcador do pacote. Os arquivos de build com nome versionado conservam a diretiva de cache dos assets. A política de resposta conserva MIME, ETag, corpo e status do recurso.

## Limite de compatibilidade

Os jogos usam `srcdoc` em iframe sem acesso à origem do App. Esse documento herda a CSP do App e acrescenta a política do SDK. O shell do App permite scripts inline para a ponte do host e para os scripts dos jogos, inclusive de versões anteriores salvas no dispositivo. Isso limita a proteção contra injeção de scripts inline no próprio documento do App. Os atributos de evento e a avaliação dinâmica de strings ficam bloqueados. O Hub e o service worker não têm essa permissão de scripts inline. Os arquivos de jogo servidos diretamente recebem uma CSP com `sandbox` e scripts bloqueados.

O host restringe conexões à própria origem. Câmera, microfone e geolocalização estão desativados no pacote nativo. Jogos futuros que precisem de recursos adicionais exigem nova revisão de permissões.

## Verificação local

Em um checkout limpo com as dependências instaladas, use os comandos abaixo. A prévia de alfabetização só é lida pelo servidor de validação. A verificação de pacote sem argumentos termina antes de qualquer operação remota.

```sh
node --test deploy/cloudflare/native-worker.test.mjs scripts/verify-cloudflare-package.test.mjs
npm run build:cloudflare
node scripts/deploy-cloudflare.mjs
npm run build:literacy-preview -w aprincar-games-official
npx playwright test -c playwright.cloudflare.config.ts headers.spec.ts native.spec.ts update.spec.ts
```

O teste HTTP confere os cabeçalhos de rotas, módulos, catálogo, worker e arquivos dos jogos, incluindo hashes do HTML e do manifesto normalizado. O servidor dessa suíte inclui um marcador de revisão exclusivo de teste no service worker. Para comparar os arquivos originais entre duas versões, execute também o [ensaio de atualização e reversão](../pwa/ROLLBACK.md).

Os testes usam o Worker em processo e navegadores locais. O comportamento da borda, o consumo do serviço e os cabeçalhos de uma publicação futura exigem validação separada.
