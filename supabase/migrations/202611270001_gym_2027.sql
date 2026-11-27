begin;

create schema if not exists gym_private;
revoke all on schema gym_private from public, anon, authenticated;

create table gym_private.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 32),
  share_workouts boolean not null default false,
  share_epoch uuid
);
create table gym_private.invites (
  owner uuid primary key references gym_private.profiles on delete cascade,
  code uuid not null unique,
  expires_at timestamptz not null
);
create table gym_private.friends (
  low uuid not null references gym_private.profiles on delete cascade,
  high uuid not null references gym_private.profiles on delete cascade,
  primary key (low, high),
  check (low < high)
);
create index gym_friends_high on gym_private.friends(high);
create table gym_private.workouts (
  owner uuid not null references gym_private.profiles on delete cascade,
  id text not null check (id ~ '^[0-9a-f]{64}$'),
  happened_at timestamptz not null,
  payload jsonb not null check (octet_length(payload::text) <= 16000),
  primary key (owner, id)
);
create index gym_workouts_time on gym_private.workouts(owner, happened_at desc);

create table public.gym_friend_events (
  id uuid primary key references auth.users on delete cascade,
  stamp uuid not null default gen_random_uuid()
);
alter table public.gym_friend_events enable row level security;
revoke all on public.gym_friend_events from public, anon, authenticated;
grant select on public.gym_friend_events to authenticated;
create policy gym_events_owner on public.gym_friend_events for select to authenticated using (id = (select auth.uid()));

create function gym_private.peers(person uuid) returns setof uuid
language sql stable set search_path = pg_catalog as $$
  select case when low = person then high else low end
  from gym_private.friends where low = person or high = person;
$$;
create function gym_private.notify(recipient uuid) returns void
language sql set search_path = pg_catalog as $$
  insert into public.gym_friend_events(id) values (recipient)
  on conflict (id) do update set stamp = gen_random_uuid();
$$;

create function public.gym_profile(name text) returns void
language plpgsql security definer set search_path = pg_catalog as $$
declare person uuid := auth.uid();
declare peer uuid;
begin
  if person is null then raise exception 'Authentication required'; end if;
  insert into gym_private.profiles(id, display_name) values (person, btrim(name))
  on conflict (id) do update set display_name = excluded.display_name;
  for peer in select gym_private.peers(person) order by 1 loop perform gym_private.notify(peer); end loop;
end;
$$;

create function public.gym_invite() returns jsonb
language plpgsql security definer set search_path = pg_catalog as $$
declare person uuid := auth.uid();
declare token uuid := gen_random_uuid();
declare expiration timestamptz := now() + interval '24 hours';
begin
  if person is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from gym_private.profiles where id = person) then raise exception 'Profile required'; end if;
  insert into gym_private.invites values (person, token, expiration)
  on conflict (owner) do update set code = excluded.code, expires_at = excluded.expires_at;
  return jsonb_build_object('code', token, 'expires_at', expiration);
end;
$$;

create function public.gym_redeem(token uuid) returns void
language plpgsql security definer set search_path = pg_catalog as $$
declare person uuid := auth.uid();
declare peer uuid;
begin
  if person is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from gym_private.profiles where id = person) then raise exception 'Profile required'; end if;
  delete from gym_private.invites where code = token and expires_at > now() and owner <> person returning owner into peer;
  if peer is null then raise exception 'Invite invalid or expired'; end if;
  insert into gym_private.friends values (least(person, peer), greatest(person, peer)) on conflict do nothing;
  perform gym_private.notify(least(person, peer));
  perform gym_private.notify(greatest(person, peer));
end;
$$;

create function public.gym_remove(peer uuid) returns void
language plpgsql security definer set search_path = pg_catalog as $$
declare person uuid := auth.uid();
begin
  if person is null then raise exception 'Authentication required'; end if;
  delete from gym_private.friends where low = least(person, peer) and high = greatest(person, peer);
  if found then
    perform gym_private.notify(least(person, peer));
    perform gym_private.notify(greatest(person, peer));
  end if;
end;
$$;

create function public.gym_sharing(enabled boolean) returns uuid
language plpgsql security definer set search_path = pg_catalog as $$
declare person uuid := auth.uid();
declare peer uuid;
declare consent uuid;
begin
  if person is null then raise exception 'Authentication required'; end if;
  update gym_private.profiles
  set share_workouts = enabled, share_epoch = case when enabled then coalesce(share_epoch, gen_random_uuid()) else null end
  where id = person returning share_epoch into consent;
  if not found then raise exception 'Profile required'; end if;
  if not enabled then delete from gym_private.workouts where owner = person; end if;
  for peer in select gym_private.peers(person) order by 1 loop perform gym_private.notify(peer); end loop;
  return consent;
end;
$$;

create function public.gym_publish(expected_owner uuid, consent uuid, batch jsonb) returns void
language plpgsql security definer set search_path = pg_catalog as $$
declare person uuid := auth.uid();
declare current_consent uuid;
declare peer uuid;
declare changed integer;
begin
  if person is null then raise exception 'Authentication required'; end if;
  if person <> expected_owner or expected_owner is null then raise exception 'Account changed'; end if;
  select share_epoch into current_consent from gym_private.profiles where id = person and share_workouts for update;
  if current_consent is null then raise exception 'Sharing disabled'; end if;
  if current_consent is distinct from consent then raise exception 'Device consent expired'; end if;
  if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch) > 30 or octet_length(batch::text) > 250000 then
    raise exception 'Invalid batch';
  end if;
  if exists (select 1 from jsonb_array_elements(batch) item where
    jsonb_typeof(item->'time') is distinct from 'number' or
    (item->>'time')::numeric not between 0 and 4102444800000 or
    jsonb_typeof(item->'sets') is distinct from 'object' or
    jsonb_typeof(item->'day') is distinct from 'number' or
    (item->>'day') not in ('0','1','2','3') or
    jsonb_typeof(item->'cardio') is distinct from 'boolean' or
    jsonb_typeof(item->'selected') is distinct from 'object') then
    raise exception 'Invalid workout';
  end if;
  if exists (select 1 from jsonb_array_elements(batch) as batch_item(item)
    cross join lateral jsonb_each(item->'sets') as workout_set(slot, value)
    where slot !~ '^[0-7]-[0-2]$' or jsonb_typeof(value) is distinct from 'object'
      or jsonb_typeof(value->'kg') is distinct from 'string' or char_length(value->>'kg') > 8
      or value->>'kg' !~ '^[0-9]*([,.][0-9]*)?$'
      or jsonb_typeof(value->'reps') is distinct from 'string' or value->>'reps' !~ '^[0-9]{0,4}$'
      or value->'done' is distinct from 'true'::jsonb
      or (value - 'kg' - 'reps' - 'done') <> '{}'::jsonb) then
    raise exception 'Invalid set';
  end if;
  if exists (select 1 from jsonb_array_elements(batch) as batch_item(item)
    cross join lateral jsonb_each(item->'selected') as alternative(slot, value)
    where slot !~ '^[0-7]$' or jsonb_typeof(value) is distinct from 'string' or char_length(value #>> '{}') > 50) then
    raise exception 'Invalid exercise selection';
  end if;
  insert into gym_private.workouts(owner, id, happened_at, payload)
  select person, item->>'id', to_timestamp((item->>'time')::double precision / 1000),
    jsonb_build_object('day', item->'day', 'time', item->'time', 'sets', item->'sets', 'cardio', item->'cardio', 'selected', item->'selected')
  from jsonb_array_elements(batch) item
  on conflict (owner, id) do nothing;
  get diagnostics changed = row_count;
  if changed > 0 then
    for peer in select gym_private.peers(person) order by 1 loop perform gym_private.notify(peer); end loop;
  end if;
end;
$$;

create function public.gym_friends() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare person uuid := auth.uid();
begin
  if person is null then raise exception 'Authentication required'; end if;
  return jsonb_build_object(
    'profile', (select jsonb_build_object('name', display_name, 'sharing', share_workouts, 'epoch', share_epoch) from gym_private.profiles where id = person),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'sharing', p.share_workouts)
      order by p.display_name, p.id) from gym_private.profiles p where p.id in (select gym_private.peers(person))), '[]'::jsonb));
end;
$$;

create function public.gym_feed(peer uuid, since timestamptz, before_time timestamptz default null, before_id text default null) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog as $$
declare person uuid := auth.uid();
begin
  if person is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from gym_private.friends where low = least(person, peer) and high = greatest(person, peer)) or
    not exists (select 1 from gym_private.profiles where id = peer and share_workouts) then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(payload || jsonb_build_object('id', id) order by happened_at desc, id desc) from
    (select id, happened_at, payload from gym_private.workouts
     where owner = peer and happened_at >= since and (before_time is null or (happened_at, id) < (before_time, before_id))
     order by happened_at desc, id desc limit 100) page), '[]'::jsonb);
end;
$$;

revoke all on all tables in schema gym_private from public, anon, authenticated;
revoke all on all functions in schema gym_private from public, anon, authenticated;
revoke all on function public.gym_profile(text), public.gym_invite(), public.gym_redeem(uuid), public.gym_remove(uuid),
  public.gym_sharing(boolean), public.gym_publish(uuid, uuid, jsonb), public.gym_friends(), public.gym_feed(uuid, timestamptz, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.gym_profile(text), public.gym_invite(), public.gym_redeem(uuid), public.gym_remove(uuid),
  public.gym_sharing(boolean), public.gym_publish(uuid, uuid, jsonb), public.gym_friends(), public.gym_feed(uuid, timestamptz, timestamptz, text)
  to authenticated;

alter publication supabase_realtime add table public.gym_friend_events;

commit;
