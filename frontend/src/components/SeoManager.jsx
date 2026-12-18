import { useEffect } from 'react';
import seoPages from '../seoPages.json';

// Los textos de cada página están en seoPages.json. El backend usa el mismo archivo para mandar el título,
// la descripción y la URL canónica de cada página ya en el HTML inicial (Google y las vistas previas de WhatsApp).
const { siteUrl, defaultTitle, defaultDescription, defaultKeywords, adminTitle, pages: pageSeo, aliases: canonicalAliases } = seoPages;

const setMetaContent = (selector, content) => {
  const element = document.head.querySelector(selector);
  if (element) element.setAttribute('content', content);
};

export default function SeoManager({ pathname }) {
  useEffect(() => {
    const canonicalPath = canonicalAliases[pathname] || pathname;
    const seo = pageSeo[canonicalPath];
    const isAdmin = pathname.startsWith('/admin');
    const indexable = Boolean(seo) && !isAdmin;
    const title = isAdmin ? adminTitle : seo?.title || defaultTitle;
    const description = seo?.description || defaultDescription;
    const canonicalUrl = `${siteUrl}${canonicalPath === '/' ? '/' : canonicalPath}`;

    document.documentElement.lang = 'es-AR';
    document.title = title;
    setMetaContent('meta[name="description"]', description);
    setMetaContent('meta[name="keywords"]', seo?.keywords || defaultKeywords);
    setMetaContent('meta[name="robots"]', indexable ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1' : 'noindex, nofollow');
    setMetaContent('meta[property="og:title"]', title);
    setMetaContent('meta[property="og:description"]', description);
    setMetaContent('meta[property="og:url"]', canonicalUrl);
    setMetaContent('meta[name="twitter:title"]', title);
    setMetaContent('meta[name="twitter:description"]', description);

    const canonical = document.head.querySelector('link[rel="canonical"]');
    canonical?.setAttribute('href', canonicalUrl);
  }, [pathname]);

  return null;
}
