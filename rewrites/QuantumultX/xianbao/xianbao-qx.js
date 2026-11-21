/* 线报酷 · Quantumult X | MIT */
const SITE = "https://new.xianbao.fun";
const CENTER = SITE + "/Ucenter";
const KEY = "xianbaoku.qx.checkin.v1";
const TITLE = "线报酷每日签到";
const SETUP = CENTER + "?qx_setup=1";
const CENTER_URL = /^https:\/\/new\.xianbao\.fun\/Ucenter\/?(?:\?qx_setup=1)?$/;
const SIGN = /^(?:(?:user|member|daily|do)[_-]?)?(?:sign|check[_-]?in|qiandao|daka|签到)$/i;
const ACTION_KEY = /^(?:a|act|action|op|do|cmd|method|function|func|type|route|r|api|m|mod)$/i;
const CONTEXT_KEY = /^(?:c|controller|module|plugin|name)$/i;
const DISALLOWED = /login|logout|sign[_-]?(?:out|up)|register|oauth|captcha|password|delete|remove|recharge|redeem|exchange|payment|purchase/i;

function notify(title, detail) {
  $notify(TITLE, title, detail, { "open-url": SETUP });
}

function header(headers, name) {
  const key = Object.keys(headers || {}).find(k => k.toLowerCase() === name);
  return key ? String(headers[key]) : "";
}

function state() {
  try { return JSON.parse($prefs.valueForKey(KEY)) || {}; }
  catch (_) { return {}; }
}

function save(value) {
  if ($prefs.setValueForKey(JSON.stringify(value), KEY)) return true;
  notify("本机保存失败", "请检查 Quantumult X 的存储后重新打开用户中心。");
  return false;
}

// 线报酷官方扩展以这两个同后缀的 Cookie 识别登录账号。
function loginPair(raw) {
  const cookies = Object.create(null);
  for (const part of raw.split(";")) {
    const match = /^(username_|token_)([A-Za-z0-9_-]+)=([^\s;,]+)$/.exec(part.trim());
    if (match) cookies[match[1] + match[2]] = match[3];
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

function visitCenter(request) {
  const login = loginPair(header(request.headers, "cookie"));
  if (!login) {
    if (request.url === SETUP) notify("尚未取得登录状态", "请先登录，再打开用户中心。");
    return;
  }
  const old = state();
  const sameAccount = old.owner === login.owner;
  const next = Object.assign({}, sameAccount ? old : {}, login);
  const setup = request.url === SETUP || !next.plan;
  if (setup) next.learnUntil = Date.now() + 5 * 60 * 1000;
  if (!save(next)) return;
  if (setup && (request.url === SETUP || !sameAccount || !(old.learnUntil > Date.now()))) {
    notify("已取得登录状态", "请在 5 分钟内点击本页的「签到」。");
  } else if (old.cookie !== login.cookie) {
    notify("登录状态已更新", "下次签到将使用本次登录。");
  }
}

function formPairs(text) {
  if (!text) return [];
  return text.split("&").map(part => {
    const at = part.indexOf("=");
    const decode = s => decodeURIComponent(s.replace(/\+/g, " "));
    if (at < 1) throw new Error("field");
    return [decode(part.slice(0, at)), decode(part.slice(at + 1))];
  });
}

function lastPart(route) {
  return route.split("/").pop().replace(/\.(?:php|html?|aspx?)$/i, "");
}

// Only static routing fields are reusable. A timestamp used solely for GET cache
// busting may be removed. Account IDs, form secrets and arbitrary payloads stay out.
function checkPlan(input) {
  if (!input || !["GET", "POST"].includes(input.method)) return null;
  const loc = /^\/([a-z0-9_./-]+)(?:\?([^#\s]*))?$/i.exec(input.path || "");
  if (!loc || /(?:^|\/)\.{1,2}(?:\/|$)|\/\//.test(input.path) ||
      loc[1].startsWith("/") || DISALLOWED.test(loc[1])) return null;
  const query = formPairs(loc[2]).filter(([k,v]) => !(k === "_" && /^\d{10,13}$/.test(v)));
  let payload = [];
  let body = input.body || "";
  const mime = input.mime || "";
  if (body) {
    if (input.method !== "POST" || typeof body !== "string" || body.length > 2048) return null;
    if (mime === "application/json") {
      const obj = JSON.parse(body);
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
      payload = Object.entries(obj);
      body = JSON.stringify(obj);
    } else if (mime === "application/x-www-form-urlencoded") payload = formPairs(body);
    else return null;
  }
  const fields = [...query, ...payload];
  const seen = new Set();
  // Some sites call both login and daily check-in "signIn". Accept this spelling
  // only after the manual request received an explicit check-in success message.
  const signAction = s => SIGN.test(s) || (input.confirmed === true && /^sign[_-]?in$/i.test(s));
  if (/sign[_-]?in/i.test(loc[1]) && !signAction(lastPart(loc[1]))) return null;
  let isSign = signAction(lastPart(loc[1]));
  for (const [key, value] of fields) {
    const normalized = key.toLowerCase();
    if (seen.has(normalized) || !(ACTION_KEY.test(key) || CONTEXT_KEY.test(key)) ||
        typeof value !== "string" || !/^[\w/-]{1,80}$|^签到$/.test(value) ||
        DISALLOWED.test(value)) return null;
    seen.add(normalized);
    // Common PHP dispatchers combine a module/controller with an action.
    if (ACTION_KEY.test(key) && signAction(lastPart(value))) isSign = true;
    else if (!/^(?:user|member|ucenter|usercenter|index|api|ajax|plugin|laycenter|home)$/i.test(value)) return null;
  }
  if (!isSign) return null;
  const qs = query.map(([k,v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v)).join("&");
  return { method: input.method, path: "/" + loc[1] + (qs ? "?" + qs : ""),
    mime: body ? mime : "", body, ajax: input.ajax === true, confirmed: input.confirmed === true };
}

function classify(response) {
  const status = Number(response.statusCode);
  const body = String(response.body || "").trim();
  const login = /未登[录陆]|请.{0,4}登[录陆]|重新登[录陆]|登[录陆].{0,4}(?:失效|过期)/;
  if (status === 401 || (status >= 300 && status < 400 &&
      /\/login(?:\.html|[/?#]|$)/i.test(header(response.headers, "location")))) return "expired";
  if (status === 429) return "limited";
  if (/^\s*</.test(body)) {
    if (/<title[^>]*>[^<]*(?:访问确认|安全验证|浏览器验证)/i.test(body)) return "challenge";
    if (/<title[^>]*>[^<]*(?:用户登录|登录\s*[-|])/i.test(body)) return "expired";
  }
  if (status === 403) return "denied";
  if (!(status >= 200 && status < 300)) return "http";
  if (!body || body.startsWith("<")) return "unknown";
  let msg = body;
  let negative = false;
  try {
    const json = JSON.parse(body);
    if (typeof json !== "string") {
      if (!json || typeof json !== "object" || Array.isArray(json)) return "unknown";
      msg = [json.msg, json.message, json.error, json.data && json.data.msg,
        json.data && json.data.message, json.data].find(s => typeof s === "string" && s.trim()) || "";
      negative = json.success === false || json.status === false || Boolean(json.error) ||
        Number(json.code) < 0 || Number(json.code) >= 400;
    } else msg = json;
  } catch (_) {
    if (/^[{\[]/.test(body) || body.length > 180) return "unknown";
  }
  if (login.test(msg)) return "expired";
  if (/验证码|人机验证|浏览器验证|安全验证|访问确认/.test(msg)) return "challenge";
  if (/失败|错误|未签到|尚未|未能|无法|不成功|并未|未完成|无效|异常/.test(msg)) return "failed";
  if (/^(?:[你您]\s*)?(?:(?:今天|今日|本日)\s*)?(?:已(?:经)?签(?:到|过到)(?:过了?|了)?|请勿重复签到|不能重复签到|重复签到)(?:$|[\s，,。.!！：:~～])/.test(msg.trim())) return "already";
  if (negative) return "failed";
  if (/^(?:(?:恭喜[你您]?|[你您]|今日|今天)[，,！!\s]*)*(?:每日)?签到成功(?:$|[\s，,。.!！：:~～]|获得|获取)/.test(msg.trim())) return "success";
  return "unknown";
}

function day() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

function learn(request, response) {
  const stored = state();
  if (!(stored.learnUntil > Date.now()) || !request.url.startsWith(SITE + "/") ||
      !/^https:\/\/new\.xianbao\.fun\/Ucenter(?:[/?#]|$)/.test(header(request.headers, "referer"))) return;
  const login = loginPair(header(request.headers, "cookie"));
  if (!login || login.owner !== stored.owner) return;
  if (Object.keys(request.headers || {}).some(k => /^(?:authorization|.*csrf.*|.*xsrf.*)$/i.test(k))) return;
  const mime = header(request.headers, "content-type").split(";")[0].trim().toLowerCase();
  const result = response && classify(response);
  if (response && result !== "success" && result !== "already") return;
  if (!response && (request.method !== "POST" || !request.body)) return;
  const plan = checkPlan({ method: request.method, path: request.url.slice(SITE.length),
    body: request.body || "", mime, confirmed: result === "success",
    ajax: header(request.headers, "x-requested-with") === "XMLHttpRequest" });
  if (!plan) return;
  const next = Object.assign({}, stored, login, { plan, learnUntil: 0 });
  if (response) next.doneDay = day();
  if (save(next)) notify("已记录签到请求", response ? "网站已确认今天的签到。" : "可在 QX 中手动运行一次，核对网站回复。");
}

async function daily() {
  const stored = state();
  if (!stored.cookie) return notify("尚未取得登录状态", "请在 Safari 登录线报酷并进入用户中心。");
  if (!stored.plan) return notify("尚未记录签到请求", "点此打开用户中心，手动签到一次。");
  const plan = checkPlan(stored.plan);
  const login = loginPair(stored.cookie);
  if (!plan || !login || login.owner !== stored.owner) return notify("需要重新设置", "请重新登录并在用户中心手动签到。");
  const today = day();
  if (stored.doneDay === today) return notify("今日已签到", "本机已有网站确认的签到记录。");
  const headers = { Cookie: login.cookie, Referer: CENTER, Accept: "application/json, text/plain, */*" };
  const request = { method: plan.method, url: SITE + plan.path, headers,
    opts: { redirection: false, "auto-cookie": false } };
  if (plan.method === "POST") headers.Origin = SITE;
  if (plan.ajax) headers["X-Requested-With"] = "XMLHttpRequest";
  if (plan.body) { headers["Content-Type"] = plan.mime; request.body = plan.body; }
  let response;
  try { response = await $task.fetch(request); }
  catch (_) { return notify("网络请求失败", "请检查网络，并在用户中心核对今日记录。"); }
  const result = classify(response);
  if (result === "success" || result === "already") {
    const latest = state();
    if (latest.owner === stored.owner && JSON.stringify(latest.plan) === JSON.stringify(stored.plan)) {
      if (!save(Object.assign({}, latest, { doneDay: today }))) return;
    }
    return notify(result === "success" ? "签到成功" : "今日已签到", "线报酷已确认。");
  }
  const messages = {
    expired: ["登录已过期", "请重新登录线报酷，再打开用户中心更新登录状态。"],
    challenge: ["网站要求验证", "请在 Safari 打开线报酷，按网页提示完成本次签到。"],
    denied: ["网站拒绝访问", "请在用户中心查看原因。"],
    limited: ["网站限制了请求频率", "请稍后再查看用户中心。"],
    http: ["签到请求失败", "网站返回 HTTP " + Number(response.statusCode) + "。"],
    failed: ["签到未完成", "请在用户中心查看网站提示。"],
    unknown: ["签到结果待确认", "网站回复里没有明确的签到结果，请核对今日记录。"]
  };
  notify(...messages[result]);
}

if (typeof $request !== "undefined") {
  try {
    if ($request.method === "GET" && CENTER_URL.test($request.url)) visitCenter($request);
    else learn($request, typeof $response === "undefined" ? null : $response);
  } catch (_) { /* An unrelated or unsupported request must pass through unchanged. */ }
  $done({});
} else {
  daily().catch(() => notify("任务运行异常", "请打开设置页重新记录签到。")).finally(() => $done());
}
