-- Bocha em modo fácil: limite de pontos e formação. Rode UMA vez. Não apaga dados.
alter table public.torneios add column if not exists limite_pontos int check (limite_pontos is null or limite_pontos between 1 and 99);
alter table public.torneios add column if not exists formacao text check (formacao is null or formacao in ('individual','dupla','trio','clube'));
