-- ELIMINAÇÃO DUPLA COM CHAVE FIXA (só a 1ª rodada é sorteada)
-- Torneios que já existem continuam como estavam (false); os novos nascem com true.
alter table public.torneios add column if not exists chave_fixa boolean not null default false;
alter table public.torneios alter column chave_fixa set default true;
