-- Editorial news posts shown in the public MERCY ARENA newsroom.
CREATE TABLE IF NOT EXISTS news_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 160),
  summary TEXT NOT NULL DEFAULT '' CHECK (length(summary) <= 500),
  body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 12000),
  cover_url TEXT,
  category TEXT NOT NULL DEFAULT 'announcement' CHECK (category IN ('announcement','tournament','result','platform')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_news_posts_public
  ON news_posts(status,published_at DESC,id DESC);
