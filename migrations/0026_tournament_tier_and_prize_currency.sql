-- Persist tournament competition tier and prize currency.
ALTER TABLE tournaments ADD COLUMN tier TEXT NOT NULL DEFAULT 'T3'
  CHECK (tier IN ('T1','T2','T3'));
ALTER TABLE tournaments ADD COLUMN prize_currency TEXT NOT NULL DEFAULT 'RUB'
  CHECK (prize_currency IN ('RUB','DIAMONDS'));
CREATE INDEX IF NOT EXISTS idx_tournaments_tier_status
  ON tournaments(tier,status,published_at);
