// Native assets, no remote origin or child-data collection.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (url.pathname === '/' || url.pathname === '/app' || url.pathname === '/hub') {
      url.pathname = url.pathname === '/hub' ? '/hub/' : '/app/';
      return Response.redirect(url, 302);
    }
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return asset;
    const path = url.pathname;
    const navigation = request.headers.get('Accept')?.includes('text/html');
    const reserved = ['/app/assets/', '/app/icons/', '/app/extensions/'].some((prefix) =>
      path.startsWith(prefix),
    );
    const appRoute = /^\/app\/(?:[^/.]+\/)*[^/.]*$/.test(path);
    const parameterRoute = /^\/app\/(?:play|parent\/skills)\/[a-z0-9.-]+\/?$/.test(path);
    const appNavigation = navigation && !reserved && (appRoute || parameterRoute);
    const shell =
      path === '/app/' || appNavigation ? '/app/index.html' : path === '/hub/' ? '/hub/index.html' : null;
    if (!shell) return asset;
    url.pathname = shell;
    url.search = '';
    const response = await env.ASSETS.fetch(new Request(url, { method: request.method }));
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'no-cache');
    headers.set('Referrer-Policy', 'no-referrer');
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, { status: response.status, headers });
  },
};
