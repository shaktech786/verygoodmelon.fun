-- Shared limits: one budget for model calls and feedback issues, counted across
-- every server instance.
--
-- Nothing here describes a person. There is no address and no hash of one: a row
-- is a route name (or the whole site), the start of a time window and a number.
--
-- The browser never touches this table. The server calls the function below with
-- the service role, which bypasses RLS; RLS is on with no policies, so the
-- public anon key can read and write nothing.

CREATE TABLE IF NOT EXISTS shared_limit_counts (
  bucket TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL CHECK (count >= 0),
  PRIMARY KEY (bucket, window_start)
);

ALTER TABLE shared_limit_counts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON shared_limit_counts FROM anon, authenticated;

-- Takes the cost from every limit given, or from none of them, and says which.
-- The arrays run in step: one bucket, its window in seconds, its maximum and
-- what this reservation costs it.
CREATE OR REPLACE FUNCTION reserve_shared_limits(
  p_buckets TEXT[],
  p_window_seconds INTEGER[],
  p_max INTEGER[],
  p_cost INTEGER[]
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_limit RECORD;
BEGIN
  -- Old windows are cleared as we go. Rows another call is clearing are left to it, so this never waits.
  DELETE FROM shared_limit_counts
  WHERE ctid IN (
    SELECT c.ctid FROM shared_limit_counts c
    WHERE c.window_start < NOW() - INTERVAL '2 days'
    FOR UPDATE SKIP LOCKED
  );

  -- A block with a handler is a subtransaction: a refusal part way through gives back what was already taken.
  BEGIN
    -- Every call locks its rows in the same order, so two calls can never wait on each other.
    FOR v_limit IN
      SELECT l.bucket,
             to_timestamp(floor(extract(epoch FROM NOW()) / l.seconds) * l.seconds) AS window_start,
             l.maximum,
             l.cost
      FROM unnest(p_buckets, p_window_seconds, p_max, p_cost) AS l(bucket, seconds, maximum, cost)
      ORDER BY l.bucket, l.seconds
    LOOP
      IF v_limit.cost > v_limit.maximum THEN
        RAISE EXCEPTION USING ERRCODE = 'SL001';
      END IF;

      -- The check and the count are one statement, which holds the row while it decides.
      INSERT INTO shared_limit_counts AS c (bucket, window_start, count)
      VALUES (v_limit.bucket, v_limit.window_start, v_limit.cost)
      ON CONFLICT (bucket, window_start) DO UPDATE SET count = c.count + v_limit.cost
      WHERE c.count + v_limit.cost <= v_limit.maximum;

      IF NOT FOUND THEN
        RAISE EXCEPTION USING ERRCODE = 'SL001';
      END IF;
    END LOOP;
  EXCEPTION
    WHEN SQLSTATE 'SL001' THEN
      RETURN FALSE;
  END;

  RETURN TRUE;
END;
$$;

REVOKE EXECUTE ON FUNCTION reserve_shared_limits(TEXT[], INTEGER[], INTEGER[], INTEGER[]) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION reserve_shared_limits(TEXT[], INTEGER[], INTEGER[], INTEGER[]) TO service_role;
