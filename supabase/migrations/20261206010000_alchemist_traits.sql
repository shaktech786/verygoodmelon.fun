-- The Alchemist: what kind of idea each made-up idea is, and how it sits.
--
-- Hand-written ideas carry their family and weight in the game's own source.
-- An idea a mix or a tool makes up is sorted once, the first time any player's
-- cabinet needs it, and that sorting is kept here so the idea reads the same
-- for everyone. Like the rest of the shared lab, this holds ideas and nothing
-- about people, and only the server's own credentials can reach it.

CREATE TABLE IF NOT EXISTS alchemist_traits (
  idea_key TEXT PRIMARY KEY,
  family TEXT NOT NULL CHECK (family IN ('feeling', 'bond', 'character', 'force', 'insight')),
  weight TEXT NOT NULL CHECK (weight IN ('light', 'bittersweet', 'heavy')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE alchemist_traits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON alchemist_traits FROM anon, authenticated;

-- The sorting already kept for any of these ideas.
CREATE OR REPLACE FUNCTION alchemist_idea_traits(p_keys TEXT[])
RETURNS TABLE (idea_key TEXT, family TEXT, weight TEXT)
LANGUAGE sql
SET search_path = public
AS $$
  SELECT t.idea_key, t.family, t.weight
  FROM alchemist_traits t
  WHERE t.idea_key = ANY(p_keys);
$$;

-- Keeps a sorting for each idea that has none, then answers with what is kept
-- for all of them: an idea two players sort at the same moment keeps the first.
CREATE OR REPLACE FUNCTION alchemist_sort_ideas(p_keys TEXT[], p_families TEXT[], p_weights TEXT[])
RETURNS TABLE (idea_key TEXT, family TEXT, weight TEXT)
LANGUAGE sql
SET search_path = public
AS $$
  WITH kept AS (
    INSERT INTO alchemist_traits (idea_key, family, weight)
    SELECT given.k, given.f, given.w
    FROM unnest(p_keys, p_families, p_weights) AS given(k, f, w)
    ON CONFLICT (idea_key) DO NOTHING
    RETURNING alchemist_traits.idea_key, alchemist_traits.family, alchemist_traits.weight
  )
  SELECT kept.idea_key, kept.family, kept.weight FROM kept
  UNION ALL
  SELECT t.idea_key, t.family, t.weight
  FROM alchemist_traits t
  WHERE t.idea_key = ANY(p_keys);
$$;

REVOKE EXECUTE ON FUNCTION alchemist_idea_traits(TEXT[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION alchemist_sort_ideas(TEXT[], TEXT[], TEXT[]) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION alchemist_idea_traits(TEXT[]) TO service_role;
GRANT EXECUTE ON FUNCTION alchemist_sort_ideas(TEXT[], TEXT[], TEXT[]) TO service_role;
