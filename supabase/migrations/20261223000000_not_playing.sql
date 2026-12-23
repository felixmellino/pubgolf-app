-- A score of 0 means "not playing at this bar" (skipped, absent or gone home).
-- It is excluded from the team's average instead of counting as zero sips.
alter table public.scores drop constraint if exists scores_strokes_check;
alter table public.scores add constraint scores_strokes_check check (strokes between 0 and 20);
