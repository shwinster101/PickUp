-- The walk-on record (0007): what players found, by weekday or weekend and time of day in Los Angeles.
\set ON_ERROR_STOP on

begin;
delete from public.court_reports;
-- Last week's Friday at 6 PM in Los Angeles is already Saturday in UTC.
create temp table la as select (date_trunc('week', now() at time zone 'America/Los_Angeles') - interval '7 days') as monday;
create function pg_temp.report(p_court text, p_player int, p_day int, p_hour numeric, p_status public.report_status) returns void language sql as $$
  insert into public.court_reports (court_id, reporter_id, status, created_at)
  select p_court, ('00000000-0000-0000-0000-00000000000' || p_player)::uuid, p_status,
         (monday + make_interval(days => p_day, mins => (p_hour * 60)::int)) at time zone 'America/Los_Angeles' from la $$;

select pg_temp.report('mar-vista-rec', 1, 4, 18, 'full'), pg_temp.report('mar-vista-rec', 1, 4, 19, 'open'),  -- one player, one evening: the last word counts
       pg_temp.report('mar-vista-rec', 1, 3, 17, 'open'), pg_temp.report('mar-vista-rec', 2, 4, 20.9, 'full'),
       pg_temp.report('mar-vista-rec', 2, 4, 21, 'open'),                                                      -- 9 PM starts the next band
       pg_temp.report('mar-vista-rec', 2, 5, 18, 'open');                                                      -- Saturday
select pg_temp.report('stoner-park', 1, d, 18, 'open') from generate_series(0, 4) d;                           -- five evenings, one player
select pg_temp.report('encino-park', p, 0, 9, 'open') from generate_series(1, 2) p;                            -- two reports only
insert into public.court_reports (court_id, reporter_id, status, created_at)
  select 'pan-pacific', gen_random_uuid(), 'open', now() - interval '13 months' from generate_series(1, 5);

select test.anon();
select test.check((select history from public.courts_live where id = 'mar-vista-rec')
  = '[{"weekend": false, "band": 4, "reports": 3, "said_open": 2, "said_full": 1}]'::jsonb, 'weekday 5-9 PM in LA time: 3 reports, one per player per day, last word counts');
select test.check((select history from public.courts_live where id = 'stoner-park') = '[]'::jsonb, 'one player alone never makes a record');
select test.check((select history from public.courts_live where id = 'encino-park') = '[]'::jsonb, 'two reports are not a record');
select test.check((select history from public.courts_live where id = 'pan-pacific') = '[]'::jsonb, 'reports older than a year drop out');
select test.expect_error($$select * from public.court_history$$, '42501', 'the record is read through courts_live only');
rollback;
