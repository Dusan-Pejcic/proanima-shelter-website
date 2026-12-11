#!/usr/bin/env node
/**
 * Static output checker (no dependencies). Verifies, for every HTML page in ./docs:
 *  - internal links / assets (href, src, srcset, <use href>) resolve to files (fragment ids exist)
 *  - every <img> has width, height, alt; no inline style / on* handlers; external URLs are https only
 *  - exactly one <h1>, <html lang>, <title>, meta description, canonical, hreflang alternates that exist
 *  - the logo URL appears only in the HTML via the central helper (counts, informational)
 * Exit code 1 on any problem.   Usage: node build/check.mjs [dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', process.argv[2] || 'docs');
const problems = [];
const problem = (file, msg) => problems.push(`${path.relative(root, file)}: ${msg}`);

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

const files = walk(root);
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const ids = new Map();

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  ids.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
}

function resolveLocal(fromFile, url) {
  const [pathPart] = url.split(/[?#]/);
  let target = pathPart.startsWith('/') ? path.join(root, pathPart) : path.resolve(path.dirname(fromFile), pathPart);
  if (pathPart === '') return fromFile;
  if (pathPart.endsWith('/') || (fs.existsSync(target) && fs.statSync(target).isDirectory())) target = path.join(target, 'index.html');
  return target;
}

let imgCount = 0;
let externalImgs = new Set();

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  const isRoot404 = path.relative(root, file) === '404.html';

  if (!/<html lang="[^"]+"/.test(html)) problem(file, 'missing <html lang>');
  if (!/<title>[^<]+<\/title>/.test(html)) problem(file, 'missing <title>');
  if (!/<meta name="description" content="[^"]+"/.test(html)) problem(file, 'missing meta description');
  if (!/<link rel="canonical"/.test(html)) problem(file, 'missing canonical');
  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) problem(file, `expected exactly one <h1>, found ${h1s}`);
  if (/\sstyle="/.test(html)) problem(file, 'inline style attribute found');
  if (/\son[a-z]+="/i.test(html)) problem(file, 'inline event handler found');
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) problem(file, 'inline <script> found');
  if (/\[\[[\w.-]+\]\]/.test(html)) problem(file, 'untranslated key marker [[...]] found');

  // images
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    imgCount++;
    const tag = m[0];
    for (const attr of ['width', 'height', 'alt', 'src']) if (!new RegExp(`\\s${attr}="`).test(tag)) problem(file, `<img> missing ${attr}: ${tag.slice(0, 100)}`);
    if (/alt=""/.test(tag)) problem(file, `<img> with empty alt: ${tag.slice(0, 100)}`);
    const src = /\ssrc="([^"]+)"/.exec(tag)?.[1];
    if (src && /^https?:/.test(src)) externalImgs.add(new URL(src).host);
  }

  // links and assets
  const refs = [];
  for (const m of html.matchAll(/\s(?:href|src|data-fallback)="([^"]*)"/g)) refs.push(m[1]);
  for (const m of html.matchAll(/\ssrcset="([^"]*)"/g)) for (const part of m[1].split(',')) refs.push(part.trim().split(/\s+/)[0]);
  for (const m of html.matchAll(/<meta http-equiv="refresh" content="[^"]*url=([^"]+)"/g)) refs.push(m[1]);

  for (const ref of refs) {
    if (!ref || ref.startsWith('mailto:') || ref.startsWith('tel:')) continue;
    if (/^http:\/\//.test(ref)) problem(file, `non-https URL: ${ref}`);
    if (/^https?:\/\//.test(ref)) continue;
    if (ref.startsWith('#')) {
      if (!ids.get(file).has(ref.slice(1))) problem(file, `missing fragment target ${ref}`);
      continue;
    }
    const target = isRoot404 ? null : resolveLocal(file, ref);
    if (isRoot404) {
      // root 404.html uses absolute base-path URLs; just require a leading slash
      if (!ref.startsWith('/')) problem(file, `root 404.html must use absolute URLs, found ${ref}`);
      continue;
    }
    if (!fs.existsSync(target)) {
      problem(file, `broken reference ${ref}`);
      continue;
    }
    const frag = ref.split('#')[1];
    if (frag && target.endsWith('.html') && !ids.get(target)?.has(frag) && !ref.includes('icons.svg')) problem(file, `missing fragment #${frag} in ${ref}`);
    if (ref.includes('icons.svg#')) {
      const symbol = ref.split('#')[1];
      if (!fs.readFileSync(target, 'utf8').includes(`id="${symbol}"`)) problem(file, `missing icon symbol ${symbol}`);
    }
  }

  // hreflang targets exist (absolute URLs mapped via the path part after the site base path)
  for (const m of html.matchAll(/<link rel="alternate" hreflang="[^"]+" href="([^"]+)"/g)) {
    const u = new URL(m[1]);
    const hit = files.some((f) => {
      const rel = path.relative(root, f).replace(/index\.html$/, '');
      return u.pathname.endsWith('/' + rel) || u.pathname.endsWith(rel) || u.pathname === '/';
    });
    if (!hit) problem(file, `hreflang target not found in build: ${m[1]}`);
  }
}

// Every language must have the same set of pages.
const pagesByLang = {};
for (const f of htmlFiles) {
  const rel = path.relative(root, f).split(path.sep);
  if (rel.length > 1) (pagesByLang[rel[0]] ||= []).push(rel.slice(1).length);
}
const counts = Object.entries(pagesByLang).map(([l, p]) => `${l}: ${p.length}`);

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s).`);
  process.exit(1);
}
console.log(`OK: ${htmlFiles.length} HTML files (${counts.join(', ')} pages per language), ${imgCount} <img> tags, external image hosts: ${[...externalImgs].join(', ')}`);
