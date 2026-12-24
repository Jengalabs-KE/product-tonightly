import type { APIRoute } from 'astro';

const PATHS = ['/', '/venues/', '/organisers/', '/takedown/', '/privacy/', '/privacy/app/', '/terms/', '/community-rules/', '/takedown-policy/', '/support/', '/delete-account/', '/child-safety/'];

export const GET: APIRoute = ({ site }) => {
  const urls = PATHS.map((p) => `  <url><loc>${new URL(p, site)}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
