/*
# Stamp panel edit time on the server

1. Changes
- New trigger function `ct_touch_updated_at()` sets `updated_at = now()` on every UPDATE.
- Attached to `ct_panels` (BEFORE UPDATE).

2. Why
- The app now detects concurrent edits: a save only applies if the panel's `updated_at`
  still matches the version the user loaded. The server must own this timestamp so
  every save produces a fresh, comparable version.

3. Security
- No policy or grant changes. Function is a plain trigger (SECURITY INVOKER) and is
  not callable as an RPC by clients.
*/

CREATE OR REPLACE FUNCTION public.ct_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ct_touch_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS ct_panels_touch_updated_at ON public.ct_panels;
CREATE TRIGGER ct_panels_touch_updated_at
BEFORE UPDATE ON public.ct_panels
FOR EACH ROW EXECUTE FUNCTION public.ct_touch_updated_at();
