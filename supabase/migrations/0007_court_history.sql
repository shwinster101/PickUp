-- 0007 — the walk-on record (v1.5.0). Every report has always been kept, but the page only ever saw the last
-- 90 minutes. court_history says what players found at a court, on weekdays or weekends, by time of day in
-- Los Angeles. The bands are DAY_BANDS in app.js: 0 before 7, 1 7-10, 2 10-15, 3 15-17, 4 17-21, 5 after 21.
-- A player counts once per court, day and band (their last word). Nothing shows until there are 3 such reports
-- from at least 2 players, so no line rests on one person or reveals one person's habits.
create view public.court_history as
select court_id, weekend, band,
  count(*)::int                                    as reports,
  (count(*) filter (where status = 'open'))::int   as said_open,
  (count(*) filter (where status = 'full'))::int   as said_full
from (
  select distinct on (court_id, reporter_id, la::date, band) *
  from (
    select court_id, reporter_id, status, la,
      extract(isodow from la) >= 6                                          as weekend,
      width_bucket(extract(hour from la)::int, array[7, 10, 15, 17, 21])    as band
    from (
      select court_id, reporter_id, status, created_at at time zone 'America/Los_Angeles' as la
      from public.court_reports where created_at > now() - interval '1 year'
    ) r
  ) b
  order by court_id, reporter_id, la::date, band, la desc
) one_each
group by court_id, weekend, band
having count(*) >= 3 and count(distinct reporter_id) >= 2;
-- Read through courts_live only.
revoke all on public.court_history from anon, authenticated;

-- courts_live as in 0002, plus the history.
create or replace view public.courts_live as
select
  c.id, c.metro, c.name, c.neighborhood, c.lat, c.lng,
  array_to_json(c.sports)::jsonb                      as sports,
  c.tier::text                                        as tier,
  c.court_count,
  c.demand_tier::text                                 as demand_tier,
  c.notes,
  coalesce((
    select jsonb_agg(jsonb_build_object('status', r.status, 'timestamp', r.created_at) order by r.created_at)
    from (
      select status, created_at from public.court_reports r
      where r.court_id = c.id and r.created_at > now() - interval '90 minutes'
      order by created_at desc limit 5
    ) r
  ), '[]'::jsonb)                                     as live_reports,
  (
    select jsonb_build_object('status', r.status, 'timestamp', r.created_at)
    from public.court_reports r
    where r.court_id = c.id and r.created_at > now() - interval '90 minutes'
    order by r.created_at desc limit 1
  )                                                   as last_reported_availability,
  (
    select count(*) from public.court_reports r
    where r.court_id = c.id and r.created_at > now() - interval '90 minutes'
  )::int                                              as recent_report_count,
  (
    select count(*) from public.pickups p
    where p.court_id = c.id and p.status in ('open', 'in_progress') and p.starts_at > now() - interval '6 hours'
  )::int                                              as open_pickup_count,
  coalesce((select jsonb_agg(to_jsonb(h) - 'court_id') from public.court_history h where h.court_id = c.id), '[]'::jsonb) as history
from public.courts c
where c.is_active;
grant select on public.courts_live to anon, authenticated;
