import worker from '../deploy/cloudflare/native-worker.mjs';

/**
 * Hosts without custom headers, such as GitHub Pages, get the Worker's own
 * policy inside the page. Only frame-ancestors has no effect there.
 */
export async function pagePolicy(path) {
  const assets = { fetch: async () => new Response('') };
  const response = await worker.fetch(new Request('https://aprincar.invalid' + path), { ASSETS: assets });
  return response.headers.get('Content-Security-Policy').replace("frame-ancestors 'none'; ", '');
}

export const pagePolicyPlugin = (path) => ({
  name: 'aprincar-page-policy',
  // The development server needs inline scripts and a socket.
  apply: 'build',
  async transformIndexHtml(html) {
    const meta = `<meta http-equiv="Content-Security-Policy" content="${await pagePolicy(path)}" />`;
    return html
      .replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
      .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${meta}`);
  },
});
