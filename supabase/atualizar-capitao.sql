-- ===== LINK DO CAPITÃO: placar lançado pelos times =====
create table if not exists public.equipes_link (
  equipe_id uuid primary key references public.equipes(id) on delete cascade,
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '')
);
alter table public.equipes_link enable row level security;
revoke all on public.equipes_link from anon, authenticated;
create table if not exists public.placar_proposto (
  jogo_id uuid not null references public.jogos(id) on delete cascade,
  equipe_id uuid not null references public.equipes(id) on delete cascade,
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  sa int not null check (sa between 0 and 99),
  sb int not null check (sb between 0 and 99),
  criado timestamptz not null default now(),
  primary key (jogo_id, equipe_id)
);
alter table public.placar_proposto enable row level security;
drop policy if exists proposto_ler on public.placar_proposto;
create policy proposto_ler on public.placar_proposto for select to authenticated using (public.pode_lancar(torneio_id));
revoke all on public.placar_proposto from anon, authenticated;
grant select on public.placar_proposto to authenticated;
CREATE OR REPLACE FUNCTION public.aplicar_placar(p_jogo uuid, p_sa integer, p_sb integer)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  update public.jogos set sa = p_sa, sb = p_sb, wo = false, vivo = false,
    venc = case when p_sa > p_sb then 'a' when p_sb > p_sa then 'b' else 'e' end
  where id = p_jogo;
$function$

;
CREATE OR REPLACE FUNCTION public.capitao_info(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l public.equipes_link; e public.equipes; t public.torneios; js jsonb;
begin
  select * into l from public.equipes_link where token = p_token;
  if not found then return null; end if;
  select * into e from public.equipes where id = l.equipe_id;
  select * into t from public.torneios where id = l.torneio_id;
  if t.oculto then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', j.id, 'n', j.n, 'rodada', j.rodada, 'data', j.data, 'hora', j.hora, 'local', j.local, 'quadra', j.quadra,
      'sou', case when j.a = e.id then 'a' else 'b' end,
      'adv', (select q.nome from public.equipes q where q.id = case when j.a = e.id then j.b else j.a end),
      'sa', j.sa, 'sb', j.sb, 'venc', j.venc, 'wo', j.wo,
      'minha', (select jsonb_build_object('sa', p.sa, 'sb', p.sb) from public.placar_proposto p where p.jogo_id = j.id and p.equipe_id = e.id),
      'diverge', exists (select 1 from public.placar_proposto p1 join public.placar_proposto p2 on p1.jogo_id = p2.jogo_id and p1.equipe_id <> p2.equipe_id
                          where p1.jogo_id = j.id and (p1.sa <> p2.sa or p1.sb <> p2.sb)),
      'lancavel', j.partidas is null
    ) order by j.n), '[]'::jsonb) into js
  from public.jogos j where j.torneio_id = t.id and j.b is not null and (j.a = e.id or j.b = e.id);
  return jsonb_build_object(
    'torneio', jsonb_build_object('nome', t.nome, 'slug', t.slug, 'esporte', t.esporte),
    'equipe', jsonb_build_object('id', e.id, 'nome', e.nome),
    'jogos', js);
end $function$

;
CREATE OR REPLACE FUNCTION public.capitao_lancar(p_token text, p_jogo uuid, p_nos integer, p_eles integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l public.equipes_link; j public.jogos; esp text; ocultar boolean; sa int; sb int; o public.placar_proposto;
begin
  select * into l from public.equipes_link where token = p_token;
  if not found then raise exception 'Link inválido'; end if;
  select * into j from public.jogos where id = p_jogo and torneio_id = l.torneio_id;
  if j.id is null or j.b is null or (j.a <> l.equipe_id and j.b <> l.equipe_id) then raise exception 'Este jogo não é do seu time'; end if;
  select esporte, oculto into esp, ocultar from public.torneios where id = l.torneio_id;
  if ocultar then raise exception 'Link inválido'; end if;
  if j.venc is not null then raise exception 'Este jogo já tem resultado'; end if;
  if j.partidas is not null then raise exception 'Este confronto é lançado pelo organizador'; end if;
  if p_nos is null or p_eles is null or p_nos < 0 or p_eles < 0 or p_nos > 99 or p_eles > 99 then raise exception 'Placar inválido'; end if;
  if p_nos = p_eles and not (j.fase = 'g' and public.esporte_empata(esp)) then raise exception 'Empate não vale neste jogo'; end if;
  sa := case when j.a = l.equipe_id then p_nos else p_eles end;
  sb := case when j.a = l.equipe_id then p_eles else p_nos end;
  insert into public.placar_proposto(jogo_id, equipe_id, torneio_id, sa, sb) values (p_jogo, l.equipe_id, l.torneio_id, sa, sb)
    on conflict (jogo_id, equipe_id) do update set sa = excluded.sa, sb = excluded.sb, criado = now();
  select * into o from public.placar_proposto where jogo_id = p_jogo and equipe_id <> l.equipe_id;
  if found then
    if o.sa = sa and o.sb = sb then
      perform public.aplicar_placar(p_jogo, sa, sb);
      return 'confirmado';
    end if;
    return 'diverge';
  end if;
  return 'aguardando';
end $function$

;
CREATE OR REPLACE FUNCTION public.capitao_link(p_equipe uuid, p_renovar boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t uuid; tk text;
begin
  select torneio_id into t from public.equipes where id = p_equipe;
  if t is null or not public.pode_editar(t) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_renovar then delete from public.equipes_link where equipe_id = p_equipe; end if;
  insert into public.equipes_link(equipe_id, torneio_id) values (p_equipe, t) on conflict (equipe_id) do nothing;
  select token into tk from public.equipes_link where equipe_id = p_equipe;
  return tk;
end $function$

;
CREATE OR REPLACE FUNCTION public.esporte_empata(e text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select e in ('futsal','futebol','society','outro') $function$

;
CREATE OR REPLACE FUNCTION public.limpar_propostas()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin delete from public.placar_proposto where jogo_id = new.id; return new; end $function$

;
CREATE OR REPLACE FUNCTION public.proposta_decidir(p_jogo uuid, p_acao text, p_equipe uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare j public.jogos; esp text; p public.placar_proposto;
begin
  select * into j from public.jogos where id = p_jogo;
  if j.id is null or not public.pode_lancar(j.torneio_id) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_acao = 'recusar' then
    delete from public.placar_proposto where jogo_id = p_jogo;
  elsif p_acao = 'aceitar' then
    select * into p from public.placar_proposto where jogo_id = p_jogo and equipe_id = p_equipe;
    if not found then raise exception 'Proposta não encontrada'; end if;
    select esporte into esp from public.torneios where id = j.torneio_id;
    if p.sa = p.sb and not (j.fase = 'g' and public.esporte_empata(esp)) then raise exception 'Empate não vale neste jogo'; end if;
    perform public.aplicar_placar(p_jogo, p.sa, p.sb);
  else
    raise exception 'Ação inválida';
  end if;
end $function$
;

drop trigger if exists jogos_limpar_propostas on public.jogos;
create trigger jogos_limpar_propostas after update of venc on public.jogos
  for each row when (new.venc is not null) execute function public.limpar_propostas();
revoke execute on function public.aplicar_placar(uuid,int,int), public.limpar_propostas(), public.esporte_empata(text) from public, anon, authenticated;
revoke execute on function public.capitao_link(uuid,boolean), public.proposta_decidir(uuid,text,uuid) from public, anon;
grant execute on function public.capitao_link(uuid,boolean), public.proposta_decidir(uuid,text,uuid) to authenticated;
revoke execute on function public.capitao_info(text), public.capitao_lancar(text,uuid,int,int) from public;
grant execute on function public.capitao_info(text), public.capitao_lancar(text,uuid,int,int) to anon, authenticated;

-- ===== CHECK-IN NO DIA =====
alter table public.jogos add column if not exists checkin_a boolean not null default false;
alter table public.jogos add column if not exists checkin_b boolean not null default false;
create or replace function public.jogo_checkin(p_jogo uuid, p_lado text, p_valor boolean) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  select torneio_id into t from public.jogos where id = p_jogo;
  if t is null or not public.pode_lancar(t) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_lado = 'a' then update public.jogos set checkin_a = p_valor where id = p_jogo;
  elsif p_lado = 'b' then update public.jogos set checkin_b = p_valor where id = p_jogo;
  else raise exception 'lado inválido'; end if;
end $$;
create or replace function public.capitao_checkin(p_token text, p_jogo uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l public.equipes_link; j public.jogos;
begin
  select * into l from public.equipes_link where token = p_token;
  if not found then raise exception 'Link inválido'; end if;
  select * into j from public.jogos where id = p_jogo and torneio_id = l.torneio_id;
  if j.id is null or j.b is null or (j.a <> l.equipe_id and j.b <> l.equipe_id) then raise exception 'Este jogo não é do seu time'; end if;
  if j.venc is not null then raise exception 'Este jogo já tem resultado'; end if;
  if j.a = l.equipe_id then update public.jogos set checkin_a = true where id = p_jogo;
  else update public.jogos set checkin_b = true where id = p_jogo; end if;
end $$;
create or replace function public.capitao_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l public.equipes_link; e public.equipes; t public.torneios; js jsonb;
begin
  select * into l from public.equipes_link where token = p_token;
  if not found then return null; end if;
  select * into e from public.equipes where id = l.equipe_id;
  select * into t from public.torneios where id = l.torneio_id;
  if t.oculto then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', j.id, 'n', j.n, 'rodada', j.rodada, 'data', j.data, 'hora', j.hora, 'local', j.local, 'quadra', j.quadra,
      'sou', case when j.a = e.id then 'a' else 'b' end,
      'adv', (select q.nome from public.equipes q where q.id = case when j.a = e.id then j.b else j.a end),
      'sa', j.sa, 'sb', j.sb, 'venc', j.venc, 'wo', j.wo,
      'checkin', case when j.a = e.id then j.checkin_a else j.checkin_b end,
      'minha', (select jsonb_build_object('sa', p.sa, 'sb', p.sb) from public.placar_proposto p where p.jogo_id = j.id and p.equipe_id = e.id),
      'diverge', exists (select 1 from public.placar_proposto p1 join public.placar_proposto p2 on p1.jogo_id = p2.jogo_id and p1.equipe_id <> p2.equipe_id
                          where p1.jogo_id = j.id and (p1.sa <> p2.sa or p1.sb <> p2.sb)),
      'lancavel', j.partidas is null
    ) order by j.n), '[]'::jsonb) into js
  from public.jogos j where j.torneio_id = t.id and j.b is not null and (j.a = e.id or j.b = e.id);
  return jsonb_build_object(
    'torneio', jsonb_build_object('nome', t.nome, 'slug', t.slug, 'esporte', t.esporte),
    'equipe', jsonb_build_object('id', e.id, 'nome', e.nome),
    'jogos', js);
end $$;
revoke execute on function public.jogo_checkin(uuid,text,boolean) from public, anon;
grant execute on function public.jogo_checkin(uuid,text,boolean) to authenticated;
revoke execute on function public.capitao_checkin(text,uuid), public.capitao_info(text) from public;
grant execute on function public.capitao_checkin(text,uuid), public.capitao_info(text) to anon, authenticated;

-- ===== SÚMULA: gols e cartões =====
create table if not exists public.eventos_jogo (
  id uuid primary key default gen_random_uuid(),
  jogo_id uuid not null references public.jogos(id) on delete cascade,
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  equipe_id uuid not null references public.equipes(id) on delete cascade,
  jogador_id uuid references public.jogadores(id) on delete set null,
  nome text check (nome is null or length(nome) <= 80),
  tipo text not null check (tipo in ('gol','amarelo','vermelho')),
  minuto int check (minuto is null or minuto between 0 and 200),
  criado timestamptz not null default now(),
  check (jogador_id is not null or nome is not null)
);
create index if not exists eventos_jogo_t on public.eventos_jogo(torneio_id);
create index if not exists eventos_jogo_j on public.eventos_jogo(jogo_id);
alter table public.eventos_jogo enable row level security;
drop policy if exists eventos_ler on public.eventos_jogo;
create policy eventos_ler on public.eventos_jogo for select using (public.pode_ver(torneio_id));
drop policy if exists eventos_gerir on public.eventos_jogo;
create policy eventos_gerir on public.eventos_jogo for all using (public.pode_lancar(torneio_id)) with check (public.pode_lancar(torneio_id));
revoke all on public.eventos_jogo from anon, authenticated;
grant select on public.eventos_jogo to anon, authenticated;
grant insert, update, delete on public.eventos_jogo to authenticated;
