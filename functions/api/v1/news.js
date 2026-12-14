import { json, databaseUnavailable, parseLimit, publicList } from "./_lib/http.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return databaseUnavailable();
  const url = new URL(request.url);
  const limit = parseLimit(url, 50, 100);
  const id = url.searchParams.get("id");
  if (id) {
    if (!/^\d+$/.test(id)) return json({ data: [], limit: 1 });
    const item = await env.DB.prepare(
      "SELECT id,title,summary,body,cover_url,category,published_at,created_at,updated_at FROM news_posts WHERE id=? AND status='published' AND published_at IS NOT NULL LIMIT 1"
    ).bind(id).first();
    return json({ data: item ? [item] : [], limit: 1 });
  }
  const { results } = await env.DB.prepare(
    "SELECT id,title,summary,body,cover_url,category,published_at,created_at,updated_at FROM news_posts WHERE status='published' AND published_at IS NOT NULL ORDER BY published_at DESC,id DESC LIMIT ?"
  ).bind(limit).all();
  return json(publicList(results || [], limit));
}
