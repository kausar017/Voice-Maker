-- Voice-Maker Supabase schema.
-- Run this once in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe to re-run: tables use IF NOT EXISTS and policies are recreated.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Voice-Maker user',
  avatar_url text,
  -- 0 = review never asked, 1 = asked at 20 and dismissed,
  -- 2 = reviewed or asked twice; never ask again.
  review_prompt_stage int not null default 0,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------- generations
create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  client_id text not null,
  title text not null,
  script_excerpt text not null default '',
  voice text not null,
  expression text,
  audio_path text not null,
  is_public boolean not null default false,
  play_count int not null default 0,
  like_count int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create index if not exists generations_public_rank_idx
  on public.generations (is_public, play_count desc, like_count desc);
create index if not exists generations_user_idx
  on public.generations (user_id, created_at desc);

-- ----------------------------------------------------------------- reviews
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------- likes
create table if not exists public.likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  generation_id uuid not null references public.generations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, generation_id)
);

-- Keep generations.like_count in sync with the likes table.
create or replace function public.sync_like_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.generations
      set like_count = like_count + 1
      where id = new.generation_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.generations
      set like_count = greatest(like_count - 1, 0)
      where id = old.generation_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists likes_sync_count on public.likes;
create trigger likes_sync_count
  after insert or delete on public.likes
  for each row execute function public.sync_like_count();

-- Play counter: anyone may count a play on a public voice (or their own).
create or replace function public.increment_play_count(generation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.generations
    set play_count = play_count + 1
    where id = generation_id
      and (is_public or user_id = auth.uid());
end;
$$;

grant execute on function public.increment_play_count(uuid) to anon, authenticated;

-- Auto-create a profile when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(new.email, '@', 1),
      'Voice-Maker user'
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------- row level security
alter table public.profiles enable row level security;
alter table public.generations enable row level security;
alter table public.reviews enable row level security;
alter table public.likes enable row level security;

-- Profiles: names/avatars are public (shown on cards and reviews);
-- only the owner can create or change their own profile.
drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public"
  on public.profiles for select using (true);

drop policy if exists "users insert own profile" on public.profiles;
create policy "users insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile"
  on public.profiles for update using (auth.uid() = id);

-- Generations: public rows are readable by everyone; private rows and all
-- writes belong to the owner only.
drop policy if exists "public or own generations readable" on public.generations;
create policy "public or own generations readable"
  on public.generations for select
  using (is_public or auth.uid() = user_id);

drop policy if exists "users insert own generations" on public.generations;
create policy "users insert own generations"
  on public.generations for insert with check (auth.uid() = user_id);

drop policy if exists "users update own generations" on public.generations;
create policy "users update own generations"
  on public.generations for update using (auth.uid() = user_id);

drop policy if exists "users delete own generations" on public.generations;
create policy "users delete own generations"
  on public.generations for delete using (auth.uid() = user_id);

-- Reviews: readable by everyone, one per user, owner-managed.
drop policy if exists "reviews are public" on public.reviews;
create policy "reviews are public"
  on public.reviews for select using (true);

drop policy if exists "users insert own review" on public.reviews;
create policy "users insert own review"
  on public.reviews for insert with check (auth.uid() = user_id);

drop policy if exists "users update own review" on public.reviews;
create policy "users update own review"
  on public.reviews for update using (auth.uid() = user_id);

drop policy if exists "users delete own review" on public.reviews;
create policy "users delete own review"
  on public.reviews for delete using (auth.uid() = user_id);

-- Likes: a user manages only their own likes.
drop policy if exists "users read own likes" on public.likes;
create policy "users read own likes"
  on public.likes for select using (auth.uid() = user_id);

drop policy if exists "users insert own likes" on public.likes;
create policy "users insert own likes"
  on public.likes for insert with check (auth.uid() = user_id);

drop policy if exists "users delete own likes" on public.likes;
create policy "users delete own likes"
  on public.likes for delete using (auth.uid() = user_id);

-- ------------------------------------------------------------- audio storage
-- Private bucket: files live under "<user-id>/<client-id>.wav".
-- Owners manage their own folder; audio of a public generation is
-- readable by everyone (the app serves it through signed URLs).
insert into storage.buckets (id, name, public)
values ('voices', 'voices', false)
on conflict (id) do nothing;

drop policy if exists "owners manage own voice files" on storage.objects;
create policy "owners manage own voice files"
  on storage.objects for all
  using (
    bucket_id = 'voices'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'voices'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "public generation audio readable" on storage.objects;
create policy "public generation audio readable"
  on storage.objects for select
  using (
    bucket_id = 'voices'
    and exists (
      select 1 from public.generations
      where generations.audio_path = storage.objects.name
        and generations.is_public
    )
  );
