#!/usr/bin/env node
// Static checks for the studio site (no network, no dependencies): `node scripts/site-audit.mjs`.
// Keep the lists in step with ~/StudioHQ/portfolio.yaml whenever a listing goes live, dies or moves (L-0039).
import { readFileSync } from 'node:fs';

const pages = ['index.html', 'privacy.html', 'wechat/index.html'];
const read = (page) => readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');

// Listings and platforms that are gone or out of scope; the site must not mention them.
const denied = [
  { pattern: /newgrounds\.com/i, why: 'Newgrounds unpublished oops on 2026-12-05 (L-0032)' },
  { pattern: /playhop|yandex/i, why: 'Yandex Games / Playhop is out of scope (D-009)' },
  { pattern: /\bpoki\b/i, why: 'no game is on Poki: early access declined on 2026-12-07 (D-002)' },
];

// Listing pages that exist but are not public yet (password pages); link them only once they are public.
const notPublic = [
  { url: 'icodewoods.itch.io/fate-legion', why: 'Fate Legion itch.io page is password-protected (#2)' },
];

const required = [
  {
    page: 'index.html',
    pattern: /<meta name="google-site-verification" content="[\w-]+"/,
    why: 'Google Search Console verification tag; removing it unverifies the site (L-0016)',
  },
  {
    page: 'privacy.html',
    pattern: /<strong>Umami<\/strong>[\s\S]*<strong>Umami<\/strong>/,
    why: 'the games send Umami funnel events (fate-legion#67, mini-mart-rush#146); both languages must name Umami',
  },
];

const failures = [];
for (const page of pages) {
  read(page).split('\n').forEach((line, i) => {
    for (const { pattern, why } of denied) {
      if (pattern.test(line)) failures.push(`${page}:${i + 1} mentions ${pattern} — ${why}`);
    }
    for (const { url, why } of notPublic) {
      if (line.includes(url)) failures.push(`${page}:${i + 1} links ${url} — ${why}`);
    }
  });
}
for (const { page, pattern, why } of required) {
  if (!pattern.test(read(page))) failures.push(`${page} is missing ${pattern} — ${why}`);
}

if (failures.length) {
  console.error(`site-audit: ${failures.length} problem(s)\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`site-audit: ok (${pages.length} pages)`);
