import { createAuditEventId } from "./_lib/audit.js";
import { json, databaseUnavailable, methodNotAllowed } from "./_lib/http.js";
import { getSessionUser, sameOrigin } from "./_lib/session-auth.js";

const fail = (code, message, status = 400) => json({ error: { code, message } }, status);
const validStream = value => {
  if (!value) return true;
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" &&
      (url.hostname === "youtube.com" || url.hostname === "www.youtube.com" || url.hostname === "youtu.be");
  } catch { return false; }
};

async function session(request, env) {
  if (!env.DB) return { response: databaseUnavailable() };
  const result = await getSessionUser(request, env);
  if (result.error) return { response: result.error };
  if (!result.user) return { response: fail("UNAUTHORIZED", "Войди в аккаунт комментатора.", 401) };
  return { user: result.user };
}

export async function onRequestGet({ request, env }) {
  const auth = await session(request, env);
  if (auth.response) return auth.response;
  try {
    const { results } = await env.DB.prepare(
      "SELECT t.id,t.title,t.status,t.starts_at,t.stream_url," +
      "(SELECT COUNT(*) FROM matches m WHERE m.tournament_id=t.id) AS matches_count " +
      "FROM tournament_staff s JOIN tournaments t ON t.id=s.tournament_id " +
      "WHERE s.user_id=? AND s.staff_role='commentator' " +
      "ORDER BY t.starts_at IS NULL,t.starts_at,t.created_at DESC"
    ).bind(auth.user.id).all();
    return json({ data: results || [] }, 200, { "Cache-Control": "no-store, private" });
  } catch (error) {
    console.error("Commentator workspace read failed:", error);
    return fail("BROADCAST_READ_FAILED", "Не удалось загрузить назначенные трансляции.", 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!request.headers.get("origin") || !sameOrigin(request, env)) return fail("ORIGIN_REJECTED", "Запрос отклонён.", 403);
  const auth = await session(request, env);
  if (auth.response) return auth.response;
  let body;
  try { body = await request.json(); } catch { return fail("INVALID_JSON", "Некорректный JSON."); }
  const tournamentId = String(body?.tournament_id || "").trim();
  const streamUrl = String(body?.stream_url || "").trim();
  if (!/^\d+$/.test(tournamentId)) return fail("INVALID_TOURNAMENT", "Укажи корректный турнир.");
  if (streamUrl.length > 500 || !validStream(streamUrl)) return fail("INVALID_STREAM_URL", "Укажи HTTPS-ссылку на YouTube или оставь поле пустым.");
  try {
    const before = await env.DB.prepare(
      "SELECT t.id,t.title,t.stream_url FROM tournaments t JOIN tournament_staff s ON s.tournament_id=t.id " +
      "WHERE t.id=? AND s.user_id=? AND s.staff_role='commentator' LIMIT 1"
    ).bind(tournamentId, auth.user.id).first();
    if (!before) return fail("COMMENTATOR_ACCESS_REQUIRED", "У тебя нет доступа к трансляции этого турнира.", 403);
    const timestamp = new Date().toISOString();
    const nextUrl = streamUrl || null;
    const write = await env.DB.prepare(
      "UPDATE tournaments SET stream_url=?,updated_at=? WHERE id=? AND EXISTS (" +
      "SELECT 1 FROM tournament_staff s WHERE s.tournament_id=tournaments.id AND s.user_id=? AND s.staff_role='commentator')"
    ).bind(nextUrl, timestamp, tournamentId, auth.user.id).run();
    if (!write.meta?.changes) return fail("BROADCAST_UPDATE_CONFLICT", "Назначение комментатора изменилось. Обнови страницу.", 409);
    if (String(before.stream_url || "") !== String(nextUrl || "")) {
      await env.DB.prepare(
        "INSERT INTO audit_events (id,actor_id,action,entity_type,entity_id,before_json,after_json) VALUES (?,?,?,?,?,?,?)"
      ).bind(await createAuditEventId(env.DB), auth.user.id, "tournament_broadcast_updated", "tournament", tournamentId,
        JSON.stringify({ stream_url: before.stream_url || null }),
        JSON.stringify({ stream_url: nextUrl, tournament_title: before.title })).run();
    }
    return json({ data: { tournament_id: Number(tournamentId), stream_url: nextUrl, updated_at: timestamp } });
  } catch (error) {
    console.error("Commentator broadcast update failed:", error);
    return fail("BROADCAST_UPDATE_FAILED", "Не удалось сохранить ссылку на трансляцию.", 500);
  }
}

export function onRequestPut() { return methodNotAllowed("GET, POST"); }
export function onRequestDelete() { return methodNotAllowed("GET, POST"); }
