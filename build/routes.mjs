/**
 * Route id + language -> output path (relative to the site root, no leading slash).
 * WordPress equivalent: register_post_type( 'animal', [ 'rewrite' => [ 'slug' => ... ] ] ) + Polylang translated slugs.
 */
export function createRouter({ routes, languages, defaultLang }) {
  const langConf = Object.fromEntries(languages.map((l) => [l.code, l]));

  function slugFor(routeId, lang) {
    const route = routes[routeId];
    if (!route) throw new Error(`Unknown route "${routeId}"`);
    const candidates = [lang, langConf[lang]?.fallback, defaultLang];
    for (const l of candidates) {
      if (l && route.slug && route.slug[l] !== undefined) return route.slug[l];
    }
    throw new Error(`Route "${routeId}" has no slug for "${lang}"`);
  }

  /**
   * @param {string} id route id
   * @param {string} lang language code
   * @param {{slug?: string, page?: number}} params entity slug for entity routes, page number for paged routes
   */
  function routePath(id, lang, params = {}) {
    const route = routes[id];
    if (!route) throw new Error(`Unknown route "${id}"`);
    const parts = [lang];
    if (route.entity) {
      if (!params.slug) throw new Error(`Route "${id}" needs a slug`);
      parts.push(slugFor(route.parent, lang), params.slug);
      return parts.join('/') + '/';
    }
    const slug = slugFor(id, lang);
    if (route.file) return `${lang}/${slug}`;
    if (slug) parts.push(slug);
    if (params.page && params.page > 1) {
      if (!route.paged) throw new Error(`Route "${id}" is not paged`);
      parts.push(route.paged[lang] ?? route.paged[defaultLang], String(params.page));
    }
    return parts.join('/') + '/';
  }

  return { routePath, slugFor };
}
