-- Clash in Kathmandu (cik_) schema for player profiles, high scores, and game sessions
CREATE TABLE IF NOT EXISTS public.cik_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_name text NOT NULL DEFAULT 'SAROJ',
  session_token text NOT NULL UNIQUE,
  best_score integer NOT NULL DEFAULT 0,
  highest_stage integer NOT NULL DEFAULT 1,
  total_ko integer NOT NULL DEFAULT 0,
  boss_defeated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cik_high_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid REFERENCES public.cik_players(id) ON DELETE SET NULL,
  player_name text NOT NULL,
  score integer NOT NULL,
  ko_count integer NOT NULL DEFAULT 0,
  time_seconds integer NOT NULL DEFAULT 0,
  boss_defeated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cik_game_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.cik_players(id) ON DELETE CASCADE,
  stage integer NOT NULL DEFAULT 1,
  checkpoint_x real NOT NULL DEFAULT 0,
  score integer NOT NULL DEFAULT 0,
  hp integer NOT NULL DEFAULT 100,
  lives integer NOT NULL DEFAULT 3,
  status text NOT NULL DEFAULT 'active',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cik_high_scores_score ON public.cik_high_scores (score DESC);
CREATE INDEX IF NOT EXISTS idx_cik_game_sessions_player ON public.cik_game_sessions (player_id, updated_at DESC);

ALTER TABLE public.cik_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cik_high_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cik_game_sessions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.cik_players TO anon, authenticated;
GRANT SELECT, INSERT ON public.cik_high_scores TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cik_game_sessions TO anon, authenticated;

DROP POLICY IF EXISTS "cik_players_public_read" ON public.cik_players;
CREATE POLICY "cik_players_public_read" ON public.cik_players FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "cik_players_public_insert" ON public.cik_players;
CREATE POLICY "cik_players_public_insert" ON public.cik_players FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "cik_players_public_update" ON public.cik_players;
CREATE POLICY "cik_players_public_update" ON public.cik_players FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cik_high_scores_public_read" ON public.cik_high_scores;
CREATE POLICY "cik_high_scores_public_read" ON public.cik_high_scores FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "cik_high_scores_public_insert" ON public.cik_high_scores;
CREATE POLICY "cik_high_scores_public_insert" ON public.cik_high_scores FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "cik_game_sessions_public_read" ON public.cik_game_sessions;
CREATE POLICY "cik_game_sessions_public_read" ON public.cik_game_sessions FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "cik_game_sessions_public_insert" ON public.cik_game_sessions;
CREATE POLICY "cik_game_sessions_public_insert" ON public.cik_game_sessions FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "cik_game_sessions_public_update" ON public.cik_game_sessions;
CREATE POLICY "cik_game_sessions_public_update" ON public.cik_game_sessions FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
