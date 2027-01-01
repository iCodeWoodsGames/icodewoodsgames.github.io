#!/usr/bin/env node
// Static checks for the studio site (no network, no dependencies): `node scripts/site-audit.mjs`.
// Keep the lists in step with ~/StudioHQ/portfolio.yaml whenever a listing goes live, dies or moves (L-0039).
import { readdirSync, readFileSync } from 'node:fs';

const pages = ['index.html', 'privacy.html', 'wechat/index.html'];
const read = (page) => readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');

// Listings and platforms that are gone or out of scope; the site must not mention them.
const denied = [
  { pattern: /newgrounds\.com/i, why: 'Newgrounds unpublished oops on 2026-12-05 (L-0032)' },
  { pattern: /playhop|yandex/i, why: 'Yandex Games / Playhop is out of scope (D-009)' },
  { pattern: /\bpoki\b/i, why: 'no game is on Poki: early access declined on 2026-12-07 (D-002)' },
  { pattern: /indie\s*db/i, why: 'IndieDB banned our account and listing on 2026-12-07; dropped studio-wide (L-0080, #5)' },
];

// Listing pages that exist but are not public yet (password pages); link them only once they are public.
const notPublic = [];

const required = [
  {
    page: 'index.html',
    pattern: /<meta name="google-site-verification" content="[\w-]+"/,
    why: 'Google Search Console verification tag; removing it unverifies the site (L-0016)',
  },
  {
    page: 'privacy.html',
    pattern: /^\s*header \{[^}]*flex-wrap: wrap/m,
    why: 'the header must wrap, or the Home button runs off 360 px phones (#8)',
  },
  {
    page: 'privacy.html',
    pattern: /<strong>Umami<\/strong>[\s\S]*<strong>Umami<\/strong>/,
    why: 'the games send Umami funnel events (fate-legion#67, mini-mart-rush#146); both languages must name Umami',
  },
  {
    page: 'privacy.html',
    pattern: /data-lang="en"[\s\S]*<strong>Playgama<\/strong>[\s\S]*data-lang="zh"[\s\S]*<strong>Playgama<\/strong>/,
    why: 'Playgama builds and the site doors send feedback notes through Playgama Bridge analytics (sanguo-grand-stratagem#359); both languages must name Playgama',
  },
  {
    page: 'privacy.html',
    pattern: /browser and OS family, and up to two recent client error[\s\S]*浏览器\/系统大类，以及最近最多两条客户端报错/,
    why: 'a sanguo note carries campaign, browser/OS and recent errors (feedbackDetailsData, FEEDBACK_DISCLOSED_FIELDS; sanguo-grand-stratagem#359); both languages must say so',
  },
  {
    page: 'privacy.html',
    pattern: /Grand Stratagem \(event names start with <code>sg_<\/code>\)[^<]*"opened the game" event also carries where you came from[\s\S]*《三国·天下弈》的事件名以 <code>sg_<\/code> 开头；[^<]*「打开游戏」还带一个表示你从哪来的固定标记/,
    why: 'sanguo sg_visit carries ref (src/platform/funnel.ts referral, sanguo-grand-stratagem#410); both languages must say so',
  },
  {
    page: 'privacy.html',
    pattern: /came back and finished a battle on the day after your first finished battle[^<]*local storage and never sends it[\s\S]*第一次打完仗的第二天回来又打完一仗[^<]*本地存储里记下第一次打完仗的日期[^<]*从不发送/,
    why: 'sanguo sends sg_return_d1 and keeps the first battle day locally (src/platform/funnel.ts checkReturn, sanguo-grand-stratagem#411); both languages must say so',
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

// The WeChat landing page (阅读原文): every game card names its portfolio id and status, and every play link is tagged ref=wechat.
const wechat = read('wechat/index.html');
for (const [card] of wechat.matchAll(/<article class="card[^>]*>/g)) {
  if (!/data-game="[a-z0-9-]+" data-status="(playable|soon)"/.test(card)) failures.push(`wechat/index.html: ${card} needs data-game and data-status="playable|soon"`);
}
for (const [, href] of wechat.matchAll(/<a class="play" href="([^"]+)"/g)) {
  if (!/[?&]ref=wechat\b/.test(href)) failures.push(`wechat/index.html: play link ${href} is missing ref=wechat`);
}

// #6: the landing page counts visits and card taps (D-036 reads them weekly) with events only, and the privacy page says so in both languages.
for (const name of ['wechat_landing', 'wechat_play']) {
  if (!wechat.includes(`'${name}'`)) failures.push(`wechat/index.html no longer sends ${name} — 阅读原文 visits go uncounted (#6)`);
}
if (/umami\.is\/script\.js|data-website-id/.test(wechat)) failures.push('wechat/index.html loads the Umami tracker, which sends page views into the games website (#6)');
if (!/data-lang="en"[\s\S]*This site's WeChat page[\s\S]*data-lang="zh"[\s\S]*本站公众号页面/.test(read('privacy.html'))) {
  failures.push('privacy.html must disclose the WeChat page events in both languages (#6)');
}

// sanguo#395: our pages count clicks to a game's portal page (<prefix>out { to, from, link }) through assets/out.js, events
// only; each /go/ page forwards to one listed portal page and counts the visit; the privacy page says so in both languages.
const outJs = read('assets/out.js');
for (const [page, from] of [['index.html', 'home'], ['wechat/index.html', 'wechat']]) {
  if (!new RegExp(`<script src="[./]*assets/out\\.js" data-from="${from}"></script>`).test(read(page))) failures.push(`${page} must load assets/out.js with data-from="${from}" — its portal clicks go uncounted (sanguo-grand-stratagem#395)`);
}
if (/umami\.is\/script\.js|data-website-id|type: 'pageview'/.test(outJs) || !outJs.includes("type: 'event'")) failures.push('assets/out.js must send custom events only, never a page view (sanguo-grand-stratagem#395)');
if (!/data-lang="en"[\s\S]*Links from this site to game portals[\s\S]*data-lang="zh"[\s\S]*本站通往游戏平台的链接/.test(read('privacy.html'))) {
  failures.push('privacy.html must disclose the portal-click events in both languages (sanguo-grand-stratagem#395)');
}
const goPages = readdirSync(new URL('../go/', import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => `go/${f}`);
for (const page of goPages) {
  const html = read(page);
  const targets = [...html.matchAll(/href="(https:\/\/[^"]+)"/g)].map((m) => m[1]);
  if (!/<script src="\.\.\/assets\/out\.js" data-from="go"><\/script>/.test(html)) failures.push(`${page} must load ../assets/out.js with data-from="go" (sanguo-grand-stratagem#395)`);
  if (!/data-game="[a-z0-9-]+"/.test(html) || !/<meta name="robots" content="noindex"/.test(html)) failures.push(`${page} needs a data-game and a noindex meta`);
  if (new Set(targets).size !== 1 || !['www.y8.com/', 'www.gamepix.com/', 'playgama.ai/play/', 'www.crazygames.com/'].some((h) => targets[0].startsWith(`https://${h}`))) failures.push(`${page} must forward to exactly one portal page, got ${targets.join(', ') || 'none'}`);
}

const portals = [['itch.io', 'icodewoods.itch.io/'], ['Game Jolt', 'gamejolt.com/'], ['GamePix', 'www.gamepix.com/'], ['CrazyGames', 'www.crazygames.com/'], ['Y8', 'www.y8.com/'], ['Playgama', 'playgama.ai/play/']];
// Home page game cards: data-status follows portfolio.yaml (live once any portal lists the game) and must match what the card shows (#4).
for (const [card] of read('index.html').matchAll(/<article class="game-card[\s\S]*?<\/article>/g)) {
  const tag = card.slice(0, card.indexOf('>') + 1);
  const status = tag.match(/data-game="([a-z0-9-]+)" data-status="(live|soon)"/);
  if (!status) {
    failures.push(`index.html: ${tag} needs data-game and data-status="live|soon"`);
    continue;
  }
  const [, game, state] = status;
  const live = card.includes('class="chip live"');
  const soon = card.includes('class="chip soon"');
  const play = /<a class="btn btn-primary[^"]*" href="https:\/\//.test(card);
  if (state === 'live' && (!live || soon || !play)) failures.push(`index.html: ${game} is live but its card lacks a live chip or a play link, or still says soon`);
  if (state === 'soon' && (live || play)) failures.push(`index.html: ${game} is soon but its card shows a live chip or a play link`);
  // A portal named in the card's platform tags must be linked from the card, so a rejected or in-review listing is never advertised.
  for (const [, tags] of card.matchAll(/<span class="tag">([^<]*)<\/span>/g)) {
    for (const [name, host] of portals) {
      if (tags.split(' · ').includes(name) && !card.includes(`https://${host}`)) failures.push(`index.html: ${game} names ${name} in its tags but does not link ${host} (list only live listings, portfolio.yaml)`);
    }
  }
}

// #7: the hero's title count, language maximum and device claims are derived from the cards. data-device: any (phone and
// desktop), desktop (portfolio `screen: desktop`) or print (not a browser title, so not counted).
const home = read('index.html');
const homeCards = [...home.matchAll(/<article class="game-card[\s\S]*?<\/article>/g)].map(([card]) => ({
  game: card.match(/data-game="([^"]+)"/)?.[1],
  device: card.match(/^[^>]* data-device="(any|desktop|print)"/)?.[1],
  live: /^[^>]* data-status="live"/.test(card),
  marked: card.includes('Desktop Only</span>') && card.includes('仅限电脑</span>'),
  languages: Math.max(0, ...[...card.matchAll(/<span class="tag">([^<]*)<\/span>/g)].map(([, tag]) => {
    const count = tag.match(/^(\d+) Languages$/);
    if (count) return Number(count[1]);
    const names = tag.split(' / ');
    return names.every((name) => /^([A-Z]{2}|中文|简体|繁體|简体中文)$/.test(name)) ? names.length : 0;
  })),
}));
for (const { game, device, marked, languages } of homeCards) {
  if (!device) failures.push(`index.html: ${game} needs data-device="any|desktop|print" (#7)`);
  if ((device === 'desktop') !== marked) failures.push(`index.html: ${game} is data-device="${device}" but its card ${marked ? 'says' : 'does not say'} Desktop Only / 仅限电脑 (#7)`);
  if (!languages) failures.push(`index.html: ${game} needs a language tag such as "EN / 中文" or "7 Languages" (#7)`);
}
const browserCards = homeCards.filter(({ device, live }) => live && device !== 'print');
const maxLanguages = Math.max(...browserCards.map(({ languages }) => languages));
const hero = home.match(/<header class="hero">[\s\S]*?<\/header>/)?.[0] ?? '';
const heroClaims = [`>${browserCards.length} Browser Titles<`, `>${browserCards.length} 款原创网页游戏<`, `>Up to ${maxLanguages} Languages`, `>最多 ${maxLanguages} 种语言`];
if (browserCards.some(({ device }) => device === 'desktop')) {
  heroClaims.push('Some Desktop Only<', '部分仅限电脑<');
  for (const [page, pattern] of [['index.html', /全端|所有设备|任何设备|(every|any|all) devices?\b/i], ['wechat/index.html', /[。，]手机打开就能玩/]]) {
    if (pattern.test(read(page))) failures.push(`${page} matches ${pattern}, but some games are desktop only (#7)`);
  }
}
for (const claim of heroClaims) {
  if (!hero.includes(claim)) failures.push(`index.html: the hero must say "${claim.replace(/[<>]/g, '')}" to match the game cards (#7)`);
}

// D-039: an ad-funded game (portfolio archetype iaa-web-game) is promoted only through a build that shows ads, so no page
// links its ad-free builds: the studio-site copy (it stays up only for links already out there), itch.io or Game Jolt.
const adFunded = [
  { game: 'mini-mart-rush', adFree: ['mini-mart-rush/', 'icodewoods.itch.io/mini-mart-rush', 'gamejolt.com/games/mini-mart-rush'] },
  { game: 'fate-legion', adFree: ['fate-legion/', 'icodewoods.itch.io/fate-legion', 'gamejolt.com/games/fate-legion'] },
  { game: 'sanguo-grand-stratagem', adFree: ['sanguo-grand-stratagem/', 'icodewoods.itch.io/three-kingdoms-grand-stratagem', 'gamejolt.com/games/three-kingdoms-grand-stratagem'] },  { game: 'sanguo-conquest-rush', adFree: ['icodewoods.itch.io/three-kingdoms-conquest-rush', 'gamejolt.com/games/three-kingdoms-conquest-rush'] },
];
for (const page of [...pages, ...goPages]) {
  for (const [, href] of read(page).matchAll(/href="([^"]+)"/g)) {
    const target = href.replace(/^(https?:\/\/icodewoodsgames\.github\.io\/|\.\.?\/)+/, '').replace(/^https?:\/\/(www\.)?/, '');
    for (const { game, adFree } of adFunded) {
      if (adFree.some((url) => target.startsWith(url))) failures.push(`${page} links ${href}, an ad-free build of the ad-funded ${game} (D-039)`);
    }
  }
}

if (failures.length) {
  console.error(`site-audit: ${failures.length} problem(s)\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`site-audit: ok (${pages.length} pages)`);
