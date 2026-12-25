-- "Did you get a court?" (0008): who is asked, when, and what one answer writes. Players from t_020: A, B, C; D has no profile.
\set ON_ERROR_STOP on

begin;
-- A game at p_start, with A as organiser, B joined and C only invited. p_changed is when the row last changed (a cancel, a result).
create function pg_temp.game(p_key text, p_start timestamptz, p_status public.pickup_status default 'in_progress', p_changed timestamptz default now())
returns void language plpgsql as $$
declare v uuid;
begin
  insert into public.pickups (court_id, organiser_id, sport, starts_at, capacity, status, updated_at)
  values ('mar-vista-rec', test.get('A')::uuid, 'tennis', p_start, 4, p_status, p_changed) returning id into v;
  insert into public.pickup_attendees (pickup_id, player_id, status) values
    (v, test.get('A')::uuid, 'owner'), (v, test.get('B')::uuid, 'joined'), (v, test.get('C')::uuid, 'invited');
  perform test.set(p_key, v::text);
end $$;
create function pg_temp.asked(p_key text) returns boolean language sql as $$ select ask_court from public.my_pickups where id = test.get(p_key)::uuid $$;
delete from public.court_reports;
select pg_temp.game('q_next', now() + interval '1 hour', 'open'), pg_temp.game('q_now', now() - interval '30 minutes'),
       pg_temp.game('q_done', now() - interval '30 minutes', 'closed'), pg_temp.game('q_2h', now() - interval '2 hours'),
       pg_temp.game('q_called_off', now() - interval '2 hours', 'cancelled', now() - interval '5 hours'),
       pg_temp.game('q_gave_up', now() - interval '2 hours', 'cancelled', now() - interval '1 hour'),
       pg_temp.game('q_old', now() - interval '8 days', 'closed');

select test.login(test.get('A')::uuid);
select test.check(not pg_temp.asked('q_next') and not pg_temp.asked('q_now'), 'nobody is asked before the game or in its first hour');
select test.check(pg_temp.asked('q_2h') and pg_temp.asked('q_done'), 'asked an hour after the start, or as soon as the result is in');
select test.check(pg_temp.asked('q_gave_up') and not pg_temp.asked('q_called_off'), 'a game cancelled after its start is asked about, one called off before is not');
select test.check(not pg_temp.asked('q_old'), 'not asked after a week');
select test.expect_error($$select public.answer_court(test.get('q_next')::uuid, 'open')$$, 'pickup_not_in_progress', 'no answer before the start');
select test.expect_error($$select public.answer_court(test.get('q_old')::uuid, 'open')$$, 'pickup_not_in_progress', 'no answer after a week');
select test.expect_error($$select public.answer_court(test.get('q_2h')::uuid, null)$$, '23502', 'an answer is needed');
select test.expect_error($$update public.pickups set court_status = 'open'$$, '42501', 'the answer is written through answer_court only');

select test.login(test.get('C')::uuid);
select test.check(not pg_temp.asked('q_2h'), 'an invited player who never joined is not asked');
select test.expect_error($$select public.answer_court(test.get('q_2h')::uuid, 'open')$$, 'not_an_attendee', 'nor can they answer');

select test.login(test.get('B')::uuid);
select test.check(pg_temp.asked('q_2h'), 'a player who joined is asked too');
select public.answer_court(test.get('q_2h')::uuid, 'full');
select test.check(not pg_temp.asked('q_2h'), 'answered');
select test.login(test.get('A')::uuid);
select test.check(not pg_temp.asked('q_2h'), 'one answer settles it for the whole group');
select public.answer_court(test.get('q_2h')::uuid, 'open');
select test.admin();
select test.check((select count(*) = 1 and bool_and(status = 'full' and reporter_id = test.get('B')::uuid and court_id = 'mar-vista-rec' and created_at = now() - interval '2 hours') from public.court_reports),
  'one game is one report, the first answer, stamped with the hour of the game');

-- Saturday games at 9 AM, answered days later by two players, and an older report: the record shows.
delete from public.court_reports;
select pg_temp.game('s' || n, (date_trunc('week', now() at time zone 'America/Los_Angeles') + interval '-2 days 9 hours') at time zone 'America/Los_Angeles', 'closed') from generate_series(1, 2) n;
select test.login(test.get('A')::uuid); select public.answer_court(test.get('s1')::uuid, 'full');
select test.login(test.get('B')::uuid); select public.answer_court(test.get('s2')::uuid, 'full');
select test.admin();
insert into public.court_reports (court_id, reporter_id, status, created_at) select court_id, reporter_id, 'open', created_at - interval '7 days' from public.court_reports limit 1;
select test.anon();
select test.check((select history from public.courts_live where id = 'mar-vista-rec') = '[{"weekend": true, "band": 1, "reports": 3, "said_open": 1, "said_full": 2}]'::jsonb, 'answers reach the walk-on record in the hours of the games');
select test.expect_error($$select public.answer_court(test.get('s2')::uuid, 'open')$$, '42501', 'a visitor without a session cannot answer');
rollback;
