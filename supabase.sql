-- ============================================================
--  ZŁOTA PIŁKA – baza głosów (Supabase → SQL Editor → wklej całość → Run)
--  Przed uruchomieniem zmień rzeczy oznaczone  >>> ZMIEŃ <<<
--
--  Dwa etapy:
--   1. do voting_ends  – głosowanie w kategoriach
--   2. do final_ends   – finał Złotej Piłki: głosuje się tylko na klipy,
--                        które wygrały swoje kategorie
-- ============================================================

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  access_code text not null,
  voting_ends timestamptz not null,
  final_ends timestamptz not null,
  main_category text not null default 'zlota-pilka',
  results_public boolean not null default false
);

insert into public.settings (access_code, voting_ends, final_ends, main_category)
values (
  'ballondor2026',                 -- >>> ZMIEŃ <<< kod, który wrzucisz na #ballon-dor
  '2026-12-25 23:59:00+01',        -- >>> ZMIEŃ <<< koniec głosowania w kategoriach (to samo co glosowanieDo w config.js)
  '2026-12-27 23:59:00+01',        -- >>> ZMIEŃ <<< koniec finału (to samo co finalDo w config.js)
  'zlota-pilka'                    -- id nagrody głównej z config.js
)
on conflict (id) do nothing;

-- Prowadzący (tylko oni widzą wyniki przed galą)
create table if not exists public.admins (
  discord_id text primary key
);
insert into public.admins (discord_id)
values ('485078628388962314')      -- >>> ZMIEŃ <<< Twoje Discord ID (PPM na siebie → Kopiuj ID użytkownika)
on conflict do nothing;

-- Kto wpisał poprawny kod
create table if not exists public.members (
  user_id uuid primary key references auth.users on delete cascade,
  joined_at timestamptz not null default now()
);

-- Głosy: 1 osoba = 1 głos na kategorię (zmiana głosu nadpisuje poprzedni)
create table if not exists public.votes (
  user_id uuid not null references auth.users on delete cascade,
  category text not null,
  nominee text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, category)
);

-- ---------- bezpieczeństwo ----------
alter table public.settings enable row level security;
alter table public.admins   enable row level security;
alter table public.members  enable row level security;
alter table public.votes    enable row level security;

drop policy if exists "own membership" on public.members;
create policy "own membership" on public.members for select to authenticated using (auth.uid() = user_id);

drop policy if exists "own votes" on public.votes;
create policy "own votes" on public.votes for select to authenticated using (auth.uid() = user_id);

-- ---------- funkcje ----------
create or replace function public.my_discord_id()
returns text language sql stable security definer set search_path = '' as $$
  select i.provider_id from auth.identities i
  where i.user_id = auth.uid() and i.provider = 'discord'
  limit 1
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.discord_id = public.my_discord_id())
$$;

create or replace function public.join_gala(code text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Najpierw zaloguj się przez Discord'; end if;
  if upper(trim(code)) is distinct from upper((select s.access_code from public.settings s where s.id = 1)) then
    return false;
  end if;
  insert into public.members (user_id) values (auth.uid()) on conflict do nothing;
  return true;
end $$;

-- Finaliści Złotej Piłki: zwycięzcy wszystkich pozostałych kategorii (przy remisie wszyscy remisujący).
-- Znani dopiero po zamknięciu głosowania w kategoriach (prowadzący widzą wcześniej).
drop function if exists public.get_finalists();
create or replace function public.get_finalists()
returns table (nominee text)
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.settings;
begin
  select * into s from public.settings where id = 1;
  if now() <= s.voting_ends and not public.is_admin() then
    raise exception 'Finaliści będą znani po zakończeniu głosowania w kategoriach';
  end if;
  return query
    with c as (
      select v.category, v.nominee, count(*) as n
      from public.votes v
      where v.category <> s.main_category
      group by v.category, v.nominee
    ), m as (
      select c.category, max(c.n) as mx from c group by c.category
    )
    select distinct c.nominee from c join m on m.category = c.category and c.n = m.mx;
end $$;

-- Oddanie / zmiana głosu
create or replace function public.cast_vote(p_category text, p_nominee text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.settings;
begin
  if auth.uid() is null then raise exception 'Najpierw zaloguj się przez Discord'; end if;
  if not exists (select 1 from public.members m where m.user_id = auth.uid()) then
    raise exception 'Najpierw wpisz kod dostępu';
  end if;
  if coalesce(length(p_category), 0) not between 1 and 64 or coalesce(length(p_nominee), 0) not between 1 and 64 then
    raise exception 'Nieprawidłowy głos';
  end if;
  select * into s from public.settings where id = 1;
  if p_category = s.main_category then
    if now() <= s.voting_ends then raise exception 'Finał Złotej Piłki jeszcze się nie zaczął'; end if;
    if now() > s.final_ends then raise exception 'Finał jest już zamknięty'; end if;
    if not exists (select 1 from public.get_finalists() f where f.nominee = p_nominee) then
      raise exception 'Ten klip nie jest w finale';
    end if;
  else
    if now() > s.voting_ends then raise exception 'Głosowanie w kategoriach jest już zamknięte'; end if;
  end if;
  insert into public.votes (user_id, category, nominee)
  values (auth.uid(), p_category, p_nominee)
  on conflict (user_id, category) do update set nominee = excluded.nominee, updated_at = now();
end $$;

-- Publiczne info: terminy, czy wyniki są jawne, frekwencja
create or replace function public.get_public_info()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'voting_ends', s.voting_ends,
    'final_ends', s.final_ends,
    'main_category', s.main_category,
    'results_public', s.results_public,
    'turnout', (select count(distinct v.user_id) from public.votes v)
  )
  from public.settings s where s.id = 1
$$;

-- Wyniki: tylko dla prowadzących, a po gali (results_public = true) dla wszystkich
create or replace function public.get_results()
returns table (category text, nominee text, votes bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.is_admin() or coalesce((select s.results_public from public.settings s where s.id = 1), false)) then
    raise exception 'Wyniki są tajne do gali 🤫';
  end if;
  return query
    select v.category, v.nominee, count(*)::bigint
    from public.votes v
    group by v.category, v.nominee
    order by v.category, 3 desc;
end $$;

-- Uprawnienia do funkcji
revoke execute on function public.my_discord_id(), public.is_admin(), public.join_gala(text),
  public.cast_vote(text, text), public.get_results(), public.get_public_info(), public.get_finalists() from public, anon;
grant execute on function public.join_gala(text), public.cast_vote(text, text), public.get_results(),
  public.get_public_info(), public.get_finalists() to authenticated;
grant execute on function public.get_public_info(), public.get_finalists() to anon;

-- ============================================================
--  PRZYDATNE KOMENDY (uruchamiasz osobno, kiedy trzeba)
-- ============================================================
-- Po gali – pokaż wyniki wszystkim na stronie:
--   update public.settings set results_public = true;
--
-- Przesuń terminy:
--   update public.settings set voting_ends = '2026-12-22 23:59:00+01', final_ends = '2026-12-27 23:59:00+01';
--
-- Zmień kod:
--   update public.settings set access_code = 'NOWY-KOD';
--
-- Podejrzyj wyniki ręcznie:
--   select category, nominee, count(*) from public.votes group by 1, 2 order by 1, 3 desc;
