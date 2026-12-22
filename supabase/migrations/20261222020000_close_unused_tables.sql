-- No page or route reads or writes these tables, yet their policies let anyone
-- holding the public anon key write to most of them. The policies named
-- "Service role can ..." have no TO clause, so they apply to everyone; the
-- service role bypasses RLS and needs none of them.
--
-- Tables and rows are kept. To open one again, grant the privileges back and
-- recreate the policy from the migration that made it.

DROP POLICY IF EXISTS "Service role can insert thinkers" ON public.thinkers;
DROP POLICY IF EXISTS "Service role can update thinkers" ON public.thinkers;
DROP POLICY IF EXISTS "Anyone can insert conversations" ON public.timeless_minds_conversations;
DROP POLICY IF EXISTS "Anyone can update conversations" ON public.timeless_minds_conversations;
DROP POLICY IF EXISTS "Anyone can insert messages" ON public.timeless_minds_messages;
DROP POLICY IF EXISTS "Service role can insert words" ON public.hope_daily_words;
DROP POLICY IF EXISTS "Anyone can insert submissions" ON public.hope_daily_submissions;
DROP POLICY IF EXISTS "Users can create selections" ON public.thinker_selections;
DROP POLICY IF EXISTS "Anyone can insert pixels" ON public.slow_pixel_art;
DROP POLICY IF EXISTS "Anyone can update pixels" ON public.slow_pixel_art;

DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'thinkers',
    'timeless_minds_conversations',
    'timeless_minds_messages',
    'hope_daily_words',
    'hope_daily_submissions',
    'thinker_phone_book_access',
    'thinker_selections',
    'slow_pixel_art'
  ]
  LOOP
    IF to_regclass('public.' || v_table) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', v_table);
    END IF;
  END LOOP;

  -- PUBLIC holds EXECUTE on every new function by default, so revoking the two roles alone is not enough.
  IF to_regprocedure('public.upsert_pixel(integer, integer, character varying)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.upsert_pixel(INTEGER, INTEGER, VARCHAR) FROM PUBLIC, anon, authenticated;
  END IF;
END;
$$;
