-- Add a tournament-scoped commentator role without granting organizer/referee powers.
CREATE TABLE tournament_staff_next (
  tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  staff_role TEXT NOT NULL CHECK (staff_role IN ('organizer','admin','referee','observer','commentator')),
  granted_by INTEGER REFERENCES users(id),
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (tournament_id, user_id)
);

INSERT INTO tournament_staff_next (tournament_id,user_id,staff_role,granted_by,granted_at)
SELECT tournament_id,user_id,staff_role,granted_by,granted_at FROM tournament_staff;

DROP TABLE tournament_staff;
ALTER TABLE tournament_staff_next RENAME TO tournament_staff;
CREATE INDEX idx_tournament_staff_user ON tournament_staff(user_id);
