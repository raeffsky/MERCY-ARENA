-- Tournament tier and explicit prize currency.
-- Existing prize_pool values are intentionally left with NULL currency:
-- an old text amount does not prove whether it was RUB or diamonds.
ALTER TABLE tournaments ADD COLUMN tier TEXT NOT NULL DEFAULT 'T3'
  CHECK (tier IN ('T1','T2','T3'));
ALTER TABLE tournaments ADD COLUMN prize_currency TEXT
  CHECK (prize_currency IS NULL OR prize_currency IN ('RUB','DIAMONDS'));
