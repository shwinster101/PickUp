-- 0006 — a fourth access tier (v1.4.0). A court whose price no official page confirms is 'unconfirmed',
-- never 'free'. Additive. The new value is first used by seed.sql, which runs after this commits.
alter type public.court_tier add value if not exists 'unconfirmed' before 'private';
