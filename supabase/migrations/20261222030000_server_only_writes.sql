-- Thoughts, thinker requests, visits and game events are written by the API
-- routes, which check them and insert with the service role (which bypasses RLS).
--
-- This removes the browser's ability to write to these tables directly. With the
-- public anon key alone, a visitor could store a thought already marked
-- approved, forge a thinker request, or invent visits and game events.
-- What can be read does not change.
--
-- A table that is not there yet is skipped, policy and all: Supabase refuses
-- DROP POLICY IF EXISTS on a missing table. Production had no game_events when
-- this first ran: after creating that table, run this file again.

DO $$
DECLARE
  v_rule RECORD;
BEGIN
  FOR v_rule IN
    SELECT * FROM (VALUES
      ('user_thoughts', 'Anyone can submit thoughts'),
      ('thinker_requests', 'Users can create requests'),
      ('site_visits', 'Anyone can insert site visits'),
      ('game_events', 'Anyone can record game events')
    ) AS r(table_name, policy_name)
  LOOP
    IF to_regclass('public.' || v_rule.table_name) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_rule.policy_name, v_rule.table_name);
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.%I FROM anon, authenticated', v_rule.table_name);
    END IF;
  END LOOP;
END;
$$;
