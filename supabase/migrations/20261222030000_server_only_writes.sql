-- Thoughts, thinker requests, visits and game events are written by the API
-- routes, which check them and insert with the service role (which bypasses RLS).
--
-- This removes the browser's ability to write to these tables directly. With the
-- public anon key alone, a visitor could store a thought already marked
-- approved, forge a thinker request, or invent visits and game events.
-- What can be read does not change.

DROP POLICY IF EXISTS "Anyone can submit thoughts" ON user_thoughts;
DROP POLICY IF EXISTS "Users can create requests" ON thinker_requests;
DROP POLICY IF EXISTS "Anyone can insert site visits" ON site_visits;
DROP POLICY IF EXISTS "Anyone can record game events" ON game_events;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON user_thoughts FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON thinker_requests FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON site_visits FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON game_events FROM anon, authenticated;
