-- Shared Run (0009): who is in, what one tap does to everybody, and what cannot be read. Players from t_020: A, B, C; D has no profile.
\set ON_ERROR_STOP on

begin;
create function pg_temp.r(p_what text) returns text language sql as $$ select public.join_run(test.get('run')) ->> p_what $$;
create function pg_temp.others(p_n int) returns uuid[] language sql as $$ select array_agg(gen_random_uuid()) from generate_series(1, p_n) $$;

select test.login(test.get('A')::uuid);
select test.set('run', public.share_run('mar-vista-rec', '{}', '{"sport": "tennis"}') ->> 'token');
select test.check(test.get('run') ~ '^[0-9a-f]{32}$' and pg_temp.r('others') = '0', 'a run gets a link nobody can guess, and starts with one player');
select test.expect_error($$select public.share_run('no-such-court', '{}', '{}')$$, 'unknown_court', 'a run starts at a real court');
select test.expect_error($$select public.share_run('mar-vista-rec', array[repeat('x', 5000)], '{}')$$, '23514', 'no room for anything but courts');
select test.expect_error($$select * from public.court_runs$$, '42501', 'runs cannot be listed');

select test.login(test.get('D')::uuid);
select test.expect_error($$select public.move_run(test.get('run'), 'mar-vista-rec', 'memorial-park-sm', 'on', true)$$, 'unknown_run', 'a stranger to the run cannot move it');
select test.check(pg_temp.r('court_id') = 'mar-vista-rec' and pg_temp.r('others') = '1' and pg_temp.r('others') = '1' and public.join_run(test.get('run')) -> 'filters' = '{"sport": "tennis"}', 'the link lets a partner in, once, without a profile');

select test.login(test.get('A')::uuid);
select test.expect_error($$select public.move_run(test.get('run'), 'mar-vista-rec', 'no-such-court', 'on', true)$$, 'unknown_court', 'it moves to real courts only');
select test.check(public.move_run(test.get('run'), 'mar-vista-rec', 'memorial-park-sm', 'on', true) ->> 'by_me' = 'true', 'one player finds it full');
select test.login(test.get('D')::uuid);
select test.check(pg_temp.r('court_id') = 'memorial-park-sm' and pg_temp.r('tried') = '["mar-vista-rec"]' and pg_temp.r('found_full') = 'true' and pg_temp.r('by_me') = 'false', 'and the partner sees where to go and why');
select test.check(public.move_run(test.get('run'), 'mar-vista-rec', 'griffith-park-riverside', 'on', true) ->> 'court_id' = 'memorial-park-sm', 'two taps at the same court move one court on, not two');
select test.expect_error($$select public.move_run(test.get('run'), 'memorial-park-sm', 'mar-vista-rec', 'on', false)$$, 'unknown_court', 'never back to a court already tried');
select test.expect_error($$select public.move_run(test.get('run'), 'memorial-park-sm', null, 'nonsense', false)$$, '23514', 'only the known endings');
select test.check(public.move_run(test.get('run'), 'memorial-park-sm', null, 'got', false) ->> 'state' = 'got', 'a court ends the run');
select test.login(test.get('A')::uuid);
select test.check(pg_temp.r('state') = 'got' and public.move_run(test.get('run'), 'memorial-park-sm', 'griffith-park-riverside', 'on', true) ->> 'state' = 'got', 'for everybody, and it stays ended');

select test.admin();
update public.court_runs set members = members || pg_temp.others(6) where token = test.get('run');
select test.login(test.get('C')::uuid);
select test.expect_error($$select public.join_run(test.get('run'))$$, 'run_full', 'eight players at most');
select test.admin();
update public.court_runs set created_at = now() - interval '4 hours' where token = test.get('run');
select test.login(test.get('A')::uuid);
select test.expect_error($$select public.join_run(test.get('run'))$$, 'unknown_run', 'over after three hours');
select test.admin();
update public.court_runs set created_at = now() - interval '2 days' where token = test.get('run');
select test.login(test.get('A')::uuid);
select count(public.share_run('mar-vista-rec', '{}', '{}')) from generate_series(1, 19);
select test.admin();
select test.check(not exists (select 1 from public.court_runs where token = test.get('run')), 'and gone after a day');
select test.login(test.get('A')::uuid);
select count(public.share_run('mar-vista-rec', '{}', '{}'));
select test.expect_error($$select public.share_run('mar-vista-rec', '{}', '{}')$$, 'too_many_runs', 'twenty an hour at most');
select test.anon();
select test.expect_error($$select public.join_run('x')$$, '42501', 'a session is needed');
rollback;
