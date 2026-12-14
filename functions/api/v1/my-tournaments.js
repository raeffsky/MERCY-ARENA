import { json, databaseUnavailable } from "./_lib/http.js";
import { getSessionUser } from "./_lib/session-auth.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return databaseUnavailable();
  const auth = await getSessionUser(request, env);
  if (auth.error) return auth.error;
  if (!auth.user) return json({ error: { code: "AUTH_REQUIRED", message: "Войди в аккаунт, чтобы увидеть свои турниры." } }, 401);
  try {
    const { results } = await env.DB.prepare(
      "SELECT t.id,t.title,t.status,t.format,t.tier,t.starts_at,t.registration_close_at,t.prize_pool,t.prize_currency," +
      "r.status AS registration_status,r.submitted_at,tm.id AS team_id,tm.name AS team_name,tm.tag AS team_tag," +
      "(SELECT COUNT(*) FROM matches m WHERE m.tournament_id=t.id) AS matches_count " +
      "FROM tournament_registrations r JOIN tournaments t ON t.id=r.tournament_id AND t.published_at IS NOT NULL " +
      "JOIN teams tm ON tm.id=r.team_id AND tm.status='active' AND tm.archived_at IS NULL " +
      "WHERE tm.captain_id=? OR EXISTS (" +
      "SELECT 1 FROM team_roster tr JOIN players p ON p.id=tr.player_id AND p.team_id=tr.team_id " +
      "WHERE tr.team_id=tm.id AND p.user_id=? AND tr.left_at IS NULL AND p.archived_at IS NULL) " +
      "ORDER BY COALESCE(t.starts_at,r.submitted_at) DESC,r.submitted_at DESC LIMIT 100"
    ).bind(auth.user.id, auth.user.id).all();
    return json({ data: results || [] }, 200, { "Cache-Control": "no-store, private" });
  } catch (error) {
    console.error("My tournaments lookup failed:", error);
    return json({ error: { code: "MY_TOURNAMENTS_FAILED", message: "Не удалось загрузить твои турниры." } }, 500);
  }
}
