-- Rode UMA vez no SQL Editor do Supabase. Não apaga nada.
alter table public.torneios add column if not exists reinscricao boolean not null default false;
alter table public.torneios add column if not exists reinscricao_ate int not null default 2 check (reinscricao_ate between 1 and 20);
alter table public.equipes add column if not exists reentrada int;
