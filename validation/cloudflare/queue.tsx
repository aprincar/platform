import { createRoot } from 'react-dom/client';
import { GameHost } from '@aprincar/extension-host';
import type { ExtensionManifest } from '@aprincar/extension-contracts';

const manifest: ExtensionManifest = {
  manifestVersion: 1,
  id: 'aprincar.queue-test',
  kind: 'game',
  version: '1.0.0',
  publisher: 'aprincar',
  name: { 'pt-BR': 'Teste de fila' },
  engines: { aprincar: '^1.0.0', sdkProtocol: 1 },
  entrypoints: { game: 'game.html' },
  permissions: [],
  optionalPermissions: [],
  contributes: { skills: [] },
  offline: true,
  bundleMode: 'single-html',
};
let release!: () => void;
const gate = new Promise<void>((resolve) => {
  release = resolve;
});
const calls: number[] = [];
const services = {
  async handle(message: { requestId?: string }) {
    calls.push(Number(message.requestId));
    if (message.requestId === '0') await gate;
    document.getElementById('calls')!.textContent = JSON.stringify(calls);
    return { saved: true };
  },
};
const html = `<!doctype html><html><body><output id="responses"></output><script>
addEventListener('message', event => {
  if (event.data?.type !== 'APRINCAR_CONNECT') return;
  const port = event.ports[0], replies = [];
  port.onmessage = event => { replies.push(event.data); document.getElementById('responses').textContent = JSON.stringify(replies); };
  port.start();
  for (let i = 0; i < 40; i++) port.postMessage({ type:'session.start', requestId:String(i), payload:{} });
  port.postMessage({ type:'storage.set', requestId:'invalid', payload:{ key:'x', value:'x'.repeat(40000) } });
});
</script></body></html>`;
createRoot(document.getElementById('root')!).render(
  <>
    <button onClick={() => release()}>Liberar</button>
    <output id="calls">[]</output>
    <GameHost html={html} manifest={manifest} services={services} />
  </>,
);
