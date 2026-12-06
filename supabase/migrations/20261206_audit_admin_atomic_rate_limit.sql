-- Atomik periksa + konsumsi kuota agar request bersamaan tidak bisa melewati batas.
-- Idempoten agar aman dipakai baik pada database baru maupun yang sudah memiliki tabel.
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count integer not null default 0
);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_ms bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_allowed boolean;
BEGIN
  IF p_key IS NULL OR btrim(p_key) = '' OR p_limit IS NULL OR p_limit < 1
     OR p_window_ms IS NULL OR p_window_ms < 1 THEN
    RETURN false;
  END IF;

  INSERT INTO public.rate_limits AS rl (key, window_start, count)
  VALUES (p_key, v_now, 1)
  ON CONFLICT (key) DO UPDATE
  SET window_start = CASE
        WHEN rl.window_start < v_now - (p_window_ms * interval '1 millisecond') THEN v_now
        ELSE rl.window_start
      END,
      count = CASE
        WHEN rl.window_start < v_now - (p_window_ms * interval '1 millisecond') THEN 1
        ELSE rl.count + 1
      END
  WHERE rl.window_start < v_now - (p_window_ms * interval '1 millisecond')
     OR rl.count < p_limit
  RETURNING true INTO v_allowed;

  RETURN COALESCE(v_allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, bigint) TO service_role;
