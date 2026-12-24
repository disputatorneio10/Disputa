-- Disputa Pro: banco de dados. Cole tudo no SQL Editor do Supabase e clique em Run.
-- Pode rodar de novo sem apagar nada.



-- ============ PLANOS ============
create table if not exists public.planos (
  id text primary key,
  nome text not null,
  max_torneios int not null,
  max_equipes int not null,
  preco_centavos int not null default 0
);
insert into public.planos (id, nome, max_torneios, max_equipes, preco_centavos) values
  ('gratis', 'Grátis', 3, 16, 0),
  ('pro', 'Pro', 50, 128, 2990),
  ('ilimitado', 'Ilimitado', 100000, 512, 9990)
on conflict (id) do nothing;

-- ============ CONTAS ============
create table if not exists public.contas (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nome text,
  plano text not null default 'gratis' references public.planos(id),
  admin boolean not null default false,
  bloqueado boolean not null default false,
  criado timestamptz not null default now()
);

create or replace function public.nova_conta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.contas (id, email, nome)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users for each row execute function public.nova_conta();
insert into public.contas (id, email, nome)
  select id, email, split_part(email,'@',1) from auth.users on conflict (id) do nothing;

create or replace function public.sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select admin and not bloqueado from public.contas where id = auth.uid()), false)
$$;
create or replace function public.estou_bloqueado() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select bloqueado from public.contas where id = auth.uid()), false)
$$;

-- ============ TORNEIOS ============
create table if not exists public.torneios (
  id uuid primary key default gen_random_uuid(),
  dono uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{4,60}$'),
  nome text not null check (length(nome) between 1 and 80),
  esporte text not null default 'bocha',
  esporte_outro text,
  formato text not null default 'suico' check (formato in ('sorteio','gp','suico','mata','liga','grupos')),
  vidas int not null default 2 check (vidas between 1 and 3),
  grupos int not null default 2 check (grupos between 2 and 16),
  classif int not null default 2 check (classif between 1 and 8),
  volta boolean not null default false,
  terceiro boolean not null default false,
  reinscricao boolean not null default false,
  reinscricao_ate int not null default 2 check (reinscricao_ate between 1 and 20),
  partidas jsonb not null default '[]',
  regra_confronto text not null default 'pontos' check (regra_confronto in ('pontos','partidas')),
  criterios text[] not null default '{pts,v,saldo,gp}',
  modo_sorteio text not null default 'aleatorio' check (modo_sorteio in ('aleatorio','roleta')),
  pontos int[] not null default '{3,1,0}',
  ini date, fim date,
  local text, obs text,
  publico boolean not null default false,
  divulgar boolean not null default false,
  oculto boolean not null default false,
  criado timestamptz not null default now()
);
create index if not exists torneios_dono on public.torneios(dono);

create table if not exists public.membros (
  torneio_id uuid references public.torneios(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  papel text not null check (papel in ('organizador','mesario')),
  primary key (torneio_id, user_id)
);

create table if not exists public.convites (
  codigo text primary key default substr(md5(random()::text || clock_timestamp()::text), 1, 12),
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  papel text not null check (papel in ('organizador','mesario')),
  criado timestamptz not null default now()
);

-- funções de permissão
create or replace function public.eh_dono(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.torneios where id = t and dono = auth.uid())
$$;
create or replace function public.pode_editar(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not public.estou_bloqueado() and (
    public.sou_admin()
    or exists (select 1 from public.torneios where id = t and dono = auth.uid())
    or exists (select 1 from public.membros where torneio_id = t and user_id = auth.uid() and papel = 'organizador'))
$$;
create or replace function public.pode_lancar(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.pode_editar(t) or (not public.estou_bloqueado() and
    exists (select 1 from public.membros where torneio_id = t and user_id = auth.uid() and papel = 'mesario'))
$$;
create or replace function public.pode_ver(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.torneios x where x.id = t and (
      (x.publico and not x.oculto
        and not exists (select 1 from public.contas c where c.id = x.dono and c.bloqueado))
      or x.dono = auth.uid()
      or public.sou_admin()
      or exists (select 1 from public.membros m where m.torneio_id = t and m.user_id = auth.uid())))
$$;

-- ============ EQUIPES, JOGADORES, JOGOS ============
create table if not exists public.equipes (
  id uuid primary key default gen_random_uuid(),
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  nome text not null check (length(nome) between 1 and 60),
  fora boolean not null default false,
  grupo int,
  reentrada int,
  ordem int not null default 0,
  unique (torneio_id, nome)
);
create index if not exists equipes_t on public.equipes(torneio_id);

-- contato fica separado: o público não vê
create table if not exists public.equipes_contato (
  equipe_id uuid primary key references public.equipes(id) on delete cascade,
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  contato text check (length(contato) <= 160)
);

create table if not exists public.jogadores (
  id uuid primary key default gen_random_uuid(),
  equipe_id uuid not null references public.equipes(id) on delete cascade,
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  nome text not null check (length(nome) between 1 and 80),
  numero int,
  funcao text
);
create index if not exists jogadores_e on public.jogadores(equipe_id);

create table if not exists public.jogos (
  id uuid primary key default gen_random_uuid(),
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  n int not null,
  rodada int not null,
  fase text not null default 'e' check (fase in ('g','e')),
  chave text not null default '' check (chave in ('','G','P','F','3')),
  grupo int,
  a uuid not null references public.equipes(id) on delete cascade,
  b uuid references public.equipes(id) on delete cascade,
  sa int check (sa >= 0), sb int check (sb >= 0),
  venc text check (venc in ('a','b','e')),
  wo boolean not null default false,
  vivo boolean not null default false,
  data date, hora text, local text, quadra text, obs text,
  partidas jsonb,
  unique (torneio_id, n)
);
create index if not exists jogos_t on public.jogos(torneio_id);

create table if not exists public.patrocinadores (
  id uuid primary key default gen_random_uuid(),
  torneio_id uuid not null references public.torneios(id) on delete cascade,
  nome text not null check (length(nome) between 1 and 80),
  url text, logo_url text,
  ordem int not null default 0
);

create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  torneio_id uuid references public.torneios(id) on delete cascade,
  user_id uuid default auth.uid(),
  acao text not null,
  detalhe jsonb,
  criado timestamptz not null default now()
);
create index if not exists auditoria_t on public.auditoria(torneio_id, criado desc);

-- ============ LIMITES DO PLANO ============
create or replace function public.limite_torneios() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int; qtd int;
begin
  if public.estou_bloqueado() then raise exception 'conta bloqueada' using errcode = '42501'; end if;
  select p.max_torneios into lim from public.contas c join public.planos p on p.id = c.plano where c.id = new.dono;
  select count(*) into qtd from public.torneios where dono = new.dono;
  if qtd >= coalesce(lim, 3) then raise exception 'limite de torneios do plano' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists limite_torneios on public.torneios;
create trigger limite_torneios before insert on public.torneios for each row execute function public.limite_torneios();

create or replace function public.limite_equipes() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim int; qtd int;
begin
  select p.max_equipes into lim from public.torneios t join public.contas c on c.id = t.dono join public.planos p on p.id = c.plano where t.id = new.torneio_id;
  select count(*) into qtd from public.equipes where torneio_id = new.torneio_id;
  if qtd >= coalesce(lim, 16) then raise exception 'limite de equipes do plano' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists limite_equipes on public.equipes;
create trigger limite_equipes before insert on public.equipes for each row execute function public.limite_equipes();

-- registra mudanças importantes de jogos
create or replace function public.audita_jogo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (old.venc is distinct from new.venc or old.sa is distinct from new.sa or old.sb is distinct from new.sb) then
    insert into public.auditoria (torneio_id, acao, detalhe)
    values (new.torneio_id, 'resultado', jsonb_build_object('jogo', new.n, 'antes', jsonb_build_object('sa', old.sa, 'sb', old.sb, 'venc', old.venc), 'depois', jsonb_build_object('sa', new.sa, 'sb', new.sb, 'venc', new.venc)));
  end if;
  return new;
end $$;
drop trigger if exists audita_jogo on public.jogos;
create trigger audita_jogo after update on public.jogos for each row execute function public.audita_jogo();

-- ============ LANÇAR RESULTADO (mesário só mexe nisto) ============
drop function if exists public.lancar_resultado(uuid, int, int, text, boolean, boolean);
create or replace function public.lancar_resultado(p_jogo uuid, p_sa int, p_sb int, p_venc text, p_wo boolean, p_vivo boolean, p_partidas jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  select torneio_id into t from public.jogos where id = p_jogo;
  if t is null or not public.pode_lancar(t) then raise exception 'sem permissão' using errcode = '42501'; end if;
  if p_venc is not null and p_venc not in ('a','b','e') then raise exception 'vencedor inválido'; end if;
  update public.jogos set sa = p_sa, sb = p_sb, venc = p_venc, wo = coalesce(p_wo,false), vivo = coalesce(p_vivo,false), partidas = p_partidas where id = p_jogo;
end $$;

-- ============ CONVITES (organizador / mesário) ============
create or replace function public.entrar_com_convite(p_codigo text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c public.convites; slug_ text;
begin
  if auth.uid() is null then raise exception 'entre na sua conta primeiro' using errcode = '42501'; end if;
  select * into c from public.convites where codigo = p_codigo;
  if c.codigo is null then raise exception 'convite inválido'; end if;
  insert into public.membros (torneio_id, user_id, papel) values (c.torneio_id, auth.uid(), c.papel)
  on conflict (torneio_id, user_id) do update set papel = excluded.papel;
  return c.torneio_id;
end $$;

-- ============ ADMIN ============
create or replace function public.admin_resumo() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin() then raise exception 'só administrador' using errcode = '42501'; end if;
  return jsonb_build_object(
    'contas', (select count(*) from public.contas),
    'torneios', (select count(*) from public.torneios),
    'equipes', (select count(*) from public.equipes),
    'jogos', (select count(*) from public.jogos),
    'receita_mensal_centavos', (select coalesce(sum(p.preco_centavos),0) from public.contas c join public.planos p on p.id = c.plano where not c.bloqueado));
end $$;

-- ============ SEGURANÇA (RLS) ============
alter table public.planos enable row level security;
alter table public.contas enable row level security;
alter table public.torneios enable row level security;
alter table public.membros enable row level security;
alter table public.convites enable row level security;
alter table public.equipes enable row level security;
alter table public.equipes_contato enable row level security;
alter table public.jogadores enable row level security;
alter table public.jogos enable row level security;
alter table public.patrocinadores enable row level security;
alter table public.auditoria enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy planos_ler on public.planos for select using (true);

create policy contas_ler on public.contas for select using (id = auth.uid() or public.sou_admin());
create policy contas_nome on public.contas for update using (id = auth.uid()) with check (id = auth.uid());

create policy torneios_ler on public.torneios for select using (dono = auth.uid() or public.pode_ver(id));
create policy torneios_criar on public.torneios for insert with check (dono = auth.uid() and not public.estou_bloqueado());
create policy torneios_editar on public.torneios for update using (public.pode_editar(id)) with check (public.pode_editar(id));
create policy torneios_apagar on public.torneios for delete using (dono = auth.uid() or public.sou_admin());

create policy membros_ler on public.membros for select using (user_id = auth.uid() or public.pode_editar(torneio_id));
create policy membros_gerir on public.membros for delete using (public.eh_dono(torneio_id) or public.sou_admin());

create policy convites_gerir on public.convites for all using (public.pode_editar(torneio_id)) with check (public.pode_editar(torneio_id));

create policy equipes_ler on public.equipes for select using (public.pode_ver(torneio_id));
create policy equipes_gerir on public.equipes for all using (public.pode_editar(torneio_id)) with check (public.pode_editar(torneio_id));

create policy contato_ler on public.equipes_contato for select using (public.pode_lancar(torneio_id));
create policy contato_gerir on public.equipes_contato for all using (public.pode_editar(torneio_id)) with check (public.pode_editar(torneio_id));

create policy jogadores_ler on public.jogadores for select using (public.pode_ver(torneio_id));
create policy jogadores_gerir on public.jogadores for all using (public.pode_editar(torneio_id)) with check (public.pode_editar(torneio_id));

create policy jogos_ler on public.jogos for select using (public.pode_ver(torneio_id));
create policy jogos_gerir on public.jogos for all using (public.pode_editar(torneio_id)) with check (public.pode_editar(torneio_id));

create policy patroc_ler on public.patrocinadores for select using (public.pode_ver(torneio_id));
create policy patroc_gerir on public.patrocinadores for all using (public.pode_editar(torneio_id)) with check (public.pode_editar(torneio_id));

create policy auditoria_ler on public.auditoria for select using (public.pode_editar(torneio_id));

-- a conta só pode mudar o próprio nome; plano e bloqueio só pelo painel admin (funções abaixo)
create or replace function public.admin_atualizar_conta(p_id uuid, p_plano text, p_bloqueado boolean, p_admin boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin() then raise exception 'só administrador' using errcode = '42501'; end if;
  update public.contas set plano = coalesce(p_plano, plano), bloqueado = coalesce(p_bloqueado, bloqueado), admin = coalesce(p_admin, admin) where id = p_id;
end $$;

create or replace function public.admin_ocultar_torneio(p_id uuid, p_oculto boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin() then raise exception 'só administrador' using errcode = '42501'; end if;
  update public.torneios set oculto = p_oculto where id = p_id;
end $$;

grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on public.torneios, public.equipes, public.equipes_contato, public.jogadores, public.jogos, public.patrocinadores, public.convites, public.membros to authenticated;
revoke update on public.contas from authenticated, anon;
grant update (nome) on public.contas to authenticated;
grant execute on all functions in schema public to anon, authenticated;
revoke execute on function public.admin_resumo(), public.admin_atualizar_conta(uuid,text,boolean,boolean), public.admin_ocultar_torneio(uuid,boolean) from anon;

-- ============ GRUPOS ============
-- Grupos (ex.: um grupo de truco que faz torneios internos). Rode UMA vez. Não apaga dados.
create table if not exists public.grupos (
  id uuid primary key default gen_random_uuid(),
  dono uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null check (length(nome) between 1 and 80),
  criado timestamptz not null default now()
);
create table if not exists public.grupo_jogadores (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  nome text not null check (length(nome) between 1 and 60),
  user_id uuid references auth.users(id) on delete set null,
  ordem int not null default 0,
  unique (grupo_id, nome)
);
create index if not exists grupo_jogadores_g on public.grupo_jogadores(grupo_id);
create table if not exists public.grupo_convites (
  codigo text primary key default substr(md5(random()::text || clock_timestamp()::text), 1, 12),
  grupo_id uuid not null references public.grupos(id) on delete cascade
);
create table if not exists public.grupo_membros (
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (grupo_id, user_id)
);
alter table public.torneios add column if not exists grupo_id uuid references public.grupos(id) on delete set null;

create or replace function public.dono_do_grupo(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.grupos where id = g and dono = auth.uid())
$$;
create or replace function public.membro_do_grupo(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.dono_do_grupo(g) or exists (select 1 from public.grupo_membros where grupo_id = g and user_id = auth.uid())
$$;

-- quem é do grupo enxerga os torneios do grupo
create or replace function public.pode_ver(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.torneios x where x.id = t and (
      (x.publico and not x.oculto
        and not exists (select 1 from public.contas c where c.id = x.dono and c.bloqueado))
      or x.dono = auth.uid()
      or public.sou_admin()
      or exists (select 1 from public.membros m where m.torneio_id = t and m.user_id = auth.uid())
      or (x.grupo_id is not null and public.membro_do_grupo(x.grupo_id))))
$$;

-- limites simples e torneio só pode ser ligado a grupo do próprio dono
create or replace function public.limite_grupos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.estou_bloqueado() then raise exception 'conta bloqueada' using errcode = '42501'; end if;
  if (select count(*) from public.grupos where dono = new.dono) >= 20 then raise exception 'limite de grupos' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists limite_grupos on public.grupos;
create trigger limite_grupos before insert on public.grupos for each row execute function public.limite_grupos();

create or replace function public.limite_grupo_jogadores() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.grupo_jogadores where grupo_id = new.grupo_id) >= 300 then raise exception 'limite de jogadores do grupo' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists limite_grupo_jogadores on public.grupo_jogadores;
create trigger limite_grupo_jogadores before insert on public.grupo_jogadores for each row execute function public.limite_grupo_jogadores();

create or replace function public.valida_grupo_torneio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.grupo_id is not null and (tg_op = 'INSERT' or new.grupo_id is distinct from old.grupo_id)
     and not (public.dono_do_grupo(new.grupo_id) or public.sou_admin()) then
    raise exception 'grupo inválido' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists valida_grupo_torneio on public.torneios;
create trigger valida_grupo_torneio before insert or update on public.torneios for each row execute function public.valida_grupo_torneio();

alter table public.grupos enable row level security;
alter table public.grupo_jogadores enable row level security;
alter table public.grupo_convites enable row level security;
alter table public.grupo_membros enable row level security;

drop policy if exists grupos_ler on public.grupos;
drop policy if exists grupos_criar on public.grupos;
drop policy if exists grupos_editar on public.grupos;
drop policy if exists grupos_apagar on public.grupos;
create policy grupos_ler on public.grupos for select using (dono = auth.uid() or public.membro_do_grupo(id) or public.sou_admin());
create policy grupos_criar on public.grupos for insert with check (dono = auth.uid() and not public.estou_bloqueado());
create policy grupos_editar on public.grupos for update using (dono = auth.uid()) with check (dono = auth.uid());
create policy grupos_apagar on public.grupos for delete using (dono = auth.uid());

drop policy if exists gj_ler on public.grupo_jogadores;
drop policy if exists gj_gerir on public.grupo_jogadores;
create policy gj_ler on public.grupo_jogadores for select using (public.membro_do_grupo(grupo_id));
create policy gj_gerir on public.grupo_jogadores for all using (public.dono_do_grupo(grupo_id)) with check (public.dono_do_grupo(grupo_id));

drop policy if exists gc_gerir on public.grupo_convites;
create policy gc_gerir on public.grupo_convites for all using (public.dono_do_grupo(grupo_id)) with check (public.dono_do_grupo(grupo_id));

drop policy if exists gm_ler on public.grupo_membros;
drop policy if exists gm_apagar on public.grupo_membros;
create policy gm_ler on public.grupo_membros for select using (user_id = auth.uid() or public.dono_do_grupo(grupo_id));
create policy gm_apagar on public.grupo_membros for delete using (user_id = auth.uid() or public.dono_do_grupo(grupo_id));

-- entrar no grupo por convite e escolher o próprio nome na lista
create or replace function public.jogadores_do_convite(p_codigo text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g uuid; r jsonb;
begin
  if auth.uid() is null then raise exception 'entre na sua conta primeiro' using errcode = '42501'; end if;
  select grupo_id into g from public.grupo_convites where codigo = p_codigo;
  if g is null then raise exception 'convite inválido'; end if;
  select jsonb_build_object('grupo', (select nome from public.grupos where id = g),
    'jogadores', coalesce((select jsonb_agg(jsonb_build_object('id', j.id, 'nome', j.nome, 'ocupado', j.user_id is not null and j.user_id <> auth.uid()) order by j.nome)
                           from public.grupo_jogadores j where j.grupo_id = g), '[]'::jsonb)) into r;
  return r;
end $$;

create or replace function public.entrar_no_grupo(p_codigo text, p_jogador uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'entre na sua conta primeiro' using errcode = '42501'; end if;
  select grupo_id into g from public.grupo_convites where codigo = p_codigo;
  if g is null then raise exception 'convite inválido'; end if;
  insert into public.grupo_membros (grupo_id, user_id) values (g, auth.uid()) on conflict do nothing;
  if p_jogador is not null then
    update public.grupo_jogadores set user_id = null where grupo_id = g and user_id = auth.uid();
    update public.grupo_jogadores set user_id = auth.uid() where id = p_jogador and grupo_id = g and user_id is null;
  end if;
  return g;
end $$;

grant select on public.grupos, public.grupo_jogadores, public.grupo_convites, public.grupo_membros to authenticated;
grant insert, update, delete on public.grupos, public.grupo_jogadores, public.grupo_convites to authenticated;
grant delete on public.grupo_membros to authenticated;
grant execute on function public.jogadores_do_convite(text), public.entrar_no_grupo(text, uuid) to authenticated;
revoke execute on function public.jogadores_do_convite(text), public.entrar_no_grupo(text, uuid) from anon, public;
revoke execute on function public.dono_do_grupo(uuid), public.membro_do_grupo(uuid) from anon, public;
grant execute on function public.dono_do_grupo(uuid), public.membro_do_grupo(uuid) to authenticated;

-- ============ PAGAMENTOS ============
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

-- ============ MODALIDADES ============
-- Bocha em modo fácil: limite de pontos e formação. Rode UMA vez. Não apaga dados.
alter table public.torneios add column if not exists limite_pontos int check (limite_pontos is null or limite_pontos between 1 and 99);
alter table public.torneios add column if not exists formacao text check (formacao is null or formacao in ('individual','dupla','trio','clube'));

-- ============ REGULAMENTO ============
-- Regulamento automático e tolerância de W.O. Rode UMA vez. Não apaga dados.
alter table public.torneios add column if not exists wo_minutos int check (wo_minutos is null or wo_minutos between 0 and 120);
alter table public.torneios add column if not exists regulamento text check (regulamento is null or length(regulamento) <= 8000);
-- TRUCO ONLINE (gaúcho e paulista; 1x1, duplas e trios): mesas em tempo real. As regras rodam no banco (as mãos ficam secretas por RLS).
create table if not exists public.truco_partidas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  criado_por uuid not null references auth.users(id) on delete cascade,
  modo int not null check (modo in (2,4,6)),
  status text not null default 'aguardando' check (status in ('aguardando','jogando','fim')),
  placar_a int not null default 0, placar_b int not null default 0,
  vencedor text check (vencedor in ('A','B')),
  mao_num int not null default 0, dealer int not null default 0, vira text,
  valor int not null default 1, turno int not null default 0, lider int not null default 0,
  vazas jsonb not null default '[]', mesa jsonb not null default '[]', ultima_vaza jsonb not null default '[]',
  pendente_valor int, pendente_time text, ultimo_aumento text,
  sem_aumento boolean not null default false, ultima_mao text,
  variante text not null default 'gaucho' check (variante in ('gaucho','paulista')),
  alvo int not null default 24,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
create table if not exists public.truco_assentos (
  partida_id uuid not null references public.truco_partidas(id) on delete cascade,
  seat int not null check (seat between 0 and 5),
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  primary key (partida_id, seat), unique (partida_id, user_id)
);
create table if not exists public.truco_maos (
  partida_id uuid not null references public.truco_partidas(id) on delete cascade,
  seat int not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  cartas text[] not null default '{}',
  primary key (partida_id, seat)
);
alter table public.truco_partidas enable row level security;
alter table public.truco_assentos enable row level security;
alter table public.truco_maos enable row level security;
create or replace function public.truco_participa(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.truco_assentos where partida_id = p_id and user_id = auth.uid()); $$;
drop policy if exists truco_partidas_ver on public.truco_partidas;
create policy truco_partidas_ver on public.truco_partidas for select to authenticated using (public.truco_participa(id));
drop policy if exists truco_assentos_ver on public.truco_assentos;
create policy truco_assentos_ver on public.truco_assentos for select to authenticated using (public.truco_participa(partida_id));
drop policy if exists truco_maos_ver on public.truco_maos;
create policy truco_maos_ver on public.truco_maos for select to authenticated using (user_id = auth.uid());
revoke all on public.truco_partidas, public.truco_assentos, public.truco_maos from anon, authenticated;
grant select on public.truco_partidas, public.truco_assentos, public.truco_maos to authenticated;
-- Funções do jogo
CREATE OR REPLACE FUNCTION public.truco_criar(p_modo integer, p_nome text, p_variante text DEFAULT 'gaucho'::text, p_alvo integer DEFAULT NULL::integer)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cod text; pid uuid; v text; al int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro'; end if;
  if p_modo not in (2,4,6) then raise exception 'Modo inválido'; end if;
  v := case when p_variante = 'paulista' then 'paulista' else 'gaucho' end;
  al := coalesce(p_alvo, case when v = 'gaucho' then p_modo * 6 else 12 end);
  if al < 6 or al > 48 then raise exception 'O jogo vai de 6 a 48 pontos'; end if;
  loop
    cod := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.truco_partidas where codigo = cod);
  end loop;
  insert into public.truco_partidas(codigo, criado_por, modo, dealer, variante, alvo)
    values (cod, auth.uid(), p_modo, p_modo - 1, v, al)
    returning id into pid;
  insert into public.truco_assentos(partida_id, seat, user_id, nome)
    values (pid, 0, auth.uid(), left(coalesce(nullif(trim(p_nome), ''), 'Jogador'), 30));
  return json_build_object('id', pid, 'codigo', cod);
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_entrar(p_codigo text, p_nome text, p_seat integer DEFAULT NULL::integer)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; qtd int;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta primeiro'; end if;
  select * into p from public.truco_partidas where codigo = upper(trim(p_codigo)) for update;
  if not found then raise exception 'Código não encontrado'; end if;
  if exists (select 1 from public.truco_assentos where partida_id = p.id and user_id = auth.uid()) then
    return json_build_object('id', p.id);
  end if;
  if p.status <> 'aguardando' then raise exception 'Essa partida já começou'; end if;
  if p_seat is not null then
    if p_seat < 0 or p_seat >= p.modo or exists (select 1 from public.truco_assentos where partida_id = p.id and seat = p_seat) then
      raise exception 'Lugar indisponível';
    end if;
    s := p_seat;
  else
    select min(g) into s from generate_series(0, p.modo - 1) g
      where not exists (select 1 from public.truco_assentos a where a.partida_id = p.id and a.seat = g);
  end if;
  if s is null then raise exception 'Mesa cheia'; end if;
  insert into public.truco_assentos(partida_id, seat, user_id, nome)
    values (p.id, s, auth.uid(), left(coalesce(nullif(trim(p_nome), ''), 'Jogador'), 30));
  select count(*) into qtd from public.truco_assentos where partida_id = p.id;
  if qtd = p.modo then
    update public.truco_partidas set status = 'jogando', atualizado_em = now() where id = p.id;
    perform public.truco_nova_mao(p.id);
  end if;
  return json_build_object('id', p.id);
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_fechar_mao(p_id uuid, p_time text, p_pontos integer, p_msg text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; a int; b int;
begin
  select * into p from public.truco_partidas where id = p_id;
  a := least(p.alvo, p.placar_a + case when p_time = 'A' then p_pontos else 0 end);
  b := least(p.alvo, p.placar_b + case when p_time = 'B' then p_pontos else 0 end);
  if a >= p.alvo or b >= p.alvo then
    update public.truco_partidas set placar_a = a, placar_b = b, status = 'fim',
      vencedor = case when a >= p.alvo then 'A' else 'B' end, ultima_mao = p_msg,
      pendente_valor = null, pendente_time = null, mesa = '[]', atualizado_em = now()
    where id = p_id;
    delete from public.truco_maos where partida_id = p_id;
    return;
  end if;
  update public.truco_partidas set placar_a = a, placar_b = b, ultima_mao = p_msg where id = p_id;
  perform public.truco_nova_mao(p_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_forca(c text, v text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when strpos('4567QJKA23', left(c,1)) = (strpos('4567QJKA23', left(v,1)) % 10) + 1
    then 20 + strpos('DSHC', right(c,1)) - 1
    else strpos('4567QJKA23', left(c,1)) end;
$function$
;

CREATE OR REPLACE FUNCTION public.truco_forca_g(c text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case c
    when 'AS' then 14 when 'AC' then 13 when '7S' then 12 when '7D' then 11
    when 'AH' then 8 when 'AD' then 8 when '7H' then 4 when '7C' then 4
    else case left(c,1) when '3' then 10 when '2' then 9 when 'K' then 7 when 'Q' then 6 when 'J' then 5
                        when '6' then 3 when '5' then 2 when '4' then 1 else 0 end
  end;
$function$
;

CREATE OR REPLACE FUNCTION public.truco_jogar(p_id uuid, p_carta text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; mao text[]; m jsonb; n int; melhor int := -1; f int; item jsonb;
  empate boolean := false; vseat int; vt text; vz jsonb; r1 text; r2 text; r3 text; ganhou text; novo_lider int; mt text;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.pendente_valor is not null then raise exception 'Há um pedido de truco esperando resposta'; end if;
  if p.turno <> s then raise exception 'Não é a sua vez'; end if;
  select cartas into mao from public.truco_maos where partida_id = p_id and seat = s;
  if mao is null or not (p_carta = any(mao)) then raise exception 'Carta inválida'; end if;
  update public.truco_maos set cartas = array_remove(cartas, p_carta) where partida_id = p_id and seat = s;
  n := p.modo;
  m := p.mesa || jsonb_build_array(jsonb_build_object('seat', s, 'carta', p_carta));
  if jsonb_array_length(m) < n then
    update public.truco_partidas set mesa = m, turno = (s + 1) % n, atualizado_em = now() where id = p_id;
    return;
  end if;
  for item in select * from jsonb_array_elements(m) loop
    f := case when p.variante = 'gaucho' then public.truco_forca_g(item->>'carta') else public.truco_forca(item->>'carta', p.vira) end;
    if f > melhor then
      melhor := f; vseat := (item->>'seat')::int; empate := false;
    elsif f = melhor and ((item->>'seat')::int % 2) <> (vseat % 2) then
      empate := true;
    end if;
  end loop;
  vt := case when vseat % 2 = 0 then 'A' else 'B' end;
  vz := p.vazas || to_jsonb(case when empate then 'E' else vt end);
  r1 := vz->>0; r2 := vz->>1; r3 := vz->>2;
  ganhou := null;
  if jsonb_array_length(vz) >= 2 then
    if r1 <> 'E' and r2 = r1 then ganhou := r1;
    elsif r1 = 'E' and r2 <> 'E' then ganhou := r2;
    elsif r1 <> 'E' and r2 = 'E' then ganhou := r1;
    elsif jsonb_array_length(vz) = 3 then
      if r3 <> 'E' then ganhou := r3;
      elsif r1 <> 'E' then ganhou := r1;
      elsif r2 <> 'E' then ganhou := r2;
      end if;
    end if;
  end if;
  if ganhou is not null or jsonb_array_length(vz) = 3 then
    update public.truco_partidas set mesa = '[]', ultima_vaza = m, vazas = vz where id = p_id;
    if ganhou is null then
      if p.variante = 'gaucho' then
        mt := case when ((p.dealer + 1) % n) % 2 = 0 then 'A' else 'B' end;
        perform public.truco_fechar_mao(p_id, mt, p.valor, 'Três rodadas empatadas: ganhou o time da mão (Time ' || mt || ') ' || p.valor || ' ponto(s).');
      else
        perform public.truco_fechar_mao(p_id, null, 0, 'Mão empatada: ninguém marcou ponto.');
      end if;
    else
      perform public.truco_fechar_mao(p_id, ganhou, p.valor, 'Time ' || ganhou || ' ganhou ' || p.valor || ' ponto(s).');
    end if;
  else
    novo_lider := case when empate then p.lider else vseat end;
    update public.truco_partidas set mesa = '[]', ultima_vaza = m, vazas = vz,
      turno = novo_lider, lider = novo_lider, atualizado_em = now() where id = p_id;
  end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_nova_mao(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; n int; deck text[]; s int; nd int; sem boolean; val int; prim int;
begin
  select * into p from public.truco_partidas where id = p_id;
  n := p.modo;
  select array_agg(x.rk || y.st order by random()) into deck
    from unnest(array['4','5','6','7','Q','J','K','A','2','3']) as x(rk),
         unnest(array['C','H','S','D']) as y(st);
  delete from public.truco_maos where partida_id = p_id;
  for s in 0..n-1 loop
    insert into public.truco_maos(partida_id, seat, user_id, cartas)
    select p_id, s, a.user_id, deck[s*3+1:s*3+3]
      from public.truco_assentos a where a.partida_id = p_id and a.seat = s;
  end loop;
  nd := (p.dealer + 1) % n;
  prim := (nd + 1) % n;
  sem := p.variante = 'paulista' and (p.placar_a = 11 or p.placar_b = 11);
  val := case when sem and not (p.placar_a = 11 and p.placar_b = 11) then 3 else 1 end;
  update public.truco_partidas set
    mao_num = mao_num + 1, dealer = nd, turno = prim, lider = prim,
    vira = case when p.variante = 'paulista' then deck[n*3+1] else null end,
    valor = val, sem_aumento = sem, vazas = '[]', mesa = '[]',
    pendente_valor = null, pendente_time = null, ultimo_aumento = null, atualizado_em = now()
  where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_pedir(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; nv int;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.pendente_valor is not null then raise exception 'Já existe um pedido esperando resposta'; end if;
  if p.turno <> s then raise exception 'Só dá para pedir na sua vez'; end if;
  if p.sem_aumento then raise exception 'Mão de onze: não pode pedir truco'; end if;
  nv := public.truco_prox(p.variante, p.valor);
  if nv is null then raise exception 'A mão já vale o máximo'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if p.ultimo_aumento = t then raise exception 'Seu time pediu por último: espere o adversário aumentar'; end if;
  update public.truco_partidas set pendente_valor = nv, pendente_time = t, atualizado_em = now() where id = p_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.truco_prox(p_var text, p_valor integer)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when p_var = 'gaucho'
    then (case p_valor when 1 then 2 when 2 then 3 when 3 then 4 else null end)
    else (case p_valor when 1 then 3 when 3 then 6 when 6 then 9 when 9 then 12 else null end) end;
$function$
;

CREATE OR REPLACE FUNCTION public.truco_responder(p_id uuid, p_acao text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; nv int;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' or p.pendente_valor is null then raise exception 'Não há pedido para responder'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if t = p.pendente_time then raise exception 'Aguarde a resposta do adversário'; end if;
  if p_acao = 'correr' then
    perform public.truco_fechar_mao(p_id, p.pendente_time, p.valor,
      'Time ' || t || ' correu. Time ' || p.pendente_time || ' ganhou ' || p.valor || ' ponto(s).');
  elsif p_acao = 'aceitar' then
    update public.truco_partidas set valor = pendente_valor, ultimo_aumento = pendente_time,
      pendente_valor = null, pendente_time = null, atualizado_em = now() where id = p_id;
  elsif p_acao = 'aumentar' then
    nv := public.truco_prox(p.variante, p.pendente_valor);
    if nv is null then raise exception 'Não dá para aumentar mais'; end if;
    update public.truco_partidas set valor = pendente_valor, ultimo_aumento = pendente_time,
      pendente_valor = nv, pendente_time = t, atualizado_em = now() where id = p_id;
  else
    raise exception 'Ação inválida';
  end if;
end $function$
;

revoke execute on function public.truco_prox(text,int), public.truco_forca_g(text), public.truco_forca(text,text), public.truco_nova_mao(uuid), public.truco_fechar_mao(uuid,text,int,text) from public, anon, authenticated;
revoke execute on function public.truco_criar(int,text,text,int), public.truco_entrar(text,text,int), public.truco_jogar(uuid,text), public.truco_pedir(uuid), public.truco_responder(uuid,text), public.truco_participa(uuid) from public, anon;
grant execute on function public.truco_criar(int,text,text,int), public.truco_entrar(text,text,int), public.truco_jogar(uuid,text), public.truco_pedir(uuid), public.truco_responder(uuid,text), public.truco_participa(uuid) to authenticated;


-- ===== CHAT, ENVIDO E FLOR (truco gaúcho) =====
create table if not exists public.truco_chat (
  id bigint generated always as identity primary key,
  partida_id uuid not null references public.truco_partidas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  texto text not null check (char_length(texto) between 1 and 200),
  criado timestamptz not null default now()
);
create index if not exists truco_chat_p on public.truco_chat(partida_id, id);
alter table public.truco_chat enable row level security;
drop policy if exists truco_chat_ver on public.truco_chat;
create policy truco_chat_ver on public.truco_chat for select to authenticated using (public.truco_participa(partida_id));
revoke all on public.truco_chat from anon, authenticated;
grant select on public.truco_chat to authenticated;
alter table public.truco_partidas add column if not exists envido_usado boolean not null default false;
alter table public.truco_partidas add column if not exists envido_cadeia text[] not null default '{}';
alter table public.truco_partidas add column if not exists envido_time text;
alter table public.truco_partidas add column if not exists evento text;
alter table public.truco_partidas add column if not exists evento_mao int;
alter table public.truco_maos add column if not exists cartas_orig text[] not null default '{}';
CREATE OR REPLACE FUNCTION public.truco_envido(p_id uuid, p_tipo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; cod text; ch text[];
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.variante <> 'gaucho' then raise exception 'Envido só existe no truco gaúcho'; end if;
  if jsonb_array_length(p.vazas) > 0 then raise exception 'O envido só vale na primeira rodada'; end if;
  if p.envido_usado then raise exception 'O envido (ou a flor) desta mão já foi resolvido'; end if;
  if p.valor > 1 then raise exception 'Depois do truco aceito não há mais envido'; end if;
  cod := case p_tipo when 'envido' then 'E' when 'real' then 'R' when 'falta' then 'F' else null end;
  if cod is null then raise exception 'Pedido inválido'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  ch := p.envido_cadeia;
  if p.envido_time is null then
    if p.pendente_valor is null then
      if p.turno <> s then raise exception 'Só dá para cantar envido na sua vez'; end if;
    elsif p.pendente_time = t then
      raise exception 'Aguarde a resposta do truco';
    end if;
    if exists (select 1 from public.truco_maos where partida_id = p_id and public.truco_tem_flor(cartas_orig)) then
      perform public.truco_flor_resolver(p_id);
      return;
    end if;
    update public.truco_partidas set envido_cadeia = array[cod], envido_time = t, atualizado_em = now() where id = p_id;
  else
    if p.envido_time = t then raise exception 'Aguarde a resposta do adversário'; end if;
    if cod = 'E' and (('R' = any(ch)) or ('F' = any(ch)) or (select count(*) from unnest(ch) x where x = 'E') >= 2) then raise exception 'Não dá para cantar envido agora'; end if;
    if cod = 'R' and (('R' = any(ch)) or ('F' = any(ch))) then raise exception 'Não dá para cantar real envido agora'; end if;
    if cod = 'F' and ('F' = any(ch)) then raise exception 'A falta envido já foi cantada'; end if;
    update public.truco_partidas set envido_cadeia = envido_cadeia || cod, envido_time = t, atualizado_em = now() where id = p_id;
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_envido_pts(cartas text[])
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare s text; best int := -1; v int[]; m int;
begin
  foreach s in array array['C','H','S','D'] loop
    select array_agg(public.truco_val(c) order by public.truco_val(c) desc) into v from unnest(cartas) c where right(c,1) = s;
    if v is not null and array_length(v,1) >= 2 then best := greatest(best, 20 + v[1] + v[2]); end if;
  end loop;
  if best >= 0 then return best; end if;
  select max(public.truco_val(c)) into m from unnest(cartas) c;
  return coalesce(m, 0);
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_envido_responder(p_id uuid, p_acao text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; ch text[]; x text; pts int := 0; falta int; sa int := -1; sb int := -1; r record; n int; mao int; i int; sd int;
  wt text; msg text; mx int; ok boolean; prev text[];
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' or p.envido_time is null then raise exception 'Não há envido para responder'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if t = p.envido_time then raise exception 'Aguarde a resposta do adversário'; end if;
  ch := p.envido_cadeia;
  n := p.modo;
  falta := greatest(1, p.alvo - greatest(p.placar_a, p.placar_b));
  if p_acao = 'naoquero' then
    prev := ch[1:array_length(ch,1) - 1];
    foreach x in array coalesce(prev, '{}') loop pts := pts + case x when 'E' then 2 when 'R' then 3 else 0 end; end loop;
    pts := greatest(1, pts);
    update public.truco_partidas set envido_usado = true, envido_time = null, envido_cadeia = '{}' where id = p_id;
    perform public.truco_somar(p_id, p.envido_time, pts, 'Time ' || t || ' não quis o envido: Time ' || p.envido_time || ' ganhou ' || pts || ' ponto(s).');
  elsif p_acao = 'quero' then
    if 'F' = any(ch) then pts := falta;
    else foreach x in array ch loop pts := pts + case x when 'E' then 2 else 3 end; end loop;
    end if;
    for r in select seat, cartas_orig from public.truco_maos where partida_id = p_id loop
      if r.seat % 2 = 0 then sa := greatest(sa, public.truco_envido_pts(r.cartas_orig)); else sb := greatest(sb, public.truco_envido_pts(r.cartas_orig)); end if;
    end loop;
    if sa <> sb then
      wt := case when sa > sb then 'A' else 'B' end;
    else
      mao := (p.dealer + 1) % n;
      for i in 0..n-1 loop
        sd := (mao + i) % n;
        select public.truco_envido_pts(cartas_orig) = sa into ok from public.truco_maos where partida_id = p_id and seat = sd;
        if ok then wt := case when sd % 2 = 0 then 'A' else 'B' end; exit; end if;
      end loop;
    end if;
    msg := 'Envido: Time A (' || sa || ') contra Time B (' || sb || '). Time ' || wt || ' ganhou ' || pts || ' ponto(s).';
    update public.truco_partidas set envido_usado = true, envido_time = null, envido_cadeia = '{}' where id = p_id;
    perform public.truco_somar(p_id, wt, pts, msg);
  else
    raise exception 'Ação inválida';
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_falar(p_id uuid, p_texto text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare nm text; t text;
begin
  select nome into nm from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if nm is null then raise exception 'Você não está nesta mesa'; end if;
  t := left(trim(coalesce(p_texto, '')), 200);
  if t = '' then return; end if;
  if (select count(*) from public.truco_chat where partida_id = p_id and user_id = auth.uid() and criado > now() - interval '10 seconds') >= 5 then
    raise exception 'Calma! Muitas mensagens seguidas';
  end if;
  insert into public.truco_chat(partida_id, user_id, nome, texto) values (p_id, auth.uid(), nm, t);
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_flor_resolver(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; r record; fa int := -1; fb int := -1; v int; n int; mao int; i int; sd int; wt text; msg text; pts int; ok boolean;
begin
  select * into p from public.truco_partidas where id = p_id;
  n := p.modo;
  for r in select seat, cartas_orig from public.truco_maos where partida_id = p_id loop
    if public.truco_tem_flor(r.cartas_orig) then
      v := public.truco_flor_val(r.cartas_orig);
      if r.seat % 2 = 0 then fa := greatest(fa, v); else fb := greatest(fb, v); end if;
    end if;
  end loop;
  if fa < 0 and fb < 0 then return false; end if;
  update public.truco_partidas set envido_usado = true, envido_time = null, envido_cadeia = '{}' where id = p_id;
  if fa >= 0 and fb >= 0 then
    if fa <> fb then
      wt := case when fa > fb then 'A' else 'B' end;
    else
      mao := (p.dealer + 1) % n;
      for i in 0..n-1 loop
        sd := (mao + i) % n;
        select public.truco_tem_flor(cartas_orig) and public.truco_flor_val(cartas_orig) = fa into ok
          from public.truco_maos where partida_id = p_id and seat = sd;
        if ok then wt := case when sd % 2 = 0 then 'A' else 'B' end; exit; end if;
      end loop;
    end if;
    pts := 6;
    msg := 'Flor dos dois times: Time A (' || fa || ') contra Time B (' || fb || '). Time ' || wt || ' ganhou 6 pontos.';
  else
    wt := case when fa >= 0 then 'A' else 'B' end;
    pts := 3;
    msg := 'Flor! Time ' || wt || ' ganhou 3 pontos (envido cancelado).';
  end if;
  perform public.truco_somar(p_id, wt, pts, msg);
  return true;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_flor_val(cartas text[])
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select 20 + (select coalesce(sum(public.truco_val(c)),0) from unnest(cartas) c);
$function$

;
CREATE OR REPLACE FUNCTION public.truco_jogar(p_id uuid, p_carta text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; mao text[]; orig text[]; m jsonb; n int; melhor int := -1; f int; item jsonb;
  empate boolean := false; vseat int; vt text; vz jsonb; r1 text; r2 text; r3 text; ganhou text; novo_lider int; mt text;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.envido_time is not null then raise exception 'Há um envido esperando resposta'; end if;
  if p.pendente_valor is not null then raise exception 'Há um pedido de truco esperando resposta'; end if;
  if p.turno <> s then raise exception 'Não é a sua vez'; end if;
  select cartas, cartas_orig into mao, orig from public.truco_maos where partida_id = p_id and seat = s;
  if mao is null or not (p_carta = any(mao)) then raise exception 'Carta inválida'; end if;
  if p.variante = 'gaucho' and jsonb_array_length(p.vazas) = 0 and not p.envido_usado and public.truco_tem_flor(orig) then
    perform public.truco_flor_resolver(p_id);
    select * into p from public.truco_partidas where id = p_id;
    if p.status = 'fim' then return; end if;
  end if;
  update public.truco_maos set cartas = array_remove(cartas, p_carta) where partida_id = p_id and seat = s;
  n := p.modo;
  m := p.mesa || jsonb_build_array(jsonb_build_object('seat', s, 'carta', p_carta));
  if jsonb_array_length(m) < n then
    update public.truco_partidas set mesa = m, turno = (s + 1) % n, atualizado_em = now() where id = p_id;
    return;
  end if;
  for item in select * from jsonb_array_elements(m) loop
    f := case when p.variante = 'gaucho' then public.truco_forca_g(item->>'carta') else public.truco_forca(item->>'carta', p.vira) end;
    if f > melhor then
      melhor := f; vseat := (item->>'seat')::int; empate := false;
    elsif f = melhor and ((item->>'seat')::int % 2) <> (vseat % 2) then
      empate := true;
    end if;
  end loop;
  vt := case when vseat % 2 = 0 then 'A' else 'B' end;
  vz := p.vazas || to_jsonb(case when empate then 'E' else vt end);
  r1 := vz->>0; r2 := vz->>1; r3 := vz->>2;
  ganhou := null;
  if jsonb_array_length(vz) >= 2 then
    if r1 <> 'E' and r2 = r1 then ganhou := r1;
    elsif r1 = 'E' and r2 <> 'E' then ganhou := r2;
    elsif r1 <> 'E' and r2 = 'E' then ganhou := r1;
    elsif jsonb_array_length(vz) = 3 then
      if r3 <> 'E' then ganhou := r3;
      elsif r1 <> 'E' then ganhou := r1;
      elsif r2 <> 'E' then ganhou := r2;
      end if;
    end if;
  end if;
  if ganhou is not null or jsonb_array_length(vz) = 3 then
    update public.truco_partidas set mesa = '[]', ultima_vaza = m, vazas = vz where id = p_id;
    if ganhou is null then
      if p.variante = 'gaucho' then
        mt := case when ((p.dealer + 1) % n) % 2 = 0 then 'A' else 'B' end;
        perform public.truco_fechar_mao(p_id, mt, p.valor, 'Três rodadas empatadas: ganhou o time da mão (Time ' || mt || ') ' || p.valor || ' ponto(s).');
      else
        perform public.truco_fechar_mao(p_id, null, 0, 'Mão empatada: ninguém marcou ponto.');
      end if;
    else
      perform public.truco_fechar_mao(p_id, ganhou, p.valor, 'Time ' || ganhou || ' ganhou ' || p.valor || ' ponto(s).');
    end if;
  else
    novo_lider := case when empate then p.lider else vseat end;
    update public.truco_partidas set mesa = '[]', ultima_vaza = m, vazas = vz,
      turno = novo_lider, lider = novo_lider, atualizado_em = now() where id = p_id;
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_nova_mao(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; n int; deck text[]; s int; nd int; sem boolean; val int; prim int;
begin
  select * into p from public.truco_partidas where id = p_id;
  n := p.modo;
  select array_agg(x.rk || y.st order by random()) into deck
    from unnest(array['4','5','6','7','Q','J','K','A','2','3']) as x(rk),
         unnest(array['C','H','S','D']) as y(st);
  delete from public.truco_maos where partida_id = p_id;
  for s in 0..n-1 loop
    insert into public.truco_maos(partida_id, seat, user_id, cartas, cartas_orig)
    select p_id, s, a.user_id, deck[s*3+1:s*3+3], deck[s*3+1:s*3+3]
      from public.truco_assentos a where a.partida_id = p_id and a.seat = s;
  end loop;
  nd := (p.dealer + 1) % n;
  prim := (nd + 1) % n;
  sem := p.variante = 'paulista' and (p.placar_a = 11 or p.placar_b = 11);
  val := case when sem and not (p.placar_a = 11 and p.placar_b = 11) then 3 else 1 end;
  update public.truco_partidas set
    mao_num = mao_num + 1, dealer = nd, turno = prim, lider = prim,
    vira = case when p.variante = 'paulista' then deck[n*3+1] else null end,
    valor = val, sem_aumento = sem, vazas = '[]', mesa = '[]',
    pendente_valor = null, pendente_time = null, ultimo_aumento = null,
    envido_usado = false, envido_cadeia = '{}', envido_time = null, atualizado_em = now()
  where id = p_id;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_pedir(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; nv int;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.envido_time is not null then raise exception 'Resolva o envido primeiro'; end if;
  if p.pendente_valor is not null then raise exception 'Já existe um pedido esperando resposta'; end if;
  if p.turno <> s then raise exception 'Só dá para pedir na sua vez'; end if;
  if p.sem_aumento then raise exception 'Mão de onze: não pode pedir truco'; end if;
  nv := public.truco_prox(p.variante, p.valor);
  if nv is null then raise exception 'A mão já vale o máximo'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if p.ultimo_aumento = t then raise exception 'Seu time pediu por último: espere o adversário aumentar'; end if;
  update public.truco_partidas set pendente_valor = nv, pendente_time = t, atualizado_em = now() where id = p_id;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_responder(p_id uuid, p_acao text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; s int; t text; nv int;
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' or p.pendente_valor is null then raise exception 'Não há pedido para responder'; end if;
  if p.envido_time is not null then raise exception 'Resolva o envido primeiro'; end if;
  t := case when s % 2 = 0 then 'A' else 'B' end;
  if t = p.pendente_time then raise exception 'Aguarde a resposta do adversário'; end if;
  if p_acao = 'correr' then
    perform public.truco_fechar_mao(p_id, p.pendente_time, p.valor,
      'Time ' || t || ' correu. Time ' || p.pendente_time || ' ganhou ' || p.valor || ' ponto(s).');
  elsif p_acao = 'aceitar' then
    update public.truco_partidas set valor = pendente_valor, ultimo_aumento = pendente_time,
      pendente_valor = null, pendente_time = null, atualizado_em = now() where id = p_id;
  elsif p_acao = 'aumentar' then
    nv := public.truco_prox(p.variante, p.pendente_valor);
    if nv is null then raise exception 'Não dá para aumentar mais'; end if;
    update public.truco_partidas set valor = pendente_valor, ultimo_aumento = pendente_time,
      pendente_valor = nv, pendente_time = t, atualizado_em = now() where id = p_id;
  else
    raise exception 'Ação inválida';
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_somar(p_id uuid, p_time text, p_pontos integer, p_msg text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.truco_partidas; a int; b int;
begin
  select * into p from public.truco_partidas where id = p_id;
  a := least(p.alvo, p.placar_a + case when p_time = 'A' then p_pontos else 0 end);
  b := least(p.alvo, p.placar_b + case when p_time = 'B' then p_pontos else 0 end);
  if a >= p.alvo or b >= p.alvo then
    update public.truco_partidas set placar_a = a, placar_b = b, status = 'fim',
      vencedor = case when a >= p.alvo then 'A' else 'B' end, evento = p_msg, evento_mao = p.mao_num, ultima_mao = p_msg,
      pendente_valor = null, pendente_time = null, envido_time = null, mesa = '[]', atualizado_em = now()
    where id = p_id;
    delete from public.truco_maos where partida_id = p_id;
  else
    update public.truco_partidas set placar_a = a, placar_b = b, evento = p_msg, evento_mao = p.mao_num, atualizado_em = now() where id = p_id;
  end if;
end $function$

;
CREATE OR REPLACE FUNCTION public.truco_tem_flor(cartas text[])
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select array_length(cartas,1) = 3 and right(cartas[1],1) = right(cartas[2],1) and right(cartas[2],1) = right(cartas[3],1);
$function$

;
CREATE OR REPLACE FUNCTION public.truco_val(c text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case left(c,1) when 'A' then 1 when 'J' then 0 when 'Q' then 0 when 'K' then 0 else left(c,1)::int end;
$function$
;

revoke execute on function public.truco_val(text), public.truco_envido_pts(text[]), public.truco_tem_flor(text[]), public.truco_flor_val(text[]),
  public.truco_somar(uuid,text,int,text), public.truco_flor_resolver(uuid) from public, anon, authenticated;
revoke execute on function public.truco_envido(uuid,text), public.truco_envido_responder(uuid,text), public.truco_falar(uuid,text) from public, anon;
grant execute on function public.truco_envido(uuid,text), public.truco_envido_responder(uuid,text), public.truco_falar(uuid,text) to authenticated;

-- Botão "Flor!"
create or replace function public.truco_flor(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p public.truco_partidas; s int; o text[];
begin
  select * into p from public.truco_partidas where id = p_id for update;
  if not found then raise exception 'Partida não encontrada'; end if;
  select seat into s from public.truco_assentos where partida_id = p_id and user_id = auth.uid();
  if s is null then raise exception 'Você não está nesta partida'; end if;
  if p.status <> 'jogando' then raise exception 'A partida não está em andamento'; end if;
  if p.variante <> 'gaucho' then raise exception 'Flor só existe no truco gaúcho'; end if;
  if jsonb_array_length(p.vazas) > 0 or p.envido_usado then raise exception 'A flor só vale na primeira rodada'; end if;
  select cartas_orig into o from public.truco_maos where partida_id = p_id and seat = s;
  if o is null or not public.truco_tem_flor(o) then raise exception 'Você não tem flor'; end if;
  perform public.truco_flor_resolver(p_id);
end $$;
revoke execute on function public.truco_flor(uuid) from public, anon;
grant execute on function public.truco_flor(uuid) to authenticated;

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
-- ELIMINAÇÃO DUPLA COM CHAVE FIXA (só a 1ª rodada é sorteada)
-- Torneios que já existem continuam como estavam (false); os novos nascem com true.
alter table public.torneios add column if not exists chave_fixa boolean not null default false;
alter table public.torneios alter column chave_fixa set default true;
