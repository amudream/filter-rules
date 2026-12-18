'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { rewriteWebPage, targetSite, popupGuardSource, AD_DOMAINS } = require('../webpage.js');
const html = '<!doctype html><html><head><meta charset="utf-8"></head><body><video controls></video><form action="/login"></form><div id="ageVerificationOverlay">keep</div></body></html>';
const response = {status: 'HTTP/1.1 200 OK', headers: {'Content-Type': 'text/html; charset=utf-8'}, body: html};
const snippet = fs.readFileSync(path.join(__dirname, '../WebPage.snippet'), 'utf8');
const rules = snippet.split(/\r?\n/).filter(l => !l.startsWith('#') && l.includes(' url '));
const patterns = rules.map(l => new RegExp(l.split(' url ')[0]));
const hosts = snippet.split(/\r?\n/).find(l => l.startsWith('hostname = ')).slice(11).split(', ');
const known = {
  '123av.com': '.w300',
  'e-hentai.org': '.itd[colspan="4"]',
  'hanime1.me': '.multiple-link-wrapper:has(',
  'javdb.com': '.app-desktop-banner',
  'missav.ai': 'width: 300px; height: 250px;',
  'cn.pornhub.com': 'ins.adsbytrafficjunky',
  'wumaobi.com': 'ins.adsbygoogle',
  '18hlw.com': 'ins.adsbygoogle',
  'javranking.cc': 'ins.adsbygoogle'
};
test('all nine targets have an HTML rule and MITM entry; body stays intact', () => {
  assert.equal(rules.length, 2);
  for (const [host, selector] of Object.entries(known)) {
    const url = 'https://' + host + '/fixture';
    assert.ok(hosts.includes(host));
    assert.ok(patterns[1].test(url));
    const result = rewriteWebPage({url}, response);
    assert.ok(result.includes(selector), host);
    assert.ok(result.includes('qx-webpage-ad-style-v1'));
    assert.ok(result.includes('qx-webpage-ad-popup-v1'));
    assert.ok(result.includes('<video controls></video>'));
    assert.ok(result.includes('<form action="/login"></form>'));
    assert.ok(result.includes('<div id="ageVerificationOverlay">keep</div>'));
    assert.equal(result.replace(/\n<style id="qx-webpage-ad-style-v1">[\s\S]*?<\/script>\n/, ''), html);
  }
});
test('exact hostname matching and no malicious lookalikes', () => {
  for (const url of [
    'https://123av.com.evil.invalid/', 'https://evil.invalid/123av.com/',
    'https://123av.com@evil.invalid/', 'https://www123av.com/',
    'http://123av.com/', 'https://123av.com:8080/'
  ]) {
    assert.equal(targetSite(url), null);
    assert.equal(rewriteWebPage({url}, response), null);
    assert.equal(patterns.some(p => p.test(url)), false);
  }
  for (const host of hosts) assert.ok(targetSite('https://' + host + '/'));
});
test('ad endpoint rejected only for the intended host/path', () => {
  assert.ok(patterns[0].test('https://cn.pornhub.com/_xa/ads?q=1'));
  assert.ok(!patterns[0].test('https://cn.pornhub.com/_xa/ads-settings'));
  assert.ok(!patterns[0].test('https://evil.invalid/_xa/ads'));
});
test('protected routes and static/media requests pass through', () => {
  for (const p of ['api/v1','zh/login','cdn-cgi/challenge','ageVerification','payment/confirm','account','auth','captcha','player.js','stream.m3u8','asset.m4s','movie.mp4','image.webp','manifest.mpd']) {
    assert.equal(rewriteWebPage({url:'https://123av.com/' + p + '?x=1'}, response),null,p);
    // URL pattern omits most protected paths; JS is the final safety gate.
    if (p !== 'ageVerification') assert.equal(patterns[1].test('https://123av.com/' + p + '?x=1'), false,p);
  }
});
test('non-HTML, missing metadata, redirect, errors and challenge pages pass through unchanged', () => {
  const req = {url:'https://123av.com/'};
  for (const headers of [{}, {'content-type':'application/json'}, {'Content-Type':'video/mp4'}]) {
    assert.equal(rewriteWebPage(req, {...response, headers}),null);
  }
  for (const status of [302, 403, 404, 500, 'HTTP/1.1 403 Forbidden']) {
    assert.equal(rewriteWebPage(req,{...response,status}),null);
  }
  for (const body of ['{}','<head></head>','<html><body></body></html>','<html><head><title>Just a moment...</title></head></html>',
    '<html><head></head><script src="/cdn-cgi/challenge-platform"></script></html>', '<html><head></head>'+'x'.repeat(4*1024*1024)]) {
    assert.equal(rewriteWebPage(req, {...response,body}),null);
  }
});
test('HTML rewrite idempotent, independent selectors, no headers changed', () => {
  const req = {url:'https://hanime1.me/'};
  const modified = rewriteWebPage(req,response);
  assert.equal(rewriteWebPage(req,{...response,body:modified}), null);
  assert.match(modified, /ins\.adsbygoogle\{display:none!important;pointer-events:none!important\}/);
  assert.equal(response.body, html);
  assert.deepEqual(response.headers, {'Content-Type':'text/html; charset=utf-8'});
});
test('head insertion skips comments and raw script text; CSP metadata stays first', () => {
  const document = '<!doctype html><html><!-- <head> --><head><!-- </head> --><meta http-equiv="Content-Security-Policy" content="default-src none"><script>const str = "</head>";</script></head><body></body></html>';
  const changed = rewriteWebPage({url:'https://123av.com/'}, {...response, body:document});
  assert.ok(changed.indexOf('qx-webpage-ad-style-v1') > changed.indexOf('</script>'));
  assert.equal(changed.replace(/\n<style id="qx-webpage-ad-style-v1">[\s\S]*?<\/script>\n/, ''), document);
});
test('popup guard blocks only known ad hosts and preserves normal opens', () => {
  let calls=[];
  const win = {open(...args) {calls.push(args); return 'opened';}};
  vm.runInNewContext(popupGuardSource(), {window:win, document:{baseURI:'https://123av.com/'}, URL});
  for (const domain of AD_DOMAINS) {
    assert.equal(win.open('https://'+domain+'/a'), null);
    assert.equal(win.open('https://sub.'+domain+'/b'), null);
  }
  for (const url of ['/help','','https://magsrv.com.evil.invalid/', 'https://unrelated.invalid/', 'https://notmagsrv.com/', 'about:blank', undefined]) {
    assert.equal(win.open(url,'_blank'), 'opened');
  }
  assert.equal(calls.length, 7);
});
test('QX runtime calls done exactly once and fails open', () => {
  const source=fs.readFileSync(path.join(__dirname,'../webpage.js'),'utf8');
  for (const [url, expected] of [['https://123av.com/', true], ['https://unrelated.invalid/', false]]) {
    const results=[];
    vm.runInNewContext(source, {$request:{url},$response:response,$done:result=>results.push(result)});
    assert.equal(results.length,1);
    assert.equal(typeof results[0].body === 'string',expected);
  }
});
test('optional network list matches the allowlist of dedicated ad domains only', () => {
  const list = fs.readFileSync(path.join(__dirname,'../WebPage-ads.list'),'utf8');
  const records=list.split(/\r?\n/).filter(l => l && !l.startsWith('#')).map(l => l.split(','));
  assert.equal(records.length, AD_DOMAINS.length);
  assert.deepEqual(records.map(r=>r[1]),Array.from(AD_DOMAINS));
  assert.ok(records.every(r=>r.length===3&&r[2]==='reject'&&['HOST','HOST-SUFFIX'].includes(r[0])));
});
