/* 线报酷每日签到 · Quantumult X · MIT */
const SITE = "https://new.xianbao.fun";
const CENTER = SITE + "/Ucenter";
const SETUP = CENTER + "?qx_setup=1";
const PLUGIN = SITE + "/zb_users/plugin/mochu_us/";
const KEY = "xianbaoku.qx.checkin.v1"; // Keep existing logins when upgrading.
const CENTER_URL = /^https:\/\/new\.xianbao\.fun\/Ucenter\/?(?:\?qx_setup=1)?$/;
const MESSAGES = {
  login: ["需要登录", "请在 Safari 登录线报酷，再进入用户中心。"],
  challenge: ["网站要求验证", "请在 Safari 中查看网站提示。"],
  denied: ["网站拒绝访问", "请在用户中心查看当前账号状态。"],
  limited: ["请求频率受限", "请稍后再运行任务。"],
  network: ["网络请求失败", "请稍后再运行，QX 会先核对当天记录。"],
  unknown: ["签到结果待确认", "请在用户中心核对当天状态。"],
  csrf: ["签到令牌已失效", "请稍后再运行任务。"],
  disabled: ["网站未开放签到", "请在用户中心查看当前账号的签到状态。"],
  save: ["本机保存失败", "请打开用户中心更新本机记录。"]
};
function notify(title, detail) {
  $notify("线报酷每日签到", title, detail, { "open-url": SETUP });
}
function state() {
  try { return JSON.parse($prefs.valueForKey(KEY)) || {}; }
  catch (_) { return {}; }
}
function save(value) {
  if (!$prefs.setValueForKey(JSON.stringify(value), KEY)) throw new Error("save");
}
function header(headers, name) {
  const key = Object.keys(headers || {}).find(k => k.toLowerCase() === name);
  return key ? String(headers[key]) : "";
}
function loginPair(raw) {
  const cookies = Object.create(null);
  for (const part of String(raw || "").split(";")) {
    const m = /^(username_|token_)([A-Za-z0-9_-]+)=([^\s;,]+)$/.exec(part.trim());
    if (m) cookies[m[1] + m[2]] = m[3];
  }
  for (const key of Object.keys(cookies)) {
    if (!key.startsWith("username_")) continue;
    const token = "token_" + key.slice(9);
    if (cookies[token]) {
      const owner = key + "=" + cookies[key];
      return { owner, cookie: owner + "; " + token + "=" + cookies[token] };
    }
  }
  return null;
}
function capture(req) {
  if (req.method !== "GET" || !CENTER_URL.test(req.url)) return;
  const login = loginPair(header(req.headers, "cookie"));
  if (!login) {
    if (req.url === SETUP) notify(...MESSAGES.login);
    return;
  }
  const prev = state();
  if (prev.owner === login.owner && prev.doneDay) {
    login.doneDay = prev.doneDay;
    if (prev.points) login.points = prev.points;
  }
  if (prev.cookie !== login.cookie || prev.plan || prev.learnUntil) save(login);
  if (req.url === SETUP || prev.cookie !== login.cookie)
    notify("自动签到已就绪", "已保存登录状态，定时任务会自动检查并签到。");
}
async function request(cookie, url, body) {
  const headers = { Cookie: cookie, Referer: CENTER, Accept: "application/json", "Cache-Control": "no-cache" };
  const req = { url, method: body === undefined ? "GET" : "POST", headers,
    opts: { redirection: false, "auto-cookie": false } };
  if (body !== undefined) {
    headers.Origin = SITE;
    headers["X-Requested-With"] = "XMLHttpRequest";
    headers["Content-Type"] = "application/x-www-form-urlencoded; charset=UTF-8";
    req.body = body;
  }
  let res;
  try { res = await $task.fetch(req); } catch (_) { throw new Error("network"); }
  const status = Number(res.statusCode);
  const text = String(res.body || "").trim();
  if (status === 401 || (status >= 300 && status < 400 &&
      /\/login(?:\.html|[/?#]|$)/i.test(header(res.headers, "location")))) throw new Error("login");
  if (status === 429) throw new Error("limited");
  if (text.startsWith("<")) {
    if (/<title[^>]*>[^<]*(?:访问确认|安全验证|浏览器验证)/i.test(text)) throw new Error("challenge");
    if (/<title[^>]*>[^<]*登录/i.test(text)) throw new Error("login");
  }
  if (status === 403) throw new Error("denied");
  if (!(status >= 200 && status < 300)) throw new Error("unknown");
  let json;
  try { json = JSON.parse(text); } catch (_) { throw new Error("unknown"); }
  if (!json || typeof json !== "object") throw new Error("unknown");
  const msg = String(json.msg || "");
  if ([100, 1001].includes(json.code) || /未登录|请先登录|重新登录/.test(msg)) throw new Error("login");
  if (/验证码|人机验证|安全验证|访问确认/.test(msg)) throw new Error("challenge");
  if (/csrf_expired|网页已过期/i.test(msg)) throw new Error("csrf");
  return json;
}
async function getCsrf(cookie) {
  const token = await request(cookie, PLUGIN + "json/csrf.php");
  if (token.code !== 0 || typeof token.data !== "string" || !token.data.trim() ||
      /^0+$/.test(token.data) || token.data.length > 512) throw new Error("unknown");
  return encodeURIComponent(token.data);
}
function pointNumber(value) {
  const s = String(value == null ? "" : value).trim();
  if (!/^\+?\s*(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s)) return null;
  const n = Number(s.replace(/[+,\s]/g, ""));
  return Number.isSafeInteger(n) ? n : null;
}
function ledgerText(value) {
  return String(value == null ? "" : value).replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/gi, " ").trim();
}
async function checkInReward(cookie, csrf, today) {
  const limit = 20;
  for (let page = 1; ; page++) {
    const r = await request(cookie, PLUGIN + "json/List.php?csrfToken=" + csrf,
      "act=LiuShuiList&page=" + page + "&limit=" + limit);
    if (r.code !== 0 || !Array.isArray(r.data)) return null;
    let hasOlder = false;
    for (const row of r.data) {
      if (!row) continue;
      const date = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\s|T|$)/.exec(String(row.Time).trim());
      if (!date) continue;
      const day = date[1] + "-" + date[2].padStart(2, "0") + "-" + date[3].padStart(2, "0");
      if (day < today) hasOlder = true;
      if (day === today && ledgerText(row.Cent) === "每日签到") {
        const reward = pointNumber(ledgerText(row.Act));
        if (reward !== null) return reward;
      }
    }
    if (hasOlder || r.data.length < limit || !(page * limit < Number(r.count))) return null;
  }
}
async function checkIn(cookie, csrf) {
  const board = async () => {
    const r = await request(cookie, PLUGIN + "json/Get.php?csrfToken=" + csrf, "act=IndexBoard");
    if (r.code !== 0 || !r.data || ![0, 1, "0", "1", false, true].includes(r.data.signed))
      throw new Error("unknown");
    return r.data;
  };
  const before = await board();
  if (Number(before.signed) === 1) return { title: "今日已签到", balance: pointNumber(before.giod) };
  if (Number(before.qiandao_on) !== 1) throw new Error("disabled");
  const r = await request(cookie, PLUGIN + "cmd.php?act=qiandao&csrfToken=" + csrf, "");
  if (r.code === 0) return { title: "签到成功", balance: pointNumber(r.giod) };
  // Code 1 is a warning in the UI. Check the board before reporting completion.
  if (r.code === 1) {
    const after = await board();
    if (Number(after.signed) === 1) return { title: "今日已签到", balance: pointNumber(after.giod) };
  }
  throw new Error("unknown");
}
async function daily() {
  const old = state();
  const login = loginPair(old.cookie);
  if (!login || login.owner !== old.owner) throw new Error("login");
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const confirmed = old.doneDay === today;
  let title = "今日已签到";
  const savedPoints = confirmed && old.points ? old.points : {};
  let points = Object.assign({}, savedPoints);
  let csrf;
  if (!confirmed) {
    const run = async () => {
      csrf = await getCsrf(login.cookie);
      return checkIn(login.cookie, csrf);
    };
    let result;
    try { result = await run(); }
    catch (e) {
      if (e.message !== "csrf") throw e;
      result = await run(); // Rechecks the board before a second submission.
    }
    title = result.title;
    if (result.balance !== null) points.balance = result.balance;
  }
  if (points.reward == null) {
    try {
      if (!csrf) csrf = await getCsrf(login.cookie);
      const reward = await checkInReward(login.cookie, csrf, today);
      if (reward !== null) points.reward = reward;
    } catch (_) { /* The sign-in was already confirmed. */ }
  }
  if (!confirmed || points.reward !== savedPoints.reward) {
    const latest = state();
    if (latest.owner === login.owner && (!latest.doneDay || latest.doneDay <= today)) {
      if (latest.doneDay === today) points = Object.assign({}, latest.points, points);
      const record = { owner: latest.owner, cookie: latest.cookie, doneDay: today };
      if (Object.keys(points).length) record.points = points;
      save(record);
    }
  }
  const detail = points.reward == null ? "今日签到积分暂未查到" : "今日签到 +" + points.reward + " 积分";
  notify(title, detail + (points.balance == null ? "" : " · 记录时余额 " + points.balance.toLocaleString("en-US") + " 积分"));
}
function report(error) {
  notify(...(MESSAGES[error.message] || MESSAGES.unknown));
}
if (typeof $request !== "undefined") {
  try { capture($request); } catch (e) { report(e); }
  $done({});
} else {
  daily().catch(report).finally(() => $done());
}
