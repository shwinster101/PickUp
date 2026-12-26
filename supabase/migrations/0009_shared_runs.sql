-- 0009 — Shared Run (v1.8.0): two or more players on one court run. When one finds a court full, everyone moves on.
-- Only courts are shared, never a position. Whoever holds the link is in, like a pickup's share link; the table
-- itself is closed, so runs cannot be listed.
create table public.court_runs (
  token      text primary key default encode(gen_random_bytes(16), 'hex'),
  court_id   text not null references public.courts (id),
  tried      text[] not null default '{}' check (octet_length(array_to_string(tried, ',')) < 4000),
  filters    jsonb not null default '{}' check (octet_length(filters::text) < 500),
  members    uuid[] not null,
  state      text not null default 'on' check (state in ('on', 'got', 'over')),
  moved_by   uuid,
  found_full boolean not null default false,
  created_at timestamptz not null default now()
);
comment on table public.court_runs is 'A court run shared by link. on = under way, got = somebody has a court, over = no court left nearby. Rows live a day.';
alter table public.court_runs enable row level security;
revoke all on public.court_runs from public, anon, authenticated;

-- What one member sees of a run. Internal.
create function public.run_for(r public.court_runs, p_uid uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('token', r.token, 'court_id', r.court_id, 'tried', r.tried, 'filters', r.filters, 'state', r.state,
    'others', cardinality(r.members) - 1, 'by_me', r.moved_by is not distinct from p_uid, 'found_full', r.found_full)
$$;
revoke all on function public.run_for(public.court_runs, uuid) from public, anon, authenticated;

create function public.share_run(p_court_id text, p_tried text[], p_filters jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_run public.court_runs;
begin
  if v_uid is null then
    raise exception 'auth_required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.courts where id = p_court_id and is_active and tier <> 'private') then
    raise exception 'unknown_court' using errcode = 'P0002';
  end if;
  if (select count(*) from public.court_runs where members[1] = v_uid and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'too_many_runs' using errcode = 'P0001';
  end if;
  delete from public.court_runs where created_at < now() - interval '1 day';
  insert into public.court_runs (court_id, tried, filters, members)
  values (p_court_id, coalesce(p_tried, '{}'), coalesce(p_filters, '{}'), array[v_uid]) returning * into v_run;
  return public.run_for(v_run, v_uid);
end $$;

-- Opens the link, and reads the run again afterwards. A run is over after three hours.
create function public.join_run(p_token text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_run public.court_runs;
begin
  if v_uid is null then
    raise exception 'auth_required' using errcode = '42501';
  end if;
  select * into v_run from public.court_runs where token = p_token and created_at > now() - interval '3 hours';
  if not found then
    raise exception 'unknown_run' using errcode = 'P0002';
  end if;
  if v_uid = any (v_run.members) then
    return public.run_for(v_run, v_uid);
  end if;
  update public.court_runs set members = case when v_uid = any (members) then members else members || v_uid end
  where token = p_token and cardinality(members) < 8 returning * into v_run;
  if not found then
    raise exception 'run_full' using errcode = 'P0001';
  end if;
  return public.run_for(v_run, v_uid);
end $$;

-- p_from is the court the player was looking at. If the run has left it already, nothing changes: two players
-- tapping "It's full" together move one court on, not two.
create function public.move_run(p_token text, p_from text, p_to text, p_state text, p_found_full boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_run public.court_runs;
begin
  if v_uid is null then
    raise exception 'auth_required' using errcode = '42501';
  end if;
  select * into v_run from public.court_runs
  where token = p_token and created_at > now() - interval '3 hours' and v_uid = any (members) for update;
  if not found then
    raise exception 'unknown_run' using errcode = 'P0002';
  end if;
  if v_run.state <> 'on' or v_run.court_id <> p_from then
    return public.run_for(v_run, v_uid);
  end if;
  if p_state = 'on' then
    if p_to = p_from or p_to = any (v_run.tried)
       or not exists (select 1 from public.courts where id = p_to and is_active and tier <> 'private') then
      raise exception 'unknown_court' using errcode = 'P0002';
    end if;
    update public.court_runs set tried = tried || court_id, court_id = p_to, moved_by = v_uid, found_full = coalesce(p_found_full, false)
    where token = p_token returning * into v_run;
  else
    update public.court_runs set state = p_state, moved_by = v_uid, found_full = coalesce(p_found_full, false)
    where token = p_token returning * into v_run;
  end if;
  return public.run_for(v_run, v_uid);
end $$;

revoke all on function public.share_run(text, text[], jsonb), public.join_run(text), public.move_run(text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.share_run(text, text[], jsonb), public.join_run(text), public.move_run(text, text, text, text, boolean) to authenticated;
