-- 0008 — "Did you get a court?" after every pickup (v1.6.0). The game is where the walk-on record comes from.
-- The first player to answer settles it for the group: one game is one visit, so it is one report, stamped with
-- the hour the game started and not the hour somebody tapped.
alter table public.pickups add column court_status public.report_status;
comment on column public.pickups.court_status is 'What the players found: open = right away, toss = after a wait, full = no court. Null until one of them answers. Written by answer_court().';

create function public.answer_court(p_pickup_id uuid, p_status public.report_status)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public.require_profile();
  v_p   public.pickups;
begin
  select * into v_p from public.pickups where id = p_pickup_id for update;
  if not found then
    raise exception 'unknown_pickup' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.pickup_attendees
                 where pickup_id = p_pickup_id and player_id = v_uid and status in ('owner', 'joined')) then
    raise exception 'not_an_attendee' using errcode = '42501';
  end if;
  if v_p.starts_at not between now() - interval '7 days' and now() then
    raise exception 'pickup_not_in_progress' using errcode = 'P0001';
  end if;
  if v_p.court_status is not null then
    return;
  end if;
  update public.pickups set court_status = p_status where id = p_pickup_id;
  insert into public.court_reports (court_id, reporter_id, status, created_at)
  values (v_p.court_id, v_uid, p_status, v_p.starts_at);
end $$;
revoke all on function public.answer_court(uuid, public.report_status) from public, anon, authenticated;
grant execute on function public.answer_court(uuid, public.report_status) to authenticated;

-- my_pickups as in 0002, plus ask_court: ask an hour after the start, or as soon as the game is closed. A game
-- cancelled after it started is asked about too: "no court" is a common reason, and leaving those out would
-- make every court look easier than it is.
create or replace view public.my_pickups with (security_invoker = true) as
select
  p.id, p.court_id, c.name as court_name, p.sport::text as sport, p.starts_at, p.ends_at, p.capacity,
  p.note, p.status::text as status, p.share_token, p.organiser_id, p.winning_team_no, p.mvp_id,
  a.status::text as my_status, a.team_no as my_team_no,
  public.joined_count(p.id) as joined_count,
  a.status in ('owner', 'joined') and p.court_status is null and p.starts_at > now() - interval '7 days'
    and case p.status when 'closed' then true
                      when 'cancelled' then p.updated_at >= p.starts_at
                      else p.starts_at <= now() - interval '1 hour' end as ask_court
from public.pickup_attendees a
join public.pickups p on p.id = a.pickup_id
join public.courts c on c.id = p.court_id
where a.player_id = auth.uid();
grant select on public.my_pickups to authenticated;
