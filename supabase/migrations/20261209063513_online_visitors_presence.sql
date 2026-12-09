-- Anonymous, short-lived browser sessions for the public footer's online count.
-- Only the server's service_role may read or write these opaque IDs.
CREATE TABLE IF NOT EXISTS public.online_visitors (
  visitor_id uuid PRIMARY KEY,
  last_seen timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_online_visitors_last_seen
  ON public.online_visitors (last_seen);

ALTER TABLE public.online_visitors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.online_visitors FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.online_visitors TO service_role;
