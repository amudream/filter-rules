/*
 * WebPage ad filtering for Quantumult X.
 * Version 1.1.0 | 2026-12-18
 * Adapted selector data: see SOURCES.md and the included upstream license notices.
 * No network requests, logging, storage, credential reads or CSP modification.
 */
'use strict';

var WEBPAGE_SITES = Object.freeze({
  '123av.com': [
    '.w300',
    '[style="position: fixed;top: 0;left: 0;width: 100%;height: 100%;display: block;z-index: 9999999;cursor: auto"]'
  ],
  'e-hentai.org': ['.itd[colspan="4"]'],
  'hanime1.me': [
    '.search-rows-wrapper > .content-padding-new > .row > .multiple-link-wrapper:has(> a[href*=".labsda.com"])',
    '.video-show-width > .single-show-list > .hidden-xs[style*="text-align:"]',
    'div[style*="width: 310px; height: 282px;"]'
  ],
  'javdb.com': ['.app-desktop-banner'],
  'missav.ai': [
    'a[href*="//bit.ly/"]',
    'div[style="width: 300px; height: 250px;"]'
  ],
  'pornhub.com': [
    '.adWrapper',
    '.adContainer',
    '.sideAds',
    'div:has(> ins.adsbytrafficjunky)'
  ],
  '18hlw.com': [
    '.addbox', '.add-box', '.add_box', '#addbox', '.add-to-home',
    '.addhome', '.addhome-bar', '.addhome-banner', '.add-to-desktop-overlay',
    '.app-download-bar', '.pwa-banner', '.pwa-tip', '.pwa-install',
    '[data-qx-hl-ad="1"]'
  ],
  // Generic-only until a site-specific rule is backed by evidence.
  'wumaobi.com': [],
  'javranking.cc': []
});

// Only dedicated ad-serving hostnames; do not include CDN/media/login hosts.
var AD_DOMAINS = Object.freeze([
  'magsrv.com', 'exosrv.com', 'realsrv.com', 'tsyndicate.com',
  'juicyads.com', 'jads.co', 'adxadserv.com', 'impactserving.com',
  'ads.trafficjunky.net'
]);
var KNOWN_AD_HOSTS = Object.freeze([
  'a.magsrv.com', 'ads.exosrv.com', 'a.realsrv.com', 'cdn.tsyndicate.com',
  'poweredby.jads.co', 'static.adxadserv.com', 'ads.trafficjunky.net'
]);
var STYLE_ID = 'qx-webpage-ad-style-v1';
var SCRIPT_ID = 'qx-webpage-ad-popup-v1';
var MAX_HTML = 4 * 1024 * 1024;

function targetSite(url) {
  var match = /^https:\/\/([a-z0-9.-]+)(?::443)?(?=\/|\?|#|$)/i.exec(String(url || ''));
  if (!match) return null;
  var hostname = match[1].toLowerCase();
  // HeiLiao moved to a new main hostname. Both share the same scoped filters.
  if (hostname === 'heiliao.com' || hostname === 'www.heiliao.com') return '18hlw.com';
  var names = Object.keys(WEBPAGE_SITES);
  for (var i = 0; i < names.length; i++) {
    var site = names[i];
    if (hostname === site || hostname === 'www.' + site ||
      (site === 'pornhub.com' && (hostname === 'cn.' + site || hostname === 'm.' + site))) {
      return site;
    }
  }
  return null;
}

function excludedPath(url) {
  var path = String(url || '').replace(/^https:\/\/[^/?#]+/i, '').split(/[?#]/)[0];
  // Leave API, authentication, age/access checks, payment, and media untouched.
  return /(?:^|\/)(?:api|_xa|cdn-cgi|auth|oauth|login|log-in|logout|sign-in|signin|signup|register|verify|verification|age[-_]?verification|captcha|challenge|account|payment|checkout|billing)(?:\/|$)/i.test(path) ||
    /\.(?:js|mjs|css|json|xml|txt|map|jpg|jpeg|png|gif|webp|avif|svg|ico|woff2?|ttf|otf|mp[34]|m4[av]|mov|webm|m3u8|mpd|ts|m4s|zip|pdf)$/i.test(path);
}

function header(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  var keys = Object.keys(headers);
  for (var i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === name) return String(headers[keys[i]] || '');
  }
  return '';
}

function styleRules(site) {
  // Group each rule independently so unsupported :has() cannot disable other rules.
  var selectors = ['ins.adsbygoogle', 'ins.adsbytrafficjunky'];
  KNOWN_AD_HOSTS.forEach(function (host) {
    ['https://', 'http://', '//'].forEach(function (scheme) {
      selectors.push('iframe[src^="' + scheme + host + '/"]');
      selectors.push('a[href^="' + scheme + host + '/"]');
    });
  });
  return selectors.concat(WEBPAGE_SITES[site]).map(function (selector) {
    return selector + '{display:none!important;pointer-events:none!important}';
  }).join('\n');
}

// Runs in the page, not in QX. Only explicit ad destinations are blocked.
// Normal links, empty/new-tab targets, same-site navigation and unknown hosts are preserved.
function popupGuardSource() {
  return '(function(){"use strict";var ads=' + JSON.stringify(AD_DOMAINS) + ';' +
    'var original=window.open;if(typeof original!=="function")return;' +
    'window.open=function(url){var blocked=false;try{' +
    'if(typeof url==="string"&&url){var u=new URL(url,document.baseURI);' +
    'if(u.protocol==="https:"||u.protocol==="http:"){var h=u.hostname.toLowerCase();' +
    'blocked=ads.some(function(d){return h===d||h.slice(-(d.length+1))==="."+d;});}}' +
    '}catch(e){}if(blocked)return null;return original.apply(this,arguments);};})();';
}

// HeiLiao-specific dynamic filtering. Broad dialog/overlay classes alone are
// never blocked; they must match an ad destination or a narrowly scoped promotion.
function heiliaoDynamicGuard(adDomains) {
  'use strict';
  var marker = 'data-qx-hl-ad';
  var dialogs = '.van-popup,.popup-wrapper,.popup-panel';
  var pending = false;
  function isAdHost(url) {
    try {
      var u = new URL(url, document.baseURI);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      var h = u.hostname.toLowerCase();
      return adDomains.some(function (d) {
        return h === d || h.slice(-(d.length + 1)) === '.' + d;
      });
    } catch (_) { return false; }
  }
  function isAdPopup(el) {
    if (el.querySelector('form,input,textarea,select,[contenteditable="true"]')) return false;
    var text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    var label = el.getAttribute('aria-label') || '';
    if (/登录|登陆|验证码|身份验证|安全验证|年龄验证|确认年龄|未成年|支付|付款|密码|sign[ -]?in|log[ -]?in|captcha|age verification|checkout/i.test(text + ' ' + label)) return false;
    var links = el.querySelectorAll('a[href],iframe[src]');
    for (var i = 0; i < links.length; i++) {
      if (isAdHost(links[i].getAttribute('href') || links[i].getAttribute('src'))) return true;
    }
    // Recognize short, explicit advertising messages without matching article text.
    if (!text || text.length > 250) return false;
    return /广告|赞助|推广|娱乐城|博彩|PG电子|棋牌/.test(text) &&
      /立即(?:下载|领取|加入|进入|体验)|点击(?:下载|领取|进入)|注册送|免费领取|限时活动|广告推广/.test(text);
  }
  function scan() {
    pending = false;
    var active = [];
    var popups = document.querySelectorAll(dialogs);
    for (var i = 0; i < popups.length; i++) {
      var el = popups[i];
      if (!isAdPopup(el)) continue;
      active.push(el);
      // Only pair a single direct overlay with a single direct dialog in the same parent.
      // Do not hide every overlay or generic Vant popup on the page.
      var parent = el.parentElement;
      if (parent) {
        var overlays = [], directDialogs = [];
        for (var j = 0; j < parent.children.length; j++) {
          var node = parent.children[j];
          if (node.matches('.van-overlay')) overlays.push(node);
          if (node.matches(dialogs)) directDialogs.push(node);
        }
        if (overlays.length === 1 && directDialogs.length === 1 && directDialogs[0] === el) {
          active.push(overlays[0]);
        }
      }
    }
    // Dialog elements may be recycled; remove our marker when they stop being ads.
    var previous = document.querySelectorAll('[' + marker + '="1"]');
    for (var k = 0; k < previous.length; k++) {
      if (active.indexOf(previous[k]) < 0) previous[k].removeAttribute(marker);
    }
    active.forEach(function (node) {
      if (node.getAttribute(marker) !== '1') node.setAttribute(marker, '1');
    });
  }
  function schedule() {
    if (pending) return;
    pending = true;
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(scan);
    else setTimeout(scan, 0);
  }
  scan();
  document.addEventListener('DOMContentLoaded', schedule);
  if (typeof MutationObserver === 'function' && document.documentElement) {
    var observer = new MutationObserver(schedule);
    // Do not observe our own marker changes and do not poll continuously.
    observer.observe(document.documentElement, {childList: true, subtree: true,
      characterData: true, attributes: true, attributeFilter: ['class', 'href', 'src', 'aria-label']});
  }
}

function heiliaoDynamicSource() {
  return '(' + heiliaoDynamicGuard.toString() + ')(' + JSON.stringify(AD_DOMAINS) + ');';
}

// Skip raw-text elements and comments: a literal "</head>" inside a script
// or comment must never be mistaken for the actual closing tag.
function findHeadEnd(body) {
  var tokens = /<!--[\s\S]*?-->|<(script|style|title|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<head(?:\s[^>]*?)?>|<\/head\s*>|<body(?:\s[^>]*?)?>/ig;
  var inHead = false;
  var match;
  while ((match = tokens.exec(body)) !== null) {
    var tag = match[0];
    if (/^<body(?:\s|>)/i.test(tag)) return -1;
    if (/^<head(?:\s|>)/i.test(tag)) inHead = true;
    if (/^<\/head\s*>/i.test(tag)) return inHead ? match.index : -1;
  }
  return -1;
}

function rewriteWebPage(request, response) {
  var url = request && request.url;
  var site = targetSite(url);
  if (!site || excludedPath(url) || !response) return null;
  var status = response.statusCode || response.status;
  if (status && !/^(?:200|HTTP\/\d(?:\.\d)?\s+200)(?:\s|$)/.test(String(status))) return null;
  if (!/^text\/html\b/i.test(header(response.headers, 'content-type').trim())) return null;
  var body = response.body;
  if (typeof body !== 'string' || !body || body.length > MAX_HTML) return null;
  if (!/^\s*(?:<!doctype\s+html\b|<html(?:\s|>))/i.test(body)) return null;
  if (/\b(?:cf-chl-|cf-challenge|challenge-platform)\b|<title>\s*Just a moment/i.test(body)) return null;
  if (body.indexOf(STYLE_ID) !== -1 || body.indexOf(SCRIPT_ID) !== -1) return null;
  // Inject at the end of the existing head, after any CSP meta tag. Never remove or alter CSP.
  var headEnd = findHeadEnd(body);
  if (headEnd < 0) return null;
  var injection = '\n<style id="' + STYLE_ID + '">\n' + styleRules(site) +
    '\n</style>\n<script id="' + SCRIPT_ID + '">' + popupGuardSource() + (site === '18hlw.com' ? heiliaoDynamicSource() : '') + '</script>\n';
  return body.slice(0, headEnd) + injection + body.slice(headEnd);
}

if (typeof $done === 'function') {
  try {
    var output = rewriteWebPage(typeof $request === 'undefined' ? null : $request,
      typeof $response === 'undefined' ? null : $response);
    // Keep original status and headers; fail open on unsupported or unexpected content.
    $done(output === null ? {} : {body: output});
  } catch (_) {
    $done({});
  }
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {rewriteWebPage: rewriteWebPage, targetSite: targetSite,
    excludedPath: excludedPath, popupGuardSource: popupGuardSource, heiliaoDynamicSource: heiliaoDynamicSource, AD_DOMAINS: AD_DOMAINS};
}
