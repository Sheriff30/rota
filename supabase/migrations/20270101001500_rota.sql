-- Rota, in its own schema: the Supabase project is shared by the portfolio's apps.
create schema if not exists rota;
grant usage on schema rota to anon, authenticated, service_role;
create extension if not exists btree_gist with schema extensions;

create table rota.people (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  role text not null check (char_length(role) between 1 and 30),
  -- What they are meant to work in a week.
  hours smallint not null default 40 check (hours between 0 and 80),
  -- Their own page. It can't be guessed.
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default clock_timestamp(),
  unique (owner_id, id)
);
-- `starts` and `ends` are minutes from the day's midnight; a night shift ends after 1440.
create table rota.shifts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Nobody yet: open to whoever wants it.
  person_id uuid,
  role text not null check (char_length(role) between 1 and 30),
  day date not null,
  starts smallint not null check (starts between 0 and 1439),
  ends smallint not null,
  is_published boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  check (ends > starts and ends - starts <= 960),
  foreign key (owner_id, person_id) references rota.people (owner_id, id) on delete set null (person_id),
  -- Nobody is in two places at once.
  constraint shifts_one_at_a_time exclude using gist (person_id extensions.gist_uuid_ops with =,
    tsrange(day + starts * interval '1 minute', day + ends * interval '1 minute') with &&) where (person_id is not null)
);
create table rota.leave (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  person_id uuid not null,
  first_day date not null,
  last_day date not null,
  reason text not null default '' check (char_length(reason) <= 200),
  status text not null default 'asked' check (status in ('asked', 'granted', 'refused')),
  created_at timestamptz not null default clock_timestamp(),
  check (last_day between first_day and first_day + 60),
  foreign key (owner_id, person_id) references rota.people (owner_id, id) on delete cascade
);
create index people_owner_idx on rota.people (owner_id, created_at);
create index shifts_owner_idx on rota.shifts (owner_id, day);
create index leave_owner_idx on rota.leave (owner_id, status, first_day);
create index leave_person_idx on rota.leave (owner_id, person_id);

alter table rota.people enable row level security;
alter table rota.shifts enable row level security;
alter table rota.leave enable row level security;
grant select, delete, insert (name, role, hours), update (name, role, hours) on rota.people to authenticated;
grant select, delete, insert (person_id, role, day, starts, ends), update (person_id, role, day, starts, ends) on rota.shifts to authenticated;
grant select, update (status) on rota.leave to authenticated;
grant all on all tables in schema rota to service_role;
create policy "People keep their team" on rota.people for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "People plan their shifts" on rota.shifts for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "People answer for time off" on rota.leave for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Someone who is away can't be given a shift, whoever tries.
create function rota.respect_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from rota.leave l where l.person_id = new.person_id and l.status = 'granted' and new.day between l.first_day and l.last_day) then
    raise exception 'On leave' using errcode = '55000';
  end if;
  return new;
end $$;
create trigger shifts_respect_leave before insert or update of person_id, day on rota.shifts for each row when (new.person_id is not null) execute function rota.respect_leave();
-- And when time off is granted, the shifts in it are open again.
create function rota.free_shifts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update rota.shifts set person_id = null where person_id = new.person_id and day between new.first_day and new.last_day;
  return new;
end $$;
create trigger leave_free_shifts after insert or update of status on rota.leave for each row when (new.status = 'granted') execute function rota.free_shifts();

create function rota.publish_week(monday date) returns integer
language sql security definer set search_path = '' as $$
  with done as (update rota.shifts set is_published = true where owner_id = (select auth.uid()) and day between monday and monday + 6 and not is_published returning 1)
  select count(*)::integer from done;
$$;
-- The week before, once more. What clashes, or falls on someone's time off, comes without a name.
create function rota.copy_week(monday date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  s rota.shifts;
  n integer := 0;
begin
  if exists (select 1 from rota.shifts where owner_id = me and day between monday and monday + 6) then raise exception 'Not empty' using errcode = '55000'; end if;
  for s in select * from rota.shifts where owner_id = me and day between monday - 7 and monday - 1 loop
    begin
      insert into rota.shifts (owner_id, person_id, role, day, starts, ends) values (me, s.person_id, s.role, s.day + 7, s.starts, s.ends);
    exception when object_not_in_prerequisite_state or exclusion_violation then
      insert into rota.shifts (owner_id, role, day, starts, ends) values (me, s.role, s.day + 7, s.starts, s.ends);
    end;
    n := n + 1;
  end loop;
  return n;
end $$;

-- For whoever has a person's link: their own shifts, and the open ones of their role.
create function rota.my_page(token text, today date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'role', p.role, 'hours', p.hours,
    'shifts', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'starts', s.starts, 'ends', s.ends) order by s.day, s.starts) from rota.shifts s
      where s.person_id = p.id and s.is_published and s.day between today - 7 and today + 28), '[]'),
    'open', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'starts', s.starts, 'ends', s.ends) order by s.day, s.starts) from rota.shifts s
      where s.owner_id = p.owner_id and s.person_id is null and s.role = p.role and s.is_published and s.day between today and today + 28), '[]'),
    'leave', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'firstDay', l.first_day, 'lastDay', l.last_day, 'status', l.status, 'reason', l.reason) order by l.first_day desc) from rota.leave l
      where l.person_id = p.id and l.last_day >= today - 30), '[]'))
  from rota.people p where p.token = my_page.token;
$$;
create function rota.take_shift(token text, shift uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p rota.people;
begin
  select * into p from rota.people where people.token = take_shift.token;
  -- The first one to ask has it.
  update rota.shifts s set person_id = p.id where s.id = shift and s.owner_id = p.owner_id and s.role = p.role and s.person_id is null and s.is_published;
  if not found then raise exception 'Taken' using errcode = 'P0002'; end if;
end $$;
create function rota.ask_leave(token text, first_day date, last_day date, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p rota.people;
begin
  select * into p from rota.people where people.token = ask_leave.token;
  if not found then raise exception 'No such page' using errcode = 'P0002'; end if;
  if (select count(*) from rota.leave l where l.person_id = p.id and l.status = 'asked') >= 10 then raise exception 'Too many' using errcode = '54000'; end if;
  insert into rota.leave (owner_id, person_id, first_day, last_day, reason) values (p.owner_id, p.id, ask_leave.first_day, ask_leave.last_day, btrim(ask_leave.reason));
end $$;

-- Sample data for someone trying the app without an account: a bakery's last week and this one. Once each.
create function rota.fill_demo(language text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  is_ar boolean := language = 'ar';
  monday date := date_trunc('week', current_date)::date;
  bake text := case when is_ar then 'فرن' else 'Oven' end;
  shop text := case when is_ar then 'بيع' else 'Counter' end;
  ride text := case when is_ar then 'توصيل' else 'Delivery' end;
  r record;
  who uuid;
  d integer;
  k integer;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from rota.people where owner_id = me) then return; end if;
  for r in select * from (values
    (0, 'Omar Fouad', 'عمر فؤاد', bake, 40, 240, 720, array[0,1,2,3,4]), (1, 'Kenji Mori', 'كينجي موري', bake, 32, 300, 780, array[1,2,4,5]),
    (2, 'Luis Moreno', 'لويس مورينو', shop, 40, 420, 900, array[0,1,2,3,5]), (3, 'Adam Cole', 'آدم كول', shop, 24, 840, 1200, array[0,2,4,5]),
    (4, 'Tariq Aziz', 'طارق عزيز', shop, 36, 780, 1260, array[1,3,4,6]), (5, 'Marek Novak', 'ماريك نوفاك', ride, 40, 360, 840, array[0,1,3,4,5]),
    (6, 'Samir Khalil', 'سمير خليل', ride, 20, 960, 1260, array[2,4,5,6])
  ) as v (n, en, ar, role, hours, starts, ends, days) order by n loop
    insert into rota.people (owner_id, name, role, hours) values (me, case when is_ar then r.ar else r.en end, r.role, r.hours) returning id into who;
    foreach d in array r.days loop
      for k in 0..1 loop
        insert into rota.shifts (owner_id, person_id, role, day, starts, ends, is_published) values (me, who, r.role, monday - 7 + k * 7 + d, r.starts, r.ends, true);
      end loop;
    end loop;
    if r.n = 1 then insert into rota.leave (owner_id, person_id, first_day, last_day, reason) values (me, who, monday + 11, monday + 13, case when is_ar then 'زفاف أخي' else 'My brother’s wedding' end); end if;
    if r.n = 6 then
      insert into rota.leave (owner_id, person_id, first_day, last_day, reason) values (me, who, monday + 8, monday + 8, case when is_ar then 'موعد عند الطبيب' else 'Dentist' end);
      insert into rota.leave (owner_id, person_id, first_day, last_day, status) values (me, who, monday, monday + 1, 'granted');
    end if;
  end loop;
  insert into rota.shifts (owner_id, role, day, starts, ends, is_published) values (me, bake, monday + 6, 300, 780, true), (me, shop, monday + 6, 480, 840, false), (me, bake, monday + 3, 240, 600, false);
end $$;

revoke execute on all functions in schema rota from public;
grant execute on function rota.my_page, rota.take_shift, rota.ask_leave to anon, authenticated;
grant execute on function rota.publish_week, rota.copy_week, rota.fill_demo to authenticated;
