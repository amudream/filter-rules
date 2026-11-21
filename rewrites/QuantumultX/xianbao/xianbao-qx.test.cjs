const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = name => fs.readFileSync(path.join(__dirname, name), "utf8");
const script = new vm.Script(read("xianbao-qx.js"));
const config = read("xianbao-qx.conf");
const site = "https://new.xianbao.fun";
const center = site + "/Ucenter";
const cookie = "username_abc12345=demo; token_abc12345=fake; analytics=ignore-me";
const setup = { method: "GET", url: center + "?qx_setup=1", headers: { Cookie: cookie } };
const response = (msg, statusCode = 200) => ({ body: JSON.stringify({ msg }), statusCode });
const form = {
  method: "POST", url: site + "/ajax.php?mod=user", body: "act=checkin",
  headers: { Cookie: cookie, Referer: center, "Content-Type": "application/x-www-form-urlencoded",
    "X-Requested-With": "XMLHttpRequest" }
};
const get = { method: "GET", url: site + "/user/sign.php?_=1234567890123",
  headers: { Cookie: cookie, Referer: center } };

function device() {
  const env = { value: null, notices: [], requests: [], now: Date.UTC(2026, 9, 30, 1) };
  env.run = async function (req, res, reply) {
    const ctx = {
      $prefs: { valueForKey: () => env.value, setValueForKey(v) { env.value = v; return true; } },
      $notify: (...args) => env.notices.push(args),
      $task: { async fetch(out) {
        env.requests.push(out);
        if (reply instanceof Error) throw reply;
        return reply;
      } },
      Date: class extends Date { static now() { return env.now; } }
    };
    if (req) ctx.$request = req;
    if (res) ctx.$response = res;
    let count = 0;
    const completed = new Promise(resolve => { ctx.$done = () => { count++; resolve(); }; });
    const before = env.notices.length;
    script.runInNewContext(ctx);
    await completed;
    assert.equal(count, 1);
    if (env.notices.length > before) return env.notices.at(-1)[1];
  };
  return env;
}

// Match the actual profile rules, including QX's method + CRLF header string.
function hooks(req) {
  const raw = [req.method + " / HTTP/1.1", ...Object.entries(req.headers)
    .map(([k,v]) => k + ": " + v), ""].join("\r\n");
  return config.split("\n").filter(s => s.startsWith("^")).flatMap(s => {
    const [url, header, kind, hook, file] = s.split(" ");
    assert.equal(kind, "url-and-header");
    assert.equal(file, "xianbao-qx.js");
    const insensitive = header.startsWith("(?i)");
    const re = new RegExp(insensitive ? header.slice(4) : header, insensitive ? "i" : "");
    return new RegExp(url).test(req.url) && re.test(raw) ? [hook] : [];
  });
}

test("config routes setup, GET, empty POST, and POST bodies to the intended hooks", () => {
  assert.deepEqual(hooks(setup), ["script-request-header"]);
  assert.deepEqual(hooks(get), ["script-response-body"]);
  assert.deepEqual(hooks(form), ["script-request-body"]);
  assert.deepEqual(hooks({ ...form, headers: { ...form.headers, "Content-Length": "0" } }), ["script-response-body"]);
  assert.deepEqual(hooks({ ...get, method: "POST" }), ["script-response-body"]);
  assert.deepEqual(hooks({ ...form, headers: { referer: center + "?qx_setup=1", "content-length": "12" } }), ["script-request-body"]);
  assert.deepEqual(hooks({ ...form, headers: { Referer: site + "/login.html" } }), []);
  assert.deepEqual(hooks({ ...form, url: site + ".example/sign" }), []);
  assert.deepEqual(hooks({ ...get, url: site + "/assets/site.js?v=1" }), []);
  assert.match(config, /^0 9 \* \* \* xianbao-qx\.js,/m);
});

test("form learning, same-origin daily sign-in, and same-day deduplication", async () => {
  const d = device();
  assert.equal(await d.run(), "尚未取得登录状态");
  assert.equal(await d.run(setup), "已取得登录状态");
  assert.equal(await d.run(), "尚未记录签到请求");
  assert.equal(await d.run(form), "已记录签到请求");
  assert.equal(await d.run(null, null, response("签到成功，获得 20 积分")), "签到成功");
  const req = d.requests[0];
  assert.equal(req.url, form.url);
  assert.equal(req.method, "POST");
  assert.equal(req.body, form.body);
  assert.equal(req.headers.Cookie, cookie.split("; analytics")[0]);
  assert.equal(req.opts.redirection, false);
  assert.equal(req.opts["auto-cookie"], false);
  assert.equal(req.headers["Content-Type"], form.headers["Content-Type"]);
  assert.equal(req.headers["X-Requested-With"], "XMLHttpRequest");
  assert.equal(await d.run(), "今日已签到");
  assert.equal(d.requests.length, 1);
  d.now = Date.UTC(2026, 9, 30, 16); // Shanghai midnight
  assert.equal(await d.run(null, null, response("今日已经签到过了")), "今日已签到");
  assert.equal(d.requests.length, 2);
  assert.ok(!d.value.includes("analytics") && !JSON.stringify(d.notices).includes("fake"));
});

test("GET and empty POST learn from an explicit website receipt", async () => {
  for (const method of ["GET", "POST"]) {
    const d = device();
    await d.run(setup);
    const req = { ...get, method };
    await d.run(req, response("OK"));
    assert.equal(await d.run(), "尚未记录签到请求");
    assert.equal(await d.run(req, response("签到成功！")), "已记录签到请求");
    assert.equal(await d.run(), "今日已签到");
    assert.equal(d.requests.length, 0);
    d.now += 86400000;
    await d.run(null, null, response("今日已签到"));
    assert.equal(d.requests[0].url, site + "/user/sign.php");
    assert.equal(d.requests[0].method, method);
    assert.equal(d.requests[0].body, undefined);
  }
});

test("re-login updates the token, a different account needs its own setup", async () => {
  const d = device();
  await d.run(setup);
  await d.run({ ...form, body: '{"action":"dailySign"}',
    headers: { ...form.headers, "Content-Type": "application/json; charset=utf-8" } });
  const visit = cookieValue => ({ ...setup, url: center, headers: { Cookie: cookieValue } });
  assert.equal(await d.run(visit(cookie.replace("fake", "renewed"))), "登录状态已更新");
  await d.run(null, null, response("今天已签到"));
  assert.match(d.requests[0].headers.Cookie, /renewed/);
  assert.equal(d.requests[0].body, '{"action":"dailySign"}');
  assert.equal(await d.run(visit(cookie.replace("demo", "someone"))), "已取得登录状态");
  assert.equal(await d.run(), "尚未记录签到请求");
});

test("unrelated requests, secrets, and out-of-window requests never become a task", async () => {
  const d = device();
  await d.run(setup);
  for (const req of [
    { ...form, url: site + "/login" }, { ...form, url: site + "/../sign.php" },
    { ...form, url: site + ".example/sign" }, { ...form, url: site + "//other.test/sign" },
    { ...form, body: "act=checkin&token=private" }, { ...form, body: "act=checkin&act=buy" },
    { ...form, body: "act=signin" }, { ...form, body: "act=getSignStatus" },
    { ...form, headers: { ...form.headers, Referer: site + "/login.html" } },
    { ...form, headers: { ...form.headers, "X-CSRF-Token": "private" } },
    { ...form, headers: { ...form.headers, Cookie: cookie.replace("demo", "someone") } }
  ]) await d.run(req);
  d.now += 300001;
  await d.run(form);
  assert.equal(await d.run(), "尚未记录签到请求");
  assert.ok(!d.value.includes("private"));
  assert.equal(d.requests.length, 0);
});

test("expired sessions, verification, errors and HTML never mark the day complete", async () => {
  const d = device();
  await d.run(setup);
  await d.run(form);
  for (const [reply, label] of [
    [response("请先登录"), "登录已过期"],
    [{ statusCode: 302, headers: { Location: "/login.html" } }, "登录已过期"],
    [response("今日已签到", 500), "签到请求失败"], [response("签到成功", 403), "网站拒绝访问"],
    [response("", 429), "网站限制了请求频率"], [response("请完成安全验证"), "网站要求验证"],
    [{ statusCode: 200, body: "<html><title>访问确认 - 线报酷</title>" }, "网站要求验证"],
    [{ statusCode: 200, body: "<html>签到成功</html>" }, "签到结果待确认"],
    [{ statusCode: 200, body: '{"success":true}' }, "签到结果待确认"],
    [{ statusCode: 200, body: '{"code":500,"msg":"签到成功"}' }, "签到未完成"],
    [response("已签到用户列表"), "签到结果待确认"], [response("签到失败"), "签到未完成"],
    [new Error("network"), "网络请求失败"]
  ]) {
    assert.equal(await d.run(null, null, reply), label);
    assert.equal(JSON.parse(d.value).doneDay, undefined);
  }
});
