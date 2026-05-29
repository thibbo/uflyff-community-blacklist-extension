-- Moderator-only testing tool: override computed scores for a player.
-- This avoids faking votes and is easy to clear.

CREATE TABLE IF NOT EXISTS player_score_overrides (
  player_id UUID PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  weighted_score REAL,
  downvote_count INTEGER,
  upvote_count INTEGER,
  severity severity_level,
  category_breakdown JSONB,
  has_active_brigade BOOLEAN,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_score_overrides_updated_at
  ON player_score_overrides(updated_at DESC);

ALTER TABLE player_score_overrides ENABLE ROW LEVEL SECURITY;

-- Public read (extension needs it). Write is done via Edge Function using service role.
CREATE POLICY player_score_overrides_select_all
  ON player_score_overrides FOR SELECT USING (true);

