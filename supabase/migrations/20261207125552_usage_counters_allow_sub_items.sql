/*
# Allow usage counters for sub-items

1. Modified Tables
- `ct_panel_stats`: removes the foreign key `panel_id -> ct_panels(id)`.
- `ct_panel_daily`: removes the foreign key `panel_id -> ct_panels(id)`.

2. Why
- Usage is now counted per individual report/access (`<panel_id>::<slug>`) and for the vacation
  calendar (`cal-ferias`), which are not rows in `ct_panels`.
- Validation of accepted ids lives in `ct_track_open`, the only write path to these tables.

3. Data
- No rows or columns are removed; existing counts are untouched.
*/

ALTER TABLE ct_panel_stats DROP CONSTRAINT IF EXISTS ct_panel_stats_panel_id_fkey;
ALTER TABLE ct_panel_daily DROP CONSTRAINT IF EXISTS ct_panel_daily_panel_id_fkey;
