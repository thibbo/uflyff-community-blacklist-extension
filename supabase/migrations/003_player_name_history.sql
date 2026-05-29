-- Track name history for players identified by (server_id, character_suffix)

CREATE TABLE IF NOT EXISTS player_names (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  seen_count INTEGER NOT NULL DEFAULT 1,
  UNIQUE (player_id, display_name)
);

CREATE INDEX IF NOT EXISTS idx_player_names_player_id ON player_names(player_id);
CREATE INDEX IF NOT EXISTS idx_player_names_last_seen ON player_names(last_seen_at DESC);

ALTER TABLE player_names ENABLE ROW LEVEL SECURITY;

-- Public read for transparency
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'player_names'
      AND policyname = 'player_names_select_all'
  ) THEN
    CREATE POLICY player_names_select_all
      ON player_names FOR SELECT USING (true);
  END IF;
END $$;

