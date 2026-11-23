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
const signRow = { Time: "2026/11/21 09:00:02", Cent: "每日签到", Act: "<b>+41</b>" };
const ledger = (rows = [signRow], count = rows.length) => json({ code: 0, data: rows, count });
function device(saved = initial) {
  const env = { value: JSON.stringify(saved), requests: [], notices: [], now: Date.UTC(2026,10,21,1) };
  env.run = async (replies = [], req) => {
    let done;
    const finished = new Promise(r => { done = r; });
    const context = { $prefs: { valueForKey: () => env.value, setValueForKey(s) { env.value = s; return true; } },
      $notify: (_, title, detail) => { env.notices.push(title); env.detail = detail; }, $done: done,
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
  assert.equal(await d.run([csrf, board(0), json({ code: 0, giod: "2,995" }), ledger()]), "签到成功");
  assert.equal(d.detail, "今日签到 +41 积分 · 记录时余额 2,995 积分");
  assert.deepEqual(d.requests.map(r => [r.method, r.url, r.body]), [
    ["GET", base + "json/csrf.php", undefined],
    ["POST", base + "json/Get.php?csrfToken=test-temporary-token", "act=IndexBoard"],
    ["POST", base + "cmd.php?act=qiandao&csrfToken=test-temporary-token", ""],
    ["POST", base + "json/List.php?csrfToken=test-temporary-token", "act=LiuShuiList&page=1&limit=20"]
  ]);
  for (const r of d.requests) {
    assert.equal(r.headers.Cookie, initial.cookie);
    assert.equal(r.opts.redirection, false);
    assert.equal(r.opts["auto-cookie"], false);
  }
  assert.ok(!d.value.includes("temporary-token"));
  assert.equal(await d.run(), "今日已签到");
  assert.equal(d.detail, "今日签到 +41 积分 · 记录时余额 2,995 积分");
  assert.equal(d.requests.length, 4);
  d.now += 86400000;
  assert.equal(await d.run([csrf, board(1), ledger()]), "今日已签到");
  assert.equal(d.detail, "今日签到积分暂未查到");
  assert.equal(d.requests.length, 7);
});
test("already signed on website uses status only and migrates old setup", async () => {
  const d = device({ ...initial, learnUntil:123, plan:{path:"/obsolete"} });
  assert.equal(await d.run([csrf, board("1"), ledger([])]), "今日已签到");
  assert.equal(d.requests.length,3);
  assert.deepEqual(JSON.parse(d.value), { ...initial, doneDay:"2026-11-21" });
});
test("old confirmed day reads only its points ledger, then keeps reward across a cookie refresh", async () => {
  const d = device({ ...initial, doneDay: "2026-11-21" });
  const other = { ...signRow, Cent: "其他收入", Act: "+123" };
  const yesterday = { ...signRow, Time: "2026-11-20 20:20:20", Act: "+99" };
  assert.equal(await d.run([csrf, ledger([other, yesterday, signRow])]), "今日已签到");
  assert.equal(d.detail, "今日签到 +41 积分");
  assert.deepEqual(d.requests.map(r => r.body), [undefined, "act=LiuShuiList&page=1&limit=20"]);
  await d.run([], { ...setup, headers: { Cookie: "username_demo=one; token_demo=refreshed" } });
  assert.equal(await d.run(), "今日已签到");
  assert.equal(d.detail, "今日签到 +41 积分");
  assert.equal(d.requests.length, 2);
});
test("a missing points entry or a ledger failure never changes a completed sign-in", async () => {
  const d = device();
  assert.equal(await d.run([csrf, board(0), json({ code: 0, giod: 0 }), new Error()]), "签到成功");
  assert.equal(d.detail, "今日签到积分暂未查到 · 记录时余额 0 积分");
  assert.equal(await d.run([csrf, ledger([{ ...signRow, Act: "-12" }])]), "今日已签到");
  assert.equal(await d.run([csrf, ledger()]), "今日已签到");
  assert.equal(await d.run(), "今日已签到");
  assert.equal(d.detail, "今日签到 +41 积分 · 记录时余额 0 积分");
  assert.equal(d.requests.filter(r => r.url.includes("act=qiandao")).length, 1);
  assert.equal(d.requests.length, 8);
});
test("a confirmed website sign-in finds its reward on the next ledger page", async () => {
  const d = device();
  const status = json({ code: 0, data: { signed: 1, giod: 345 } });
  const unrelated = Array(20).fill({ ...signRow, Cent: "充值" });
  assert.equal(await d.run([csrf, status, ledger(unrelated, 21), ledger()]), "今日已签到");
  assert.equal(d.detail, "今日签到 +41 积分 · 记录时余额 345 积分");
  assert.equal(d.requests.at(-1).body, "act=LiuShuiList&page=2&limit=20");
});
test("changed account gets independent daily status", async () => {
  const d = device({ ...initial, doneDay:"2026-11-21", points: { reward: 50 } });
  await d.run([], { ...setup, headers: { Cookie:"username_demo=two; token_demo=another" } });
  assert.equal(JSON.parse(d.value).doneDay,undefined);
  assert.equal(JSON.parse(d.value).points,undefined);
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
