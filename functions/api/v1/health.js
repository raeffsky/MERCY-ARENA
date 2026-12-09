import { json } from "./_lib/http.js";

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return json({
      service: "MERCY ARENA API",
      version: "v1",
      status: "database_not_configured",
      database: "not_connected"
    }, 503);
  }

  try {
    const probe = await env.DB.prepare("SELECT 1 AS ok").first();
    if (!probe || Number(probe.ok) !== 1) throw new Error("Database probe failed");
    return json({
      service: "MERCY ARENA API",
      version: "v1",
      status: "ready",
      database: "connected"
    });
  } catch {
    return json({
      service: "MERCY ARENA API",
      version: "v1",
      status: "database_unavailable",
      database: "error"
    }, 503);
  }
}
