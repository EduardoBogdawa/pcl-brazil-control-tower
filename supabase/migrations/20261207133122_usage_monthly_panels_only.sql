/*
# Monthly usage chart counts panels only

1. Changes
- `ct_usage_report_monthly`: the `monthly` totals and the `since` date now ignore per-report rows
  (`<panel_id>::<slug>`). A report open is also counted on its parent panel, so including both
  would double count it in the "opens per month" chart.
- `panels` still returns every row, so each report keeps its own count in the ranking.

2. Security
- No table, policy or grant changes.
*/

CREATE OR REPLACE FUNCTION public.ct_usage_report_monthly(p_months integer)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SET search_path TO 'public'
AS $function$
DECLARE
v_months int := LEAST(GREATEST(COALESCE(p_months, 1), 1), 24);
v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
v_cur_month date := date_trunc('month', v_today)::date;
v_start date := (v_cur_month - make_interval(months => v_months - 1))::date;
v_prev date := (v_start - make_interval(months => v_months))::date;
BEGIN
RETURN jsonb_build_object(
'months', v_months,
'start', v_start,
'today', v_today,
'since', (SELECT min(day) FROM ct_panel_daily WHERE position('::' IN panel_id) = 0),
'panels', COALESCE((
SELECT jsonb_agg(jsonb_build_object('panel_id', panel_id, 'cur', cur, 'prev', prev))
FROM (
SELECT panel_id,
COALESCE(sum(open_count) FILTER (WHERE day >= v_start), 0)::int AS cur,
COALESCE(sum(open_count) FILTER (WHERE day < v_start), 0)::int AS prev
FROM ct_panel_daily
WHERE day >= v_prev AND day <= v_today
GROUP BY panel_id
) p
), '[]'::jsonb),
'monthly', COALESCE((
SELECT jsonb_agg(jsonb_build_object('month', month, 'count', total) ORDER BY month)
FROM (
SELECT date_trunc('month', day)::date AS month, sum(open_count)::int AS total
FROM ct_panel_daily
WHERE day >= v_start AND day <= v_today AND position('::' IN panel_id) = 0
GROUP BY 1
) m
), '[]'::jsonb)
);
END;
$function$;
