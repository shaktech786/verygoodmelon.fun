-- The Alchemist: finds for ideas a player already holds.
--
-- A page left open through an update keeps mixing on its old code, and that
-- code never told the lab which ideas the player reached. When the player comes
-- back on current code, their browser asks once about the ideas it holds with
-- no place among their finders, a screenful at a time.
--
-- Each claim is checked exactly as a single find is: only an idea that pair
-- really makes, and never a hand-written one. An idea is counted once however
-- often it is named in one call. Claims that do not hold are left out of the
-- answer. Like every other count here, this says how many, never who.
CREATE OR REPLACE FUNCTION alchemist_found_ideas(p_pair_keys TEXT[], p_idea_keys TEXT[], p_season TEXT)
RETURNS TABLE (idea_key TEXT, place INTEGER)
LANGUAGE sql
SET search_path = public
AS $$
  WITH held AS (
    SELECT DISTINCT m.idea_key
    FROM unnest(p_pair_keys, p_idea_keys) AS claim(pair_key, idea_key)
    JOIN alchemist_mixes m ON m.pair_key = claim.pair_key AND m.idea_key = claim.idea_key
    JOIN alchemist_ideas i ON i.idea_key = m.idea_key
    WHERE NOT i.hand_written
  )
  SELECT held.idea_key, alchemist_count_find(p_season, 'idea', held.idea_key)
  FROM held;
$$;

REVOKE EXECUTE ON FUNCTION alchemist_found_ideas(TEXT[], TEXT[], TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION alchemist_found_ideas(TEXT[], TEXT[], TEXT) TO service_role;
