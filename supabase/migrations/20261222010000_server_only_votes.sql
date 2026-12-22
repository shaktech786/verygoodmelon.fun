-- The Dilemma's counts are shown to every visitor. Votes now go through
-- /api/hard-choices/vote, which checks the dilemma and the choice and inserts
-- with the service role (which bypasses RLS).
--
-- This removes the browser's ability to write to the table directly, so the
-- check cannot be skipped by calling the REST API with the public anon key.
-- Reading stays public: the counts and Realtime are built from these rows.

DROP POLICY IF EXISTS "Anyone can insert hard choices votes" ON hard_choices_votes;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON hard_choices_votes FROM anon, authenticated;
