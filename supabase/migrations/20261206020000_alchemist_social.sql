-- The Alchemist: what players share beyond recipes.
--
-- Three small things, and like the rest of the shared lab none of them
-- describes a person. There is no player id, no session, no address.
--
--   1. How many players have answered each day's riddle: one count per day.
--   2. The shape of what has been made: how many made-up ideas sit in each
--      family and weight, and the names of the newest few.
--   3. An idea looked up by name, so a player can hand one to a friend by link.
--
-- The browser never touches these. The routes under /api/idea-lab call the
-- functions below with the service role; RLS is on with no policies, so the
-- public anon key can read and write nothing.

-- One row per day: how many players answered that day's riddle.
CREATE TABLE IF NOT EXISTS alchemist_daily (
  day DATE PRIMARY KEY,
  solvers INTEGER NOT NULL DEFAULT 1 CHECK (solvers > 0),
  first_solved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE alchemist_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON alchemist_daily FROM anon, authenticated;

-- Counts one more player answering the day's riddle, and returns how many have now.
CREATE OR REPLACE FUNCTION alchemist_daily_solved(p_day DATE)
RETURNS INTEGER
LANGUAGE sql
SET search_path = public
AS $$
  INSERT INTO alchemist_daily (day)
  VALUES (p_day)
  ON CONFLICT (day) DO UPDATE SET solvers = alchemist_daily.solvers + 1
  RETURNING solvers;
$$;

-- How many players have answered the day's riddle so far; 0 when nobody has.
CREATE OR REPLACE FUNCTION alchemist_daily_solvers(p_day DATE)
RETURNS INTEGER
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE((SELECT d.solvers FROM alchemist_daily d WHERE d.day = p_day), 0);
$$;

-- The shape of what players have made: how many made-up ideas sit in each
-- family and weight. Hand-written ideas are the game's own and are left out,
-- so every idea counted here was first made by a player.
CREATE OR REPLACE FUNCTION alchemist_world()
RETURNS TABLE (family TEXT, weight TEXT, ideas INTEGER)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT t.family, t.weight, COUNT(*)::INTEGER
  FROM alchemist_traits t
  JOIN alchemist_ideas i ON i.idea_key = t.idea_key
  WHERE NOT i.hand_written
  GROUP BY t.family, t.weight;
$$;

-- The newest made-up ideas, newest first: a name and a picture, never who or when.
CREATE OR REPLACE FUNCTION alchemist_latest(p_limit INTEGER)
RETURNS TABLE (idea_name TEXT, idea_emoji TEXT)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT i.name, i.emoji
  FROM alchemist_ideas i
  WHERE NOT i.hand_written
  ORDER BY i.created_at DESC, i.idea_key
  LIMIT LEAST(GREATEST(p_limit, 0), 24);
$$;

-- One made-up idea by its key, with the line from the first mix that made it,
-- so it can be handed to another player. No row for an idea nobody has made.
CREATE OR REPLACE FUNCTION alchemist_gift(p_idea_key TEXT)
RETURNS TABLE (idea_name TEXT, idea_emoji TEXT, mix_description TEXT)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT i.name, i.emoji, m.description
  FROM alchemist_ideas i
  JOIN alchemist_mixes m ON m.idea_key = i.idea_key
  WHERE i.idea_key = p_idea_key
  ORDER BY m.created_at, m.pair_key
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION alchemist_daily_solved(DATE) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION alchemist_daily_solvers(DATE) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION alchemist_world() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION alchemist_latest(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION alchemist_gift(TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION alchemist_daily_solved(DATE) TO service_role;
GRANT EXECUTE ON FUNCTION alchemist_daily_solvers(DATE) TO service_role;
GRANT EXECUTE ON FUNCTION alchemist_world() TO service_role;
GRANT EXECUTE ON FUNCTION alchemist_latest(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION alchemist_gift(TEXT) TO service_role;
