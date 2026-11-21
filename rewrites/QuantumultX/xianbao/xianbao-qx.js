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
  if (prev.owner === login.owner && prev.doneDay) login.doneDay = prev.doneDay;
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
async function runWithToken(login) {
  // The same three calls as the site's user center: session token, IndexBoard, qiandao.
  const token = await request(login.cookie, PLUGIN + "json/csrf.php");
  if (token.code !== 0 || typeof token.data !== "string" || !token.data.trim() ||
      /^0+$/.test(token.data) || token.data.length > 512) throw new Error("unknown");
  const csrf = encodeURIComponent(token.data);
  const board = async () => {
    const r = await request(login.cookie, PLUGIN + "json/Get.php?csrfToken=" + csrf, "act=IndexBoard");
    if (r.code !== 0 || !r.data || ![0, 1, "0", "1", false, true].includes(r.data.signed))
      throw new Error("unknown");
    return r.data;
  };
  const before = await board();
  if (Number(before.signed) === 1) return "今日已签到";
  if (Number(before.qiandao_on) !== 1) throw new Error("disabled");
  const r = await request(login.cookie, PLUGIN + "cmd.php?act=qiandao&csrfToken=" + csrf, "");
  if (r.code === 0) return "签到成功";
  // Code 1 is a warning in the UI. Check the board before reporting completion.
  if (r.code === 1 && Number((await board()).signed) === 1) return "今日已签到";
  throw new Error("unknown");
}
async function daily() {
  const old = state();
  const login = loginPair(old.cookie);
  if (!login || login.owner !== old.owner) throw new Error("login");
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  if (old.doneDay === today) return notify("今日已签到", "本机已有网站确认的当天记录。");
  let result;
  try { result = await runWithToken(login); }
  catch (e) {
    if (e.message !== "csrf") throw e;
    result = await runWithToken(login); // Rechecks the board before a second submission.
  }
  const latest = state();
  if (latest.owner === login.owner) save({ owner: latest.owner, cookie: latest.cookie, doneDay: today });
  notify(result, "线报酷已确认。");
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
