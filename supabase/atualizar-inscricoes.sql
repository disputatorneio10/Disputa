-- INSCRIÇÃO POR LINK (com Pix e comprovante)
alter table public.torneios add column if not exists inscricoes_abertas boolean not null default false;
alter table public.torneios add column if not exists inscricoes_vagas int check (inscricoes_vagas between 2 and 512);
create table if not exists public.inscricoes (
  id uuid primary key default gen_random_uuid(),
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 60),
  integrantes text check (char_length(integrantes) <= 200),
  telefone text check (char_length(telefone) <= 30),
  status text not null default 'pendente' check (status in ('pendente','enviado','confirmada','recusada')),
  comprovante text, obs text,
  equipe_id uuid references public.equipes(id) on delete set null,
  criado timestamptz not null default now(),
  unique (torneio_id, user_id)
);
create index if not exists inscricoes_t on public.inscricoes(torneio_id);
alter table public.inscricoes enable row level security;
drop policy if exists insc_ler on public.inscricoes;
create policy insc_ler on public.inscricoes for select to authenticated using (user_id = auth.uid() or public.pode_editar(torneio_id));
revoke all on public.inscricoes from anon, authenticated;
grant select on public.inscricoes to authenticated;
drop policy if exists comp_inserir_inscricao on storage.objects;
create policy comp_inserir_inscricao on storage.objects for insert to authenticated
with check (bucket_id = 'comprovantes' and (storage.foldername(name))[2] = auth.uid()::text
  and exists (select 1 from public.inscricoes i where i.user_id = auth.uid() and i.torneio_id::text = (storage.foldername(name))[1]));
CREATE OR REPLACE FUNCTION public.inscrever(p_slug text, p_nome text, p_integrantes text, p_telefone text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t public.torneios; nm text; oc int; iid uuid;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro'; end if;
  select * into t from public.torneios where slug = p_slug;
  if not found or not t.inscricoes_abertas then raise exception 'As inscrições estão encerradas'; end if;
  nm := trim(coalesce(p_nome, ''));
  if char_length(nm) < 2 or char_length(nm) > 60 then raise exception 'O nome precisa ter de 2 a 60 letras'; end if;
  if exists (select 1 from public.inscricoes where torneio_id = t.id and user_id = auth.uid()) then
    raise exception 'Você já fez a inscrição neste torneio'; end if;
  select count(*) into oc from public.inscricoes where torneio_id = t.id and status <> 'recusada';
  if t.inscricoes_vagas is not null and oc >= t.inscricoes_vagas then raise exception 'As vagas acabaram'; end if;
  if exists (select 1 from public.equipes where torneio_id = t.id and lower(nome) = lower(nm))
     or exists (select 1 from public.inscricoes where torneio_id = t.id and status <> 'recusada' and lower(nome) = lower(nm)) then
    raise exception 'Já existe uma equipe ou inscrição com esse nome'; end if;
  insert into public.inscricoes(torneio_id, user_id, nome, integrantes, telefone)
    values (t.id, auth.uid(), nm, left(nullif(trim(coalesce(p_integrantes, '')), ''), 200), left(nullif(trim(coalesce(p_telefone, '')), ''), 30))
    returning id into iid;
  return json_build_object('id', iid);
end $function$
;

CREATE OR REPLACE FUNCTION public.inscricao_cancelar(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  delete from public.inscricoes where id = p_id and user_id = auth.uid() and status <> 'confirmada';
  if not found then raise exception 'Não foi possível cancelar (inscrição confirmada ou inexistente)'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.inscricao_comprovante(p_id uuid, p_path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare i public.inscricoes;
begin
  select * into i from public.inscricoes where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'Inscrição não encontrada'; end if;
  if i.status = 'confirmada' then raise exception 'A inscrição já foi confirmada'; end if;
  if p_path is null or left(p_path, char_length(i.torneio_id::text || '/' || auth.uid()::text || '/')) <> i.torneio_id::text || '/' || auth.uid()::text || '/' then
    raise exception 'Arquivo inválido'; end if;
  update public.inscricoes set status = 'enviado', comprovante = p_path, obs = null where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.inscricao_decidir(p_id uuid, p_status text, p_obs text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare i public.inscricoes; eid uuid;
begin
  select * into i from public.inscricoes where id = p_id for update;
  if not found then raise exception 'Inscrição não encontrada'; end if;
  if not public.pode_editar(i.torneio_id) then raise exception 'Sem permissão'; end if;
  if i.status = 'confirmada' then raise exception 'Já confirmada. Para remover, apague a equipe na aba Equipes'; end if;
  if p_status = 'confirmada' then
    insert into public.equipes(torneio_id, nome, ordem)
      values (i.torneio_id, i.nome, (select count(*) from public.equipes where torneio_id = i.torneio_id)) returning id into eid;
    if i.telefone is not null then
      insert into public.equipes_contato(equipe_id, torneio_id, contato) values (eid, i.torneio_id, i.telefone);
    end if;
    insert into public.jogadores(equipe_id, torneio_id, nome)
      select eid, i.torneio_id, left(trim(x), 60) from unnest(string_to_array(coalesce(i.integrantes, ''), ',')) x where trim(x) <> '' limit 6;
    update public.inscricoes set status = 'confirmada', equipe_id = eid, obs = null where id = p_id;
  elsif p_status = 'recusada' then
    update public.inscricoes set status = 'recusada', obs = left(nullif(trim(coalesce(p_obs, '')), ''), 200) where id = p_id;
  else
    raise exception 'Ação inválida';
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.inscricao_info(p_slug text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t public.torneios; i public.inscricoes; tp public.torneio_pagamento; oc int; mostrar boolean;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro'; end if;
  select * into t from public.torneios where slug = p_slug;
  if not found then return null; end if;
  select * into i from public.inscricoes where torneio_id = t.id and user_id = auth.uid();
  mostrar := t.inscricoes_abertas or i.id is not null;
  if not mostrar then return json_build_object('fechada', true); end if;
  select count(*) into oc from public.inscricoes where torneio_id = t.id and status <> 'recusada';
  select * into tp from public.torneio_pagamento where torneio_id = t.id;
  return json_build_object(
    'torneio_id', t.id, 'nome', t.nome, 'esporte', t.esporte, 'formacao', t.formacao, 'local', t.local,
    'ini', t.ini, 'fim', t.fim, 'abertas', t.inscricoes_abertas, 'vagas', t.inscricoes_vagas, 'ocupadas', oc,
    'valor', coalesce(tp.valor, 0), 'pix_chave', tp.pix_chave, 'pix_titular', tp.pix_titular, 'instrucoes', tp.instrucoes,
    'minha', case when i.id is not null then json_build_object('id', i.id, 'nome', i.nome, 'integrantes', i.integrantes,
      'telefone', i.telefone, 'status', i.status, 'comprovante', i.comprovante, 'obs', i.obs) end);
end $function$
;

revoke execute on function public.inscricao_info(text), public.inscrever(text,text,text,text), public.inscricao_comprovante(uuid,text), public.inscricao_cancelar(uuid), public.inscricao_decidir(uuid,text,text) from public, anon;
grant execute on function public.inscricao_info(text), public.inscrever(text,text,text,text), public.inscricao_comprovante(uuid,text), public.inscricao_cancelar(uuid), public.inscricao_decidir(uuid,text,text) to authenticated;
