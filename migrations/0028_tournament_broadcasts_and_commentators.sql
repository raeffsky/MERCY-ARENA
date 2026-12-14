PRAGMA foreign_keys = ON;

-- Expand tournament staff permissions without granting commentators organizer powers.
CREATE TABLE tournament_staff_new (
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  staff_role TEXT NOT NULL CHECK (staff_role IN ('organizer','admin','referee','observer','commentator')),
  granted_by INTEGER REFERENCES users(id),
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (tournament_id, user_id)
);

INSERT INTO tournament_staff_new (tournament_id,user_id,staff_role,granted_by,granted_at)
SELECT tournament_id,user_id,staff_role,granted_by,granted_at FROM tournament_staff;

DROP TABLE tournament_staff;
ALTER TABLE tournament_staff_new RENAME TO tournament_staff;
CREATE INDEX idx_tournament_staff_user ON tournament_staff(user_id);
CREATE INDEX idx_tournament_staff_role ON tournament_staff(tournament_id,staff_role);

CREATE TABLE tournament_broadcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 2 AND 120),
  platform TEXT NOT NULL CHECK (platform IN ('youtube','twitch','other')),
  stream_url TEXT NOT NULL,
  scheduled_at TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('draft','scheduled','live','ended','cancelled')),
  commentator_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX idx_tournament_broadcasts_tournament ON tournament_broadcasts(tournament_id,status,scheduled_at);
CREATE INDEX idx_tournament_broadcasts_commentator ON tournament_broadcasts(commentator_user_id,status);
