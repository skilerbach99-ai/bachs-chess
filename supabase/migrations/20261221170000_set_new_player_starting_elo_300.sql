-- New Bách's Chess accounts start at 300 Elo.
-- Existing player ratings are intentionally preserved.
alter table public.profiles
  alter column rating set default 300;
