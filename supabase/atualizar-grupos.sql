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
