-- Pagamentos do torneio de grupo (valor, Pix, comprovantes). Rode UMA vez. Não apaga dados.
alter table public.grupo_jogadores add column if not exists telefone text check (telefone is null or length(telefone) <= 20);

-- dados de pagamento ficam FORA da tabela torneios (que pode ser pública)
create table if not exists public.torneio_pagamento (
  torneio_id uuid primary key references public.torneios(id) on delete cascade,
  valor numeric(10,2) not null default 0 check (valor >= 0),
  pix_chave text check (pix_chave is null or length(pix_chave) <= 140),
  pix_titular text check (pix_titular is null or length(pix_titular) <= 80),
  instrucoes text check (instrucoes is null or length(instrucoes) <= 400)
);
create table if not exists public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  jogador_id uuid not null references public.grupo_jogadores(id) on delete cascade,
  status text not null default 'pendente' check (status in ('pendente','enviado','confirmado','recusado')),
  comprovante text check (comprovante is null or length(comprovante) <= 200),
  obs text check (obs is null or length(obs) <= 200),
  atualizado timestamptz not null default now(),
  unique (torneio_id, jogador_id)
);
create index if not exists pagamentos_t on public.pagamentos(torneio_id);

create or replace function public.do_grupo_do_torneio(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.torneios x where x.id = t and x.grupo_id is not null and public.membro_do_grupo(x.grupo_id))
$$;
create or replace function public.meu_jogador(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.grupo_jogadores where id = j and user_id = auth.uid())
$$;

alter table public.torneio_pagamento enable row level security;
alter table public.pagamentos enable row level security;
drop policy if exists tp_ler on public.torneio_pagamento;
drop policy if exists tp_gerir on public.torneio_pagamento;
create policy tp_ler on public.torneio_pagamento for select using (public.pode_editar(torneio_id) or public.do_grupo_do_torneio(torneio_id));
create policy tp_gerir on public.torneio_pagamento for all using (public.pode_editar(torneio_id)) with check (public.pode_editar(torneio_id));

drop policy if exists pg_ler on public.pagamentos;
drop policy if exists pg_admin on public.pagamentos;
drop policy if exists pg_jogador_ins on public.pagamentos;
drop policy if exists pg_jogador_upd on public.pagamentos;
create policy pg_ler on public.pagamentos for select using (public.pode_editar(torneio_id) or public.meu_jogador(jogador_id));
create policy pg_admin on public.pagamentos for all using (public.pode_editar(torneio_id)) with check (public.pode_editar(torneio_id));
create policy pg_jogador_ins on public.pagamentos for insert with check (public.meu_jogador(jogador_id) and public.do_grupo_do_torneio(torneio_id) and status = 'enviado');
create policy pg_jogador_upd on public.pagamentos for update using (public.meu_jogador(jogador_id) and status <> 'confirmado') with check (public.meu_jogador(jogador_id) and status = 'enviado');

create or replace function public.pagamentos_marca() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.atualizado := now(); return new; end $$;
drop trigger if exists pagamentos_marca on public.pagamentos;
create trigger pagamentos_marca before insert or update on public.pagamentos for each row execute function public.pagamentos_marca();

grant select on public.torneio_pagamento, public.pagamentos to authenticated;
grant insert, update, delete on public.torneio_pagamento, public.pagamentos to authenticated;
revoke all on public.torneio_pagamento, public.pagamentos from anon;
grant execute on function public.do_grupo_do_torneio(uuid), public.meu_jogador(uuid) to authenticated;
revoke execute on function public.do_grupo_do_torneio(uuid), public.meu_jogador(uuid) from anon, public;

-- comprovantes: caminho  torneio_id/user_id/arquivo
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'];
drop policy if exists comp_inserir on storage.objects;
drop policy if exists comp_ler on storage.objects;
drop policy if exists comp_apagar on storage.objects;
create policy comp_inserir on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and (storage.foldername(name))[2] = auth.uid()::text and public.do_grupo_do_torneio(((storage.foldername(name))[1])::uuid));
create policy comp_ler on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and ((storage.foldername(name))[2] = auth.uid()::text or public.pode_editar(((storage.foldername(name))[1])::uuid)));
create policy comp_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes' and public.pode_editar(((storage.foldername(name))[1])::uuid));
