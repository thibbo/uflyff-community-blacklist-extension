-- FlyFF Community Blacklist - Initial Schema

CREATE TYPE vote_direction AS ENUM ('up', 'down');
CREATE TYPE vote_category AS ENUM ('scam', 'toxicity', 'rmt', 'griefing', 'vouch');
CREATE TYPE brigade_status AS ENUM ('pending', 'confirmed', 'dismissed');
CREATE TYPE severity_level AS ENUM ('none', 'suspect', 'avoid', 'confirmed');

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  discord_id TEXT UNIQUE NOT NULL,
  discord_username TEXT NOT NULL,
  avatar_url TEXT,
  trust_score REAL NOT NULL DEFAULT 1.0 CHECK (trust_score >= 0.1 AND trust_score <= 5.0),
  is_moderator BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id INTEGER NOT NULL,
  server_name TEXT NOT NULL,
  character_suffix TEXT NOT NULL,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (server_id, character_suffix)
);

CREATE TABLE votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  direction vote_direction NOT NULL,
  category vote_category NOT NULL,
  comment TEXT CHECK (char_length(comment) <= 500),
  weight_applied REAL NOT NULL,
  is_brigade_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  is_moderator_validated BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, player_id)
);

CREATE TABLE vote_rate_limits (
  profile_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  last_vote_at TIMESTAMPTZ,
  votes_today INTEGER NOT NULL DEFAULT 0,
  votes_today_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE brigade_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  vote_count INTEGER NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  status brigade_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES profiles(id),
  reviewed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX brigade_alerts_pending_player
  ON brigade_alerts (player_id) WHERE status = 'pending';

CREATE TABLE player_scores (
  player_id UUID PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  weighted_score REAL NOT NULL DEFAULT 0,
  downvote_count INTEGER NOT NULL DEFAULT 0,
  upvote_count INTEGER NOT NULL DEFAULT 0,
  severity severity_level NOT NULL DEFAULT 'none',
  category_breakdown JSONB NOT NULL DEFAULT '{}',
  has_active_brigade BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_votes_player_id ON votes(player_id);
CREATE INDEX idx_votes_created_at ON votes(created_at);
CREATE INDEX idx_votes_profile_id ON votes(profile_id);
CREATE INDEX idx_brigade_alerts_status ON brigade_alerts(status);
CREATE INDEX idx_players_lookup ON players(server_id, character_suffix);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE vote_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE brigade_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_scores ENABLE ROW LEVEL SECURITY;

-- Profiles: users read/update own row; moderators read all
CREATE POLICY profiles_select_own ON profiles
  FOR SELECT USING (auth.uid() = id OR EXISTS (
    SELECT 1 FROM profiles m WHERE m.id = auth.uid() AND m.is_moderator
  ));

CREATE POLICY profiles_update_own ON profiles
  FOR UPDATE USING (auth.uid() = id);

-- Players: public read
CREATE POLICY players_select_all ON players FOR SELECT USING (true);

-- Votes: users see all votes (for transparency), insert/update via edge functions only
CREATE POLICY votes_select_all ON votes FOR SELECT USING (true);

-- Player scores: public read
CREATE POLICY player_scores_select_all ON player_scores FOR SELECT USING (true);

-- Brigade alerts: moderators only
CREATE POLICY brigade_alerts_moderator ON brigade_alerts
  FOR ALL USING (EXISTS (
    SELECT 1 FROM profiles m WHERE m.id = auth.uid() AND m.is_moderator
  ));

-- Moderator whitelist seed (replace discord_id after setup)
-- UPDATE profiles SET is_moderator = TRUE WHERE discord_id = 'YOUR_DISCORD_ID';

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
