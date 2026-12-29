create table public.chess_coach_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_record_id text not null check (char_length(client_record_id) between 1 and 128),
  played_at timestamptz not null,
  bot_elo integer not null check (bot_elo between 100 and 4000),
  player_side text not null check (player_side in ('white', 'black')),
  result text not null check (result in ('win', 'draw', 'loss', 'unknown')),
  pgn text not null default '',
  moves jsonb not null check (jsonb_typeof(moves) = 'array' and jsonb_array_length(moves) <= 1000),
  created_at timestamptz not null default now(),
  unique (user_id, client_record_id)
);

create index chess_coach_records_user_played_idx
  on public.chess_coach_records (user_id, played_at desc);

alter table public.chess_coach_records enable row level security;

create policy "Players can read own coach records"
  on public.chess_coach_records
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Players can create own coach records"
  on public.chess_coach_records
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Players can update own coach records"
  on public.chess_coach_records
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Players can delete own coach records"
  on public.chess_coach_records
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.chess_coach_records from anon, authenticated;
grant select, insert, update, delete on table public.chess_coach_records to authenticated;

comment on table public.chess_coach_records is
  'Private Stockfish coach summaries synchronized for each signed-in player.';
