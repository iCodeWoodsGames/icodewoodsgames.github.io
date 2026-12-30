/* sanguo-grand-stratagem#395: count clicks from our own pages to a game's ad-funded portal page (Y8, GamePix, Playgama,
   CrazyGames), where no telemetry of ours runs. One custom event in the shared games Umami website, named with the game's
   prefix (sg_out, fl_out, mm_out, ef_out, scr_out, mr_out) and carrying { to, from, link: "<from>><to>" }; never a page view, so the
   website's visitor numbers stay oops-only-guy's. `from` is the script tag's data-from (home, wechat) or, on a /go/
   forwarding page, its ?ref. Same silence rules as the games and the WeChat page: nothing with Do Not Track / Global
   Privacy Control, in automated or ?e2e runs, or off the studio site; ?testAnalytics=1 forces a test send, which is
   only ever done from localhost so the report leaves it out (its TEST_HOSTS). */
(function (win, doc) {
  var cfg = { host: 'icodewoodsgames.github.io', website: '0be078b4-5724-40d2-b13c-160a5840fa8a', endpoint: 'https://cloud.umami.is/api/send' };
  var PREFIX = { 'sanguo-grand-stratagem': 'sg_', 'fate-legion': 'fl_', 'mini-mart-rush': 'mm_', 'echo-files': 'ef_', 'sanguo-conquest-rush': 'scr_', 'midnight-raccoon': 'mr_' };
  var PORTALS = [[/(^|\.)y8\.com$/, 'y8'], [/(^|\.)gamepix\.com$/, 'gamepix'], [/(^|\.)playgama\.(ai|com)$/, 'playgama'], [/(^|\.)crazygames\.com$/, 'crazygames']];
  var nav = win.navigator || {};
  var qs = new URLSearchParams(win.location.search);
  var test = qs.get('testAnalytics') === '1';
  var tag = doc.currentScript ? doc.currentScript.getAttribute('data-from') : '';
  var clean = function (v) {
    v = String(v || '').toLowerCase();
    return /^[a-z0-9_-]{1,24}$/.test(v) ? v : '';
  };
  var from = clean(tag) || 'site';
  if (tag === 'go') from = clean(qs.get('ref')) || 'go';

  function blocked() {
    if (nav.globalPrivacyControl === true || nav.doNotTrack === '1' || win.doNotTrack === '1') return true;
    if (test) return false;
    return qs.has('e2e') || nav.webdriver === true || win.location.hostname !== cfg.host;
  }

  function portalOf(href) {
    var host;
    try {
      host = new URL(href, win.location.href).hostname;
    } catch (e) {
      return '';
    }
    for (var i = 0; i < PORTALS.length; i++) if (PORTALS[i][0].test(host)) return PORTALS[i][1];
    return '';
  }

  /** Counts one click on `link` (an <a> inside or carrying data-game); true when an event went out. */
  function count(link) {
    var card = link && link.closest ? link.closest('[data-game]') : null;
    var prefix = card ? PREFIX[card.getAttribute('data-game')] : '';
    var to = link ? portalOf(link.getAttribute('href')) : '';
    if (!prefix || !to || blocked()) return false;
    var screen = win.screen || {};
    var body = { type: 'event', payload: { website: cfg.website, hostname: win.location.hostname, screen: (screen.width || 0) + 'x' + (screen.height || 0), url: win.location.pathname, referrer: '', name: prefix + 'out', data: { to: to, from: from, link: from + '>' + to } } };
    try {
      win.fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true, credentials: 'omit' }).catch(function () {});
    } catch (e) {
      return false; // Counting never breaks the page.
    }
    return true;
  }

  win.icwOut = { count: count, from: from };
  function onClick(ev) {
    if (ev.type === 'auxclick' && ev.button !== 1) return; // a middle click opens a tab without a click event
    var link = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (link) count(link);
  }
  doc.addEventListener('click', onClick);
  doc.addEventListener('auxclick', onClick);
})(window, document);
