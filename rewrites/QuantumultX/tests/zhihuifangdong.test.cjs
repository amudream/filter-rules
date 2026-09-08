"use strict";
// Run: node rewrites/QuantumultX/tests/zhihuifangdong.test.cjs [private-capture.har]
// The optional HAR stays local. Never commit a capture or generated raw fixtures.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const script = new vm.Script(fs.readFileSync(path.join(root, "scripts/zhihuifangdong_remove_ads.js"), "utf8"));
const snippet = fs.readFileSync(path.join(root, "ZhiHuiFangDong_remove_ads.snippet"), "utf8");
const ruleLine = snippet.split(/\r?\n/).find(line => line.startsWith("^https:"));
assert.ok(ruleLine && ruleLine.includes(" url script-response-body "));
const rule = new RegExp(ruleLine.split(" url ")[0]);
const hostLines = fs.readFileSync(path.join(root, "ZhiHuiFangDong_ad_sdk.list"), "utf8")
  .split(/\r?\n/).filter(line => line.startsWith("host,"));
const blocked = new Set(hostLines.map(line => {
  assert.match(line, /^host, [a-z0-9.-]+, reject$/);
  return line.split(",")[1].trim();
}));
assert.equal(blocked.size, hostLines.length);
const base = "https://api.zhihuifangdong.net";
const ads = ["/core/adWhitelist/showAds", "/core/app/activity/appOpenAds", "/core/app/activity/bannerPicMore"];
let cases = 0;
function run(url, body, statusCode = 200, method = "GET") {
  let output;
  let calls = 0;
  script.runInNewContext({
    $request: {url, method},
    $response: {statusCode, body},
    $done(value) { calls++; output = JSON.parse(JSON.stringify(value)); }
  }, {timeout: 1000});
  assert.equal(calls, 1);
  assert.ok(output && typeof output === "object");
  assert.ok(Object.keys(output).every(key => key === "body"));
  cases++;
  return output;
}
function wrap(data, extra = {}) {return JSON.stringify({success: true, message: "OK", data, ...extra});}
function noChange(url, body, status = 200, method = "GET") {
  assert.deepEqual(run(url, body, status, method), {});
}
assert.deepEqual(JSON.parse(run(base + ads[0], wrap(true, {keep: 1})).body),
  {success: true, message: "OK", data: false, keep: 1});
assert.deepEqual(JSON.parse(run(base + ads[1], wrap({isAds: true, keep: 1})).body).data,
  {isAds: false, keep: 1});
assert.deepEqual(JSON.parse(run(base + ads[2], wrap([{id: "synthetic"}])).body).data, []);
assert.equal(JSON.parse(run(base + ads[0] + "?test=1", wrap(true)).body).data, false);
noChange(base + ads[0], wrap(false));
noChange(base + ads[1], wrap({isAds: false}));
noChange(base + ads[2], wrap([]));
for (const endpoint of ads) {
  for (const body of ["", "not-json", "null", "[]", "42", "{}", wrap(null), wrap("true"), JSON.stringify({success: false, data: true})]) {
    noChange(base + endpoint, body);
  }
  for (const status of [0, 301, 401, 403, 500]) noChange(base + endpoint, wrap(true), status);
  noChange(base + endpoint, wrap(true), 200, "POST");
  for (const badUrl of [base + endpoint + "Extra", base + endpoint + "/child",
    "https://api.zhihuifangdong.net.evil.invalid" + endpoint,
    "https://other.invalid" + endpoint, "http://api.zhihuifangdong.net" + endpoint]) {
    assert.equal(rule.test(badUrl), false);
    noChange(badUrl, wrap(true));
  }
}
noChange(base + ads[0], wrap({showAds: true}));
noChange(base + ads[1], wrap(true));
noChange(base + ads[2], wrap({records: []}));
for (const endpoint of ["/core/app/user/info", "/core/app/user/walletDetailTl",
  "/core/app/bindCard/myCardTotal", "/core/app/activity/queryVersionInfo",
  "/core/app/activity/platformPic", "/core/app/activity/clickPic", "/core/app/activity/clickPicMore",
  "/core/app/house/meterIndexList", "/core/wholeHouse/list", "/netty/app/doorlock/getDoorLockStatusCount"]) {
  assert.equal(rule.test(base + endpoint), false);
  noChange(base + endpoint, wrap(true));
}
for (const host of ["api.zhihuifangdong.net", "sw-file.oss-cn-hangzhou.aliyuncs.com",
  "szminorshort.weixin.qq.com", "sdk-open-phone.getui.com", "api.next.bspapp.com",
  "gac1.dcloud.net.cn", "mssdk.volces.com"]) assert.equal(blocked.has(host), false);
let capture = null;
if (process.argv[2]) {
  const entries = JSON.parse(fs.readFileSync(process.argv[2], "utf8")).log.entries;
  let targeted = 0, changed = 0, businessPassed = 0, sdkMatches = 0;
  const presentHosts = new Set();
  for (const entry of entries) {
    const url = entry.request.url;
    const u = new URL(url);
    presentHosts.add(u.hostname);
    const content = entry.response.content || {};
    const body = content.encoding === "base64"
      ? Buffer.from(content.text || "", "base64").toString("utf8") : (content.text || "");
    const output = run(url, body, entry.response.status, entry.request.method);
    if (rule.test(url)) {
      targeted++;
      assert.ok(ads.includes(u.pathname));
      const final = JSON.parse(output.body === undefined ? body : output.body);
      assert.equal(final.success, true);
      if (u.pathname === ads[0]) assert.equal(final.data, false);
      if (u.pathname === ads[1]) assert.equal(final.data.isAds, false);
      if (u.pathname === ads[2]) assert.deepEqual(final.data, []);
      if (output.body !== undefined) changed++;
      noChange(url, JSON.stringify(final), entry.response.status, entry.request.method);
    } else {
      assert.deepEqual(output, {});
      if (u.hostname === "api.zhihuifangdong.net") businessPassed++;
    }
    if (blocked.has(u.hostname)) sdkMatches++;
  }
  for (const host of blocked) assert.ok(presentHosts.has(host), "List contains an unobserved host");
  capture = {entries: entries.length, targeted, changed, businessPassed, sdkMatches};
}
console.log(JSON.stringify({passed: true, scriptCases: cases, sdkHosts: blocked.size, capture}, null, 2));
