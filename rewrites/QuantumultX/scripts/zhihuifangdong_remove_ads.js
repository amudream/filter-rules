/*
 * ZhiHuiFangDong / 智慧房东 - Quantumult X response-body rewrite
 * Version: 1.0.0 (2026-09-08)
 * Only three observed advertising endpoints; fail open on unknown schemas.
 * No account, payment, membership, reward or authentication changes.
 * No network calls, persistent storage or logging of user data.
 */
(function () {
  "use strict";
  var result = {};
  try {
    result = rewrite(
      typeof $request === "undefined" ? {} : $request,
      typeof $response === "undefined" ? {} : $response
    );
  } catch (_) {
    // Invalid JSON or a changed schema must never interrupt normal traffic.
    result = {};
  }
  $done(result);

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function rewrite(request, response) {
    if (String(request.method || "").toUpperCase() !== "GET") return {};
    var status = Number(response.statusCode);
    if (!(status >= 200 && status < 300)) return {};
    if (typeof response.body !== "string" || !response.body) return {};

    var match = /^https:\/\/api\.zhihuifangdong\.net\/core\/(adWhitelist\/showAds|app\/activity\/(?:appOpenAds|bannerPicMore))(?:\?|$)/.exec(String(request.url || ""));
    if (!match) return {};

    var body = JSON.parse(response.body);
    if (!isObject(body) || body.success !== true) return {};
    var changed = false;

    switch (match[1]) {
      case "adWhitelist/showAds":
        if (typeof body.data === "boolean" && body.data !== false) {
          body.data = false;
          changed = true;
        }
        break;
      case "app/activity/appOpenAds":
        if (isObject(body.data) && typeof body.data.isAds === "boolean" && body.data.isAds !== false) {
          body.data.isAds = false;
          changed = true;
        }
        break;
      case "app/activity/bannerPicMore":
        if (Array.isArray(body.data) && body.data.length > 0) {
          body.data = [];
          changed = true;
        }
        break;
    }
    // Quantumult X handles Content-Length and Content-Encoding for body rewrites.
    return changed ? { body: JSON.stringify(body) } : {};
  }
})();
