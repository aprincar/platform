// Native assets, no remote origin or child-data collection.
const restrictions =
  "default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; script-src-attr 'none'";
const localSources =
  "connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; manifest-src 'self'; style-src 'self' 'unsafe-inline'";

function policy(path) {
  // Games are downloaded as bytes and execute only in the host's opaque
  // sandbox. Direct navigation must never run them on the App's origin.
  if (path.startsWith('/extensions/')) return restrictions + '; sandbox';
  if (path === '/app/index.html') {
    // srcdoc inherits this policy. Games, including previously cached versions,
    // and the host SDK bridge contain inline scripts. The sandbox adds a second
    // CSP denying network access and external code; no event attributes or eval.
    return (
      restrictions +
      '; ' +
      localSources +
      "; frame-src 'none'; script-src 'self' 'unsafe-inline'; worker-src 'self' blob:"
    );
  }
  return restrictions + '; ' + localSources + "; frame-src 'self'; script-src 'self'; worker-src 'self'";
}

function protect(response, path) {
  // Asset and redirect responses can have immutable headers. Preserve the
  // stream, status, MIME type, range and validator metadata.
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', policy(path));
  headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), display-capture=(), payment=(), usb=()',
  );
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (
    path.startsWith('/extensions/') ||
    path.endsWith('/registry.json') ||
    [
      '/production-sha.txt',
      '/app/index.html',
      '/hub/index.html',
      '/app/sw.js',
      '/app/manifest.webmanifest',
    ].includes(path)
  )
    headers.set('Cache-Control', 'no-cache');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return protect(
        new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } }),
        url.pathname,
      );
    }
    if (url.pathname === '/' || url.pathname === '/app' || url.pathname === '/hub') {
      url.pathname = url.pathname === '/hub' ? '/hub/' : '/app/';
      return protect(Response.redirect(url, 302), url.pathname);
    }
    const asset = await env.ASSETS.fetch(request);
    if (asset.status !== 404) return protect(asset, url.pathname);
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
    if (!shell) return protect(asset, path);
    url.pathname = shell;
    url.search = '';
    const response = await env.ASSETS.fetch(new Request(url, { method: request.method }));
    return protect(response, shell);
  },
};
