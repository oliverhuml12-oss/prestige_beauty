// Admin běží na vlastní subdoméně admin.<doména>, aby se na něj nikdo nedostal omylem přes /admin.
// - admin.<doména>/        → admin.html
// - <doména>/admin(.html)  → 404 (na hlavní doméně admin není)
// - *.workers.dev          → /admin.html funguje dál (náhled a testy, než bude subdoména nastavená)
// Ochranu dat dál drží přihlášení a pravidla v Supabase; subdoména jen schová adresu.
import { handleOrder, handleQr } from './order.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname;
    const isAdminHost = host.startsWith('admin.');
    const isPreview = host.endsWith('.workers.dev') || host === 'localhost' || host === '127.0.0.1';
    const adminPath = /^\/admin(\.html)?\/?$/.test(url.pathname);

    if (isAdminHost) {
      if (url.pathname === '/' || adminPath) {
        url.pathname = '/admin'; // statické soubory podávají admin.html pod adresou /admin
        const res = await env.ASSETS.fetch(new Request(url, request));
        const out = new Response(res.body, res);
        out.headers.set('X-Robots-Tag', 'noindex, nofollow');
        return out;
      }
      // Stránky webu na admin subdoméně nepatří: poslat na hlavní doménu. Soubory (css, js, písma) projdou.
      const last = url.pathname.split('/').pop();
      if (last.endsWith('.html') || !last.includes('.')) {
        return Response.redirect('https://' + host.slice('admin.'.length) + url.pathname, 301);
      }
      return env.ASSETS.fetch(request);
    }

    // Objednávka poukazu + e-mail s platebními údaji zákazníkovi.
    if (url.pathname === '/api/poukaz') return handleOrder(request, env);
    if (url.pathname === '/api/qr-platba.png') return handleQr(request, env);

    if (adminPath && !isPreview) {
      return new Response('Stránka nenalezena', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    const res = await env.ASSETS.fetch(request);
    if (!isPreview) return res;
    // Náhledová adresa (*.workers.dev) se nemá dostat do vyhledávačů vedle ostré domény.
    const out = new Response(res.body, res);
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return out;
  }
};
