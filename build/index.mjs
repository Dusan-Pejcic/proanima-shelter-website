#!/usr/bin/env node
/**
 * Static site build (dependency-free, prototype tool).
 *   node build/index.mjs            -> writes ./docs
 *   SITE_URL=https://example.org node build/index.mjs   (custom domain / different repo)
 *
 * Pipeline: config + i18n + content  ->  page definitions  ->  render src/templates/*.html with src/partials/*.html  ->  docs/
 */
import fs from 'node:fs';
import path from 'node:path';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, render, escapeHtml } from './template.mjs';
import { createTranslator } from './i18n.mjs';
import { createFormatter } from './format.mjs';
import { createRouter } from './routes.mjs';
import { createImageHelper, placeholderSvg } from './images.mjs';
import { paragraphs, sentences } from './lorem.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const p = (...parts) => path.join(ROOT, ...parts);
const readJson = (...parts) => JSON.parse(fs.readFileSync(p(...parts), 'utf8'));

/* ------------------------------------------------------------------ load */
const site = readJson('config', 'site.json');
const imageConfig = readJson('config', 'images.json');
const routes = readJson('config', 'routes.json');
const navConfig = readJson('config', 'navigation.json');
const { taxonomies } = readJson('config', 'taxonomies.json');
const { animals: animalData } = readJson('content', 'animals.json');
const { posts: postData } = readJson('content', 'news.json');
const { items: faqData } = readJson('content', 'faq.json');
const { members: teamData } = readJson('content', 'team.json');
const { documents: documentData } = readJson('content', 'documents.json');
const { _comment: _ignored, ...pageBlocks } = readJson('content', 'pages.json');

const siteUrl = (process.env.SITE_URL || site.siteUrl).replace(/\/+$/, '');
const basePath = new URL(siteUrl).pathname.replace(/\/+$/, '');
const outDir = p(process.env.OUT_DIR || site.outputDir);
const defaultLang = site.defaultLanguage;
const languages = site.languages;
const langByCode = Object.fromEntries(languages.map((l) => [l.code, l]));

const dictionaries = Object.fromEntries(languages.map((l) => [l.code, readJson('i18n', `${l.code}.json`)]));
const issues = [];
const errors = [];

// Every language must define the same keys (plural suffix variants aside) so nothing is silently missing.
{
  const base = new Set(Object.keys(dictionaries[defaultLang]).filter((k) => !k.startsWith('_')));
  for (const l of languages) {
    const keys = new Set(Object.keys(dictionaries[l.code]).filter((k) => !k.startsWith('_')));
    const baseOf = (k) => k.replace(/_(zero|one|two|few|many|other)$/, '');
    const baseKeys = new Set([...base].map(baseOf));
    const langKeys = new Set([...keys].map(baseOf));
    for (const k of baseKeys) if (!langKeys.has(k)) errors.push(`[i18n] ${l.code}.json is missing "${k}"`);
    for (const k of langKeys) if (!baseKeys.has(k)) errors.push(`[i18n] ${l.code}.json has extra key "${k}"`);
  }
}

const { routePath } = createRouter({ routes, languages, defaultLang });
const localized = (value, lang) => {
  if (value === null || typeof value !== 'object') return value;
  return value[lang] ?? value[langByCode[lang]?.fallback] ?? value[defaultLang];
};

/* ------------------------------------------------- per-language context */
const langContexts = {};
for (const conf of languages) {
  const t = createTranslator({
    lang: conf.code,
    dictionaries,
    defaultLang,
    fallbackLang: conf.fallback,
    locale: conf.locale,
    issues,
  });
  const fmt = createFormatter({ locale: conf.locale, currency: site.currency }, t);
  langContexts[conf.code] = { conf, t, fmt };
}

function animalView(raw, lc) {
  const { t, fmt, conf } = lc;
  return {
    id: raw.id,
    ref: raw.ref,
    slug: localized(raw.slug, conf.code),
    name: localized(raw.name, conf.code),
    species: raw.species,
    speciesLabel: t(`taxonomy.species.${raw.species}`),
    speciesLower: t(`taxonomy.species.${raw.species}`).toLocaleLowerCase(conf.locale),
    sex: raw.sex,
    sexLabel: t(`taxonomy.sex.${raw.sex}`),
    age: raw.ageGroup,
    ageLabel: t(`taxonomy.age.${raw.ageGroup}`),
    size: raw.size,
    sizeLabel: t(`taxonomy.size.${raw.size}`),
    ageText: fmt.age(raw.ageMonths),
    status: raw.adoptionStatus,
    statusLabel: t(`status.${raw.adoptionStatus}`),
    isAvailable: raw.adoptionStatus === 'available',
    temperament: raw.temperament.map((k) => ({ key: k, label: t(`temperament.${k}`) })),
    health: raw.health.map((k) => ({ key: k, label: t(`health.${k}`) })),
    imageSeed: raw.imageSeed,
    galleryItems: [0, 1, 2].map((i) => ({ seed: raw.imageSeed + i, number: i + 1, first: i === 0 })),
    featured: raw.featured,
    arrival: fmt.date(raw.arrivalDate),
    arrivalIso: raw.arrivalDate,
    tagline: sentences(1, raw.id),
    raw,
  };
}

function postView(raw, lc) {
  const { t, fmt, conf } = lc;
  return {
    id: raw.id,
    slug: localized(raw.slug, conf.code),
    title: localized(raw.title, conf.code),
    author: localized(raw.author, conf.code),
    category: raw.category,
    categoryLabel: t(`news.category.${raw.category}`),
    date: fmt.date(raw.date),
    dateIso: raw.date,
    imageSpecies: raw.imageSpecies,
    imageSeed: raw.imageSeed,
    excerpt: sentences(2, raw.id * 2),
    raw,
  };
}

for (const lc of Object.values(langContexts)) {
  lc.animals = animalData.map((a) => animalView(a, lc));
  lc.posts = [...postData].sort((a, b) => b.date.localeCompare(a.date)).map((a) => postView(a, lc));
  lc.taxonomies = taxonomies.map((tax) => ({
    id: tax.id,
    label: lc.t(`taxonomy.${tax.id}.label`),
    terms: tax.terms.map((term) => ({ value: term, label: lc.t(`taxonomy.${tax.id}.${term}`) })),
  }));
}

/* ------------------------------------------------------- page definitions */
const staticPage = (route, template, crumbKey) => ({
  route,
  template,
  crumbKey,
  meta: ({ t }) => ({ title: t(`meta.${route}.title`), description: t(`meta.${route}.description`) }),
});

const pageDefs = [
  {
    route: 'front-page',
    template: 'front-page',
    meta: ({ t }) => ({ title: t('meta.front-page.title'), description: t('meta.front-page.description') }),
  },
  staticPage('animals', 'archive-animal', 'nav.animals'),
  staticPage('adopt', 'page-how-to-adopt', 'nav.how_to_adopt'),
  staticPage('donate', 'page-donate', 'nav.donate'),
  staticPage('volunteer', 'page-volunteer', 'nav.volunteer'),
  staticPage('about', 'page-about', 'nav.about'),
  staticPage('contact', 'page-contact', 'nav.contact'),
  { route: '404', template: '404', noindex: true, meta: ({ t }) => ({ title: t('meta.404.title'), description: t('meta.404.description') }) },
];

for (const raw of animalData) {
  pageDefs.push({
    route: 'animal',
    template: 'single-animal',
    entity: raw,
    ogType: 'article',
    meta: (lc) => {
      const v = animalView(raw, lc);
      return {
        title: lc.t('meta.animal.title', { name: v.name, species: v.speciesLabel }),
        description: lc.t('meta.animal.description', { name: v.name, species: v.speciesLabel.toLowerCase() }),
      };
    },
  });
}
for (const raw of postData) {
  pageDefs.push({
    route: 'post',
    template: 'single-post',
    entity: raw,
    ogType: 'article',
    meta: (lc) => ({ title: localized(raw.title, lc.conf.code), description: lc.t('meta.post.description') }),
  });
}
const newsPageCount = Math.max(1, Math.ceil(postData.length / site.newsPerPage));
for (let n = 1; n <= newsPageCount; n++) {
  pageDefs.push({
    route: 'news',
    template: 'home',
    pageNum: n,
    pageCount: newsPageCount,
    crumbKey: 'nav.news',
    meta: ({ t }) => ({
      title: n > 1 ? `${t('meta.news.title')} – ${t('pagination.page_n', { n })}` : t('meta.news.title'),
      description: t('meta.news.description'),
    }),
  });
}

const pathFor = (def, lang) =>
  routePath(def.route, lang, def.entity ? { slug: localized(def.entity.slug, lang) } : { page: def.pageNum });

/* --------------------------------------------------------------- templates */
const templateCache = new Map();
function loadTemplate(kind, name) {
  const key = `${kind}/${name}`;
  if (!templateCache.has(key)) {
    const file = p('src', kind, `${name}.html`);
    if (!fs.existsSync(file)) throw new Error(`Missing ${kind} file: ${path.relative(ROOT, file)}`);
    templateCache.set(key, parse(fs.readFileSync(file, 'utf8'), `src/${kind}/${name}.html`));
  }
  return templateCache.get(key);
}

/* ------------------------------------------------------------ url helpers */
function makeHref({ fromDir, absolute }) {
  return (target) => {
    const [, pathPart, suffix] = /^([^?#]*)(.*)$/.exec(target);
    if (absolute) return `${basePath}/${pathPart}${suffix}`;
    const isDir = pathPart === '' || pathPart.endsWith('/');
    let rel = posix.relative(fromDir || '.', pathPart.replace(/\/$/, '') || '.');
    if (rel === '') rel = '.';
    return rel + (isDir ? '/' : '') + suffix;
  };
}

/* ------------------------------------------------------------------ render */
const written = [];
const placeholders = new Map();
const sitemapEntries = [];

function writeOut(relPath, contents) {
  const file = path.join(outDir, relPath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
  written.push(relPath);
}

const tidy = (html) => html.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');

function renderPage({ lang, def, outPath, absolute = false, rootIndex = false }) {
  const lc = langContexts[lang];
  const { t, fmt, conf } = lc;
  const fromDir = posix.dirname(outPath) === '.' ? '' : posix.dirname(outPath);
  const href = makeHref({ fromDir, absolute });
  const asset = (a) => href(a);
  const imageHelper = createImageHelper({ config: imageConfig, t, asset, placeholders });

  const canonicalPath = rootIndex ? '' : outPath.replace(/index\.html$/, '');
  const meta = def.meta ? def.meta(lc) : {};

  /* -- alternates (hreflang + language switcher) -- */
  const alternates = rootIndex
    ? []
    : languages.map((l) => {
        const target = pathFor(def, l.code);
        return {
          code: l.code,
          hreflang: l.hreflang,
          htmlLang: l.htmlLang,
          label: l.label,
          shortLabel: l.shortLabel,
          current: l.code === lang,
          href: href(target),
          url: `${siteUrl}/${target}`,
        };
      });

  /* -- navigation -- */
  const navItem = (item) => {
    const target = routePath(item.route, lang) + (item.hash ? `#${item.hash}` : '');
    return {
      label: t(item.labelKey),
      href: href(target),
      current: (item.match || []).includes(def.route),
      exact: item.route === def.route && !def.entity && !(def.pageNum > 1),
    };
  };
  const nav = {
    primary: navConfig.primary.map(navItem),
    cta: navItem(navConfig.cta),
    footerExplore: navConfig.footerExplore.map(navItem),
    footerHelp: navConfig.footerHelp.map(navItem),
  };

  /* -- breadcrumb -- */
  const crumb = (route, labelKey, label) => ({ label: label ?? t(labelKey), href: route ? href(routePath(route, lang)) : null });
  let breadcrumb = [];
  if (def.route !== 'front-page' && !rootIndex) {
    const home = crumb('front-page', 'breadcrumb.home');
    if (def.route === 'animal') {
      breadcrumb = [home, crumb('animals', 'nav.animals'), crumb(null, null, localized(def.entity.name, lang))];
    } else if (def.route === 'post') {
      breadcrumb = [home, crumb('news', 'nav.news'), crumb(null, null, localized(def.entity.title, lang))];
    } else if (def.route === '404') {
      breadcrumb = [home, crumb(null, 'meta.404.crumb')];
    } else if (def.route === 'news' && def.pageNum > 1) {
      breadcrumb = [home, crumb('news', 'nav.news'), crumb(null, null, t('pagination.page_n', { n: def.pageNum }))];
    } else {
      breadcrumb = [home, crumb(null, def.crumbKey)];
    }
  }

  /* -- pagination (news) -- */
  let pagination = null;
  if (def.route === 'news' && def.pageCount > 1) {
    const pageHref = (n) => href(routePath('news', lang, { page: n }));
    pagination = {
      current: def.pageNum,
      total: def.pageCount,
      prev: def.pageNum > 1 ? pageHref(def.pageNum - 1) : null,
      next: def.pageNum < def.pageCount ? pageHref(def.pageNum + 1) : null,
      pages: Array.from({ length: def.pageCount }, (_, i) => ({ n: i + 1, href: pageHref(i + 1), current: i + 1 === def.pageNum })),
    };
  }

  /* -- helpers available inside templates -- */
  const helpers = {
    t: ([key], hash) => t(key, hash),
    pluralAttrs: ([key, prefix], hash) =>
      Object.entries(t.forms(key))
        .map(([cat, text]) => ` ${prefix}-${cat}="${escapeHtml(text)}"`)
        .join(''),
    url: ([route], hash) =>
      href(routePath(route, lang, { slug: hash.slug, page: hash.page }) + (hash.hash ? `#${hash.hash}` : '')),
    asset: ([a]) => asset(a),
    img: (_, hash) => imageHelper.img(hash),
    logo: (_, hash) => imageHelper.logo(hash),
    date: ([value, style]) => fmt.date(value, style),
    number: ([value]) => fmt.number(value),
    currency: ([value]) => fmt.currency(value),
    lorem: ([count = 1], hash) => paragraphs(count, hash.offset ?? 0, hash.sentences ?? 3),
    loremText: ([count = 1], hash) => sentences(count, hash.offset ?? 0),
    eq: ([a, b]) => a === b,
    ne: ([a, b]) => a !== b,
    gt: ([a, b]) => a > b,
    or: (args) => args.find(Boolean) ?? false,
    not: ([a]) => !a,
  };

  /* -- content views -- */
  const animalsView = lc.animals;
  const hours = site.organization.hours.map((row) => ({
    days:
      row.days.length > 1
        ? `${t(`day.${row.days[0]}`)} – ${t(`day.${row.days.at(-1)}`)}`
        : t(`day.${row.days[0]}`),
    time: row.time === 'closed' ? t('hours.closed') : row.time,
  }));

  const entityView = {};
  if (def.route === 'animal') {
    const animal = animalsView.find((a) => a.id === def.entity.id);
    entityView.animal = animal;
    entityView.related = animalsView.filter((a) => a.species === animal.species && a.id !== animal.id).slice(0, 3);
  }
  if (def.route === 'post') {
    const post = lc.posts.find((a) => a.id === def.entity.id);
    entityView.post = post;
    entityView.morePosts = lc.posts.filter((a) => a.id !== post.id).slice(0, 3);
  }
  if (def.route === 'news') {
    entityView.pagePosts = lc.posts.slice((def.pageNum - 1) * site.newsPerPage, def.pageNum * site.newsPerPage);
  }

  const ogImage = `${siteUrl}/assets/img/og-default.png`;
  const title = meta.title ? t('meta.title_pattern', { title: meta.title, site: site.organization.name }) : site.organization.name;

  const scope = {
    lang,
    htmlLang: conf.htmlLang,
    site: { name: site.organization.name, currency: site.currency, showPrototypeNotice: site.showPrototypeNotice },
    org: site.organization,
    hours,
    exampleAmounts: site.exampleDonationAmounts.map((value) => ({ value, text: fmt.currency(value) })),
    year: new Date().getFullYear(),
    nav,
    languages: alternates,
    defaultLang,
    page: {
      route: def.route,
      title,
      heading: meta.title,
      description: meta.description || '',
      canonical: rootIndex ? `${siteUrl}/` : `${siteUrl}/${canonicalPath}`,
      alternates,
      xDefault: alternates.find((a) => a.code === defaultLang)?.url,
      ogImage,
      ogType: def.ogType || 'website',
      ogLocale: conf.ogLocale,
      ogLocaleAlternates: languages.filter((l) => l.code !== lang).map((l) => l.ogLocale),
      noindex: Boolean(def.noindex),
      bodyClass: `page-${def.route}`,
      breadcrumb,
      pagination,
    },
    animals: animalsView,
    featuredAnimals: animalsView.filter((a) => a.featured),
    taxonomies: lc.taxonomies,
    latestPosts: lc.posts.slice(0, 3),
    faq: faqData,
    team: teamData.map((m) => ({ id: m.id, name: localized(m.name, lang), roleKey: m.roleKey })),
    documents: documentData,
    ...pageBlocks,
    ...entityView,
  };

  const env = { helpers, getPartial: (name) => loadTemplate('partials', name) };
  const html = tidy(render(loadTemplate('templates', def.template), scope, env));
  writeOut(outPath, html);
  return { alternates, canonicalPath };
}

/* -------------------------------------------------------------- generate */
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const def of pageDefs) {
  for (const lang of languages.map((l) => l.code)) {
    const target = pathFor(def, lang);
    const outPath = target.endsWith('/') ? `${target}index.html` : target;
    const { alternates } = renderPage({ lang, def, outPath });
    if (!def.noindex) sitemapEntries.push({ loc: `${siteUrl}/${target}`, alternates });
  }
}

// Root 404.html (GitHub Pages serves it for every unknown URL): default language, absolute paths from the base path.
renderPage({ lang: defaultLang, def: pageDefs.find((d) => d.route === '404'), outPath: '404.html', absolute: true });

// Root index.html: language chooser + redirect (no-JS: <noscript> meta refresh; JS: browser language/stored choice).
{
  const lc = langContexts[defaultLang];
  const def = { route: 'root', template: 'root', meta: ({ t }) => ({ title: t('meta.front-page.title'), description: t('meta.front-page.description') }) };
  const outPath = 'index.html';
  const rootHref = makeHref({ fromDir: '', absolute: false });
  const rootLanguages = languages.map((l) => ({
    code: l.code,
    htmlLang: l.htmlLang,
    hreflang: l.hreflang,
    label: l.label,
    href: rootHref(routePath('front-page', l.code)),
    url: `${siteUrl}/${routePath('front-page', l.code)}`,
    chooseText: langContexts[l.code].t('root.continue'),
  }));
  const helpers = {
    t: ([key], hash) => lc.t(key, hash),
    asset: ([a]) => rootHref(a),
  };
  const html = tidy(
    render(
      loadTemplate('templates', 'root'),
      {
        lang: defaultLang,
        htmlLang: lc.conf.htmlLang,
        defaultLang,
        site: { name: site.organization.name },
        languages: rootLanguages,
        defaultHref: rootLanguages.find((l) => l.code === defaultLang).href,
        defaultUrl: rootLanguages.find((l) => l.code === defaultLang).url,
        page: { title: site.organization.name, ogImage: `${siteUrl}/assets/img/og-default.png`, canonical: `${siteUrl}/`, description: lc.t('meta.front-page.description') },
      },
      { helpers, getPartial: (name) => loadTemplate('partials', name) },
    ),
  );
  writeOut(outPath, html);
}

/* ---------------------------------------------------------- static files */
const copy = (from, to) => {
  fs.cpSync(p(from), path.join(outDir, to), {
    recursive: true,
    filter: (src) => !path.basename(src).startsWith('.DS_Store'),
  });
};
copy('css', 'css');
copy('js', 'js');
copy('assets', 'assets');

for (const [key, { lang, kind, ratio }] of placeholders) {
  const label = `${langContexts[lang].t(`placeholder.${kind}`)} ${ratio.replace('x', ':')}`;
  writeOut(`assets/img/placeholders/${lang}/${kind}-${ratio}.svg`, placeholderSvg({ ratio, label }));
}

const xmlEscape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
writeOut(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    sitemapEntries
      .map(
        (e) =>
          `  <url>\n    <loc>${xmlEscape(e.loc)}</loc>\n` +
          e.alternates.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${xmlEscape(a.url)}"/>\n`).join('') +
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(e.alternates.find((a) => a.code === defaultLang).url)}"/>\n  </url>\n`,
      )
      .join('') +
    `</urlset>\n`,
);
writeOut('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
writeOut('.nojekyll', '');

/* ----------------------------------------------------------------- report */
const unique = [...new Set(issues)];
if (unique.length) console.warn(unique.join('\n'));
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
if (unique.some((m) => m.includes('missing key'))) process.exitCode = 1;
console.log(`Built ${written.length} files into ${path.relative(ROOT, outDir)}/ (siteUrl ${siteUrl}, basePath "${basePath}")`);
