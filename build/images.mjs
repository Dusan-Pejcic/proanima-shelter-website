import { escapeHtml } from './template.mjs';

/**
 * CENTRAL IMAGE HELPER - the only place where image URLs, sizes and the logo URL are produced.
 *
 *   img(type, preset, seed, altKey, ...)  ->  <img> markup
 *   logo(placement)                        ->  <img> markup for the logo
 *
 * Replacing placeholders later:
 *   WordPress: swap the body of img() for wp_get_attachment_image( $id, 'pa-card', false, [...] )
 *              (presets -> add_image_size()), logo() -> get_custom_logo() / the_custom_logo().
 *   Contentful: swap for <img src="{asset.url}?w=480&h=360&fit=fill"> built from the asset's `fields.file`.
 */

const hashSeed = (seed) => {
  if (typeof seed === 'number') return Math.abs(Math.trunc(seed));
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
};

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(values[k]));

export function createImageHelper({ config, t, asset, placeholders }) {
  const { presets, providers, local, logo: logoConfig, fallbacks } = config;

  function registerPlaceholder(kind, ratio) {
    const key = `${kind}-${ratio}`;
    placeholders.set(`${t.lang}/${key}`, { lang: t.lang, kind, ratio });
    return asset(`assets/img/placeholders/${t.lang}/${key}.svg`);
  }

  function animalUrl(species, w, h, seed) {
    const provider = providers[species];
    if (species === 'cat') {
      const id = provider.ids[hashSeed(seed) % provider.ids.length];
      return fill(provider.urlTemplate, { id, w, h });
    }
    return fill(provider.urlTemplate, { w, h, seed });
  }

  const attrs = (map) =>
    Object.entries(map)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${k}="${escapeHtml(v)}"`)
      .join(' ');

  /**
   * @param {object} p
   * @param {string} p.type    'cat' | 'dog' | 'any' (alternates by seed) | key of config.local (team, map, partner, chart, illustration)
   * @param {string} [p.preset] key of config.presets (animal images)
   * @param {number|string} [p.seed] stable per-image seed
   * @param {string} p.altKey  translation key for the alt text; other params are passed to t() as variables
   * @param {boolean} [p.decorative] alt="" (purely decorative)
   * @param {'lazy'|'eager'} [p.loading]
   */
  function img(p) {
    const { type, preset, seed = 0, altKey, decorative, loading = 'lazy', fetchpriority, class: cls = '' } = p;
    const reserved = new Set(['type', 'preset', 'seed', 'altKey', 'decorative', 'loading', 'fetchpriority', 'class']);
    const vars = Object.fromEntries(Object.entries(p).filter(([k]) => !reserved.has(k)));
    const alt = decorative ? '' : t(altKey, vars);

    if (local[type]) {
      const spec = local[type];
      const ratio = spec.ratio.join('x');
      const src = registerPlaceholder(type, ratio);
      return `<img ${attrs({
        class: `img img--r${ratio} ${cls}`.trim(),
        src,
        width: spec.width,
        height: spec.height,
        alt,
        loading,
        decoding: 'async',
      })}>`;
    }

    const species = type === 'any' ? (hashSeed(seed) % 2 === 0 ? 'cat' : 'dog') : type;
    if (!providers[species]) throw new Error(`images: unknown type "${type}"`);
    const spec = presets[preset];
    if (!spec) throw new Error(`images: unknown preset "${preset}"`);
    const [rw, rh] = spec.ratio;
    const heightFor = (w) => Math.round((w * rh) / rw);
    const baseW = spec.widths[0];
    const provider = providers[species];

    const srcset = provider.exactSize
      ? spec.widths.map((w) => `${animalUrl(species, w, heightFor(w), seed)} ${w}w`).join(', ')
      : undefined;
    const src = animalUrl(species, provider.exactSize ? spec.widths[1] ?? baseW : baseW, heightFor(provider.exactSize ? spec.widths[1] ?? baseW : baseW), seed);
    const fallback = registerPlaceholder('animal', fallbacks[preset]);

    return `<img ${attrs({
      class: `img img--r${rw}x${rh} img--${preset} ${cls}`.trim(),
      src,
      srcset,
      sizes: srcset ? spec.sizes : undefined,
      width: baseW,
      height: heightFor(baseW),
      alt,
      loading,
      fetchpriority,
      decoding: 'async',
      'data-fallback': fallback,
    })}>`;
  }

  function logo({ placement = 'header' } = {}) {
    const spec = logoConfig.placements[placement];
    if (!spec) throw new Error(`images: unknown logo placement "${placement}"`);
    return `<img ${attrs({
      class: `site-logo__img site-logo__img--${placement}`,
      src: fill(logoConfig.urlTemplate, { size: spec.requestSize }),
      width: spec.width,
      height: spec.height,
      alt: t('logo.alt'),
      decoding: 'async',
      'data-fallback': asset(logoConfig.fallback),
    })}>`;
  }

  return { img, logo };
}

/** Writes the label SVG used for non-animal placeholders and as image-load fallback. */
export function placeholderSvg({ ratio, label }) {
  const [rw, rh] = ratio.split('x').map(Number);
  const width = 640;
  const height = Math.round((width * rh) / rw);
  const fontSize = Math.max(14, Math.round(Math.min(width, height) / 11));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeHtml(label)}">
  <rect width="${width}" height="${height}" fill="#ece2d3"/>
  <path d="M0 ${height} L${width} 0" stroke="#d9cbb5" stroke-width="2"/>
  <path d="M0 0 L${width} ${height}" stroke="#d9cbb5" stroke-width="2"/>
  <rect x="${width / 2 - label.length * fontSize * 0.34}" y="${height / 2 - fontSize}" width="${label.length * fontSize * 0.68}" height="${fontSize * 2}" rx="${fontSize / 2}" fill="#fbf7f0"/>
  <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${fontSize}" font-weight="600" fill="#5a504a">${escapeHtml(label)}</text>
</svg>
`;
}
