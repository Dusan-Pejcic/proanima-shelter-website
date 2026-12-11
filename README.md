# Proanima Beograd – shelter website prototype

A static, multilingual-ready **frontend prototype** for an animal shelter in Belgrade, Serbia.

> **Everything here is placeholder data.** Names, texts, statistics, bank details, phone numbers, e-mail addresses and
> animals are invented. Animal photos come from public placeholder services (cats: cataas.com, dogs: place-puppy.com)
> and the logo is a temporary placeholder. The contact form does not send anything. Do not use as-is in production.

**Live preview:** https://dusan-pejcic.github.io/proanima-shelter-website/

Structure and UX patterns were inspired by [Woodgreen](https://woodgreen.org.uk) and
[Tierschutz Berlin](https://tierschutz-berlin.de/); the visual identity, copy and code are original.

## Contents

- [What is included](#what-is-included)
- [Quick start](#quick-start)
- [Project structure](#project-structure)
- [How the build works](#how-the-build-works)
- [Languages](#languages)
- [Images and the logo](#images-and-the-logo)
- [Deploying to GitHub Pages](#deploying-to-github-pages)
- [Replacing placeholders](#replacing-placeholders)
- [WordPress migration notes](#wordpress-migration-notes)
- [Contentful migration notes](#contentful-migration-notes)
- [Accessibility, SEO and performance notes](#accessibility-seo-and-performance-notes)
- [Known limitations](#known-limitations)

## What is included

Pages, in **Serbian (Latin script)** and **English**, 26 per language (54 HTML files in total with the root redirect and 404):

| Page | Serbian slug | English slug |
| --- | --- | --- |
| Home | `/sr/` | `/en/` |
| Animals for adoption (12 animals, client-side filters) | `/sr/zivotinje/` | `/en/animals/` |
| Animal detail (12 pages: dogs and cats) | `/sr/zivotinje/<slug>/` | `/en/animals/<slug>/` |
| How to adopt | `/sr/kako-udomiti/` | `/en/how-to-adopt/` |
| Donate / support | `/sr/podrzite-nas/` | `/en/donate/` |
| Volunteer | `/sr/volontiranje/` | `/en/volunteer/` |
| About us | `/sr/o-nama/` | `/en/about/` |
| News / stories (4 posts, paginated) | `/sr/vesti/` | `/en/news/` |
| Contact (non-functional demo form) | `/sr/kontakt/` | `/en/contact/` |
| 404 | `/404.html` | `/404.html` |

The root `index.html` redirects to the visitor's language (remembered choice, then browser language, then Serbian),
with a `<noscript>` fallback link.

## Quick start

Requires Node.js 20 or newer. There are **no dependencies**, so there is no `npm install`.

```bash
npm run build     # generate the site into /docs
npm run check     # validate the generated HTML (links, hreflang, images, headings, ...)
npm test          # build + check
npm run serve     # preview on http://localhost:8080
node build/serve.mjs --base /proanima-shelter-website   # preview under a sub-path, like GitHub Pages
```

Set `SITE_URL` to build for a different address (it also decides the base path):

```bash
SITE_URL=https://example.org npm run build
SITE_URL=https://user.github.io/some-repo npm run build
```

## Project structure

```
config/        site.json, routes.json, navigation.json, taxonomies.json, images.json
content/       animals.json, news.json, faq.json, team.json, documents.json, pages.json
i18n/          sr.json, en.json     (flat key -> string files)
src/partials/  header, footer, navigation, language-switcher, hero, animal-card, news-card,
               stat-block, cta-banner, faq-accordion, pagination, breadcrumb, ...
src/templates/ front-page, archive-animal, single-animal, home, single-post,
               page-*.html, 404, root
css/main.css   one BEM stylesheet with design tokens (CSS custom properties)
js/            small progressive-enhancement scripts, no libraries
assets/        local fonts, SVG icon sprite, favicons, placeholder images
build/         the build script, template engine, i18n, routing, image helper, checker, dev server
tools/         make-icons.mjs (generates PNG favicons and the Open Graph image without dependencies)
docs/          BUILD OUTPUT, committed because GitHub Pages serves it
```

Do not edit `docs/` by hand; run `npm run build` instead.

## How the build works

`build/index.mjs` loads config, content and translations, renders every template for every language and writes the
result to `docs/`. The tiny template engine in `build/template.mjs` supports `{{var}}` (escaped), `{{{raw}}}`,
`{{#if}}`/`{{else}}`, `{{#each}}` (with `loop.index`, `loop.first`, `loop.last`), partials `{{> name key=value}}` and
helpers such as `{{t "key"}}`. Its syntax is deliberately close to what you would write in Twig/Mustache, so the
templates are easy to port.

Links between pages are **relative** (or built from a configurable base path), so the site works at a domain root and
in a sub-directory such as `https://user.github.io/repo/`.

JavaScript is optional. Without it the site is fully readable and navigable; with it you get the mobile menu, the
animal filter, image fallbacks and language memory.

## Languages

Languages are defined in `config/site.json` (`languages`), translations live in `i18n/<code>.json` and URL slugs in
`config/routes.json`. Content translations (animal names, news titles, ...) sit next to the content in `content/*.json`.

**Adding a language (for example Serbian Cyrillic):**

1. Add an entry to `languages` in `config/site.json`, for example:
   `{ "code": "sr-cyrl", "htmlLang": "sr-Cyrl", "hreflang": "sr-Cyrl", "locale": "sr-Cyrl-RS", "ogLocale": "sr_RS", "label": "Српски", "shortLabel": "СР" }`
2. Copy `i18n/sr.json` to `i18n/sr-cyrl.json` and transliterate the values (keys stay the same).
3. Add the language code to the `slug` objects in `config/routes.json` (missing entries fall back to the default language).
4. Add the language to the translated fields in `content/*.json` (`name`, `slug`, `title`, ...).
5. Run `npm test`. The language switcher, `hreflang` alternates, sitemap and root redirect pick the new language up
   automatically. The fonts already include the Cyrillic subset. The checker verifies that every page has an
   equivalent in every language and that `hreflang` links are symmetric.

Switching language always lands on the equivalent page (same animal, same post, same pagination page) and keeps
filter query strings where possible.

## Images and the logo

All image URLs are produced by **one** helper, `build/images.mjs`, configured in `config/images.json`.

- **Logo:** the dummylogo.com URL is defined in exactly one place (`config/images.json`). It has explicit width and
  height and falls back to the local `assets/img/logo-placeholder.svg` if it fails to load.
- **Cats:** `https://cataas.com/cat/{id}?width={w}&height={h}`, with a pool of curated, stable image ids so that
  each animal always shows the same cat.
- **Dogs:** `https://place-puppy.com/puppy/y:{h}/x:{w}`. This service ignores seeds and returns a random dog per
  request, so dog photos change on every page load (a limitation of the placeholder provider, not a bug).
- **Presets:** `card` (4:3), `hero` (16:9), `banner` (16:9), `gallery` (4:3), `thumb` (1:1).
- **Everything that is not an animal** uses a locally generated, labelled SVG placeholder.
- Every `<img>` has explicit `width`/`height`, `alt`, lazy loading (except above the fold) and a `data-fallback`
  attribute. `js/image-fallback.js` swaps in a local SVG if a remote image fails.

To use real photos later, change the provider block in `config/images.json` (or replace the helper's output with
`<img src="…">` from your media library). Nothing else in the templates needs to change.

## Deploying to GitHub Pages

1. Set `siteUrl` in `config/site.json` (or use `SITE_URL`) and run `npm run build`.
2. Commit, including `docs/`, and push to `main`.
3. In the repository: **Settings -> Pages -> Build and deployment -> Deploy from a branch -> `main` / `/docs`**.
4. The site appears at `https://<user>.github.io/<repo>/` after a minute or so.

`docs/404.html` is used by GitHub Pages for unknown URLs, and it works under a sub-path.

## Replacing placeholders

| What | Where |
| --- | --- |
| Organisation name, address, phone, e-mail, bank details, opening hours | `config/site.json` -> `organization` |
| Animals | `content/animals.json` (and `imageSeed` -> real photos) |
| News and stories | `content/news.json` plus the texts in `i18n/*.json` |
| Statistics, fund usage, adoption steps, volunteer roles | `content/pages.json` and `i18n/*.json` |
| Team and transparency documents | `content/team.json`, `content/documents.json` |
| UI texts | `i18n/sr.json`, `i18n/en.json` |
| Colours, fonts, spacing | design tokens at the top of `css/main.css` |
| Logo | `config/images.json` -> `logo` |
| Prototype banner | `showPrototypeNotice` in `config/site.json` |
| Favicons and share image | `assets/img/favicon.svg`, then `npm run icons` |

Search for the word "placeholder" or `example.org` to find the remaining demo values.

## WordPress migration notes

The markup, class names and file names were chosen so the prototype can become a classic or block-hybrid theme with
little rework.

**Template hierarchy mapping**

| Prototype template | WordPress template |
| --- | --- |
| `front-page.html` | `front-page.php` |
| `archive-animal.html` | `archive-animal.php` (custom post type `animal`) |
| `single-animal.html` | `single-animal.php` |
| `home.html` (news listing) | `home.php` (posts page) |
| `single-post.html` | `single.php` |
| `page-how-to-adopt.html` etc. | `page-how-to-adopt.php`, or page templates with a "Template Name" header |
| `404.html` | `404.php` |

**Template parts:** every file in `src/partials/` maps to `get_template_part( 'template-parts/<name>' )`:
`header`/`footer` (`header.php`, `footer.php`), `navigation` (`wp_nav_menu`, register `primary`, `cta`,
`footer-explore` and `footer-help` locations), `language-switcher`, `hero`, `animal-card`, `news-card`, `stat-block`,
`cta-banner`, `faq-accordion`, `pagination` (`the_posts_pagination`), `breadcrumb`.

**Content model**

- `animal` custom post type with `has_archive => 'animals'`.
- Taxonomies: `species` (dog, cat), `age_group` (puppy/kitten, young, adult, senior), `size` (small, medium, large),
  `sex` (female, male). They match `config/taxonomies.json`.
- Custom fields (ACF or `register_post_meta`): `ref`, `age_months`, `adoption_status`, `temperament` (multi),
  `health` (multi: vaccinated, neutered, microchipped, dewormed), `arrival_date`, `featured`, gallery images.
- The prototype's filter is plain DOM filtering with URL parameters. In WordPress, keep the same query parameter
  names (`species`, `age`, `size`, `sex`) and handle them in `pre_get_posts` with a `tax_query`.
- News: standard posts with categories. FAQ and team can be CPTs or ACF repeaters.

**Other notes**

- **CSS:** `css/main.css` becomes `style.css` (add the theme header comment). BEM class names keep specificity low, so
  it coexists well with the block editor; add `add_theme_support( 'editor-styles' )` if you want to mirror the look in
  the editor. The design tokens can move into `theme.json`.
- **JavaScript:** enqueue the files in `js/` with `wp_enqueue_script` (they are small, dependency-free and `defer`-ready).
- **Strings:** the flat keys in `i18n/*.json` can become `__( 'English text', 'proanima' )` calls, or a key-based wrapper.
- **Multilingual:** Polylang or WPML. Polylang can translate the CPT slug (`zivotinje`/`animals`) and categories,
  and its language switcher output can be styled with the existing `language-switcher` classes. `lang`, `hreflang`
  and canonical logic live in `src/partials/head.html` and map to `language_attributes()` and the plugin's hreflang output.
- **Forms:** replace the demo form in `page-contact.html` with Contact Form 7, Gravity Forms or WPForms, keeping the
  field markup and labels.
- **Images:** use `the_post_thumbnail( 'card' )` with sizes registered via `add_image_size` that match the presets
  (`card` 4:3, `hero` 16:9, `gallery` 4:3, `thumb` 1:1).
- **Donations:** the page shows bank details only. Online payment would need a payment plugin (Stripe, WooCommerce
  Donations, GiveWP) and legal review.

## Contentful migration notes

Suggested content types (one Contentful space with **locales** `sr-Latn-RS` and `en`):

| Content type | Fields |
| --- | --- |
| `animal` | `ref` (Symbol, unique), `name` (localized), `slug` (localized, unique), `species` (Symbol, validation: dog/cat), `sex`, `ageGroup`, `size`, `ageMonths` (Integer), `adoptionStatus`, `temperament` (Array of Symbol), `health` (Array of Symbol), `description` (localized Rich Text), `story` (localized), `gallery` (Array of Asset), `arrivalDate` (Date), `featured` (Boolean) |
| `post` | `title`, `slug`, `excerpt`, `body` (all localized), `category` (reference), `author` (reference), `publishedAt`, `heroImage` (Asset) |
| `page` | `slug` (localized), `title`, `seo` (reference), `sections` (Array of references to section types) |
| `section` types | `hero`, `statBlock`, `ctaBanner`, `faqItem`, `step`, `way`, `teamMember`, `document` |
| `seo` | `title`, `description`, `image`, `noIndex` |
| `siteSettings` | everything from `config/site.json` `organization`, navigation menus as references |

Mapping hints:

- `content/*.json` is already shaped as one object per entry with localized fields (`{ "en": "...", "sr": "..." }`),
  which matches Contentful's field-level localization. A small script using the Management API can import it.
- Replace the file loading in `build/index.mjs` with a Delivery API fetch (or use a static generator such as Astro or
  Eleventy) and keep the templates and CSS unchanged.
- Keep the `i18n/*.json` files for UI strings (buttons, labels). Editorial content belongs in Contentful.
- Contentful Image API (`?w=&h=&fit=fill&fm=webp`) maps one-to-one to the image presets.
- Use references instead of the slugs repeated in the data for related content (for example "related animals").

## Accessibility, SEO and performance notes

- Semantic landmarks, a single `h1` per page, a skip link, visible focus styles, `aria-current`, accessible mobile
  drawer and accordion (native `<details>`), form labels and error hints, and `prefers-reduced-motion` support.
- The colour palette was checked for WCAG AA contrast.
- `lang`, canonical URL, `hreflang` alternates (including `x-default`), Open Graph and Twitter tags, `sitemap.xml`,
  and `robots.txt`.
- Self-hosted variable fonts (WOFF2, `font-display: swap`), no third-party scripts, no tracking, no cookies.
- `robots.txt` currently allows indexing. Because the content is placeholder data, consider disallowing it while the prototype is public.

## Known limitations

- It is a prototype: no backend, no database, no CMS, no working forms, no payments.
- Dog photos are random on every load (see [Images and the logo](#images-and-the-logo)) and the placeholder image
  services may be slow, unavailable or change their output. Local SVG fallbacks keep the layout intact.
- The checker validates structure and links; it does not replace manual accessibility testing.
- Texts are dummy copy, and the Serbian translations have not been reviewed by a native editor.

## Licence

No licence file has been chosen yet; add a `LICENSE` file before sharing the code more widely.
Third-party assets are listed in [CREDITS.md](CREDITS.md).
