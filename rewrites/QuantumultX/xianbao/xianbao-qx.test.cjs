const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = new vm.Script(fs.readFileSync(path.join(__dirname, "xianbao-qx.js"), "utf8"));
const base = "https://new.xianbao.fun/zb_users/plugin/mochu_us/";
const center = "https://new.xianbao.fun/Ucenter?qx_setup=1";
const setup = { method: "GET", url: center, headers: { Cookie: "username_demo=one; token_demo=fake; analytics=test" } };
const initial = { owner: "username_demo=one", cookie: "username_demo=one; token_demo=fake" };
const json = obj => ({ statusCode: 200, body: JSON.stringify(obj) });
const csrf = json({ code: 0, data: "test-temporary-token" });
const board = (signed, qiandao_on = 1) => json({ code: 0, data: { signed, qiandao_on } });
function device(saved = initial) {
  const env = { value: JSON.stringify(saved), requests: [], notices: [], now: Date.UTC(2026,10,21,1) };
  env.run = async (replies = [], req) => {
    let done;
    const finished = new Promise(r => { done = r; });
    const context = { $prefs: { valueForKey: () => env.value, setValueForKey(s) { env.value = s; return true; } },
      $notify: (_, m) => env.notices.push(m), $done: done,
      $task: { async fetch(out) {
        env.requests.push(out);
        const r = replies.shift();
        if (!r || r instanceof Error) throw new Error("network");
        return r;
      } }, Date: class extends Date { static now() { return env.now; } }
    };
    if (req) context.$request = req;
    script.runInNewContext(context);
    await finished;
    return env.notices.at(-1);
  };
  return env;
}
test("one user-center capture enables sign-in without learning", async () => {
  const d = device({});
  assert.equal(await d.run(), "需要登录");
  assert.equal(await d.run([], setup), "自动签到已就绪");
  assert.deepEqual(JSON.parse(d.value), initial);
  assert.equal(await d.run([csrf, board(0), json({ code: 0 })]), "签到成功");
  assert.equal(d.requests.length, 3);
  assert.deepEqual(d.requests.map(r => [r.method, r.url, r.body]), [
    ["GET", base + "json/csrf.php", undefined],
    ["POST", base + "json/Get.php?csrfToken=test-temporary-token", "act=IndexBoard"],
    ["POST", base + "cmd.php?act=qiandao&csrfToken=test-temporary-token", ""]
  ]);
  for (const r of d.requests) {
    assert.equal(r.headers.Cookie, initial.cookie);
    assert.equal(r.opts.redirection, false);
    assert.equal(r.opts["auto-cookie"], false);
  }
  assert.ok(!d.value.includes("temporary-token"));
  assert.equal(await d.run(), "今日已签到");
  assert.equal(d.requests.length, 3);
  d.now += 86400000;
  assert.equal(await d.run([csrf, board(1)]), "今日已签到");
  assert.equal(d.requests.length, 5);
});
test("already signed on website uses status only and migrates old setup", async () => {
  const d = device({ ...initial, learnUntil:123, plan:{path:"/obsolete"} });
  assert.equal(await d.run([csrf, board("1")]), "今日已签到");
  assert.equal(d.requests.length,2);
  assert.deepEqual(JSON.parse(d.value), { ...initial, doneDay:"2026-11-21" });
});
test("changed account gets independent daily status", async () => {
  const d = device({ ...initial, doneDay:"2026-11-21" });
  await d.run([], { ...setup, headers: { Cookie:"username_demo=two; token_demo=another" } });
  assert.equal(JSON.parse(d.value).doneDay,undefined);
  assert.equal(await d.run([csrf,board(0),json({code:0})]),"签到成功");
});
test("warning requires independent board confirmation", async () => {
  for (const signed of [0,1]) {
    const d=device();
    const label=await d.run([csrf,board(0),json({code:1}),board(signed)]);
    assert.equal(label,signed ? "今日已签到":"签到结果待确认");
    assert.equal(Boolean(JSON.parse(d.value).doneDay),Boolean(signed));
  }
});
test("expired CSRF refreshes once and rechecks status before submission", async () => {
  const expired=json({code:-1,msg:"csrf_expired"});
  const d=device();
  assert.equal(await d.run([csrf,board(0),expired,csrf,board(1)]),"今日已签到");
  assert.equal(d.requests.filter(r=>r.url.includes("act=qiandao")).length,1);
  const e=device();
  assert.equal(await e.run([csrf,expired,csrf,expired]),"签到令牌已失效");
  assert.equal(e.requests.length,4);
});
test("login, challenges, malformed replies, disabled sign-in and timeouts stop safely", async () => {
  for (const [replies,result] of [
    [[{statusCode:302,headers:{Location:"/login.html"}}],"需要登录"],
    [[json({code:1001})],"需要登录"], [[{statusCode:403}],"网站拒绝访问"],
    [[{statusCode:429}],"请求频率受限"],
    [[{statusCode:200,body:"<html><title>访问确认 - 线报酷</title></html>"}],"网站要求验证"],
    [[json({code:0,data:"0000000000"})],"签到结果待确认"],
    [[csrf,json({code:0,data:{}})],"签到结果待确认"],
    [[csrf,board(0,0)],"网站未开放签到"], [[csrf,board(0),new Error()],"网络请求失败"]
  ]) {
    const d=device();
    assert.equal(await d.run(replies),result);
    assert.equal(JSON.parse(d.value).doneDay,undefined);
  }
});
test("profile only rewrites the user center and schedules the daily task", () => {
  const lines=fs.readFileSync(path.join(__dirname,"xianbao-qx.conf"),"utf8").split("\n");
  const rules=lines.filter(l=>l.startsWith("^"));
  assert.equal(rules.length,1);
  const re=new RegExp(rules[0].split(" ")[0]);
  assert.ok(re.test(center) && !re.test(base+"cmd.php") && !re.test("https://new.xianbao.fun/login.html"));
  assert.ok(lines.includes("0 9 * * * xianbao-qx.js, tag=线报酷每日签到, enabled=true"));
});
