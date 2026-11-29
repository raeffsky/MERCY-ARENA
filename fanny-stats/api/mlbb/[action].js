// Vercel serverless proxy for MLBB account verification and profile statistics.
// The MLBB session token is kept in an HttpOnly cookie and never exposed to browser JS.
const API_BASE = (process.env.MLBB_API_BASE || "https://arena.fastapicloud.dev/api").replace(/\/$/, "");
const COOKIE = "fanny_mlbb_session";
const MAX_AGE = 60 * 60 * 24 * 7;

function send(res, status, body, extra = {}) {
  res.status(status).setHeader("Cache-Control", "no-store");
  for (const [key, value] of Object.entries(extra)) res.setHeader(key, value);
  return res.json(body);
}
function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  const item = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}
function cookie(token, secure = true) {
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/api/mlbb; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure ? "; Secure" : ""}`;
}
async function upstream(path, { method = "GET", token = "", body } = {}) {
  const response = await fetch(API_BASE + path, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text.slice(0, 500) }; }
  if (!response.ok) {
    const error = new Error(data?.detail || data?.message || data?.msg || `MLBB API returned ${response.status}`);
    error.status = response.status;
    throw error;
  }
  if (data && typeof data === "object" && (data.code === 1 || data.code === -1)) {
    const error = new Error(data.msg || data.message || "MLBB API rejected the request");
    error.status = 400;
    throw error;
  }
  return data;
}
function bodyOf(req) { return req.body && typeof req.body === "object" ? req.body : {}; }
function ids(req) {
  const b = bodyOf(req);
  const role_id = String(b.role_id || req.query.role_id || "").trim();
  const zone_id = String(b.zone_id || req.query.zone_id || "").trim();
  if (!/^\d{4,20}$/.test(role_id) || !/^\d{1,8}$/.test(zone_id)) {
    const error = new Error("Проверь Game ID и Server ID.");
    error.status = 400;
    throw error;
  }
  return { role_id, zone_id };
}
function unwrap(x) { return x?.data?.data ?? x?.data ?? x; }

module.exports = async function handler(req, res) {
  const action = String(req.query.action || "");
  try {
    if (action === "send-code") {
      if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
      const { role_id, zone_id } = ids(req);
      const data = await upstream("/user/auth/send-vc", { method: "POST", body: { role_id, zone_id } });
      return send(res, 200, { ok: true, message: data?.msg || "Код отправлен во внутриигровую почту." });
    }

    if (action === "verify-code") {
      if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
      const { role_id, zone_id } = ids(req);
      const vc = String(bodyOf(req).vc || "").trim();
      if (!/^\d{4,8}$/.test(vc)) return send(res, 400, { error: "Введи код из игровой почты." });
      const data = await upstream("/user/auth/login", { method: "POST", body: { role_id, zone_id, vc } });
      const payload = unwrap(data) || {};
      const token = payload.jwt || payload.access_token || payload.token || data.jwt || data.token;
      if (!token) return send(res, 502, { error: "Игровой сервис не вернул токен авторизации." });
      return send(res, 200, { ok: true, profile: { name: payload.name || payload.username || "" } }, {
        "Set-Cookie": cookie(token, process.env.NODE_ENV === "production")
      });
    }

    if (action === "session") {
      if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });
      return send(res, 200, { connected: Boolean(readCookie(req, COOKIE)) });
    }

    if (action === "logout") {
      if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
      return send(res, 200, { ok: true }, { "Set-Cookie": `${COOKIE}=; Path=/api/mlbb; HttpOnly; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === "production" ? "; Secure" : ""}` });
    }

    const token = readCookie(req, COOKIE);
    if (!token) return send(res, 401, { error: "Сначала привяжи игровой аккаунт." });
    if (action === "profile") {
      if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });
      // Rone Arena documents /user/info as GET with the JWT only.
      // Game ID and Server ID are retained locally for the account link, not sent here.
      ids(req);
      const data = await upstream("/user/info", { token });
      return send(res, 200, { profile: unwrap(data) });
    }

    if (action === "stats") {
      if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });
      // Keep profile sync resilient: optional endpoints must not block career stats.
      const [careerResult, heroesResult] = await Promise.allSettled([
        upstream("/user/stats", { token }),
        upstream("/user/heroes/frequent?limit=100", { token })
      ]);
      if (careerResult.status === "rejected") {
        const error = careerResult.reason || new Error("Не удалось получить общую статистику.");
        error.status = Number(error.status) || 502;
        throw error;
      }
      return send(res, 200, {
        career: unwrap(careerResult.value),
        heroes: heroesResult.status === "fulfilled" ? unwrap(heroesResult.value) : null,
        partial: heroesResult.status === "rejected",
        optionalError: heroesResult.status === "rejected"
          ? "Отдельная статистика героев временно недоступна."
          : null
      });
    }

    return send(res, 404, { error: "Unknown action" });
  } catch (error) {
    const status = Number(error.status) || 502;
    return send(res, status, { error: error.message || "Не удалось связаться с игровым сервисом." });
  }
};
