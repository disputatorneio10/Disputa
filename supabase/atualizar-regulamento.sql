-- Regulamento automático e tolerância de W.O. Rode UMA vez. Não apaga dados.
alter table public.torneios add column if not exists wo_minutos int check (wo_minutos is null or wo_minutos between 0 and 120);
alter table public.torneios add column if not exists regulamento text check (regulamento is null or length(regulamento) <= 8000);
