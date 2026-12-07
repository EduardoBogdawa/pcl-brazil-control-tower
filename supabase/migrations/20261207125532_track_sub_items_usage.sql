/*
# Track individual reports, accesses and the vacation calendar

1. Changes
- `ct_track_open(p_panel_id text)` now also accepts:
  - Sub-item ids in the form `<panel_id>::<slug>` (each Power BI report or PC&L Advanced access inside a
    multi-link panel). The parent panel must exist and not be deleted; the slug must be lowercase
    letters, digits and dashes (1-60 chars).
  - The fixed id `cal-ferias` for the vacation calendar spreadsheet shown in the Calendar area.
- Ids that match none of these are still ignored, so random ids cannot create counter rows.

2. Security
- Function remains SECURITY DEFINER with a fixed search_path; it only increments anonymous counters.
- No table, policy or grant changes.
*/

CREATE OR REPLACE FUNCTION public.ct_track_open(p_panel_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_parent text;
BEGIN
IF p_panel_id IS NULL OR length(p_panel_id) > 200 THEN
RETURN;
END IF;
IF p_panel_id <> 'cal-ferias' THEN
IF position('::' IN p_panel_id) > 0 THEN
v_parent := split_part(p_panel_id, '::', 1);
IF split_part(p_panel_id, '::', 2) !~ '^[a-z0-9-]{1,60}$' OR split_part(p_panel_id, '::', 3) <> '' THEN
RETURN;
END IF;
ELSE
v_parent := p_panel_id;
END IF;
IF NOT EXISTS (SELECT 1 FROM ct_panels WHERE id = v_parent AND deleted_at IS NULL) THEN
RETURN;
END IF;
END IF;
INSERT INTO ct_panel_stats (panel_id, open_count, last_opened_at)
VALUES (p_panel_id, 1, now())
ON CONFLICT (panel_id) DO UPDATE
SET open_count = ct_panel_stats.open_count + 1, last_opened_at = now();
INSERT INTO ct_panel_daily (panel_id, day, open_count)
VALUES (p_panel_id, (now() AT TIME ZONE 'America/Sao_Paulo')::date, 1)
ON CONFLICT (panel_id, day) DO UPDATE
SET open_count = ct_panel_daily.open_count + 1;
END;
$function$;
