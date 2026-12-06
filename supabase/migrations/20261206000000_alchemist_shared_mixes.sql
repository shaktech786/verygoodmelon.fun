-- The Alchemist: a shared collection of mixes, and a ledger of finds.
--
-- Until now each player's mixes lived only in their own browser, and the same
-- pair could give two players two different ideas. These tables give every
-- pair one answer for everyone, and let the game say "you were the first to
-- find this".
--
-- Nothing here describes a person. There is no player id, no session, no
-- address: a mix is two idea names and what they made, and a find is a count.
--
-- The browser never touches these tables. /api/idea-lab/combine and
-- /api/idea-lab/found call the functions below with the service role, which
-- bypasses RLS; RLS is on with no policies, so the public anon key can read
-- and write nothing.

-- Every idea a mix has made, with the one name and emoji all players see.
-- hand_written marks the names the game already answers for by recipe (golds
-- included): a mix may land on one, but nobody is "first" to find it.
CREATE TABLE IF NOT EXISTS alchemist_ideas (
  idea_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT NOT NULL,
  hand_written BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per pair of ideas ever mixed: the recipe every later player gets.
-- pair_key is the two idea keys, sorted and joined with '+'.
CREATE TABLE IF NOT EXISTS alchemist_mixes (
  pair_key TEXT PRIMARY KEY,
  first_idea TEXT NOT NULL,
  second_idea TEXT NOT NULL,
  idea_key TEXT NOT NULL REFERENCES alchemist_ideas (idea_key),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS alchemist_mixes_idea_key_idx ON alchemist_mixes (idea_key);

-- How many players have reached an idea, or made a pair, in a season. The
-- recipes above are kept for good; finds are counted per season, so a new
-- season opens every "first find" again without losing a single recipe.
CREATE TABLE IF NOT EXISTS alchemist_finds (
  season TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('idea', 'mix')),
  key TEXT NOT NULL,
  finders INTEGER NOT NULL DEFAULT 1 CHECK (finders > 0),
  first_found_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (season, kind, key)
);

ALTER TABLE alchemist_ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE alchemist_mixes ENABLE ROW LEVEL SECURITY;
ALTER TABLE alchemist_finds ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON alchemist_ideas FROM anon, authenticated;
REVOKE ALL ON alchemist_mixes FROM anon, authenticated;
REVOKE ALL ON alchemist_finds FROM anon, authenticated;

-- Counts one more find and returns this finder's place: 1 for the first.
CREATE OR REPLACE FUNCTION alchemist_count_find(p_season TEXT, p_kind TEXT, p_key TEXT)
RETURNS INTEGER
LANGUAGE sql
SET search_path = public
AS $$
  INSERT INTO alchemist_finds (season, kind, key)
  VALUES (p_season, p_kind, p_key)
  ON CONFLICT (season, kind, key) DO UPDATE SET finders = alchemist_finds.finders + 1
  RETURNING finders;
$$;

-- The shared answer for a pair, if anyone has mixed it, counting this player
-- among those who have made the pair this season. No row when it is new.
CREATE OR REPLACE FUNCTION alchemist_shared_mix(p_pair_key TEXT, p_season TEXT)
RETURNS TABLE (idea_name TEXT, idea_emoji TEXT, mix_description TEXT, mix_ordinal INTEGER)
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_idea_key TEXT;
  v_description TEXT;
BEGIN
  SELECT m.idea_key, m.description INTO v_idea_key, v_description
  FROM alchemist_mixes m
  WHERE m.pair_key = p_pair_key;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT i.name, i.emoji, v_description, alchemist_count_find(p_season, 'mix', p_pair_key)
    FROM alchemist_ideas i
    WHERE i.idea_key = v_idea_key;
END;
$$;

-- Keeps a freshly made mix, then answers with whatever is now the shared
-- answer for the pair. Two players mixing the same new pair at the same
-- moment both get the one that was kept first, and an idea that already
-- exists keeps the name and emoji it was first given.
CREATE OR REPLACE FUNCTION alchemist_save_mix(
  p_pair_key TEXT,
  p_first TEXT,
  p_second TEXT,
  p_idea_key TEXT,
  p_name TEXT,
  p_emoji TEXT,
  p_description TEXT,
  p_hand_written BOOLEAN,
  p_season TEXT
)
RETURNS TABLE (idea_name TEXT, idea_emoji TEXT, mix_description TEXT, mix_ordinal INTEGER)
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  INSERT INTO alchemist_ideas (idea_key, name, emoji, hand_written)
  VALUES (p_idea_key, p_name, p_emoji, p_hand_written)
  ON CONFLICT (idea_key) DO NOTHING;

  INSERT INTO alchemist_mixes (pair_key, first_idea, second_idea, idea_key, description)
  VALUES (p_pair_key, p_first, p_second, p_idea_key, p_description)
  ON CONFLICT (pair_key) DO NOTHING;

  RETURN QUERY SELECT * FROM alchemist_shared_mix(p_pair_key, p_season);
END;
$$;

-- Counts a player reaching an idea for the first time and returns their place
-- among this season's finders. Only an idea this pair really makes can be
-- claimed, and never a hand-written one; anything else returns NULL.
CREATE OR REPLACE FUNCTION alchemist_found_idea(p_pair_key TEXT, p_idea_key TEXT, p_season TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM alchemist_mixes m
    JOIN alchemist_ideas i ON i.idea_key = m.idea_key
    WHERE m.pair_key = p_pair_key AND m.idea_key = p_idea_key AND NOT i.hand_written
  ) THEN
    RETURN NULL;
  END IF;

  RETURN alchemist_count_find(p_season, 'idea', p_idea_key);
END;
$$;

REVOKE EXECUTE ON FUNCTION alchemist_count_find(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION alchemist_shared_mix(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION alchemist_save_mix(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION alchemist_found_idea(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION alchemist_count_find(TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION alchemist_shared_mix(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION alchemist_save_mix(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION alchemist_found_idea(TEXT, TEXT, TEXT) TO service_role;
