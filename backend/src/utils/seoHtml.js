const fs = require('fs');
const path = require('path');

// Pone en el index.html el título, la descripción, los datos para compartir (og/twitter) y la URL canónica
// de cada página, para que Google y las vistas previas de WhatsApp o Instagram vean los de esa página y no
// los de la portada. Los textos salen de seo-pages.json, que el build del frontend copia junto al index.html
// (es el mismo frontend/src/seoPages.json que usa SeoManager al navegar dentro de la web).
// Si falta el archivo o algo falla, se entrega el index.html tal cual.

const INDEXABLE = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

const escapeHtml = value => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// Misma regla que frontend/src/components/SeoManager.jsx.
const seoForPath = (pathname, data) => {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const canonicalPath = data.aliases?.[clean] || clean;
  const seo = data.pages?.[canonicalPath];
  const isAdmin = clean.startsWith('/admin');
  return {
    title: isAdmin ? data.adminTitle : seo?.title || data.defaultTitle,
    description: seo?.description || data.defaultDescription,
    keywords: seo?.keywords || data.defaultKeywords,
    robots: seo && !isAdmin ? INDEXABLE : 'noindex, nofollow',
    url: `${data.siteUrl}${canonicalPath === '/' ? '/' : canonicalPath}`,
  };
};

const setMeta = (html, attribute, key, value) => html.replace(
  new RegExp(`(<meta\\s+${attribute}="${key}"\\s+content=")[^"]*(")`, 'i'),
  (match, start, end) => `${start}${escapeHtml(value)}${end}`,
);

const applySeo = (html, pathname, data) => {
  const seo = seoForPath(pathname, data);
  let result = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);
  result = setMeta(result, 'name', 'description', seo.description);
  result = setMeta(result, 'name', 'keywords', seo.keywords);
  result = setMeta(result, 'name', 'robots', seo.robots);
  result = setMeta(result, 'property', 'og:title', seo.title);
  result = setMeta(result, 'property', 'og:description', seo.description);
  result = setMeta(result, 'property', 'og:url', seo.url);
  result = setMeta(result, 'name', 'twitter:title', seo.title);
  result = setMeta(result, 'name', 'twitter:description', seo.description);
  const canonical = `<link rel="canonical" href="${escapeHtml(seo.url)}" />`;
  return /<link\s+rel="canonical"[^>]*>/i.test(result)
    ? result.replace(/<link\s+rel="canonical"[^>]*>/i, canonical)
    : result.replace(/<\/head>/i, `  ${canonical}\n</head>`);
};

// Lee el index.html y los textos una sola vez, y de nuevo solo cuando se sube un frontend nuevo.
const createSeoRenderer = indexPath => {
  const seoPath = path.join(path.dirname(indexPath), 'seo-pages.json');
  let cache = { key: '', html: '', data: null };
  const load = () => {
    const key = [indexPath, seoPath]
      .map(file => (fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0))
      .join(':');
    if (cache.key !== key) {
      let data = null;
      try {
        data = fs.existsSync(seoPath) ? JSON.parse(fs.readFileSync(seoPath, 'utf8')) : null;
      } catch (error) {
        console.error('No se pudo leer seo-pages.json:', error.message);
      }
      cache = { key, html: fs.readFileSync(indexPath, 'utf8'), data };
    }
    return cache;
  };
  return pathname => {
    const { html, data } = load();
    return data ? applySeo(html, pathname, data) : html;
  };
};

module.exports = { applySeo, seoForPath, createSeoRenderer };
